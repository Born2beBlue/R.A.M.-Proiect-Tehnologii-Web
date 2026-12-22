import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import request from "supertest";

process.env.DB_STORAGE = ":memory:";
const { app } = await import("../src/app.js");
const { sequelize } = await import("../src/db.js");
const { seed } = await import("../src/seed-data.js");
const { Inspection, TemplateItem, User } = await import("../src/models.js");

const headers = {};
let items, own;
before(async () => {
  await seed();
  for (const name of ["inspector1", "inspector2"]) {
    const { body } = await request(app).post("/api/auth/login")
      .send({ email: `${name}@example.test`, password: "Demo-parola-2026" });
    headers[name] = { Authorization: `Bearer ${body.token}` };
  }
  items = await TemplateItem.findAll({ order: [["position", "ASC"]] });
  const user = await User.findOne({ where: { email: "inspector1@example.test" } });
  own = await Inspection.findOne({ where: { inspectorId: user.id } });
});
after(() => sequelize.close());

const put = (id, data, who = "inspector1") =>
  request(app).put(`/api/inspections/${id}`).set(headers[who]).send(data);
const operation = (baseVersion, extra = {}) => ({
  mutationId: randomUUID(), baseVersion, submit: false,
  answers: [{ itemId: items[0].id, value: "true" }], ...extra,
});

test("retransmiterea, chiar simultană, se aplică o singură dată", async () => {
  const data = operation(1);
  const [a, b] = await Promise.all([put(own.id, data), put(own.id, data)]);
  assert.equal(a.status, 200);
  assert.deepEqual(a.body, b.body);
  assert.equal((await own.reload()).version, 2);
  await put(own.id, { ...data, submit: true }).expect(409);
});

test("versiunea veche primește conflict cu datele de pe server", async () => {
  const { body } = await put(own.id, operation(1)).expect(409);
  assert.equal(body.error.code, "VERSION_CONFLICT");
  assert.equal(body.error.details.version, 2);
});

test("alt inspector nu poate modifica inspecția", async () => {
  await put(own.id, operation(2), "inspector2").expect(404);
});

test("trimiterea cere răspunsuri valide și complete", async () => {
  await put(own.id, operation(2, { submit: true })).expect(400);
  await put(own.id, operation(2, { answers: [{ itemId: items[1].id, value: "multe" }] })).expect(400);
  assert.equal((await own.reload()).version, 2);
  const answers = [{ itemId: items[0].id, value: "true" }, { itemId: items[1].id, value: "2" }];
  await put(own.id, operation(2, { answers, submit: true })).expect(200);
  await put(own.id, operation(3)).expect(409);
});

test("o inspecție creată offline apare o singură dată", async () => {
  const id = randomUUID();
  const data = operation(0, { templateId: items[0].templateId, site: "Subsol" });
  await put(id, data).expect(200);
  await put(id, data).expect(200);
  assert.equal(await Inspection.count({ where: { site: "Subsol" } }), 1);
});
