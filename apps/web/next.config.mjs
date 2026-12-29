import { existsSync } from "node:fs";
if (
  !process.env.VERCEL &&
  process.env.FOLIO_TEST_MODE !== "1" &&
  existsSync("../../.env")
)
  process.loadEnvFile("../../.env");
if (
  process.env.VERCEL &&
  (!process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)
)
  throw Error("Set public Supabase URL and publishable key");
export default {
  async rewrites() {
    return process.env.VERCEL || process.env.NEXT_PUBLIC_API_URL
      ? []
      : [
          {
            source: "/api/:path*",
            destination: "http://127.0.0.1:8126/api/:path*",
          },
        ];
  },
  devIndicators: false,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
    ];
  },
};
