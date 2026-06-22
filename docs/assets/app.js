import {
  buildCitation,
  filterDocuments,
  formatBytes,
  formatDate,
  safeRelativeUrl,
  uniqueTags,
} from './search.mjs';
import { renderMarkdown } from './markdown-renderer.mjs';

const state = {
  payload: null,
  documents: [],
  screen: 'library',
  query: '',
  folder: 'all',
  kind: 'all',
  tag: 'all',
  selectedId: '',
  starred: new Set(readStoredList('boots.library.starred')),
  renderToken: 0,
};

let mermaidApiPromise = null;

const refs = {
  app: document.querySelector('#app'),
  main: document.querySelector('#main'),
  sidebar: document.querySelector('#sidebar'),
  reader: document.querySelector('#reader'),
  search: document.querySelector('#globalSearch'),
};

init();

async function init() {
  bindEvents();

  try {
    const response = await fetch('./data/library-index.json');
    if (!response.ok) throw new Error(`Index request failed: ${response.status}`);
    state.payload = await response.json();
    state.documents = state.payload.documents.map((document) => ({
      ...document,
      starred: state.starred.has(document.id),
    }));
    document.title = `${state.payload.config.brand.name} — ${state.payload.config.brand.product}`;
    refs.app.classList.remove('is-loading');
    render();
  } catch (error) {
    refs.app.classList.remove('is-loading');
    refs.main.innerHTML = `
      <section class="empty-state">
        <h1>Library index unavailable</h1>
        <p>${escapeHtml(error.message)}</p>
        <code>node knowledge-site/scripts/build-library-index.mjs</code>
      </section>
    `;
  }
}

function bindEvents() {
  refs.search.addEventListener('input', (event) => {
    state.query = event.target.value;
    render();
  });

  document.addEventListener('keydown', (event) => {
    const openTarget = event.target.closest?.('[data-action="open-doc"]');
    if (openTarget && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      openDocument(openTarget.dataset.id);
      return;
    }

    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      refs.search.focus();
      refs.search.select();
    }

    if (event.key === 'Escape') {
      state.selectedId = '';
      renderReader();
    }
  });

  document.addEventListener('click', async (event) => {
    const action = event.target.closest('[data-action]');
    if (!action) return;

    const actionName = action.dataset.action;
    if (actionName === 'screen') {
      setScreen(action.dataset.screen);
    }

    if (actionName === 'folder') {
      state.folder = action.dataset.folder ?? 'all';
      state.screen = 'library';
      render();
    }

    if (actionName === 'kind') {
      state.kind = action.dataset.kind ?? 'all';
      render();
    }

    if (actionName === 'tag') {
      state.tag = action.dataset.tag ?? 'all';
      render();
    }

    if (actionName === 'clear-filters') {
      state.query = '';
      state.folder = 'all';
      state.kind = 'all';
      state.tag = 'all';
      refs.search.value = '';
      render();
    }

    if (actionName === 'open-doc') {
      await openDocument(action.dataset.id);
    }

    if (actionName === 'close-reader') {
      state.selectedId = '';
      renderReader();
    }

    if (actionName === 'copy-citation') {
      await copyCitation(action.dataset.id);
    }

    if (actionName === 'star') {
      toggleStar(action.dataset.id);
    }

    if (actionName === 'theme') {
      applyTheme(action.dataset.theme);
    }
  });
}

function setScreen(screen) {
  state.screen = screen;
  render();
}

function render() {
  renderSidebar();
  renderMain();
  renderReader();
}

function currentDocuments() {
  return filterDocuments(state.documents, {
    query: state.query,
    folder: state.folder,
    kind: state.kind,
    tag: state.tag,
  });
}

function renderSidebar() {
  const config = state.payload.config;
  const folders = state.payload.stats.folders;
  const formats = state.payload.stats.formats;
  const tags = uniqueTags(state.documents).slice(0, 18);

  refs.sidebar.innerHTML = `
    <div class="sidebar-section">
      <p class="eyebrow">Workspace</p>
      <button class="nav-row ${state.screen === 'library' ? 'is-active' : ''}" data-action="screen" data-screen="library">
        <span class="nav-icon">⌂</span><span>Library</span><strong>${state.documents.length}</strong>
      </button>
      <button class="nav-row ${state.screen === 'collections' ? 'is-active' : ''}" data-action="screen" data-screen="collections">
        <span class="nav-icon">◇</span><span>Collections</span><strong>${config.collections.length}</strong>
      </button>
      <button class="nav-row ${state.screen === 'studio' ? 'is-active' : ''}" data-action="screen" data-screen="studio">
        <span class="nav-icon">⌘</span><span>Site Studio</span>
      </button>
    </div>

    <div class="sidebar-section">
      <div class="sidebar-heading">
        <p class="eyebrow">Folders</p>
        <button class="text-button" data-action="folder" data-folder="all">All</button>
      </div>
      <div class="folder-list">
        ${folders
          .map(
            (folder) => `
              <button class="folder-row ${state.folder === folder.name ? 'is-active' : ''}" data-action="folder" data-folder="${escapeAttr(folder.name)}">
                <span class="folder-dot" style="--dot:${folderColor(folder.name)}"></span>
                <span>${escapeHtml(folder.name)}</span>
                <strong>${folder.count}</strong>
              </button>
            `,
          )
          .join('')}
      </div>
    </div>

    <div class="sidebar-section">
      <p class="eyebrow">Formats</p>
      <div class="chip-list">
        <button class="chip ${state.kind === 'all' ? 'is-active' : ''}" data-action="kind" data-kind="all">All</button>
        ${formats
          .map(
            (format) => `
              <button class="chip ${state.kind === format.kind ? 'is-active' : ''}" data-action="kind" data-kind="${escapeAttr(format.kind)}">
                ${escapeHtml(format.kind)} <span>${format.count}</span>
              </button>
            `,
          )
          .join('')}
      </div>
    </div>

    <div class="sidebar-section">
      <p class="eyebrow">Tags</p>
      <div class="chip-list">
        <button class="chip ${state.tag === 'all' ? 'is-active' : ''}" data-action="tag" data-tag="all">All</button>
        ${tags
          .map(
            (tag) => `
              <button class="chip ${state.tag === tag.name ? 'is-active' : ''}" data-action="tag" data-tag="${escapeAttr(tag.name)}">
                ${escapeHtml(tag.name)} <span>${tag.count}</span>
              </button>
            `,
          )
          .join('')}
      </div>
    </div>
  `;
}

function renderMain() {
  if (state.screen === 'collections') {
    renderCollections();
    return;
  }

  if (state.screen === 'studio') {
    renderStudio();
    return;
  }

  renderLibrary();
}

function renderLibrary() {
  const config = state.payload.config;
  const docs = currentDocuments();
  const folders = state.payload.stats.folders;
  const featuredFolders = config.library.featuredFolders
    .map((folderName) => folders.find((folder) => folder.name === folderName))
    .filter(Boolean);
  const stats = state.payload.stats;
  const recent = [...state.documents]
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 8);
  const hasActiveFilters = Boolean(state.query.trim() || state.folder !== 'all' || state.kind !== 'all' || state.tag !== 'all');
  const visibleDocuments = docs.length ? docs : hasActiveFilters ? [] : recent;

  refs.main.innerHTML = `
    <section class="hero-band">
      <div>
        <p class="eyebrow">Library</p>
        <h1>Your CAIT knowledge brain.</h1>
        <p>${stats.totalDocuments} indexed sources · ${folders.length} folders · ${stats.totalWords.toLocaleString()} searchable words</p>
      </div>
      <div class="hero-actions">
        <button class="secondary-button" data-action="clear-filters">Reset</button>
        <a class="primary-button" href="./site.config.json" target="_blank" rel="noreferrer">Edit Config</a>
      </div>
    </section>

    <section class="metrics-grid" aria-label="Library metrics">
      ${metricCard('Sources', stats.totalDocuments)}
      ${metricCard('Folders', folders.length)}
      ${metricCard('Markdown', kindCount('markdown'))}
      ${metricCard('PDFs', kindCount('pdf'))}
    </section>

    <section class="section-block">
      <div class="section-header">
        <h2>Folders</h2>
        <span>${featuredFolders.length} featured</span>
      </div>
      <div class="folder-grid">
        ${featuredFolders.map(renderFolderTile).join('')}
      </div>
    </section>

    <section class="section-block">
      <div class="section-header">
        <h2>${state.query || state.folder !== 'all' || state.kind !== 'all' || state.tag !== 'all' ? 'Results' : 'Pinned & recent'}</h2>
        <span>${docs.length} shown</span>
      </div>
      <div class="document-grid">
        ${visibleDocuments.slice(0, 72).map(renderDocumentCard).join('')}
      </div>
      ${visibleDocuments.length ? '' : '<div class="empty-state compact"><h3>No matches</h3><p>Try a broader term or reset filters.</p></div>'}
    </section>
  `;
}

function renderCollections() {
  const collections = state.payload.config.collections;
  refs.main.innerHTML = `
    <section class="hero-band">
      <div>
        <p class="eyebrow">Collections</p>
        <h1>Rooms for every call.</h1>
        <p>Investor, pilot, builder, and security views backed by the same source library.</p>
      </div>
    </section>
    <section class="collection-grid">
      ${collections.map(renderCollection).join('')}
    </section>
  `;
}

function renderStudio() {
  const config = state.payload.config;
  refs.main.innerHTML = `
    <section class="hero-band">
      <div>
        <p class="eyebrow">Site Studio</p>
        <h1>Repository-controlled knowledge site.</h1>
        <p>${escapeHtml(config.brand.owner ?? config.library.owner)} · generated ${formatDate(state.payload.generatedAt)}</p>
      </div>
      <div class="hero-actions">
        <a class="secondary-button" href="./assets/styles.css" target="_blank" rel="noreferrer">Open CSS</a>
        <a class="primary-button" href="./site.config.json" target="_blank" rel="noreferrer">Open Config</a>
      </div>
    </section>

    <section class="studio-grid">
      <article class="studio-panel">
        <p class="eyebrow">Brand</p>
        <h2>${escapeHtml(config.brand.name)}</h2>
        <p>${escapeHtml(config.brand.product)}</p>
        <div class="swatch-row">
          <button class="swatch" style="--swatch:#182848" data-action="theme" data-theme="navy" aria-label="Navy theme"></button>
          <button class="swatch" style="--swatch:#0F766E" data-action="theme" data-theme="teal" aria-label="Teal theme"></button>
          <button class="swatch" style="--swatch:#4C1D95" data-action="theme" data-theme="violet" aria-label="Violet theme"></button>
          <button class="swatch" style="--swatch:#7C2D12" data-action="theme" data-theme="copper" aria-label="Copper theme"></button>
        </div>
      </article>
      <article class="studio-panel">
        <p class="eyebrow">Editable Files</p>
        ${fileLink('knowledge-site/site.config.json', 'Screens, collections, pinned docs, brand copy')}
        ${fileLink('knowledge-site/assets/styles.css', 'Theme, layout, typography, responsive rules')}
        ${fileLink('knowledge-site/index.html', 'App shell and browser metadata')}
      </article>
      <article class="studio-panel">
        <p class="eyebrow">Generated</p>
        ${fileLink('knowledge-site/data/library-index.json', `${state.documents.length} indexed records`)}
        ${fileLink('knowledge-site/scripts/build-library-index.mjs', 'Rebuild command entrypoint')}
        ${fileLink('knowledge-site/scripts/library-indexer.mjs', 'Folder rules, file kinds, tags')}
      </article>
      <article class="studio-panel">
        <p class="eyebrow">Source Folders</p>
        <div class="mini-list">
          ${state.payload.stats.folders
            .slice(0, 10)
            .map((folder) => `<span>${escapeHtml(folder.name)} <strong>${folder.count}</strong></span>`)
            .join('')}
        </div>
      </article>
    </section>
  `;
}

function renderReader() {
  const selected = state.documents.find((document) => document.id === state.selectedId);
  refs.reader.classList.toggle('is-open', Boolean(selected));

  if (!selected) {
    refs.reader.innerHTML = '';
    return;
  }

  refs.reader.innerHTML = `
    <div class="reader-header">
      <button class="icon-button" data-action="close-reader" aria-label="Close reader">×</button>
      <div>
        <p class="eyebrow">${escapeHtml(selected.folder)}</p>
        <h2>${escapeHtml(selected.title)}</h2>
      </div>
      <button class="icon-button ${selected.starred ? 'is-starred' : ''}" data-action="star" data-id="${escapeAttr(selected.id)}" aria-label="Star document">★</button>
    </div>
    <div class="reader-meta">
      <span>${escapeHtml(selected.kind.toUpperCase())}</span>
      <span>${formatBytes(selected.size)}</span>
      <span>${formatDate(selected.updatedAt)}</span>
    </div>
    <div class="reader-actions">
      <button class="secondary-button" data-action="copy-citation" data-id="${escapeAttr(selected.id)}">Copy Citation</button>
      <a class="primary-button" href="${safeAttrUrl(selected.url)}" target="_blank" rel="noreferrer">Open Source</a>
      ${repositoryActions(selected)}
    </div>
    <div class="source-box">
      <span>Source</span>
      <code>${escapeHtml(selected.sourcePath)}</code>
    </div>
    <div id="readerContent" class="reader-content">
      <div class="loading-row">Loading source preview...</div>
    </div>
  `;
}

async function openDocument(id) {
  state.selectedId = id;
  renderReader();
  const token = ++state.renderToken;
  const documentRecord = state.documents.find((document) => document.id === id);
  if (!documentRecord) return;

  const content = refs.reader.querySelector('#readerContent');
  if (!content) return;

  try {
    content.innerHTML = await renderDocumentContent(documentRecord);
    await renderMermaidBlocks(content);
  } catch (error) {
    if (token !== state.renderToken) return;
    content.innerHTML = `
      <div class="empty-state compact">
        <h3>Preview unavailable</h3>
        <p>${escapeHtml(error.message)}</p>
      </div>
    `;
  }
}

async function renderDocumentContent(documentRecord) {
  const url = safeRelativeUrl(documentRecord.url);
  if (url === '#') throw new Error('Source URL was rejected by the safety guard.');
  const attrUrl = escapeAttr(url);

  if (documentRecord.kind === 'pdf') {
    return `<iframe class="document-frame" src="${attrUrl}" title="${escapeAttr(documentRecord.title)}" sandbox="" referrerpolicy="no-referrer"></iframe>`;
  }

  if (documentRecord.kind === 'html') {
    return `<iframe class="document-frame" src="${attrUrl}" title="${escapeAttr(documentRecord.title)}" sandbox="" referrerpolicy="no-referrer"></iframe>`;
  }

  if (documentRecord.kind === 'image') {
    return `<img class="media-preview" src="${attrUrl}" alt="${escapeAttr(documentRecord.title)}" referrerpolicy="no-referrer">`;
  }

  if (documentRecord.kind === 'video') {
    return `<video class="media-preview" src="${attrUrl}" controls></video>`;
  }

  if (documentRecord.kind === 'doc' || documentRecord.kind === 'deck') {
    return `
      <div class="empty-state compact">
        <h3>${escapeHtml(documentRecord.kind === 'deck' ? 'Deck source' : 'Document source')}</h3>
        <p>${escapeHtml(documentRecord.summary)}</p>
        <a class="primary-button" href="${attrUrl}" target="_blank" rel="noreferrer">Open Source</a>
      </div>
    `;
  }

  const response = await fetch(url);
  if (!response.ok) throw new Error(`Source request failed: ${response.status}`);
  const source = await response.text();

  if (documentRecord.kind === 'markdown') return renderMarkdown(source);
  if (documentRecord.kind === 'data') return renderCsv(source);
  return `<pre class="text-preview">${escapeHtml(source)}</pre>`;
}

async function renderMermaidBlocks(container) {
  const nodes = container.querySelectorAll('.mermaid[data-diagram="mermaid"]');
  if (!nodes.length) return;

  try {
    const mermaid = await getMermaidApi();
    await mermaid.run({ nodes, suppressErrors: true });
  } catch {
    for (const node of nodes) {
      node.insertAdjacentHTML(
        'beforebegin',
        '<figcaption class="diagram-fallback">Mermaid runtime not installed. Diagram source is shown below.</figcaption>',
      );
    }
  }
}

async function getMermaidApi() {
  if (!mermaidApiPromise) {
    mermaidApiPromise = import('./vendor/mermaid.esm.min.mjs').then((module) => {
      const mermaid = module.default;
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: 'strict',
        secure: [
          'securityLevel',
          'themeCSS',
          'themeVariables',
          'fontFamily',
          'altFontFamily',
          'theme',
          'look',
          'layout',
        ],
        theme: 'base',
        themeVariables: {
          primaryColor: '#fff7e4',
          primaryTextColor: '#142033',
          primaryBorderColor: '#d4a840',
          lineColor: '#2c84a8',
          secondaryColor: '#eef6fb',
          tertiaryColor: '#f7f9fc',
          fontFamily: 'Inter, ui-sans-serif, system-ui, sans-serif',
        },
      });
      return mermaid;
    });
  }

  return mermaidApiPromise;
}

function renderDocumentCard(documentRecord) {
  const accent = folderColor(documentRecord.folder);
  return `
    <article class="doc-card" data-action="open-doc" data-id="${escapeAttr(documentRecord.id)}" tabindex="0" style="--accent:${accent}">
      <div class="doc-card-top">
        <span class="kind-badge">${escapeHtml(documentRecord.kind)}</span>
        <button class="star-button ${documentRecord.starred ? 'is-starred' : ''}" data-action="star" data-id="${escapeAttr(documentRecord.id)}" aria-label="Star document">★</button>
      </div>
      <h3>${escapeHtml(documentRecord.title)}</h3>
      <p>${escapeHtml(documentRecord.summary)}</p>
      <div class="tag-row">
        ${(documentRecord.tags ?? []).slice(0, 3).map((tag) => `<span>${escapeHtml(tag)}</span>`).join('')}
      </div>
      <footer>
        <span>${formatBytes(documentRecord.size)}</span>
        <span>${formatDate(documentRecord.updatedAt)}</span>
      </footer>
    </article>
  `;
}

function renderFolderTile(folder) {
  return `
    <button class="folder-tile ${state.folder === folder.name ? 'is-active' : ''}" data-action="folder" data-folder="${escapeAttr(folder.name)}" style="--accent:${folderColor(folder.name)}">
      <span class="folder-dot"></span>
      <strong>${escapeHtml(folder.name)}</strong>
      <small>${folder.count} sources</small>
    </button>
  `;
}

function renderCollection(collection) {
  const documents = state.documents
    .filter((document) => {
      const folderMatch = collection.folders.includes(document.folder);
      const tagMatch = (document.tags ?? []).some((tag) => collection.tags.includes(tag));
      return folderMatch || tagMatch;
    })
    .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 8);

  return `
    <article class="collection-panel">
      <div class="collection-head">
        <div>
          <p class="eyebrow">${documents.length} sources</p>
          <h2>${escapeHtml(collection.title)}</h2>
        </div>
        <span class="collection-mark">§</span>
      </div>
      <p>${escapeHtml(collection.summary)}</p>
      <div class="collection-docs">
        ${documents
          .map(
            (documentRecord) => `
              <button data-action="open-doc" data-id="${escapeAttr(documentRecord.id)}">
                <span>${escapeHtml(documentRecord.title)}</span>
                <small>${escapeHtml(documentRecord.kind)}</small>
              </button>
            `,
          )
          .join('')}
      </div>
    </article>
  `;
}

function renderCsv(source) {
  const rows = source
    .split(/\r?\n/)
    .filter(Boolean)
    .slice(0, 80)
    .map(parseCsvLine);

  if (!rows.length) return '<div class="empty-state compact"><h3>Empty data file</h3></div>';
  const [headers, ...body] = rows;
  return `
    <div class="table-wrap">
      <table>
        <thead><tr>${headers.map((cell) => `<th>${escapeHtml(cell)}</th>`).join('')}</tr></thead>
        <tbody>
          ${body
            .map((row) => `<tr>${headers.map((_, index) => `<td>${escapeHtml(row[index] ?? '')}</td>`).join('')}</tr>`)
            .join('')}
        </tbody>
      </table>
    </div>
  `;
}

function parseCsvLine(line) {
  const cells = [];
  let current = '';
  let quoted = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    const next = line[index + 1];
    if (char === '"' && quoted && next === '"') {
      current += '"';
      index += 1;
      continue;
    }
    if (char === '"') {
      quoted = !quoted;
      continue;
    }
    if (char === ',' && !quoted) {
      cells.push(current);
      current = '';
      continue;
    }
    current += char;
  }

  cells.push(current);
  return cells;
}

async function copyCitation(id) {
  const documentRecord = state.documents.find((document) => document.id === id);
  if (!documentRecord) return;
  const text = buildCitation(documentRecord);
  await navigator.clipboard.writeText(text);
  toast('Citation copied');
}

function toggleStar(id) {
  if (state.starred.has(id)) state.starred.delete(id);
  else state.starred.add(id);
  writeStoredList('boots.library.starred', [...state.starred]);
  state.documents = state.documents.map((document) => ({
    ...document,
    starred: state.starred.has(document.id),
  }));
  render();
}

function applyTheme(theme) {
  const themes = {
    navy: ['#182848', '#D4A840', '#0CB4EC'],
    teal: ['#0F766E', '#F0B429', '#0EA5E9'],
    violet: ['#4C1D95', '#F59E0B', '#38BDF8'],
    copper: ['#7C2D12', '#F6AD37', '#2C84A8'],
  };
  const [primary, accent, cyan] = themes[theme] ?? themes.navy;
  document.documentElement.style.setProperty('--brand-primary', primary);
  document.documentElement.style.setProperty('--brand-accent', accent);
  document.documentElement.style.setProperty('--brand-cyan', cyan);
}

function toast(message) {
  const element = document.createElement('div');
  element.className = 'toast';
  element.textContent = message;
  document.body.append(element);
  setTimeout(() => element.remove(), 1800);
}

function fileLink(filePath, label) {
  return `
    <a class="file-link" href="${escapeAttr(`../${filePath}`)}" target="_blank" rel="noreferrer">
      <code>${escapeHtml(filePath)}</code>
      <span>${escapeHtml(label)}</span>
    </a>
  `;
}

function safeAttrUrl(value) {
  return escapeAttr(safeRelativeUrl(value));
}

function repositoryActions(documentRecord) {
  const manageUrl = githubSourceUrl(documentRecord, 'blob');
  const editUrl = githubSourceUrl(documentRecord, 'edit');
  const editLink = isEditableSource(documentRecord)
    ? `<a class="secondary-button" href="${escapeAttr(editUrl)}" target="_blank" rel="noreferrer">Edit Source</a>`
    : '';
  return `
    ${editLink}
    <a class="secondary-button" href="${escapeAttr(manageUrl)}" target="_blank" rel="noreferrer">Manage File</a>
  `;
}

function githubSourceUrl(documentRecord, mode) {
  const sourcePath = String(documentRecord.sourcePath ?? '')
    .split('/')
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  return `https://github.com/Team-Boots/boots-playbooks/${mode}/main/docs/sources/${sourcePath}`;
}

function isEditableSource(documentRecord) {
  return ['markdown', 'text', 'data', 'html'].includes(documentRecord.kind);
}

function readStoredList(key) {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeStoredList(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    toast('Local storage unavailable');
  }
}

function metricCard(label, value) {
  return `
    <article class="metric-card">
      <strong>${Number(value).toLocaleString()}</strong>
      <span>${escapeHtml(label)}</span>
    </article>
  `;
}

function kindCount(kind) {
  return state.payload.stats.formats.find((format) => format.kind === kind)?.count ?? 0;
}

function folderColor(name) {
  const colors = ['#2F6FED', '#0F9F8F', '#D4A840', '#E56B1F', '#D14D72', '#6D4AFF', '#256D4F', '#954A14'];
  let hash = 0;
  for (const char of name) hash = (hash + char.charCodeAt(0)) % colors.length;
  return colors[hash];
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
