import express from "express";
import { sequelize } from "./db.js";

export const app = express();
app.use(express.json({ limit: "100kb" }));

app.get("/api/health", async (req, res) => {
  await sequelize.authenticate();
  res.json({ status: "ok", database: "ok" });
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
