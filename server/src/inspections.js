import { Router } from "express";
import Joi from "joi";
import { authenticate, requireRole } from "./auth.js";
import { writeTransaction } from "./db.js";
import { Answer, ArchiveDelivery, ChecklistTemplate, Inspection, TemplateItem, User } from "./models.js";
import { canTransition } from "./states.js";
import { syncInspection } from "./sync.js";

const fail = (res, status, code, message) => res.status(status).json({ error: { code, message } });
const invalid = (res, error) => fail(res, 400, "INVALID_INPUT", error.details[0].message);
const notFound = (res) => fail(res, 404, "NOT_FOUND", "Inspecția nu există.");

// Inspectorul vede doar inspecțiile proprii; coordonatorul le vede pe toate.
const scope = (user) => (user.role === "INSPECTOR" ? { inspectorId: user.id } : {});

const listQuery = Joi.object({
  status: Joi.string().valid("ASSIGNED", "IN_PROGRESS", "SUBMITTED", "APPROVED", "RETURNED"),
  sort: Joi.string().valid("createdAt", "-createdAt", "site", "-site", "dueAt", "-dueAt").default("-createdAt"),
  page: Joi.number().integer().min(1).default(1),
  pageSize: Joi.number().integer().min(1).max(50).default(10),
});
const assignment = Joi.object({
  templateId: Joi.number().integer().required(),
  inspectorId: Joi.number().integer().required(),
  site: Joi.string().trim().min(2).max(200).required(),
  dueAt: Joi.date().iso(),
}).required();
const review = Joi.object({
  decision: Joi.string().valid("APPROVED", "RETURNED").required(),
  version: Joi.number().integer().min(1).required(),
  reason: Joi.when("decision", {
    is: "RETURNED",
    then: Joi.string().trim().min(3).max(255).required(),
    otherwise: Joi.forbidden(),
  }),
}).required();

export const inspectionsRouter = Router();
inspectionsRouter.use(authenticate);

inspectionsRouter.get("/", async (req, res) => {
  const { value, error } = listQuery.validate(req.query);
  if (error) return invalid(res, error);
  const { status, sort, page, pageSize } = value;
  const direction = sort.startsWith("-") ? "DESC" : "ASC";
  const { rows, count } = await Inspection.findAndCountAll({
    where: { ...scope(req.user), ...(status && { status }) },
    order: [[sort.replace("-", ""), direction], ["id", "ASC"]],
    limit: pageSize,
    offset: (page - 1) * pageSize,
  });
  res.json({ items: rows, page, pageSize, total: count });
});

inspectionsRouter.get("/:id", async (req, res) => {
  const inspection = await Inspection.findOne({
    where: { id: req.params.id, ...scope(req.user) },
    include: [Answer, ArchiveDelivery, { model: ChecklistTemplate, include: TemplateItem }],
    order: [[ChecklistTemplate, TemplateItem, "position", "ASC"]],
  });
  return inspection ? res.json(inspection) : notFound(res);
});

inspectionsRouter.put("/:id", requireRole("INSPECTOR"), syncInspection);

inspectionsRouter.post("/", requireRole("COORDINATOR"), async (req, res) => {
  const { value, error } = assignment.validate(req.body);
  if (error) return invalid(res, error);
  const inspector = await User.findOne({ where: { id: value.inspectorId, role: "INSPECTOR" } });
  const template = await ChecklistTemplate.findOne({ where: { id: value.templateId, active: true } });
  if (!inspector || !template) {
    return fail(res, 400, "INVALID_INPUT", "Inspector sau șablon inexistent.");
  }
  res.status(201).json(await Inspection.create(value));
});

inspectionsRouter.post("/:id/review", requireRole("COORDINATOR"), async (req, res) => {
  const { value, error } = review.validate(req.body);
  if (error) return invalid(res, error);
  const inspection = await Inspection.findByPk(req.params.id);
  if (!inspection) return notFound(res);
  if (!canTransition(inspection.status, value.decision)) {
    return fail(res, 409, "INVALID_TRANSITION", "Starea curentă nu permite această decizie.");
  }
  // Condiția pe versiune și stare face verificarea și scrierea într-un singur pas.
  const changed = await writeTransaction(async (transaction) => {
    const [count] = await Inspection.update(
      { status: value.decision, returnReason: value.reason ?? null, version: value.version + 1 },
      { where: { id: inspection.id, version: value.version, status: "SUBMITTED" }, transaction },
    );
    // Aprobarea și intrarea în coada de arhivare reușesc sau eșuează împreună.
    if (count && value.decision === "APPROVED") {
      await ArchiveDelivery.create({ inspectionId: inspection.id }, { transaction });
    }
    return count;
  });
  if (!changed) return fail(res, 409, "VERSION_CONFLICT", "Inspecția s-a modificat între timp.");
  res.json(await inspection.reload());
});

inspectionsRouter.post("/:id/archive-retry", requireRole("COORDINATOR"), async (req, res) => {
  const [changed] = await ArchiveDelivery.update(
    { status: "PENDING", attempts: 0, nextAttemptAt: new Date(), lastError: null },
    { where: { inspectionId: req.params.id, status: "FAILED" } },
  );
  if (!changed) return fail(res, 409, "INVALID_STATE", "Nu există o trimitere eșuată.");
  res.status(202).json({ status: "PENDING" });
});
