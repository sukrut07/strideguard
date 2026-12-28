import Link from "next/link";
import {
  ArrowUpRight,
  Video,
  ScanLine,
  Layers,
  Timer,
  Move,
  ChartSpline,
  ClipboardCheck,
  ArrowRight,
} from "lucide-react";
import BlurText from "../components/BlurText";
import Figure from "./figure";
import { site, library } from "./library";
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
          <h1>Assess mobility through computer vision</h1>
          <p>
            Guide timed movements with a phone or webcam. Review gait, joint
            angles and changes across supervised visits.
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
        <div className="art" aria-hidden="true">
          <Figure />
        </div>
      </section>
      <div className="indexband">
        {[
          { Icon: ScanLine, n: 33, title: "Pose landmarks" },
          { Icon: Move, n: 5, title: "Timed movements" },
          { Icon: Timer, n: 3, title: "Action plans" },
          { Icon: Layers, n: library.length, title: "Clinical guides" },
        ].map(({ Icon, n, title }) => (
          <div key={title}>
            <Icon />
            <b>{n}</b>
            {title}
          </div>
        ))}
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
              ScanLine,
              Layers,
              Timer,
              Move,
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
