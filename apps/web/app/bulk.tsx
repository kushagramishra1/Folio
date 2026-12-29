import { useState } from "react";
import { Upload, X } from "lucide-react";
import type { components } from "./schema";
type Outcome = components["schemas"]["UploadOutcome"];
export type Receipt = {
  org: string;
  ids: string[];
  roles: string[];
  accepted: number;
  duplicates: number;
};
type Item = { file: File; error?: string };
type Props = {
  textOnly: boolean;
  org: string;
  roles: { id: string; version: string; label: string }[];
  initial: string;
  upload: (form: FormData) => Promise<Outcome[]>;
  refresh: () => Promise<unknown>;
  finish: (receipt: Receipt) => void;
  lock: (value: boolean) => void;
};
export function Bulk({
  textOnly,
  org,
  roles,
  initial,
  upload,
  refresh,
  finish,
  lock,
}: Props) {
  const [selected, select] = useState(initial ? [initial] : []);
  const [items, setItems] = useState<Item[]>([]);
  const [name, setName] = useState(""),
    [text, setText] = useState("");
  const [accepted, setAccepted] = useState<Outcome[]>([]);
  const [error, fail] = useState(""),
    [running, run] = useState(false),
    [sent, count] = useState(0);
  const total = items.length + Number(!!text.trim());
  function append(files: FileList | null) {
    if (!files) return;
    const all = [...items, ...Array.from(files, (file) => ({ file }))];
    if (all.length > 100) {
      fail("Choose up to 100 resumes per batch.");
      return;
    }
    setItems(all);
    fail("");
  }
  function complete(rows: Outcome[]) {
    finish({
      org,
      roles: selected,
      ids: [...new Set(rows.flatMap((r) => (r.batch ? [r.batch] : [])))],
      accepted: rows.length,
      duplicates: rows.filter((r) => r.duplicate).length,
    });
  }
  async function submit() {
    if (running) return;
    if (!selected.length || !total || total > 100 || selected.length > 20)
      return fail("Choose 1–20 open roles and 1–100 resumes.");
    if (text.trim() && !name.trim())
      return fail("Enter a candidate name for pasted text.");
    const pending = [
      ...items,
      ...(text.trim()
        ? [
            {
              file: new File([text.trim()], name.trim() + ".txt", {
                type: "text/plain",
              }),
            },
          ]
        : []),
    ];
    const failed: Item[] = [],
      saved = [...accepted];
    run(true);
    lock(true);
    fail("");
    count(0);
    try {
      let n = 0;
      while (n < pending.length) {
        const form = new FormData(),
          group: Item[] = [];
        let size = 0;
        while (n < pending.length && group.length < 25) {
          const item = pending[n];
          if (item.file.size > 8 * 1024 * 1024 || !item.file.size) {
            failed.push({
              ...item,
              error: "Choose a nonempty file up to 8 MB.",
            });
            n++;
            continue;
          }
          if (size + item.file.size > 24 * 1024 * 1024) break;
          group.push(item);
          form.append("files", item.file);
          size += item.file.size;
          n++;
        }
        if (!group.length) continue;
        roles
          .filter((r) => selected.includes(r.id))
          .forEach((r) => form.append("versions", r.version));
        try {
          const out = await upload(form);
          if (out.length !== group.length)
            throw Error("Incomplete response. Retry these files.");
          out.forEach((r, i) =>
            r.error
              ? failed.push({ ...group[i], error: r.error })
              : saved.push(r),
          );
        } catch (e) {
          failed.push(
            ...group.map((row) => ({
              ...row,
              error: navigator.onLine
                ? (e as Error).message
                : "Offline. Reconnect and retry.",
            })),
            ...pending.slice(n),
          );
          break;
        }
        count(n);
      }
      setText("");
      setName("");
      setItems(failed);
      setAccepted(saved);
      if (failed.length) {
        fail(
          navigator.onLine
            ? failed.length +
                " file(s) need attention. Retry or replace the files below."
            : "You’re offline. Your files are still here. Reconnect and retry.",
        );
        if (saved.length && navigator.onLine) void refresh();
      } else {
        if (navigator.onLine) await refresh();
        complete(saved);
      }
    } finally {
      lock(false);
      run(false);
    }
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <fieldset disabled={running} className="bulkFields">
        <div className="row wrap">
          <h3>Target roles · {selected.length} selected</h3>
          {roles.length > 1 && roles.length <= 20 && (
            <button
              disabled={!!accepted.length}
              className="plain end"
              type="button"
              onClick={() =>
                select(
                  selected.length === roles.length
                    ? []
                    : roles.map((x) => x.id),
                )
              }
            >
              {selected.length === roles.length
                ? "Clear roles"
                : "Select all roles"}
            </button>
          )}
        </div>
        <div className="roleChoices">
          {roles.map((r) => (
            <label key={r.id} className="row">
              <input
                type="checkbox"
                disabled={!!accepted.length}
                checked={selected.includes(r.id)}
                onChange={() =>
                  select(
                    selected.includes(r.id)
                      ? selected.filter((id) => id !== r.id)
                      : [...selected, r.id],
                  )
                }
              />
              {r.label}
            </label>
          ))}
        </div>
        {textOnly && (
          <p>
            Files are read on this device. Only text is uploaded. Check
            extracted text for OCR errors.
          </p>
        )}
        <label
          className="drop"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (!running) append(e.dataTransfer.files);
          }}
        >
          <span className="row">
            <Upload size={18} /> Drop resumes or choose files
          </span>
          <input
            aria-label="Resume files"
            type="file"
            multiple
            accept=".txt,.pdf,.docx,.jpg,.jpeg,.png"
            onChange={(e) => {
              append(e.target.files);
              e.target.value = "";
            }}
          />
          <small>Up to 100 files · PDF, DOCX, TXT, JPG, PNG · 8 MB each</small>
        </label>
        {accepted.length > 0 && (
          <p role="status">
            {accepted.length} accepted. These files won’t be uploaded again.
          </p>
        )}
        {!!items.length && (
          <>
            <div className="row">
              <b>{items.length} files</b>
              <button
                type="button"
                className="plain end"
                onClick={() => {
                  setItems([]);
                  fail("");
                }}
              >
                Clear files
              </button>
            </div>
            <div className="fileList">
              {items.map(({ file, error }, i) => (
                <div className="row" key={i}>
                  <div>
                    {file.name}
                    {error && <small className="badFile">{error}</small>}
                  </div>
                  <button
                    className="plain end"
                    type="button"
                    aria-label={"Remove " + file.name}
                    onClick={() => {
                      setItems(items.filter((_, j) => i !== j));
                      fail("");
                    }}
                  >
                    <X />
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
        <details>
          <summary>Paste resume text</summary>
          <label>
            Candidate name for pasted text
            <input
              maxLength={150}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label>
            Paste resume
            <textarea value={text} onChange={(e) => setText(e.target.value)} />
          </label>
        </details>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <div className="atsbox">
          <b>
            {total} resumes × {selected.length} roles
          </b>
          <small>
            Up to {total * selected.length} applications. Identical files are
            reused.
          </small>
          {running && (
            <progress
              aria-label="Files submitted"
              value={sent}
              max={total || 1}
            />
          )}
        </div>
        <div className="row wrap">
          {(total > 0 || !accepted.length) && (
            <button className="green">
              {running
                ? "Submitting " + sent + " of " + total
                : accepted.length
                  ? "Submit remaining files"
                  : "Start screening"}
            </button>
          )}
          {accepted.length > 0 && (
            <button type="button" onClick={() => complete(accepted)}>
              View accepted results
            </button>
          )}
        </div>
      </fieldset>
    </form>
  );
}
