import { Router } from "express";
import Joi from "joi";
import { authenticate, requireRole } from "./auth.js";
import { sequelize, writeTransaction } from "./db.js";
import { ArchiveDelivery, ChecklistTemplate, Inspection, TemplateItem, User } from "./models.js";

const template = Joi.object({
  title: Joi.string().trim().min(3).max(200).required(),
  items: Joi.array().min(1).max(30).required().items(
    Joi.object({
      label: Joi.string().trim().min(3).max(200).required(),
      type: Joi.string().valid("BOOLEAN", "TEXT", "NUMBER").required(),
      required: Joi.boolean().required(),
    }),
  ),
}).required();

export const coordinatorRouter = Router();
const guard = [authenticate, requireRole("COORDINATOR")];

coordinatorRouter.post("/templates", guard, async (req, res) => {
  const { value, error } = template.validate(req.body);
  if (error) {
    return res.status(400).json({ error: { code: "INVALID_INPUT", message: error.details[0].message } });
  }
  const created = await writeTransaction(async (transaction) => {
    const row = await ChecklistTemplate.create({ title: value.title }, { transaction });
    await TemplateItem.bulkCreate(
      value.items.map((item, index) => ({ ...item, position: index + 1, templateId: row.id })),
      { transaction },
    );
    return row;
  });
  res.status(201).json(created);
});

const countBy = async (model, field) => {
  const rows = await model.findAll({
    attributes: [field, [sequelize.fn("COUNT", sequelize.col("id")), "total"]],
    group: [field],
    raw: true,
  });
  return Object.fromEntries(rows.map((row) => [row[field], Number(row.total)]));
};

coordinatorRouter.get("/reports/summary", guard, async (req, res) => {
  const inspectors = await User.findAll({
    where: { role: "INSPECTOR" }, attributes: ["id", "email"], order: [["email", "ASC"]],
  });
  const rows = await Inspection.findAll({
    attributes: ["inspectorId", "status", "dueAt"], raw: true,
  });
  const now = new Date();
  res.json({
    byStatus: await countBy(Inspection, "status"),
    archive: await countBy(ArchiveDelivery, "status"),
    byInspector: inspectors.map(({ id, email }) => {
      const own = rows.filter((row) => row.inspectorId === id);
      return {
        email,
        total: own.length,
        approved: own.filter((row) => row.status === "APPROVED").length,
        overdue: own.filter((row) => row.dueAt && new Date(row.dueAt) < now &&
          !["SUBMITTED", "APPROVED"].includes(row.status)).length,
      };
    }),
  });
});
