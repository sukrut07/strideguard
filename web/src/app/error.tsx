"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Route boundary caught error:", error.message);
  }, [error]);

  return (
    <section className="narrow" role="alert">
      <small>Application error</small>
      <h1>Something interrupted this view</h1>
      <p>
        A temporary rendering or network error prevented this page from
        completing. You can retry or return to the public home page.
      </p>
      <div className="row">
        <button type="button" onClick={reset}>
          Try again
        </button>
        <Link className="ghost btn" href="/">
          Back to home
        </Link>
      </div>
    </section>
  );
}
