const express = require('express');
const path = require('node:path');
const { createNotesStore } = require('./notesStore');

const ROOT_DIR = path.join(__dirname, '..');
const DEFAULT_DATA_PATH = path.join(ROOT_DIR, 'data', 'notes.json');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

/**
 * Builds and configures the Express application.
 * @param {{ dataFilePath?: string }} [options]
 */
function createApp(options = {}) {
  const { dataFilePath = DEFAULT_DATA_PATH } = options;
  const app = express();
  const store = createNotesStore(dataFilePath);

  app.use(express.json({ limit: '100kb' }));
  app.use(express.static(PUBLIC_DIR));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  function createNotesRouter() {
    const router = express.Router();

    // GET - List all notes (supports optional ?q=search&tag=category)
    router.get('/', async (req, res, next) => {
      try {
        const notes = await store.getAll({
          q: typeof req.query.q === 'string' ? req.query.q : undefined,
          tag: typeof req.query.tag === 'string' ? req.query.tag : undefined,
        });
        res.json(notes);
      } catch (err) {
        next(err);
      }
    });

    // POST - Create a new note
    router.post('/', async (req, res, next) => {
      try {
        const body = req.body && typeof req.body === 'object' ? req.body : {};
        const note = await store.create({
          title: body.title,
          text: body.text,
          content: body.content ?? body.body,
          tag: body.tag,
          pinned: body.pinned,
        });
        res.status(201).json(note);
      } catch (err) {
        next(err);
      }
    });

    // PUT & PATCH /:id - Update an existing note
    async function handleUpdate(req, res, next) {
      try {
        const body = req.body && typeof req.body === 'object' ? req.body : {};
        const updated = await store.update(req.params.id, {
          title: body.title,
          text: body.text,
          content: body.content ?? body.body,
          tag: body.tag,
          pinned: body.pinned,
        });
        if (!updated) {
          return res.status(404).json({ error: 'Note not found.' });
        }
        return res.json(updated);
      } catch (err) {
        return next(err);
      }
    }

    router.put('/:id', handleUpdate);
    router.patch('/:id', handleUpdate);

    // DELETE /:id - Delete one note (204 No Content)
    router.delete('/:id', async (req, res, next) => {
      try {
        const deleted = await store.remove(req.params.id);
        if (!deleted) {
          return res.status(404).json({ error: 'Note not found.' });
        }
        return res.status(204).end();
      } catch (err) {
        return next(err);
      }
    });

    // DELETE / - Delete by ?id= or body.id, or clear all notes
    router.delete('/', async (req, res, next) => {
      try {
        const targetId =
          (typeof req.query.id === 'string' && req.query.id.trim()) ||
          (req.body && typeof req.body.id === 'string' && req.body.id.trim()) ||
          null;

        if (targetId) {
          const deleted = await store.remove(targetId);
          if (!deleted) {
            return res.status(404).json({ error: 'Note not found.' });
          }
          return res.status(204).end();
        }

        const deletedCount = await store.removeAll();
        return res.json({ message: 'All notes deleted.', deletedCount });
      } catch (err) {
        return next(err);
      }
    });

    return router;
  }

  const notesRouter = createNotesRouter();
  app.use('/api/notes', notesRouter);
  app.use('/notes', notesRouter);

  // Unknown /api routes return JSON 404
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'There is no API route at this address.' });
  });

  // JSON error handler (including malformed JSON bodies)
  app.use((err, _req, res, _next) => {
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
      return res.status(400).json({ error: 'Invalid JSON payload.' });
    }
    const status = err.status || err.statusCode || 500;
    if (status >= 500) console.error(err);
    return res.status(status).json({
      error: status >= 500 ? 'Something went wrong on the server.' : err.message,
    });
  });

  return app;
}

if (require.main === module) {
  const PORT = Number(process.env.PORT) || 3000;
  const app = createApp();
  app.listen(PORT, () => {
    console.log(`Quick Notes server running at http://localhost:${PORT}`);
  });
}

module.exports = { createApp };
