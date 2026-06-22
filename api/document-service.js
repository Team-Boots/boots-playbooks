import { timingSafeEqual } from 'node:crypto';

const ALLOWED_EXTENSIONS = new Set(['pdf', 'html', 'htm']);
const TEXT_EXTENSIONS = new Set(['html', 'htm']);
const MAX_UPLOAD_BYTES = 4_000_000;
const MANIFEST_PATH = 'playbooks/custom-manifest.json';
const DEFAULT_OWNER = 'Team-Boots';
const DEFAULT_REPO = 'boots-playbooks';
const DEFAULT_BRANCH = 'main';

export function validateDocumentPayload(payload) {
  const title = cleanText(payload?.title, 120);
  const description = cleanText(payload?.description ?? '', 260);
  const fileName = cleanFileName(payload?.fileName);
  const contentBase64 = String(payload?.contentBase64 ?? '').trim();
  const extension = extensionFromFileName(fileName);

  if (!title) throw new Error('Title is required.');
  if (!ALLOWED_EXTENSIONS.has(extension)) throw new Error('Unsupported file type. Upload PDF or HTML only.');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(contentBase64)) throw new Error('File content must be base64 encoded.');

  const sizeBytes = Buffer.byteLength(Buffer.from(contentBase64, 'base64'));
  if (!sizeBytes) throw new Error('File content is empty.');
  if (sizeBytes > MAX_UPLOAD_BYTES) {
    throw new Error('File is too large for browser upload. Use GitHub upload for files over 4 MB.');
  }

  return {
    title,
    description,
    fileName,
    extension,
    contentBase64,
    sizeBytes,
  };
}

export function createUploadRecord({ title, description, fileName, contentBase64, now = new Date() }) {
  const validated = validateDocumentPayload({ title, description, fileName, contentBase64 });
  const date = isoDate(now);
  const slug = slugify(validated.title);
  const extension = validated.extension === 'htm' ? 'html' : validated.extension;
  const path = `uploads/${date}/${slug}.${extension}`;

  return {
    id: `${date}-${slug}-${extension}`,
    title: validated.title,
    description: validated.description,
    fileName: validated.fileName,
    path,
    href: `./${path}`,
    kind: extension,
    size: validated.sizeBytes,
    updatedAt: now.toISOString(),
  };
}

export function sanitizeUploadedHtml(value) {
  return String(value ?? '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, '')
    .replace(/<object\b[^>]*>[\s\S]*?<\/object>/gi, '')
    .replace(/<embed\b[^>]*>[\s\S]*?<\/embed>/gi, '')
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s+(href|src)\s*=\s*(["'])\s*javascript:[\s\S]*?\2/gi, ' $1="#"')
    .replace(/\s+(href|src)\s*=\s*javascript:[^\s>]+/gi, ' $1="#"');
}

export function upsertManifestDocument(manifest, record) {
  const existing = Array.isArray(manifest?.documents) ? manifest.documents : [];
  return {
    ...manifest,
    updatedAt: new Date().toISOString(),
    documents: [
      record,
      ...existing.filter((document) => {
        const sameId = document.id === record.id;
        const samePath = Boolean(document.path && record.path && document.path === record.path);
        return !sameId && !samePath;
      }),
    ],
  };
}

export function removeManifestDocument(manifest, id) {
  const existing = Array.isArray(manifest?.documents) ? manifest.documents : [];
  return {
    ...manifest,
    updatedAt: new Date().toISOString(),
    documents: existing.filter((document) => document.id !== id),
  };
}

export async function handleDocumentRequest(request, response, env = process.env) {
  const auth = authenticateAdmin(request, env);
  if (!auth.ok) return sendJson(response, auth.status, { error: auth.message });

  try {
    if (request.method === 'GET') {
      const manifest = await readManifest(env);
      return sendJson(response, 200, manifest);
    }

    if (request.method === 'POST') {
      const payload = await readJsonBody(request);
      const validated = validateDocumentPayload(payload);
      const record = createUploadRecord({ ...validated, now: new Date() });
      const contentBase64 = contentForCommit(validated);
      await putGithubContent({
        path: record.path,
        contentBase64,
        message: `docs: add ${record.title}`,
        env,
      });
      const manifest = upsertManifestDocument(await readManifest(env), record);
      await writeManifest(manifest, `docs: register ${record.title}`, env);
      return sendJson(response, 201, { document: record, manifest });
    }

    if (request.method === 'PATCH') {
      const payload = await readJsonBody(request);
      const id = cleanText(payload?.id, 160);
      if (!id) throw new Error('Document id is required.');
      const manifest = await readManifest(env);
      const existing = manifest.documents.find((document) => document.id === id);
      if (!existing) return sendJson(response, 404, { error: 'Document not found.' });

      const updated = {
        ...existing,
        title: cleanText(payload?.title ?? existing.title, 120) || existing.title,
        description: cleanText(payload?.description ?? existing.description ?? '', 260),
        updatedAt: new Date().toISOString(),
      };
      const nextManifest = upsertManifestDocument(manifest, updated);
      await writeManifest(nextManifest, `docs: update ${updated.title}`, env);
      return sendJson(response, 200, { document: updated, manifest: nextManifest });
    }

    if (request.method === 'DELETE') {
      const payload = await readJsonBody(request);
      const id = cleanText(payload?.id, 160);
      if (!id) throw new Error('Document id is required.');
      const manifest = await readManifest(env);
      const existing = manifest.documents.find((document) => document.id === id);
      if (!existing) return sendJson(response, 404, { error: 'Document not found.' });

      await deleteGithubContent({ path: existing.path, message: `docs: delete ${existing.title}`, env });
      const nextManifest = removeManifestDocument(manifest, id);
      await writeManifest(nextManifest, `docs: unregister ${existing.title}`, env);
      return sendJson(response, 200, { manifest: nextManifest });
    }

    return sendJson(response, 405, { error: 'Method not allowed.' });
  } catch (error) {
    return sendJson(response, 400, { error: error.message });
  }
}

function contentForCommit(validated) {
  if (!TEXT_EXTENSIONS.has(validated.extension)) return validated.contentBase64;
  const source = Buffer.from(validated.contentBase64, 'base64').toString('utf8');
  return Buffer.from(sanitizeUploadedHtml(source), 'utf8').toString('base64');
}

function authenticateAdmin(request, env) {
  const expected = String(env.PLAYBOOKS_ADMIN_TOKEN ?? '');
  if (!expected) return { ok: false, status: 503, message: 'Admin token is not configured.' };

  const header = String(request.headers?.authorization ?? request.headers?.Authorization ?? '');
  const actual = header.replace(/^Bearer\s+/i, '');
  if (!safeEqual(actual, expected)) return { ok: false, status: 401, message: 'Unauthorized.' };
  return { ok: true };
}

function safeEqual(actual, expected) {
  const actualBuffer = Buffer.from(String(actual));
  const expectedBuffer = Buffer.from(String(expected));
  return actualBuffer.length === expectedBuffer.length && timingSafeEqual(actualBuffer, expectedBuffer);
}

async function readJsonBody(request) {
  const chunks = [];
  for await (const chunk of request) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};
  return JSON.parse(raw);
}

async function readManifest(env) {
  const response = await getGithubContent(MANIFEST_PATH, env);
  if (response.status === 404) return { documents: [], updatedAt: null };
  if (!response.ok) throw new Error(`GitHub manifest read failed: ${response.status}`);

  const payload = await response.json();
  const text = Buffer.from(payload.content ?? '', 'base64').toString('utf8');
  return JSON.parse(text);
}

async function writeManifest(manifest, message, env) {
  const current = await getGithubContent(MANIFEST_PATH, env);
  const currentPayload = current.ok ? await current.json() : null;
  await putGithubContent({
    path: MANIFEST_PATH,
    contentBase64: Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`).toString('base64'),
    message,
    sha: currentPayload?.sha,
    env,
  });
}

async function getGithubContent(path, env) {
  return githubFetch(path, { method: 'GET', query: `ref=${encodeURIComponent(githubBranch(env))}` }, env);
}

async function putGithubContent({ path, contentBase64, message, sha, env }) {
  const body = {
    message,
    content: contentBase64,
    branch: githubBranch(env),
    ...(sha ? { sha } : {}),
  };
  const response = await githubFetch(path, { method: 'PUT', body }, env);
  if (!response.ok) throw new Error(`GitHub write failed: ${response.status}`);
  return response.json();
}

async function deleteGithubContent({ path, message, env }) {
  const current = await getGithubContent(path, env);
  if (current.status === 404) return null;
  if (!current.ok) throw new Error(`GitHub read before delete failed: ${current.status}`);

  const payload = await current.json();
  const response = await githubFetch(
    path,
    {
      method: 'DELETE',
      body: { message, sha: payload.sha, branch: githubBranch(env) },
    },
    env,
  );
  if (!response.ok) throw new Error(`GitHub delete failed: ${response.status}`);
  return response.json();
}

async function githubFetch(filePath, options, env) {
  const token = env.GITHUB_CONTENT_TOKEN;
  if (!token) throw new Error('GitHub content token is not configured.');

  const encodedPath = filePath.split('/').map(encodeURIComponent).join('/');
  const query = options.query ? `?${options.query}` : '';
  const response = await fetch(
    `https://api.github.com/repos/${githubOwner(env)}/${githubRepo(env)}/contents/${encodedPath}${query}`,
    {
      method: options.method,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
    },
  );
  return response;
}

function sendJson(response, status, payload) {
  response.statusCode = status;
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.setHeader('Cache-Control', 'no-store');
  response.end(JSON.stringify(payload));
}

function cleanText(value, maxLength) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

function cleanFileName(value) {
  return String(value ?? '').split(/[\\/]/).pop().replace(/[^\w.\- ()]/g, '').trim();
}

function extensionFromFileName(fileName) {
  const match = fileName.toLowerCase().match(/\.([a-z0-9]+)$/);
  return match ? match[1] : '';
}

function slugify(value) {
  return String(value)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 80);
}

function isoDate(date) {
  return date.toISOString().slice(0, 10);
}

function githubOwner(env) {
  return env.GITHUB_OWNER || DEFAULT_OWNER;
}

function githubRepo(env) {
  return env.GITHUB_REPO || DEFAULT_REPO;
}

function githubBranch(env) {
  return env.GITHUB_BRANCH || DEFAULT_BRANCH;
}
