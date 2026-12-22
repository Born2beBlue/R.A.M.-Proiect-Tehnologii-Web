# Cerințe: Inspecții de teren offline (M1, propunere)

Pachete: OFF + EXT. Echipa: 2 studenți.

## Actori
| Rol | Poate | Nu poate |
|---|---|---|
| Inspector | vede și completează inspecțiile proprii; creează o inspecție ad-hoc | asigna, aproba, vedea inspecțiile altora |
| Coordonator | gestionează șabloane, asignează, aprobă/returnează, vede rapoarte, reîncearcă arhivarea | completa răspunsuri în locul inspectorului |
| Arhiva centrală (simulator) | primește inspecțiile aprobate | - |

## Fluxuri și criterii de acceptare
**F1. Asignare.** Coordonatorul alege șablon, inspector și termen.
- Inspecția apare în lista inspectorului ales și nu apare altora.
- Un inspector care încearcă să asigneze primește 403.

**F2. Completare offline.** Inspectorul descarcă inspecțiile cât este online, apoi le completează sau creează una ad-hoc fără rețea.
- Draftul rămâne după reîncărcarea paginii și repornirea browserului.
- La revenirea online, fiecare modificare se aplică o singură dată.
- UI arată: salvat local, în așteptare, sincronizat, conflict, eroare.

**F3. Verificare.** Coordonatorul aprobă sau returnează cu motiv o inspecție trimisă.
- O inspecție returnată poate fi corectată și retrimisă.

**F4. Arhivare.** Aprobarea pune inspecția în coada spre arhivă.
- Eșecul arhivei nu anulează aprobarea.
- Retry limitat; arhiva nu primește două înregistrări pentru aceeași inspecție.

## Stări
`ASSIGNED → IN_PROGRESS → SUBMITTED → APPROVED`, respectiv `SUBMITTED → RETURNED → IN_PROGRESS`.
O inspecție ad-hoc pornește din `IN_PROGRESS`.
Arhivare (separat): `PENDING → SENDING → DELIVERED`, cu revenire la `PENDING` la retry sau `FAILED` la limită.

## Reguli critice (impuse pe server)
1. Retrimiterea aceleiași operații nu produce duplicate.
2. O modificare pornită de la o versiune veche primește conflict; nu suprascrie tăcut.
3. Inspectorul accesează doar inspecțiile proprii (altfel 404).
4. `SUBMITTED` și `APPROVED` nu pot fi editate de inspector.
5. Trimiterea cere răspuns la toate întrebările obligatorii.

## În afara minimului
Fotografiile (opționale în temă) și politica de conflicte per câmp.
