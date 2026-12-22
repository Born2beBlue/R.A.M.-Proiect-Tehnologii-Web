# ADR 002: Integrare externă rezilientă (EXT)

## Problemă
Inspecțiile aprobate se trimit la o arhivă care poate întârzia, da erori, limita cererile sau pierde răspunsul după ce a salvat.

## Alternative
| Decizie | Ales | Respins și de ce |
|---|---|---|
| Momentul trimiterii | coadă în baza de date și worker | apel în cererea de aprobare: aprobarea ar depinde de arhivă |
| Coadă | tabelul `ArchiveDelivery` | coadă în memorie: se pierde la oprire; broker extern: prea mult pentru acest volum |
| Retry | maximum 5, backoff 1, 2, 4, 8 s sau `Retry-After` | nelimitat: încarcă un serviciu defect |
| Deduplicare | id-ul inspecției ca `Idempotency-Key` | fără cheie: răspunsul pierdut dublează înregistrarea |
| Serviciu extern | simulator propriu | serviciu real: defectele nu pot fi reproduse |

## Alegere și funcționare
- Aprobarea și adăugarea în coadă se fac în aceeași tranzacție.
- `PENDING → SENDING → DELIVERED`; eșecurile temporare revin în `PENDING`.
- Timeout de 3 s. Erorile 5xx, 408, 429 și de rețea se reîncearcă; alte 4xx dau direct `FAILED`.
- La pornire, `SENDING` revine în `PENDING`. Coordonatorul poate relua manual un `FAILED`.

## Verificare
`server/test/archive.test.js`: timeout, 500, 429 cu `Retry-After`, răspuns pierdut și duplicat, limită de încercări, permisiuni, reluare după întrerupere.

Defect găsit de teste în dezvoltare: după un eșec, trimiterea rămânea în `SENDING`, deoarece actualizarea prin instanța veche nu scria starea. Corectat cu actualizare explicită în baza de date.

## Limite
- Deduplicarea depinde de respectarea cheii de către arhivă.
- Simulatorul ține datele în memorie; după repornire nu mai recunoaște duplicatele.
- Un singur worker; trimiterile sunt secvențiale, deci o arhivă lentă întârzie coada.
- Nu există întrerupător de circuit.
- Netestat: bucla periodică a worker-ului și un răspuns 4xx nerepetabil.
