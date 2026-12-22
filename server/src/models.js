import { DataTypes as T } from "sequelize";
import { sequelize } from "./db.js";

const text = (extra) => ({ type: T.STRING, allowNull: false, ...extra });

export const User = sequelize.define("User", {
  email: text({ unique: true }),
  passwordHash: text(),
  role: text({ validate: { isIn: [["INSPECTOR", "COORDINATOR"]] } }),
});
export const AuthToken = sequelize.define("AuthToken", {
  tokenHash: text({ unique: true }),
  expiresAt: { type: T.DATE, allowNull: false },
  revokedAt: T.DATE,
});
export const ChecklistTemplate = sequelize.define("ChecklistTemplate", {
  title: text(),
  active: { type: T.BOOLEAN, allowNull: false, defaultValue: true },
});
export const TemplateItem = sequelize.define("TemplateItem", {
  label: text(),
  type: text({ validate: { isIn: [["BOOLEAN", "TEXT", "NUMBER"]] } }),
  required: { type: T.BOOLEAN, allowNull: false, defaultValue: true },
  position: { type: T.INTEGER, allowNull: false },
});
export const Inspection = sequelize.define("Inspection", {
  id: { type: T.UUID, primaryKey: true, defaultValue: T.UUIDV4 },
  site: text(),
  status: text({
    defaultValue: "ASSIGNED",
    validate: { isIn: [["ASSIGNED", "IN_PROGRESS", "SUBMITTED", "APPROVED", "RETURNED"]] },
  }),
  version: { type: T.INTEGER, allowNull: false, defaultValue: 1 },
  dueAt: T.DATE,
  returnReason: T.STRING,
});
export const Answer = sequelize.define(
  "Answer",
  { value: text() },
  { indexes: [{ unique: true, fields: ["inspectionId", "itemId"] }] },
);

export const SyncOperation = sequelize.define(
  "SyncOperation",
  {
    userId: { type: T.INTEGER, allowNull: false },
    mutationId: { type: T.UUID, allowNull: false },
    requestHash: text(),
    response: { type: T.JSON, allowNull: false },
  },
  { indexes: [{ unique: true, fields: ["userId", "mutationId"] }] },
);

export const ArchiveDelivery = sequelize.define("ArchiveDelivery", {
  inspectionId: { type: T.UUID, allowNull: false, unique: true },
  status: text({ defaultValue: "PENDING", validate: { isIn: [["PENDING", "SENDING", "DELIVERED", "FAILED"]] } }),
  attempts: { type: T.INTEGER, allowNull: false, defaultValue: 0 },
  nextAttemptAt: { type: T.DATE, allowNull: false, defaultValue: T.NOW },
  lastError: T.STRING,
  externalId: T.STRING,
});
Inspection.hasOne(ArchiveDelivery, { foreignKey: "inspectionId", onDelete: "CASCADE" });
ArchiveDelivery.belongsTo(Inspection, { foreignKey: "inspectionId" });

function relate(parent, child, foreignKey, onDelete = "RESTRICT") {
  const key = { name: foreignKey, allowNull: false };
  parent.hasMany(child, { foreignKey: key, onDelete });
  child.belongsTo(parent, { foreignKey: key, onDelete });
}
relate(User, AuthToken, "userId", "CASCADE");
relate(User, Inspection, "inspectorId");
relate(ChecklistTemplate, TemplateItem, "templateId", "CASCADE");
relate(ChecklistTemplate, Inspection, "templateId");
relate(Inspection, Answer, "inspectionId", "CASCADE");
relate(TemplateItem, Answer, "itemId");
