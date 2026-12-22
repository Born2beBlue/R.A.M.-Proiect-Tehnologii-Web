# Arhitectură (M1, propunere)

## Componente
React + Vite (SPA, service worker, IndexedDB) → Express REST (Joi, autentificare) → Sequelize + SQLite.
Un worker din server trimite inspecțiile aprobate către simulatorul de arhivă (proces separat).

## Schema
| Tabel | Câmpuri principale și constrângeri |
|---|---|
| User | id, email unic, passwordHash, role |
| AuthToken | tokenHash unic, userId, expiresAt, revokedAt |
| ChecklistTemplate | id, title, active |
| TemplateItem | id, templateId, label, type, required, position |
| Inspection | id UUID, templateId, inspectorId, site, status, version, dueAt, returnReason |
| Answer | inspectionId, itemId, value; unic (inspectionId, itemId) |
| SyncOperation | userId, mutationId, requestHash, response; unic (userId, mutationId) |
| ArchiveDelivery | inspectionId unic, status, attempts, nextAttemptAt, lastError, externalId |

Un șablon folosit nu se mai modifică; se creează unul nou.

## API
| Metodă și rută | Rol | Scop |
|---|---|---|
| POST /api/auth/login, /api/auth/logout | toți | sesiune |
| GET /api/me | autentificat | utilizator curent |
| GET, POST /api/templates | citire: ambele; creare: coordonator | șabloane |
| GET /api/inspectors | coordonator | lista pentru asignare |
| GET /api/inspections?status=&sort=&page= | ambele, filtrat după rol | listă |
| GET /api/inspections/:id | proprietar sau coordonator | detalii |
| POST /api/inspections | coordonator | asignare |
| PUT /api/inspections/:id | inspector | creare ad-hoc, salvare, trimitere |
| POST /api/inspections/:id/review | coordonator | aprobare/returnare, cu version |
| POST /api/inspections/:id/archive-retry | coordonator | reîncercare manuală |
| GET /api/reports/summary | coordonator | raport central |

Corpul sincronizării: `{ mutationId, baseVersion, templateId, site, answers, submit }` (`baseVersion: 0` la creare).
Erori: `{ error: { code, message, details } }`; 400, 401, 403, 404, 409.

## Sincronizare
1. Clientul salvează local și pune operația în coadă, cu `mutationId` UUID.
2. Serverul verifică proprietarul, apoi dacă `mutationId` există: dacă da, întoarce același răspuns.
3. Același `mutationId` cu alt conținut: 409.
4. Altfel verifică versiunea și starea; scrie datele și `SyncOperation` într-o tranzacție.
5. La conflict de versiune, utilizatorul vede ambele variante și alege.

## Decizii pentru pachete (de validat prin teste, apoi ADR)
| Problemă | Alegere | Alternativă | Limită |
|---|---|---|---|
| Stocare offline | IndexedDB (Dexie) | localStorage | datele pot fi șterse de browser |
| Pornire offline | service worker | doar aplicația deja deschisă | gestionarea versiunilor din cache |
| Conflicte | versiune + alegere manuală | ultima scriere câștigă; per câmp | un pas în plus pentru utilizator |
| Sesiune după reload | token în IndexedDB, cu expirare | token doar în memorie | expus la XSS |
| Trimitere externă | coadă în baza de date + worker | apel direct în cererea de aprobare | un singur worker |
| Retry | timeout 3 s, maxim 5 încercări, backoff | fără retry | necesită reîncercare manuală după FAILED |
| Deduplicare externă | id-ul inspecției ca cheie de idempotență | fără cheie | arhiva trebuie să o respecte |

La logout se șterg datele locale, după avertisment dacă există operații netrimise. La token expirat, drafturile rămân și se cere relogare.

## Profil de sarcină (ipoteze)
200 inspecții seed (minimul este 30), 70% citiri și 30% sincronizări, niveluri de 5, 20 și 50 utilizatori virtuali.
Obiectiv: p95 sub 500 ms și erori sub 1%. Instrument: k6.

## Plan de teste
| Nivel | Cazuri |
|---|---|
| Unitate | tranziții de stare, validare, calcul backoff |
| API | permisiuni, date invalide, mutationId duplicat, conflict 409 |
| EXT | timeout, eroare, rate limit, răspuns duplicat, limită de încercări |
| E2E / OFF | mod avion, reload, repornire, reconectare, conflict, 10 minute offline |
| Acoperire | minim 70% statement, 60% branch |

## Împărțirea muncii
Student A: OFF și autentificare. Student B: EXT, stări, coordonator. Schema și API-ul sunt comune.
