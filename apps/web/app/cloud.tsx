"use client";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { components } from "./schema";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const cloud =
  url && key
    ? createClient(url, key, {
        auth: {
          detectSessionInUrl: false,
          persistSession: true,
          autoRefreshToken: true,
        },
      })
    : null;

type Step =
  | "Sign in"
  | "Create account"
  | "Verify email"
  | "Forgot password"
  | "Verify recovery code"
  | "Create new password"
  | "Password updated";
const empty = () => Array<string>(6).fill("");
function Code({
  digits,
  set,
}: {
  digits: string[];
  set: (values: string[]) => void;
}) {
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  function fill(index: number, text: string) {
    const chars = text.replace(/\D/g, "").slice(0, 6);
    const start = chars.length === 6 ? 0 : index;
    const next = [...digits];
    if (!text) next[index] = "";
    for (let n = 0; n < chars.length && start + n < 6; n++)
      next[start + n] = chars[n];
    set(next);
    inputs.current[Math.min(5, start + chars.length)]?.focus();
  }
  return (
    <div
      className="folio-code"
      role="group"
      aria-label="Six-digit verification code"
    >
      {digits.map((digit, i) => (
        <input
          key={i}
          ref={(el) => {
            inputs.current[i] = el;
          }}
          aria-label={"Digit " + (i + 1)}
          value={digit}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          autoFocus={i === 0}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => fill(i, e.target.value)}
          onPaste={(e) => {
            e.preventDefault();
            fill(i, e.clipboardData.getData("text"));
          }}
          onKeyDown={(e) => {
            if (e.key === "Backspace" && !digit && i) {
              e.preventDefault();
              fill(i - 1, "");
            }
            if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
              e.preventDefault();
              inputs.current[i + (e.key === "ArrowLeft" ? -1 : 1)]?.focus();
            }
          }}
        />
      ))}
    </div>
  );
}
function friendly(err: unknown) {
  const { code, status } = (err || {}) as { code?: string; status?: number };
  if (status === 429 || code?.startsWith("over_"))
    return "Too many requests. Wait before trying again.";
  if (
    code === "otp_expired" ||
    code === "otp_disabled" ||
    code === "invalid_otp"
  )
    return "That code is invalid, expired or already used. Check the latest email or request a new code.";
  if (code === "weak_password")
    return "Use a stronger password with a mix of letters, numbers and symbols.";
  if (code === "same_password")
    return "Choose a password different from your previous one.";
  if (code === "invalid_credentials") return "Incorrect email or password.";
  if (code === "email_not_confirmed")
    return "Verify your email before signing in.";
  if (status === 401 || code === "session_not_found")
    return "Your session expired. Start again.";
  if (status && status >= 500)
    return "The service could not complete your request. If the email did not arrive, try again later.";
  if (code === "unexpected_failure")
    return "Email delivery failed. Please try again later.";
  if (!status)
    return "Connection interrupted. Unable to connect to the authentication service. Please retry.";
  return "Check your details and try again.";
}
export function CloudLogin({ client }: { client: SupabaseClient }) {
  const [step, change] = useState<Step>("Sign in");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, show] = useState("");
  const [digits, setDigits] = useState(empty);
  const [retryAt, delayResend] = useState(0);
  const [sent, setSent] = useState(0);
  const [now, tick] = useState(Date.now);
  const [password, setPassword] = useState("");
  const [visible, reveal] = useState(false);
  const recovery = useRef<SupabaseClient | null>(null);
  const signup = step === "Create account",
    login = step === "Sign in",
    reset = step === "Create new password",
    forgot = step === "Forgot password",
    recover = step === "Verify recovery code",
    otp = recover || step === "Verify email";
  const elapsed = Math.max(0, Math.floor((now - sent) / 1000));
  const remaining = Math.max(0, 600 - elapsed),
    cooldown = Math.max(0, Math.ceil((retryAt - now) / 1000));
  const address = email.trim();
  const masked = address.replace(/^(.).*(@.*)$/, "$1•••$2");
  useEffect(() => {
    if (step === "Password updated") {
      const timeout = setTimeout(() => {
        change("Sign in");
        show("Password updated. Sign in with your new password.");
      }, 5000);
      return () => clearTimeout(timeout);
    }
    if (!otp) return;
    const id = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(id);
  }, [otp, step]);
  function go(next: Step, notice = "") {
    change(next);
    show(notice);
    setDigits(empty());
    setPassword("");
    reveal(false);
  }
  function challenge(isRecovery: boolean) {
    const stamp = Date.now();
    tick(stamp);
    setSent(stamp);
    delayResend(stamp + 60000);
    go(
      isRecovery ? "Verify recovery code" : "Verify email",
      isRecovery
        ? "If an account exists, a recovery code has been sent."
        : "Check your email for a six-digit code.",
    );
  }
  async function perform(action: () => Promise<void>) {
    if (busy) return;
    show("");
    setBusy(true);
    try {
      await action();
    } catch (err) {
      if (otp) setDigits(empty());
      if ((err as { status?: number })?.status === 429 && otp)
        delayResend(Date.now() + 60000);
      show(friendly(err));
    } finally {
      setBusy(false);
    }
  }
  async function send() {
    const { error } =
      forgot || recover
        ? await client.auth.resetPasswordForEmail(address)
        : await client.auth.resend({ type: "signup", email: address });
    if (error && error.code !== "user_not_found") throw error;
    challenge(forgot || recover);
  }
  async function verify() {
    // Recovery tokens stay in memory on a separate client with no dashboard listener.
    const target = recover
      ? createClient(url!, key!, {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
            detectSessionInUrl: false,
            storageKey: "folio-recovery",
          },
        })
      : client;
    const { data, error } = await target.auth.verifyOtp({
      email: address,
      token: digits.join(""),
      type: recover ? "recovery" : "email",
    });
    if (error) throw error;
    if (
      !data.session?.access_token ||
      !data.user?.email_confirmed_at ||
      data.session.user.id !== data.user.id ||
      data.user.email?.toLowerCase() !== address.toLowerCase()
    ) {
      await target.auth.signOut({ scope: "local" });
      show("Verification failed. Request another code.");
      return;
    }
    if (recover) {
      recovery.current = target;
      go("Create new password");
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    void perform(async () => {
      if (otp) {
        if (digits.join("").length !== 6 || Date.now() - sent >= 600000)
          return show("Request a new code to continue.");
        return verify();
      }
      if (forgot) return send();
      if (!login) {
        if (password.length < 8 || !password.trim())
          return show("Use at least eight characters.");
        if (password !== f.get("confirm"))
          return show("Passwords do not match.");
      }
      if (reset) {
        const temp = recovery.current;
        if (!temp)
          return go(
            "Forgot password",
            "Your recovery session expired. Request a new code.",
          );
        const { error } = await temp.auth.updateUser({ password });
        if (error) {
          if (
            error.status === 401 ||
            error.code === "session_not_found" ||
            error.code === "bad_jwt"
          ) {
            recovery.current = null;
            return go(
              "Forgot password",
              "Your recovery session expired. Request a new code.",
            );
          }
          throw error;
        }
        recovery.current = null;
        const signout = await temp.auth.signOut();
        go(
          "Password updated",
          signout.error
            ? "Password changed. Remote sign-out could not be confirmed."
            : "Sign in with your new password.",
        );
        return;
      }
      if (signup) {
        const full_name = String(f.get("fullName")).trim(),
          organization_name = String(f.get("organization")).trim();
        if (!full_name || !organization_name)
          return show("Enter your full name and organization.");
        const { error } = await client.auth.signUp({
          email: address,
          password,
          options: { data: { full_name, organization_name } },
        });
        if (error) throw error;
        challenge(false);
        return;
      }
      const { data, error } = await client.auth.signInWithPassword({
        email: address,
        password,
      });
      if (error?.code === "email_not_confirmed") {
        go("Verify email", "Your email is unverified. Request a new code.");
        setSent(0);
        return;
      }
      if (error) throw error;
      if (!data.session || !data.user?.email_confirmed_at) {
        await client.auth.signOut({ scope: "local" });
        show("Verify your email before signing in.");
      }
    });
  }
  const strength =
    password.length < 8
      ? "Too short"
      : password.length >= 12 &&
          /[A-Z]/.test(password) &&
          /\d/.test(password) &&
          /[^a-z0-9]/i.test(password)
        ? "Strong"
        : password.length >= 10
          ? "Good"
          : "Fair";
  if (step === "Password updated")
    return (
      <section className="auth panel pad folio-auth" role="status">
        <h2>Password updated</h2>
        <p>{message}</p>
        <button className="green" onClick={() => go("Sign in")}>
          Back to sign in
        </button>
      </section>
    );
  return (
    <form
      key={step}
      onSubmit={submit}
      className="auth panel pad folio-auth"
      aria-busy={busy}
    >
      <h2>{step}</h2>
      <fieldset disabled={busy}>
        {signup && (
          <>
            <label>
              Full name
              <input
                name="fullName"
                autoComplete="name"
                required
                maxLength={120}
              />
            </label>
            <label>
              Organization name
              <input
                name="organization"
                autoComplete="organization"
                required
                maxLength={120}
              />
            </label>
          </>
        )}
        {!otp && !reset && (
          <label>
            Email
            <input
              type="email"
              autoComplete="email"
              required
              maxLength={254}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
        )}
        {otp && (
          <>
            <p>
              Enter the code for <strong>{masked}</strong>.
            </p>
            <Code digits={digits} set={setDigits} />
            <small>
              {remaining
                ? "Code expires in " +
                  Math.floor(remaining / 60) +
                  ":" +
                  String(remaining % 60).padStart(2, "0")
                : "Request a new code to continue."}
            </small>
          </>
        )}
        {(login || signup || reset) && (
          <>
            <label>
              {reset ? "New password" : "Password"}
              <input
                type={visible ? "text" : "password"}
                autoComplete={login ? "current-password" : "new-password"}
                required
                maxLength={256}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            {!login && (
              <>
                {password && (
                  <small aria-live="polite">Strength · {strength}</small>
                )}
                <label>
                  {reset ? "Confirm new password" : "Confirm password"}
                  <input
                    name="confirm"
                    required
                    autoComplete="new-password"
                    type={visible ? "text" : "password"}
                  />
                </label>
              </>
            )}
            <button
              type="button"
              className="plain"
              aria-pressed={visible}
              onClick={() => reveal(!visible)}
            >
              {visible ? "Hide passwords" : "Show passwords"}
            </button>
          </>
        )}
        {message && <p role="status">{message}</p>}
        <button
          className="green"
          disabled={
            busy || (otp && (!remaining || digits.join("").length !== 6))
          }
        >
          {busy
            ? "Please wait…"
            : otp
              ? "Verify OTP"
              : forgot
                ? "Send code"
                : reset
                  ? "Update password"
                  : step}
        </button>
        {otp && (
          <>
            <button
              type="button"
              disabled={!!cooldown}
              onClick={() => perform(send)}
            >
              Resend OTP{cooldown ? " in " + cooldown + "s" : ""}
            </button>
            <button
              type="button"
              className="plain"
              onClick={() => go(recover ? "Forgot password" : "Create account")}
            >
              Change email
            </button>
          </>
        )}
        {login && (
          <button
            type="button"
            className="plain"
            onClick={() => go("Forgot password")}
          >
            Forgot password?
          </button>
        )}
        <button
          type="button"
          className="plain"
          onClick={() => {
            if (recovery.current) {
              void recovery.current.auth.signOut({ scope: "local" });
              recovery.current = null;
            }
            go(login ? "Create account" : "Sign in");
          }}
        >
          {login ? "Create account" : "Back to sign in"}
        </button>
      </fieldset>
    </form>
  );
}

type Outcome = components["schemas"]["UploadOutcome"];
export async function directUpload(
  form: FormData,
  request: <T>(path: string, body: unknown) => Promise<T>,
  textOnly: boolean,
) {
  const rows: Outcome[] = [];
  for (const file of form.getAll("files") as File[]) {
    try {
      const upload = textOnly
        ? await (await import("./reader")).textFile(file)
        : file;
      const ticket = await request<{ id: string; url: string }>("/uploads", {
        filename: upload.name,
        size: upload.size,
        versions: form.getAll("versions"),
      });
      const target = new URL(ticket.url);
      if (
        target.origin !== url ||
        !target.pathname.startsWith("/storage/v1/object/upload/sign/")
      )
        throw Error("Invalid storage destination.");
      const response = await fetch(target, {
        redirect: "error",
        method: "PUT",
        headers: { "Content-Type": "application/octet-stream", apikey: key! },
        body: upload,
      }).catch(() => {
        throw Error("Unable to connect to private storage. Retry this file.");
      });
      if (!response.ok) throw Error("Storage upload failed. Retry this file.");
      rows.push(
        await request<Outcome>("/uploads/" + ticket.id + "/complete", {}),
      );
    } catch (e) {
      rows.push({
        duplicate: false,
        filename: file.name,
        error: e instanceof Error ? e.message : "Retry upload",
      });
    }
  }
  return rows;
}
