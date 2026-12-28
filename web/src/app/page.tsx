import Link from "next/link";
import {
  ArrowRight,
  Video,
  ScanLine,
  ChartSpline,
  Timer,
  Activity,
  Footprints,
  Move,
} from "lucide-react";
import Image from "next/image";
import Entrance from "./entrance";
import Figure from "./figure";
import Walkthrough from "./walkthrough";
import { site } from "./library";
export const metadata = { alternates: { canonical: "/" } };
function Links() {
  return (
    <div className="row">
      <Link className="btn" href="/live">
        Start Live Detection <ArrowRight size={18} />
      </Link>
      <Link className="btn ghost" href="/workspace">
        Explore Dashboard
      </Link>
    </div>
  );
}
export default function Home() {
  return (
    <div className="public">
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
      <section className="hero" id="product">
        <div className="portrait">
          <Image
            src="/clinician.jpg"
            alt="Clinician with a stethoscope"
            width={1050}
            height={700}
            loading="eager"
            fetchPriority="high"
            sizes="(max-width:850px) 100vw, 55vw"
          />
          <span>
            <Activity size={34} />
          </span>
        </div>
        <div className="copy">
          <Entrance />
          <h1>
            Every step
            <br />
            tells a story.
          </h1>
          <p>
            See how someone stands, walks and turns. Review mobility with a
            camera and a supervised assessment.
          </p>
          <Links />
        </div>
      </section>
      <div className="tiles">
        <Link href="/pose-estimation">
          <strong>Pose tracking ↗</strong>
          <span>Inspect joint angles and visibility</span>
          <b>
            33 <sub>landmarks</sub>
          </b>
        </Link>
        <Link href="/timed-up-and-go">
          <strong>Timed Up and Go ↗</strong>
          <span>Follow the supervised protocol</span>
          <div>
            {["Rise", "Walk", "Turn", "Return", "Sit"].map((t) => (
              <i key={t}>{t}</i>
            ))}
          </div>
        </Link>
        <Link href="/workspace#Movement-Analysis">
          <strong>Movement analysis ↗</strong>
          <span>Explore recorded evidence</span>
          <svg viewBox="0 0 320 75" aria-hidden="true">
            <path
              d="M0 65 C40 65 36 6 86 35 S150 72 170 34 S222 66 252 30 S285 27 320 5"
              stroke="currentColor"
              fill="none"
              strokeWidth="6"
            />
          </svg>
        </Link>
      </div>
      <section id="how">
        <small>01 / Workflow</small>
        <h2>From camera to clinical review</h2>
        <div className="three">
          {[
            [
              Video,
              "Set up",
              "Position a fixed phone or webcam so the entire participant and course stay visible.",
              "camera-setup",
            ],
            [
              ScanLine,
              "Track movement",
              "Inspect 33 estimated landmarks. Check light and visibility before a trial.",
              "pose-estimation",
            ],
            [
              ChartSpline,
              "Review evidence",
              "Check event times, compare visits and add observations to a printable report.",
              "methodology",
            ],
          ].map(([Icon, title, body, path]) => (
            <Link href={"/" + path} key={String(title)}>
              <Icon className="accent" />
              <h3>{String(title)} ↗</h3>
              <p>{String(body)}</p>
            </Link>
          ))}
        </div>
      </section>
      <section className="split">
        <div>
          <small>02 / Pose estimation</small>
          <h2>See what the camera can measure</h2>
          <Figure />
        </div>
        <div>
          <p>
            Follow a skeleton overlay, select a joint and inspect the angle
            history. When a joint disappears behind a walking aid, the studio
            flags missing evidence.
          </p>
          <Link href="/pose-estimation">How landmarks work →</Link>
        </div>
      </section>
      <section id="assessments">
        <small>03 / Assessment walkthrough</small>
        <h2>Timed Up and Go</h2>
        <Walkthrough />
        <Link href="/timed-up-and-go">Read the full protocol →</Link>
      </section>
      <section className="split">
        <div>
          <small>04 / Movement metrics</small>
          <h2>Look beyond total time</h2>
          <div className="bento">
            {[
              [Timer, "Phase duration"],
              [Move, "Knee angle"],
              [Activity, "Trunk inclination"],
              [Footprints, "Step timing"],
            ].map(([Icon, text]) => (
              <div key={String(text)}>
                <Icon />
                {String(text)}
              </div>
            ))}
          </div>
        </div>
        <div className="comparison">
          <small>Illustrative comparison · TUG</small>
          {[
            ["Before", 16],
            ["After", 14],
          ].map(([name, n]) => (
            <div key={name}>
              <strong>
                {name} · {n} seconds
              </strong>
              <div style={{ width: (Number(n) / 18) * 100 + "%" }} />
            </div>
          ))}
          <p>
            Compare similar conditions. A shorter time alone does not establish
            recovery.
          </p>
        </div>
      </section>
      <section>
        <small>05 / Clinical applications</small>
        <h2>Choose a review pathway</h2>
        <div className="row">
          {[
            ["Chair stands", "chair-stand"],
            ["Gait analysis", "gait-analysis"],
            ["Rehabilitation", "rehabilitation"],
            ["Parkinson’s follow-up", "parkinsons-follow-up"],
          ].map(([name, url]) => (
            <Link className="ghost btn" key={url} href={"/" + url}>
              {name} ↗
            </Link>
          ))}
        </div>
      </section>
      <section id="research" className="split">
        <div>
          <small>06 / Privacy</small>
          <h2>Local preview by default</h2>
          <p>
            Live tracking runs in your browser. The recording workflow sends
            consented videos to the configured assessment server. Use test data
            only in the open demo.
          </p>
        </div>
        <div>
          <small>07 / Research</small>
          <h2>Measurement limits</h2>
          <p>
            Camera angle, visibility and timing affect results. Automated
            estimates require independent verification.
          </p>
          <Link href="/methodology">Read the methodology →</Link>
        </div>
      </section>
      <section>
        <small>08 / FAQ</small>
        <h2>Before you start</h2>
        {[
          [
            "Do I need special equipment?",
            "Use a camera with a clear full-body view. Formal tests also need the specified chair, course and independent timing.",
          ],
          [
            "Can I use this without signing in?",
            "Yes. The temporary camera preview requires browser permission and participant consent. Clinical storage uses a separate workflow.",
          ],
          [
            "Can a recording diagnose a condition?",
            "No. Use this research prototype for supervised review. It cannot diagnose disease or predict an individual fall.",
          ],
        ].map(([q, a]) => (
          <details key={q}>
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </section>
      <section>
        <h2>Ready to check your setup?</h2>
        <Links />
      </section>
    </div>
  );
}
