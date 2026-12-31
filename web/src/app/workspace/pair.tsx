"use client";
import { SwitchCamera } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { client, type Requester } from "./api";
import {
  describeCameraInventory,
  inferFacingFromLabel,
  nextCameraDevice,
  useCameraDevices,
} from "./devices";
type Link = {
  id: string;
  secret: string;
  code?: string;
  ice: RTCIceServer[];
  sdp?: string;
};
const guest = client("");

function requestVideo(rear: boolean, deviceId?: string) {
  return navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      width: { ideal: 1280 },
      height: { ideal: 720 },
      frameRate: { ideal: 30 },
      ...(deviceId
        ? { deviceId: { exact: deviceId } }
        : { facingMode: { ideal: rear ? "environment" : "user" } }),
    },
  });
}

// Only aggregate transport quality is rendered. Never retain the RTC report.
function connectionMeter(pc: RTCPeerConnection, display: (s: string) => void) {
  let active = true,
    timer: number | undefined,
    previous: { bytes: number; time: number; frames: number } | undefined;
  async function sample() {
    try {
      const stats = await pc.getStats();
      if (!active) return;
      let rtt: number | undefined;
      stats.forEach((row) => {
        if (
          row.type === "candidate-pair" &&
          row.nominated &&
          row.state === "succeeded"
        )
          rtt = row.currentRoundTripTime;
      });
      stats.forEach((row) => {
        if (row.type !== "inbound-rtp" || row.kind !== "video") return;
        const lost = Math.max(0, row.packetsLost ?? 0);
        const percent = (100 * lost) / Math.max(1, lost + row.packetsReceived);
        const rate =
          previous && row.timestamp > previous.time
            ? (8 * (row.bytesReceived - previous.bytes)) /
              (row.timestamp - previous.time)
            : undefined;
        const stalled = previous && row.framesDecoded === previous.frames;
        previous = {
          bytes: row.bytesReceived,
          time: row.timestamp,
          frames: row.framesDecoded,
        };
        const quality = stalled
          ? "Waiting for frames"
          : percent > 3 || row.jitter > 0.05 || (rtt ?? 0) > 0.3
            ? "Weak connection"
            : "Receiving video";
        const ms = (n?: number) =>
          n === undefined ? "—" : Math.round(n * 1000);
        display(
          [
            quality,
            (row.frameWidth ?? "—") + " × " + (row.frameHeight ?? "—"),
            "RTT " + ms(rtt) + " ms",
            "Jitter " + ms(row.jitter) + " ms",
            percent.toFixed(1) + "% lost",
            (rate?.toFixed(0) ?? "—") + " kbps",
            "Received " + (row.framesReceived ?? "—"),
            "Decoded " + (row.framesDecoded ?? "—"),
            "Dropped " + (row.framesDropped ?? "—"),
          ].join(" · "),
        );
      });
    } catch {
      if (active) display("Connection metrics unavailable");
    }
    if (active) timer = window.setTimeout(sample, 1500);
  }
  void sample();
  return () => {
    active = false;
    clearTimeout(timer);
  };
}
async function describe(
  pc: RTCPeerConnection,
  description: RTCSessionDescriptionInit,
) {
  await pc.setLocalDescription(description);
  for (let n = 0; n < 100 && pc.iceGatheringState !== "complete"; n++)
    await new Promise((r) => setTimeout(r, 100));
  if (!pc.localDescription) throw Error("Camera negotiation interrupted");
  return pc.localDescription.sdp;
}

export function PhoneCamera() {
  const [ticket, set] = useState("");
  useEffect(() => {
    const fragment = location.hash.slice(1);
    if (fragment) {
      history.replaceState(null, "", location.pathname);
      queueMicrotask(() => set(fragment));
    }
  }, []);
  return (
    <section className="narrow">
      <h1>Phone camera</h1>
      <p>
        Only pair with a computer you control. Your live video will be visible
        on that computer. Audio is off.
      </p>
      {ticket ? (
        <Pair api={guest} ticket={ticket} />
      ) : (
        <p>Scan a new invitation from the assessment screen.</p>
      )}
    </section>
  );
}

export function Pair({
  api,
  ticket,
  onStream,
}: {
  api: Requester;
  ticket?: string;
  onStream?: (s?: MediaStream) => void;
}) {
  const [link, setLink] = useState<Link>(),
    [code, setCode] = useState(""),
    [msg, status] = useState(""),
    [busy, setBusy] = useState(false),
    [approved, setApproved] = useState(false),
    [quality, report] = useState(""),
    [rear, flip] = useState(true),
    [deviceId, setDeviceId] = useState(""),
    [trackSettings, setTrackSettings] = useState<MediaTrackSettings>(),
    [trackLabel, setTrackLabel] = useState("");
  const { mobile, permission, devices, refresh } = useCameraDevices();
  const deadline = useRef<number>(undefined),
    reconnect = useRef<number>(undefined);
  const peer = useRef<RTCPeerConnection | null>(null),
    video = useRef<HTMLVideoElement>(null),
    local = useRef<MediaStream | null>(null),
    current = useRef<Link | null>(null),
    running = useRef(false);
  const meter = useRef<() => void>(undefined);
  const generation = useRef(0);
  const control = useRef<RTCDataChannel | null>(null);
  const path = ticket ? "/camera/guest" : "/camera/host";
  function send(l: Link, action: string, sdp = "") {
    return api<Link>(
      path,
      "POST",
      { id: l.id, secret: l.secret, action, sdp },
      undefined,
      AbortSignal.timeout(15000),
    );
  }
  function close(message = "Disconnected") {
    generation.current++;
    meter.current?.();
    meter.current = undefined;
    control.current?.close();
    control.current = null;
    report("");
    const prior = current.current;
    current.current = null;
    if (prior) void send(prior, "close").catch(() => {});
    clearTimeout(deadline.current);
    clearTimeout(reconnect.current);
    if (peer.current) {
      peer.current.ontrack = null;
      peer.current.onconnectionstatechange = null;
      peer.current.close();
    }
    if (video.current) video.current.srcObject = null;
    peer.current = null;
    local.current?.getTracks().forEach((t) => t.stop());
    local.current = null;
    if (running.current) onStream?.(undefined);
    setApproved(false);
    setLink(undefined);
    setCode("");
    setBusy(false);
    setTrackSettings(undefined);
    setTrackLabel("");
    status(message);
  }
  useEffect(() => {
    running.current = true;
    const end = () => close();
    const hide = () => {
      if (document.hidden) close("Pairing interrupted. Scan a fresh code.");
    };
    const persist = (e: PageTransitionEvent) => {
      if (e.persisted) close("Pairing interrupted. Scan a fresh code.");
    };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", end);
    window.addEventListener("pageshow", persist);
    return () => {
      running.current = false;
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", end);
      window.removeEventListener("pageshow", persist);
      end();
    };
    // One peer belongs to this mounted session only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  function connect(iceServers: RTCIceServer[]) {
    const pc = new RTCPeerConnection({ iceServers });
    peer.current = pc;
    if (ticket)
      pc.ondatachannel = (e) => {
        if (peer.current === pc) control.current = e.channel;
      };
    else {
      const channel = pc.createDataChannel("camera-control");
      control.current = channel;
      channel.onmessage = (e) => {
        if (peer.current !== pc) return;
        if (e.data === "ready") {
          status("Lens changed. Check framing and resume.");
          return;
        }
        if (e.data !== "switch") return;
        onStream?.(undefined);
        status(
          "Phone camera changing. Restart observation after checking framing.",
        );
        channel.send("paused");
      };
    }
    deadline.current = window.setTimeout(() => {
      if (peer.current === pc && pc.connectionState !== "connected")
        close(
          "Connection timed out. Try another network or use the local camera.",
        );
    }, 90000);
    pc.ontrack = (e) => {
      if (pc === peer.current) onStream?.(new MediaStream([e.track]));
    };
    pc.onconnectionstatechange = () => {
      if (pc !== peer.current) return;
      clearTimeout(reconnect.current);
      if (pc.connectionState === "connected") {
        clearTimeout(deadline.current);
        status(!ticket && meter.current ? "Reconnected" : "Camera active");
        if (!ticket && !meter.current)
          meter.current = connectionMeter(pc, report);
      }
      if (pc.connectionState === "disconnected") {
        status("Weak connection · reconnecting");
        if (!ticket) onStream?.(undefined);
        reconnect.current = window.setTimeout(() => {
          if (peer.current === pc && pc.connectionState === "disconnected")
            close("Phone disconnected. Pair again.");
        }, 10000);
      }
      if (pc.connectionState === "failed")
        close("Connection failed. Check the network or use the local camera.");
    };
    return pc;
  }
  async function begin() {
    setBusy(true);
    const attempt = ++generation.current;
    status("Connecting…");
    try {
      let result: Link;
      if (ticket) {
        const [id, secret] = ticket.split(".");
        result = { ...(await send({ id, secret, ice: [] }, "claim")), id };
      } else
        result = await api<Link>(
          "/camera/start",
          "POST",
          undefined,
          undefined,
          AbortSignal.timeout(15000),
        );
      if (!running.current || generation.current !== attempt) {
        void send(result, "close").catch(() => {});
        return;
      }
      setCode(result.code || "");
      current.current = result;
      setLink(result);
      status(
        ticket
          ? "Waiting for computer approval"
          : "Waiting for phone · expires in two minutes",
      );
    } catch (e) {
      if (generation.current === attempt)
        close(
          e instanceof Error && /migration|unconfigured/i.test(e.message)
            ? e.message
            : "Invitation unavailable. Create a new QR code on the computer.",
        );
    } finally {
      if (generation.current === attempt) setBusy(false);
    }
  }
  useEffect(() => {
    if (!link) return;
    let cancelled = false,
      timer: number;
    async function poll(l: Link) {
      try {
        const response = await send(l, "status");
        if (cancelled || current.current !== l) return;
        if (response.code) setCode(response.code);
        if (response.sdp) {
          if (ticket && !peer.current) {
            const pc = connect(response.ice);
            await pc.setRemoteDescription({ type: "offer", sdp: response.sdp });
            status("Computer confirmed · start camera when ready");
          } else if (!ticket && peer.current && !peer.current.remoteDescription)
            await peer.current.setRemoteDescription({
              type: "answer",
              sdp: response.sdp,
            });
        }
        if (!cancelled)
          timer = window.setTimeout(
            () => poll(l),
            peer.current?.connectionState === "connected" ? 5000 : 1500,
          );
      } catch {
        if (!cancelled && current.current === l)
          close("Pairing expired or disconnected. Scan a fresh code.");
      }
    }
    void poll(link);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [link]);
  async function switchLens(targetDevice?: string) {
    const pc = peer.current;
    const sender = pc?.getSenders().find((s) => s.track?.kind === "video");
    if (!sender || !pc || busy) return;
    setBusy(true);
    try {
      const nextChoice =
        targetDevice !== undefined
          ? targetDevice
          : nextCameraDevice({
              active: true,
              selected: deviceId || (rear ? "environment" : "user"),
              currentFacing:
                trackSettings?.facingMode ?? (rear ? "environment" : "user"),
              currentLabel:
                local.current?.getVideoTracks()?.[0]?.label ?? trackLabel,
              currentDeviceId: trackSettings?.deviceId,
              devices,
            });
      const nextDeviceId =
        nextChoice && nextChoice !== "user" && nextChoice !== "environment"
          ? nextChoice
          : "";
      const nextRear =
        nextChoice === "environment"
          ? true
          : nextChoice === "user"
            ? false
            : (inferFacingFromLabel(
                devices.find((d) => d.deviceId === nextDeviceId)?.label || "",
              ) ?? (rear ? "user" : "environment")) === "environment";
      const channel = control.current;
      if (!channel || channel.readyState !== "open")
        throw Error("No control channel");
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(Error("Host unavailable")), 4000);
        channel.onmessage = (e) => {
          if (e.data === "paused") {
            clearTimeout(timer);
            resolve();
          }
        };
        channel.send("switch");
      });
      if (peer.current !== pc) return;
      local.current?.getTracks().forEach((track) => {
        track.onended = track.onmute = null;
        track.stop();
      });
      deadline.current = window.setTimeout(() => {
        if (peer.current === pc)
          close("Camera permission timed out. Pair again.");
      }, 45000);
      const next = await requestVideo(nextRear, nextDeviceId || undefined);
      if (peer.current !== pc) {
        next.getTracks().forEach((track) => track.stop());
        return;
      }
      clearTimeout(deadline.current);
      const [nextTrack] = next.getVideoTracks();
      if (!nextTrack) throw Error("No active video track");
      local.current = next;
      nextTrack.onmute = nextTrack.onended = () => {
        if (peer.current === pc) close("Camera disconnected");
      };
      await sender.replaceTrack(nextTrack);
      if (peer.current !== pc) return;
      if (video.current) video.current.srcObject = next;
      const settings = nextTrack.getSettings?.();
      setTrackSettings(settings);
      setTrackLabel(nextTrack.label || "");
      setDeviceId(nextDeviceId);
      const facing = settings?.facingMode;
      flip(facing ? facing === "environment" : nextRear);
      refresh();
      control.current?.send("ready");
    } catch {
      if (peer.current === pc) close("Camera switch failed. Pair again.");
    } finally {
      setBusy(false);
    }
  }
  async function approve(l: Link) {
    if (approved || busy || current.current !== l) return;
    setApproved(true);
    setBusy(true);
    status("Connecting…");
    try {
      if (ticket) {
        const pc = peer.current!;
        const media = await requestVideo(rear, deviceId || undefined);
        if (peer.current !== pc) {
          media.getTracks().forEach((t) => t.stop());
          return;
        }
        local.current = media;
        const [track] = media.getVideoTracks();
        track.onmute = track.onended = () => {
          if (peer.current === pc) close("Camera disconnected");
        };
        const settings = track.getSettings?.();
        setTrackSettings(settings);
        setTrackLabel(track.label || "");
        const facing = settings?.facingMode;
        if (facing) flip(facing === "environment");
        refresh();
        if (video.current) {
          video.current.srcObject = media;
          await video.current.play();
        }
        pc.addTrack(media.getVideoTracks()[0], media);
        await send(l, "answer", await describe(pc, await pc.createAnswer()));
      } else {
        const pc = connect(l.ice);
        pc.addTransceiver("video", { direction: "recvonly" });
        await send(l, "approve", await describe(pc, await pc.createOffer()));
        if (current.current === l && pc.connectionState !== "connected")
          status("Waiting for phone camera");
      }
    } catch {
      if (current.current === l)
        close("Could not connect. Check camera permissions and retry.");
    } finally {
      if (current.current === l) setBusy(false);
    }
  }
  return (
    <div className="panel no-print">
      {!link ? (
        <button disabled={busy} onClick={begin}>
          {ticket ? "Approve pairing" : "Connect phone camera"}
        </button>
      ) : (
        <>
          {!ticket && !code && (
            <>
              <p>Scan with the phone camera. Keep this invitation private.</p>
              <QRCodeSVG
                marginSize={4}
                size={196}
                value={
                  location.origin + "/companion#" + link.id + "." + link.secret
                }
              />
            </>
          )}
          {code && (
            <p>
              Check both screens · <strong>{code}</strong>
            </p>
          )}
          {ticket && (
            <>
              <small>
                {describeCameraInventory({
                  mobile,
                  permission,
                  devices,
                  active: msg === "Camera active",
                  settings: trackSettings,
                  trackLabel,
                  fallbackFacing: rear ? "environment" : "user",
                })}
              </small>
              {msg === "Camera active" && (
                <button type="button" onClick={() => void switchLens()}>
                  <SwitchCamera size={17} aria-hidden /> Flip camera
                </button>
              )}
              {devices.filter((d) => d.deviceId).length > 1 && (
                <label>
                  Detected camera
                  <select
                    disabled={busy}
                    value={deviceId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      if (msg === "Camera active") {
                        void switchLens(
                          nextId || (rear ? "environment" : "user"),
                        );
                      } else {
                        setDeviceId(nextId);
                      }
                    }}
                  >
                    <option value="">
                      Auto ({rear ? "rear" : "front"} preferred)
                    </option>
                    {devices
                      .filter((d) => d.deviceId)
                      .map((d, i) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label || `Camera ${i + 1}`}
                        </option>
                      ))}
                  </select>
                </label>
              )}
              <video
                ref={video}
                playsInline
                muted
                style={{
                  width: "100%",
                  transform: rear ? "none" : "scaleX(-1)",
                }}
              />
              <label>
                <input
                  type="checkbox"
                  disabled={busy || approved || !!deviceId}
                  checked={rear}
                  onChange={(e) => flip(e.target.checked)}
                />{" "}
                Rear camera
              </label>
            </>
          )}
          {code &&
            !busy &&
            !approved &&
            (!ticket || msg.startsWith("Computer confirmed")) && (
              <button onClick={() => approve(link)}>
                {ticket
                  ? "Allow video and start camera"
                  : "Codes match · approve phone"}
              </button>
            )}
          <button className="ghost" onClick={() => close()}>
            Disconnect
          </button>
        </>
      )}
      {!ticket && (msg.startsWith("Lens changed") || msg === "Reconnected") && (
        <button
          type="button"
          onClick={() => {
            const track = peer.current
              ?.getReceivers()
              .find((r) => r.track.kind === "video")?.track;
            if (track?.readyState === "live") {
              onStream?.(new MediaStream([track]));
              status("Camera active");
            }
          }}
        >
          Resume observation
        </button>
      )}
      <p role="status">{msg}</p>
      {quality && <p data-connection>{quality}</p>}
    </div>
  );
}
