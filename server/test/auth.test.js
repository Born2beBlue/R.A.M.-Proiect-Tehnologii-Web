import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.DB_STORAGE = ":memory:";
const { app } = await import("../src/app.js");
const { sequelize } = await import("../src/db.js");
const { seed } = await import("../src/seed-data.js");
const { AuthToken, Inspection } = await import("../src/models.js");

before(() => seed());
after(() => sequelize.close());

const login = (name, password = "Demo-parola-2026") =>
  request(app).post("/api/auth/login").send({ email: `${name}@example.test`, password });
const bearer = async (name) => ({ Authorization: `Bearer ${(await login(name)).body.token}` });

test("seed creează 30 de inspecții", async () => {
  assert.equal(await Inspection.count(), 30);
});

test("login nu expune hash-ul parolei", async () => {
  const { body } = await login("inspector1").expect(200);
  assert.deepEqual(Object.keys(body.user).sort(), ["email", "id", "role"]);
});

test("parola greșită și date invalide sunt respinse", async () => {
  await login("inspector1", "parola-gresita").expect(401);
  await login("nimeni").expect(401);
  await login("inspector1", "x").expect(400);
});

test("doar coordonatorul vede lista inspectorilor", async () => {
  await request(app).get("/api/inspectors").expect(401);
  await request(app).get("/api/inspectors").set(await bearer("inspector1")).expect(403);
  const response = await request(app).get("/api/inspectors").set(await bearer("coordonator")).expect(200);
  assert.equal(response.body.length, 2);
});

test("tokenul revocat sau expirat nu mai este acceptat", async () => {
  const revoked = await bearer("inspector1");
  await request(app).post("/api/auth/logout").set(revoked).expect(204);
  await request(app).get("/api/me").set(revoked).expect(401);
  const expired = await bearer("inspector2");
  await AuthToken.update({ expiresAt: new Date(0) }, { where: {} });
  await request(app).get("/api/me").set(expired).expect(401);
});
