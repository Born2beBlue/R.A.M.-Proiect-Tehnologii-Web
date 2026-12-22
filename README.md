# Inspecții de teren offline

Proiect Tehnologii Web, pachete OFF și EXT. Inspectorii completează formulare fără rețea; coordonatorul le asignează și le verifică; inspecțiile aprobate se trimit la o arhivă simulată.

Stivă: JavaScript, Node.js LTS, Express, Sequelize, SQLite, React, Vite, IndexedDB (Dexie), service worker.

## Instalare și date demo
```bash
npm install
npm run seed -w server   # ATENȚIE: șterge și recreează baza locală
```
Setările sunt opționale: copiați `.env.example` în `server/.env`. Valori implicite: port 3000, `database.sqlite`, arhivă pe `http://localhost:4000` (`ARCHIVE_URL`). Clientul presupune API-ul pe portul 3000.

Conturi demo (parola `Demo-parola-2026`, numai pentru demonstrație): `coordonator@example.test`, `inspector1@example.test`, `inspector2@example.test`.

## Rulare
Dezvoltare, în terminale separate:
```bash
npm run dev:server
npm run dev:client
node server/src/simulator-main.js
```
Varianta compilată (necesară pentru offline):
```bash
npm run start -w server
npm run build
npm run preview -w client
```

## Teste
```bash
npm test
npm run coverage
npx playwright install chromium   # o singură dată
npm run e2e                        # cu serverul și preview oprite
```
Testul de încărcare și rezultatele: `docs/capacity.md`.

## Securitate
- Parole: hash scrypt cu salt. Token aleatoriu, expiră într-o oră; în bază se ține doar hash-ul.
- Rolul și proprietarul se verifică pe server; intrările se validează cu Joi; interogările trec prin Sequelize.
- Fără CORS: clientul și API-ul au aceeași origine prin proxy Vite. Fără cookie-uri: token Bearer.
- Erorile neașteptate nu expun detalii către client.
- Lipsește: limitarea încercărilor de login. Tokenul din IndexedDB este expus la XSS.

## Limite
`vite preview` servește doar pentru demonstrație locală, nu ca server de producție. Fotografiile opționale nu sunt implementate.

Documentație: `docs/`.
