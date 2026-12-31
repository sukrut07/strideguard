import Image from "next/image";
import Link from "next/link";
import { Video, ScanLine, ChartSpline } from "lucide-react";
import ScrollStack, { ScrollStackItem } from "../components/ScrollStack";

export function Report() {
  return (
    <g>
      <rect
        x="119"
        y="36"
        width="191"
        height="238"
        rx="18"
        fill="#c9a9b7"
        transform="rotate(9 215 155)"
      />
      <rect x="94" y="23" width="194" height="246" rx="17" fill="white" />
      <text x="118" y="63">
        Visit review
      </text>
      <path
        d="M118 81H263M118 194H251M118 213H218M118 232H235"
        stroke="#a4b7ce"
        strokeWidth="6"
      />
      <rect
        x="116"
        y="100"
        width="150"
        height="74"
        rx="9"
        fill="#dceafa"
        stroke="none"
      />
      <path
        className="draw-line"
        pathLength="1"
        d="M126 155Q143 125 156 138T186 130T216 134T256 110"
        stroke="#664958"
        strokeWidth="5"
      />
      <g className="float-note">
        <circle cx="287" cy="202" r="37" fill="#f9c2d2" />
        <path d="M270 202L282 214L304 190" strokeWidth="7" />
      </g>
      <path d="M57 103V133M42 118H72M335 59V79M325 69H345" />
    </g>
  );
}

const steps = [
  {
    title: "Set up the camera",
    description:
      "Place a phone or webcam on a stable surface. Check that the person and the full walking route stay in view.",
    href: "/camera-setup",
    link: "Camera setup guide",
    icon: Video,
    photo: "setup",
    color: "mint",
  },
  {
    title: "Track movement",
    description:
      "Check lighting and visibility, then follow 33 estimated body landmarks as the person stands, walks and turns.",
    href: "/pose-estimation",
    link: "Explore pose tracking",
    icon: ScanLine,
    photo: "tracking",
    color: "sky",
  },
  {
    title: "Review the evidence",
    description:
      "Check the timing of each movement, compare visits and add your observations before printing the report.",
    href: "/methodology",
    link: "Review the methodology",
    icon: ChartSpline,
    art: Report,
    color: "lilac",
  },
];

export default function Workflow() {
  return (
    <section id="how">
      <small>01 / Workflow</small>
      <h2>From camera to clinical review</h2>
      <ScrollStack>
        {steps.map(
          (
            {
              title,
              description,
              href,
              link,
              icon: Icon,
              art: Art,
              photo,
              color,
            },
            index,
          ) => (
            <ScrollStackItem key={href} itemClassName={color}>
              <Link href={href} className="workflow-link">
                <div className="step-copy">
                  <div className="step-label">
                    <Icon size={21} />
                    Step 0{index + 1} / 03
                  </div>
                  <h3>{title}</h3>
                  <p>{description}</p>
                  <span className="step-guide">{link}</span>
                </div>
                {photo ? (
                  <div className="walk-photo">
                    <Image
                      src={`/guide/${photo}-illustration.webp`}
                      alt={
                        photo === "setup"
                          ? "A clinician adjusts a phone on a tripod"
                          : "A walker with markers on the hip, knee and ankle"
                      }
                      width={1024}
                      height={1024}
                      sizes="(max-width:760px) 80vw, 430px"
                    />
                  </div>
                ) : (
                  <svg
                    className="step-image"
                    aria-hidden="true"
                    viewBox="0 0 400 300"
                    fill="none"
                    stroke="#664958"
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle
                      cx="200"
                      cy="150"
                      r="145"
                      fill="#fff"
                      opacity=".35"
                      stroke="none"
                    />
                    <circle
                      cx="200"
                      cy="150"
                      r="128"
                      stroke="#fff"
                      strokeWidth="2"
                      strokeDasharray="4 9"
                    />
                    {Art && <Art />}
                  </svg>
                )}
              </Link>
            </ScrollStackItem>
          ),
        )}
      </ScrollStack>
    </section>
  );
}
