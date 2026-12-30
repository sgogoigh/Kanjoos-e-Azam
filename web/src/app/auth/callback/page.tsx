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
    <div className="min-h-screen flex items-center justify-center bg-[#FAF7F2]">
      <div className="rounded-2xl bg-white border border-[#EAE2D6] px-8 py-6 text-center shadow-sm">
        <p className="text-lg font-bold text-[#122620]">Signing you into Kanjoos-e-Azam...</p>
        <p className="text-sm text-[#6B655E] mt-1">Finishing Google OAuth session</p>
      </div>
    </div>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#FAF7F2]" />}>
      <CallbackHandler />
    </Suspense>
  );
}
