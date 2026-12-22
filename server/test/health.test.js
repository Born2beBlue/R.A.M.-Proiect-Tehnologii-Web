import { test, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.DB_STORAGE = ":memory:";
const { app } = await import("../src/app.js");
const { sequelize } = await import("../src/db.js");
after(() => sequelize.close());

test("health verifică API-ul și baza de date", async () => {
  const response = await request(app).get("/api/health").expect(200);
  assert.deepEqual(response.body, { status: "ok", database: "ok" });
});

test("ruta necunoscută întoarce 404 în format JSON", async () => {
  const response = await request(app).get("/api/nimic").expect(404);
  assert.equal(response.body.error.code, "NOT_FOUND");
});
