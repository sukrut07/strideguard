"use client";
import { useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { client, type Requester } from "./api";
type Link = {
  id: string;
  secret: string;
  code?: string;
  ice: RTCIceServer[];
  sdp?: string;
};
const guest = client("");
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
    [rear, flip] = useState(true);
  const deadline = useRef<number>(undefined),
    reconnect = useRef<number>(undefined);
  const peer = useRef<RTCPeerConnection | null>(null),
    video = useRef<HTMLVideoElement>(null),
    local = useRef<MediaStream | null>(null),
    current = useRef<Link | null>(null),
    running = useRef(false);
  const path = ticket ? "/camera/guest" : "/camera/host";
  function send(l: Link, action: string, sdp = "") {
    return api<Link>(path, "POST", { id: l.id, secret: l.secret, action, sdp });
  }
  function close(message = "Disconnected") {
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
    onStream?.(undefined);
    setLink(undefined);
    setCode("");
    setBusy(false);
    status(message);
  }
  useEffect(() => {
    running.current = true;
    const end = () => close();
    window.addEventListener("pagehide", end);
    return () => {
      running.current = false;
      window.removeEventListener("pagehide", end);
      end();
    };
    // One peer belongs to this mounted session only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  function connect(iceServers: RTCIceServer[]) {
    const pc = new RTCPeerConnection({ iceServers });
    peer.current = pc;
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
        status("Camera active");
      }
      if (pc.connectionState === "disconnected") {
        status("Weak connection · reconnecting");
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
    status("Connecting…");
    try {
      let result: Link;
      if (ticket) {
        const [id, secret] = ticket.split(".");
        result = { ...(await send({ id, secret, ice: [] }, "claim")), id };
        setCode(result.code || "");
      } else result = await api<Link>("/camera/start", "POST");
      if (!running.current) {
        void send(result, "close").catch(() => {});
        return;
      }
      current.current = result;
      setLink(result);
      status(
        ticket
          ? "Waiting for computer approval"
          : "Waiting for phone · expires in two minutes",
      );
    } catch {
      close("Invitation unavailable. Create a new QR code on the computer.");
    } finally {
      setBusy(false);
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
        if (!cancelled)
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
  async function switchLens() {
    const pc = peer.current;
    const sender = pc?.getSenders().find((s) => s.track?.kind === "video");
    if (!sender || !pc || busy) return;
    setBusy(true);
    local.current?.getTracks().forEach((track) => {
      track.onended = null;
      track.stop();
    });
    try {
      const next = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: rear ? "user" : "environment" } },
        audio: false,
      });
      if (peer.current !== pc) {
        next.getTracks().forEach((track) => track.stop());
        return;
      }
      const [nextTrack] = next.getVideoTracks();
      if (!nextTrack) throw Error("No active video track");
      local.current = next;
      nextTrack.onended = () => close("Camera disconnected");
      await sender.replaceTrack(nextTrack);
      if (peer.current !== pc) return;
      if (video.current) video.current.srcObject = next;
      flip(!rear);
    } catch {
      if (peer.current === pc) close("Camera switch failed. Pair again.");
    } finally {
      setBusy(false);
    }
  }
  async function approve(l: Link) {
    setBusy(true);
    status("Connecting…");
    try {
      if (ticket) {
        const pc = peer.current!;
        const media = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: rear ? "environment" : "user" },
            width: { ideal: 1280 },
          },
          audio: false,
        });
        if (peer.current !== pc) {
          media.getTracks().forEach((t) => t.stop());
          return;
        }
        local.current = media;
        media.getVideoTracks()[0].onended = () => close("Camera disconnected");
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
        status("Waiting for phone camera");
      }
    } catch {
      close("Could not connect. Check camera permissions and retry.");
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
              {msg === "Camera active" && (
                <button type="button" onClick={switchLens}>
                  Flip camera
                </button>
              )}
              <video ref={video} playsInline muted style={{ width: "100%" }} />
              <label>
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={rear}
                  onChange={(e) => flip(e.target.checked)}
                />{" "}
                Rear camera
              </label>
            </>
          )}
          {code &&
            !busy &&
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
      <p role="status">{msg}</p>
    </div>
  );
}
