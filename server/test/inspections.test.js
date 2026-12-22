import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.DB_STORAGE = ":memory:";
const { app } = await import("../src/app.js");
const { sequelize } = await import("../src/db.js");
const { seed } = await import("../src/seed-data.js");
const { Inspection, User, ChecklistTemplate } = await import("../src/models.js");
const { canTransition } = await import("../src/states.js");

const headers = {};
before(async () => {
  await seed();
  for (const name of ["coordonator", "inspector1", "inspector2"]) {
    const { body } = await request(app).post("/api/auth/login")
      .send({ email: `${name}@example.test`, password: "Demo-parola-2026" });
    headers[name] = { Authorization: `Bearer ${body.token}` };
  }
});
after(() => sequelize.close());

const as = (name, method, url) => request(app)[method](url).set(headers[name]);

test("regulile de tranziție", () => {
  assert.equal(canTransition("SUBMITTED", "APPROVED"), true);
  assert.equal(canTransition("ASSIGNED", "APPROVED"), false);
  assert.equal(canTransition("APPROVED", "RETURNED"), false);
});

test("lista este paginată și limitată la proprietar", async () => {
  const { body } = await as("inspector1", "get", "/api/inspections?pageSize=5").expect(200);
  assert.equal(body.total, 15);
  assert.equal(body.items.length, 5);
  await as("inspector2", "get", `/api/inspections/${body.items[0].id}`).expect(404);
  await as("inspector1", "get", "/api/inspections?sort=passwordHash").expect(400);
});

test("doar coordonatorul asignează", async () => {
  const inspector = await User.findOne({ where: { email: "inspector1@example.test" } });
  const template = await ChecklistTemplate.findOne();
  const data = { inspectorId: inspector.id, templateId: template.id, site: "Sala 2001" };
  await as("inspector1", "post", "/api/inspections").send(data).expect(403);
  await as("coordonator", "post", "/api/inspections").send(data).expect(201);
  await as("coordonator", "post", "/api/inspections").send({ ...data, inspectorId: 999 }).expect(400);
});

test("returnarea cere motiv, versiune curentă și stare SUBMITTED", async () => {
  const inspection = await Inspection.findOne();
  const url = `/api/inspections/${inspection.id}/review`;
  const body = { decision: "RETURNED", version: 1, reason: "Lipsește o observație" };
  await as("coordonator", "post", url).send(body).expect(409);
  await inspection.update({ status: "SUBMITTED" });
  await as("coordonator", "post", url).send({ decision: "RETURNED", version: 1 }).expect(400);
  await as("coordonator", "post", url).send({ ...body, version: 7 }).expect(409);
  await as("coordonator", "post", url).send(body).expect(200);
  await as("coordonator", "post", url).send(body).expect(409);
});

test("șabloanele cer autentificare și includ întrebările", async () => {
  await request(app).get("/api/templates").expect(401);
  const { body } = await as("inspector1", "get", "/api/templates").expect(200);
  assert.equal(body[0].TemplateItems.length, 3);
});
