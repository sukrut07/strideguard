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
            <span className="dot" /> Mobility research / Clinical tools
          </small>
          <h1>
            Movement,
            <br />
            <em>measured.</em>
          </h1>
          <p>
            Guide a timed movement session from your camera. Review repetitions,
            inspect gait and compare supervised assessments across visits.
          </p>
          <div className="row">
            {!process.env.NEXT_PUBLIC_SUPABASE_URL && (
              <Link className="btn" href="/live">
                Live assessment <ArrowRight size={18} />
              </Link>
            )}
            <Link href="/workspace">Open workspace</Link>
          </div>
        </div>
        <Figure />
      </section>
      <div className="indexband">
        {[
          ["33", "Pose landmarks"],
          ["05", "Timed movements"],
          ["03", "Action plans"],
        ].map(([n, label]) => (
          <div key={label}>
            <b>{n}</b>
            {label}
          </div>
        ))}
        <Link href="/methodology">Research methods ↗</Link>
      </div>
      <section id="features">
        <small>01 / Clinical workflow</small>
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
        <small>02 / Measurement guide</small>
        <h2>What StrideGuard measures</h2>
        <p>
          Research estimates for clinician review. Availability depends on
          visibility, camera angle and the number of usable steps.
        </p>
        {[
          [
            "Timed actions",
            "Chair stands · arm raises · left and right seated marches · knee bends",
          ],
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
