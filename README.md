<center><img src="./public/favicon.png" alt="Drop Share" width="128" /></center>

# Drop Share — Share your artifacts

[![Health Status](https://img.shields.io/website?down_color=lightgrey&down_message=down&label=health&logo=react&logoColor=brand&up_color=green&up_message=up&url=https%3A%2F%2Fartifacts.msar.dev)](https://artifacts.msar.dev)
[![Cloudflare Deploy Check](https://img.shields.io/github/check-runs/4msar/drop-share/main?checkName=Cloudflare%20Workers&label=deployment&logo=cloudflare&logoColor=brand&up_color=orange)](https://github.com/4msar/drop-share/commits/main)

A personal artifact-sharing service on Cloudflare Workers + R2. Drop a file, a
ZIP, or a folder in the browser (or via the `drop-share` CLI) and get back a
public URL — re-uploading in the same directory later updates that artifact
in place instead of creating a new one.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/4msar/drop-share)

That button walks you through connecting your own Cloudflare account and
deploying this Worker from this repo. It still won't set your real domain
for you — see [Deploying](#deploying) for the couple of steps to finish
after it completes.

![Screenshot of the upload page](./public/og-image.png)

## How it works

- **Storage**: Cloudflare R2 is the only source of truth. There is no
  database, no KV, no manifest file. Every upload gets a fresh [ULID](https://github.com/ulid/spec)
  and its files are written directly to R2 as `<ulid>/<relative-path>`.
  Directory listings are computed on the fly from R2's own `list()` API
  (prefix + delimiter) — nothing about an artifact's structure is cached or
  duplicated anywhere.
- **Immutability**: an artifact's id is never reused, and uploading the same
  filename twice always produces two different ids with two stable URLs. The
  only way an artifact's URL stops resolving is if it is explicitly deleted.
- **Public, unauthenticated**: by explicit design, there is **no
  authentication** on this service — anyone who can reach the Worker can
  upload, browse, download, or delete any artifact by id. This is a
  deliberate simplification for a personal/trusted-network deployment, not an
  oversight. See "Security model" below for what that does and doesn't mean.

## URL structure

```
https://your-domain/                     upload UI (React)
https://your-domain/a/<ulid>/             artifact viewer: file list (left) + live preview (right)
https://your-domain/a/<ulid>/some/path/   a folder inside the artifact (viewer)
https://your-domain/a/<ulid>/some/file    a specific file inside the artifact (raw bytes)
https://your-domain/s/<ulid>/             read-only share link (public artifact)
https://your-domain/s/<ulid>.<share>/     read-only share link (private artifact, see below)
```

The trailing slash is load-bearing: a path ending in `/` is a **page**, served
as the React app's shell and filled in from `GET /api/artifact/:id?path=...`;
a path without one is **raw bytes**, served by the Worker with that file's own
`Content-Type`, `Content-Disposition`, `ETag` and (for HTML/SVG) sandbox CSP.
Because a file URL is a plain document request, the client-side router never
sees it — which is what keeps uploaded files out of the app's own origin.

`<ulid>` is a 26-character, sortable, cryptographically-random identifier. It
is never derived from the uploaded filename, so filenames never collide.

## Upload modes

One endpoint, `POST /api/upload` (`multipart/form-data`), with a `mode` field:

| mode          | when                                  | R2 result                                      |
| ------------- | ------------------------------------- | ---------------------------------------------- |
| `file`        | a single non-ZIP file                 | `<ulid>/<filename>`                            |
| `zip`         | a single `.zip`, stored unchanged     | `<ulid>/<filename>.zip` (served as a download) |
| `directory`   | a folder, or more than one loose file | `<ulid>/<relative/path>` per file              |
| `zip-extract` | a `.zip`, extracted server-side       | `<ulid>/<relative/path>` per extracted file    |

The browser shows a choice — **Upload ZIP** vs **Extract & Browse** — whenever
exactly one `.zip` is selected; "Upload ZIP" is the default. The CLI mirrors
this with `drop-share upload some.zip` (as-is) vs `drop-share upload
some.zip --extract`.

Other endpoints:

```
GET    /api/health                 liveness check
GET    /api/artifact/:id           JSON listing of an artifact's files/folders
GET    /api/artifact/:id/download  the whole artifact bundled as a single ZIP download
DELETE /api/artifact/:id           deletes every object under that artifact id
DELETE /api/artifact/:id?path=     deletes a single file within the artifact, leaving the rest
PATCH  /api/artifact/:id           updates label and/or protects with a token (see below)
PATCH  /api/artifact/:id/file      renames a single file, slugifying the name server-side
GET    /a/:id/                     human-facing browse/download page (see above)
```

## Limits

All configurable via `vars` in `wrangler.jsonc`, defaults shown:

```jsonc
"MAX_FILE_SIZE_BYTES": "10485760",       // 10 MB, per individual file
"MAX_ARTIFACT_SIZE_BYTES": "10485760",   // 10 MB, total per artifact (folder or extracted ZIP)
"MAX_ARTIFACT_FILE_COUNT": "2000",       // caps file count independent of byte size
"PUBLIC_BASE_URL": "https://artifacts.msar.dev"
```

Every limit is enforced **server-side**, before any object is written to R2:

- a cheap `Content-Length` check rejects grossly-oversized requests before
  parsing the multipart body at all;
- each file's exact size is checked as it's read from the parsed form;
- a running total (`SizeBudget`) enforces the whole-artifact cap;
- for ZIP extraction, the same running total is charged against **actual
  decompressed bytes as they're produced**, not against any size the archive
  claims about itself — see "ZIP security" below.

Oversized uploads get `413`. The browser and CLI also check sizes locally
first, purely for fast feedback — that check is never trusted on its own.

Every newly-created artifact also gets a hidden `.artifact.json` marker (see
"Optional artifact protection" below), and it counts toward both limits like
any other object — so the effective ceiling for a brand-new artifact is a few
dozen bytes below the configured maximums.

## ZIP security

ZIP extraction runs entirely inside the Worker using
[`fflate`](https://github.com/101arrowz/fflate) (pure JS, no native deps).
Before anything is decompressed:

- the ZIP's **central directory** is parsed and validated: entry count,
  compression method (only `stored`/`deflate` are allowed), the encrypted-entry
  flag, and — for archives built on a Unix host — the external attributes
  that mark a Unix symlink;
- every entry's path goes through the same traversal-safe normalizer used for
  regular directory uploads (rejects `..`, absolute paths, drive letters,
  backslashes, control characters);
- the central directory's own declared uncompressed size is checked against
  the artifact size limit as a cheap early rejection.

That last check is _not_ the real defense against zip bombs — a crafted
archive can simply lie about its own declared size. The real defense is that
decompression happens through `fflate`'s **streaming** inflate, with a shared
byte counter charged against every chunk of _actual_ decompressed output as
it's produced; the moment the running total would exceed the artifact-size
limit, extraction aborts immediately, regardless of what the archive's
metadata claimed. `worker/lib/zip.test.ts` has a regression test that
specifically crafts a ZIP with a falsified (too-small) declared size to prove
this path — not just the cheap metadata check — is what actually stops it.

## Optional artifact protection (Lock)

**There is still no authentication by default.** Every artifact starts out
exactly as unrestricted as before — anyone with network access can upload
into it, update it, or delete it. What's new is an **opt-in, per-artifact**
lock an owner can apply from the viewer's action menu, without affecting any
other artifact.

Every newly-created artifact gets a hidden metadata marker at
`<ulid>/.artifact.json`:

```json
{ "label": "my-site", "createdAt": "2026-08-28T12:00:00.000Z", "visibility": "public" }
```

`label` is a best-effort, purely informational name derived from what was
uploaded (`deriveArtifactLabel` in `worker/lib/artifactMeta.ts`): a single
file's own path, a directory upload's shared top-level folder name, a ZIP's
filename (minus `.zip`) for `zip`/`zip-extract` uploads, or a plain file count
when there's no single natural name to derive. It's never validated or shown
in any public listing.

This file is never exposed: it's filtered out of every listing (root and
nested), and a direct request for any dot-prefixed path — `.artifact.json` or
otherwise — always `404`s, the same as a nonexistent file. Legacy artifacts
created before this feature has no such marker at all, and behave exactly as
they always have (unrestricted, and lockable for the first time whenever the
owner chooses to).

**Locking** (`PATCH /api/artifact/:id` with `{ "lock": true, "token": "<token>" }`)
is owner-chosen, not server-generated: the viewer prompts for a password,
derives the lock token from it client-side (`hashPassword` in `src/lib/hash.ts`
— `SHA-1("<artifactId>:<password>")`, so the artifact id acts as a free
per-artifact salt), and sends only that derived token to the server. The
plaintext password itself never leaves the browser or gets stored anywhere.
The server just validates the token's length (1–512 chars,
`MAX_LOCK_TOKEN_LENGTH`) and stores it as-is — it has no idea it's
password-derived. Locking an already-protected artifact `409`s rather than
silently replacing the token (there's no rotation feature; if the password is
lost, the artifact stays locked for good).

Once locked, mutating requests must present the token:

```
GET    /api/artifact/:id?token=<token>        (token is optional even when locked — listings stay public, unless private)
POST   /api/upload                            X-Artifact-Token: <token>   (when updating an existing artifact)
DELETE /api/artifact/:id                      X-Artifact-Token: <token>
PATCH  /api/artifact/:id                      X-Artifact-Token: <token>   (relabeling, once locked)
PATCH  /api/artifact/:id/file                 X-Artifact-Token: <token>   (renaming a file, once locked)
```

A missing or incorrect token on a protected artifact's mutation gets `403`.
The listing response includes safe booleans — `locked` and `canModify` — and
never the token or the rest of the metadata file. Within the current tab, the
frontend keeps the token in the URL's `?token=` query param, carrying it
across folder navigation and refreshes; after a successful lock or unlock it
is also saved to `localStorage` (`src/lib/tokens.ts`, keyed by artifact id),
purely so the **Recent Switcher** can still show modify access for artifacts
you've unlocked before, without the token round-tripping through the URL of
every recent link. That means the address bar of a locked artifact's URL does
carry the token, but the header's **Share** button deliberately copies the
read-only `/s/` link instead, without the `token` query param
(`onShare` in `src/components/ActionsMenu.tsx`) — so the common "copy a link to
send to someone" path doesn't hand out edit access by accident. Manually
copying the address bar URL still shares the token, which is worth knowing
before pasting a locked artifact's URL somewhere public.

**Unlocking** a locked artifact you don't currently have `canModify` on
re-derives the candidate token from a re-entered password the same way, then
probes it against the listing endpoint (`fetchArtifactListing` with that
candidate token) — if `canModify` comes back true, the token is correct and
gets saved; otherwise the viewer reports "Incorrect password" without ever
calling a dedicated unlock endpoint (there isn't one — verification piggybacks
on the existing read path).

A metadata file that exists but fails to parse is treated as protected with
no valid token **and as unreadable** (fails closed — every read `404`s)
rather than as unrestricted, so a corrupted `.artifact.json` can never
accidentally reopen an artifact or expose a private one.

### Private artifacts and read-only share links

A **locked** artifact can also be made **private** (`PATCH /api/artifact/:id`
with `{ "visibility": "private" }` and `X-Artifact-Token`, or
`{ "lock": true, "token": "<token>", "visibility": "private" }` to lock and go
private in one request — making an unlocked artifact private `409`s, since
the share token below is derived from the lock token). `{ "visibility":
"public" }` reverts it. Both are owner-only.

A private artifact is only readable with its **share token**:
`SHA-1(<lock token>)` as lowercase hex (`deriveShareToken` in
`worker/lib/artifactMeta.ts`, `src/lib/hash.ts` and `cli/src/token.ts`).
Nothing extra is stored: the Worker recomputes it from the stored token on
each request, and because a hash can't be reversed, a share token never
grants the lock token's modify access. Without a valid share (or owner)
token, every read path — the viewer shell, raw files, `?render=html`, the
listing API and the ZIP download — answers the same plain `404` as a missing
artifact.

Share links live under a separate, always **read-only** route:
`/s/<ulid>.<share>/…` for a private artifact, `/s/<ulid>/…` for a public one
(a ULID never contains `.`, so the split is unambiguous). The token is in
the path, not the query, so relative `<link>`/`<script>`/`<img>` URLs inside
a shared HTML page keep it automatically. The viewer on `/s/` never sends an
owner token (even one in its query) and hides every modify control; the APIs
take the share token as `?share=`. `/s/` responses add `Referrer-Policy:
no-referrer` (so the token can't leak through links in a shared page) and
`X-Robots-Tag: noindex`, and private ones are served `Cache-Control: private`.
Every `/a/`, `/s/` and `/api/` response also gets `X-Robots-Tag: noindex,
nofollow, noarchive, nosnippet, noimageindex, noai, noimageai` and
`Referrer-Policy: no-referrer` (a Worker middleware in `worker/index.ts`), and
`public/robots.txt` disallows those paths for all crawlers.
The viewer's **Share** button always copies the `/s/` form of the current
page. The owner's own viewer, on `/a/<ulid>/?token=…`, derives the share
token and loads raw files through `/s/` too, since a raw file request can't
carry the owner token.

Without a valid token, *mutations* on a private artifact (PATCH, DELETE,
rename, upload into it) also answer exactly what a missing artifact would —
the same `404` and body, after the same input validation — never a `403` or
`409` that would confirm it exists.

Uploads silently skip hidden (dot-prefixed) paths in every mode — `.DS_Store`,
`.git/…`, `__MACOSX/._*` in a ZIP, and above all a planted `.artifact.json`,
which would otherwise replace the artifact's lock and visibility. They could
never be listed or served anyway; an upload made only of them is a `400`.
Metadata updates are written with an R2 `etagMatches` condition, so two
concurrent PATCHes can't silently undo each other (the loser gets `409`).

**Share links are a password oracle.** A share token is
`SHA-1(SHA-1("<id>:<password>"))` and the id is in the link, so anyone holding
a share link can try passwords offline at hash speed. A strong password
keeps the owner token out of reach; a weak one doesn't. (A server-secret
HMAC or a stored random share token would close this, at the cost of the
client/CLI no longer being able to derive the link themselves.)

Share tokens are deterministic: the same lock token always gives the same
share link, so making an artifact public and then private again revives old
links, and there's no way to rotate one without a new lock (which isn't
supported).

If you need access control that isn't per-artifact and opt-in — e.g. gating
the whole tool — the natural place to add it is
[Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/policies/access/)
in front of the whole zone (no code changes needed), or an
`Authorization: Bearer` check re-added to `worker/routes/upload.ts` /
`handleArtifactDelete`.

## Security model (read this before deploying publicly)

**Untrusted content isolation, without a separate origin.** The original
design considered a separate `usercontent.*` subdomain so uploaded HTML/JS
could never run with the management UI's privileges. That was deliberately
simplified away, and HTML/images/etc. are meant to be directly viewable —
that's the point of the tool. Isolation instead comes from a narrower
realization: a browser only ever executes embedded `<script>` when it parses
a response _as HTML or SVG_. A `.js`/`.css` file opened directly just
displays as text; `<script src>`/`<img>`/`<link>` subresource loads ignore
`Content-Disposition` entirely and load regardless. So HTML and SVG are the
only two types that need real containment:

- Content-Type is always computed from the file extension server-side
  (`getContentType`), never trusted from the client's claimed MIME type.
- Everything on the "browser-friendly" list (`text/plain`, `text/css`,
  `text/javascript`, `text/html`, `application/json`, images, audio/video,
  `application/pdf`) is served `Content-Disposition: inline` — it renders
  directly in the browser. Only genuinely unrenderable/binary types (ZIP,
  gzip, tar, wasm, fonts, unknown extensions) are forced to download.
- **HTML and SVG responses additionally get `Content-Security-Policy:
sandbox allow-scripts allow-forms allow-popups
allow-popups-to-escape-sandbox allow-modals`.** Any embedded script still
  runs (so uploaded pages/demos work), but the CSP `sandbox` directive puts
  the document in a unique, opaque origin — deliberately _without_
  `allow-same-origin`. That means a script in an uploaded page cannot read
  this origin's cookies/storage, and any `fetch`/`XHR` it makes back to
  `/api/*` is treated as cross-origin (no `Access-Control-Allow-Origin` is
  ever set, so the browser blocks it from reading the response) — the same
  containment a separate subdomain would have given, achieved with one
  header instead of a second hostname.
- `X-Content-Type-Options: nosniff` is set on every file response so browsers
  can't override the declared type through content sniffing.
- Filenames are attacker-controlled text, so they are never interpolated into
  markup as a string. The viewer is React, which escapes them as text nodes;
  the one remaining server-rendered page (the markdown preview) still passes
  its title through `escapeHtml`.

**The artifact viewer** (`/a/:id/`) is a two-pane React route: a file/folder
list on the left, a live preview pane on the right. Clicking a previewable
file loads it into an `<iframe>` on the right and highlights it in the list;
clicking a folder is a client-side navigation. A file that isn't previewable
(a ZIP, a binary) has no click handler at all — the browser just downloads it
via the `Content-Disposition` set on that URL. The default preview on load is
`index.html` if one exists at that level, otherwise the first previewable
file, otherwise a placeholder. The sidebar header shows the current
directory's item count and a sort toggle — newest-first (upload time) or
name (a-z) — that only reorders the current directory's own listing
(`sortFiles` in `src/lib/artifact.ts`); it's client-side UI state, not
persisted or sent to the server.

Two decisions keep the move to a client-rendered viewer from widening the
attack surface:

- **`previewable` is decided server-side.** The listing API returns a
  `previewable` flag per file, derived from the same `isInlineSafe` allowlist
  the file responses use. The browser never re-implements that predicate, so
  the two copies can't drift apart.
- **Markdown is still rendered by the Worker** (`?render=html`), not in React.
  Markdown can embed raw HTML and `<script>`; rendering it in the app would
  execute that script on this site's own origin. Served from the Worker it
  lands in an `<iframe>` under the same sandbox CSP as uploaded HTML, in an
  opaque origin.

The preview iframe is just pointed at the same `/a/:id/...` file URLs described
above, so it inherits all the same headers (sandbox CSP for HTML/SVG, correct
content type, etc.).

**Other things checked**: path traversal and ZIP-slip (shared
`normalizeRelativePath`, exercised by both regular uploads and ZIP entries);
R2 key construction always goes through `buildObjectKey`, never raw string
concatenation of client input; `Content-Disposition` filenames are
percent-encoded via `filename*=UTF-8''...` and stripped of control characters
so a crafted filename can't inject header fields; no stack traces or internal
error details ever reach a client response (`jsonError` always returns a
flat `{ success, error }` message, and an unhandled exception anywhere in the
router is caught centrally and turned into a generic `500`).

**What's accepted as a tradeoff, given no auth**: since there's no session or
token, the traditional CSRF story doesn't really apply — any client, friendly
or hostile, has equal standing to upload, update, or delete. No CORS headers are set,
so a script on another origin can't _read_ API responses, but a plain HTML
form can still POST an upload cross-origin (as it could against any
unauthenticated endpoint). This is a direct consequence of the "public,
no-auth" decision, not a separate bug.

## Project structure

```
drop-share/
├── worker/
│   ├── index.ts              Hono router: /api/*, /a/:id/*, static asset fallback
│   ├── lib/
│   │   ├── ids.ts             ULID generation/validation
│   │   ├── paths.ts           safe relative-path normalization (traversal defense)
│   │   ├── validation.ts      size-limit primitives (PayloadTooLargeError, SizeBudget)
│   │   ├── contentType.ts     extension → MIME, inline-vs-download allowlist
│   │   ├── zip.ts             central-directory validation + streaming safe extraction
│   │   ├── r2.ts               R2 listing/delete helpers
│   │   ├── artifactMeta.ts    .artifact.json parsing, token auth-state derivation
│   │   ├── slugify.ts         filename slugification used by file rename
│   │   └── http.ts            jsonOk/jsonError/escapeHtml
│   └── routes/
│       ├── upload.ts          POST /api/upload (all four modes)
│       ├── browse.ts          file bytes, markdown render, listing JSON, delete, rename
│       ├── update.ts          PATCH /api/artifact/:id (relabel and/or lock)
│       └── health.ts
├── src/                       React + Tailwind client (Vite)
│   ├── App.tsx                react-router: / and /a/:id/*
│   ├── index.css              Tailwind v4 entry + theme tokens (light/dark)
│   ├── routes/
│   │   ├── UploadPage.tsx     drop zone, ZIP choice, progress, result
│   │   └── ViewerPage.tsx     two-pane artifact viewer
│   ├── components/            Header, FileList, PreviewPane, ErrorToast, ProgressBar
│   └── lib/
│       ├── upload.ts          drag/drop + directory-entry traversal, XHR upload w/ progress
│       ├── artifact.ts        listing fetch, delete, add-files, preview selection, sorting
│       ├── hash.ts            derives a lock token from a password (SHA-1, artifact id as salt)
│       ├── tokens.ts          per-artifact token storage (localStorage), keyed by artifact id
│       └── format.ts          byte formatting, file glyphs
├── cli/                       published to npm as drop-and-share (zero runtime deps)
│   └── src/index.ts
├── worker/**/*.test.ts        vitest (Workers runtime) unit + integration tests
├── src/**/*.test.tsx          vitest (jsdom + Testing Library) component tests
├── .github/workflows/
│   └── publish-cli.yml        builds cli/ and runs `npm publish` on a cli-v* tag
├── .claude/skills/publish-artifact/SKILL.md  /publish-artifact in Claude Code (see below)
├── wrangler.jsonc
└── worker-configuration.d.ts  generated by `wrangler types` — do not hand-edit
```

## Local development

```bash
npm install
npm run dev          # starts the Cloudflare Vite plugin dev server (Worker + React app)
```

This runs entirely locally against a Miniflare-emulated R2 bucket — no
Cloudflare account or login is required for local development. Open
`http://localhost:5173` and drop a file. To exercise the API directly:

```bash
curl -F "mode=file" -F "files=@./photo.png" http://localhost:5173/api/upload
curl -F "mode=directory" -F "files=@index.html;filename=index.html" \
  -F "files=@style.css;filename=css/style.css" http://localhost:5173/api/upload
curl -X DELETE http://localhost:5173/api/artifact/<id>
```

Run the test suite and typecheck:

```bash
npm test        # both vitest projects: "worker" (real Workers runtime) + "client" (jsdom)
npm test -- --project worker   # just the Worker tests
npm test -- --project client   # just the React component tests
npm run build   # tsc -b && vite build — also serves as a full typecheck + production build
npm run lint
```

No secrets or `.dev.vars` are needed for this project — every configuration
value is a plain (non-secret) `vars` entry in `wrangler.jsonc`, since there is
no authentication token to store.

## The CLI

The `drop-share` CLI is published to npm as `drop-and-share` (the package
name; the command it installs is still `drop-share`), with zero runtime
dependencies (Node built-ins only: `fs`, `path`, global `fetch`/`FormData`).

**Use it with no install** (needs Node.js 18+):

```bash
npx drop-and-share upload ./photo.png --server https://your-domain
npx drop-and-share upload ./release.zip --extract --server https://your-domain
npx drop-and-share upload ./my-project/ --server https://your-domain
npx drop-and-share upload ./a.png ./b.png ./notes.md --server https://your-domain
```

Passing several paths bundles them into a single artifact (each path must be
a file, not a directory). Since paths are plain positional arguments, your
shell's normal filename tab-completion works for each one. If two files
share a basename, their parent directory name is prefixed to keep them
distinct (e.g. `a-logo.png`, `b-logo.png`).

**Or install it once** for a persistent `drop-share` binary on your PATH:

```bash
npm install -g drop-and-share
drop-share upload ./photo.png --server https://your-domain
```

`ARTIFACT_SERVER` can be set instead of passing `--server` every time. If
neither is given, the CLI defaults to `https://artifacts.msar.dev` — this
maintainer's own instance. Since that server has no authentication (see
"Security model" above), leaving `--server`/`ARTIFACT_SERVER` unset means
anyone running this published CLI uploads to _that_ instance by default.
Point `--server` at your own deployment if you don't want that.

**Publishing a new CLI version** (maintainers): push a tag matching
`cli-v*` (e.g. `git tag cli-v0.2.0 && git push --tags`), or run the
"Publish CLI" workflow manually from the Actions tab with a version input.
`.github/workflows/publish-cli.yml` syncs `cli/package.json`'s version to
the tag, builds it, and runs `npm publish`. This needs an `NPM_TOKEN` repo
secret — an npm access token with publish rights to the `drop-and-share`
package, added under **Settings → Secrets and variables → Actions**.

**Private artifacts**: `--private` locks-and-privatizes a new upload (needs
`--password`) or makes an existing one private (needs `--password`/`--token`
or a saved token); `--public` reverts it. The CLI prints the read-only `/s/`
share link after every upload.

```bash
npx drop-and-share upload ./site/ --password 'secret' --private --server https://your-domain
```

**Building and running the CLI locally**, without publishing:

```bash
cd cli
npm install
npm run build
node dist/index.js upload ../README.md --server http://localhost:5173
```

## Claude Code integration

This repo ships a [Claude Code](https://claude.com/claude-code) skill at
`.claude/skills/publish-artifact/SKILL.md`. With this project open in Claude
Code, typing `/publish-artifact <path>` runs `npx drop-and-share upload
<path>` and reports back the resulting artifact URL — a quick way to share
a file, ZIP, or build output straight from a Claude Code session.

It's project-scoped, so it's only available when this repo is open. To use
it from _any_ project instead, copy the same file to your personal skills
directory:

```bash
mkdir -p ~/.claude/skills/publish-artifact
cp .claude/skills/publish-artifact/SKILL.md ~/.claude/skills/publish-artifact/SKILL.md
```

Global skill installation is also possible with a single command, without needing a local copy of this repo:

```bash
# Curl / wget command to install the skill from this repo directly (no local copy needed):
curl -fsSL https://raw.githubusercontent.com/4msar/drop-share/main/.claude/skills/publish-artifact/SKILL.md -o ~/.claude/skills/publish-artifact/SKILL.md

# Or, if you prefer wget:
wget -qO ~/.claude/skills/publish-artifact/SKILL.md https://raw.githubusercontent.com/4msar/drop-share/main/.claude/skills/publish-artifact/SKILL.md
```

Install in specific project directories by replacing `~/.claude/skills` with the path to that project. The skill is self-contained and doesn't depend on anything else in this repo, so it can be copied to any project directory and used there.

```bash
# Install the skill in a specific project directory
mkdir -p /path/to/project/.claude/skills/publish-artifact
cp .claude/skills/publish-artifact/SKILL.md /path/to/project/.claude/skills/publish-artifact/SKILL.md
```

That's also how anyone else using Claude Code can pick it up — the file is
self-contained and doesn't depend on anything else in this repo.

### Recommended skills for this stack (optional, per-developer)

This project spans a React + Tailwind CSS v4 client and a Cloudflare Worker
(R2, Wrangler). Unlike `publish-artifact` above, the following aren't shipped
in this repo — they're general-purpose Claude Code skills installed
per-developer at `~/.claude/skills/`, so each contributor who wants them
installs their own copy:

- **`tailwindcss`** — Tailwind v4 utility-class reference:
    ```bash
    npx skills add hairyf/skills@tailwindcss
    ```
- **`cloudflare`**, **`wrangler`**, **`workers-best-practices`** — Cloudflare
  Workers/R2 platform reference, Wrangler CLI syntax, and a Workers
  production-best-practices checklist, all retrieval-first against
  Cloudflare's own docs rather than relying on the model's training data. Find
  and install the current versions with:
    ```bash
    npx skills find cloudflare workers
    ```
    (the [Skills CLI](https://skills.sh/), a package manager for Claude Code
    skills — `npx skills add <owner/repo>@<skill>` installs whatever it finds)

None of this is required to build, test, or deploy the project — it only
affects how Claude Code assists while working in this repo.

## Deploying

Via the **Deploy to Cloudflare** button above, or manually. Either way,
confirm these steps actually happened rather than assuming the button did
everything — it walks you through connecting your account and deploying the
Worker, but double-check the R2 bucket and domain below got set up:

1. Create the R2 bucket (name must match `bucket_name` in `wrangler.jsonc`,
   or edit it to match a bucket you already have):
    ```bash
    npx wrangler r2 bucket create drop-share-artifacts
    ```
2. Update `PUBLIC_BASE_URL` in `wrangler.jsonc` to your real domain.
3. Deploy:
    ```bash
    npm run deploy
    ```
4. In the Cloudflare dashboard, attach your domain to the Worker (**Workers &
   Pages → drop-share → Settings → Domains & Routes**), or add a `routes`
   entry to `wrangler.jsonc` and redeploy.
5. Verify: `curl https://your-domain/api/health`, then do a real upload
   through the browser UI and confirm the artifact URL it redirects to loads
   correctly over HTTPS.

This README does not claim these steps were run against a live Cloudflare
account in this session — only local (`wrangler dev` / Miniflare) verification
was performed. Treat the deploy steps as documentation to follow, and confirm
each one as you go.

## Known limitations

- **No Range/partial-content support** when serving files — every download
  serves the full body. Fine at a 10 MB artifact cap; would matter at larger
  sizes.
- **No authentication**, by design (see "Security model").
- **Artifact listings are not cached** (`Cache-Control: no-store` on
  `GET /api/artifact/:id`), so a deleted or updated artifact's contents
  reflect the change immediately on reload.
- **The viewer needs JavaScript.** Directory URLs serve the SPA shell, so a
  crawler or no-JS client sees an empty page rather than a file list, and
  first paint costs a JS parse plus one listing fetch. Accepted in exchange
  for a single React codebase across both pages.
- **A directory page view costs one extra R2 `list()`** (limit 1), used to
  confirm the artifact exists before serving the shell. Without it every
  `/a/<anything>/` would answer HTTP 200, which misleads link checkers and
  chat unfurlers.
- **Artifacts can be updated in place** (add new files, or overwrite
  existing ones by path — an update never deletes a file that isn't part
  of the new upload) via `/api/upload`'s optional `id` field, the viewer's
  Upload button, or the CLI's `update` command / auto-update-on-reupload.
  Individual file responses are served with
  `Cache-Control: public, max-age=0, must-revalidate` (not `immutable`),
  so a client revalidates against the file's ETag before using a cached
  copy — an update is reflected on the client's next load rather than
  staying stale for up to a year.
- **Zip64 (>4 GB entries) is not specially parsed** — irrelevant at a 10 MB
  cap, but a zip64 sentinel size is treated as "definitely over the limit"
  rather than actually decoded.
- File-count and size limits apply per upload; there's no cross-artifact
  rate limiting (e.g., no cap on how many artifacts one client can create per
  minute).
