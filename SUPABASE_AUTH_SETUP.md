# Email and session setup

1. Authentication → Providers → Email. Enable email/password and Confirm email, disable anonymous accounts, set password minimum to at least eight characters. Use an asymmetric ES256 or RS256 signing key in JWT Signing Keys. Existing legacy symmetric projects require a planned signing key rotation. FastAPI uses the project's JWKS, issuer, authenticated audience, role, expiry and subject.
2. URL Configuration → Site URL. Set the exact HTTPS production origin. Allow that origin with /dashboard and the exact http://127.0.0.1:3126/dashboard for development if needed. Avoid wildcard production redirects. This client submits codes directly and ignores auth tokens in URLs.
3. Email settings → OTP length 6 and expiry 600 seconds. In Email Templates → Confirm signup use subject “Confirm your Folio account” and the following HTML.

~~~html
<p>Your Folio verification code is <strong>{{ .Token }}</strong>.</p>
<p>It expires in 10 minutes. Ignore this message if you did not request it.</p>
~~~

4. In Reset Password set subject “Reset your Folio password” and use the following HTML.

~~~html
<p>Enter <strong>{{ .Token }}</strong> to change your Folio password within 10 minutes.</p>
<p>If you did not request this, ignore this email.</p>
~~~

5. In a dedicated Gmail account enable two-step verification. Generate an [app password](https://myaccount.google.com/apppasswords) named Folio if permitted. In Supabase Authentication → SMTP enable custom SMTP, set sender name Folio AI, sender and username to that mailbox, host smtp.gmail.com, port 587 with STARTTLS and the app password. Keep this only in Supabase. Use port 465 with implicit TLS if needed. If the account forbids app passwords, use an approved SMTP mailbox. In Rate Limits start with a 60-second resend interval and a conservative hourly email quota within sender limits. Default SMTP restricts recipients. See [Supabase SMTP](https://supabase.com/docs/guides/auth/auth-smtp) and [template variables](https://supabase.com/docs/guides/auth/auth-email-templates).
6. With permission to email a test mailbox, sign up, check invalid and expired codes, resend, verify and confirm the first workspace. Reload and sign out. Use Forgot password, enter the recovery code and new password, then sign in again. Check that a revoked refresh session cannot be restored. Access tokens remain valid until expiry. Keep JWT lifetime short enough for your revocation requirements.

The app renders a public shell. The Supabase JS client persists and refreshes sessions in the browser. No private data is server-rendered. API checks protect the records. The first authenticated /auth/me request provisions the profile and default workspace in one transaction. Admins can invite verified account IDs. An invitation expires after 24 hours. Share the one-time code privately.

## OTP integration checks

The installed Supabase JS SDK accepts email verification with type email and recovery with type recovery. Signup metadata supplies display labels only. FastAPI verifies the issuer, signature, audience, expiry, confirmed email and active Auth session. The first verified profile request provisions a fresh workspace only when there is no existing membership. Do not grant browser roles access to the auth schema.

Recovery uses an isolated in-memory client. Reloading during recovery requires restarting the flow. The UI uses a ten-minute clock from the successful send response and a one-minute resend delay. Supabase decides actual validity. Invalid, reused and expired codes may receive the same error response.

To run the browser interception tests, build and start the Supabase-configured web app on 127.0.0.1 port 3126. From apps/web in a separate PowerShell terminal run the following. The test intercepts external HTTPS requests and uses a synthetic account.

~~~powershell
$env:FOLIO_OTP_TEST="1"
npm.cmd test -- otp.spec.ts --workers=1
Remove-Item Env:FOLIO_OTP_TEST
~~~
