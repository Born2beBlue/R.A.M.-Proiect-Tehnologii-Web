import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.DB_STORAGE = ":memory:";
const { app } = await import("../src/app.js");
const { sequelize } = await import("../src/db.js");
const { seed } = await import("../src/seed-data.js");

const headers = {};
before(async () => {
  await seed();
  for (const name of ["coordonator", "inspector1"]) {
    const { body } = await request(app).post("/api/auth/login")
      .send({ email: `${name}@example.test`, password: "Demo-parola-2026" });
    headers[name] = { Authorization: `Bearer ${body.token}` };
  }
});
after(() => sequelize.close());

const data = { title: "Verificare electrică", items: [{ label: "Tabloul este închis?", type: "BOOLEAN", required: true }] };
const create = (who, body) => request(app).post("/api/templates").set(headers[who]).send(body);

test("doar coordonatorul creează șabloane valide", async () => {
  await create("inspector1", data).expect(403);
  await create("coordonator", { ...data, items: [] }).expect(400);
  await create("coordonator", data).expect(201);
  const { body } = await request(app).get("/api/templates").set(headers.inspector1).expect(200);
  assert.equal(body.length, 2);
});

test("raportul este privat și numără corect", async () => {
  await request(app).get("/api/reports/summary").set(headers.inspector1).expect(403);
  const { body } = await request(app).get("/api/reports/summary").set(headers.coordonator).expect(200);
  assert.equal(body.byStatus.ASSIGNED, 30);
  assert.deepEqual(body.byInspector.map((row) => row.total), [15, 15]);
});
