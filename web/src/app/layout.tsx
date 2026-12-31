import Connectivity from "./connectivity";
import { AccountLinks } from "./workspace/account";
import "@fontsource-variable/dm-sans";
import Link from "next/link";
import "./style.css";
import "./dashboard.css";
import "./lab.css";
import RubberSegment, { MobileMenu } from "../components/RubberSegment";
import Brand from "./brand";
import Theme from "./theme";
import { site } from "./library";
import { JsonLd } from "../components/JsonLd";

const title = "StrideGuard | Video gait analysis and mobility review";
const description =
  "Review supervised Timed Up and Go recordings, inspect movement phases and compare rehabilitation visits.";
const isPreview = Boolean(
  process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production",
);
const googleVerification =
  process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION?.trim() || "";

export const metadata = {
  metadataBase: new URL(site),
  title: { default: title, template: "%s | StrideGuard" },
  description,
  openGraph: {
    title,
    description,
    type: "website",
    siteName: "StrideGuard",
    url: "/",
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
  },
  robots: isPreview ? { index: false, follow: false } : undefined,
  verification: googleVerification ? { google: googleVerification } : undefined,
};

const themeScript = `(function(){try{var d=document.documentElement;d.classList.toggle("light",localStorage.theme==="light");["large","contrast","reduce","plain"].forEach(function(k){d.classList.toggle(k,localStorage[k]==="on")})}catch(e){}})()`;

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
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body suppressHydrationWarning>
        <Connectivity />
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "WebSite",
            name: "StrideGuard",
            url: site + "/",
            description,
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
            <AccountLinks />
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
                  Test data only. This demo can’t diagnose conditions or
                  recommend treatment.
                </p>
              </div>
              <Link href="/documentation">Documentation</Link>
              <Link href="/privacy">Privacy and consent</Link>
              <Link href="/#faq">Help and FAQs</Link>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
