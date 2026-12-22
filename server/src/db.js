import { Sequelize } from "sequelize";

export const sequelize = new Sequelize({
  dialect: "sqlite",
  storage: process.env.DB_STORAGE ?? "database.sqlite",
  logging: false,
});

// Tranzacțiile de scriere se execută pe rând. Valabil cât timp există un singur proces server.
let queue = Promise.resolve();
export function writeTransaction(task) {
  const result = queue.then(() => sequelize.transaction(task));
  queue = result.catch(() => {});
  return result;
}
