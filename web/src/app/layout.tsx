import "@fontsource-variable/dm-sans";
import Link from "next/link";
import "./style.css";
import "./dashboard.css";
import "./lab.css";
import RubberSegment, { MobileMenu } from "../components/RubberSegment";
import Brand from "./brand";
import Theme from "./theme";
import { site } from "./library";

const title = "StrideGuard | Video gait analysis and mobility review";
const description =
  "Review supervised Timed Up and Go recordings, inspect movement phases and compare rehabilitation visits.";
export const metadata = {
  metadataBase: new URL(site),
  title: { default: title, template: "%s | StrideGuard" },
  description,
  openGraph: {
    title,
    description,
    type: "website",
    siteName: "StrideGuard",
    images: ["/opengraph-image"],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: ["/opengraph-image"],
  },
};

const themeScript = `(function(){try{var d=document.documentElement;d.classList.toggle("light",localStorage.theme!=="dark");["large","contrast","reduce","plain"].forEach(function(k){d.classList.toggle(k,localStorage[k]==="on")})}catch(e){}})()`;

const footerGroups = [
  [
    "StrideGuard",
    [
      ["/#how", "How it works"],
      ["/camera-setup", "Camera setup"],
      ["/workspace#Live-Detection", "Live detection"],
      ["/workspace", "Workspace"],
    ],
  ],
  [
    "Assessments",
    [
      ["/timed-up-and-go", "Timed Up and Go"],
      ["/chair-stand", "Chair stand"],
      ["/gait-analysis", "Gait analysis"],
      ["/pose-estimation", "Human pose estimation"],
    ],
  ],
  [
    "Care pathways",
    [
      ["/functional-mobility", "Functional mobility"],
      ["/rehabilitation", "Rehabilitation"],
      ["/parkinsons-follow-up", "Parkinson’s follow-up"],
      ["/#conditions", "Health conditions"],
    ],
  ],
  [
    "Research",
    [
      ["/methodology", "Methodology"],
      ["/testing", "Testing and references"],
      ["/limitations", "Clinical limitations"],
      [
        "https://www.cdc.gov/steadi/media/pdfs/steadi-assessment-tug-508.pdf",
        "CDC test protocol (PDF)",
      ],
    ],
  ],
] as const;

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    // Extensions and pre-paint theme bootstrap may set attributes on root nodes before hydration.
    <html lang="en" className="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body suppressHydrationWarning>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "WebSite",
              name: "StrideGuard",
              url: site + "/",
              description,
            }),
          }}
        />
        <Link href="#main" className="sr-only focus:not-sr-only">
          Skip navigation
        </Link>
        <header>
          <div className="wrap row">
            <Link className="brand" href="/">
              <Brand />
            </Link>
            <RubberSegment />
            <Theme />
            <Link className="ghost btn" href="/workspace">
              Launch workspace
            </Link>
            <Link className="btn" href="/workspace#Live-Detection">
              Try live detection
            </Link>
            <MobileMenu />
          </div>
        </header>
        <main className="wrap" id="main" tabIndex={-1}>
          {children}
        </main>
        <footer>
          <div className="wrap footer-columns">
            {footerGroups.map(([heading, links]) => (
              <div key={heading}>
                <h2>{heading === "StrideGuard" ? <Brand /> : heading}</h2>
                <ul>
                  {links.map(([href, label]) => (
                    <li key={href}>
                      <Link href={href}>{label}</Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <div className="footer-end">
            <div className="wrap">
              <div>
                <strong>
                  © {new Date().getFullYear()} StrideGuard. Research prototype.
                </strong>
                <p>
                  Research prototype · No documented clinical validation or
                  regulatory clearance.
                  <br />
                  Test data only. This demo can’t diagnose conditions or recommend
                  treatment.
                </p>
              </div>
              <Link href="/documentation">Documentation</Link>
              <Link href="/#research">Privacy and consent</Link>
              <Link href="/#faq">Help and FAQs</Link>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
