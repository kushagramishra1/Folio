import { useState, useEffect, useRef, type ReactNode } from "react";
import {
  House,
  Building2,
  BriefcaseBusiness,
  ScanLine,
  Users,
  Bookmark,
  CalendarDays,
  ChartColumn,
  History,
  Settings,
  Menu,
  X,
  FileCheck2,
  ChevronDown,
  Search,
} from "lucide-react";
const routes = [
  ["Home", "Home", House],
  ["Job roles", "Jobs", BriefcaseBusiness],
  ["Clients", "Clients", Building2],
  ["Upload", "Screen resumes", ScanLine],
  ["Screening", "Candidates", Users],
  ["Shortlist", "Shortlists", Bookmark],
  ["Interviews", "Interviews", CalendarDays],
  ["Reports", "Reports", ChartColumn],
  ["Activity", "Activity", History],
  ["ATS checker", "Check ATS score", FileCheck2],
  ["Settings", "Settings", Settings],
] as const;
const extra: Record<string, string> = {
  "Talent pool": "All job matches",
  Integrations: "Import resumes",
  "Demo guide": "Help",
  Analytics: "Reports",
};
export function Shell({
  page,
  go,
  account,
  workspace,
  find,
  organization,
  access,
  logo,
  name,
  children,
  action,
  search,
}: {
  page: string;
  go: (view: string) => void;
  account: () => void;
  workspace: ReactNode;
  find: () => void;
  organization?: string;
  access?: string;
  logo: ReactNode;
  name?: string;
  children: ReactNode;
  action: ReactNode;
  search: ReactNode;
}) {
  const [mobile, setMobile] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(max-width:900px)").matches,
  );
  useEffect(() => {
    const query = window.matchMedia("(max-width:900px)");
    const update = () => {
      if (!query.matches) menu.current?.close();
      setMobile(query.matches);
    };
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  const menu = useRef<HTMLDialogElement>(null);
  const title =
    routes.find(([id]) => page === id)?.[1] || extra[page] || "Workspace";
  const nav = (
    <nav aria-label="Workspace navigation">
      {logo}
      {routes.slice(0, 1).map(navItem)}
      <span className="navSection">Recruitment</span>
      {routes.slice(1).map(navItem)}
      {workspace}
      <button
        className="person"
        aria-label="Account"
        onClick={() => {
          menu.current?.close();
          account();
        }}
      >
        <span className="face">
          {name
            ?.trim()
            .split(/\s+/)
            .slice(0, 2)
            .map((x) => x[0])
            .join("")
            .toUpperCase() || "Me"}
        </span>
        <span>
          {name || "My account"}
          <small>{access}</small>
        </span>
        <ChevronDown className="end" />
      </button>
    </nav>
  );
  function navItem([id, label, Icon]: (typeof routes)[number]) {
    return (
      <button
        key={id}
        className={id === "Settings" ? "preferences" : ""}
        aria-current={page === id ? "page" : undefined}
        onClick={() => {
          menu.current?.close();
          go(id);
        }}
      >
        <Icon />
        {label}
      </button>
    );
  }
  return (
    <div className="workspace">
      <aside>{!mobile && nav}</aside>
      <dialog className="mobileMenu" ref={menu} aria-label="Navigation">
        <button
          aria-label="Close menu"
          className="plain end"
          onClick={() => menu.current?.close()}
        >
          <X />
        </button>
        {mobile && nav}
      </dialog>
      <div className="desk">
        <header className="bar">
          <button
            className="plain openMenu"
            aria-label="Navigation"
            onClick={() => menu.current?.showModal()}
          >
            <Menu />
          </button>
          <strong>{organization || "Workspace"}</strong>
          <span className="crumb"> / &nbsp; {title}</span>
          <button className="end finder" onClick={find}>
            <Search /> Find candidates
          </button>
        </header>
        <main data-view={page}>
          {page !== "Home" && (
            <div className="row wrap pageTitle">
              <h1>{title}</h1>
              {action}
            </div>
          )}
          {search}
          {children}
        </main>
      </div>
    </div>
  );
}
export function Steps({ step, labels }: { step: number; labels: string[] }) {
  return (
    <ol className="steps">
      {labels.map((label, i) => (
        <li key={label} aria-current={step === i + 1 ? "step" : undefined}>
          <b>{i + 1}</b>
          {label}
        </li>
      ))}
    </ol>
  );
}
