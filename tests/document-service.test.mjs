import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';

import {
  createUploadRecord,
  handleDocumentRequest,
  sanitizeUploadedHtml,
  upsertManifestDocument,
  removeManifestDocument,
  validateDocumentPayload,
} from '../api/document-service.js';

test('validateDocumentPayload accepts PDF and HTML uploads only', () => {
  const contentBase64 = Buffer.from('%PDF-1.4').toString('base64');
  const result = validateDocumentPayload({
    title: 'Investor Proof',
    description: 'Reference deck for advisor calls.',
    fileName: 'Investor Proof.pdf',
    contentBase64,
  });

  assert.equal(result.extension, 'pdf');
  assert.equal(result.title, 'Investor Proof');
  assert.equal(result.sizeBytes, 8);
  assert.throws(
    () =>
      validateDocumentPayload({
        title: 'Bad',
        fileName: '../secret.js',
        contentBase64,
      }),
    /Unsupported file type/,
  );

  assert.throws(
    () =>
      validateDocumentPayload({
        title: 'Huge',
        fileName: 'Huge.pdf',
        contentBase64: Buffer.alloc(4_000_001).toString('base64'),
      }),
    /too large/,
  );
});

test('createUploadRecord creates stable safe GitHub paths', () => {
  const record = createUploadRecord({
    title: 'CAIT KPI Dashboard',
    description: 'Pilot dashboard source.',
    fileName: 'CAIT KPI Dashboard.html',
    contentBase64: Buffer.from('<h1>Hello</h1>').toString('base64'),
    now: new Date('2026-06-22T12:00:00.000Z'),
  });

  assert.equal(record.id, '2026-06-22-cait-kpi-dashboard-html');
  assert.equal(record.path, 'uploads/2026-06-22/cait-kpi-dashboard.html');
  assert.equal(record.kind, 'html');
  assert.equal(record.href, './uploads/2026-06-22/cait-kpi-dashboard.html');
});

test('sanitizeUploadedHtml strips executable HTML before commit', () => {
  const html = sanitizeUploadedHtml(`
    <h1 onclick="alert(1)">Hi</h1>
    <a href="javascript:alert(1)">x</a>
    <script>alert(1)</script>
    <iframe src="https://example.com"></iframe>
  `);

  assert.match(html, /<h1>Hi<\/h1>/);
  assert.match(html, /href="#"/);
  assert.doesNotMatch(html, /script/i);
  assert.doesNotMatch(html, /onclick/i);
  assert.doesNotMatch(html, /iframe/i);
});

test('manifest helpers upsert and remove documents immutably', () => {
  const first = Object.freeze({
    documents: Object.freeze([
      Object.freeze({ id: 'a', title: 'A', href: './a.pdf' }),
    ]),
  });
  const record = { id: 'b', title: 'B', href: './b.pdf' };
  const updated = upsertManifestDocument(first, record);
  const replaced = upsertManifestDocument(updated, { ...record, title: 'Bee' });
  const removed = removeManifestDocument(replaced, 'b');

  assert.deepEqual(first.documents.map((item) => item.id), ['a']);
  assert.deepEqual(updated.documents.map((item) => item.id), ['b', 'a']);
  assert.equal(replaced.documents.find((item) => item.id === 'b').title, 'Bee');
  assert.deepEqual(removed.documents.map((item) => item.id), ['a']);
});

test('handleDocumentRequest rejects missing and invalid admin tokens', async () => {
  const missingConfigResponse = createResponse();
  await handleDocumentRequest(createRequest({ method: 'GET', token: 'secret' }), missingConfigResponse, {});
  assert.equal(missingConfigResponse.statusCode, 503);
  assert.equal(missingConfigResponse.json.error, 'Admin token is not configured.');

  const unauthorizedResponse = createResponse();
  await handleDocumentRequest(
    createRequest({ method: 'GET', token: 'wrong' }),
    unauthorizedResponse,
    { PLAYBOOKS_ADMIN_TOKEN: 'secret' },
  );
  assert.equal(unauthorizedResponse.statusCode, 401);
  assert.equal(unauthorizedResponse.json.error, 'Unauthorized.');
});

test('handleDocumentRequest reads, adds, updates, and deletes GitHub-backed documents', async () => {
  const previousFetch = globalThis.fetch;
  const calls = [];
  const baseManifest = {
    updatedAt: '2026-06-22T00:00:00.000Z',
    documents: [
      {
        id: 'existing-doc',
        title: 'Existing Doc',
        description: 'Original',
        path: 'uploads/2026-06-21/existing-doc.pdf',
        href: './uploads/2026-06-21/existing-doc.pdf',
        kind: 'pdf',
        size: 8,
        updatedAt: '2026-06-21T00:00:00.000Z',
      },
    ],
  };

  globalThis.fetch = async (url, options = {}) => {
    calls.push({ url: String(url), options });
    const method = options.method ?? 'GET';

    if (method === 'GET' && String(url).includes('/contents/playbooks/custom-manifest.json')) {
      return githubJsonResponse({
        sha: 'manifest-sha',
        content: Buffer.from(JSON.stringify(baseManifest)).toString('base64'),
      });
    }

    if (method === 'GET' && String(url).includes('/contents/uploads/2026-06-21/existing-doc.pdf')) {
      return githubJsonResponse({ sha: 'existing-sha', content: Buffer.from('%PDF-1.4').toString('base64') });
    }

    if (method === 'PUT' || method === 'DELETE') {
      return githubJsonResponse({ commit: { sha: 'commit-sha' } });
    }

    return { ok: false, status: 404, json: async () => ({}) };
  };

  try {
    const env = {
      PLAYBOOKS_ADMIN_TOKEN: 'secret',
      GITHUB_CONTENT_TOKEN: 'github-token',
      GITHUB_OWNER: 'Team-Boots',
      GITHUB_REPO: 'boots-playbooks',
      GITHUB_BRANCH: 'main',
    };

    const getResponse = createResponse();
    await handleDocumentRequest(createRequest({ method: 'GET' }), getResponse, env);
    assert.equal(getResponse.statusCode, 200);
    assert.equal(getResponse.json.documents[0].id, 'existing-doc');

    const postResponse = createResponse();
    await handleDocumentRequest(
      createRequest({
        method: 'POST',
        body: {
          title: 'Investor HTML',
          description: 'Advisor ready.',
          fileName: 'Investor.html',
          contentBase64: Buffer.from('<h1 onclick="alert(1)">Hi</h1><script>alert(1)</script>').toString('base64'),
        },
      }),
      postResponse,
      env,
    );
    assert.equal(postResponse.statusCode, 201);
    assert.equal(postResponse.json.document.path, 'uploads/2026-06-22/investor-html.html');
    const htmlPut = calls.find((call) => call.options.method === 'PUT' && call.url.includes('/contents/uploads/2026-06-22/investor-html.html'));
    assert.ok(htmlPut);
    const htmlCommitBody = JSON.parse(htmlPut.options.body);
    const committedHtml = Buffer.from(htmlCommitBody.content, 'base64').toString('utf8');
    assert.doesNotMatch(committedHtml, /script|onclick/i);

    const patchResponse = createResponse();
    await handleDocumentRequest(
      createRequest({
        method: 'PATCH',
        body: { id: 'existing-doc', title: 'Updated Existing Doc', description: 'Changed' },
      }),
      patchResponse,
      env,
    );
    assert.equal(patchResponse.statusCode, 200);
    assert.equal(patchResponse.json.document.title, 'Updated Existing Doc');

    const deleteResponse = createResponse();
    await handleDocumentRequest(createRequest({ method: 'DELETE', body: { id: 'existing-doc' } }), deleteResponse, env);
    assert.equal(deleteResponse.statusCode, 200);
    assert.equal(deleteResponse.json.manifest.documents.length, 0);

    const optionsResponse = createResponse();
    await handleDocumentRequest(createRequest({ method: 'OPTIONS' }), optionsResponse, env);
    assert.equal(optionsResponse.statusCode, 405);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('handleDocumentRequest reports invalid payloads and missing GitHub token clearly', async () => {
  const missingTokenResponse = createResponse();
  await handleDocumentRequest(
    createRequest({
      method: 'POST',
      body: {
        title: 'No GitHub',
        fileName: 'No GitHub.pdf',
        contentBase64: Buffer.from('%PDF-1.4').toString('base64'),
      },
    }),
    missingTokenResponse,
    { PLAYBOOKS_ADMIN_TOKEN: 'secret' },
  );
  assert.equal(missingTokenResponse.statusCode, 400);
  assert.equal(missingTokenResponse.json.error, 'GitHub content token is not configured.');

  const invalidPayloadResponse = createResponse();
  await handleDocumentRequest(
    createRequest({
      method: 'POST',
      body: {
        title: 'Bad JavaScript',
        fileName: 'bad.js',
        contentBase64: Buffer.from('alert(1)').toString('base64'),
      },
    }),
    invalidPayloadResponse,
    { PLAYBOOKS_ADMIN_TOKEN: 'secret', GITHUB_CONTENT_TOKEN: 'github-token' },
  );
  assert.equal(invalidPayloadResponse.statusCode, 400);
  assert.match(invalidPayloadResponse.json.error, /Unsupported file type/);
});

function createRequest({ method = 'GET', token = 'secret', body = null } = {}) {
  const request = Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []);
  request.method = method;
  request.headers = token === null ? {} : { authorization: `Bearer ${token}` };
  return request;
}

function createResponse() {
  return {
    statusCode: 0,
    headers: {},
    json: null,
    setHeader(key, value) {
      this.headers[key] = value;
    },
    end(payload) {
      this.json = payload ? JSON.parse(payload) : null;
    },
  };
}

function githubJsonResponse(payload, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload,
  };
}
