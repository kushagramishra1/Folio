export function friendly(value: unknown, status?: number) {
  const m =
    value instanceof Error
      ? value.message
      : typeof value === "string"
        ? value
        : "";
  if (m === "Invalid name or missing resume")
    return "Invalid name or missing resume. Check both columns for this row.";
  if (m === "Invalid CSV quoting or width")
    return "Check that each row has the same number of columns and matching quotation marks.";
  if (m === "Limit 100 CSV records")
    return "Choose a spreadsheet with up to 100 candidates.";
  if (/Approve at least one skill/.test(m))
    return "Enter at least one skill and approve the job requirements.";
  if (/Unsupported|damaged|oversized|file type/i.test(m))
    return "Choose a supported file under 8 MB and make sure it opens.";
  if (/Original pending/.test(m))
    return "This file is not available for download yet.";
  if (/role changed|Select current open roles/i.test(m))
    return "Refresh the page and choose an open job.";
  if (/invalid credentials/i.test(m)) return "Incorrect email or password.";
  if (status === 401) return "Please sign in again to continue.";
  if (status === 403)
    return "You don’t have access to this action. Ask your workspace administrator.";
  if (status === 429)
    return "Too many attempts. Wait a minute before trying again.";
  if (status === 413) return "This file is too large. Choose a smaller file.";
  if (/failed to fetch|network|offline|connect to/i.test(m))
    return "We couldn’t connect. Check your connection and try again.";
  if (/otp.*expired/i.test(m))
    return "Your verification code has expired. Request a new code.";
  if (/provider|inference|gemini|groq/i.test(m))
    return "Analysis is temporarily unavailable. Please try again later.";
  if (
    /parsing|corrupt|malformed|unable to read|could not read|cannot read/i.test(
      m,
    )
  )
    return "We couldn’t read this resume. Try a clearer copy.";
  if (/duplicate key violation/i.test(m)) return "This record already exists.";
  if (/review changed|stage changed/i.test(m))
    return "This record has changed. Refresh before trying again.";
  if (/rescreen/i.test(m))
    return "Screen again with the current job requirements first.";
  if (status === 409)
    return "Refresh the page and check this item before trying again.";
  if (status === 422 || status === 400)
    return "Check the information you entered and try again.";
  if (
    !status &&
    /^(Application service unavailable|Sign out failed|Choose |Enter |Only |Unable to read|Check |Offline|Please |We couldn’t|You don’t|Too many|Analysis is|This (record|file|item)|Screen again|Try |Your verification|Refresh |No (file|text)|Invalid (email|password)|Use |Upload )/i.test(
      m,
    ) &&
    m.length < 180 &&
    !/[{}]|postgres|stack|uuid|https?:|[a-f0-9]{8}-|supabase|traceback/i.test(m)
  )
    return m;
  return "Something went wrong. Please try again.";
}
export const stageLabel = (stage?: string) =>
  ({
    Queued: "Waiting to start",
    Parsing: "Reading your resume",
    Matching: "Matching skills to jobs",
    Completed: "Completed",
    Failed: "Failed",
    Cancelled: "Cancelled",
    "Needs review": "Needs review",
  })[stage || ""] || "Waiting for results";
export function day(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
export function relative(date: Date) {
  const now = new Date(),
    minutes = Math.floor((+now - +date) / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60)
    return minutes + " minute" + (minutes === 1 ? "" : "s") + " ago";
  if (day(now) === day(date)) {
    const h = Math.floor(minutes / 60);
    return h + " hour" + (h === 1 ? "" : "s") + " ago";
  }
  now.setDate(now.getDate() - 1);
  return day(now) === day(date)
    ? "Yesterday"
    : date.toLocaleDateString(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
}
