import express from "express";
import { sequelize } from "./db.js";
import { authRouter, authenticate, requireRole } from "./auth.js";
import { ChecklistTemplate, TemplateItem, User } from "./models.js";
import { inspectionsRouter } from "./inspections.js";
import { coordinatorRouter } from "./coordinator.js";

export const app = express();
app.use(express.json({ limit: "100kb" }));

app.get("/api/health", async (req, res) => {
  await sequelize.authenticate();
  res.json({ status: "ok", database: "ok" });
});

app.use("/api/auth", authRouter);
app.use("/api/inspections", inspectionsRouter);
app.use("/api", coordinatorRouter);

app.get("/api/me", authenticate, (req, res) => {
  const { id, email, role } = req.user;
  res.json({ id, email, role });
});

app.get("/api/inspectors", authenticate, requireRole("COORDINATOR"), async (req, res) => {
  const inspectors = await User.findAll({
    where: { role: "INSPECTOR" },
    attributes: ["id", "email"],
    order: [["id", "ASC"]],
  });
  res.json(inspectors);
});

app.get("/api/templates", authenticate, async (req, res) => {
  const templates = await ChecklistTemplate.findAll({
    where: { active: true },
    include: TemplateItem,
    order: [["id", "ASC"], [TemplateItem, "position", "ASC"]],
  });
  res.json(templates);
});

app.use((req, res) => {
  res.status(404).json({ error: { code: "NOT_FOUND", message: "Ruta nu există." } });
});

app.use((error, req, res, next) => {
  console.error(error);
  const status = error.status ?? 500;
  const code = status < 500 ? "BAD_REQUEST" : "INTERNAL_ERROR";
  res.status(status).json({ error: { code, message: "Cererea nu a putut fi procesată." } });
});
