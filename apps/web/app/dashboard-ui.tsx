import {
  ArrowRight,
  Bookmark,
  BriefcaseBusiness,
  CalendarDays,
  Upload,
  Users,
} from "lucide-react";
import type { meetings } from "./activity";
import type { Data, Doc, Role } from "./page";

type Application = Data["applications"][number];
type Lookup = {
  name: (doc: Doc) => string;
  doc: (a: Application) => Doc;
  score: (a: Application) => number | null | undefined;
  months: (doc: Doc) => number;
  roleOf: (a: Application) => Role;
  clientOf: (role: Role) => string;
  profile: (id: string) => void;
};
export function Face({ name, index = 0 }: { name: string; index?: number }) {
  return (
    <span className="face" aria-hidden="true" data-tint={index % 4}>
      {name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((s) => s[0])
        .join("")
        .toUpperCase()}
    </span>
  );
}
export function Landscape() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 600 200"
      preserveAspectRatio="xMaxYMax slice"
    >
      <circle cx="445" cy="88" r="53" fill="#fffbd5" />
      <path fill="#bde5d4" d="M0 200Q200 67 330 114T600 49V200" />
      <path fill="#8fceba" d="M100 200Q250 80 415 141Q565 66 600 87V200" />
      <path fill="#55ad96" d="M120 200Q240 118 380 161T600 100V200" />
      <path fill="#207965" d="M310 200Q460 175 600 119V200" />
      <g fill="#0c594c">
        <defs>
          <path id="pine" d="M0 0l-8 23h4l-10 18h7l-10 20h34L7 41h7L4 23h4Z" />
        </defs>
        <use href="#pine" x="535" y="111" />
        <use href="#pine" x="560" y="100" />
        <use href="#pine" x="585" y="75" />
        <use href="#pine" x="485" y="143" />
        <path d="M376 200Q497 169 600 124V200" />
      </g>
      <path
        stroke="#296559"
        strokeWidth="2"
        fill="none"
        d="M320 65q7 0 11 6q3-7 12-8m8-18q7 0 10 5q3-7 10-7"
      />
    </svg>
  );
}
export function Match({ value }: { value: number | null | undefined }) {
  return value == null ? (
    <small>Needs review</small>
  ) : (
    <span className="match">{value}%</span>
  );
}
export function Dashboard({
  first,
  active,
  apps,
  documents,
  interviews,
  queue,
  go,
  upload,
  create,
  ...lookup
}: Lookup & {
  first?: string;
  active: Role[];
  apps: Application[];
  documents: Doc[];
  interviews: ReturnType<typeof meetings>;
  queue: Application[];
  go: (page: string, id?: string, scope?: string) => void;
  upload: () => void;
  create: () => void;
}) {
  const { name, doc, months, roleOf, clientOf, score, profile } = lookup;
  const today = interviews.filter((i) => i.status === "Today");
  const saved = apps.filter((a) => a.status === "Shortlisted");
  const metrics = [
    {
      label: "Open jobs",
      icon: BriefcaseBusiness,
      total: active.length,
      open: () => go("Job roles", "", "open"),
    },
    {
      label: "Candidates",
      icon: Users,
      total: documents.length,
      open: () => go("Talent pool", ""),
    },
    {
      label: "Shortlisted people",
      icon: Bookmark,
      total: new Set(saved.map((a) => a.doc)).size,
      open: () => go("Shortlist", "", "all"),
    },
    {
      label: "Interviews today",
      icon: CalendarDays,
      total: today.length,
      open: () => go("Interviews", "", "today"),
    },
  ];
  return (
    <>
      <section className="intro welcome">
        <Landscape />
        <h1>Welcome back{first ? ", " + first : ""}</h1>
        <p>
          {queue.length} {queue.length === 1 ? "candidate" : "candidates"} to
          review · {today.length}{" "}
          {today.length === 1 ? "interview" : "interviews"} today
        </p>
        <div className="row wrap">
          <button
            className="green"
            aria-label={active.length ? "Upload resumes" : undefined}
            onClick={active.length ? upload : create}
          >
            <Upload />
            {active.length ? "Screen resumes" : "Start hiring"}
          </button>
          <button onClick={() => go("Talent pool", "")}>View candidates</button>
        </div>
      </section>
      <div className="tiles panel">
        {metrics.map(({ label, icon: Icon, total, open }, i) => (
          <button key={label} className="tile" onClick={open}>
            <span className="tileicon" data-tint={i}>
              <Icon />
            </span>
            <span>
              <small>{label}</small>
              <b>{total}</b>
            </span>
          </button>
        ))}
      </div>
      <div className="briefing">
        <section className="panel">
          <div className="head row">
            <h2>Ready for review</h2>
            <button
              className="link end"
              onClick={() => go("Screening", "", "review")}
            >
              View all <ArrowRight />
            </button>
          </div>
          {queue.length ? (
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>Candidate</th>
                    <th className="jobCell">Best match</th>
                    <th>Match</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {queue.slice(0, 4).map((a, i) => {
                    const x = doc(a),
                      r = roleOf(a);
                    return (
                      <tr key={a.id}>
                        <td>
                          <button
                            className="identity"
                            onClick={() => profile(a.id)}
                          >
                            <Face name={name(x)} index={i} />
                            <span>
                              {name(x)}
                              <small>
                                {months(x)
                                  ? months(x) + " months’ experience"
                                  : "Verify experience"}
                              </small>
                            </span>
                          </button>
                        </td>
                        <td className="jobCell">
                          {r.title}
                          <small>{clientOf(r)}</small>
                        </td>
                        <td>
                          <Match value={score(a)} />
                        </td>
                        <td>
                          <button
                            className="link"
                            aria-label={"Review " + name(x)}
                            onClick={() => profile(a.id)}
                          >
                            Review <ArrowRight />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty">
              {documents.length
                ? "No pending matches to review."
                : "Upload resumes to start building your candidate list."}
            </div>
          )}
        </section>
        <section className="panel">
          <div className="head row">
            <h2>Today’s interviews</h2>
            <span className="pill blue end">{today.length} scheduled</span>
          </div>
          {today.length ? (
            today.slice(0, 5).map((i) => (
              <div className="slot" key={i.id}>
                <time>
                  {i.slot?.date.toLocaleTimeString(undefined, {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </time>
                <button onClick={() => profile(i.id)}>
                  <span>
                    {i.who}
                    <small>{i.role}</small>
                  </span>
                </button>
              </div>
            ))
          ) : (
            <p className="head">No interviews scheduled for today.</p>
          )}
          <div className="head">
            <button className="link" onClick={() => go("Interviews")}>
              View schedule <ArrowRight />
            </button>
          </div>
        </section>
      </div>
      <div className="row sectionTitle">
        <h2>Open jobs</h2>
        <button className="link end" onClick={() => go("Job roles")}>
          View all jobs <ArrowRight />
        </button>
      </div>
      <div className="cards">
        {active.slice(0, 3).map((r) => (
          <button
            className="jobCard panel"
            aria-label="View job"
            key={r.id}
            onClick={() => go("Screening", r.id)}
          >
            <span>
              {r.title}
              <small>
                {clientOf(r)} · {saved.filter((a) => a.role === r.id).length}{" "}
                shortlisted
              </small>
            </span>
            <ArrowRight />
          </button>
        ))}
      </div>
    </>
  );
}
