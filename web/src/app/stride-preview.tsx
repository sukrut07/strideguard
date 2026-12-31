"use client";

import { Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export default function StridePreview() {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(8);
  const [fallback, setFallback] = useState(false);
  const userPaused = useRef(false);
  const ended = time >= duration;

  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const player = video.current!;
    let visible = false;
    const reduced = () =>
      media.matches || document.documentElement.classList.contains("reduce");
    let reduce = reduced();
    function sync() {
      if (
        !visible ||
        document.hidden ||
        reduce ||
        userPaused.current ||
        fallback
      ) {
        player.pause();
      } else {
        void player.play().catch(() => {});
      }
    }
    function preferenceChanged() {
      const next = reduced();
      if (next === reduce) return;
      reduce = next;
      sync();
    }
    const viewport = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !player.hasAttribute("src")) {
        player.poster = "/guide/stride-slow.png";
        player.src = "/guide/stride-slow.mp4";
      }
      sync();
    });
    viewport.observe(player);
    const obs = new MutationObserver(preferenceChanged);
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    media.addEventListener("change", preferenceChanged);
    document.addEventListener("visibilitychange", sync);
    return () => {
      viewport.disconnect();
      obs.disconnect();
      media.removeEventListener("change", preferenceChanged);
      document.removeEventListener("visibilitychange", sync);
      player.pause();
    };
  }, [fallback]);

  function toggle() {
    const player = video.current!;
    userPaused.current = !player.paused;
    if (player.paused) {
      if (player.currentTime >= duration) player.currentTime = 0;
      void player.play().catch((error) => {
        if (error.name !== "AbortError") setFallback(true);
      });
    } else player.pause();
  }
  return (
    <div className="stride-player">
      <video
        ref={video}
        muted
        loop
        playsInline
        preload="none"
        controls={fallback}
        aria-label="Simulated stride with a synchronized knee flexion graph"
        onClick={fallback ? undefined : toggle}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
      />
      {!fallback && (
        <div className="stride-controls">
          <button
            type="button"
            onClick={toggle}
            aria-label={
              playing ? "Pause stride" : ended ? "Replay stride" : "Play stride"
            }
          >
            {playing ? (
              <Pause size={18} />
            ) : ended ? (
              <RotateCcw size={18} />
            ) : (
              <Play size={18} />
            )}
          </button>
          <input
            type="range"
            aria-label="Stride position"
            min={0}
            max={duration}
            step="0.01"
            value={time}
            aria-valuetext={Math.round((time / duration) * 100) + "% of stride"}
            onChange={(e) => {
              const player = video.current!;
              userPaused.current = true;
              player.pause();
              player.currentTime = e.target.valueAsNumber;
              setTime(player.currentTime);
            }}
          />
          <span>
            {time.toFixed(1)} / {duration.toFixed(1)} s
          </span>
        </div>
      )}
    </div>
  );
}
