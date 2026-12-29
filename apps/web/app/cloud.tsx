"use client";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { useState, type FormEvent } from "react";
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

export function CloudLogin({ client }: { client: SupabaseClient }) {
  const [mode, change] = useState<
    | "Sign in"
    | "Create account"
    | "Verify email"
    | "Forgot password"
    | "Reset password"
  >("Sign in");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, show] = useState("");
  const otp = mode === "Verify email" || mode === "Reset password";
  async function perform(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    show("");
    try {
      await action();
    } catch (e) {
      show(e instanceof Error ? e.message : "Please retry");
    } finally {
      setBusy(false);
    }
  }
  async function send() {
    const recovery = mode === "Reset password" || mode === "Forgot password";
    const { error } = recovery
      ? await client.auth.resetPasswordForEmail(email)
      : await client.auth.resend({ type: "signup", email });
    if (error) throw error;
    change(recovery ? "Reset password" : "Verify email");
    show("Check your inbox for a six-digit code.");
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const password = String(data.get("password"));
    const token = String(data.get("otp"));
    void perform(async () => {
      if (mode === "Forgot password") return send();
      if (mode === "Reset password") {
        // Keep the recovery session separate until the password change succeeds.
        const temp = createClient(url!, key!, {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
            detectSessionInUrl: false,
            storageKey: "folio-recovery",
          },
        });
        const result = await temp.auth.verifyOtp({
          email,
          token,
          type: "recovery",
        });
        if (result.error) throw result.error;
        try {
          const { error } = await temp.auth.updateUser({ password });
          if (error) throw error;
        } finally {
          await temp.auth.signOut();
        }
        change("Sign in");
        show("Password updated. Sign in again.");
        return;
      }
      if (otp) {
        const { error } = await client.auth.verifyOtp({
          email,
          token,
          type: "signup",
        });
        if (error) throw error;
        return;
      }
      if (mode === "Create account") {
        const { error } = await client.auth.signUp({ email, password });
        if (error) throw error;
        change("Verify email");
        show("Check your email for a six-digit code.");
        return;
      }
      const { error } = await client.auth.signInWithPassword({
        email,
        password,
      });
      if (error) throw error;
    });
  }
  return (
    <form className="auth panel pad" onSubmit={submit}>
      <h2>{mode}</h2>
      <label>
        Email
        <input
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </label>
      {otp && (
        <label>
          Email code
          <input
            name="otp"
            autoComplete="one-time-code"
            inputMode="numeric"
            required
            pattern="[0-9]{6}"
          />
        </label>
      )}
      {mode !== "Verify email" && mode !== "Forgot password" && (
        <label>
          {mode === "Reset password" ? "New password" : "Password"}
          <input
            key={mode}
            type="password"
            name="password"
            required
            minLength={8}
            autoComplete={
              mode === "Sign in" ? "current-password" : "new-password"
            }
          />
        </label>
      )}
      <p role="status">{message}</p>
      <div className="row">
        <button className="green" disabled={busy}>
          {mode === "Forgot password" ? "Send code" : mode}
        </button>
        <button
          type="button"
          className="plain"
          disabled={busy}
          onClick={() => {
            show("");
            change(mode === "Sign in" ? "Create account" : "Sign in");
          }}
        >
          {mode === "Sign in" ? "Create account" : "Sign in"}
        </button>
      </div>
      {otp && (
        <button type="button" disabled={busy} onClick={() => perform(send)}>
          Resend code
        </button>
      )}
      {mode === "Sign in" && (
        <>
          <button
            className="plain"
            type="button"
            onClick={() => change("Forgot password")}
          >
            Forgot password?
          </button>
          <button
            type="button"
            className="plain"
            onClick={() => change("Verify email")}
          >
            Verify email
          </button>
        </>
      )}
    </form>
  );
}

type Outcome = components["schemas"]["UploadOutcome"];
export async function directUpload(
  form: FormData,
  request: <T>(path: string, body: unknown) => Promise<T>,
) {
  const rows: Outcome[] = [];
  for (const file of form.getAll("files") as File[]) {
    try {
      const ticket = await request<{ id: string; url: string }>("/uploads", {
        filename: file.name,
        size: file.size,
        versions: form.getAll("versions"),
      });
      const response = await fetch(ticket.url, {
        method: "PUT",
        headers: { "Content-Type": "application/octet-stream", apikey: key! },
        body: file,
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
