# ADR 001: Funcționare offline și sincronizare (OFF)

## Problemă
Inspectorul trebuie să lucreze fără rețea, inclusiv după reîncărcarea paginii sau repornirea browserului, fără date pierdute sau dublate la reconectare.

## Alternative
| Decizie | Ales | Respins și de ce |
|---|---|---|
| Stocare locală | IndexedDB (Dexie) | localStorage: sincron, doar text, fără tranzacții |
| Pornire offline | service worker scris manual | fără el, reîncărcarea offline eșuează; un plugin PWA ascunde logica |
| Conflicte | versiune pe inspecție și alegere manuală | ultima scriere câștigă: pierde date; politică per câmp: mai complexă |
| Duplicate | mutationId generat pe client, reținut pe server | doar versiunea: o retransmitere reușită ar părea conflict |
| Sesiune | token în IndexedDB, expiră într-o oră | doar în memorie: se pierde la reload |

## Alegere și funcționare
- Modificarea se salvează local. Operația trimisă se păstrează neschimbată până la un răspuns definitiv.
- `PUT /api/inspections/:id` verifică proprietarul, apoi mutationId, apoi versiunea și starea, într-o tranzacție.
- La 409 `VERSION_CONFLICT` utilizatorul compară valorile și alege.
- Sincronizarea pornește la salvare, la evenimentul `online` și la 15 secunde. Web Locks evită rulările paralele între taburi.

## Verificare
- `server/test/sync.test.js`: retransmitere simultană, versiune veche, alt inspector, validare, creare offline.
- `e2e/offline.spec.js` (`npm run e2e`): offline, reload, repornirea browserului, sincronizare, conflict, răspuns pierdut.
- Cele 10 minute offline: `OFFLINE_MS=600000`. Rezultat: DE COMPLETAT după rulare.

## Limite
- Token expus la XSS; logout-ul offline nu îl revocă pe server.
- Browserul poate șterge datele locale.
- Datele trebuie descărcate complet înainte de pierderea rețelei.
- Offline funcționează doar în varianta compilată; cache-ul vechi al resurselor nu se curăță.
- Coada de scriere din server presupune un singur proces.
- Netestat: mai multe taburi.
