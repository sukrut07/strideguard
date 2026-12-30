"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function LiveRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace(
      location.hash === "#assistant"
        ? "/workspace#AI-Assistant"
        : "/workspace#Live-Detection",
    );
  }, [router]);
  return <p role="status">Opening live detection in your workspace…</p>;
}
