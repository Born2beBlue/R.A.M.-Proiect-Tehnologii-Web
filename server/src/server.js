import { app } from "./app.js";
import { sequelize } from "./db.js";
import "./models.js";
import { recoverInterrupted, startArchiveWorker } from "./archive.js";

await sequelize.sync();
if (process.env.SQLITE_WAL !== "0") await sequelize.query("PRAGMA journal_mode=WAL;");
const port = Number(process.env.PORT ?? 3000);
await recoverInterrupted();
startArchiveWorker();
app.listen(port, () => console.log(`API pe http://localhost:${port}`));

// Pentru testul de încărcare: CPU (100% = un nucleu) și memorie, la fiecare 5 secunde.
if (process.env.LOG_RESOURCES) {
  let previous = process.cpuUsage();
  setInterval(() => {
    const used = process.cpuUsage(previous);
    previous = process.cpuUsage();
    const cpu = (used.user + used.system) / 5_000_000 * 100;
    console.log(`cpu=${cpu.toFixed(1)}% rss=${(process.memoryUsage().rss / 1e6).toFixed(0)}MB`);
  }, 5000);
}
