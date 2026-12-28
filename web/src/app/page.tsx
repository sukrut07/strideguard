import Link from "next/link";
import {
  ArrowUpRight,
  Video,
  ChartSpline,
  ClipboardCheck,
  ArrowRight,
} from "lucide-react";
import BlurText from "../components/BlurText";
import Figure from "./figure";
import { site } from "./library";
export const metadata = { alternates: { canonical: "/" } };
export default function Home() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            name: "StrideGuard",
            url: site,
            applicationCategory: "HealthApplication",
            operatingSystem: "Web",
          }),
        }}
      />
      <section className="hero">
        <div>
          <small>
            <span className="dot" /> Supervised mobility assessment
          </small>
          <h1>
            See the story
            <br />
            in <em>every step.</em>
          </h1>
          <p>
            Turn a phone or webcam recording into a Timed Up and Go timeline.
            Review each movement and compare progress across visits.
          </p>
          <div className="row">
            <Link className="btn" href="/workspace">
              Open workspace <ArrowRight size={18} />
            </Link>
            <Link href="/timed-up-and-go">View protocol ↗</Link>
          </div>
        </div>
        <Figure />
      </section>
      <section id="features">
        <small>Clinical workflow</small>
        <h2>
          <BlurText text="From recording to review" delay={45} />
        </h2>
        <div className="cards">
          {[
            [
              Video,
              "Capture a walk",
              "Mark a measured three-metre path. Record with live framing guidance or upload a clip.",
              "timed-up-and-go",
            ],
            [
              ChartSpline,
              "Inspect the movement",
              "Follow a skeleton overlay, step through sampled frames and check phase boundaries.",
              "gait-analysis",
            ],
            [
              ClipboardCheck,
              "Review progress",
              "Compare previous visits, record clinical observations and print a patient report.",
              "rehabilitation",
            ],
          ].map(([Icon, name, body, path]) => (
            <Link className="panel" key={String(name)} href={"/" + path}>
              <Icon className="accent" />
              <h3>
                {String(name)} <ArrowUpRight size={17} />
              </h3>
              <p>{String(body)}</p>
            </Link>
          ))}
        </div>
      </section>
      <section id="metrics">
        <small>Measurement guide</small>
        <h2>What StrideGuard measures</h2>
        <p>
          Research estimates for clinician review. Availability depends on
          visibility, camera angle and the number of usable steps.
        </p>
        {[
          [
            "Timing",
            "Total TUG time · cue to standing · rise onset delay · turn zone",
          ],
          [
            "Walking",
            "Mean walking speed · cadence · step time variability · asymmetry",
          ],
          ["Posture", "Projected knee angle · trunk inclination"],
          [
            "Test coverage",
            "Real video landmark detection and rejection checks · synthetic phase timing and mirrored paths",
          ],
        ].map(([k, v]) => (
          <div className="metric" key={k}>
            <b>{k}</b>
            <span>{v}</span>
          </div>
        ))}
        <p>
          Clinical accuracy remains unverified.{" "}
          <Link className="accent" href="/methodology">
            Explore methodology →
          </Link>
        </p>
      </section>
    </>
  );
}
