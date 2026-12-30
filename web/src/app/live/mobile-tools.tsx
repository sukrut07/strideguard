import { useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { MessageSquare, Smartphone, X } from "lucide-react";

export default function MobileTools({ timed }: { timed: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [link, set] = useState("");
  const [note, say] = useState("");
  function show() {
    set(location.origin + "/live");
    say("");
    dialog.current?.showModal();
  }
  return (
    <>
      <button type="button" className="ghost" disabled={timed} onClick={show}>
        <Smartphone size={17} />
        Phone &amp; messages
      </button>
      <dialog
        className="mobile-link"
        ref={dialog}
        aria-labelledby="mobile-label"
      >
        <button
          aria-label="Close phone options"
          className="ghost"
          onClick={() => dialog.current?.close()}
        >
          <X size={18} />
        </button>
        <h2 id="mobile-label">Open on a phone</h2>
        <p>
          Scan to open Live Detection. Sign in first on the phone. This starts a
          separate session.
        </p>
        {link && (
          <QRCodeSVG
            value={link}
            size={156}
            marginSize={3}
            title="Live Detection link"
          />
        )}
        <p>Only the page link is shared. No patient details or video.</p>
        <a href={"sms:?body=" + encodeURIComponent(link)}>
          <MessageSquare size={17} />
          Open Messages
        </a>
        <button
          className="ghost"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(link);
              say("Link copied");
            } catch {
              say(link);
            }
          }}
        >
          Copy link
        </button>
        {note && <p role="status">{note}</p>}
      </dialog>
    </>
  );
}
