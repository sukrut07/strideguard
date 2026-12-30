import { library } from "../library";
import { Video, ScanLine, ClipboardCheck } from "lucide-react";
export default function Methodology() {
  const [, title, heading, ...body] = library.find(
    ([slug]) => slug === "methodology",
  )!;
  return (
    <article className="pulse-board">
      <h2>{title}</h2>
      <div className="dashcard">
        <h3>{heading}</h3>
        <div className="method-flow">
          {[Video, ScanLine, ClipboardCheck].map((Icon, i) => (
            <strong key={i}>
              <Icon aria-hidden />0{i + 1} ·{" "}
              {["Camera setup", "Pose tracking", "Clinical review"][i]}
            </strong>
          ))}
        </div>
        {body.map((text) => (
          <p key={text}>{text}</p>
        ))}
      </div>
    </article>
  );
}
