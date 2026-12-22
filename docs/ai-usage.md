# Utilizarea AI

## Instrumente
Claude (Anthropic), în interfața de chat. A propus arhitectura și a generat cea mai mare parte a codului, testelor și documentelor. Echipa a ales tema și direcția pe baza cerințelor, s-a documentat, a integrat fișierele în repo, a rulat testele și măsurătorile și a raportat problemele apărute.

## Caz 1: dependențe (student: Cătălin Remus Antonio)
- Cerință: instalarea scheletului fără probleme.
- Problemă: după `npm install` au apărut avertismente; `npm audit fix --force` a coborât Sequelize la 3.30.0 și a adăugat vulnerabilități.
- Intervenția agentului: a identificat cauza și a propus reinstalarea versiunii 6.37.8. Avertismentele inițiale veneau din dependențele scheletului generat de el.
- Verificare: `npm test` rulat local, toate testele de atunci au trecut.
- Rezultat: versiunea corectă; 3 avertismente rămase, documentate în `testing.md`.
- Ce am învățat: DE COMPLETAT.

## Caz 2: performanță (student: Ceaușescu Mihnea)
- Cerință: p95 sub 500 ms la trei niveluri de încărcare.
- Problemă: fără WAL, p95 a fost 846 ms la 20 de utilizatori și 4,29 s la 50.
- Intervenția agentului: a propus ipoteza blocării la scriere în SQLite, măsurare separată pe citiri și scrieri și modul WAL.
- Verificare: teste k6 rulate local înainte și după, apoi `npm test` și `npm run e2e`.
- Rezultat: p95 75 ms la 20 și 229 ms la 50, fără erori (`capacity.md`).
- Ce am învățat: DE COMPLETAT.

## Alte verificări
În timpul generării, testele rulate de agent au găsit o trimitere blocată în starea `SENDING`; agentul a corectat-o (ADR 002).
