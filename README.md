# Quick Notes

Live app: `<replace-with-your-deployed-url>` (e.g. `https://your-notes.onrender.com`)

## What it does

Add, list, search, edit, pin, and delete notes asynchronously with `fetch()` and local JSON persistence (`data/notes.json`), without reloading the page.

- Enforces a 500-character limit and trims whitespace
- Renders notes safely as plain text (`textContent`)
- Displays an inline connection-error banner with a **Retry** button when the server cannot be reached
- Responsive layout for desktop and mobile screens

## Project structure

- `server/` — Express backend (`server/index.js`) and JSON store (`server/notesStore.js`)
- `public/` — Single-page HTML/CSS/JS frontend (`index.html`, `styles.css`, `app.js`)
- `tests/` — Automated Node test suite (`tests/api.test.js`)
- `check-api.mjs` — External API contract checker (`npm run check`)

## API

```text
GET    /api/notes       list all notes (newest first; /notes alias also supported)
POST   /api/notes       body: { "text": "Buy milk" } (or { "title", "content", "tag", "pinned" })
PUT    /api/notes/:id   update a note
PATCH  /api/notes/:id   partially update a note
DELETE /api/notes/:id   delete one note (204)
DELETE /notes           clear all notes (or delete by ?id= / body.id)
GET    /health          server health check
```

Every error returns JSON: `{ "error": "..." }`.

## Run it on your computer

```bash
npm install
npm start
```

Then open `http://localhost:3000` in your browser.

## Check and test

```bash
npm test
```

With the server running in another terminal, you can also run the API checker:

```bash
npm run check
```
