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
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="ledger-sheet px-8 py-7 text-center max-w-sm w-full" role="status" aria-live="polite">
        <div className="mx-auto mb-4 h-11 w-11 monogram text-xl">
          क
        </div>
        <p className="font-editorial text-xl text-ink">Signing you into Kanjoos-e-Azam…</p>
        <p className="ledger-kicker mt-2">Finishing Google OAuth session</p>
        <div className="skeleton h-1.5 mt-5" />
      </div>
    </div>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense fallback={<div className="min-h-screen" />}>
      <CallbackHandler />
    </Suspense>
  );
}
