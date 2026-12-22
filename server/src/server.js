import { app } from "./app.js";
import { sequelize } from "./db.js";

await sequelize.authenticate();
const port = Number(process.env.PORT ?? 3000);
app.listen(port, () => console.log(`API pe http://localhost:${port}`));
