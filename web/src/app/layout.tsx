import Link from "next/link";
import "@fontsource-variable/inter/index.css";
import "@fontsource-variable/jetbrains-mono/index.css";
import "./style.css";
import "@fontsource-variable/plus-jakarta-sans";
import "./dashboard.css";
import "./lab.css";
import { Activity } from "lucide-react";
import Theme from "./theme";
import { site, library } from "./library";
import { Button } from "../components/ui/button";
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
            <nav>
              <Link href="/">Home</Link>
              <Link href="/#features">Workflow</Link>
              <Link href="/#metrics">Metrics</Link>
              <Link href="/methodology">Methodology</Link>
              <Link href="/rehabilitation">Rehabilitation</Link>
            </nav>
            <Theme />
            <Button asChild className="btn">
              <Link href="/workspace">Doctor dashboard ↗</Link>
            </Button>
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
