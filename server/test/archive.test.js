import { test, before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.DB_STORAGE = ":memory:";
const { app } = await import("../src/app.js");
const { sequelize } = await import("../src/db.js");
const { seed } = await import("../src/seed-data.js");
const { ArchiveDelivery, Inspection } = await import("../src/models.js");
const { processDue, backoffMs, recoverInterrupted, MAX_ATTEMPTS } = await import("../src/archive.js");
const { createSimulator } = await import("../src/simulator.js");

const simulator = createSimulator();
let server, url;
const headers = {};
before(async () => {
  server = simulator.app.listen(0);
  url = `http://localhost:${server.address().port}`;
});
beforeEach(async () => {
  await seed();
  simulator.records.clear();
  simulator.faults.length = 0;
  for (const name of ["coordonator", "inspector1"]) {
    const { body } = await request(app).post("/api/auth/login")
      .send({ email: `${name}@example.test`, password: "Demo-parola-2026" });
    headers[name] = { Authorization: `Bearer ${body.token}` };
  }
});
after(async () => {
  server.closeAllConnections();
  server.close();
  await sequelize.close();
});

async function approve() {
  const inspection = await Inspection.findOne();
  await inspection.update({ status: "SUBMITTED" });
  await request(app).post(`/api/inspections/${inspection.id}/review`).set(headers.coordonator)
    .send({ decision: "APPROVED", version: inspection.version }).expect(200);
  return inspection;
}
// Fiecare rundă are un "acum" mai târziu, ca testul să nu aștepte backoff-ul.
let round = 0;
const run = () => processDue({ url, timeoutMs: 200, now: new Date(Date.now() + ++round * 60_000) });
const delivery = () => ArchiveDelivery.findOne();

test("backoff crește și are limită", () => {
  assert.deepEqual([1, 2, 3, 20].map(backoffMs), [1000, 2000, 4000, 30000]);
});

test("timeout, eroare și rate limit sunt urmate de livrare", async () => {
  await approve();
  simulator.faults.push("timeout", "error", "rate");
  for (const expected of ["TIMEOUT", "HTTP_500", "HTTP_429"]) {
    await run();
    assert.equal((await delivery()).lastError, expected);
  }
  await run();
  assert.equal((await delivery()).status, "DELIVERED");
});

test("răspunsul pierdut și cel duplicat nu dublează înregistrarea", async () => {
  await approve();
  simulator.faults.push("lost");
  await run();
  await run();
  assert.equal((await delivery()).status, "DELIVERED");
  assert.equal(simulator.records.size, 1);
});

test("Retry-After este respectat", async () => {
  await approve();
  simulator.faults.push("rate");
  const now = new Date(Date.now() + 1000);
  await processDue({ url, now });
  assert.equal((await delivery()).nextAttemptAt - now, 20_000);
});

test("după limită devine FAILED și doar coordonatorul poate relua", async () => {
  const inspection = await approve();
  simulator.faults.push(...Array(MAX_ATTEMPTS).fill("error"));
  for (let i = 0; i < MAX_ATTEMPTS + 1; i += 1) await run();
  assert.equal((await delivery()).status, "FAILED");
  assert.equal((await delivery()).attempts, MAX_ATTEMPTS);
  assert.equal((await inspection.reload()).status, "APPROVED");
  const retry = `/api/inspections/${inspection.id}/archive-retry`;
  await request(app).post(retry).set(headers.inspector1).expect(403);
  await request(app).post(retry).set(headers.coordonator).expect(202);
  await run();
  assert.equal((await delivery()).status, "DELIVERED");
});

test("trimiterea întreruptă se reia", async () => {
  await approve();
  await (await delivery()).update({ status: "SENDING" });
  await recoverInterrupted();
  await run();
  assert.equal((await delivery()).status, "DELIVERED");
});
