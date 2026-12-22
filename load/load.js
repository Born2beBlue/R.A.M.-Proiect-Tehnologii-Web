import http from "k6/http";
import { check, sleep } from "k6";

const BASE = "http://localhost:3000/api";
const VUS = Number(__ENV.VUS || 5);

export const options = {
  vus: VUS,
  duration: __ENV.DURATION || "1m",
  summaryTrendStats: ["avg", "p(50)", "p(95)", "max"],
  thresholds: {
    http_req_duration: ["p(95)<500"],
    http_req_failed: ["rate<0.01"],
    "http_req_duration{name:lista}": ["p(95)<500"],
    "http_req_duration{name:sync}": ["p(95)<500"],
  },
};

const json = (token) => ({ headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` } });

// Necesită seed cu 200 de inspecții; fiecare utilizator virtual scrie în propria inspecție.
export function setup() {
  const login = http.post(`${BASE}/auth/login`,
    JSON.stringify({ email: "inspector1@example.test", password: "Demo-parola-2026" }),
    { headers: { "Content-Type": "application/json" } });
  const token = login.json("token");
  const items = [];
  for (let page = 1; page <= 2; page += 1) {
    items.push(...http.get(`${BASE}/inspections?pageSize=50&page=${page}`, json(token)).json("items"));
  }
  if (items.length < VUS) throw new Error("Prea puține inspecții. Rulați seed cu SEED_COUNT=200.");
  const itemId = http.get(`${BASE}/templates`, json(token)).json("0.TemplateItems.0.id");
  return { token, itemId, items: items.map(({ id, version }) => ({ id, version })) };
}

function uuid() {
  return "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));
}

let version;

export default function ({ token, itemId, items }) {
  const own = items[__VU - 1];
  version ??= own.version;
  if (Math.random() < 0.3) {
    const response = http.put(`${BASE}/inspections/${own.id}`, JSON.stringify({
      mutationId: uuid(), baseVersion: version, submit: false,
      answers: [{ itemId, value: "true" }],
    }), { ...json(token), tags: { name: "sync" } });
    if (check(response, { "sincronizare 200": (r) => r.status === 200 })) version = response.json("version");
  } else {
    const page = 1 + Math.floor(Math.random() * 5);
    const response = http.get(`${BASE}/inspections?page=${page}`, { ...json(token), tags: { name: "lista" } });
    check(response, { "listă 200": (r) => r.status === 200 });
  }
  sleep(1);
}
