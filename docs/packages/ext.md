# Pachet EXT: integrare externă rezilientă

Cod: `server/src/archive.js`, `server/src/simulator.js`. Decizii: `docs/adr/002-integrare-externa.md`.

Contract: `POST /records`, antet `Idempotency-Key`, corp `{ inspectionId, site, answers }`; răspuns `{ externalId, duplicate }` (201 nou, 200 duplicat).
Defecte comandate: `POST /control` cu `{ "faults": ["timeout", "error", "rate", "lost"] }`.

Verificare: `npm test` (`archive.test.js`).

Demonstrație (PowerShell), cu simulatorul pornit:
```powershell
Invoke-RestMethod -Method Post -Uri http://localhost:4000/control -ContentType "application/json" -Body '{"faults":["error","lost"]}'
```
Apoi se aprobă o inspecție și se apasă „Actualizează” până apare „livrată”.
