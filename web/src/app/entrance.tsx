"use client";
import { useEffect } from "react";
import BlurText from "../components/BlurText";
export default function Entrance() {
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    let disposed = false;
    let cleanup = () => {};
    async function start() {
      if (media.matches || localStorage.reduce === "on") return;
      const [{ gsap }, { default: Lenis }] = await Promise.all([
        import("gsap"),
        import("lenis"),
      ]);
      if (disposed || media.matches) return;
      const scroll = new Lenis({
        autoRaf: true,
        duration: 0.72,
        anchors: true,
      });
      const ctx = gsap.context(() => {
        gsap.from(
          ".public .copy h1, .public .copy > p:not(.intro), .public .copy .row",
          { y: 16, duration: 0.7, stagger: 0.08, ease: "power3.out" },
        );
        gsap.from(".portrait span", {
          scale: 0.65,
          rotation: -18,
          duration: 0.85,
          ease: "back.out(1.6)",
        });
        gsap.from(".tiles path", {
          strokeDasharray: 420,
          strokeDashoffset: 420,
          duration: 1.35,
          ease: "power2.inOut",
        });
        gsap.from(".tiles>a", {
          y: 20,
          duration: 0.65,
          stagger: 0.085,
          ease: "power3.out",
        });
        const photo = document.querySelector<HTMLElement>(".portrait");
        if (photo) {
          const shift = gsap.quickTo(photo, "x", {
            duration: 0.6,
            ease: "power2.out",
          });
          const move = (e: PointerEvent) => {
            if (e.pointerType === "mouse")
              shift((e.clientX / innerWidth - 0.5) * 18);
          };
          window.addEventListener("pointermove", move);
          return () => window.removeEventListener("pointermove", move);
        }
      });
      cleanup = () => {
        ctx.revert();
        scroll.destroy();
      };
    }
    const change = () => {
      cleanup();
      if (!media.matches) void start();
    };
    void start();
    media.addEventListener("change", change);
    return () => {
      disposed = true;
      cleanup();
      media.removeEventListener("change", change);
    };
  }, []);
  return (
    <BlurText
      className="intro"
      text="Movement assessment"
      delay={90}
      animateBy="words"
      blur={3}
      distance={7}
    />
  );
}
