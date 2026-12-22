import { Link, useSearchParams } from "react-router";
import { useLoad } from "./useLoad.js";
import { statuses } from "./statuses.js";

export default function InspectionList() {
  const [params, setParams] = useSearchParams();
  const status = params.get("status") ?? "";
  const page = Number(params.get("page") ?? 1);
  const { data, error, reload } = useLoad(
    `/inspections?page=${page}&sort=site${status && `&status=${status}`}`,
  );
  const show = (next) => setParams({ ...(status && { status }), ...next });

  return (
    <>
      <h1>Inspecții</h1>
      <label>
        Stare
        <select value={status} onChange={(e) => setParams(e.target.value ? { status: e.target.value } : {})}>
          <option value="">Toate</option>
          {Object.entries(statuses).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
        </select>
      </label>
      {error && <p role="alert">{error} <button onClick={reload}>Reîncearcă</button></p>}
      {!data && !error && <p role="status">Se încarcă…</p>}
      {data && data.items.length === 0 && <p>Nu există inspecții pentru acest filtru.</p>}
      {data && (
        <>
          <ul>
            {data.items.map((item) => (
              <li key={item.id}>
                <Link to={`/inspections/${item.id}`}>{item.site}</Link>
                <span>{statuses[item.status]}</span>
              </li>
            ))}
          </ul>
          <nav>
            <button disabled={page <= 1} onClick={() => show({ page: page - 1 })}>Înapoi</button>
            <span>Pagina {page}, {data.total} în total</span>
            <button disabled={page * data.pageSize >= data.total} onClick={() => show({ page: page + 1 })}>Înainte</button>
          </nav>
        </>
      )}
    </>
  );
}
