"use client";
import {
  interviewText,
  Activity,
  present,
  meetings,
  Interviews,
} from "./activity";
import { JobForm, details, values } from "./job-form";
import { Shell } from "./shell";
import { friendly, stageLabel, day } from "./friendly";
import { cloud, CloudLogin, directUpload } from "./cloud";
import { Bulk, type Receipt } from "./bulk";
import { Csv, Team, Background, type Extract } from "./workflows";
import { useState, useEffect, useRef, FormEvent, ReactNode } from "react";
import {
  CalendarDays,
  Users,
  Bookmark,
  Upload,
  Plus,
  BriefcaseBusiness,
  ArrowRight,
  ChevronRight,
  ChevronDown,
  MapPin,
  SlidersHorizontal,
  Download,
  Search,
  X,
  Building2,
} from "lucide-react";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import type { components } from "./schema";
import { z } from "zod";
type Credentials = components["schemas"]["Credentials"];
type Entity = { id: string; created: string };
type Org = Entity & { name: string };
export type Client = Org & {
  details: Record<string, string>;
  archived: boolean;
};
export type Role = Entity &
  components["schemas"]["Role"] & {
    version: number;
    details: Record<string, string>;
  };
export type Version = Entity & { role: string; number: number; criteria: Role };
type Rubric = {
  version: string;
  total: number | null;
  maximum?: number;
  checks: {
    name: string;
    points: number | null;
    max: number;
    evidence?: string;
    reason?: string;
  }[];
};
type ATS = { quick: Rubric; document: Rubric; flags: string[] };
export type Doc = Org & {
  filename: string;
  source: string;
  extraction?: Extract & {
    scan?: string;
    inference?: { state: string; summary?: string };
    text: string;
    ats: ATS;
    phones?: string[];
    emails: string[];
  };
};
type Fraction = { n: number; d: number; pct: number | null };
type Score = {
  summary?: string;
  questions?: string[];
  matched: string[];
  missing: string[];
  overall: Fraction;
  required: Fraction;
  preferred: Fraction;
  warnings: string[];
  items: Record<
    string,
    { term: string; context: string; excerpt: string; page: number }[]
  >;
};
type Result = Entity & { application: string; version: string; report: Score };
export type EventRow = Entity & {
  actor: string;
  action: string;
  subject: string;
  details: {
    reason?: string;
    notes?: string;
    previous?: string;
    status?: string;
    role?: string;
    version?: number | string;
    snapshot?: Score;
  };
};
type Application = Entity & {
  status: string;
  role: string;
  doc: string;
  revision: number;
};
export type Data = {
  shares: { id: string; expires: string }[];

  demo_enabled: boolean;
  text_only: boolean;
  clients: Client[];
  roles: Role[];
  versions: Version[];
  applications: Application[];
  documents: Doc[];
  results: Result[];
  jobs: (Entity & {
    stage: string;
    doc: string;
    error: string;
    targets?: [string, string][];
    attempt: number;
  })[];
  events: EventRow[];
  members: { actor: string; access: string }[];
};
const base = "/api/v1";
const sample =
  "Sam Verma\nsam@example.com\nSkills: Next JS, React, TypeScript, JavaScript, Tailwind CSS, Git, SQL\nProjects: Built a storefront using Next JS and React.\n2023 – Present";
const stages = [
  "New",
  "Shortlisted",
  "On hold",
  "Needs review",
  "Interview",
  "Offer",
  "Closed",
];
const menu = ["Team", "Integrations", "Help"];
const clientFields = [
  "Company",
  "Industry",
  "Website",
  "Contact",
  "Email",
  "Phone",
  "Location",
  "Notes",
  "Recruiter",
];
import { Dashboard, Face, Landscape, Match } from "./dashboard-ui";
const brand = (
  <div className="brand row">
    <svg aria-hidden="true" viewBox="0 0 32 32" width="32" height="32">
      <rect width="32" height="32" rx="9" fill="#086b54" />
      <path fill="white" d="M8 7H26L21 12H13V16H21L16 21H13V26H8Z" />
    </svg>
    Folio <b>AI</b>
  </div>
);
function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      className={wide ? "drawer" : ""}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      aria-label={title}
    >
      <div className="row">
        <h2>{title}</h2>
        <button className="plain end" aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
function AtsView({ ats }: { ats?: ATS }) {
  return ats ? (
    <>
      {[ats.quick, ats.document].map((r) => (
        <section className="atsbox" key={r.version}>
          <b>{r.version.replace(/ v[0-9.]+$/i, "")}</b>
          <h1>{r.total == null ? "Needs review" : r.total + "/100"}</h1>
          {r.maximum && <small>Assessed maximum {r.maximum}</small>}
          {r.checks.map((c) => (
            <div className="entry" key={c.name}>
              <div className="row">
                {c.name}
                <b className="end">
                  {c.points == null ? "Untested" : c.points + "/" + c.max}
                </b>
              </div>
              <small>{c.evidence || c.reason}</small>
            </div>
          ))}
        </section>
      ))}
      {ats.flags.join(" · ")}
      <p>
        Folio estimate. Other hiring systems may read your resume differently.
      </p>
    </>
  ) : null;
}
function Evidence({ report: r }: { report: Score }) {
  return (
    <>
      <div className="atsbox">
        <h2>
          {r.overall.pct == null
            ? "Needs review"
            : r.overall.pct + "% overall match"}
        </h2>
        <p>
          {r.overall.n}/{r.overall.d} documented · {r.required.n}/{r.required.d}{" "}
          required · {r.preferred.n}/{r.preferred.d} preferred
        </p>
        Skill coverage only. Verify experience and proficiency separately.
      </div>
      {r.summary && !r.summary.startsWith("Documented skills include") && (
        <p>{r.summary}</p>
      )}
      {r.warnings.map((w) => (
        <p key={w}>{w}</p>
      ))}
      {Object.entries(r.items).map(([k, h]) => (
        <div className="entry" key={k}>
          <b>{k}</b> ·{" "}
          {r.matched.includes(k)
            ? h.some((v) => v.context === "applied")
              ? "Applied example"
              : "Mention only"
            : "No clear evidence"}
          {h.map((v, i) => (
            <div key={i}>
              <small>
                Page {v.page} · {v.context} · {v.term}
              </small>
              <p>{v.excerpt}</p>
            </div>
          ))}
        </div>
      ))}
    </>
  );
}
function byId<T extends Entity>(list: T[], id: string) {
  return list.find((v) => v.id === id)!;
}
function when(t: string) {
  return new Date(t).toLocaleString();
}
const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, gcTime: 0 } },
});
export default function Page() {
  return (
    <QueryClientProvider client={queryClient}>
      <Folio />
    </QueryClientProvider>
  );
}
function Folio() {
  const [token, setToken] = useState(""),
    [org, setOrg] = useState(""),
    [reviewMode, mode] = useState("Note"),
    [meetingDate, setMeetingDate] = useState<Date>(),
    [target, setTarget] = useState(""),
    [minScore, setMinScore] = useState(""),
    [minExp, setMinExp] = useState(""),
    [since, setSince] = useState(""),
    [reportJob, setReportJob] = useState(""),
    [page, setPage] = useState("Home"),
    [scope, setScope] = useState(""),
    [rid, setRid] = useState(""),
    [modal, setModal] = useState(""),
    [focus, setFocus] = useState(""),
    [section, setSection] = useState("Evidence"),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [signup, setSignup] = useState(false),
    [ready, setReady] = useState(false);
  const [q, setQ] = useState(""),
    [filter, setFilter] = useState("All candidates"),
    [selected, setSelected] = useState<string[]>([]),
    [receipt, setReceipt] = useState<Receipt>(),
    [blind, setBlind] = useState(false),
    [text, setText] = useState(""),
    [ats, setAts] = useState<ATS>(),
    [notice, setNotice] = useState(""),
    [sort, setSort] = useState("Recent"),
    [requestedOffset, setOffset] = useState(0),
    [clientId, setClientId] = useState(""),
    [edit, setEdit] = useState(""),
    [extra, setExtra] = useState(false);
  // Relative times and scheduled interviews stay current on an open dashboard.
  const [, refreshClock] = useState(0);
  useEffect(() => {
    if (
      !token ||
      (!modal && !["Interviews", "Home", "Activity"].includes(page))
    )
      return;
    const id = window.setInterval(() => refreshClock((x) => x + 1), 60000);
    return () => window.clearInterval(id);
  }, [page, modal, token]);
  function readUrl() {
    setExtra(false);
    setSince("");
    setReportJob("");
    setMinScore("");
    setMinExp("");
    setTestFilter("All evidence");
    setNotice("");
    setOffset(0);
    setSelected([]);
    setFilter("All candidates");
    setQ("");
    const p = new URLSearchParams(location.search);
    setPage(
      p.get("view") ||
        (location.pathname === "/screening" ? "Screening" : "Home"),
    );
    setRid(p.get("role") || "");
    setScope(p.get("scope") || "");
    setModal("");
    setClientId("");
    setError("");
  }
  useEffect(() => {
    let active = false;
    const subscription = cloud?.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        setShared([]);
        setReceipt(undefined);
        setAts(undefined);
        setText("");
        setModal("");
        queryClient.clear();
        setOrg("");
      }
      if (
        event === "SIGNED_IN" &&
        session?.user.email_confirmed_at &&
        !location.hash &&
        !active
      ) {
        history.replaceState(null, "", "/dashboard");
        readUrl();
      }
      active = !!session;
      setToken(session?.user.email_confirmed_at ? session.access_token : "");
      setReady(true);
    });
    if (!cloud) {
      setToken(sessionStorage.token || "");
      setReady(true);
    }
    setOrg(localStorage.org || "");
    readUrl();
    window.addEventListener("popstate", readUrl);
    return () => {
      subscription?.data.subscription.unsubscribe();
      window.removeEventListener("popstate", readUrl);
    };
  }, []);
  function go(view: string, id = rid, scope = "") {
    const query = new URLSearchParams({ view, role: id });
    if (scope) query.set("scope", scope);
    history.pushState(null, "", "?" + query);
    readUrl();
    window.scrollTo(0, 0);
  }
  function open(m: string, id = "") {
    setError("");
    setModal(m);

    setEdit(id);
  }
  async function request<T = unknown>(
    path: string,
    body?: unknown,
    download = "",
    key = "",
  ): Promise<T> {
    const res = await fetch(base + path, {
      redirect: download ? "follow" : "error",
      method: body === undefined ? "GET" : "POST",
      headers: {
        Authorization: "Bearer " + token,
        "X-Workspace": org,
        ...(key ? { "Idempotency-Key": key } : {}),
        ...(body instanceof FormData
          ? {}
          : { "Content-Type": "application/json" }),
      },
      body: body instanceof FormData ? body : JSON.stringify(body),
    }).catch(() => {
      throw Error(
        "Unable to connect to the application server. Check your connection and retry.",
      );
    });
    const mime = res.headers.get("content-type")?.split(";")[0];
    if (
      mime === "text/html" ||
      (res.ok && !download && mime !== "application/json")
    )
      throw Error("Application service unavailable. Please retry shortly.");
    if (!res.ok) {
      if (res.status === 401 && token) clear();
      const e = await res.json().catch(() => ({}));
      throw Error(friendly(e.detail, res.status));
    }
    if (download) {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(await res.blob());
      a.download = download;
      a.click();
      setNotice("Download started");
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      return undefined as T;
    }
    return res.json();
  }
  function clear(revoke = true) {
    if (cloud && token && revoke) void cloud.auth.signOut({ scope: "local" });
    setSignup(false);
    setShared([]);
    sessionStorage.removeItem("token");
    setToken("");
    setOrg("");
    setModal("");
    setAts(undefined);
    setText("");
    setReceipt(undefined);
    queryClient.clear();
    go("Home", "");
  }
  const me = useQuery({
    queryKey: ["me", token],
    queryFn: () =>
      request<{ organizations: Org[]; id: string; display_name: string }>(
        "/auth/me",
      ),
    enabled: !!token,
  });
  const orgs = me.data?.organizations;
  useEffect(() => {
    if (orgs?.length && !byId(orgs, org)) setOrg(orgs[0].id);
  }, [orgs, org]);
  const data = useQuery({
    queryKey: ["data", org, token],
    queryFn: () => request<Data>("/dashboard/overview"),
    enabled: !!token && !!org && !!orgs?.some((x) => x.id === org),
    refetchInterval: (query) =>
      query.state.data?.jobs.some((j) =>
        ["Queued", "Parsing", "Matching"].includes(j.stage),
      )
        ? 1600
        : false,
  });
  const d = data.data;
  function switchTo(id: string) {
    localStorage.org = id;
    setOrg(id);
    setAts(undefined);
    setText("");
    setReceipt(undefined);
    go("Home", "");
  }
  async function act(fn: () => Promise<unknown>, close = true, refresh = true) {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      await fn();
      if (refresh)
        await queryClient.invalidateQueries({ queryKey: ["data", org] });
      if (close) setModal((current) => (current === modal ? "" : current));
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  }
  const submit =
    (fn: (f: FormData) => Promise<unknown>, close = true) =>
    (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      void act(() => fn(f), close);
    };
  const warning = error && (
    <p role="alert" className="error">
      {error}
    </p>
  );
  const save = (title: string) => (
    <button className="green" disabled={busy}>
      {busy ? "Working…" : title}
    </button>
  );
  const [link, setLink] = useState("");
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [exportIds, setExportIds] = useState<string[]>([]);
  const [testFilter, setTestFilter] = useState("All evidence");
  const [shared, setShared] = useState<
    {
      candidate: string;
      role: string;
      coverage: number | null;
      documented: string[];
      missing: string[];
    }[]
  >([]);
  if (!ready) return <main className="busy">Opening Folio…</main>;
  if (token && location.hash.startsWith("#presentation="))
    return (
      <main className="welcomeAuth">
        <section className="hero">
          <Landscape />
          {brand}
          <h1>Client shortlist</h1>
        </section>
        {warning}
        {!shared.length ? (
          <button
            className="green"
            onClick={() =>
              act(async () =>
                setShared(
                  await request<typeof shared>("/presentations", {
                    token: location.hash.slice(14),
                  }),
                ),
              )
            }
          >
            Open shared shortlist
          </button>
        ) : (
          shared.map((row) => (
            <article className="panel pad" key={row.candidate}>
              <h2>
                {row.candidate} · {row.role}
              </h2>
              <p>
                Coverage{" "}
                {row.coverage == null ? "Needs review" : row.coverage + "%"}
              </p>
              <p>Documented · {row.documented.join(", ")}</p>
              <p>To verify · {row.missing.join(", ")}</p>
            </article>
          ))
        )}
      </main>
    );
  if (!token)
    return (
      <main className="welcomeAuth">
        <section className="hero">
          <Landscape />
          {brand}
          <h1>Recruitment workspace</h1>
          <p>Review role evidence and build client shortlists.</p>
        </section>
        {cloud ? (
          <CloudLogin client={cloud} />
        ) : process.env.NEXT_PUBLIC_FOLIO_LOCAL_AUTH !== "1" ? (
          <p role="alert">Authentication is temporarily unavailable.</p>
        ) : (
          <form
            className="auth panel pad"
            onSubmit={submit(async (f) => {
              const credentials: Credentials = z
                .object({ email: z.email(), password: z.string().min(8) })
                .parse(Object.fromEntries(f));
              const r = await request<{ token: string }>(
                "/auth/session?signup=" + signup,
                credentials,
              );
              if (!r.token) throw Error("Verify your email, then sign in.");
              sessionStorage.token = r.token;
              setToken(r.token);
            })}
          >
            <h2>{signup ? "Create account" : "Sign in"}</h2>
            <label>
              Email
              <input name="email" type="email" required autoComplete="email" />
            </label>
            <label>
              Password
              <input
                type="password"
                name="password"
                required
                minLength={8}
                autoComplete={signup ? "new-password" : "current-password"}
              />
            </label>
            {warning}
            <div className="row">
              {save(signup ? "Create account" : "Sign in")}
              <button
                type="button"
                className="plain"
                onClick={() => setSignup(!signup)}
              >
                {signup ? "Sign in" : "Create account"}
              </button>
            </div>
            <small>Development preview · Use fictional data only</small>
          </form>
        )}
      </main>
    );
  const workspace = (
    <form
      onSubmit={submit(async (f) => {
        const o = await request<string>("/organizations", {
          name: f.get("name"),
        });
        await me.refetch();
        switchTo(o);
      })}
    >
      <label>
        Workspace name
        <input name="name" required />
      </label>
      {save("Create workspace")}
    </form>
  );
  if (!d)
    return (
      <main className="busy">
        {brand}
        {warning}
        {me.error || data.error ? (
          <>
            <p>{friendly(me.error || data.error)}</p>
            <button onClick={() => location.reload()}>Retry</button>
            <button onClick={() => clear()}>Sign out</button>
          </>
        ) : orgs?.length === 0 ? (
          workspace
        ) : (
          <div role="status" className="skeleton">
            Loading workspace…
          </div>
        )}
      </main>
    );
  const {
    clients,
    roles,
    applications: apps,
    documents,
    results,
    versions,
  } = d;
  const active = roles.filter(
    (r) => r.state === "Open" && !byId(clients, r.client).archived,
  );
  const role = byId(roles, rid) || active[0] || roles[0];
  const version = (r: Role) =>
    versions.find((v) => v.role === r.id && v.number === r.version)!;
  const latest = new Map(results.map((r) => [r.application, r]));
  const result = (a: Application) => latest.get(a.id);
  const documentsById = new Map(documents.map((x) => [x.id, x]));
  const doc = (a: Application) => documentsById.get(a.doc)!;
  const docLabels = new Map(
    documents.map((x, i) => [x.id, "Candidate " + (i + 1)]),
  );
  const name = (x: Doc) =>
    blind || !x.name || /[a-f0-9]{8}-[a-f0-9]{4}-/i.test(x.name)
      ? docLabels.get(x.id) || "Candidate"
      : x.name;
  const updates = present(d, name),
    interviews = meetings(updates),
    upcoming = interviews.filter((x) =>
      ["Upcoming", "Today"].includes(x.status),
    );
  const months = (x: Doc) => x.extraction?.background?.employment_months || 0;
  const best = new Map<string, Application>();
  for (const a of apps) {
    const old = best.get(a.doc);
    const score = result(a)?.report.overall.pct;
    if (
      score != null &&
      (!old || score > (result(old)?.report.overall.pct ?? -1))
    )
      best.set(a.doc, a);
  }

  const shortlisted = new Map<string, string>();
  for (const x of updates)
    if (
      x.app &&
      x.e.details.status === "Shortlisted" &&
      !shortlisted.has(x.app.id)
    )
      shortlisted.set(x.app.id, x.e.created);
  const current = byId(apps, focus);
  const access = d.members.find((m) => m.actor === me.data?.id)?.access;
  const admin = access === "admin";
  const edited = byId(roles, edit),
    client = byId(clients, edit);
  const pendingReview = apps.filter(
    (a) => ["New", "Needs review"].includes(a.status) && result(a),
  );
  const pendingByDoc = new Map<string, Application>();
  for (const a of pendingReview) {
    const prior = pendingByDoc.get(a.doc);
    if (
      !prior ||
      (result(a)?.report.overall.pct ?? -1) >
        (result(prior)?.report.overall.pct ?? -1)
    )
      pendingByDoc.set(a.doc, a);
  }
  const queue = Array.from(pendingByDoc.values()).sort(
    (a, b) =>
      (result(b)?.report.overall.pct ?? -1) -
      (result(a)?.report.overall.pct ?? -1),
  );

  const across = scope === "all" || scope === "review";
  const list = (scope === "review" ? queue : apps).filter(
    (a) =>
      (across || a.role === role?.id) &&
      (!clientId || byId(roles, a.role).client === clientId) &&
      (page !== "Shortlist" || a.status === "Shortlisted"),
  );
  const search = (s: string) =>
    s
      .toLowerCase()
      .replace(/[ ._-]/g, "")
      .includes(q.toLowerCase().replace(/[ ._-]/g, ""));
  const filtered = list
    .filter(
      (a) =>
        (!minScore ||
          (result(a)?.report.overall.pct ?? -1) >= Number(minScore)) &&
        (!minExp || months(doc(a)) >= Number(minExp) * 12) &&
        (!since ||
          day(
            new Date(
              page === "Shortlist"
                ? updates.find(
                    (x) =>
                      x.app?.id === a.id &&
                      x.e.details.status === "Shortlisted",
                  )?.e.created || a.created
                : a.created,
            ),
          ) >= since),
    )
    .filter((a) => {
      const x = doc(a),
        rep = result(a)?.report;
      if (testFilter === "Missing required")
        return !!rep && rep.required.n < rep.required.d;
      if (testFilter === "Mention only")
        return (
          !!rep &&
          rep.matched.some(
            (s) => !rep.items[s].some((h) => h.context === "applied"),
          )
        );
      if (testFilter === "Check duplicate")
        return x.extraction?.emails.some((e) =>
          documents.some((y) => x !== y && y.extraction?.emails.includes(e)),
        );
      if (testFilter === "Pending") return !rep;
      if (testFilter === "Unreadable") return rep?.overall.pct === null;
      if (testFilter === "Stale")
        return !!rep && result(a)?.version !== version(byId(roles, a.role)).id;
      return true;
    })
    .filter(
      (a) =>
        (filter === "All candidates" || a.status === filter) &&
        search(
          [
            name(doc(a)),
            result(a)?.report.matched.join(" "),
            byId(roles, a.role).title,
            byId(clients, byId(roles, a.role).client).name,
            blind ? "" : doc(a).extraction?.text,
          ].join(" "),
        ),
    )
    .sort((a, b) =>
      sort === "Name"
        ? name(doc(a)).localeCompare(name(doc(b)))
        : sort === "Coverage"
          ? (result(b)?.report.overall.pct ?? -1) -
            (result(a)?.report.overall.pct ?? -1)
          : b.created.localeCompare(a.created),
    );
  // A decision can remove the final row of a filtered page.
  const offset = Math.min(
    requestedOffset,
    Math.max(0, Math.floor((filtered.length - 1) / 20) * 20),
  );
  const upload = () => open("Add resumes");
  const bulk = () => open("Bulk screening");
  const tracked =
    receipt?.org === org
      ? d.jobs.filter((j) => receipt.ids.includes(j.id))
      : [];
  const processing = tracked.filter((j) =>
    ["Queued", "Parsing", "Matching"].includes(j.stage),
  );
  const problems = tracked.filter((j) =>
    ["Failed", "Cancelled", "Needs review"].includes(j.stage),
  );
  const completed = tracked.filter((j) => j.stage === "Completed");
  const create = () =>
    open(clients.some((c) => !c.archived) ? "Create role" : "Add client");
  const tools = (
    <div className="row wrap actions">
      {active.length > 0 && (
        <button className="green" onClick={upload}>
          <Upload />
          Upload resumes
        </button>
      )}
      <button className={active.length ? "" : "green"} onClick={create}>
        <Plus />
        {clients.some((c) => !c.archived) ? "Create job" : "Add client"}
      </button>
      {apps.length > 0 && (
        <button
          onClick={() =>
            go("Shortlist", apps.find((a) => a.status === "Shortlisted")?.role)
          }
        >
          View shortlists
        </button>
      )}
    </div>
  );
  const selector = role && (
    <select
      aria-label="Select role"
      value={across ? "" : role.id}
      onChange={(e) => go(page, e.target.value)}
    >
      {across && <option value="">All jobs</option>}
      {roles.map((r) => (
        <option value={r.id} key={r.id}>
          {byId(clients, r.client).name} · {r.title}
        </option>
      ))}
    </select>
  );
  const profile = (id: string, tab = "Evidence") => {
    setFocus(id);
    mode("Note");
    setMeetingDate(undefined);
    setSection(tab);
    open("Candidate profile");
  };
  const decide = (id: string, status = "") => {
    setTarget(status);
    setFocus(id);
    open("Confirm decision");
  };
  const toggle = (ids: string[], id: string) =>
    ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
  const exportRows = (ids: string[]) => {
    setExportIds(ids);
    open("Export report");
  };
  const readyIds = exportIds.filter((id) => latest.has(id));
  async function screenSelected(targets: string[]) {
    if (!targets.length || targets.length > 20)
      throw Error("Choose 1–20 open roles.");
    const docs = apps.filter((a) => selected.includes(a.id)).map((a) => a.doc);
    const ids: string[] = [];
    let accepted = 0;
    for (let i = 0; i < docs.length; i += 100) {
      const response = await request<{
        batches: (string | null)[];
        accepted_applications: number;
      }>(
        "/screening/multi-role",
        {
          resume_version_ids: docs.slice(i, i + 100),
          role_version_ids: targets.map((id) => version(byId(roles, id)).id),
        },
        "",
        crypto.randomUUID(),
      );
      accepted += response.accepted_applications;
      ids.push(...response.batches.filter((id): id is string => !!id));
    }
    setReceipt({
      org,
      ids,
      roles: targets,
      accepted: docs.length,
      duplicates: docs.length,
    });
    if (targets[0] !== role.id) go("Screening", targets[0]);
    setNotice(
      accepted
        ? accepted + " applications submitted for screening"
        : "These applications are already up to date.",
    );
    setSelected([]);
  }
  const jobs = d.jobs.filter((j) => j.stage !== "Completed");
  const activity = (id?: string, limit?: number) => (
    <Activity
      key={id || org}
      items={id ? updates.filter((x) => x.app?.id === id) : updates}
      limit={limit}
      open={id ? undefined : (a) => profile(a, "History")}
      detail={
        id
          ? (e) =>
              blind ? null : (
                <>
                  {(e.details.reason || e.details.notes) && (
                    <p>
                      {interviewText(e)} {e.details.notes}
                    </p>
                  )}
                  {e.details.snapshot && (
                    <details>
                      <summary>Decision snapshot</summary>
                      <Evidence report={e.details.snapshot} />
                    </details>
                  )}
                </>
              )
          : undefined
      }
    />
  );
  const searchbox = (
    <div className="search">
      <Search size={16} />
      <input
        placeholder={
          page === "Clients"
            ? "Search clients"
            : page === "Job roles"
              ? "Search jobs"
              : "Name or skill"
        }
        aria-label="Search"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOffset(0);
          setSelected([]);
        }}
      />
    </div>
  );

  const openJobs = (scope === "open" ? active : roles).filter(
    (r) =>
      (!clientId || r.client === clientId) &&
      search(r.title + " " + byId(clients, r.client).name),
  );
  const first = me.data?.display_name?.trim().split(/\s+/)[0];
  const home =
    page === "Job roles" ? (
      <>
        <div className="row wrap">
          <select
            aria-label="Filter jobs by client"
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
          >
            <option value="">All clients</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <div className="row end">
            <select
              aria-label="Job status"
              value={scope === "open" ? "open" : ""}
              onChange={(e) => {
                go("Job roles", rid, e.target.value);
                setClientId(clientId);
                setQ(q);
              }}
            >
              <option value="">All jobs</option>
              <option value="open">Open jobs</option>
            </select>
            <span className="sub">
              {openJobs.length} {openJobs.length === 1 ? "job" : "jobs"}
            </span>
          </div>
        </div>
        <section className="cards listings">
          {openJobs.map((r) => {
            const aa = apps.filter((a) => a.role === r.id);
            return (
              <div className="panel jobrow" key={r.id}>
                <div>
                  <b>{r.title}</b>
                  <small>
                    {[
                      byId(clients, r.client).name,
                      r.details.Location,
                      r.details.Experience,
                      r.details["Work mode"],
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                </div>
                {["Applicants", "Shortlisted"].map((l, i) => (
                  <div key={l}>
                    <b>
                      {i ? aa.filter((a) => a.status === l).length : aa.length}
                    </b>
                    <small>{l}</small>
                  </div>
                ))}
                <span className="pill">{r.state}</span>
                <button onClick={() => go("Screening", r.id)}>
                  View job <ArrowRight />
                </button>
                <button
                  className="link"
                  onClick={() => open("Edit criteria", r.id)}
                >
                  Edit job
                </button>
                {active.includes(r) && (
                  <button
                    className="link"
                    onClick={() => open("Bulk screening", r.id)}
                  >
                    Screen candidates
                  </button>
                )}
              </div>
            );
          })}
          {!openJobs.length && (
            <div className="empty">
              {q || clientId || scope ? (
                "No jobs match your search."
              ) : (
                <>
                  <h3>
                    {clients.some((c) => !c.archived)
                      ? "Create the first job for " +
                        clients.find((c) => !c.archived)?.name
                      : "Start with a client and an open job"}
                  </h3>
                  <p>
                    Once you have a job, you can upload resumes and compare
                    candidates.
                  </p>
                  {d.demo_enabled && (
                    <button onClick={() => go("Demo guide")}>
                      Explore fictional data
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </section>
      </>
    ) : (
      <>
        <Dashboard
          first={first}
          active={active}
          apps={apps}
          documents={documents}
          interviews={interviews}
          queue={queue}
          go={go}
          upload={upload}
          create={create}
          name={name}
          doc={doc}
          score={(a) => result(a)?.report.overall.pct}
          months={months}
          roleOf={(a) => byId(roles, a.role)}
          clientOf={(r) => byId(clients, r.client).name}
          profile={profile}
        />
        {!active.length && (
          <section className="empty panel">
            <h3>
              {clients.some((c) => !c.archived)
                ? "Create the first job for " +
                  clients.find((c) => !c.archived)?.name
                : "Start with a client and an open job"}
            </h3>
            <p>
              Once you have a job, you can upload resumes and compare
              candidates.
            </p>
            {d.demo_enabled && (
              <button onClick={() => go("Demo guide")}>
                Explore fictional data
              </button>
            )}
          </section>
        )}
        <div className="row wrap shortcuts">
          <button className="link" onClick={create}>
            {clients.some((c) => !c.archived) ? "Create job" : "Add client"}
          </button>
          {apps.length > 0 && (
            <button className="link" onClick={() => go("Shortlist", "", "all")}>
              View shortlists
            </button>
          )}
          {pendingReview.length > 0 && (
            <button
              className="task"
              onClick={() => {
                go("Screening", pendingReview[0].role);
                setFilter(pendingReview[0].status);
                setExtra(true);
              }}
            >
              Review candidates for {byId(roles, pendingReview[0].role).title}
              <ChevronRight />
            </button>
          )}
          {upcoming.length > 0 && (
            <button
              className="task"
              onClick={() => go("Interviews", rid, "upcoming")}
            >
              View upcoming interviews
              <ChevronRight />
            </button>
          )}
          {interviews.some((i) => i.status === "Follow up") && (
            <button
              className="task"
              onClick={() => go("Interviews", rid, "follow-up")}
            >
              Check past interviews and add feedback
              <ChevronRight />
            </button>
          )}
        </div>
        {jobs.length > 0 && (
          <section className="panel pad">
            <h2>Resumes being reviewed</h2>
            {d.jobs.length > 0 && (
              <small>
                {d.jobs.length - jobs.length} completed · {jobs.length}{" "}
                outstanding
              </small>
            )}
            {jobs.map((j) => (
              <div className="entry" key={j.id}>
                {name(byId(documents, j.doc))} · {stageLabel(j.stage)}
                {["Failed", "Needs review"].includes(j.stage) && (
                  <small>
                    We couldn’t finish this review. Check the resume and upload
                    a clearer copy if needed.
                  </small>
                )}
                {j.stage !== "Needs review" && (
                  <button
                    onClick={() =>
                      act(() =>
                        request(
                          "/screening/jobs/" +
                            j.id +
                            "?action=" +
                            (["Failed", "Cancelled"].includes(j.stage)
                              ? "retry"
                              : "cancel"),
                          {},
                        ),
                      )
                    }
                  >
                    {["Failed", "Cancelled"].includes(j.stage)
                      ? "Retry"
                      : "Cancel"}
                  </button>
                )}
              </div>
            ))}
          </section>
        )}
        <section className="panel pad">
          <div className="row wrap">
            <h2>Recent activity</h2>
            <button className="link end" onClick={() => go("Activity")}>
              View all activity
            </button>
          </div>
          {activity(undefined, 5)}
        </section>
      </>
    );
  const screen = !role ? (
    <section className="panel pad">
      <h2>Create a job to start screening</h2>
      <p>Applications and shortlists are organized by job.</p>
      {tools}
    </section>
  ) : (
    <>
      {across ? (
        <div className="row wrap directory">
          <b>{scope === "review" ? "Ready for review" : "Across all jobs"}</b>
          {selector}
        </div>
      ) : (
        <section className="hero jobHeading">
          <div className="row">
            <span className="pill">
              <i className="dot" />
              {role.state} job
            </span>
            {selector}
          </div>
          <div className="row">
            <h1>{role.title}</h1>
          </div>
          <div className="row sub">
            <MapPin size={16} />
            {role.details.Location || "Location unspecified"} ·{" "}
            {role.details["Work mode"] ? role.details["Work mode"] + " · " : ""}
            {
              version(role).criteria.required.split(",").filter(Boolean).length
            }{" "}
            required skills
            <button onClick={() => open("Edit criteria", role.id)}>
              Edit criteria
            </button>
          </div>
        </section>
      )}
      <div className="row wrap toolbar">
        <h2>
          {page === "Shortlist" ? "Shortlist" : "Candidates"}{" "}
          <span className="count">{filtered.length}</span>
        </h2>
        <div className="end" />
        <button aria-expanded={extra} onClick={() => setExtra(!extra)}>
          <SlidersHorizontal />
          Filters
        </button>
        <button
          aria-label="Export"
          onClick={() => exportRows(filtered.map((a) => a.id))}
          disabled={!filtered.length}
        >
          <Download />
        </button>
        <button onClick={() => go("Talent pool")}>All job matches</button>
      </div>
      {extra && (
        <div className="row wrap">
          <select
            aria-label="Choose client"
            value={across ? clientId : role.client}
            onChange={(e) => {
              go(page, "", "all");
              setClientId(e.target.value);
            }}
          >
            <option value="">All clients</option>
            {clients
              .filter((c) => roles.some((r) => r.client === c.id))
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </select>
          <label>
            Minimum match %
            <input
              type="number"
              min="0"
              max="100"
              value={minScore}
              onChange={(e) => {
                setMinScore(e.target.value);
                setOffset(0);
                setSelected([]);
              }}
            />
          </label>
          <label>
            Years of experience
            <input
              type="number"
              min="0"
              value={minExp}
              onChange={(e) => {
                setMinExp(e.target.value);
                setOffset(0);
                setSelected([]);
              }}
            />
          </label>
          <label>
            {page === "Shortlist" ? "Shortlisted since" : "Applied since"}
            <input
              type="date"
              value={since}
              onChange={(e) => {
                setSince(e.target.value);
                setOffset(0);
                setSelected([]);
              }}
            />
          </label>
          <select
            aria-label="Sort"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            {["Recent", "Name", "Coverage"].map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
          <select
            aria-label="Stage"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              setOffset(0);
              setSelected([]);
            }}
          >
            {["All candidates", ...stages].map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
          <label className="row">
            <input
              type="checkbox"
              checked={blind}
              onChange={() => setBlind(!blind)}
            />
            Hide names
          </label>
          <select
            aria-label="Evidence filter"
            value={testFilter}
            onChange={(e) => {
              setTestFilter(e.target.value);
              setOffset(0);
              setSelected([]);
            }}
          >
            {[
              "All evidence",
              "Missing required",
              "Mention only",
              "Check duplicate",
              "Pending",
              "Unreadable",
              "Stale",
            ].map((x) => (
              <option key={x} value={x}>
                {x === "Stale"
                  ? "Needs rescreening"
                  : x === "Missing required"
                    ? "Required skills to verify"
                    : x}
              </option>
            ))}
          </select>
        </div>
      )}
      {selected.length > 0 && (
        <div className="row wrap">
          <b>{selected.length} selected</b>
          <button onClick={() => setSelected(filtered.map((a) => a.id))}>
            Select all results
          </button>
          <button
            onClick={() => {
              setCompareIds(selected);
              open("Compare");
            }}
            disabled={
              selected.length < 2 ||
              selected.some((id) => !result(byId(apps, id)))
            }
          >
            Compare
          </button>
          <button onClick={() => exportRows(selected)}>Export selected</button>
          {page === "Shortlist" &&
            (!across ||
              new Set(
                filtered
                  .filter((a) => selected.includes(a.id))
                  .map((a) => a.role),
              ).size === 1) && (
              <button
                onClick={() => {
                  setLink("");
                  open("Share shortlist");
                }}
              >
                Share shortlist
              </button>
            )}
          {!across && active.includes(role) && (
            <button
              disabled={busy}
              onClick={() => act(() => screenSelected([role.id]))}
            >
              Screen again
            </button>
          )}
          {!across && active.some((r) => r.id !== role.id) && (
            <button onClick={() => open("Screen for other roles")}>
              Screen for other roles
            </button>
          )}
          <button onClick={() => setSelected([])}>Clear</button>
        </div>
      )}
      <section className="panel">
        {page !== "Shortlist" && (
          <div className="tabs">
            {["All candidates", ...stages.slice(0, 3)].map((x) => (
              <button
                key={x}
                className={filter === x ? "active" : ""}
                onClick={() => {
                  setFilter(x);
                  setOffset(0);
                  setSelected([]);
                }}
              >
                {x}
                <span className="count">
                  {
                    list.filter((a) => x === "All candidates" || a.status === x)
                      .length
                  }
                </span>
              </button>
            ))}
          </div>
        )}
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>
                  <input
                    type="checkbox"
                    aria-label="Select all"
                    checked={
                      !!filtered.length &&
                      filtered.every((a) => selected.includes(a.id))
                    }
                    onChange={(e) =>
                      setSelected(
                        e.target.checked ? filtered.map((a) => a.id) : [],
                      )
                    }
                  />
                </th>
                <th>Candidate</th>

                <th className="hide">Best job match</th>
                <th>Job match</th>
                <th>ATS</th>
                <th className="hide">Matched skills</th>
                <th className="wide">Required</th>
                <th className="wide">Status</th>
                <th>Review</th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice(offset, offset + 20).map((a, i) => {
                const x = doc(a),
                  res = result(a),
                  r = res?.report,
                  pct = r?.overall.pct,
                  stale =
                    res && res.version !== version(byId(roles, a.role)).id;
                return (
                  <tr key={a.id}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={"Select " + name(x)}
                        checked={selected.includes(a.id)}
                        onChange={() => setSelected(toggle(selected, a.id))}
                      />
                    </td>
                    <td>
                      <button className="compact" onClick={() => profile(a.id)}>
                        <Face name={name(x)} index={i} />
                        <span className="wideText">
                          {name(x)}
                          <small className="experience">
                            {months(x)
                              ? months(x) + " months’ experience"
                              : "Verify experience"}
                          </small>
                          <small>
                            {byId(roles, a.role).title} ·{" "}
                            {byId(clients, byId(roles, a.role).client).name}
                          </small>
                          {page === "Shortlist" && shortlisted.has(a.id) && (
                            <small>
                              Shortlisted {when(shortlisted.get(a.id)!)}
                            </small>
                          )}
                          {stale && (
                            <small>Requirements changed · screen again</small>
                          )}
                        </span>
                      </button>
                    </td>
                    <td className="hide">
                      {best.has(x.id) ? (
                        <button
                          className="link"
                          onClick={() => profile(best.get(x.id)!.id)}
                        >
                          {byId(roles, best.get(x.id)!.role).title}
                        </button>
                      ) : (
                        "Pending"
                      )}
                    </td>
                    <td>
                      {pct == null ? (
                        <small>
                          {res
                            ? "Needs review"
                            : stageLabel(
                                d.jobs.filter((j) => j.doc === x.id).at(-1)
                                  ?.stage,
                              )}
                        </small>
                      ) : (
                        <Match value={pct} />
                      )}
                    </td>
                    <td>
                      <button
                        className="atslink"
                        onClick={() => profile(a.id, "ATS")}
                      >
                        {x.extraction?.ats.quick.total ?? "–"}/100
                      </button>
                    </td>
                    <td className="hide">
                      {r?.matched.slice(0, 3).map((v) => (
                        <span key={v} className="tag">
                          {v}
                        </span>
                      ))}
                      {r && r.matched.length > 3
                        ? " +" + (r.matched.length - 3)
                        : ""}
                    </td>
                    <td className="wide">
                      {r && r.required.n + "/" + r.required.d}
                    </td>
                    <td className="wide">
                      <span
                        className={
                          "pill " +
                          (a.status === "New"
                            ? "blue"
                            : a.status === "On hold"
                              ? "gold"
                              : "")
                        }
                      >
                        {a.status}
                      </span>
                    </td>
                    <td>
                      <div className="row">
                        <button
                          className={
                            "plain wide " +
                            (a.status === "Shortlisted" ? "saved" : "")
                          }
                          aria-label="Decision"
                          onClick={() => decide(a.id)}
                          disabled={!r || stale}
                        >
                          <Bookmark />
                        </button>
                        <button
                          className="link reviewAction"
                          aria-label={"Review " + name(x)}
                          onClick={() => profile(a.id)}
                        >
                          Review <ArrowRight />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!filtered.length && (
          <div className="empty">No candidates in this view</div>
        )}
      </section>
      <footer className="row sub">
        {filtered.length}{" "}
        {filtered.length === 1 ? "application" : "applications"} · Job match
        measures skill coverage. ATS checks resume readability.
        <div className="end" />
        {offset > 0 && (
          <button onClick={() => setOffset(offset - 20)}>Previous</button>
        )}
        {offset + 20 < filtered.length && (
          <button onClick={() => setOffset(offset + 20)}>Next</button>
        )}
      </footer>
    </>
  );
  const demo = async (reset = false) => {
    const id = await request<string>("/demo?reset=" + reset, {});
    await me.refetch();
    switchTo(id);
  };
  const matchesByDoc = new Map<string, Application[]>();
  for (const a of apps) {
    const group = matchesByDoc.get(a.doc) ?? [];
    group.push(a);
    matchesByDoc.set(a.doc, group);
  }
  const other = (
    <>
      <section className={page === "Clients" ? "cards clients" : "panel pad"}>
        {page === "Clients" && (
          <>
            {!clients.some((c) => search(c.name)) && (
              <p>
                {q
                  ? "No matching clients."
                  : "Add your first client to start hiring."}
              </p>
            )}
            {clients
              .filter((c) => search(c.name))
              .map((c) => (
                <div className="entry clientCard" key={c.id}>
                  <div className="row">
                    <b>{c.name}</b>
                    <span className="pill">
                      {c.archived ? "Archived" : "Active"}
                    </span>
                    <button
                      className="end"
                      onClick={() => open("Edit client", c.id)}
                    >
                      Edit
                    </button>
                  </div>
                  <p>
                    {c.details.Contact ||
                      c.details.Email ||
                      "No primary contact"}{" "}
                    · {active.filter((r) => r.client === c.id).length} open jobs
                    ·{" "}
                    {
                      new Set(
                        apps
                          .filter((a) => byId(roles, a.role).client === c.id)
                          .map((a) => a.doc),
                      ).size
                    }{" "}
                    candidates ·{" "}
                    {
                      new Set(
                        apps
                          .filter(
                            (a) =>
                              a.status === "Shortlisted" &&
                              byId(roles, a.role).client === c.id,
                          )
                          .map((a) => a.doc),
                      ).size
                    }{" "}
                    shortlisted
                  </p>
                  <details>
                    <summary>View details</summary>
                    <div className="row wrap">
                      {[
                        ["Job roles", "View jobs"],
                        ["Screening", "View candidates"],
                        ["Shortlist", "View shortlists"],
                      ].map(([v, label]) => (
                        <button
                          key={v}
                          onClick={() => {
                            go(v, "", v === "Job roles" ? "" : "all");
                            setClientId(c.id);
                          }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    {clientFields
                      .filter((k) => c.details[k])
                      .map((k) => (
                        <p key={k}>
                          <b>{k}</b> {c.details[k]}
                        </p>
                      ))}
                    <div className="row wrap">
                      {roles
                        .filter((r) => r.client === c.id)
                        .map((r) => (
                          <button
                            key={r.id}
                            onClick={() => go("Shortlist", r.id)}
                          >
                            {r.title} shortlist
                          </button>
                        ))}
                      <button
                        onClick={() => {
                          go("Reports");
                          setClientId(c.id);
                        }}
                      >
                        Client reports
                      </button>
                    </div>
                  </details>
                  <div className="row wrap">
                    {roles
                      .filter((r) => r.client === c.id)
                      .map((r) => (
                        <button
                          key={r.id}
                          onClick={() => go("Screening", r.id)}
                        >
                          {r.title}
                        </button>
                      ))}
                  </div>
                </div>
              ))}
          </>
        )}
        {page === "ATS checker" && (
          <>
            <h2>Check a resume</h2>
            <p>
              Check readability without creating an application. Editing the
              text clears the file assessment.
            </p>
            {d.text_only && (
              <p>
                Files are read on this device. Only extracted text is checked.
                Check the extracted text for reading errors before using the
                result.
              </p>
            )}
            <input
              type="file"
              aria-label="Check file"
              disabled={busy}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file)
                  void act(
                    async () => {
                      // Never offer the previous assessment while reading a replacement.
                      setAts(undefined);
                      setText("");
                      setNotice("");
                      const f = new FormData();
                      f.append(
                        "file",
                        d.text_only
                          ? await (await import("./reader")).textFile(file)
                          : file,
                      );
                      const x = await request<{ text: string; ats: ATS }>(
                        "/ats/check",
                        f,
                      );
                      setText(x.text);
                      setAts(x.ats);
                    },
                    false,
                    false,
                  );
              }}
            />
            {busy && <p role="status">Checking resume…</p>}
            <label>
              Resume text
              <textarea
                aria-label="Resume text"
                disabled={busy}
                rows={8}
                value={text}
                onChange={(e) => {
                  setError("");
                  setNotice("");
                  setText(e.target.value);
                  setAts(undefined);
                }}
              />
            </label>
            <div className="row wrap">
              <button
                disabled={busy}
                onClick={() => {
                  setError("");
                  setNotice("");
                  setText(sample);
                  setAts(undefined);
                }}
              >
                Try sample
              </button>
              <button
                className="green"
                disabled={busy}
                onClick={() =>
                  act(
                    async () =>
                      setAts(await request<ATS>("/ats/check-text", { text })),
                    false,
                    false,
                  )
                }
              >
                Recheck
              </button>
              {ats && (
                <button
                  onClick={() =>
                    act(() =>
                      request(
                        "/ats/check-text?pdf=true",
                        { text },
                        "quick-check.pdf",
                      ),
                    )
                  }
                >
                  Quick check PDF
                </button>
              )}
            </div>
            <AtsView ats={ats} />
          </>
        )}
        {page === "Activity" && activity()}
        {page === "Team" && (
          <Team
            admin={admin}
            user={me.data!.id}
            clients={clients}
            call={request}
            refresh={() => me.refetch()}
          />
        )}
        {page === "Team" &&
          d.members.map((m, i) => (
            <p key={m.actor}>
              {m.actor === me.data?.id ? "You" : "Team member " + (i + 1)} ·{" "}
              {m.access.replace("_", " ")}
            </p>
          ))}
        {page === "Settings" && (
          <>
            <form
              onSubmit={submit(async (f) => {
                await request("/auth/profile", { name: f.get("name") });
                await me.refetch();
                setNotice("Profile saved");
              })}
            >
              <h2>My profile</h2>
              <label>
                Display name
                <input
                  name="name"
                  maxLength={120}
                  defaultValue={me.data?.display_name}
                  required
                />
              </label>
              {save("Save profile")}
            </form>
            <div className="row wrap">
              <button onClick={() => go("Team")}>Team members</button>
              <button onClick={() => go("Integrations")}>Import resumes</button>
            </div>
            <h2>Account security</h2>
            <p>Use Account options to sign out on this device.</p>
            {cloud && (
              <p>
                To change your password, sign out and choose Forgot password on
                the sign-in screen.
              </p>
            )}
            <h2>Privacy and data</h2>
            <p>
              Only upload resumes you have permission to process. AI can help
              identify skills. Review the evidence before making a decision.
            </p>
            <h2>New workspace</h2>
            {workspace}
          </>
        )}
        {page === "Interviews" && (
          <Interviews
            key={scope}
            initial={
              scope === "today"
                ? "Today"
                : scope === "upcoming"
                  ? "Upcoming"
                  : scope === "follow-up"
                    ? "Follow up"
                    : "All"
            }
            rows={interviews}
            blind={blind}
            open={(id) => profile(id, "History")}
            feedback={(id, date) => {
              profile(id, "Notes");
              mode("Feedback");
              setMeetingDate(date);
            }}
          />
        )}
        {page === "Talent pool" && (
          <>
            <h2>Compare job matches</h2>
            <p>
              Compare each candidate across jobs. Select a score to review the
              supporting evidence.
            </p>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>Candidate</th>
                    {roles.map((r) => (
                      <th key={r.id}>{r.title}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {documents
                    .filter((x) =>
                      search(
                        name(x) +
                          " " +
                          (blind ? "" : x.extraction?.text) +
                          " " +
                          (matchesByDoc.get(x.id) ?? [])
                            .map((a) =>
                              [
                                byId(roles, a.role).title,
                                byId(clients, byId(roles, a.role).client).name,
                                result(a)?.report.matched.join(" "),
                              ].join(" "),
                            )
                            .join(" "),
                      ),
                    )
                    .map((x) => (
                      <tr key={x.id}>
                        <td>
                          {name(x)}
                          {x.extraction?.emails.some((email) =>
                            documents.some(
                              (y) =>
                                x !== y && y.extraction?.emails.includes(email),
                            ),
                          ) && <small>Check duplicate</small>}
                        </td>
                        {roles.map((r) => {
                          const a = matchesByDoc
                            .get(x.id)
                            ?.find((a) => a.role === r.id);
                          return (
                            <td key={r.id}>
                              {a ? (
                                <button onClick={() => profile(a.id)}>
                                  {result(a)?.report.overall.pct == null
                                    ? "Review"
                                    : result(a)?.report.overall.pct + "%"}
                                </button>
                              ) : (
                                active.includes(r) && (
                                  <button
                                    onClick={() =>
                                      open("Assign role", x.id + ":" + r.id)
                                    }
                                  >
                                    Assign
                                  </button>
                                )
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        {["Reports", "Analytics"].includes(page) && (
          <>
            <div className="row wrap">
              <select
                aria-label="Client"
                value={clientId}
                onChange={(e) => {
                  setClientId(e.target.value);
                  setReportJob("");
                }}
              >
                <option value="">All clients</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Job"
                value={reportJob}
                onChange={(e) => setReportJob(e.target.value)}
              >
                <option value="">All jobs</option>
                {roles
                  .filter((r) => !clientId || r.client === clientId)
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title}
                    </option>
                  ))}
              </select>
              <label>
                Applications since
                <input
                  type="date"
                  value={since}
                  onChange={(e) => setSince(e.target.value)}
                />
              </label>
              <b>Hiring progress</b>
            </div>
            <div className="reportList">
              {" "}
              {roles
                .filter(
                  (r) =>
                    (!clientId || r.client === clientId) &&
                    (!reportJob || r.id === reportJob),
                )
                .map((r) => {
                  const aa = apps.filter(
                    (a) =>
                      a.role === r.id &&
                      (!since || day(new Date(a.created)) >= since),
                  );
                  return (
                    <div className="entry" key={r.id}>
                      <h3>
                        {r.title} · {aa.length}{" "}
                        {aa.length === 1 ? "application" : "applications"}
                      </h3>
                      {stages.map((s) => {
                        const n = aa.filter((a) => a.status === s).length;
                        return (
                          <div key={s} className="row">
                            <span style={{ minWidth: 140 }}>
                              {s} · {n}
                            </span>
                            <progress max={aa.length || 1} value={n} />
                          </div>
                        );
                      })}
                      {aa.some((a) => a.status === "Shortlisted") && (
                        <button
                          onClick={() =>
                            exportRows(
                              aa
                                .filter((a) => a.status === "Shortlisted")
                                .map((a) => a.id),
                            )
                          }
                        >
                          Export shortlist
                        </button>
                      )}
                      {aa.length > 0 && (
                        <button onClick={() => exportRows(aa.map((a) => a.id))}>
                          Export screening report
                        </button>
                      )}
                    </div>
                  );
                })}
            </div>
          </>
        )}
        {page === "Integrations" && (
          <>
            <h2>Import candidates from a spreadsheet</h2>
            <Csv
              call={request}
              refresh={() => data.refetch()}
              roles={active.map((r) => ({ id: version(r).id, name: r.title }))}
            />
          </>
        )}
        {["Help", "Demo guide"].includes(page) && (
          <>
            <h2>Walk through a review</h2>
            <ol>
              <li>
                Open the fictional workspace or add a client and create two
                roles.
              </li>
              <li>
                Add resumes once, choose both roles and paste the example below.
              </li>
              <li>
                Open Talent pool and compare evidence. Confirm a decision for
                one role.
              </li>
              <li>Open Shortlist and export an anonymized report.</li>
            </ol>
            <pre>{sample}</pre>
            <p>
              Check suggested skills against the resume before deciding. Use
              synthetic documents only.
            </p>
            {d.demo_enabled && (
              <div className="row wrap">
                <button
                  className="green"
                  disabled={busy}
                  onClick={() => act(() => demo())}
                >
                  Open demo workspace
                </button>
                <button onClick={() => open("Reset demo")}>Reset demo</button>
              </div>
            )}
          </>
        )}
      </section>
    </>
  );
  const reviewForm = (decision = false) => (
    <form
      onSubmit={submit(async (f) => {
        if (!decision && reviewMode === "Schedule") {
          const date = new Date(String(f.get("date")));
          if (!Number.isFinite(date.getTime()) || date.getTime() <= Date.now())
            throw Error("Choose a future interview time.");
          f.set("action", "Interview");
          f.set(
            "reason",
            "Interview on " +
              date.toISOString() +
              " with " +
              String(f.get("host")).trim(),
          );
          f.delete("host");
          f.delete("date");
        }
        if (!decision && meetingDate && reviewMode === "Feedback")
          f.set(
            "reason",
            "Completed interview on " + meetingDate.toISOString(),
          );
        await request("/applications/" + current.id, {
          revision: current.revision,
          result: result(current)?.id || "",
          ...Object.fromEntries(f),
        });
        setSelected((ids) => ids.filter((id) => id !== current.id));
        if (!decision) setSection("History");
      }, decision)}
    >
      {decision ? (
        <>
          <p>
            {name(doc(current))} · {byId(roles, current.role).title} · Currently{" "}
            {current.status}
          </p>
          <input type="hidden" name="action" value="Decision" />
          <label>
            {target === "Closed"
              ? "Reject and close application"
              : "New status"}
            <select
              name="status"
              defaultValue={
                target ||
                (current.status === "Shortlisted" ? "New" : "Shortlisted")
              }
            >
              {stages.map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </select>
          </label>
          <label>
            Reason
            <select name="reason" required defaultValue="">
              <option disabled value="">
                Choose reason
              </option>
              {[
                "Reviewed role evidence",
                "Need project example",
                "Clarify skill",
                "Check extraction",
                "Revisit decision",
              ].map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </select>
          </label>
        </>
      ) : (
        <>
          <label>
            Record
            <select
              name="action"
              value={reviewMode}
              onChange={(e) => {
                mode(e.target.value);
                setMeetingDate(undefined);
              }}
            >
              <option value="Schedule">Schedule interview</option>
              {[
                "Note",
                "Correction",
                "Question",
                "Interview",
                "Cancel interview",
                "Feedback",
              ].map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </select>
          </label>
          {reviewMode === "Schedule" ? (
            <>
              <label>
                Date and time (
                {Intl.DateTimeFormat().resolvedOptions().timeZone})
                <input required name="date" type="datetime-local" />
              </label>
              <label>
                Interviewer
                <input name="host" required pattern=".*\S.*" maxLength={120} />
              </label>
              <p>
                This records the interview in Folio. Send invitations
                separately.
              </p>
            </>
          ) : meetingDate ? (
            <p>
              Confirm the interview on {meetingDate.toLocaleString()} took
              place.
            </p>
          ) : (
            <label>
              Details
              <textarea name="reason" required />
            </label>
          )}
        </>
      )}
      <label>
        {meetingDate ? "Interview feedback" : "Additional notes"}
        <textarea name="notes" required={!!meetingDate} />
      </label>
      <div className="row">
        {save(
          decision
            ? "Confirm decision"
            : reviewMode === "Schedule"
              ? "Save interview"
              : meetingDate
                ? "Confirm completion"
                : "Save record",
        )}
        <button type="button" onClick={() => open("")}>
          Cancel
        </button>
      </div>
    </form>
  );
  const profileView = current && (
    <>
      <h3 className="row">
        <Face name={name(doc(current))} />
        {name(doc(current))} · {byId(roles, current.role).title}
      </h3>
      {!blind && (
        <p>
          {doc(current).extraction?.emails?.join(" · ") || "Email unavailable"}{" "}
          {doc(current).extraction?.phones?.join(" · ")}
        </p>
      )}
      <p>
        {months(doc(current))
          ? months(doc(current)) + " months of documented employment"
          : "Experience needs verification"}{" "}
        · ATS {doc(current).extraction?.ats.quick.total ?? "unavailable"}
      </p>
      <section className="matches">
        <h3>Role matches</h3>
        {matchesByDoc.get(current.doc)?.map((a) => {
          const value = result(a)?.report.overall.pct;
          return (
            <button
              key={a.id}
              aria-pressed={a.id === current.id}
              onClick={() => profile(a.id)}
            >
              <span>
                {byId(roles, a.role).title} · {a.status}
              </span>
              <Match value={value} />
              {value != null && (
                <progress
                  value={value}
                  max={100}
                  aria-label={byId(roles, a.role).title}
                />
              )}
            </button>
          );
        })}
        <small>
          Match shows skill coverage for a job. ATS measures resume readability.
          Check the evidence before deciding.
        </small>
      </section>
      <div className="row wrap">
        <span className="pill">{current.status}</span>
        {result(current)?.version === version(byId(roles, current.role)).id ? (
          <>
            <button className="green" onClick={() => decide(current.id)}>
              {current.status === "Shortlisted"
                ? "Remove from shortlist"
                : "Shortlist"}
            </button>
            <button onClick={() => decide(current.id)}>Change status</button>
            <button onClick={() => decide(current.id, "Closed")}>Reject</button>
          </>
        ) : (
          <span>Screen this resume before changing its status.</span>
        )}
      </div>
      <div className="row wrap">
        <button
          onClick={() => {
            mode("Schedule");
            setMeetingDate(undefined);
            setSection("Notes");
          }}
        >
          Schedule interview
        </button>
        <button
          onClick={() => {
            mode("Note");
            setMeetingDate(undefined);
            setSection("Notes");
          }}
        >
          Add note
        </button>
      </div>
      <div className="tabs">
        {[
          "Evidence",
          "ATS",
          "Original",
          "Background",
          "Interviews",
          "Questions",
          "Notes",
          "History",
          "Versions",
        ].map((t) => (
          <button
            className={section === t ? "active" : ""}
            key={t}
            onClick={() => {
              if (t === "Notes") {
                mode("Note");
                setMeetingDate(undefined);
              }
              setSection(t);
            }}
          >
            {(
              {
                Evidence: "Overview",
                Background: "Experience",
                Original: "Resume",
                History: "Activity",
                Versions: "Past results",
                Questions: "Interview questions",
              } as Record<string, string>
            )[t] || t}
          </button>
        ))}
      </div>
      {section === "Interviews" && (
        <>
          <h3>Interview history</h3>
          {!interviews.some((x) => x.id === current.id) && (
            <p>No interviews recorded.</p>
          )}
          {interviews
            .filter((x) => x.id === current.id)
            .map((i) => (
              <p key={i.e.id}>
                {i.status} ·{" "}
                {i.slot ? i.slot.date.toLocaleString() : when(i.e.created)}{" "}
                {!blind && (i.slot?.host || i.e.details.reason)}
              </p>
            ))}
        </>
      )}
      {section === "Evidence" &&
        (result(current) ? (
          <>
            <p>
              <b>Matched skills</b>{" "}
              {result(current)!.report.matched.join(", ") ||
                "No skills confirmed"}
            </p>
            <p>
              <b>Verify with candidate</b>{" "}
              {result(current)!.report.missing.join(", ") ||
                "No additional skills flagged"}
            </p>
            <Evidence report={result(current)!.report} />
            {doc(current).extraction?.inference?.summary && (
              <section className="atsbox">
                <strong>AI summary · Review against evidence</strong>
                <p>{doc(current).extraction?.inference?.summary}</p>
              </section>
            )}
          </>
        ) : (
          <p>Awaiting report. Check Home for processing status.</p>
        ))}
      {section === "ATS" && <AtsView ats={doc(current).extraction?.ats} />}
      {section === "Background" &&
        (blind ? "Names hidden" : <Background ex={doc(current).extraction} />)}
      {section === "Questions" && (
        <>
          <h3>Suggested interview questions</h3>
          <p>
            Edit and approve questions individually. Saved questions appear in
            Activity.
          </p>
          {Object.keys(result(current)?.report.items || {}).map((skill) => (
            <form
              key={skill}
              onSubmit={submit(async (f) => {
                await request("/applications/" + current.id, {
                  revision: current.revision,
                  reason: f.get("reason"),
                  action: "Question",
                });
                setSection("History");
              }, false)}
            >
              <label>
                {skill}
                <textarea
                  name="reason"
                  required
                  defaultValue={
                    "Describe a project using " +
                    skill +
                    ". What did you implement and how did you test it?"
                  }
                />
              </label>
              {save("Approve question")}
            </form>
          ))}
        </>
      )}
      {section === "Original" &&
        (blind ? (
          "Names hidden"
        ) : (
          <>
            {cloud && doc(current).extraction?.scan !== "Cleared" ? (
              <p>
                The original file is unavailable. Review the extracted text
                below.
              </p>
            ) : (
              <button
                onClick={() =>
                  act(
                    () =>
                      request(
                        "/resumes/" + current.doc + "/download",
                        undefined,
                        doc(current).filename,
                      ),
                    false,
                  )
                }
              >
                Download original
              </button>
            )}

            <pre>{doc(current).extraction?.text}</pre>
          </>
        ))}
      {section === "Notes" && reviewForm()}
      {section === "History" && activity(current.id)}
      {section === "Versions" &&
        results
          .filter((r) => r.application === current.id)
          .map((r) => (
            <details key={r.id}>
              <summary>Screened {when(r.created)}</summary>
              <Evidence report={r.report} />
            </details>
          ))}
    </>
  );

  const close = () => {
    if (busy) return;
    setModal("");
    setError("");
  };
  return (
    <>
      <Shell
        organization={orgs?.find((o) => o.id === org)?.name}
        access={
          new Map([
            ["admin", "Administrator"],
            ["hiring_manager", "Hiring manager"],
            ["client_viewer", "Client viewer"],
            ["recruiter", "Recruiter"],
          ]).get(access ?? "") || "Workspace member"
        }
        find={() => {
          if (page !== "Talent pool") go("Talent pool", "");
          requestAnimationFrame(() =>
            document.querySelector<HTMLInputElement>(".search input")?.focus(),
          );
        }}
        page={page}
        go={(v) =>
          v === "Upload"
            ? active.length
              ? bulk()
              : create()
            : v === "Shortlist" &&
                !apps.some((a) => a.role === rid && a.status === "Shortlisted")
              ? go(v, apps.find((a) => a.status === "Shortlisted")?.role)
              : go(v)
        }
        logo={brand}
        name={me.data?.display_name}
        account={() => open("More")}
        workspace={
          <select
            aria-label="Workspace"
            value={org}
            onChange={(e) => switchTo(e.target.value)}
          >
            {orgs?.map((o) => (
              <option value={o.id} key={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        }
        search={
          [
            "Clients",
            "Job roles",
            "Talent pool",
            "Shortlist",
            "Screening",
          ].includes(page)
            ? searchbox
            : null
        }
        action={
          page === "Job roles" ? (
            <button className="green" onClick={create}>
              <Plus />
              {clients.some((c) => !c.archived) ? "Create job" : "Add client"}
            </button>
          ) : page === "Clients" ? (
            <button className="green" onClick={() => open("Add client")}>
              <Plus />
              Add client
            </button>
          ) : ["Screening", "Shortlist"].includes(page) && active.length ? (
            <button className="green" onClick={upload}>
              <Upload />
              Upload resumes
            </button>
          ) : page === "Settings" ? (
            <button onClick={() => open("More")}>Account options</button>
          ) : null
        }
      >
        {!modal && warning}
        {notice && !modal && (
          <p className="atsbox" role="status">
            {notice}
          </p>
        )}
        {receipt?.org === org &&
          ["Home", "Screening", "Talent pool"].includes(page) && (
            <section aria-label="Screening progress" className="panel pad">
              <div className="row wrap">
                <b>Latest screening</b>
                <span>
                  {receipt.accepted} {receipt.accepted === 1 ? "file" : "files"}{" "}
                  accepted · {receipt.roles.length}{" "}
                  {receipt.roles.length === 1 ? "role" : "roles"} ·{" "}
                  {receipt.duplicates} existing files reused
                </span>
                <button
                  className="plain end"
                  aria-label="Dismiss progress"
                  onClick={() => setReceipt(undefined)}
                >
                  <X />
                </button>
              </div>
              <div role="status">
                {receipt.ids.length === 0
                  ? "All results already available"
                  : (processing.length
                      ? stageLabel(processing[0].stage) + " · "
                      : "") +
                    completed.length +
                    " completed · " +
                    processing.length +
                    " processing · " +
                    problems.length +
                    " need attention"}
              </div>
              {problems.some((j) => j.stage === "Failed") && (
                <p>
                  {problems.filter((j) => j.stage === "Failed").length} failed.
                  Review issues to retry.
                </p>
              )}
              {tracked.length > 0 && (
                <progress
                  aria-label="Finished jobs"
                  value={completed.length + problems.length}
                  max={receipt.ids.length}
                />
              )}
              <div className="row wrap">
                {receipt.roles.map((id) => (
                  <button
                    className="plain"
                    key={id}
                    onClick={() => go("Screening", id)}
                  >
                    {byId(roles, id)?.title}
                  </button>
                ))}
                {page !== "Talent pool" && (
                  <button onClick={() => go("Talent pool")}>
                    View role matrix
                  </button>
                )}
                {problems.length > 0 && page !== "Home" && (
                  <button onClick={() => go("Home")}>Review issues</button>
                )}
              </div>
            </section>
          )}
        {page === "Reports" &&
          d.shares.map((x, i) => (
            <div className="panel pad row" key={x.id}>
              Shared shortlist {i + 1} · Expires {when(x.expires)}{" "}
              <button
                className="end"
                onClick={() =>
                  act(() => request("/shares/" + x.id + "/revoke", {}))
                }
              >
                Revoke
              </button>
            </div>
          ))}
        {data.error && (
          <button onClick={() => data.refetch()}>Refresh failed · Retry</button>
        )}
        {["Home", "Job roles"].includes(page)
          ? home
          : ["Screening", "Shortlist"].includes(page)
            ? screen
            : other}
      </Shell>
      {modal && (
        <Modal
          key={modal}
          title={
            (
              {
                More: "Account",
                "Add resumes": "Screen resumes",
                "Bulk screening": "Screen resumes",
                "Create role": "Create job",
              } as Record<string, string>
            )[modal] || modal
          }
          close={close}
          wide={["Compare", "Candidate profile"].includes(modal)}
        >
          {warning}
          {modal === "More" && (
            <div className="menu">
              {menu.map((m) => (
                <button key={m} onClick={() => go(m)}>
                  {m === "Integrations" ? "Import resumes" : m}
                </button>
              ))}
              <button
                disabled={busy}
                onClick={() =>
                  act(async () => {
                    if (cloud) {
                      const { error } = await cloud.auth.signOut({
                        scope: "local",
                      });
                      if (error)
                        throw Error(
                          "Sign out failed. Check your connection and retry.",
                        );
                    } else await request("/auth/logout", {});
                    clear(false);
                  })
                }
              >
                Logout
              </button>
            </div>
          )}
          {modal === "Reset demo" && (
            <>
              <p>Delete and recreate only your synthetic demo workspace?</p>
              <button onClick={() => act(() => demo(true))} disabled={busy}>
                Confirm reset
              </button>
            </>
          )}
          {["Add client", "Edit client"].includes(modal) && (
            <form
              onSubmit={submit(async (f) => {
                await request("/clients?id=" + edit, {
                  name: f.get("name"),
                  details: values(clientFields, f),
                  archived: f.has("archive"),
                });
              })}
            >
              <label>
                Client name
                <input name="name" required defaultValue={client?.name} />
              </label>
              {details(clientFields, client?.details)}
              {client && (
                <label className="row">
                  <input
                    type="checkbox"
                    name="archive"
                    defaultChecked={!!client.archived}
                  />
                  Archive
                </label>
              )}
              <hr />
              {save("Save client")}
            </form>
          )}
          {["Create role", "Edit criteria"].includes(modal) && (
            <JobForm
              clients={clients}
              edited={edited}
              criteria={edited ? version(edited).criteria : undefined}
              act={act}
              request={request}
              go={go}
              busy={busy}
              submit={submit}
              save={save}
            />
          )}
          {["Bulk screening", "Add resumes"].includes(modal) && (
            <Bulk
              createJob={create}
              textOnly={d.text_only}
              org={org}
              roles={active.map((r) => ({
                id: r.id,
                version: version(r).id,
                client: byId(clients, r.client).name,
                label: byId(clients, r.client).name + " · " + r.title,
              }))}
              initial={edit || (active.includes(role) ? role.id : "")}
              upload={(body) =>
                cloud
                  ? directUpload(body, request, d.text_only)
                  : request("/resumes/bulk-upload", body)
              }
              refresh={() => data.refetch()}
              lock={setBusy}
              finish={(value) => {
                setReceipt(value);
                go("Screening", value.roles[0]);
              }}
            />
          )}
          {modal === "Candidate profile" && profileView}
          {modal === "Confirm decision" && reviewForm(true)}
          {modal === "Compare" && (
            <div className="row">
              <button onClick={() => exportRows(compareIds)}>
                Export comparison
              </button>
            </div>
          )}
          {modal === "Compare" &&
            compareIds.map((id) => {
              const a = byId(apps, id);
              return (
                <section key={id}>
                  <div className="row">
                    <Face name={name(doc(a))} />
                    <h2>{name(doc(a))}</h2>
                    <button
                      className="plain"
                      aria-label={"Remove " + name(doc(a))}
                      onClick={() => {
                        setCompareIds(toggle(compareIds, id));
                        if (compareIds.length <= 2) close();
                      }}
                    >
                      <X />
                    </button>
                  </div>
                  <p>
                    {months(doc(a))
                      ? months(doc(a)) + " months’ experience"
                      : "Verify experience"}{" "}
                    · ATS {doc(a).extraction?.ats.quick.total ?? "unavailable"}
                  </p>
                  <select
                    aria-label={"Job for " + name(doc(a))}
                    value={id}
                    onChange={(e) => {
                      const next = e.target.value;
                      setCompareIds(
                        compareIds.map((item) => (item === id ? next : item)),
                      );
                    }}
                  >
                    {matchesByDoc
                      .get(a.doc)
                      ?.filter(
                        (other) =>
                          result(other) &&
                          (!compareIds.includes(other.id) || other.id === id),
                      )
                      .map((other) => (
                        <option key={other.id} value={other.id}>
                          {byId(roles, other.role).title}
                        </option>
                      ))}
                  </select>
                  <div className="row wrap">
                    <button onClick={() => profile(id)}>Review</button>
                    {result(a)?.version === version(byId(roles, a.role)).id && (
                      <button onClick={() => decide(id)}>
                        {a.status === "Shortlisted"
                          ? "Remove from shortlist"
                          : "Shortlist"}
                      </button>
                    )}
                  </div>
                  {!blind && (
                    <details>
                      <summary>Experience and education</summary>
                      <Background ex={doc(a).extraction} />
                    </details>
                  )}
                  {result(a) && <Evidence report={result(a)!.report} />}
                  <details>
                    <summary>ATS breakdown</summary>
                    <AtsView ats={doc(a).extraction?.ats} />
                  </details>
                </section>
              );
            })}
          {modal === "Share shortlist" && (
            <>
              <p>
                Anyone with this link can view {selected.length} anonymized
                records for 24 hours. Includes role title, coverage, documented
                and missing skills. Revoke from Reports.
              </p>
              {link ? (
                <>
                  <label>
                    Private link
                    <input
                      readOnly
                      value={link}
                      onFocus={(e) => e.target.select()}
                    />
                  </label>
                  <small>No message was sent.</small>
                </>
              ) : (
                <button
                  className="green"
                  disabled={busy}
                  onClick={() =>
                    act(async () => {
                      const share = await request<{ token: string }>(
                        "/shares",
                        { ids: selected },
                      );
                      setLink(
                        location.origin + "/#presentation=" + share.token,
                      );
                    }, false)
                  }
                >
                  Create private link
                </button>
              )}
            </>
          )}
          {modal === "Screen for other roles" && (
            <form
              onSubmit={submit(async (f) =>
                screenSelected(f.getAll("target").map(String)),
              )}
            >
              <p>
                Reuse {selected.length} selected resumes. Existing applications
                and decisions stay unchanged.
              </p>
              {active
                .filter((r) => r.id !== role.id)
                .map((r) => (
                  <label className="row" key={r.id}>
                    <input type="checkbox" name="target" value={r.id} />
                    {byId(clients, r.client).name} · {r.title}
                  </label>
                ))}
              <label className="row">
                <input type="checkbox" required />I have permission to reuse
                these resumes for the selected roles.
              </label>
              {save("Confirm screening")}
            </form>
          )}
          {modal === "Export report" && (
            <form
              onSubmit={submit(async (f) =>
                request(
                  "/reports/generate",
                  {
                    ids: readyIds,
                    format: f.get("format"),
                    anonymous: f.has("anonymous"),
                  },
                  "folio." + f.get("format"),
                ),
              )}
            >
              <p>
                {readyIds.length}{" "}
                {readyIds.length === 1 ? "application" : "applications"} ready
                to export
              </p>
              {exportIds.length > readyIds.length && (
                <p>
                  {exportIds.length - readyIds.length} excluded because they
                  have no screening result yet.
                </p>
              )}
              <label>
                Format
                <select name="format">
                  <option value="csv">CSV</option>
                  <option value="xlsx">Excel</option>
                  <option value="pdf">PDF</option>
                </select>
              </label>
              <label className="row">
                <input type="checkbox" name="anonymous" defaultChecked />
                Anonymize names
              </label>
              {readyIds.length > 0 && save("Download")}
            </form>
          )}
          {modal === "Assign role" && (
            <>
              <p>
                Confirm consent to reuse this document for{" "}
                {byId(roles, edit.split(":")[1]).title}.
              </p>
              <button
                onClick={() =>
                  act(() =>
                    request(
                      "/screening/multi-role",
                      {
                        resume_version_ids: [edit.split(":")[0]],
                        role_version_ids: [
                          version(byId(roles, edit.split(":")[1])).id,
                        ],
                      },
                      "",
                      crypto.randomUUID(),
                    ),
                  )
                }
              >
                Confirm screening
              </button>
            </>
          )}
        </Modal>
      )}
    </>
  );
}
