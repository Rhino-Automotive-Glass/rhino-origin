import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
