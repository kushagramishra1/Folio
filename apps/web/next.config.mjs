import { existsSync, mkdirSync, copyFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
// Keep PDF and OCR workers, model and WebAssembly on the application origin.
const root = fileURLToPath(new URL(".", import.meta.url));
const assets = join(root, "public", "readers");
if (
  existsSync(join(root, "node_modules/pdfjs-dist/build/pdf.worker.min.mjs"))
) {
  mkdirSync(assets, { recursive: true });
  for (const source of [
    "pdfjs-dist/build/pdf.worker.min.mjs",
    "tesseract.js/dist/worker.min.js",
    "tesseract.js/dist/worker.min.js.LICENSE.txt",
    "tesseract.js-core/tesseract-core-lstm.wasm.js",
    "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
  ])
    copyFileSync(
      join(root, "node_modules", source),
      join(assets, basename(source)),
    );
}
const hosted = Boolean(process.env.VERCEL || process.env.VERCEL_ENV);
const development = process.env.NODE_ENV === "development";
const local =
  !hosted &&
  (development ||
    process.env.FOLIO_TEST_MODE === "1" ||
    process.env.FOLIO_LOCAL_PROXY === "1");
if (!hosted && process.env.FOLIO_TEST_MODE !== "1" && existsSync("../../.env"))
  process.loadEnvFile("../../.env");

const origin = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!local || origin || key) {
  if (
    !origin ||
    !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(origin) ||
    !key?.startsWith("sb_publishable_") ||
    (process.env.SUPABASE_URL && process.env.SUPABASE_URL !== origin) ||
    (process.env.SUPABASE_PUBLISHABLE_KEY &&
      process.env.SUPABASE_PUBLISHABLE_KEY !== key)
  )
    throw Error(
      "Set matching public Supabase URL and publishable key before building",
    );
}
const proxy =
  local && process.env.FOLIO_DOCKER === "1"
    ? "http://api:8126"
    : "http://127.0.0.1:8126";
const policy = [
  "default-src 'self'",
  "base-uri 'none'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "frame-src 'none'",
  "form-action 'self'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'" +
    (development && local ? " 'unsafe-eval'" : ""),
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "worker-src 'self' blob:",
  "connect-src 'self' blob: data:" + (origin ? " " + origin : ""),
].join("; ");
export default {
  env: { NEXT_PUBLIC_FOLIO_LOCAL_AUTH: local && !origin ? "1" : "0" },
  async rewrites() {
    return local
      ? [{ source: "/api/:path*", destination: proxy + "/api/:path*" }]
      : [];
  },
  devIndicators: false,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: policy },
          {
            key: "Permissions-Policy",
            value:
              "camera=(), microphone=(), geolocation=(), usb=(), serial=(), hid=()",
          },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
    ];
  },
};
