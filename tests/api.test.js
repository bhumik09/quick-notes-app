const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createApp } = require('../server');

describe('Notes REST API', () => {
  let tmpDir;
  let server;
  let baseUrl;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'quicknotes-test-'));
    const dataFilePath = path.join(tmpDir, 'notes.json');
    const app = createApp({ dataFilePath });

    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  afterEach(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (tmpDir) {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('serves the single-page frontend at GET /', async () => {
    const res = await fetch(`${baseUrl}/`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /Quick Notes/);
    assert.match(html, /server-error/);
  });

  it('supports /api/notes and /notes CRUD, validation, and 404 handling', async () => {
    // Initially empty
    let res = await fetch(`${baseUrl}/api/notes`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), []);

    // Reject empty note
    res = await fetch(`${baseUrl}/api/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: '   ' }),
    });
    assert.equal(res.status, 400);
    const emptyErr = await res.json();
    assert.equal(typeof emptyErr.error, 'string');

    // Reject > 500 chars
    res = await fetch(`${baseUrl}/api/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'x'.repeat(501) }),
    });
    assert.equal(res.status, 400);

    // Create first note via /notes
    res = await fetch(`${baseUrl}/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Sprint Plan',
        content: 'Finish REST API endpoints',
        tag: 'work',
        pinned: false,
      }),
    });
    assert.equal(res.status, 201);
    const first = await res.json();
    assert.ok(first.id);
    assert.equal(first.title, 'Sprint Plan');
    assert.equal(first.text, 'Finish REST API endpoints');

    // Create second note via /api/notes with { text }
    res = await fetch(`${baseUrl}/api/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: '  Buy milk  ' }),
    });
    assert.equal(res.status, 201);
    const second = await res.json();
    assert.equal(second.text, 'Buy milk');
    assert.equal(second.title, '');

    // Newest note is first in list
    res = await fetch(`${baseUrl}/api/notes`);
    const allNotes = await res.json();
    assert.equal(allNotes.length, 2);
    assert.equal(allNotes[0].id, second.id);

    // Update note via PUT /api/notes/:id
    res = await fetch(`${baseUrl}/api/notes/${first.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Sprint Plan v2',
        text: 'Completed endpoints and tests',
        tag: 'ideas',
        pinned: true,
      }),
    });
    assert.equal(res.status, 200);
    const updated = await res.json();
    assert.equal(updated.title, 'Sprint Plan v2');
    assert.equal(updated.text, 'Completed endpoints and tests');
    assert.equal(updated.pinned, true);

    // Delete single note returns 204
    res = await fetch(`${baseUrl}/api/notes/${first.id}`, { method: 'DELETE' });
    assert.equal(res.status, 204);

    // Deleting missing note returns 404
    res = await fetch(`${baseUrl}/api/notes/${first.id}`, { method: 'DELETE' });
    assert.equal(res.status, 404);

    // Unknown /api route returns JSON 404
    res = await fetch(`${baseUrl}/api/unknown-route`);
    assert.equal(res.status, 404);
    const notFoundJson = await res.json();
    assert.equal(typeof notFoundJson.error, 'string');
  });

  it('clears all notes via DELETE /notes with no id', async () => {
    await fetch(`${baseUrl}/api/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Note A' }),
    });
    await fetch(`${baseUrl}/api/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Note B' }),
    });

    const delRes = await fetch(`${baseUrl}/notes`, { method: 'DELETE' });
    assert.equal(delRes.status, 200);
    const delPayload = await delRes.json();
    assert.equal(delPayload.deletedCount, 2);

    const listRes = await fetch(`${baseUrl}/api/notes`);
    assert.deepEqual(await listRes.json(), []);
  });
});
