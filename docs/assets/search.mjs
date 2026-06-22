const DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

export function tokenize(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]+/gu, ' ')
    .split(/\s+/)
    .map((token) => token.trim())
    .filter(Boolean);
}

function scoreDocument(document, query) {
  const tokens = tokenize(query);
  if (tokens.length === 0) return 1;

  const title = String(document.title ?? '').toLowerCase();
  const folder = String(document.folder ?? '').toLowerCase();
  const tags = (document.tags ?? []).join(' ').toLowerCase();
  const path = String(document.sourcePath ?? '').toLowerCase();
  const text = String(document.searchText ?? '').toLowerCase();
  let score = 0;

  for (const token of tokens) {
    if (title.includes(token)) score += 24;
    if (tags.includes(token)) score += 10;
    if (folder.includes(token)) score += 8;
    if (path.includes(token)) score += 5;
    if (text.includes(token)) score += 2;
  }

  if (title.includes(tokens.join(' '))) score += 20;
  return score;
}

function sortDocuments(a, b) {
  return (
    (Number(b._score) || 0) - (Number(a._score) || 0) ||
    Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) ||
    new Date(b.updatedAt ?? 0).getTime() - new Date(a.updatedAt ?? 0).getTime() ||
    String(a.title ?? '').localeCompare(String(b.title ?? ''))
  );
}

export function filterDocuments(documents, filters = {}) {
  const query = filters.query ?? '';
  const folder = filters.folder ?? 'all';
  const kind = filters.kind ?? 'all';
  const tag = filters.tag ?? 'all';

  return documents
    .map((document) => ({ ...document, _score: scoreDocument(document, query) }))
    .filter((document) => (query.trim() ? document._score > 0 : true))
    .filter((document) => folder === 'all' || document.folder === folder)
    .filter((document) => kind === 'all' || document.kind === kind)
    .filter((document) => tag === 'all' || (document.tags ?? []).includes(tag))
    .sort(sortDocuments)
    .map(({ _score, ...document }) => document);
}

export function safeRelativeUrl(value) {
  const url = String(value ?? '').trim();
  const lower = url.toLowerCase();
  if (!url || /[\r\n]/.test(url)) return '#';
  if (url.includes('\\') || url.includes('"') || url.includes("'") || url.includes('<') || url.includes('>')) return '#';
  if (url.startsWith('//') || url.startsWith('/')) return '#';
  if (/%(?:0[0-9a-f]|1[0-9a-f]|7f)/i.test(url)) return '#';
  if (url.startsWith('../../') || url === '../..' || url.includes('/../')) return '#';
  if (lower.startsWith('javascript:') || lower.startsWith('data:') || lower.startsWith('vbscript:')) return '#';
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) return '#';
  if (url.startsWith('../') || url.startsWith('./')) return url;
  return '#';
}

export function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Unknown';
  return DATE_FORMATTER.format(date);
}

export function formatBytes(bytes) {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} B`;
  const units = ['KB', 'MB', 'GB'];
  let current = value / 1024;
  for (const unit of units) {
    if (current < 1024 || unit === units.at(-1)) {
      const rounded = current >= 10 ? Math.round(current) : Math.round(current * 10) / 10;
      return `${rounded} ${unit}`;
    }
    current /= 1024;
  }
  return `${value} B`;
}

export function buildCitation(document) {
  return `${document.title}. ${document.folder}. Source: ${document.sourcePath}. Updated: ${formatDate(document.updatedAt)}.`;
}

export function uniqueTags(documents) {
  const counts = new Map();
  for (const document of documents) {
    for (const tag of document.tags ?? []) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }

  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}
