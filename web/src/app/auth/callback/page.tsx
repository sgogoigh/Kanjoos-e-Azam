"use client";

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { setStoredToken } from "@/lib/api";

function CallbackHandler() {
  const router = useRouter();
  const params = useSearchParams();

  useEffect(() => {
    // The API returns the token in the URL fragment (never sent to servers); the query is a fallback.
    const hashToken = new URLSearchParams(window.location.hash.replace(/^#/, "")).get("token");
    const token = hashToken || params.get("token");
    if (token) {
      window.history.replaceState(null, "", window.location.pathname);
      setStoredToken(token);
    }
    router.replace("/");
  }, [params, router]);

  return (
    <main className="center-screen">
      <div className="text-center" role="status" aria-live="polite">
        <p className="wordmark">
          Kanjoos-e-<b>Azam</b>
        </p>
        <p className="mt-3 text-body text-ink-2">Signing you in with Google.</p>
      </div>
    </main>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense fallback={<div className="center-screen" />}>
      <CallbackHandler />
    </Suspense>
  );
}
