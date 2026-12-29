import { test, expect } from "@playwright/test";

test.skip(
  process.env.FOLIO_OTP_TEST !== "1",
  "Requires a Supabase-configured build with intercepted requests",
);
test("OTP signup, expiry, resend and isolated password recovery", async ({
  page,
}) => {
  const address = "synthetic@example.com";
  const calls: string[] = [];
  const unexpected: string[] = [];
  const publicOrigin =
    process.env.NEXT_PUBLIC_SUPABASE_URL ??
    (await page.request.get("/"))
      .headers()
      ["content-security-policy"]?.match(
        /https:\/\/[a-z0-9]+\.supabase\.co/,
      )?.[0];
  expect(Boolean(publicOrigin)).toBeTruthy();
  page.on("request", (request) => {
    const dest = new URL(request.url());
    if (dest.origin === "http://127.0.0.1:3126") {
      if (
        dest.pathname.startsWith("/api/") &&
        dest.pathname !== "/api/v1/auth/me"
      )
        unexpected.push("API route");
    } else if (
      dest.origin !== publicOrigin ||
      !dest.pathname.startsWith("/auth/v1/")
    )
      unexpected.push("external request");
  });
  const user = {
    id: crypto.randomUUID(),
    email: address,
    email_confirmed_at: new Date().toISOString(),
    user_metadata: {},
    app_metadata: {},
    aud: "authenticated",
    created_at: new Date().toISOString(),
  };
  const session = {
    user,
    access_token: "browser-test",
    refresh_token: "test-refresh",
    token_type: "bearer",
    expires_in: 3600,
  };
  let invalid = true,
    dashboard = false;
  await page.route(/^https:/, async (route) => {
    const req = route.request(),
      part = new URL(req.url()).pathname.split("/").pop()!;
    if (!req.url().includes("/auth/v1/")) return route.abort();
    const headers = {
      "Access-Control-Allow-Origin": "http://127.0.0.1:3126",
      "Access-Control-Allow-Headers": "*",
      "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
    };
    if (req.method() === "OPTIONS")
      return route.fulfill({ status: 204, headers });
    const body = req.postDataJSON() || {};
    calls.push(part + "-" + (body.type || ""));
    if (part === "signup") {
      expect(body.data).toEqual({
        full_name: "Folio Tester",
        organization_name: "Example",
      });
      return route.fulfill({
        headers,
        json: { ...user, email_confirmed_at: null },
      });
    }
    if (part === "verify" && invalid) {
      invalid = false;
      return route.fulfill({
        headers,
        status: 403,
        json: { code: 403, error_code: "otp_expired", msg: "Expired" },
      });
    }
    if (part === "verify" || part === "token")
      return route.fulfill({ headers, json: session });
    if (part === "user") return route.fulfill({ headers, json: user });
    return route.fulfill({ headers, json: {} });
  });
  await page.route("**/api/v1/**", async (route) => {
    dashboard = true;
    await route.fulfill({ json: { id: user.id, organizations: [] } });
  });
  await page.clock.install();
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/dashboard");
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  const label = (name: string) => page.getByLabel(name, { exact: true });
  const paste = () =>
    label("Digit 1").evaluate((el) => {
      const data = new DataTransfer();
      data.setData("text", "123456");
      el.dispatchEvent(
        new ClipboardEvent("paste", { clipboardData: data, bubbles: true }),
      );
    });
  await btn("Create account").click();
  await label("Full name").fill("Folio Tester");
  await label("Organization name").fill("Example");
  await label("Email").fill(address);
  const pass = crypto.randomUUID();
  await btn("Show passwords").click();
  await expect(label("Password")).toHaveAttribute("type", "text");
  await btn("Hide passwords").click();
  await expect(label("Confirm password")).toHaveAttribute("type", "password");
  await label("Password").fill(pass);
  await label("Confirm password").fill(pass + "x");
  await btn("Create account").click();
  await expect(page.getByText("Passwords do not match.")).toBeVisible();
  await label("Confirm password").fill(pass);
  await btn("Create account").click();
  await expect(label("Digit 1")).toBeVisible();
  await expect(page.locator("body")).not.toContainText(address);
  await label("Digit 1").press("1");
  await expect(label("Digit 2")).toBeFocused();
  await page.keyboard.press("Backspace");
  await expect(label("Digit 1")).toBeFocused();
  await paste();
  await btn("Verify OTP").click();
  await expect(page.getByText(/invalid, expired/)).toBeVisible();
  await expect(page.getByRole("button", { name: /Resend OTP/ })).toBeDisabled();
  await page.clock.fastForward(601000);
  await expect(btn("Verify OTP")).toBeDisabled();
  await btn("Resend OTP").click();
  await expect.poll(() => calls.includes("resend-signup")).toBeTruthy();
  await paste();
  await btn("Verify OTP").click();
  await expect.poll(() => dashboard).toBeTruthy();
  expect(calls).toContain("verify-email");
  expect(unexpected).toEqual([]);
  dashboard = false;
  await page.reload();
  await expect.poll(() => dashboard).toBeTruthy();
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await btn("Forgot password?").click();
  await label("Email").fill(address);
  dashboard = false;
  await btn("Send code").click();
  await expect(label("Digit 1")).toBeVisible();
  await page.clock.fastForward(61000);
  await btn("Resend OTP").click();
  await expect.poll(() => calls.filter((x) => x === "recover-").length).toBe(2);
  await paste();
  await btn("Verify OTP").click();
  await expect(label("New password")).toBeVisible();
  expect(calls).toContain("verify-recovery");
  expect(dashboard).toBe(false);
  const next = crypto.randomUUID();
  await label("New password").fill(next);
  await btn("Show passwords").click();
  await expect(label("New password")).toHaveAttribute("type", "text");
  await btn("Hide passwords").click();
  await label("Confirm new password").fill(next);
  await btn("Update password").click();
  await expect(
    page.getByText("Password updated", { exact: true }),
  ).toBeVisible();
  expect(calls).toContain("logout-");
  expect(dashboard).toBe(false);
  await btn("Back to sign in").click();
  await label("Password").fill(next);
  await btn("Sign in").click();
  await expect.poll(() => dashboard).toBeTruthy();
  expect(unexpected).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("login failures and recovery rate limits", async ({ page }) => {
  const email = "test@example.com";
  let failure = "invalid_credentials";
  await page.route(/^https:/, async (route) => {
    const headers = {
      "Access-Control-Allow-Origin": "http://127.0.0.1:3126",
      "Access-Control-Allow-Headers": "*",
      "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
    };
    if (route.request().method() === "OPTIONS")
      return route.fulfill({ status: 204, headers });
    if (failure === "network") return route.abort("internetdisconnected");
    const status =
      failure === "over_email_send_rate_limit"
        ? 429
        : failure === "unexpected_failure"
          ? 500
          : 400;
    return route.fulfill({
      status,
      headers,
      json: { code: status, error_code: failure, msg: "Test failure" },
    });
  });
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(crypto.randomUUID());
  await button("Sign in").click();
  await expect(page.getByText("Incorrect email or password.")).toBeVisible();
  failure = "email_not_confirmed";
  await button("Sign in").click();
  await expect(page.getByText(/email is unverified/)).toBeVisible();
  failure = "over_email_send_rate_limit";
  await button("Resend OTP").click();
  await expect(page.getByText(/Too many requests/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Resend OTP in/ }),
  ).toBeDisabled();
  await button("Change email").click();
  await expect(page.getByLabel("Full name")).toBeVisible();
  await button("Back to sign in").click();
  await button("Forgot password?").click();
  failure = "unexpected_failure";
  await button("Send code").click();
  await expect(page.getByRole("status")).toContainText(/email|service/i);
  failure = "network";
  await button("Send code").click();
  await expect(page.getByText(/Connection interrupted/)).toBeVisible();
});
