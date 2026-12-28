import Link from "next/link";
import { library, site } from "../library";
import { notFound } from "next/navigation";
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
      images: ["/opengraph-image"],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ["/opengraph-image"],
    },
    alternates: { canonical: "/" + slug },
  };
}
export default async function Page(p: Props) {
  const [slug, title, heading, ...body] = await article(p);
  return (
    <article className="narrow">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Article",
            headline: heading,
            url: site + "/" + slug,
            author: { "@type": "Organization", name: "StrideGuard" },
          }),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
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
          }),
        }}
      />
      <small>
        <Link href="/">StrideGuard</Link> / {title}
      </small>
      <h1>{heading}</h1>
      {body.map((t) => (
        <p key={t}>{t}</p>
      ))}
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
          : "Read the CDC STEADI protocol"}{" "}
        ↗
      </Link>
      <hr />
      {slug === "documentation" && (
        <ul>
          {library
            .filter((a) => a[0] !== slug)
            .map((a) => (
              <li key={a[0]}>
                <Link href={"/" + a[0]}>{a[1]} →</Link>
              </li>
            ))}
        </ul>
      )}
      <Link className="btn" href="/workspace">
        Open workspace →
      </Link>
    </article>
  );
}
