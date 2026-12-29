import { useState, type ReactNode, type FormEvent } from "react";
import { Steps } from "./shell";
import type { Client, Role, Version } from "./page";
const jobBasics = [
  "Location",
  "Employment type",
  "Experience",
  "Openings",
  "Work mode",
];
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
export const details = (names: string[], initial?: Record<string, string>) => (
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
export const values = (fields: string[], f: FormData) =>
  Object.fromEntries(fields.map((k) => [k, f.get(k)]));

export function JobForm({
  clients,
  edited,
  criteria,
  act,
  request,
  go,
  busy,
  submit,
  save,
}: {
  clients: Client[];
  edited?: Role;
  criteria?: Version["criteria"];
  busy: boolean;
  go: (view: string, id: string) => void;
  act: (
    fn: () => Promise<unknown>,
    close?: boolean,
    refresh?: boolean,
  ) => Promise<void>;
  request: <T>(path: string, body: unknown) => Promise<T>;
  submit: (
    fn: (f: FormData) => Promise<unknown>,
  ) => (event: FormEvent<HTMLFormElement>) => void;
  save: (title: string) => ReactNode;
}) {
  const edit = edited?.id || "";
  const [state, choose] = useState(edited?.state || "Open");
  const [step, setStep] = useState(1),
    [summary, setSummary] = useState<string[]>([]);
  const [passages, setPassages] = useState<
    { kind: string; quote: string; term: string }[]
  >([]);
  const [analysisLabel, setAnalysisLabel] = useState("");
  return (
    <form
      onSubmit={submit(async (f) => {
        if (!edited && step !== 3) return;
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
      {!edited && (
        <Steps step={step} labels={["Job details", "Requirements", "Review"]} />
      )}
      <div hidden={!edited && step !== 1}>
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
          Job title
          <input
            maxLength={150}
            pattern=".*\S.*"
            name="title"
            defaultValue={edited?.title}
            required
          />
        </label>
        <div className="split">
          {jobBasics.map((k) => (
            <label key={k}>
              {k}
              <input name={k} defaultValue={edited?.details[k]} />
            </label>
          ))}
        </div>
      </div>
      <div hidden={!edited && step !== 2}>
        <small>Separate skills with commas. Use OR for alternatives.</small>
        <label>
          Required skills
          <textarea
            maxLength={900}
            name="required"
            defaultValue={edited && criteria!.required}
          />
        </label>
        <label>
          Preferred skills
          <input
            maxLength={900}
            name="preferred"
            defaultValue={edited && criteria!.preferred}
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
            AI may help identify skills. Only submit synthetic job text.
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
                  out.passages.length +
                    " suggestions to review" +
                    (out.unavailable ? " · Basic skill check used" : ""),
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
                      const input = e.currentTarget.form!.elements.namedItem(
                        k,
                      ) as HTMLInputElement;
                      const other = e.currentTarget.form!.elements.namedItem(
                        k === "required" ? "preferred" : "required",
                      ) as HTMLInputElement;
                      const different = (s: string) =>
                        s.trim().toLowerCase() !== p.term.trim().toLowerCase();
                      other.value = other.value
                        .split(/[,\n]/)
                        .filter(different)
                        .join(", ");
                      input.value = [
                        input.value.split(/[,\n]/).filter(different).join(", "),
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
        <label>
          Qualifications
          <input name="Education" defaultValue={edited?.details.Education} />
        </label>
        <label>
          Additional requirements
          <textarea
            name="Responsibilities"
            defaultValue={edited?.details.Responsibilities}
          />
        </label>
        {details(
          fields.filter(
            (k) =>
              k !== "Description" &&
              !jobBasics.includes(k) &&
              k !== "Education" &&
              k !== "Responsibilities",
          ),
          edited?.details,
        )}
        <label>
          State
          <select
            name="state"
            value={state}
            onChange={(e) => choose(e.target.value as Role["state"])}
          >
            {["Open", "Draft", "Paused", "Closed", "Archived"].map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!edited && step === 3 && (
        <div className="atsbox">
          {summary.map((x) => (
            <p key={x}>{x}</p>
          ))}
        </div>
      )}
      {!edited && step > 1 && (
        <button
          type="button"
          onClick={(e) => {
            setStep(step - 1);
            e.currentTarget.closest("dialog")?.scrollTo(0, 0);
          }}
        >
          Back
        </button>
      )}
      {!edited && step < 3 ? (
        <button
          type="button"
          className="green"
          onClick={(e) => {
            const form = e.currentTarget.form!;
            if (!form.reportValidity()) return;
            const info = new FormData(form);
            setSummary(
              Array.from(info.entries())
                .filter(([, v]) => String(v).trim())
                .map(([k, v]) =>
                  k === "client"
                    ? "Client · " +
                      clients.find((c) => c.id === String(v))?.name
                    : k[0].toUpperCase() + k.slice(1) + " · " + String(v),
                ),
            );
            setStep(step + 1);
            form.closest("dialog")?.scrollTo(0, 0);
          }}
        >
          {step === 1 ? "Continue to requirements" : "Review job"}
        </button>
      ) : (
        <>
          <label className="row">
            <input
              required={state === "Open"}
              type="checkbox"
              name="approved"
            />
            I approve these criteria
          </label>
          {edited && (
            <p>
              Previous results remain available until you explicitly rescreen.
            </p>
          )}
          {save(edited ? "Save changes" : "Create job")}
        </>
      )}
    </form>
  );
}
