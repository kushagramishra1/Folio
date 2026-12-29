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
