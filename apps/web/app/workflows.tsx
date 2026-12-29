import { friendly } from "./friendly";
import { useState } from "react";
type Call = <T>(path: string, body: unknown) => Promise<T>;
type Options = { call: Call; refresh: () => Promise<unknown> };
export function Team({
  call,
  refresh,
  admin,
  user,
  clients,
}: {
  admin: boolean;
  user: string;
  clients: { id: string; name: string }[];
} & Options) {
  const [result, set] = useState("");
  const [access, choose] = useState("admin");
  return (
    <>
      <h2>Team members</h2>
      <button
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(user);
            set(
              "Account code copied. Only share it with your workspace administrator.",
            );
          } catch {
            set("Allow clipboard access and try again.");
          }
        }}
      >
        Copy my account code
      </button>
      {admin && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const actor_id = new FormData(e.currentTarget).get("id");
            if (
              !confirm(
                access !== "admin"
                  ? "Invite this account with the selected role and client access?"
                  : "Give this account full access to all clients, files, notes and decisions?",
              )
            )
              return;
            try {
              const r = await call<{ token: string }>("/invitations", {
                actor_id,
                access,
                clients: new FormData(e.currentTarget).getAll("client"),
              });
              set("Private code valid for 24 hours · " + r.token);
            } catch (e) {
              set(friendly(e));
            }
          }}
        >
          <label>
            Invite by account code
            <input
              type="password"
              autoComplete="off"
              name="id"
              required
              minLength={36}
              maxLength={36}
            />
          </label>
          <label>
            Access
            <select value={access} onChange={(e) => choose(e.target.value)}>
              <option value="admin">Administrator</option>
              <option value="recruiter">Recruiter</option>
              <option value="hiring_manager">Hiring manager</option>
              <option value="client_viewer">Client viewer</option>
            </select>
          </label>
          {["recruiter", "hiring_manager"].includes(access) &&
            clients.map((c) => (
              <label key={c.id}>
                <input type="checkbox" name="client" value={c.id} />
                {c.name}
              </label>
            ))}
          <button>
            {access === "admin"
              ? "Create admin invitation"
              : "Create invitation"}
          </button>
        </form>
      )}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const token = new FormData(e.currentTarget).get("code");
          try {
            await call("/invitations/accept", { token });
            await refresh();
            set("Workspace added to selector");
          } catch (e) {
            set(friendly(e));
          }
        }}
      >
        <label>
          Accept invitation
          <input name="code" required />
        </label>
        <button>Join workspace</button>
      </form>
      <p role="status">{result}</p>
    </>
  );
}
type Row = {
  row: number;
  name: string;
  error: string;
  duplicate?: boolean;
  document?: string;
};
export function Csv({
  call,
  refresh,
  roles,
}: Options & { roles: { id: string; name: string }[] }) {
  const [records, set] = useState<Row[]>([]),
    [error, message] = useState(""),
    [busy, wait] = useState(false);
  return (
    <details className="entry">
      <summary>Import CSV</summary>
      <form
        onChange={() => {
          set([]);
          message("");
        }}
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget),
            file = f.get("csv") as File;
          if (file.size > 1000000) {
            message("File exceeds 1 MB");
            return;
          }
          const confirm =
            (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") ===
            "confirm";
          wait(true);
          try {
            const rows = await call<Row[]>("/integrations/csv", {
              csv_text: await file.text(),
              name: f.get("name"),
              resume: f.get("resume"),
              versions: [f.get("role")],
              confirm,
            });
            set(rows);
            if (confirm) await refresh();
          } catch (e) {
            message(friendly(e));
          } finally {
            wait(false);
          }
        }}
      >
        <label>
          UTF-8 CSV · up to 100 rows
          <input name="csv" type="file" accept=".csv" required />
        </label>
        <div className="split">
          <label>
            Name column
            <input name="name" defaultValue="name" required />
          </label>
          <label>
            Text column
            <input name="resume" defaultValue="resume" required />
          </label>
        </div>
        <label>
          Role
          <select name="role" required>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
        <div className="row">
          <button disabled={busy}>Preview</button>
          {records.some((r) => !r.error && !r.document) && (
            <button className="green" value="confirm" disabled={busy}>
              Import valid rows
            </button>
          )}
        </div>
        <p role="status">{error}</p>
        {records.map((r) => (
          <p key={r.row}>
            {r.row} · {r.name} ·{" "}
            {r.error
              ? friendly(r.error)
              : r.duplicate
                ? "Existing file"
                : r.document
                  ? "Imported"
                  : "Valid"}
          </p>
        ))}
      </form>
    </details>
  );
}
export type Extract = {
  background?: {
    assessment: string;
    employment_months: number;
    sections: Record<string, string[]>;
    warnings: string[];
  };
  inference?: { state: string; passages?: { kind: string; quote: string }[] };
};
export function Background({ ex }: { ex?: Extract }) {
  const b = ex?.background;
  return (
    <>
      <h3>Documented background</h3>
      {b && (
        <>
          <small>
            As of {b.assessment} · {b.employment_months || "No"} dated
            employment months identified. Only explicit month ranges count.
          </small>
          {b.warnings.map((w, i) => (
            <p key={i}>{w}</p>
          ))}
          {Object.entries(b.sections).map(([name, lines]) => (
            <details className="entry" key={name}>
              <summary>{name}</summary>
              <pre>{lines.join("\n")}</pre>
            </details>
          ))}
        </>
      )}
      {ex?.inference?.passages?.length ? <h3>Supporting details</h3> : null}

      {ex?.inference?.passages?.map((p, i) => (
        <p key={i}>
          {p.kind} · {p.quote}
        </p>
      ))}
    </>
  );
}
