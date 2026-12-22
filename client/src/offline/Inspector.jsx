import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Link, Route, Routes, useNavigate, useParams } from "react-router";
import { statuses } from "../statuses.js";
import { change, db } from "./db.js";
import { keepMine, takeServerVersion } from "./sync.js";

function syncLabel(r) {
  if (r.conflict) return "Conflict";
  if (r.error) return "Eroare";
  if (r.outbox || r.queued) return "În așteptare";
  return r.draft ? "Salvat local" : "Sincronizat";
}

export default function Inspector({ userId, requestSync }) {
  return (
    <Routes>
      <Route path="/" element={<List userId={userId} requestSync={requestSync} />} />
      <Route path="/inspections/:id" element={<Page userId={userId} requestSync={requestSync} />} />
      <Route path="*" element={<p>Pagina nu există.</p>} />
    </Routes>
  );
}

function List({ userId, requestSync }) {
  const records = useLiveQuery(() => db.records.where({ userId }).toArray(), [userId]);
  const templates = useLiveQuery(() => db.templates.toArray(), []);
  const [status, setStatus] = useState("");
  const navigate = useNavigate();
  if (!records || !templates) return <p role="status">Se încarcă…</p>;

  async function create(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const template = templates.find((t) => t.id === Number(form.get("templateId")));
    const id = crypto.randomUUID();
    await db.records.add({
      userId, id, values: {}, rev: 1,
      queued: { answers: [], submit: false },
      base: {
        id, version: 0, status: "IN_PROGRESS", site: form.get("site").trim(),
        templateId: template.id, ChecklistTemplate: template,
      },
    });
    requestSync();
    navigate(`/inspections/${id}`);
  }

  const shown = records
    .filter((r) => !status || r.base.status === status)
    .sort((a, b) => a.base.site.localeCompare(b.base.site, "ro", { numeric: true }));
  return (
    <>
      <h1>Inspecțiile mele</h1>
      <label>Stare
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Toate</option>
          {Object.entries(statuses).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
        </select>
      </label>
      {shown.length === 0 && <p>Nicio inspecție salvată pe acest dispozitiv.</p>}
      <ul>
        {shown.map((r) => (
          <li key={r.id}>
            <Link to={`/inspections/${r.id}`}>{r.base.site}</Link>
            <span>{statuses[r.base.status]}, {syncLabel(r).toLowerCase()}</span>
          </li>
        ))}
      </ul>
      {templates.length > 0 && (
        <form onSubmit={create}>
          <h2>Inspecție nouă</h2>
          <label>Loc <input name="site" required minLength="2" maxLength="200" pattern=".*\S.*\S.*" /></label>
          <label>Șablon
            <select name="templateId">{templates.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select>
          </label>
          <button>Creează</button>
        </form>
      )}
    </>
  );
}

function Page({ userId, requestSync }) {
  const { id } = useParams();
  const record = useLiveQuery(() => db.records.get([userId, id]).then((r) => r ?? null), [userId, id]);
  if (record === undefined) return <p role="status">Se încarcă…</p>;
  return (
    <>
      <Link to="/">Toate inspecțiile</Link>
      {record ? <Form key={`${id}-${record.rev}`} record={record} requestSync={requestSync} />
        : <p>Inspecția nu este salvată pe acest dispozitiv.</p>}
    </>
  );
}

function Form({ record, requestSync }) {
  const { userId, id, base, conflict } = record;
  const [values, setValues] = useState(record.values);
  const [message, setMessage] = useState("");
  const items = base.ChecklistTemplate.TemplateItems;
  const editable = ["ASSIGNED", "IN_PROGRESS", "RETURNED"];
  const canEdit = editable.includes(base.status) && !conflict && !record.queued?.submit && !record.outbox?.submit;

  function edit(itemId, value) {
    const next = { ...values, [itemId]: value };
    setValues(next);
    change(userId, id, (r) => { r.values = next; r.draft = true; });
  }

  async function save(submit) {
    if (submit && items.some((item) => item.required && !values[item.id]?.trim())) {
      return setMessage("Completați toate întrebările obligatorii.");
    }
    setMessage("");
    const answers = Object.entries(values).map(([itemId, value]) => ({ itemId: Number(itemId), value }));
    await change(userId, id, (r) => {
      r.queued = { answers, submit };
      r.values = values;
      r.draft = false;
      r.error = null;
    });
    requestSync();
  }

  const show = (value) => ({ true: "Da", false: "Nu" })[value] ?? (value || "necompletat");

  return (
    <form onSubmit={(e) => { e.preventDefault(); save(true); }}>
      <h1>{base.site}</h1>
      <p>{base.ChecklistTemplate.title}. Stare: {statuses[base.status]}</p>
      <p role="status">Sincronizare: {syncLabel(record)}</p>
      {base.returnReason && <p role="note">Motivul returnării: {base.returnReason}</p>}
      {record.error && <p role="alert">{record.error}</p>}
      {conflict && (
        <div role="alert">
          <p>Inspecția s-a modificat pe server. Comparați și alegeți.</p>
          <ul>
            {items.map((item) => (
              <li key={item.id}>
                <strong>{item.label}</strong>
                <span>La mine: {show(values[item.id])}. Pe server: {show(conflict.answers.find((a) => a.itemId === item.id)?.value)}.</span>
              </li>
            ))}
          </ul>
          <nav>
            {editable.includes(conflict.status) && (
              <button type="button" onClick={() => keepMine(userId, id).then(requestSync)}>Păstrează varianta mea</button>
            )}
            <button type="button" onClick={() => takeServerVersion(userId, id).catch(() => setMessage("Este nevoie de conexiune și de o sesiune activă."))}>
              Folosește varianta serverului
            </button>
          </nav>
        </div>
      )}
      {items.map((item) => {
        const props = { value: values[item.id] ?? "", disabled: !canEdit, onChange: (e) => edit(item.id, e.target.value) };
        return (
          <label key={item.id}>
            {item.label}{item.required && " (obligatoriu)"}
            {item.type === "BOOLEAN" ? (
              <select {...props}>
                <option value="">Alegeți</option>
                <option value="true">Da</option>
                <option value="false">Nu</option>
              </select>
            ) : <input {...props} type={item.type === "NUMBER" ? "number" : "text"} maxLength="255" />}
          </label>
        );
      })}
      {message && <p role="alert">{message}</p>}
      {canEdit && (
        <nav>
          <button type="button" onClick={() => save(false)}>Salvează</button>
          <button>Trimite inspecția</button>
        </nav>
      )}
    </form>
  );
}
