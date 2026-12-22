import { createSimulator } from "./simulator.js";

createSimulator().app.listen(4000, () => console.log("Arhivă simulată pe http://localhost:4000"));
