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
  UserRound,
} from "lucide-react";
const routes = [
  ["Home", "Home", House],
  ["Clients", "Clients", Building2],
  ["Job roles", "Jobs", BriefcaseBusiness],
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
  logo: ReactNode;
  name?: string;
  children: ReactNode;
  action: ReactNode;
  search: ReactNode;
}) {
  const [mobile, setMobile] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(max-width:1000px)").matches,
  );
  useEffect(() => {
    const query = window.matchMedia("(max-width:1000px)");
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
      {routes.map(([id, label, Icon]) => (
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
      ))}
      {workspace}
      <button
        className="person"
        aria-label="Account"
        onClick={() => {
          menu.current?.close();
          account();
        }}
      >
        <UserRound />
        <span>{name || "My account"}</span>
        <ChevronDown className="end" />
      </button>
    </nav>
  );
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
          <h1>{title}</h1>
          <div className="end" />
          {search}
          {action}
        </header>
        <main>{children}</main>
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
