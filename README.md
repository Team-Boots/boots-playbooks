# Boots Playbooks

Static Ask Boots playbook hub with a CAIT knowledge wiki at `/docs`.

## Screens

- `/` is the public playbook command center.
- `/docs/` is the CAIT knowledge wiki with Markdown, Mermaid diagrams, PDFs, images, decks, and source citation controls.

## Admin Uploads

The home screen can add PDF and HTML references through the protected Vercel API at `/api/documents`.

Required Vercel environment variables:

```text
PLAYBOOKS_ADMIN_TOKEN
GITHUB_CONTENT_TOKEN
GITHUB_OWNER=Team-Boots
GITHUB_REPO=boots-playbooks
GITHUB_BRANCH=main
```

`GITHUB_CONTENT_TOKEN` must be a GitHub token with contents read/write access to this repository. Do not expose it in browser code.

The browser only stores `PLAYBOOKS_ADMIN_TOKEN` locally after an admin enters it.

## Local Checks

```bash
npm test
python3 -m http.server 4175 --bind 127.0.0.1
```

Open:

```text
http://127.0.0.1:4175/
http://127.0.0.1:4175/docs/
```

## Deploy

This repo is linked to the Vercel project:

```text
teamboots-8d5ed70b/boots-playbooks
prj_LLXxEf7rcLFbJFiOZ55zBCZmKByB
```

Push to `main` to update `askboots.com`.
