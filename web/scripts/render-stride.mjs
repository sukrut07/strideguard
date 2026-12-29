// Run from web with Node 24 and FFmpeg. Render one slow-motion model stride.
import { spawn } from "node:child_process";
import { once } from "node:events";
import sharp from "sharp";
import { posture } from "../src/app/motion-scene.ts";

const frames = 240;
const ffmpeg = spawn(
  "ffmpeg",
  [
    "-loglevel",
    "error",
    "-y",
    "-f",
    "image2pipe",
    "-framerate",
    "30",
    "-i",
    "-",
    "-pix_fmt",
    "yuv420p",
    "-c:v",
    "libx264",
    "-crf",
    "17",
    "-movflags",
    "+faststart",
    "public/guide/stride-slow.mp4",
  ],
  { stdio: ["pipe", "inherit", "inherit"] },
);
const point = (p) => [153 + p.x * 181, 361 - p.y * 181];
const line = (points, color, width) =>
  `<polyline points="${points.map(point).join(" ")}" stroke="${color}" fill="none" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const dot = (p, r, color) =>
  `<circle cx="${point(p)[0]}" cy="${point(p)[1]}" r="${r}" fill="${color}"/>`;
const ink = "#664958";
const outlined = (points, color, width) =>
  line(points, ink, width + 5) + line(points, color, width);
const portrait = (
  head,
) => `<g transform="translate(${point(head).join(" ")})" stroke="${ink}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
  <path fill="#c9a9b7" d="M-18-11Q-34-19-38 1T-53 28Q-32 36-26 12Q-25 3-14 4Z"/>
  <path fill="white" d="M-12 17Q-26 5-15-14Q0-31 18-13L22 2Q30 8 21 9Q19 24 4 22L2 30L-13 26Z"/>
  <path fill="#c9a9b7" d="M-15 17Q-34 6-23-17Q-18-28-7-26Q10-34 22-17Q26-10 22-3Q15-5 10-16Q4-6-8-4Q-17-7-15 2L-11 6Z"/>
  <path d="M14-1v4M13 13q3 3 6 0" fill="none"/>
  <ellipse cx="6" cy="8" rx="5" ry="3" fill="#f8bfd1" stroke="none"/>
</g>`;
const sample = (i) => {
  const pose = posture(0, i / frames);
  const { hip, knee, ankle } = pose.sides[0];
  const flex =
    180 -
    (hip.clone().sub(knee).angleTo(ankle.clone().sub(knee)) * 180) / Math.PI;
  return { ...pose, flex, x: 338 + (258 * i) / frames, y: 270 - flex * 1.55 };
};
const samples = Array.from({ length: frames + 1 }, (_, i) => sample(i));
const curve = samples.map(({ x, y }) => [x, y]).join(" ");
for (const [i, { neck, head, pelvis, sides, flex, x, y }] of samples
  .slice(0, frames)
  .entries()) {
  const leg = (j) => {
    const { hip, knee, ankle, toe } = sides[j];
    const [ax, ay] = point(ankle);
    const tilt =
      (Math.atan2(ankle.y - toe.y - 0.037, toe.x - ankle.x) * 180) / Math.PI;
    const cloth = j ? "#a8b6d1" : "#759ce0";
    return `<g stroke="${ink}" stroke-width="2.5" stroke-linejoin="round">
    ${outlined([hip, knee, ankle], cloth, 19)}
    ${line([hip, knee], ink, 28)}${line([hip, knee], cloth, 23)}${line([knee, ankle], cloth, 18)}
    <g transform="translate(${ax} ${ay}) rotate(${tilt})">
    <path d="M-9-4H9V7H-9Z" fill="white"/>
    <path d="M-10 0Q-3 5 7 0L18 5Q33 5 31 12Q25 15-10 13Z" fill="white"/>
    <path d="M-10 10H30M12 3L10 6M17 5L15 8" fill="none" stroke-width="1.6"/>
    </g></g>`;
  };
  const arm = ({ shoulder, elbow, hand }) => {
    const [hx, hy] = point(hand);
    const angle =
      (Math.atan2(hand.x - elbow.x, elbow.y - hand.y) * -180) / Math.PI;
    return (
      outlined([shoulder, elbow, hand], "white", 13) +
      outlined([shoulder, shoulder.clone().lerp(elbow, 0.55)], "#bed7fb", 20) +
      `<path transform="translate(${hx} ${hy}) rotate(${angle})" d="M-7-4Q-10 9-3 13Q5 17 6 8Q12 7 7-4" stroke="${ink}" stroke-width="2.5" fill="white"/>`
    );
  };
  const { hip, knee, ankle } = sides[0];
  const [nx, ny] = point(neck);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="800" viewBox="0 0 640 400">
  <rect width="640" height="400" fill="#ddf6f2"/>
  <circle cx="151" cy="194" r="133" fill="#c0ece6"/>
  <ellipse cx="149" cy="362" rx="118" ry="6" fill="#99cec9"/>
  ${arm(sides[1])}${leg(1)}${leg(0)}
  ${outlined([neck, head], "white", 20)}
  ${portrait(head)}
  <g transform="translate(${nx} ${ny})" stroke="${ink}" stroke-width="2.6" stroke-linejoin="round">
  <path fill="#bed7fb" d="M-12-5Q-5 3 10-4Q19 1 22 17Q31 30 17 46L16 85Q-5 93-35 85Q-21 56-24 22Q-25 1-12-5Z"/>
  <path d="M-32 78Q-8 85 16 78" fill="none"/>
  </g>
  ${arm(sides[0])}
  ${line([hip, knee, ankle], "#294575", 5)}${line([hip, knee, ankle], "white", 2.5)}
  ${[hip, knee, ankle].map((p) => dot(p, 7, "#294575") + dot(p, 4.5, p === knee ? "#ffda87" : "white")).join("")}
  <g font-family="sans-serif" fill="#153949">
  <text x="333" y="76" font-size="21" font-weight="bold">Knee flexion</text>
  <text x="330" y="142" font-size="60" font-weight="bold">${Math.round(flex)}°</text>
  <rect x="486" y="103" width="111" height="38" rx="19" fill="#153949"/>
  <text x="541" y="129" font-size="19" text-anchor="middle" fill="white">${i < 72 ? "Stance" : "Swing"}</text>
  <path d="M338 177H596M338 223H596M338 270H596" stroke="#8bbeb8" stroke-dasharray="4 5"/>
  <polygon points="338,270 ${curve} 596,270" fill="#58c5b7" opacity=".23"/>
  <polyline points="${curve}" fill="none" stroke="#136c69" stroke-width="4" stroke-linejoin="round"/>
  <path d="M${x} 162V270" stroke="#204144" stroke-dasharray="4 4"/>
  <circle cx="${x}" cy="${y}" r="7" fill="#ffda87" stroke="#153949" stroke-width="3"/>
  <text x="338" y="311" font-size="20">${Math.round((i * 100) / frames)}% of stride</text>
  </g></svg>`;
  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  if (!i) await sharp(png).toFile("public/guide/stride-slow.png");
  if (!ffmpeg.stdin.write(png)) await once(ffmpeg.stdin, "drain");
}
ffmpeg.stdin.end();
if ((await once(ffmpeg, "close"))[0]) throw Error("Video encoding failed");
