import { api } from "../api.js";
import { change, db, isUnsynced } from "./db.js";

// Un singur proces de sincronizare, chiar și cu mai multe taburi deschise.
const exclusive = (task) => navigator.locks.request("inspectii-sync", task);
const toValues = (answers) => Object.fromEntries(answers.map((a) => [a.itemId, a.value]));

async function push(userId, id) {
  for (;;) {
    // Operația se salvează înainte de trimitere, ca retransmiterea să folosească același mutationId.
    await change(userId, id, (r) => {
      if (r.outbox || !r.queued || r.conflict) return;
      r.outbox = {
        mutationId: crypto.randomUUID(),
        baseVersion: r.base.version,
        ...(r.base.version === 0 && { templateId: r.base.templateId, site: r.base.site }),
        ...r.queued,
      };
      r.queued = null;
    });
    const record = await db.records.get([userId, id]);
    if (!record?.outbox) return;
    try {
      const result = await api(`/inspections/${id}`, { method: "PUT", body: record.outbox });
      await change(userId, id, (r) => {
        r.base = { ...r.base, version: result.version, status: result.status, returnReason: result.returnReason };
        r.outbox = null;
      });
    } catch (failure) {
      // Fără răspuns definitiv: operația rămâne în coadă.
      if (!failure.status || failure.status >= 500 || failure.status === 401) throw failure;
      await change(userId, id, (r) => {
        if (failure.code === "VERSION_CONFLICT") {
          r.conflict = failure.details;
          r.queued ??= { answers: r.outbox.answers, submit: r.outbox.submit };
        } else {
          r.error = failure.message;
          r.draft = true;
          r.queued = null;
        }
        r.outbox = null;
      });
      return;
    }
  }
}

async function pull(userId) {
  await db.templates.bulkPut(await api("/templates"));
  for (let page = 1; ; page += 1) {
    const { items, total, pageSize } = await api(`/inspections?page=${page}&pageSize=50`);
    for (const item of items) {
      const local = await db.records.get([userId, item.id]);
      if (local && (isUnsynced(local) || local.base.version === item.version && local.base.status === item.status)) continue;
      const base = await api(`/inspections/${item.id}`);
      await db.transaction("rw", db.records, async () => {
        const current = await db.records.get([userId, item.id]);
        if (current && isUnsynced(current)) return;
        await db.records.put({ userId, id: item.id, base, values: toValues(base.Answers), rev: (current?.rev ?? 0) + 1 });
      });
    }
    if (page * pageSize >= total) return;
  }
}

export const sync = (userId) => exclusive(async () => {
  for (const record of await db.records.where({ userId }).toArray()) await push(userId, record.id);
  await pull(userId);
});

export const takeServerVersion = (userId, id) => exclusive(async () => {
  const base = await api(`/inspections/${id}`);
  const current = await db.records.get([userId, id]);
  await db.records.put({ userId, id, base, values: toValues(base.Answers), rev: (current.rev ?? 0) + 1 });
});

export const keepMine = (userId, id) => change(userId, id, (r) => {
  r.base = { ...r.base, version: r.conflict.version, status: r.conflict.status };
  r.conflict = null;
});
