# Vendored Mermaid Runtime

Package: `mermaid`

Version: `11.15.0`

License: MIT

Source:

- npm package page: `https://www.npmjs.com/package/mermaid/v/11.15.0`
- CDN path used for vendoring: `https://cdn.jsdelivr.net/npm/mermaid@11/dist/`

Vendored files:

- `mermaid.esm.min.mjs`
- `chunks/mermaid.esm.min/*.mjs`

Reason:

The CAIT knowledge site renders Mermaid diagrams from Markdown without relying on a runtime CDN. Keeping the ESM runtime local makes the private docs site work offline and keeps the CSP restricted to same-origin scripts.

Verification:

```bash
shasum -a 256 -c knowledge-site/assets/vendor/SHA256SUMS
node --test tests/knowledge-site-vendor.test.mjs
```

Refresh:

When upgrading Mermaid, replace the files from the same `dist/` path, regenerate `SHA256SUMS`, and run the full knowledge-site tests.
