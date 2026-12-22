import { createHash } from "node:crypto";
import Joi from "joi";
import { sequelize } from "./db.js";
import { Answer, ChecklistTemplate, Inspection, SyncOperation, TemplateItem } from "./models.js";
import { canTransition } from "./states.js";

const body = Joi.object({
  mutationId: Joi.string().guid().required(),
  baseVersion: Joi.number().integer().min(0).required(),
  templateId: Joi.number().integer(),
  site: Joi.string().trim().min(2).max(200),
  answers: Joi.array().max(100).unique("itemId").required().items(
    Joi.object({
      itemId: Joi.number().integer().required(),
      value: Joi.string().trim().max(255).allow("").required(),
    }),
  ),
  submit: Joi.boolean().required(),
}).required();

class SyncError extends Error {
  constructor(status, code, message, details) {
    super(message);
    Object.assign(this, { status, code, details });
  }
}
const invalid = (message) => new SyncError(400, "INVALID_INPUT", message);

const isValid = {
  BOOLEAN: (v) => v === "true" || v === "false",
  NUMBER: (v) => Number.isFinite(Number(v)),
  TEXT: () => true,
};

async function snapshot(inspection, transaction) {
  const answers = await Answer.findAll({
    where: { inspectionId: inspection.id },
    attributes: ["itemId", "value"],
    order: [["itemId", "ASC"]],
    transaction,
  });
  return { ...inspection.toJSON(), answers: answers.map((a) => a.toJSON()) };
}

async function apply(id, userId, data, transaction) {
  let inspection = await Inspection.findByPk(id, { transaction });
  if (inspection && inspection.inspectorId !== userId) {
    throw new SyncError(404, "NOT_FOUND", "Inspecția nu există.");
  }

  const answers = [...data.answers].sort((a, b) => a.itemId - b.itemId);
  const requestHash = createHash("sha256")
    .update(JSON.stringify([id, data.baseVersion, data.templateId, data.site, data.submit,
      answers.map((a) => [a.itemId, a.value])]))
    .digest("hex");
  const previous = await SyncOperation.findOne({
    where: { userId, mutationId: data.mutationId }, transaction,
  });
  if (previous) {
    if (previous.requestHash !== requestHash) {
      throw new SyncError(409, "MUTATION_REUSED", "mutationId a fost folosit pentru alte date.");
    }
    return previous.response;
  }

  if (!inspection) {
    if (data.baseVersion !== 0) throw new SyncError(404, "NOT_FOUND", "Inspecția nu există.");
    const template = await ChecklistTemplate.findOne({
      where: { id: data.templateId ?? null, active: true }, transaction,
    });
    if (!template || !data.site) throw invalid("Sunt necesare un șablon activ și un loc.");
    inspection = await Inspection.create(
      { id, inspectorId: userId, templateId: template.id, site: data.site, status: "IN_PROGRESS", version: 0 },
      { transaction },
    );
  } else {
    if (inspection.version !== data.baseVersion) {
      throw new SyncError(409, "VERSION_CONFLICT", "Inspecția s-a modificat pe server.",
        await snapshot(inspection, transaction));
    }
    if (inspection.status !== "IN_PROGRESS" && !canTransition(inspection.status, "IN_PROGRESS")) {
      throw new SyncError(409, "INVALID_STATE", "Inspecția nu mai poate fi editată.");
    }
    if ((data.templateId && data.templateId !== inspection.templateId) ||
        (data.site && data.site !== inspection.site)) {
      throw invalid("Șablonul și locul nu pot fi schimbate.");
    }
  }

  const items = await TemplateItem.findAll({ where: { templateId: inspection.templateId }, transaction });
  const byId = new Map(items.map((item) => [item.id, item]));
  for (const { itemId, value } of answers) {
    const item = byId.get(itemId);
    if (!item || (value !== "" && !isValid[item.type](value))) {
      throw invalid(`Răspuns invalid pentru întrebarea ${itemId}.`);
    }
  }
  if (data.submit) {
    const filled = new Set(answers.filter((a) => a.value !== "").map((a) => a.itemId));
    if (items.some((item) => item.required && !filled.has(item.id))) {
      throw invalid("Completați toate întrebările obligatorii.");
    }
  }

  await Answer.destroy({ where: { inspectionId: id }, transaction });
  await Answer.bulkCreate(answers.map((a) => ({ ...a, inspectionId: id })), { transaction });
  await inspection.update(
    {
      status: data.submit ? "SUBMITTED" : "IN_PROGRESS",
      version: inspection.version + 1,
      ...(data.submit && { returnReason: null }),
    },
    { transaction },
  );
  const response = await snapshot(inspection, transaction);
  await SyncOperation.create(
    { userId, mutationId: data.mutationId, requestHash, response }, { transaction },
  );
  return response;
}

// Sincronizările se execută pe rând. Valabil cât timp există un singur proces server.
let queue = Promise.resolve();
function oneAtATime(task) {
  const result = queue.then(task);
  queue = result.catch(() => {});
  return result;
}

export async function syncInspection(req, res) {
  const id = Joi.string().guid().validate(req.params.id);
  const { value, error } = body.validate(req.body);
  if (id.error || error) {
    return res.status(400).json({ error: { code: "INVALID_INPUT", message: (error ?? id.error).message } });
  }
  try {
    const response = await oneAtATime(() =>
      sequelize.transaction((t) => apply(id.value.toLowerCase(), req.user.id, value, t)));
    res.json(response);
  } catch (failure) {
    if (!(failure instanceof SyncError)) throw failure;
    const { status, code, message, details } = failure;
    res.status(status).json({ error: { code, message, details } });
  }
}
