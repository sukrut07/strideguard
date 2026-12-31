import StridePreview from "./stride-preview";
import PathwayInfo from "./pathway-info";
import Conditions from "./conditions";
import FAQ, { faqTopics } from "./faq";
import Metrics from "./metrics";
import { MovementPreview } from "./movement-charts";
import Link from "next/link";
import Image from "next/image";
import { JsonLd } from "../components/JsonLd";
import {
  Timer,
  Footprints,
  Activity,
  RotateCw,
  ShieldCheck,
  Microscope,
  Monitor,
  Server,
  Video,
  FileVideo,
  Armchair,
  PersonStanding,
} from "lucide-react";
import CareTeam from "./care-team";
import Entrance from "./entrance";
import Workflow from "./workflow";
import Figure from "./figure";
import Walkthrough from "./walkthrough";
import { site } from "./library";
export const metadata = { alternates: { canonical: "/" } };
function Links() {
  return (
    <div className="row">
      <Link className="btn" href="/workspace#Live-Detection">
        Start Live Detection
      </Link>
      <Link className="btn ghost" href="/workspace">
        Explore Dashboard
      </Link>
    </div>
  );
}
export default function Home() {
  const faqEntities = faqTopics
    .flatMap((group) => group.questions)
    .slice(0, 12)
    .map(([question, answer]) => ({
      "@type": "Question",
      name: question,
      acceptedAnswer: {
        "@type": "Answer",
        text: answer,
      },
    }));

  return (
    <div className="public">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          name: "StrideGuard",
          url: site + "/",
          applicationCategory: "HealthApplication",
          operatingSystem: "Web",
          isAccessibleForFree: true,
          description:
            "Research software prototype for supervised Timed Up and Go review and browser pose tracking. Not a diagnostic or medical device.",
        }}
      />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Organization",
          name: "StrideGuard",
          url: site + "/",
          sameAs: ["https://github.com/sukrut07/strideguard"],
        }}
      />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: faqEntities,
        }}
      />
      <link rel="preload" as="image" href="/medical-lines.svg" fetchPriority="high" media="screen and (forced-colors: none)" />
      <div className="hero-grid">
        <section className="hero" id="product">
          <div className="portrait">
            <CareTeam />
          </div>
          <div className="copy">
            <Entrance />
            <h1>
              Every step
              <br />
              tells a story.
            </h1>
            <p>
              Compare standing, walking and turning across supervised videos.
              Review mobility after a stroke or with Parkinson’s disease,
              multiple sclerosis or knee osteoarthritis.
            </p>
            <Links />
          </div>
        </section>
        <div className="tiles">
          <Link href="/pose-estimation">
            <strong>Pose tracking</strong>
            <span>
              <b>Knee osteoarthritis</b> Compare estimated knee angles as you
              walk.
            </span>
            <b>
              33 <sub>landmarks</sub>
            </b>
          </Link>
          <Link href="/timed-up-and-go">
            <strong>Timed Up and Go</strong>
            <span>
              <b>Parkinson’s disease and stroke recovery</b> Time chair rises
              and check for pauses during turns.
            </span>
            <div>
              {["Rise", "Walk", "Turn", "Return", "Sit"].map((t) => (
                <i key={t}>{t}</i>
              ))}
            </div>
          </Link>
          <Link href="/workspace#Movement-Analysis">
            <strong>Movement analysis</strong>
            <span>
              <b>Multiple sclerosis</b> Compare step timing and walking rhythm
              across visits.
            </span>
            <MovementPreview />
          </Link>
        </div>
      </div>
      <div className="tracking-note">
        <span>
          StrideGuard is a research demo. It can’t diagnose a condition or
          determine whether treatment is working.
        </span>
        <a href="#conditions">Explore conditions</a>
      </div>
      <Workflow />
      <section id="pose">
        <small>02 / Pose estimation</small>
        <h2>See what the camera can measure</h2>
        <Figure />
      </section>
      <section id="assessments">
        <small>03 / Assessment walkthrough</small>
        <h2>Timed Up and Go</h2>
        <Walkthrough />
        <Link href="/timed-up-and-go">Read the full protocol</Link>
      </section>
      <Metrics />
      <section id="pathways">
        <small>05 / Clinical applications</small>
        <h2>Choose a review pathway</h2>
        <div className="pathway-layout">
          <div>
            <p>Example measurements from a sample visit</p>
            <div className="pathway-grid">
              {(
                [
                  [
                    "Chair stands",
                    "chair-stand",
                    Timer,
                    "12",
                    "reps",
                    "Stands in 30 seconds",
                    "A chair stand means getting up from a seated position. In this example, the person stood up 12 times in 30 seconds.",
                  ],
                  [
                    "Gait analysis",
                    "gait-analysis",
                    Footprints,
                    "104",
                    "steps/min",
                    "Walking cadence",
                    "Gait is the way you walk. Cadence is your step rate. Here, the person took 104 steps per minute.",
                  ],
                  [
                    "Rehabilitation",
                    "rehabilitation",
                    Activity,
                    "14",
                    "s",
                    "Timed Up and Go",
                    "Rehabilitation helps people regain everyday skills. Here, it took 14 seconds to stand, walk 3 metres, turn, walk back and sit down.",
                  ],
                  [
                    "Parkinson’s follow-up",
                    "parkinsons-follow-up",
                    RotateCw,
                    "2.1",
                    "s",
                    "Turn duration",
                    "Parkinson’s disease can affect how you move and turn. In this example, the turn took 2.1 seconds. Compare visits to see whether that time changes.",
                  ],
                ] as const
              ).map(([name, url, Icon, value, unit, label, explanation]) => (
                <div className="pathway-card" key={url}>
                  <Link className="pathway" href={"/" + url}>
                    <span>
                      <Icon size={20} />
                      {name}
                    </span>
                    <strong>
                      {value} <em>{unit}</em>
                    </strong>
                    {label}
                  </Link>
                  <PathwayInfo name={name} explanation={explanation} />
                </div>
              ))}
            </div>
          </div>
          <Image
            src="/guide/team-1635.webp"
            alt="Three clinicians review a gait chart together"
            width={1635}
            height={962}
          />
        </div>
      </section>
      <section id="research">
        <article className="review-tile privacy-tile">
          <small>
            <ShieldCheck aria-hidden size={20} />
            06 / Privacy
          </small>
          <h2>Where video goes</h2>
          <div className="video-routes">
            <div>
              <Video />
              Live preview
              <i />
              <Monitor />
              Your browser
            </div>
            <div>
              <FileVideo />
              With consent
              <i />
              <Server />
              Assessment server
            </div>
          </div>
          <p>Before recording, ask permission and hide names and bystanders.</p>
        </article>
        <article className="review-tile evidence-tile">
          <small>
            <Microscope aria-hidden size={20} />
            07 / Research
          </small>
          <h2>Check timing with a stopwatch</h2>
          <div className="timing-path">
            {(
              [
                [Timer, "Go"],
                [PersonStanding, "Rise"],
                [Footprints, "Walk"],
                [RotateCw, "Turn"],
                [Footprints, "Return"],
                [Armchair, "Sit"],
              ] as const
            ).map(([Icon, name]) => (
              <span key={name}>
                <Icon aria-hidden />
                {name}
              </span>
            ))}
          </div>
          <p>Camera estimates lack clinical validation.</p>
          <div className="review-links">
            <Link href="/methodology">Methodology</Link>
            <Link href="/testing">Studies & tests</Link>
            <a href="https://www.cdc.gov/steadi/media/pdfs/steadi-assessment-tug-508.pdf">
              CDC protocol (PDF)
            </a>
          </div>
        </article>
        <Conditions />
      </section>
      <FAQ />
      <section className="split setup-preview">
        <div>
          <h2>Ready to check your setup?</h2>
          <p>
            Start with a local camera preview. Check that the chair and the
            turning point are visible. For a supervised trial, have a helper
            stay beside the participant throughout.
          </p>
          <Links />
        </div>
        <figure>
          <StridePreview />
          <figcaption>
            Simulated side view · Follow the marked knee as the foot leaves the
            ground, swings forward and lands. The curve shows the bend in
            degrees over one stride.
          </figcaption>
        </figure>
      </section>
    </div>
  );
}
