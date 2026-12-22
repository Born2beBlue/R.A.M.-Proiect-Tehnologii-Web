# Testare

| Nivel | Fișiere (`server/test`, `e2e`) | Acoperă |
|---|---|---|
| Unitate | `inspections.test.js`, `archive.test.js` | tranziții de stare, backoff |
| API și persistență | `health`, `auth`, `inspections`, `coordinator`, `sync` | roluri, proprietate, validare, duplicate, conflict |
| Integrare externă | `archive.test.js` | defecte simulate, retry, deduplicare |
| End-to-end | `offline.spec.js` | offline, repornire, sincronizare, conflict, răspuns pierdut |

## Rezultate
25 de teste server și 1 test end-to-end trec.

| Statements | Branches | Functions | Lines |
|---|---|---|---|
| 96,56% | 86,52% | 93,75% | 96,56% |

Praguri: 70% statements, 60% branches. Cifrele sunt din rularea `npm run coverage` de dinaintea activării WAL; de reverificat la final.
Excluderi: `server.js`, `seed.js`, `simulator-main.js` (puncte de pornire) și testele. Frontend-ul nu intră în coverage.

## Lacune și riscuri
| Netestat automat | Risc |
|---|---|
| bucla periodică a worker-ului de arhivare | trimiterile ar putea să nu pornească |
| pornirea serverului și activarea WAL | verificate doar manual |
| mai multe taburi | sincronizări sau drafturi suprapuse |
| token expirat în timpul sincronizării, din interfață | utilizatorul rămâne cu date netrimise |
| ecranele coordonatorului | regresii în interfață |
| respingerea unei operații offline (400) | draft greu de corectat |

## Dependențe
La instalare, `npm audit` a raportat 3 avertismente (2 moderate, 1 high) din `tar` (prin `sqlite3`) și `uuid` (prin Sequelize). `npm audit fix` nu le-a rezolvat. Aplicația nu extrage arhive. Nu se folosește `--force`, care instalează o versiune veche de Sequelize. De reverificat înainte de predare.
