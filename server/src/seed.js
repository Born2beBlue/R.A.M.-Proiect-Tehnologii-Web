import { sequelize } from "./db.js";
import { seed } from "./seed-data.js";

if (process.env.NODE_ENV === "production") throw new Error("Seed blocat în producție.");
await seed(process.env.SEED_PASSWORD);
await sequelize.close();
console.log("Date demo create.");
