import Dexie from "dexie";

export const db = new Dexie("inspectii");
db.version(1).stores({
  session: "key",
  records: "[userId+id], userId",
  templates: "id",
});

export const isUnsynced = (r) => Boolean(r.draft || r.outbox || r.queued || r.conflict || r.error);
export const change = (userId, id, mutate) =>
  db.records.where("[userId+id]").equals([userId, id]).modify(mutate);
