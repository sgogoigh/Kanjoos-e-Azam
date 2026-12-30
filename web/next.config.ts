import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Static export for the Capacitor shell (webDir "out"): NEXT_OUTPUT_EXPORT=1 pnpm build && npx cap sync.
  // Default `next build` / `next start` / Vercel builds are unchanged.
  // trailingSlash writes out/auth/callback/index.html so static file servers resolve the route.
  ...(process.env.NEXT_OUTPUT_EXPORT === "1" ? { output: "export" as const, trailingSlash: true } : {}),
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
