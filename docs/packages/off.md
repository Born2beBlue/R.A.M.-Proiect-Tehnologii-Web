# Pachet OFF: funcționare offline

Cod: `client/src/offline/`, `client/public/sw.js`, `server/src/sync.js`. Decizii: `docs/adr/001-offline-sincronizare.md`.

| Verificare cerută | Dovada |
|---|---|
| mod avion, reload, revenire online | `npm run e2e` |
| restart | `e2e/offline.spec.js`, profil de browser redeschis |
| retransmisii duplicate | `sync.test.js`, e2e (răspuns pierdut) |
| conflict | `sync.test.js`, e2e |
| 10 minute offline | `OFFLINE_MS=600000`; DE COMPLETAT |

Demonstrație: conectare ca inspector, așteptare „Ultima sincronizare completă”, DevTools → Network → Offline, completare, reload, revenire online.
