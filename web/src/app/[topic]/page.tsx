import Image from "next/image";
import "./guide.css";
import Handbook from "./handbook";
import Link from "next/link";
import { library, site } from "../library";
import { notFound } from "next/navigation";
import { JsonLd } from "../../components/JsonLd";
type Props = { params: Promise<{ topic: string }> };
export const generateStaticParams = () => library.map(([topic]) => ({ topic }));
async function article({ params }: Props) {
  const { topic } = await params;
  return library.find(([slug]) => slug === topic) ?? notFound();
}
export async function generateMetadata(p: Props) {
  const [slug, title, description] = await article(p);
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      url: "/" + slug,
      type: "article",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
    alternates: { canonical: "/" + slug },
  };
}
export default async function Page(p: Props) {
  const [slug, title, heading, ...body] = await article(p);
  const timed = slug === "timed-up-and-go";
  const isHowTo = timed || slug === "camera-setup";
  const compact = timed || slug === "pose-estimation";
  const labels = timed
    ? ["Set up", "Time the walk", "Safety"]
    : ["Track", "Inspect", "Verify"];
  return (
    <article
      className={
        slug === "documentation"
          ? "handbook"
          : compact
            ? "quick-guide"
            : "narrow"
      }
    >
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Article",
          headline: heading,
          description: body[0] ?? heading,
          url: site + "/" + slug,
          image: site + "/opengraph-image",
          author: { "@type": "Organization", name: "StrideGuard" },
          publisher: { "@type": "Organization", name: "StrideGuard" },
        }}
      />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            {
              "@type": "ListItem",
              position: 1,
              name: "StrideGuard",
              item: site + "/",
            },
            {
              "@type": "ListItem",
              position: 2,
              name: title,
              item: site + "/" + slug,
            },
          ],
        }}
      />
      {isHowTo && (
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "HowTo",
            name: title + " — " + heading,
            description: body[0] ?? heading,
            step: body.map((text, idx) => ({
              "@type": "HowToStep",
              position: idx + 1,
              text,
            })),
          }}
        />
      )}
      {slug === "documentation" ? (
        <Handbook />
      ) : compact ? (
        <>
          <div className="guide-intro" data-timed={timed}>
            <div>
              <small>StrideGuard · Mobility guide</small>
              <h1>{title}</h1>
              <p>{heading}</p>
            </div>
            <Image
              src={
                timed
                  ? "/guide/tests-illustration.png"
                  : "/guide/tracking-illustration.png"
              }
              width={280}
              height={280}
              alt=""
              priority
            />
          </div>
          <ol>
            {body.map((text, i) => (
              <li key={labels[i]}>
                <h2>
                  <span>0{i + 1}</span>
                  {labels[i]}
                </h2>
                <p>{text}</p>
              </li>
            ))}
          </ol>
          <div className="guide-actions">
            <Link className="btn" href="/workspace">
              Open workspace
            </Link>
            <a
              className="ghost btn"
              href={
                timed
                  ? "https://www.cdc.gov/steadi/media/pdfs/steadi-assessment-tug-508.pdf"
                  : "https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker"
              }
            >
              {timed ? "CDC protocol" : "MediaPipe guide"}
            </a>
          </div>
        </>
      ) : (
        <>
          {" "}
          <small>
            <Link href="/">StrideGuard</Link> / {title}
          </small>
          <h1>{heading}</h1>
          {body.map((t) => (
            <p key={t}>{t}</p>
          ))}
          {[
            "fitness",
            "guided-assessments",
            "privacy",
            "phone-camera",
            "posture-analysis",
            "exercises",
          ].includes(slug) ? (
            <Link href="/documentation">Read the workspace guide</Link>
          ) : (
            <Link
              className="accent"
              href={
                slug === "parkinsons-follow-up"
                  ? "https://www.parkinson.org/understanding-parkinsons/getting-diagnosed"
                  : slug === "chair-stand"
                    ? "https://www.cdc.gov/steadi/media/pdfs/steadi-assessment-30sec-508.pdf"
                    : "https://www.cdc.gov/steadi/media/pdfs/steadi-assessment-tug-508.pdf"
              }
            >
              {slug === "parkinsons-follow-up"
                ? "Read the Parkinson’s Foundation guide"
                : "Read the CDC STEADI protocol"}
            </Link>
          )}
          <hr />
          <Link className="btn" href="/workspace">
            Open workspace
          </Link>
        </>
      )}
    </article>
  );
}
