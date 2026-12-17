import type { NextConfig } from "next";

// Sent with every response. No page may be framed (another site could
// otherwise overlay it and trick a signed-in user into clicking verify or
// delete); no app embeds Rhino Origin. HSTS is set by Vercel.
const pageCsp = "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'";

const securityHeaders = [
  { key: "Content-Security-Policy", value: pageCsp },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
  },
];

const nextConfig: NextConfig = {
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Design files (GET /api/upload/<id>) are user uploads served from this
      // origin; an SVG can hold scripts. Nothing in them may run or load.
      // Later rules win for the same header.
      {
        source: "/api/upload/:id",
        headers: [
          {
            key: "Content-Security-Policy",
            value: `${pageCsp}; default-src 'none'; style-src 'unsafe-inline'; sandbox`,
          },
        ],
      },
    ];
  },

  // The old rhino-origin.vercel.app address sends every page to the same path on
  // origin.app.rhinoautoglass.mx, in the shared zone where one sign-in
  // covers every Rhino app. /api/* stays served here: a CORS preflight cannot
  // follow a redirect. Temporary (307), so browsers don't cache it for good.
  async redirects() {
    return [
      {
        source: "/:path((?!api/).*)",
        has: [{ type: "host", value: "rhino-origin\\.vercel\\.app" }],
        destination: "https://origin.app.rhinoautoglass.mx/:path*",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
