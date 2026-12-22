import { sequelize } from "./db.js";
import { ChecklistTemplate, Inspection, TemplateItem, User } from "./models.js";
import { hashPassword } from "./password.js";

// Șterge toate datele. Doar pentru dezvoltare și teste.
export async function seed(password = "Demo-parola-2026", count = 30) {
  await sequelize.sync({ force: true });
  const passwordHash = await hashPassword(password);
  const [, ...inspectors] = await User.bulkCreate(
    ["coordonator", "inspector1", "inspector2"].map((name) => ({
      email: `${name}@example.test`,
      passwordHash,
      role: name === "coordonator" ? "COORDINATOR" : "INSPECTOR",
    })),
  );
  const template = await ChecklistTemplate.create({ title: "Siguranță la incendiu" });
  await TemplateItem.bulkCreate(
    [["Stingătoarele sunt verificate?", "BOOLEAN"], ["Număr de ieșiri libere", "NUMBER"], ["Observații", "TEXT"]]
      .map(([label, type], index) => ({
        label, type, required: type !== "TEXT", position: index + 1, templateId: template.id,
      })),
  );
  await Inspection.bulkCreate(
    Array.from({ length: count }, (_, i) => ({
      site: `Clădirea ${i + 1}`,
      inspectorId: inspectors[i % 2].id,
      templateId: template.id,
    })),
  );
}
