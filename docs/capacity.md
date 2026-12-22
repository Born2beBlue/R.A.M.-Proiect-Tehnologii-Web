# Capacitate

## Obiectiv
p95 sub 500 ms și erori sub 1%.

## Scenariu
200 inspecții seed; 5, 20 și 50 utilizatori virtuali (k6), câte 1 minut, pauză de 1 s între cereri.
Aproximativ 70% citiri (lista paginată) și 30% sincronizări, fiecare utilizator virtual în altă inspecție.

## Mediu
AMD Ryzen 7 2700X, 16 GB DDR4, Windows. Proiectul și baza de date sunt pe un HDD SATA.
k6 și serverul rulează pe același calculator. Versiune Node.js: 26.13.1. Versiune k6: 2.4.0.

## Înainte: SQLite în modul implicit
| VU | cereri/s | p50 | p95 | erori | sub 500 ms |
|---|---|---|---|---|---|
| 5 | 4,77 | 5 ms | 166 ms | 0% | da |
| 20 | 15,58 | 180 ms | 846 ms | 0% | nu |
| 50 | 15,28 | 1,92 s | 4,29 s | 0% | nu |

Rulare separată la 20 VU: p95 `lista` 759 ms, `sync` 973 ms; CPU aproximativ 9-12%, RSS aproximativ 105 MB.

## După: SQLite în modul WAL
| VU | cereri/s | p50 | p95 | p95 lista | p95 sync | erori |
|---|---|---|---|---|---|---|
| 5 | 4,94 | 3 ms | 62 ms | 5 ms | 74 ms | 0% |
| 20 | 19,46 | 3 ms | 75 ms | 6 ms | 124 ms | 0% |
| 50 | 47,47 | 4 ms | 229 ms | 7 ms | 412 ms | 0% |

CPU și RSS cu WAL: DE COMPLETAT.

## Interpretare
- Fără WAL, debitul se oprește la aproximativ 15 cereri/s între 20 și 50 VU, iar latența crește. CPU-ul redus la 20 VU sugerează așteptare la disc, nu limită de procesor.
- Cu WAL, citirile nu mai așteaptă scrierile. La 50 VU debitul este de circa 3 ori mai mare și p95 scade de la 4,29 s la 229 ms.
- Cel mai mare nivel testat care respectă obiectivul: 50 VU. Punctul de saturație cu WAL nu a fost căutat.
- Blocajul probabil rămas: scrierile, executate pe rând. La 50 VU, p95 `sync` (412 ms) este aproape de limita de 500 ms.

## Limite
O singură rulare pe nivel, de 1 minut. Un singur cont de inspector, autentificare în afara sarcinii.
Rezultatele sunt valabile pentru acest calculator și disc.
