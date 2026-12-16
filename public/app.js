const state = {
  notes: [],
  activeTag: 'all',
  searchQuery: '',
  serverUnreachable: false,
  serverErrorMessage: '',
};

const els = {
  noteForm: document.getElementById('note-form'),
  noteTitle: document.getElementById('note-title'),
  noteContent: document.getElementById('note-content'),
  charCount: document.getElementById('char-count'),
  notePinned: document.getElementById('note-pinned'),
  saveBtn: document.getElementById('save-btn'),
  notesGrid: document.getElementById('notes-grid'),
  notesCount: document.getElementById('notes-count'),
  serverError: document.getElementById('server-error'),
  serverErrorMessage: document.getElementById('server-error-message'),
  retryBtn: document.getElementById('retry-btn'),
  emptyState: document.getElementById('empty-state'),
  emptyTitle: document.getElementById('empty-title'),
  emptyDescription: document.getElementById('empty-description'),
  filterPills: document.getElementById('filter-pills'),
  searchInput: document.getElementById('search-input'),
  clearAllBtn: document.getElementById('clear-all-btn'),
  editModal: document.getElementById('edit-modal'),
  editForm: document.getElementById('edit-form'),
  editId: document.getElementById('edit-id'),
  editTitle: document.getElementById('edit-title'),
  editContent: document.getElementById('edit-content'),
  editTag: document.getElementById('edit-tag'),
  editPinned: document.getElementById('edit-pinned'),
  closeModalBtn: document.getElementById('close-modal-btn'),
  cancelEditBtn: document.getElementById('cancel-edit-btn'),
  updateBtn: document.getElementById('update-btn'),
  toast: document.getElementById('toast'),
};

let toastTimer = null;

function showToast(message, isError = false) {
  clearTimeout(toastTimer);
  els.toast.textContent = message;
  els.toast.classList.toggle('is-error', isError);
  els.toast.hidden = false;
  toastTimer = setTimeout(() => {
    els.toast.hidden = true;
  }, 2600);
}

function showServerError(message) {
  state.serverUnreachable = true;
  state.serverErrorMessage =
    message ||
    'The backend API is currently unavailable. Make sure the server is running and try again.';
  els.serverErrorMessage.textContent = state.serverErrorMessage;
  els.serverError.hidden = false;
  if (state.notes.length === 0) {
    els.emptyState.hidden = true;
    els.notesCount.textContent = 'Server unavailable';
  }
}

function hideServerError() {
  state.serverUnreachable = false;
  state.serverErrorMessage = '';
  els.serverError.hidden = true;
}

async function apiRequest(url, options = {}) {
  if (window.location.protocol === 'file:') {
    const fileErr = new Error(
      'This page was opened directly as a file. Start the server with "npm start" and open http://localhost:3000.'
    );
    fileErr.isUnreachable = true;
    throw fileErr;
  }

  let response;
  try {
    response = await fetch(url, {
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
      ...options,
    });
  } catch {
    const networkErr = new Error(
      'Cannot reach the notes server. Check that the server is running and try again.'
    );
    networkErr.isUnreachable = true;
    throw networkErr;
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(payload.error || `Request failed (${response.status})`);
    if (response.status >= 500) {
      err.isUnreachable = true;
    }
    throw err;
  }

  hideServerError();
  return payload;
}

function formatDate(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getFilteredNotes() {
  return state.notes.filter((note) => {
    const matchesTag = state.activeTag === 'all' || note.tag === state.activeTag;
    if (!matchesTag) return false;

    if (!state.searchQuery.trim()) return true;
    const needle = state.searchQuery.trim().toLowerCase();
    return (
      (note.title || '').toLowerCase().includes(needle) ||
      (note.text || note.content || '').toLowerCase().includes(needle)
    );
  });
}

function createNoteCard(note) {
  const card = document.createElement('article');
  card.className = `note-card${note.pinned ? ' is-pinned' : ''}`;
  card.dataset.id = note.id;

  const top = document.createElement('div');
  top.className = 'note-card-top';

  const badge = document.createElement('span');
  badge.className = `tag-badge tag-${note.tag || 'general'}`;
  badge.textContent = note.tag || 'general';
  top.appendChild(badge);

  if (note.pinned) {
    const pinBadge = document.createElement('span');
    pinBadge.className = 'pin-indicator';
    pinBadge.textContent = 'Pinned';
    top.appendChild(pinBadge);
  }

  let title = null;
  if (note.title && note.title.trim()) {
    title = document.createElement('h3');
    title.className = 'note-title';
    title.textContent = note.title;
  }

  const body = document.createElement('p');
  body.className = 'note-body';
  body.textContent = note.text ?? note.content ?? '';

  const footer = document.createElement('div');
  footer.className = 'note-footer';

  const date = document.createElement('span');
  date.className = 'note-date';
  date.textContent = formatDate(note.updatedAt || note.createdAt);

  const actions = document.createElement('div');
  actions.className = 'note-actions';

  const pinBtn = document.createElement('button');
  pinBtn.type = 'button';
  pinBtn.className = `icon-btn${note.pinned ? ' active' : ''}`;
  pinBtn.title = note.pinned ? 'Unpin note' : 'Pin note';
  pinBtn.setAttribute('aria-label', pinBtn.title);
  pinBtn.textContent = '★';
  pinBtn.addEventListener('click', () => handleTogglePin(note));

  const editBtn = document.createElement('button');
  editBtn.type = 'button';
  editBtn.className = 'icon-btn';
  editBtn.title = 'Edit note';
  editBtn.setAttribute('aria-label', 'Edit note');
  editBtn.textContent = '✎';
  editBtn.addEventListener('click', () => openEditModal(note));

  const deleteBtn = document.createElement('button');
  deleteBtn.type = 'button';
  deleteBtn.className = 'icon-btn delete';
  deleteBtn.title = 'Delete note';
  deleteBtn.setAttribute('aria-label', 'Delete note');
  deleteBtn.textContent = '🗑';
  deleteBtn.addEventListener('click', () => handleDeleteNote(note.id));

  actions.append(pinBtn, editBtn, deleteBtn);
  footer.append(date, actions);

  if (title) {
    card.append(top, title, body, footer);
  } else {
    card.append(top, body, footer);
  }
  return card;
}

function renderNotes() {
  const filtered = getFilteredNotes();
  els.notesGrid.innerHTML = '';

  els.clearAllBtn.hidden = state.notes.length === 0;
  els.notesCount.textContent = `${filtered.length} ${filtered.length === 1 ? 'note' : 'notes'}`;

  if (filtered.length === 0) {
    if (state.serverUnreachable && state.notes.length === 0) {
      els.emptyState.hidden = true;
      els.notesCount.textContent = 'Server unavailable';
      return;
    }

    els.emptyState.hidden = false;
    if (state.notes.length > 0) {
      els.emptyTitle.textContent = 'No matching notes';
      els.emptyDescription.textContent = 'Try clearing your search query or switching category filters.';
    } else {
      els.emptyTitle.textContent = 'No notes yet';
      els.emptyDescription.textContent = 'Create your first note above and it will appear here right away.';
    }
    return;
  }

  els.emptyState.hidden = true;
  const fragment = document.createDocumentFragment();
  filtered.forEach((note) => {
    fragment.appendChild(createNoteCard(note));
  });
  els.notesGrid.appendChild(fragment);
}

async function loadNotes() {
  try {
    const notes = await apiRequest('/api/notes');
    state.notes = Array.isArray(notes) ? notes : [];
    renderNotes();
  } catch (err) {
    if (err.isUnreachable) {
      showServerError(err.message);
      renderNotes();
    } else {
      els.notesCount.textContent = 'Could not load notes';
      showToast(err.message, true);
    }
  }
}

async function handleCreateNote(event) {
  event.preventDefault();

  const title = els.noteTitle.value.trim();
  const text = els.noteContent.value.trim();
  const selectedTag = els.noteForm.querySelector('input[name="tag"]:checked');
  const tag = selectedTag ? selectedTag.value : 'general';
  const pinned = els.notePinned.checked;

  if (!title && !text) {
    showToast('Please enter a title or note text.', true);
    els.noteContent.focus();
    return;
  }

  els.saveBtn.disabled = true;
  els.saveBtn.textContent = 'Saving...';

  try {
    await apiRequest('/api/notes', {
      method: 'POST',
      body: JSON.stringify({ title, text, content: text, tag, pinned }),
    });
    els.noteForm.reset();
    els.charCount.textContent = '0 / 500';
    await loadNotes();
    showToast('Note saved');
  } catch (err) {
    if (err.isUnreachable) showServerError(err.message);
    showToast(err.message, true);
  } finally {
    els.saveBtn.disabled = false;
    els.saveBtn.textContent = 'Save Note';
  }
}

async function handleDeleteNote(id) {
  try {
    await apiRequest(`/api/notes/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    state.notes = state.notes.filter((note) => note.id !== id);
    renderNotes();
    showToast('Note deleted');
  } catch (err) {
    if (err.isUnreachable) showServerError(err.message);
    showToast(err.message, true);
  }
}

async function handleClearAll() {
  if (state.notes.length === 0) return;
  const confirmed = window.confirm(`Delete all ${state.notes.length} notes? This cannot be undone.`);
  if (!confirmed) return;

  try {
    await apiRequest('/api/notes', { method: 'DELETE' });
    state.notes = [];
    renderNotes();
    showToast('All notes cleared');
  } catch (err) {
    if (err.isUnreachable) showServerError(err.message);
    showToast(err.message, true);
  }
}

async function handleTogglePin(note) {
  try {
    await apiRequest(`/api/notes/${encodeURIComponent(note.id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ pinned: !note.pinned }),
    });
    await loadNotes();
    showToast(note.pinned ? 'Note unpinned' : 'Note pinned');
  } catch (err) {
    if (err.isUnreachable) showServerError(err.message);
    showToast(err.message, true);
  }
}

function openEditModal(note) {
  els.editId.value = note.id;
  els.editTitle.value = note.title || '';
  els.editContent.value = note.text ?? note.content ?? '';
  els.editTag.value = note.tag || 'general';
  els.editPinned.checked = Boolean(note.pinned);
  els.editModal.hidden = false;
  els.editTitle.focus();
}

function closeEditModal() {
  els.editModal.hidden = true;
  els.editForm.reset();
}

async function handleUpdateNote(event) {
  event.preventDefault();
  const id = els.editId.value;
  const title = els.editTitle.value.trim();
  const text = els.editContent.value.trim();

  if (!title && !text) {
    showToast('Please enter a title or note text.', true);
    els.editContent.focus();
    return;
  }

  els.updateBtn.disabled = true;
  els.updateBtn.textContent = 'Saving...';

  try {
    await apiRequest(`/api/notes/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify({
        title,
        text,
        content: text,
        tag: els.editTag.value,
        pinned: els.editPinned.checked,
      }),
    });
    closeEditModal();
    await loadNotes();
    showToast('Note updated');
  } catch (err) {
    if (err.isUnreachable) showServerError(err.message);
    showToast(err.message, true);
  } finally {
    els.updateBtn.disabled = false;
    els.updateBtn.textContent = 'Save Changes';
  }
}

function bindEvents() {
  els.retryBtn.addEventListener('click', loadNotes);
  els.noteForm.addEventListener('submit', handleCreateNote);
  els.noteContent.addEventListener('input', () => {
    els.charCount.textContent = `${els.noteContent.value.length} / 500`;
  });
  els.noteContent.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      els.noteForm.requestSubmit();
    }
  });

  els.filterPills.addEventListener('click', (event) => {
    const pill = event.target.closest('.pill');
    if (!pill) return;

    state.activeTag = pill.dataset.tag || 'all';
    els.filterPills.querySelectorAll('.pill').forEach((btn) => {
      const isSelected = btn === pill;
      btn.classList.toggle('active', isSelected);
      btn.setAttribute('aria-selected', String(isSelected));
    });
    renderNotes();
  });

  els.searchInput.addEventListener('input', (event) => {
    state.searchQuery = event.target.value;
    renderNotes();
  });

  els.clearAllBtn.addEventListener('click', handleClearAll);
  els.editForm.addEventListener('submit', handleUpdateNote);
  els.closeModalBtn.addEventListener('click', closeEditModal);
  els.cancelEditBtn.addEventListener('click', closeEditModal);

  els.editModal.addEventListener('click', (event) => {
    if (event.target === els.editModal) {
      closeEditModal();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !els.editModal.hidden) {
      closeEditModal();
    }
  });
}

bindEvents();
loadNotes();
