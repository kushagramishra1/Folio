import { useState, type ReactNode } from "react";
import {
  BriefcaseBusiness,
  CalendarDays,
  FileText,
  MessageSquare,
  ScanLine,
  Bookmark,
  Users,
} from "lucide-react";
import type { Data, EventRow, Doc } from "./page";
import { day, relative } from "./friendly";
const labels: Record<string, string> = {
  "Created workspace": "Workspace created",
  "Saved client": "Client saved",
  "Saved criteria": "Job saved",
  "Shared shortlist": "Shortlist shared",
  "Revoked share": "Sharing stopped",
  "Opened presentation": "Shared shortlist viewed",
  "Accepted invitation": "A team member joined",
  "Generated report": "Report exported",
  "Deleted original": "Original resume removed",
  "Downloaded original": "Original resume downloaded",
  "Demo created": "Demo workspace created",
};
const index = <T extends { id: string }>(rows: T[]) =>
  new Map(rows.map((r) => [r.id, r]));
export function present(data: Data, name: (doc: Doc) => string) {
  const apps = index(data.applications),
    jobs = index(data.roles),
    docs = index(data.documents),
    clients = index(data.clients);
  // A job target contains an application and a specific set of criteria.
  // Multiple jobs can target the same pair. Leave ambiguous records separate.
  const operations = new Map<string, string | undefined>();
  for (const task of data.jobs) {
    for (const [app, version] of task.targets || []) {
      const key = app + "/" + version;
      operations.set(key, operations.has(key) ? undefined : task.id);
    }
  }
  return data.events
    .slice()
    .reverse()
    .flatMap((e) => {
      const app = apps.get(e.subject),
        doc = app && docs.get(app.doc),
        job = jobs.get(app?.role || e.subject),
        client = clients.get(job?.client || e.subject);
      const who = doc ? name(doc) : "Candidate",
        role = e.details.role || job?.title,
        forJob = role ? " for " + role : "";
      let title = labels[e.action],
        Icon = Users;
      switch (e.action) {
        case "Decision":
          title =
            who +
            (e.details.status === "Shortlisted"
              ? " shortlisted"
              : " moved to " + (e.details.status || "a new stage")) +
            forJob;
          Icon = Bookmark;
          break;
        case "Screened":
          title = who + " screened" + forJob;
          Icon = ScanLine;
          break;
        case "Note":
        case "Question":
        case "Correction":
        case "Feedback":
          title =
            {
              Note: "Recruiter note added",
              Question: "Interview question saved",
              Correction: "Correction recorded",
              Feedback: "Feedback added",
            }[e.action] +
            " for " +
            who;
          Icon = MessageSquare;
          break;
        case "Interview":
          title =
            (schedule(e)
              ? "Interview scheduled with "
              : "Interview details added for ") + who;
          Icon = CalendarDays;
          break;
        case "Cancel interview":
          title = "Interview cancelled for " + who;
          Icon = CalendarDays;
          break;
        case "Saved criteria":
          Icon = BriefcaseBusiness;
          if (role) title = role + " saved";
          break;
        case "Saved client":
          if (client) title = client.name + " saved";
          break;
        case "Generated report":
          if (job) title = job.title + " report exported";
          Icon = FileText;
          break;
      }
      if (!title) return [];
      const operation =
        e.action === "Screened" && app && e.details.version
          ? operations.get(app.id + "/" + e.details.version)
          : undefined;
      return [{ e, Icon, title, app, job, doc, client, who, role, operation }];
    });
}
type Items = ReturnType<typeof present>;
export function Activity({
  items,
  open,
  limit,
  detail,
}: {
  items: Items;
  open?: (id: string) => void;
  limit?: number;
  detail?: (e: EventRow) => ReactNode;
}) {
  const [job, setJob] = useState(""),
    [person, setPerson] = useState(""),
    [client, setClient] = useState(""),
    [date, setDate] = useState(""),
    [q, setSearch] = useState(""),
    [max, setLimit] = useState(25);
  const options = (key: "job" | "doc" | "client") =>
    Array.from(
      new Map(
        items.flatMap((i) =>
          i[key]
            ? [
                [
                  i[key].id,
                  key === "job"
                    ? i.job!.title
                    : key === "doc"
                      ? i.who
                      : i.client!.name,
                ] as const,
              ]
            : [],
        ),
      ),
    );
  const matches = items.filter(
    (i) =>
      (!job || job === i.job?.id) &&
      (!person || person === i.doc?.id) &&
      (!client || client === i.client?.id) &&
      (!date || day(new Date(i.e.created)) === date) &&
      (!q ||
        [i.title, i.role, i.client?.name, i.e.action]
          .join(" ")
          .toLowerCase()
          .includes(q.toLowerCase())),
  );
  const grouped = new Map<string, Items>();
  for (const item of matches) {
    const key = item.operation || item.e.id;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key)!.push(item);
  }
  const list = Array.from(grouped.values());
  return (
    <div className="timeline">
      {!limit && !detail && (
        <div className="filters" onChange={() => setLimit(25)}>
          <input
            aria-label="Search"
            placeholder="Search activity"
            value={q}
            onChange={(e) => setSearch(e.target.value)}
          />
          {(
            [
              ["job", job, setJob, "jobs"],
              ["doc", person, setPerson, "candidates"],
              ["client", client, setClient, "clients"],
            ] as const
          ).map(([key, val, set, label]) => (
            <select
              key={key}
              aria-label={"Filter " + label}
              value={val}
              onChange={(e) => set(e.target.value)}
            >
              <option value="">All {label}</option>
              {options(key).map(([id, text]) => (
                <option key={id} value={id}>
                  {text}
                </option>
              ))}
            </select>
          ))}
          <input
            type="date"
            aria-label="Activity date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
          {(job || person || client || date || q) && (
            <button
              onClick={() => {
                setJob("");
                setPerson("");
                setClient("");
                setDate("");
                setSearch("");
              }}
            >
              Clear filters
            </button>
          )}
        </div>
      )}
      {list.slice(0, limit || max).map((group) => {
        const { e, Icon, title, role, client, app, who } = group[0];
        if (group.length > 1)
          return (
            <div className="entry update" key={e.id}>
              <span className="glyph">
                <Icon size={17} />
              </span>
              <details>
                <summary>
                  {who} screened for {group.length} jobs
                </summary>
                {group.map((item) => (
                  <button
                    key={item.e.id}
                    className="link"
                    onClick={() => item.app && open?.(item.app.id)}
                  >
                    {item.role} · {item.client?.name}
                  </button>
                ))}
              </details>
              <time
                dateTime={e.created}
                title={new Date(e.created).toLocaleString()}
                aria-label={new Date(e.created).toLocaleString()}
              >
                {relative(new Date(e.created))}
              </time>
            </div>
          );
        const at = new Date(e.created);
        return (
          <div className="entry update" key={e.id}>
            <span className="glyph">
              <Icon size={17} />
            </span>
            <div>
              {app && open ? (
                <button className="link" onClick={() => open(app.id)}>
                  {title}
                </button>
              ) : (
                <b>{title}</b>
              )}
              <small>
                {[
                  role && !title.includes(role) ? role : "",
                  client && !title.includes(client.name) ? client.name : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </small>
              {detail?.(e)}
            </div>
            <time
              dateTime={e.created}
              title={at.toLocaleString()}
              aria-label={at.toLocaleString()}
            >
              {relative(at)}
            </time>
          </div>
        );
      })}
      {!list.length && (
        <p className="sub">
          {items.length
            ? "No activity matches these filters."
            : "Hiring updates will appear here."}
        </p>
      )}
      {!limit && list.length > max && (
        <button onClick={() => setLimit(max + 25)}>Show more</button>
      )}
    </div>
  );
}
export function schedule(e: EventRow) {
  const found =
    /^Interview on (\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z) with (.+)$/.exec(
      e.details.reason || "",
    );
  if (
    e.action === "Interview" &&
    found &&
    Number.isFinite(Date.parse(found[1]))
  )
    return { date: new Date(found[1]), host: found[2] };
}
export function meetings(items: Items) {
  const seen = new Set<string>(),
    now = new Date();
  return items
    .flatMap((i) => {
      if (!i.app || !["Interview", "Cancel interview"].includes(i.e.action))
        return [];
      const slot = schedule(i.e),
        id = i.app.id;
      const last = !seen.has(id);
      seen.add(id);
      const done = items.some(
        (x) =>
          x.app?.id === id &&
          x.e.action === "Feedback" &&
          x.e.details.reason ===
            "Completed interview on " + slot?.date.toISOString(),
      );
      const status =
        i.e.action === "Cancel interview"
          ? "Cancelled"
          : done
            ? "Completed"
            : !last || !slot
              ? "Recorded"
              : slot.date < now
                ? "Follow up"
                : day(slot.date) === day(now)
                  ? "Today"
                  : "Upcoming";
      return [{ ...i, slot, status, id }];
    })
    .sort(
      (a, b) =>
        (a.slot?.date.getTime() ?? Infinity) -
        (b.slot?.date.getTime() ?? Infinity),
    );
}
export function Interviews({
  initial,
  rows,
  open,
  feedback,
  blind,
}: {
  initial: "Today" | "All" | "Upcoming" | "Follow up";
  rows: ReturnType<typeof meetings>;
  open: (id: string) => void;
  feedback: (id: string, date?: Date) => void;
  blind: boolean;
}) {
  const [tab, set] = useState<string>(initial);
  const view = rows.filter(
    (x) =>
      tab === "All" ||
      x.status === tab ||
      (tab === "Upcoming" && x.status === "Today"),
  );
  return (
    <>
      <h2>Interview schedule</h2>
      <p>
        Times shown in {Intl.DateTimeFormat().resolvedOptions().timeZone}.
        Confirm past interviews before recording feedback.
      </p>
      <div className="tabs">
        {[
          "All",
          "Today",
          "Upcoming",
          "Follow up",
          "Completed",
          "Recorded",
          "Cancelled",
        ].map((x) => (
          <button
            key={x}
            className={tab === x ? "active" : ""}
            onClick={() => set(x)}
          >
            {x}
          </button>
        ))}
      </div>
      {!view.length && (
        <p>
          No interviews here yet. Schedule an interview from a candidate’s
          profile.
        </p>
      )}
      {view.map(({ id, e, slot, status, who, role, client }) => (
        <div className="entry row wrap" key={e.id}>
          <div>
            <button className="link" onClick={() => open(id)}>
              {who}
            </button>
            <small>{[role, client?.name].filter(Boolean).join(" · ")}</small>
          </div>
          <div>
            {slot ? slot.date.toLocaleString() : !blind && e.details.reason}
            <small>{slot && !blind ? slot.host : ""}</small>
          </div>
          <span className="pill">{status}</span>
          {status !== "Cancelled" && (
            <button
              className="end"
              onClick={() =>
                feedback(id, status === "Follow up" ? slot?.date : undefined)
              }
            >
              {status === "Follow up"
                ? "Complete & add feedback"
                : "Add feedback"}
            </button>
          )}
        </div>
      ))}
    </>
  );
}

export function interviewText(e: EventRow) {
  const slot = schedule(e);
  if (slot) return slot.date.toLocaleString() + " · " + slot.host;
  const completed =
    e.action === "Feedback" &&
    e.details.reason?.match(/^Completed interview on (.+Z)$/);
  if (completed && Number.isFinite(Date.parse(completed[1])))
    return "Interview completed · " + new Date(completed[1]).toLocaleString();
  return e.details.reason;
}
