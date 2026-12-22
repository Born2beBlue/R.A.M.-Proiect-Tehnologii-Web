import { useState } from "react";
import { useNavigate } from "react-router";
import { api } from "./api.js";
import { useLoad } from "./useLoad.js";
import { statuses } from "./statuses.js";

function useSubmit() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function run(path, body, done) {
    setBusy(true);
    setError("");
    try {
      await api(path, { method: "POST", body });
      done();
    } catch (failure) {
      setError(failure.message);
      setBusy(false);
    }
  }
  return { error, busy, run };
}

export function Assign() {
  const inspectors = useLoad("/inspectors");
  const templates = useLoad("/templates");
  const { error, busy, run } = useSubmit();
  const navigate = useNavigate();
  const failure = inspectors.error ?? templates.error;
  if (failure) return <p role="alert">{failure}</p>;
  if (!inspectors.data || !templates.data) return <p role="status">Se încarcă…</p>;

  function submit(event) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    run("/inspections", {
      site: form.site,
      inspectorId: Number(form.inspectorId),
      templateId: Number(form.templateId),
      ...(form.dueAt && { dueAt: `${form.dueAt}T23:59:59Z` }),
    }, () => navigate("/"));
  }

  return (
    <form onSubmit={submit}>
      <h1>Asignare inspecție</h1>
      <label>Loc <input name="site" required minLength="2" maxLength="200" /></label>
      <label>Inspector
        <select name="inspectorId">{inspectors.data.map((i) => <option key={i.id} value={i.id}>{i.email}</option>)}</select>
      </label>
      <label>Șablon
        <select name="templateId">{templates.data.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select>
      </label>
      <label>Termen (opțional) <input name="dueAt" type="date" /></label>
      {error && <p role="alert">{error}</p>}
      <button disabled={busy}>Asignează</button>
    </form>
  );
}

const emptyItem = () => ({ key: crypto.randomUUID(), label: "", type: "BOOLEAN", required: true });

export function NewTemplate() {
  const [title, setTitle] = useState("");
  const [items, setItems] = useState(() => [emptyItem()]);
  const { error, busy, run } = useSubmit();
  const navigate = useNavigate();
  const update = (key, patch) => setItems(items.map((i) => (i.key === key ? { ...i, ...patch } : i)));

  function submit(event) {
    event.preventDefault();
    run("/templates", { title, items: items.map(({ key, ...item }) => item) }, () => navigate("/assign"));
  }

  return (
    <form onSubmit={submit}>
      <h1>Șablon nou</h1>
      <label>Titlu <input value={title} required minLength="3" maxLength="200" onChange={(e) => setTitle(e.target.value)} /></label>
      {items.map((item, index) => (
        <fieldset key={item.key}>
          <legend>Întrebarea {index + 1}</legend>
          <label>Text <input value={item.label} required minLength="3" maxLength="200" onChange={(e) => update(item.key, { label: e.target.value })} /></label>
          <label>Tip
            <select value={item.type} onChange={(e) => update(item.key, { type: e.target.value })}>
              <option value="BOOLEAN">Da sau nu</option>
              <option value="NUMBER">Număr</option>
              <option value="TEXT">Text</option>
            </select>
          </label>
          <label>Obligatorie
            <input type="checkbox" checked={item.required} onChange={(e) => update(item.key, { required: e.target.checked })} />
          </label>
          {items.length > 1 && (
            <button type="button" onClick={() => setItems(items.filter((i) => i.key !== item.key))}>Șterge întrebarea</button>
          )}
        </fieldset>
      ))}
      {error && <p role="alert">{error}</p>}
      <nav>
        <button type="button" disabled={items.length >= 30} onClick={() => setItems([...items, emptyItem()])}>Adaugă întrebare</button>
        <button disabled={busy}>Creează șablonul</button>
      </nav>
    </form>
  );
}

export function Report() {
  const { data, error, reload } = useLoad("/reports/summary");
  if (error) return <p role="alert">{error} <button onClick={reload}>Reîncearcă</button></p>;
  if (!data) return <p role="status">Se încarcă…</p>;
  return (
    <>
      <h1>Raport central</h1>
      <ul>
        {Object.entries(statuses).map(([key, text]) => (
          <li key={key}><span>{text}</span><span>{data.byStatus[key] ?? 0}</span></li>
        ))}
      </ul>
      <h2>Pe inspectori</h2>
      <ul>
        {data.byInspector.map((row) => (
          <li key={row.email}>
            <span>{row.email}</span>
            <span>{row.total} total, {row.approved} aprobate, {row.overdue} întârziate</span>
          </li>
        ))}
      </ul>
      <p>Arhivare: {data.archive.DELIVERED ?? 0} livrate, {(data.archive.PENDING ?? 0) + (data.archive.SENDING ?? 0)} în curs, {data.archive.FAILED ?? 0} eșuate.</p>
    </>
  );
}
