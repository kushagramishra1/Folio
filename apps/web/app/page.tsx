"use client";
import { cloud, CloudLogin, directUpload } from "./cloud";
import { Bulk, type Receipt } from "./bulk";
import { Csv, Team, Background, type Extract } from "./workflows";
import { useState, useEffect, useRef, FormEvent, ReactNode } from "react";
import {
  Layers,
  Users,
  Bookmark,
  ScanText,
  History,
  Upload,
  Plus,
  BriefcaseBusiness,
  UserPlus,
  ArrowRight,
  ChevronRight,
  ChevronDown,
  Pencil,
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
type Client = Org & { details: Record<string, string>; archived: boolean };
type Role = Entity &
  components["schemas"]["Role"] & {
    version: number;
    details: Record<string, string>;
  };
type Version = Entity & { role: string; number: number; criteria: Role };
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
type Doc = Org & {
  filename: string;
  source: string;
  extraction?: Extract & {
    scan?: string;
    inference?: { state: string; summary?: string };
    text: string;
    ats: ATS;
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
type EventRow = Entity & {
  actor: string;
  action: string;
  subject: string;
  details: {
    reason?: string;
    notes?: string;
    previous?: string;
    status?: string;
    role?: string;
    version?: number;
    snapshot?: Score;
  };
};
type Application = Entity & {
  status: string;
  role: string;
  doc: string;
  revision: number;
};
type Data = {
  shares: { id: string; expires: string }[];
  provider: string;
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
const menu = [
  "Clients",
  "Job roles",
  "Talent pool",
  "Interviews",
  "Reports",
  "Analytics",
  "Team",
  "Integrations",
  "Settings",
  "Demo guide",
  "Help",
];
const tabs = ["Home", "Screening", "Shortlist", "ATS checker", "Activity"];
const icons = [Layers, Users, Bookmark, ScanText, History];
const fields = [
  "Location",
  "Work mode",
  "Department",
  "Industry",
  "Responsibilities",
  "Education",
  "Certifications",
  "Experience",
  "Domain",
  "Employment type",
  "Salary range",
  "Currency",
  "Notice",
  "Openings",
  "Deadline",
  "Recruiter",
  "Hiring manager",
  "Description",
];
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
const brand = (
  <div className="brand row">
    <svg width="34" height="35" viewBox="0 0 34 35">
      <path fill="#087659" d="M2 9Q2 2 9 2H33L25 12H13V26L2 35Z" />
      <path fill="#3bb990" d="M15 15H28L15 28Z" />
    </svg>
    Folio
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
          <b>{r.version}</b>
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
      <p>Folio estimate. Vendor parsers may differ.</p>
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
      {r.summary && <p>{r.summary}</p>}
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
function initials(name: string) {
  return name
    .split(" ")
    .map((x) => x[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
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
    [page, setPage] = useState("Home"),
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
    [offset, setOffset] = useState(0),
    [clientId, setClientId] = useState(""),
    [edit, setEdit] = useState(""),
    [extra, setExtra] = useState(false);
  function readUrl() {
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
  function go(view: string, id = rid) {
    history.pushState(null, "", "?" + new URLSearchParams({ view, role: id }));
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
      throw Error(
        typeof e.detail === "string"
          ? e.detail
          : e.detail?.[0]?.msg || "Request failed. Retry.",
      );
    }
    if (download) {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(await res.blob());
      a.download = download;
      a.click();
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
  const [passages, setPassages] = useState<
    { kind: string; quote: string; term: string }[]
  >([]);
  useEffect(() => setPassages([]), [modal, org]);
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
      setError((e as Error).message);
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
  const [exportIds, setExportIds] = useState<string[]>([]);
  const [analysisLabel, setAnalysisLabel] = useState("");
  useEffect(() => setAnalysisLabel(""), [modal, org]);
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
      <main>
        <section className="hero">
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
              <p>Missing · {row.missing.join(", ")}</p>
            </article>
          ))
        )}
      </main>
    );
  if (!token)
    return (
      <main>
        <section className="hero">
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
            <p>{(me.error || data.error)?.message}</p>
            <button onClick={() => location.reload()}>Retry</button>
            <button onClick={() => clear()}>Sign out</button>
          </>
        ) : orgs?.length === 0 ? (
          workspace
        ) : (
          "Loading workspace…"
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
  const doc = (a: Application) => byId(documents, a.doc);
  const name = (x: Doc) => (blind ? "ID " + x.id.slice(0, 7) : x.name);
  const current = byId(apps, focus);
  const edited = byId(roles, edit),
    client = byId(clients, edit);
  const list = apps.filter(
    (a) =>
      a.role === role?.id &&
      (page !== "Shortlist" || a.status === "Shortlisted"),
  );
  const search = (s: string) =>
    s
      .toLowerCase()
      .replace(/[ ._-]/g, "")
      .includes(q.toLowerCase().replace(/[ ._-]/g, ""));
  const filtered = list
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
        return !!rep && result(a)?.version !== version(role).id;
      return true;
    })
    .filter(
      (a) =>
        (filter === "All candidates" || a.status === filter) &&
        search(
          name(doc(a)) + " " + (result(a)?.report.matched.join(" ") || ""),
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
    <div className="row actions">
      {active.length > 0 && (
        <>
          <button className="green" onClick={upload}>
            <Upload />
            Add resumes
          </button>
          <button onClick={bulk}>
            <Layers />
            Bulk screening
          </button>
        </>
      )}
      <button onClick={create}>
        <Plus />
        {clients.some((c) => !c.archived) ? "Create role" : "Add client"}
      </button>
    </div>
  );
  const selector = role && (
    <select
      aria-label="Select role"
      value={role.id}
      onChange={(e) => go(page, e.target.value)}
    >
      {roles.map((r) => (
        <option value={r.id} key={r.id}>
          {byId(clients, r.client).name} · {r.title}
        </option>
      ))}
    </select>
  );
  const profile = (id: string, tab = "Evidence") => {
    setFocus(id);
    setSection(tab);
    open("Candidate profile");
  };
  const decide = (id: string) => {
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
        ? accepted + " applications queued for screening"
        : "These applications are already up to date.",
    );
    setSelected([]);
  }
  const jobs = d.jobs.filter((j) => j.stage !== "Completed");
  const activity = (id?: string) => (
    <>
      {d.events
        .filter(
          (e) =>
            (!id || e.subject === id) &&
            (page !== "Activity" || search(e.action + " " + e.actor)),
        )
        .reverse()
        .map((e) => (
          <div className="entry" key={e.id}>
            <b>{e.action}</b>{" "}
            {e.details.previous &&
              e.details.previous + " → " + e.details.status}
            <small>
              {when(e.created)} · {e.actor.slice(0, 8)} {e.details.role}{" "}
              {e.details.version && " · v" + e.details.version}
            </small>
            {!blind && id && (
              <>
                <p>
                  {e.details.reason} {e.details.notes}
                </p>
                {e.details.snapshot && (
                  <details>
                    <summary>Decision snapshot</summary>
                    <Evidence report={e.details.snapshot} />
                  </details>
                )}
              </>
            )}
          </div>
        ))}
    </>
  );
  const searchbox = (
    <div className="search">
      <Search size={16} />
      <input
        placeholder="Search"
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
  const home = (
    <>
      <section className="hero">
        <span className="pill">
          <Building2 size={15} />
          Recruitment workspace
        </span>
        <h1>Hiring overview</h1>
        {tools}
      </section>
      <div className="tiles">
        {["Open roles", "Applications", "New", "Shortlisted"].map(
          (label, i) => {
            const Icon = [BriefcaseBusiness, Users, UserPlus, Bookmark][i];
            return (
              <div className="tile panel row" key={label}>
                <div className="tileicon">
                  <Icon />
                </div>
                <div>
                  <small>{label}</small>
                  <b className="big">
                    {
                      [
                        active.length,
                        apps.length,
                        apps.filter((a) => a.status === "New").length,
                        apps.filter((a) => a.status === "Shortlisted").length,
                      ][i]
                    }
                  </b>
                </div>
              </div>
            );
          },
        )}
      </div>
      <div className="row toolbar wrap">
        <h2>{page === "Job roles" ? "Job roles" : "Open roles"}</h2>
        <span className="end sub">
          {documents.length} unique files · Applications counted per role
        </span>
      </div>
      <div className="panel">
        {(page === "Job roles" ? roles : active).map((r) => {
          const aa = apps.filter((a) => a.role === r.id);
          return (
            <div className="jobrow" key={r.id}>
              <div>
                <b>{r.title}</b>
                <small>
                  {[
                    byId(clients, r.client).name,
                    r.details.Location,
                    r.details["Work mode"],
                    r.state !== "Open" ? r.state : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </div>
              {["Applications", "New", "Shortlisted"].map((l, i) => (
                <div key={l}>
                  <b>
                    {i ? aa.filter((a) => a.status === l).length : aa.length}
                  </b>
                  <small>{l}</small>
                </div>
              ))}
              <button onClick={() => go("Screening", r.id)}>
                Open role <ArrowRight />
              </button>
            </div>
          );
        })}
        {!active.length && (
          <div className="empty">
            <h3>
              {clients.some((c) => !c.archived)
                ? "Create the first open role for " +
                  clients.find((c) => !c.archived)?.name
                : "Start with a client and an open role"}
            </h3>
            <div className="row wrap">
              {clients.some((c) => !c.archived) && (
                <button onClick={() => open("Add client")}>Add client</button>
              )}
              <button onClick={() => go("Demo guide")}>
                Explore fictional data
              </button>
            </div>
          </div>
        )}
      </div>
      <div className="split">
        <section className="panel pad">
          <h2>Processing & review</h2>
          <p>
            {d.jobs.length - jobs.length} completed · {jobs.length} outstanding
            · {d.events.filter((e) => e.action === "Duplicate upload").length}{" "}
            repeat uploads
          </p>
          {jobs.map((j) => (
            <div className="entry" key={j.id}>
              {name(byId(documents, j.doc))} · {j.stage}{" "}
              <small>
                {j.error} · Attempt {j.attempt}
              </small>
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
        <section className="panel pad">
          <h2>Recent activity</h2>
          {d.events
            .slice(-5)
            .reverse()
            .map((e) => (
              <div className="entry" key={e.id}>
                {e.action}
                <small>{when(e.created)}</small>
              </div>
            ))}
        </section>
      </div>
    </>
  );

  const screen = !role ? (
    home
  ) : (
    <>
      <section className="hero">
        <div className="row">
          <span className="pill">
            <i className="dot" />
            {role.state} role
          </span>
          {selector}
        </div>
        <div className="row">
          <h1>{role.title}</h1>
          <button
            className="plain"
            aria-label="Edit role"
            onClick={() => open("Edit criteria", role.id)}
          >
            <Pencil />
          </button>
        </div>
        <div className="row sub">
          <MapPin size={16} />
          {role.details.Location || "Location unspecified"} ·{" "}
          {role.details["Work mode"] ? role.details["Work mode"] + " · " : ""}
          {
            version(role).criteria.required.split(",").filter(Boolean).length
          }{" "}
          required · v{role.version}
          <button onClick={() => open("Edit criteria", role.id)}>
            Edit criteria
          </button>
        </div>
      </section>
      <div className="row wrap toolbar">
        <h2>
          {page === "Shortlist" ? "Shortlist" : "Candidates"}{" "}
          <span className="count">{filtered.length}</span>
        </h2>
        <div className="end" />
        {searchbox}
        <button onClick={() => setExtra(!extra)}>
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
        {active.length > 0 && (
          <>
            <button onClick={bulk}>
              <Layers />
              Bulk screening
            </button>
            <button className="green" onClick={upload}>
              <Upload />
              Add resumes
            </button>
          </>
        )}
      </div>
      {extra && (
        <div className="row wrap">
          <select
            aria-label="Sort"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            {["Recent", "Name", "Coverage"].map((x) => (
              <option key={x}>{x}</option>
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
              <option key={x}>{x}</option>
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
              <option key={x}>{x}</option>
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
            onClick={() => open("Compare")}
            disabled={
              selected.length < 2 ||
              selected.some((id) => !result(byId(apps, id)))
            }
          >
            Compare
          </button>
          <button onClick={() => exportRows(selected)}>Export selected</button>
          {page === "Shortlist" && (
            <button
              onClick={() => {
                setLink("");
                open("Share shortlist");
              }}
            >
              Share shortlist
            </button>
          )}
          {active.includes(role) && (
            <button
              disabled={busy}
              onClick={() => act(() => screenSelected([role.id]))}
            >
              Rescreen v{role.version}
            </button>
          )}
          {active.some((r) => r.id !== role.id) && (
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
                <th>Match</th>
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
                  stale = res && res.version !== version(role).id;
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
                        <span
                          className={"avatar wide " + (i % 2 ? "initial" : "")}
                        >
                          {initials(name(x))}
                        </span>
                        <span className="wideText">
                          {name(x)}
                          <small>{role.title}</small>
                          {stale && <small>Stale · rescreen</small>}
                        </span>
                      </button>
                    </td>
                    <td>
                      {pct == null ? (
                        <small>
                          {res
                            ? "Needs review"
                            : d.jobs.filter((j) => j.doc === x.id).at(-1)
                                ?.stage}
                        </small>
                      ) : (
                        <div
                          className="ring"
                          style={{
                            background:
                              "conic-gradient(#087659 " + pct + "%,#e7eeea 0)",
                          }}
                        >
                          <b>{pct}%</b>
                        </div>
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
                          className="plain"
                          aria-label={"Review " + name(x)}
                          onClick={() => profile(a.id)}
                        >
                          <ChevronRight />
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
        {filtered.length} applications · ATS quick check v1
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
  const other = (
    <>
      <section className="hero">
        <span className="pill">Recruitment workspace</span>
        <h1>{page}</h1>
        {["Talent pool", "Activity", "Clients"].includes(page) && searchbox}
      </section>
      <section className="panel pad">
        {page === "Clients" && (
          <>
            <button className="green" onClick={() => open("Add client")}>
              <Plus />
              Add client
            </button>
            {clients
              .filter((c) => search(c.name))
              .map((c) => (
                <div className="entry" key={c.id}>
                  <div className="row">
                    <b>{c.name}</b>
                    {c.archived ? "Archived" : ""}
                    <button
                      className="end"
                      onClick={() => open("Edit client", c.id)}
                    >
                      Edit
                    </button>
                  </div>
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
              Standalone check · No application created. Original checks clear
              when you edit the text.
            </p>
            {d.text_only && (
              <p>
                Files are read on this device. Only extracted text is checked.
                Review OCR and formatting before using the result.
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
                  setText(e.target.value);
                  setAts(undefined);
                }}
              />
            </label>
            <div className="row wrap">
              <button
                disabled={busy}
                onClick={() => {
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
            user={me.data!.id}
            clients={clients}
            call={request}
            refresh={() => me.refetch()}
          />
        )}
        {page === "Team" &&
          d.members.map((m) => (
            <p key={m.actor}>
              {m.actor} · {m.access}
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
            <h2>New workspace</h2>
            {workspace}
          </>
        )}
        {page === "Interviews" && (
          <>
            <h2>Interview log</h2>
            <p>Record manual scheduling and changes from candidate profiles.</p>
            {d.events
              .filter((e) => e.action.includes("nterview"))
              .map((e) => (
                <div className="entry" key={e.id}>
                  <button onClick={() => profile(e.subject, "History")}>
                    {name(doc(byId(apps, e.subject)))}
                  </button>
                  {e.action} · {e.details.reason} · {e.details.notes}
                </div>
              ))}
          </>
        )}
        {page === "Talent pool" && (
          <>
            <h2>Cross-role evidence</h2>
            <p>
              {documents.length} unique files. Names and extracted text are
              searchable.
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
                      search(name(x) + (blind ? "" : x.extraction?.text)),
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
                          const a = apps.find(
                            (a) => a.doc === x.id && a.role === r.id,
                          );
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
                onChange={(e) => setClientId(e.target.value)}
              >
                <option value="">All clients</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <b>Current stage by role</b>
            </div>
            {roles
              .filter((r) => !clientId || r.client === clientId)
              .map((r) => {
                const aa = apps.filter((a) => a.role === r.id);
                return (
                  <div className="entry" key={r.id}>
                    <h3>
                      {r.title} · {aa.length} applications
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
                    {aa.length > 0 && (
                      <button onClick={() => exportRows(aa.map((a) => a.id))}>
                        Export role
                      </button>
                    )}
                  </div>
                );
              })}
          </>
        )}
        {page === "Integrations" && (
          <>
            <h2>Connections</h2>
            <Csv
              call={request}
              refresh={() => data.refetch()}
              roles={active.map((r) => ({ id: version(r).id, name: r.title }))}
            />
            {cloud && <p>Account email · Supabase Auth</p>}
            <p>JD inference · {d.provider}</p>
            {[
              "Greenhouse",
              "Lever",
              "Zoho Recruit",
              "Workable",
              "Calendar",
              "Outlook",
              "Recruiter SMTP",
            ].map((x) => (
              <div key={x} className="entry">
                {x} · Connector unavailable
              </div>
            ))}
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
              Rules-based coverage. JD model · {d.provider}. Use synthetic
              documents only.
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
            New status
            <select
              name="status"
              defaultValue={
                current.status === "Shortlisted" ? "New" : "Shortlisted"
              }
            >
              {stages.map((x) => (
                <option key={x}>{x}</option>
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
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        </>
      ) : (
        <>
          <label>
            Record
            <select name="action">
              {[
                "Note",
                "Correction",
                "Question",
                "Interview",
                "Cancel interview",
                "Feedback",
              ].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            Details or interview date, timezone and interviewer
            <textarea name="reason" required />
          </label>
        </>
      )}
      <label>
        Additional notes
        <textarea name="notes" />
      </label>
      <div className="row">
        {save(decision ? "Confirm decision" : "Save record")}
        <button type="button" onClick={() => open("")}>
          Cancel
        </button>
      </div>
    </form>
  );
  const profileView = current && (
    <>
      <h3>
        {name(doc(current))} · {byId(roles, current.role).title}
      </h3>
      <div className="row">
        <span className="pill">{current.status}</span>
        {result(current)?.version === version(byId(roles, current.role)).id ? (
          <button className="green" onClick={() => decide(current.id)}>
            Change status
          </button>
        ) : (
          <span>Current screening required</span>
        )}
      </div>
      <div className="tabs">
        {[
          "Evidence",
          "ATS",
          "Original",
          "Background",
          "Questions",
          "Notes",
          "History",
          "Versions",
        ].map((t) => (
          <button
            className={section === t ? "active" : ""}
            key={t}
            onClick={() => setSection(t)}
          >
            {t}
          </button>
        ))}
      </div>
      {section === "Evidence" &&
        (result(current) ? (
          <>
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
          <h3>Manual interview templates</h3>
          <p>
            Edit and approve questions individually. Saved questions appear in
            History.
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
              <p>Original restricted until malware scanning clears the file.</p>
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
            <p>{doc(current).extraction?.inference?.state}</p>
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
              <summary>
                v{byId(versions, r.version).number} · {when(r.created)}
              </summary>
              <Evidence report={r.report} />
            </details>
          ))}
    </>
  );

  const details = (names: string[], initial?: Record<string, string>) => (
    <details>
      <summary>Additional details</summary>
      <div className="split">
        {names.map((k) => (
          <label key={k}>
            {k}
            <input name={k} defaultValue={initial?.[k]} />
          </label>
        ))}
      </div>
    </details>
  );
  const values = (fields: string[], f: FormData) =>
    Object.fromEntries(fields.map((k) => [k, f.get(k)]));
  const close = () => {
    if (busy) return;
    setModal("");
    setError("");
  };
  return (
    <>
      <header>
        <nav>
          {brand}
          {tabs.map((v, i) => {
            const Icon = icons[i];
            return (
              <button
                key={v}
                className={page === v ? "active" : ""}
                onClick={() => go(v)}
              >
                <Icon />
                {v}
              </button>
            );
          })}
          <button onClick={() => open("More")}>
            More <ChevronDown />
          </button>
          <select
            className="end"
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
          <button
            className="avatar"
            aria-label="Account"
            onClick={() => open("More")}
          >
            {me.data?.id.slice(0, 2).toUpperCase()}
          </button>
        </nav>
      </header>
      <main>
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
                  : completed.length +
                    " completed · " +
                    processing.length +
                    " processing · " +
                    problems.length +
                    " need attention"}
              </div>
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
          d.shares.map((x) => (
            <div className="panel pad row" key={x.id}>
              Share {x.id.slice(0, 8)} · Expires {when(x.expires)}{" "}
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
      </main>
      {modal && (
        <Modal
          key={modal}
          title={modal}
          close={close}
          wide={["Compare", "Candidate profile"].includes(modal)}
        >
          {warning}
          {modal === "More" && (
            <div className="menu">
              {menu.map((m) => (
                <button key={m} onClick={() => go(m)}>
                  {m}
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
            <form
              onSubmit={submit(async (f) => {
                const id = await request<string>("/jobs?id=" + edit, {
                  client: edited?.client || f.get("client"),
                  title: f.get("title"),
                  required: f.get("required"),
                  preferred: f.get("preferred"),
                  state: f.get("state"),
                  version: edited?.version || 0,
                  approved: f.has("approved"),
                  details: values(fields, f),
                });
                go("Screening", id);
              })}
            >
              <label>
                Client
                <select
                  name="client"
                  disabled={!!edited}
                  defaultValue={edited?.client}
                >
                  {clients
                    .filter((c) => !c.archived)
                    .map((c) => (
                      <option value={c.id} key={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Role title
                <input name="title" defaultValue={edited?.title} required />
              </label>
              <small>
                Separate skill units with commas. Use OR for alternatives.
              </small>
              <label>
                Required skills
                <textarea
                  name="required"
                  defaultValue={edited && version(edited).criteria.required}
                />
              </label>
              <label>
                Preferred skills
                <input
                  name="preferred"
                  defaultValue={edited && version(edited).criteria.preferred}
                />
              </label>
              <details>
                <summary>Analyze a job description</summary>
                <label>
                  Job description
                  <textarea
                    name="Description"
                    defaultValue={edited?.details.Description}
                    onChange={() => {
                      setPassages([]);
                      setAnalysisLabel("");
                    }}
                  />
                </label>
                <small>
                  Model · {d.provider}. Only submit synthetic job text.
                </small>
                <button
                  type="button"
                  disabled={busy}
                  onClick={(e) => {
                    const text = new FormData(e.currentTarget.form!).get(
                      "Description",
                    );
                    void act(async () => {
                      const out = await request<{
                        passages: typeof passages;
                        method: string;
                        unavailable?: string;
                      }>("/jobs/analyze-description", { text });
                      setPassages(out.passages);
                      setAnalysisLabel(
                        out.method +
                          " · " +
                          out.passages.length +
                          " suggestions" +
                          (out.unavailable ? " · AI unavailable" : ""),
                      );
                    }, false);
                  }}
                >
                  Analyze description
                </button>
                {analysisLabel && <p role="status">{analysisLabel}</p>}
                {passages.map((p, i) => (
                  <div key={i} className="entry">
                    <b>
                      {p.kind} · {p.term}
                    </b>
                    <p>{p.quote}</p>
                    <div className="row">
                      {["required", "preferred"].map((k) => (
                        <button
                          key={k}
                          type="button"
                          onClick={(e) => {
                            const input =
                              e.currentTarget.form!.elements.namedItem(
                                k,
                              ) as HTMLInputElement;
                            const other =
                              e.currentTarget.form!.elements.namedItem(
                                k === "required" ? "preferred" : "required",
                              ) as HTMLInputElement;
                            const different = (s: string) =>
                              s.trim().toLowerCase() !==
                              p.term.trim().toLowerCase();
                            other.value = other.value
                              .split(/[,\n]/)
                              .filter(different)
                              .join(", ");
                            input.value = [
                              input.value
                                .split(/[,\n]/)
                                .filter(different)
                                .join(", "),
                              p.term,
                            ]
                              .filter(Boolean)
                              .join(", ");
                          }}
                        >
                          Add {k}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </details>
              {details(
                fields.filter((k) => k !== "Description"),
                edited?.details,
              )}
              <label>
                State
                <select name="state" defaultValue={edited?.state || "Open"}>
                  {["Open", "Draft", "Paused", "Closed", "Archived"].map(
                    (x) => (
                      <option key={x}>{x}</option>
                    ),
                  )}
                </select>
              </label>
              <label className="row">
                <input type="checkbox" name="approved" />I approve these
                criteria
              </label>
              {edited && (
                <p>
                  New version. Previous results remain available until you
                  explicitly rescreen.
                </p>
              )}
              {save(edited ? "Save new version" : "Save role")}
            </form>
          )}
          {["Bulk screening", "Add resumes"].includes(modal) && (
            <Bulk
              textOnly={d.text_only}
              org={org}
              roles={active.map((r) => ({
                id: r.id,
                version: version(r).id,
                label: byId(clients, r.client).name + " · " + r.title,
              }))}
              initial={active.includes(role) ? role.id : ""}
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
          {modal === "Compare" &&
            selected.map((id) => {
              const a = byId(apps, id);
              return (
                <section key={id}>
                  <h2>{name(doc(a))}</h2>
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
              <p>{readyIds.length} applications ready to export</p>
              {exportIds.length > readyIds.length && (
                <p>
                  {exportIds.length - readyIds.length} excluded because they
                  have no screening result yet.
                </p>
              )}
              <label>
                Format
                <select name="format">
                  <option>csv</option>
                  <option>xlsx</option>
                  <option>pdf</option>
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
