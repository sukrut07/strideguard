import Link from "next/link";
import { library } from "../library";
import { notFound } from "next/navigation";
type Props = { params: Promise<{ topic: string }> };
export const generateStaticParams = () => library.map(([topic]) => ({ topic }));
async function article({ params }: Props) {
  const { topic } = await params;
  return library.find(([slug]) => slug === topic) ?? notFound();
}
export async function generateMetadata(p: Props) {
  const [slug, title, description] = await article(p);
  return { title, description, alternates: { canonical: "/" + slug } };
}
export default async function Page(p: Props) {
  const [, title, heading, ...body] = await article(p);
  return (
    <article className="narrow">
      <small>{title}</small>
      <h1>{heading}</h1>
      {body.map((t) => (
        <p key={t}>{t}</p>
      ))}
      <Link
        className="accent"
        href="https://www.cdc.gov/steadi/media/pdfs/steadi-assessment-tug-508.pdf"
      >
        Read the CDC STEADI protocol ↗
      </Link>
      <hr />
      <Link className="btn" href="/workspace">
        Open workspace →
      </Link>
    </article>
  );
}
