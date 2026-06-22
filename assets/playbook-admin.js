const ADMIN_TOKEN_KEY = 'boots.playbooks.adminToken';
const MAX_UPLOAD_BYTES = 4_000_000;

const refs = {
  dialog: document.querySelector('#document-dialog'),
  form: document.querySelector('#document-form'),
  status: document.querySelector('#document-status'),
  file: document.querySelector('#document-file'),
  token: document.querySelector('#document-token'),
  title: document.querySelector('#document-title'),
  description: document.querySelector('#document-description'),
  section: document.querySelector('#added-documents-section'),
  grid: document.querySelector('#added-documents-grid'),
  search: document.querySelector('#search-input'),
};

let addedDocuments = [];

init();

async function init() {
  refs.token.value = localStorage.getItem(ADMIN_TOKEN_KEY) ?? '';
  bindEvents();
  await loadManifest();
}

function bindEvents() {
  document.querySelector('#open-document-dialog')?.addEventListener('click', openDialog);
  document.querySelector('#open-document-dialog-secondary')?.addEventListener('click', openDialog);
  document.querySelector('#close-document-dialog')?.addEventListener('click', closeDialog);
  document.querySelector('#clear-admin-token')?.addEventListener('click', clearToken);
  refs.form?.addEventListener('submit', submitDocument);
  refs.search?.addEventListener('input', filterAddedDocuments);

  refs.grid?.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-admin-action]');
    if (!button) return;

    const documentRecord = addedDocuments.find((document) => document.id === button.dataset.id);
    if (!documentRecord) return;

    if (button.dataset.adminAction === 'edit') await editDocument(documentRecord);
    if (button.dataset.adminAction === 'delete') await deleteDocument(documentRecord);
  });
}

async function loadManifest() {
  try {
    const response = await fetch('./playbooks/custom-manifest.json', { cache: 'no-store' });
    if (!response.ok) throw new Error(`Manifest unavailable: ${response.status}`);
    const manifest = await response.json();
    addedDocuments = Array.isArray(manifest.documents) ? manifest.documents : [];
    renderAddedDocuments();
  } catch {
    addedDocuments = [];
    renderAddedDocuments();
  }
}

function openDialog() {
  refs.form.reset();
  refs.token.value = localStorage.getItem(ADMIN_TOKEN_KEY) ?? '';
  setStatus('');
  refs.dialog.showModal();
  refs.title.focus();
}

function closeDialog() {
  refs.dialog.close();
}

function clearToken() {
  localStorage.removeItem(ADMIN_TOKEN_KEY);
  refs.token.value = '';
  setStatus('Admin token removed from this browser.');
}

async function submitDocument(event) {
  event.preventDefault();
  const file = refs.file.files?.[0];
  const token = refs.token.value.trim();

  try {
    if (!file) throw new Error('Choose a PDF or HTML file.');
    if (!token) throw new Error('Enter the admin token.');
    if (file.size > MAX_UPLOAD_BYTES) throw new Error('Files over 4 MB should be uploaded in GitHub directly.');

    setStatus('Reading file...');
    const contentBase64 = await fileToBase64(file);
    setStatus('Committing to GitHub...');

    const result = await apiRequest('POST', token, {
      title: refs.title.value,
      description: refs.description.value,
      fileName: file.name,
      contentBase64,
    });

    localStorage.setItem(ADMIN_TOKEN_KEY, token);
    addedDocuments = result.manifest.documents ?? [];
    renderAddedDocuments();
    setStatus('Document committed. Vercel will redeploy from main shortly.');
    refs.form.reset();
    refs.token.value = token;
  } catch (error) {
    setStatus(error.message, true);
  }
}

async function editDocument(documentRecord) {
  const token = await requireToken();
  if (!token) return;

  const title = window.prompt('Document title', documentRecord.title);
  if (title === null) return;
  const description = window.prompt('Document description', documentRecord.description ?? '');
  if (description === null) return;

  const result = await apiRequest('PATCH', token, {
    id: documentRecord.id,
    title,
    description,
  });
  addedDocuments = result.manifest.documents ?? [];
  renderAddedDocuments();
}

async function deleteDocument(documentRecord) {
  const token = await requireToken();
  if (!token) return;
  const confirmed = window.confirm(`Delete "${documentRecord.title}" from GitHub?`);
  if (!confirmed) return;

  const result = await apiRequest('DELETE', token, { id: documentRecord.id });
  addedDocuments = result.manifest.documents ?? [];
  renderAddedDocuments();
}

async function requireToken() {
  const existing = localStorage.getItem(ADMIN_TOKEN_KEY) ?? '';
  const token = existing || window.prompt('Admin token');
  if (!token) return '';
  localStorage.setItem(ADMIN_TOKEN_KEY, token);
  return token;
}

async function apiRequest(method, token, body) {
  const response = await fetch('./api/documents', {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || `Request failed: ${response.status}`);
  return payload;
}

function renderAddedDocuments() {
  refs.section.hidden = addedDocuments.length === 0;
  refs.grid.innerHTML = addedDocuments.map(renderDocumentCard).join('');
  filterAddedDocuments();
}

function renderDocumentCard(documentRecord) {
  const href = safeHref(documentRecord.href);
  const kind = String(documentRecord.kind ?? 'doc').toUpperCase();
  const title = escapeHtml(documentRecord.title);
  const description = escapeHtml(documentRecord.description || 'Added reference document.');
  return `
    <article class="playbook-card admin-document-card" data-title="${escapeAttr(`${documentRecord.title} ${documentRecord.description ?? ''} ${documentRecord.kind ?? ''}`)}">
      <div class="card-cover" style="background: linear-gradient(135deg, #1B2A4A 0%, #2E86AB 100%);">
        <div style="display:flex;align-items:center;justify-content:center;height:100%;flex-direction:column;gap:0.5rem;">
          <div style="color:white;font-size:1.8rem;font-weight:800;letter-spacing:0.02em;">${kind}</div>
          <div style="color:#D4A843;font-size:0.85rem;font-weight:600;">ADDED DOC</div>
        </div>
      </div>
      <div class="card-body">
        <div class="card-icon-row">
          <div class="card-icon" style="background:linear-gradient(135deg,#2E86AB,#1B2A4A);">${kind.slice(0, 1)}</div>
          <div class="card-title">${title}</div>
        </div>
        <div class="card-desc">${description}</div>
        <div class="card-meta">
          <div class="card-meta-item"><div class="card-meta-dot"></div> ${escapeHtml(formatBytes(documentRecord.size))}</div>
          <div class="card-meta-item"><div class="card-meta-dot"></div> ${escapeHtml(formatDate(documentRecord.updatedAt))}</div>
        </div>
        <div class="card-actions">
          <a href="${escapeAttr(href)}" target="_blank" rel="noreferrer">Open</a>
          <button type="button" data-admin-action="edit" data-id="${escapeAttr(documentRecord.id)}">Edit</button>
          <button type="button" class="danger" data-admin-action="delete" data-id="${escapeAttr(documentRecord.id)}">Delete</button>
        </div>
      </div>
    </article>
  `;
}

function filterAddedDocuments() {
  const query = refs.search?.value.toLowerCase().trim() ?? '';
  refs.grid.querySelectorAll('.admin-document-card').forEach((card) => {
    const text = `${card.dataset.title ?? ''} ${card.textContent ?? ''}`.toLowerCase();
    card.style.display = !query || text.includes(query) ? '' : 'none';
  });
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(new Error('File could not be read.'));
    reader.readAsDataURL(file);
  });
}

function safeHref(value) {
  const href = String(value ?? '');
  if (href.startsWith('./uploads/') || href.startsWith('uploads/')) return href;
  return '#';
}

function setStatus(message, isError = false) {
  refs.status.textContent = message;
  refs.status.classList.toggle('is-error', isError);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttr(value) {
  return escapeHtml(value).replace(/`/g, '&#96;');
}

function formatBytes(bytes) {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${Math.round(value / 1024)} KB`;
  return `${Math.round((value / 1024 / 1024) * 10) / 10} MB`;
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Draft';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}
