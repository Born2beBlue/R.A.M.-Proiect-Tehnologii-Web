import { useRef, useState } from "react";
import { Link, useParams } from "react-router";
import { api } from "./api.js";
import { useLoad } from "./useLoad.js";
import { statuses } from "./statuses.js";

const archiveStatuses = { PENDING: "în așteptare", SENDING: "se trimite", DELIVERED: "livrată", FAILED: "eșuată" };

export default function InspectionPage({ role }) {
  const { id } = useParams();
  const { data, error, reload } = useLoad(`/inspections/${id}`);
  return (
    <>
      <Link to="/">Toate inspecțiile</Link>
      {error && <p role="alert">{error} <button onClick={reload}>Reîncearcă</button></p>}
      {!data && !error && <p role="status">Se încarcă…</p>}
      {data?.id === id && <InspectionForm key={`${id}-${data.version}`} inspection={data} role={role} reload={reload} />}
    </>
  );
}

function InspectionForm({ inspection, role, reload }) {
  const [values, setValues] = useState(() =>
    Object.fromEntries(inspection.Answers.map((a) => [a.itemId, a.value])));
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(null);
  const canEdit = role === "INSPECTOR" && ["ASSIGNED", "IN_PROGRESS", "RETURNED"].includes(inspection.status);

  async function send(path, method, body) {
    setBusy(true);
    setMessage("");
    try {
      await api(path, { method, body });
      reload();
    } catch (failure) {
      // Fără răspuns sigur, păstrăm mutationId pentru retransmitere.
      if (failure.status && failure.status < 500) pending.current = null;
      setMessage(failure.message);
    }
    setBusy(false);
  }

  function save(submit) {
    const answers = Object.entries(values).map(([itemId, value]) => ({ itemId: Number(itemId), value }));
    const content = JSON.stringify([answers, submit]);
    if (pending.current?.content !== content) {
      pending.current = {
        content,
        body: { mutationId: crypto.randomUUID(), baseVersion: inspection.version, answers, submit },
      };
    }
    send(`/inspections/${inspection.id}`, "PUT", pending.current.body);
  }

  const decide = (decision) => send(`/inspections/${inspection.id}/review`, "POST", {
    decision, version: inspection.version, ...(decision === "RETURNED" && { reason }),
  });

  return (
    <form onSubmit={(e) => { e.preventDefault(); save(true); }}>
      <h1>{inspection.site}</h1>
      <p>{inspection.ChecklistTemplate.title}. Stare: {statuses[inspection.status]}</p>
      {inspection.returnReason && <p role="note">Motivul returnării: {inspection.returnReason}</p>}
      {inspection.ChecklistTemplate.TemplateItems.map((item) => {
        const props = {
          value: values[item.id] ?? "",
          disabled: !canEdit || busy,
          onChange: (e) => setValues({ ...values, [item.id]: e.target.value }),
        };
        return (
          <label key={item.id}>
            {item.label}{item.required && " (obligatoriu)"}
            {item.type === "BOOLEAN" ? (
              <select {...props}>
                <option value="">Alegeți</option>
                <option value="true">Da</option>
                <option value="false">Nu</option>
              </select>
            ) : (
              <input {...props} type={item.type === "NUMBER" ? "number" : "text"} maxLength="255" />
            )}
          </label>
        );
      })}
      {role === "COORDINATOR" && inspection.ArchiveDelivery && (
        <p>
          Arhivare: {archiveStatuses[inspection.ArchiveDelivery.status]}, {inspection.ArchiveDelivery.attempts} încercări.{" "}
          <button type="button" onClick={reload}>Actualizează</button>
          {inspection.ArchiveDelivery.status === "FAILED" && (
            <button type="button" disabled={busy} onClick={() => send(`/inspections/${inspection.id}/archive-retry`, "POST")}>
              Reîncearcă arhivarea
            </button>
          )}
        </p>
      )}
      {message && <p role="alert">{message} <button type="button" onClick={reload}>Reîncarcă datele</button></p>}
      {canEdit && (
        <nav>
          <button type="button" disabled={busy} onClick={() => save(false)}>Salvează</button>
          <button disabled={busy}>Trimite inspecția</button>
        </nav>
      )}
      {role === "COORDINATOR" && inspection.status === "SUBMITTED" && (
        <>
          <label>Motiv pentru returnare <input value={reason} maxLength="255" onChange={(e) => setReason(e.target.value)} /></label>
          <nav>
            <button type="button" disabled={busy} onClick={() => decide("APPROVED")}>Aprobă</button>
            <button type="button" disabled={busy || reason.trim().length < 3} onClick={() => decide("RETURNED")}>Returnează</button>
          </nav>
        </>
      )}
    </form>
  );
}
