import { app } from "./app.js";
import { sequelize } from "./db.js";
import "./models.js";
import { recoverInterrupted, startArchiveWorker } from "./archive.js";

await sequelize.sync();
const port = Number(process.env.PORT ?? 3000);
await recoverInterrupted();
startArchiveWorker();
app.listen(port, () => console.log(`API pe http://localhost:${port}`));
