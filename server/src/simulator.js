import { randomUUID } from "node:crypto";
import express from "express";

// Arhivă externă simulată. Defectele se consumă în ordine, câte unul la fiecare cerere.
export function createSimulator() {
  const records = new Map();
  const faults = [];
  const app = express();
  app.use(express.json());

  app.post("/control", (req, res) => {
    faults.splice(0, faults.length, ...(req.body?.faults ?? []));
    res.json({ faults });
  });

  app.post("/records", (req, res) => {
    const key = req.get("idempotency-key");
    if (!key) return res.status(400).json({ error: "Lipsește Idempotency-Key" });
    const fault = faults.shift();
    if (fault === "error") return res.status(500).end();
    if (fault === "rate") return res.status(429).set("Retry-After", "20").end();
    if (fault === "timeout") return; // nu salvează și nu răspunde
    const duplicate = records.has(key);
    if (!duplicate) records.set(key, { externalId: randomUUID(), data: req.body });
    if (fault === "lost") return; // salvează, dar răspunsul nu mai ajunge
    res.status(duplicate ? 200 : 201).json({ externalId: records.get(key).externalId, duplicate });
  });

  return { app, records, faults };
}
