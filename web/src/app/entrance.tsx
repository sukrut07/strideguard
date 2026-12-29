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
        gsap.from(".clinician", {
          y: 50,
          opacity: 0,
          duration: 0.85,
          stagger: 0.13,
          ease: "power3.out",
        });
        gsap.utils.toArray<SVGGElement>(".clinician").forEach((person, i) => {
          const timeline = gsap.timeline({ delay: 1 + i * 0.5 });
          timeline.to(person.querySelector(".head"), {
            rotation: i === 1 ? -3 : 2.5,
            svgOrigin: ["156 349", "465 342", "324 343"][i],
            duration: 1.1,
            repeat: 1,
            yoyo: true,
            ease: "sine.inOut",
          });
          timeline.to(
            person.querySelector(".eyes"),
            { scaleY: 0.06, duration: 0.1, repeat: 1, yoyo: true },
            0.6,
          );
        });
        gsap.from(".tiles>a", {
          y: 20,
          duration: 0.65,
          stagger: 0.085,
          ease: "power3.out",
        });
        const team = document.querySelector<HTMLElement>(".portrait");
        if (team) {
          const shift = gsap.quickTo(team, "x", {
            duration: 0.6,
            ease: "power2.out",
          });
          const move = (e: PointerEvent) => {
            if (e.pointerType === "mouse")
              shift((e.clientX / innerWidth - 0.5) * 10);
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
