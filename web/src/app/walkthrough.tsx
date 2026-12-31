"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import CourseArt from "./course-art";
import "./MagicBento.css";
import ScrollStack, { ScrollStackItem } from "../components/ScrollStack";

const steps = [
  [
    "Prepare",
    "Check the camera view",
    "With consent, open Live Detection and enable the camera. The supervisor checks Quality while the participant sits in the chair. Keep the chair, the participant’s feet and the entire route visible.",
    "/workspace#Live-Detection",
    "Check my setup",
    "setup",
  ],
  [
    "Set up",
    "Mark the course",
    "The supervisor measures 3 metres from a standard armchair to a visible line. Clear the route. A supervisor should stay beside the participant throughout.",
    "/camera-setup",
    "See camera placement",
    "",
  ],
  [
    "Rise",
    "Start on “Go”",
    "In the workspace, use a test code and choose New assessment. Confirm consent and supervision. Start recording before the cue. Start a separate stopwatch on “Go” as the participant rises.",
    "/workspace",
    "Open workspace",
    "tests",
  ],
  [
    "Walk",
    "Walk to the line",
    "Walk at a normal pace with the usual walking aid. Keep the camera still and the whole body in frame.",
    "/pose-estimation",
    "Check landmarks",
    "tracking",
  ],
  [
    "Return",
    "Turn and sit",
    "Turn at the line, walk back and sit down. Stop the stopwatch when seated again. Stop the trial if assistance is needed.",
    "/timed-up-and-go",
    "Read the protocol",
    "",
  ],
  [
    "Review",
    "Check the recording",
    "Align the markers and verify the Go timestamp. Compare the video with the stopwatch, review missing frames and add observations before printing.",
    "/documentation",
    "Read the review guide",
    "results",
  ],
];
export default function Walkthrough() {
  const root = useRef<HTMLDivElement>(null);
  const [active, set] = useState(0);
  useEffect(() => {
    const el = root.current!;
    const anchors = Array.from(
      el.querySelectorAll<HTMLElement>("[data-stack-anchor]"),
    );
    let frame = 0;
    const update = () => {
      frame = 0;
      let current = 0;
      anchors.forEach((anchor, i) => {
        if (
          anchor.getBoundingClientRect().top <=
          parseFloat(getComputedStyle(anchor).getPropertyValue("--pin")) +
            72 +
            i * parseFloat(getComputedStyle(anchor).getPropertyValue("--step"))
        )
          current = i;
      });
      set(current);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);
  return (
    <div className="tug-guide" ref={root}>
      <p>Follow a supervised practice visit. Use test data only in the demo.</p>
      <nav aria-label="Assessment steps">
        {steps.map(([name], i) => (
          <button
            type="button"
            key={name}
            aria-current={active === i ? "step" : undefined}
            aria-label={`${i + 1}. ${name}`}
            onClick={() => {
              const cards = root.current!.querySelectorAll("article");
              const anchor = root.current!.querySelectorAll<HTMLElement>(
                "[data-stack-anchor]",
              )[i];
              anchor.scrollIntoView({
                block: "start",
                behavior:
                  matchMedia("(prefers-reduced-motion:reduce)").matches ||
                  root.current!.closest(".reduce")
                    ? "instant"
                    : "smooth",
              });
              cards[i].focus({ preventScroll: true });
            }}
          >
            {i + 1}
            <span>{name}</span>
          </button>
        ))}
      </nav>
      <div className="magic-bento">
        <ScrollStack anchors>
          {steps.map(([name, title, body, href, link, image], i) => (
            <ScrollStackItem key={name}>
              <article
                tabIndex={-1}
                className="magic-bento__card"
                data-step={i + 1}
              >
                <div>
                  <b>
                    0{i + 1} / {name}
                  </b>
                  <h3>{title}</h3>
                  <p>{body}</p>
                  <Link href={href}>{link}</Link>
                </div>
                {image ? (
                  <Image
                    src={`/guide/${image}-illustration.webp`}
                    width={240}
                    height={240}
                    alt=""
                  />
                ) : (
                  <CourseArt returning={i === 4} />
                )}
              </article>
            </ScrollStackItem>
          ))}
        </ScrollStack>
      </div>
    </div>
  );
}
