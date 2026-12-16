const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

const ALLOWED_TAGS = new Set(['general', 'work', 'personal', 'ideas']);
const MAX_TEXT_LENGTH = 500;

/**
 * Normalizes and validates a note tag.
 * @param {unknown} tag
 * @returns {string}
 */
function normalizeTag(tag) {
  if (typeof tag !== 'string') return 'general';
  const cleaned = tag.trim().toLowerCase();
  return ALLOWED_TAGS.has(cleaned) ? cleaned : 'general';
}

/**
 * Sorts notes with pinned notes first, then newest createdAt/updatedAt first.
 * @param {Array<object>} notes
 * @returns {Array<object>}
 */
function sortNotes(notes) {
  return [...notes].sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) {
      return a.pinned ? -1 : 1;
    }
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

/**
 * Creates a file-backed JSON store for notes with serialized writes.
 * @param {string} filePath
 */
function createNotesStore(filePath) {
  let writeQueue = Promise.resolve();

  async function ensureFile() {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    try {
      await fs.access(filePath);
    } catch {
      await fs.writeFile(filePath, '[]', 'utf8');
    }
  }

  async function readRaw() {
    await ensureFile();
    const raw = await fs.readFile(filePath, 'utf8');
    if (!raw.trim()) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  }

  function enqueueWrite(task) {
    const next = writeQueue.then(task, task);
    writeQueue = next.catch(() => {});
    return next;
  }

  async function writeRaw(notes) {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, JSON.stringify(notes, null, 2), 'utf8');
  }

  function buildError(message, statusCode = 400) {
    const err = new Error(message);
    err.statusCode = statusCode;
    return err;
  }

  return {
    async getAll({ q, tag } = {}) {
      let notes = await readRaw();
      if (tag && tag !== 'all') {
        const targetTag = tag.trim().toLowerCase();
        notes = notes.filter((note) => (note.tag || 'general').toLowerCase() === targetTag);
      }
      if (q && q.trim()) {
        const needle = q.trim().toLowerCase();
        notes = notes.filter(
          (note) =>
            (note.title || '').toLowerCase().includes(needle) ||
            (note.text || note.content || '').toLowerCase().includes(needle)
        );
      }
      return sortNotes(notes);
    },

    async create({ title, text, content, tag, pinned = false }) {
      if (text !== undefined && typeof text !== 'string') {
        throw buildError('Note text must be a string.', 400);
      }
      if (content !== undefined && typeof content !== 'string') {
        throw buildError('Note content must be a string.', 400);
      }
      if (title !== undefined && typeof title !== 'string') {
        throw buildError('Note title must be a string.', 400);
      }

      const rawTitle = typeof title === 'string' ? title.trim() : '';
      const rawBody = typeof text === 'string' ? text.trim() : typeof content === 'string' ? content.trim() : '';

      if (!rawTitle && !rawBody) {
        throw buildError('Note text cannot be empty.', 400);
      }

      const primaryText = rawBody || rawTitle;
      if (primaryText.length > MAX_TEXT_LENGTH) {
        throw buildError(`Note text cannot exceed ${MAX_TEXT_LENGTH} characters.`, 400);
      }
      if (rawTitle.length > 120) {
        throw buildError('Note title cannot exceed 120 characters.', 400);
      }

      return enqueueWrite(async () => {
        const notes = await readRaw();
        const now = new Date().toISOString();
        const note = {
          id: crypto.randomUUID(),
          title: rawTitle,
          text: primaryText,
          content: primaryText,
          tag: normalizeTag(tag),
          pinned: Boolean(pinned),
          createdAt: now,
          updatedAt: now,
        };
        notes.push(note);
        await writeRaw(notes);
        return note;
      });
    },

    async update(id, updates) {
      return enqueueWrite(async () => {
        const notes = await readRaw();
        const index = notes.findIndex((note) => String(note.id) === String(id));
        if (index === -1) return null;

        const existing = notes[index];
        const nextTitle =
          updates.title !== undefined ? String(updates.title).trim() : existing.title || '';
        const incomingBody =
          updates.text !== undefined
            ? updates.text
            : updates.content !== undefined
              ? updates.content
              : undefined;
        const nextBody =
          incomingBody !== undefined
            ? String(incomingBody).trim()
            : existing.text || existing.content || '';

        if (!nextTitle && !nextBody) {
          throw buildError('Note text cannot be empty.', 400);
        }

        const primaryText = nextBody || nextTitle;
        if (primaryText.length > MAX_TEXT_LENGTH) {
          throw buildError(`Note text cannot exceed ${MAX_TEXT_LENGTH} characters.`, 400);
        }

        const updated = {
          ...existing,
          title: nextTitle,
          text: primaryText,
          content: primaryText,
          tag: updates.tag !== undefined ? normalizeTag(updates.tag) : existing.tag,
          pinned: updates.pinned !== undefined ? Boolean(updates.pinned) : Boolean(existing.pinned),
          updatedAt: new Date().toISOString(),
        };

        notes[index] = updated;
        await writeRaw(notes);
        return updated;
      });
    },

    async remove(id) {
      return enqueueWrite(async () => {
        const notes = await readRaw();
        const index = notes.findIndex((note) => String(note.id) === String(id));
        if (index === -1) return null;
        const [deleted] = notes.splice(index, 1);
        await writeRaw(notes);
        return deleted;
      });
    },

    async removeAll() {
      return enqueueWrite(async () => {
        const notes = await readRaw();
        const count = notes.length;
        await writeRaw([]);
        return count;
      });
    },
  };
}

module.exports = {
  ALLOWED_TAGS,
  MAX_TEXT_LENGTH,
  createNotesStore,
};
