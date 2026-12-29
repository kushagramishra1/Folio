import assert from "node:assert/strict";
import test from "node:test";

for (const target of ["preview", "production"]) {
  test(
    target + " ignores local overrides and requires public auth settings",
    async () => {
      const saved = { ...process.env };
      try {
        Object.assign(process.env, {
          VERCEL_ENV: target,
          FOLIO_TEST_MODE: "1",
          FOLIO_LOCAL_PROXY: "1",
          NEXT_PUBLIC_API_URL: "http://127.0.0.1:8126",
          APP_ENV: "local",
        });
        for (const name of [
          "SUPABASE_URL",
          "SUPABASE_PUBLISHABLE_KEY",
          "NEXT_PUBLIC_SUPABASE_URL",
          "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
        ])
          delete process.env[name];
        const read = (mode) => import("./next.config.mjs?" + target + mode);
        await assert.rejects(read("missing"), /public Supabase/);
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY =
          "sb_publishable_fixture";
        process.env.NEXT_PUBLIC_SUPABASE_URL = "http://localhost:11434";
        await assert.rejects(read("local"), /public Supabase/);
        process.env.NEXT_PUBLIC_SUPABASE_URL = "https://fixture.supabase.co";
        const { default: config } = await read("valid");
        assert.deepEqual(await config.rewrites(), []);
        assert.equal(config.env.NEXT_PUBLIC_FOLIO_LOCAL_AUTH, "0");
        const headers = JSON.stringify(await config.headers());
        assert.ok(headers.includes("connect-src 'self'"));
        assert.doesNotMatch(headers, /localhost|127\.0\.0\.1|11434/);
      } finally {
        process.env = saved;
      }
    },
  );
}
