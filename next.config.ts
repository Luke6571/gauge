import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Browser safety headers on every page: no framing by other sites, no MIME guessing, HTTPS only, no stray referrers.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
  // Pages opened in the last 5 minutes come straight from the browser. Saving or changing anything discards them (revalidatePath, router.refresh).
  // A note with a big lattice is saved in one go, which can pass the usual 1 MB (Vercel's own limit is 4.5 MB).
  experimental: { staleTimes: { dynamic: 300 }, serverActions: { bodySizeLimit: "4mb" } },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
