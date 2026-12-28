import "@fontsource-variable/work-sans";
import Link from "next/link";
import "./style.css";
import "./dashboard.css";
import "./lab.css";
import { Activity } from "lucide-react";
import Theme from "./theme";
import { site, library } from "./library";

const title = "StrideGuard | Video gait analysis and mobility review";
const description =
  "Review supervised Timed Up and Go recordings, inspect movement phases and compare rehabilitation visits.";
export const metadata = {
  metadataBase: new URL(site),
  title: { default: title, template: "%s | StrideGuard" },
  description,
  openGraph: { title, description, type: "website" },
  twitter: { card: "summary_large_image", title, description },
};
const nav = [
  ["Product", "/#product"],
  ["How it works", "/#how"],
  ["Assessments", "/#assessments"],
  ["Research", "/#research"],
  ["Documentation", "/documentation"],
].map(([name, href]) => (
  <Link key={name} href={href}>
    {name}
  </Link>
));
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="light">
      <body>
        <Link href="#main" className="sr-only focus:not-sr-only">
          Skip navigation
        </Link>
        <header>
          <div className="wrap row">
            <Link className="brand" href="/">
              <Activity />
              StrideGuard
            </Link>
            <nav>{nav}</nav>
            <Theme />
            <Link className="ghost btn" href="/workspace">
              Launch workspace
            </Link>
            <Link className="btn" href="/live">
              Try live detection
            </Link>
            <details>
              <summary>Menu</summary>
              <div>
                {nav}
                <Link href="/workspace">Launch workspace</Link>
                <Link href="/live">Try live detection</Link>
              </div>
            </details>
          </div>
        </header>
        <main className="wrap" id="main">
          {children}
        </main>
        <footer>
          <div className="wrap row">
            <b>StrideGuard</b>
            {library.map(([slug, title]) => (
              <Link key={slug} href={"/" + slug}>
                {title}
              </Link>
            ))}
          </div>
        </footer>
      </body>
    </html>
  );
}
