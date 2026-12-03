# Sunbird Plugin Registry

The registry for [Sunbird](https://github.com/sunbird-tools/sunbird) plugins. Developers submit a
GitHub repository containing a prebuilt plugin bundle; the registry inspects it at a pinned commit;
an authorized maintainer approves it; the plugin then appears in the public catalog and the
versioned API.

Stack: Next.js (App Router) · TypeScript · Tailwind CSS · Firebase Authentication · Cloud Firestore ·
Firebase Admin SDK · GitHub App + REST API. Deployable to Vercel or any Node host that runs Next.js.

## How it works

1. **Sign in.** GitHub OAuth runs server-side. The browser is sent to GitHub, the callback exchanges
   the one-time code for a user token, confirms the account against the GitHub API, and issues an
   HttpOnly session cookie. The client secret never reaches the browser.
2. **Submit.** A developer submits a name, description and repository URL. The server parses the URL
   against a strict GitHub allowlist, resolves the repository's default branch, pins the current
   commit, reads `sunbird.plugin.json` (optional) and `package.json`, locates the compiled JavaScript
   under `dist/`, checks that the file is plain JavaScript within the size limit, and computes a
   SHA-256 checksum. Nothing is built and no repository code is executed.
3. **Review.** The submission is stored with its validation results. Any authorized maintainer can
   approve, request changes or reject it. The reviewer's GitHub account ID, decision, timestamp and
   reviewed commit are recorded.
4. **Publish.** Approval runs in a Firestore transaction that creates the public plugin record and the
   approval record together. A plugin cannot become public any other way.
5. **Install.** The catalog and API serve only published, non-suspended plugins. The install URL is a
   registry endpoint that records the install and redirects to the raw artifact at the approved
   commit.

## Quick start

```bash
npm install
cp .env.example .env.local     # then fill in the values
npm run dev                    # http://127.0.0.1:3000
```

Until the server credentials are set, the app renders a configuration notice instead of data. The
registry never fabricates catalog content.

## Setup

### 1. Firebase

1. Create (or reuse) a Firebase project and add a Web app. Copy the web config into the
   `NEXT_PUBLIC_FIREBASE_*` variables.
2. **Authentication → Sign-in method → GitHub.** The registry performs the OAuth exchange itself, so
   the GitHub App's client ID and client secret are used by the server (see below). Add `localhost`
   and your production domain under **Authentication → Settings → Authorized domains**.
3. **Project settings → Service accounts → Generate new private key.** Set
   `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL` and `FIREBASE_PRIVATE_KEY` (keep the `\n`
   newlines inside the quoted value), or set `FIREBASE_SERVICE_ACCOUNT_JSON` to the whole JSON.
4. Deploy the rules and indexes:

   ```bash
   npx firebase-tools deploy --only firestore:rules,firestore:indexes --project <project-id>
   ```

   Or paste `firestore.rules` and `firestore.indexes.json` in the Firebase console.
5. In the Firestore console, add a **TTL policy** on the `downloads` collection, field `expiresAt`,
   so per-request deduplication records expire automatically.

### 2. GitHub App

Create a GitHub App (Settings → Developer settings → GitHub Apps → New GitHub App):

- **Homepage URL:** your registry URL.
- **Webhook:** disabled. The registry does not receive webhooks.
- **Repository permissions:** *Metadata* = read, *Contents* = read. Nothing else, no write access.
- **Where can it be installed:** any account.
- Generate a private key, and note the App ID and the URL slug (`https://github.com/apps/<slug>`).

Set `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY` and `GITHUB_APP_SLUG`.

The App is used to read repositories that a developer has installed it on, including private ones.
Submissions are accepted when the signed-in account owns the repository, or when the App is installed
on it by that same account. A repository in an organization needs the App installation.

### 3. Sign-in

Sign-in uses the same GitHub App as an OAuth client:

1. In the App settings, copy the **Client ID**.
2. Open **Client secrets → Generate a new client secret** and copy the value.
3. Set `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`.
4. Register the callback URL under **User authorization callback URL**:
   `{origin}/api/auth/github/callback` (for example
   `https://registry.example.com/api/auth/github/callback`). Add `http://localhost:3000/api/auth/github/callback`
   for local development.
5. Set `AUTH_STATE_SECRET` to at least 32 random characters (`openssl rand -hex 32`).

Without `GITHUB_CLIENT_SECRET`, the sign-in page shows a configuration notice and the callback
redirects to `/signin?error=unconfigured` instead of contacting GitHub.

### 4. Maintainers

Authorization uses immutable account IDs, not usernames:

```bash
npm run maintainers -- octocat hubot
# MAINTAINER_GITHUB_IDS=1234567,2345678
```

Put the result in `MAINTAINER_GITHUB_IDS`. When the variable is empty, **nobody** is a maintainer;
admin routes and endpoints stay closed. Renaming a GitHub account does not change who can review.

### 5. Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_FIREBASE_*` | Yes | Firebase web config (public). The API key also mints session cookies server-side. |
| `FIREBASE_PROJECT_ID` | Yes | Admin SDK project. |
| `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | Yes | Admin SDK service account (or use `FIREBASE_SERVICE_ACCOUNT_JSON`). |
| `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY` | Yes | GitHub App authentication for repository inspection. |
| `GITHUB_APP_SLUG` | Recommended | Renders the App installation link in the submission form. |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | Yes | The same App's OAuth client, used by the first-party sign-in handler. |
| `AUTH_STATE_SECRET` | Yes | 32+ random characters that sign the OAuth state cookie. |
| `GITHUB_TOKEN` | No | Read-only token for public repositories the App is not installed on. |
| `MAINTAINER_GITHUB_IDS` | Yes | Comma-separated immutable GitHub IDs allowed to review. |
| `APP_ORIGIN` | No | Canonical origin for absolute install URLs. Empty derives it from the request. |
| `API_ALLOWED_ORIGINS` | No | Comma-separated cross-origin browser origins allowed to call `/api/v1`. |
| `IP_HASH_SALT` | Yes in production | Salt for hashing IP addresses used in download deduplication. |

Every variable is documented in `.env.example`.

## Deploy to Vercel

1. Push the repository to GitHub.
2. In Vercel, choose **Add New Project** and import the repository. Framework preset: **Next.js**.
   Build command `npm run build`, install command `npm install`, no custom output directory.
3. Add every variable from `.env.example` under **Settings → Environment Variables** for
   **Production** (and **Preview** if you test there). Use a single-line quoted value for the private
   keys with `\n` escapes.
4. Leave `APP_ORIGIN` empty so the app derives the public origin from Vercel's forwarded host headers.
   Set it only if you need a fixed canonical domain.
5. In the GitHub App settings, add `https://<your-production-domain>/api/auth/github/callback` as the
   user authorization callback URL. GitHub does not accept wildcards, so preview deployments with
   random URLs cannot complete sign-in unless you assign a stable preview domain and register it too.
6. Deploy. Route handlers run on the Node.js runtime; do not switch them to Edge, because the
   Firebase Admin SDK and `node:crypto` signing need Node.

The full checklist, including Firebase App Hosting and self-hosting, is in
[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Repository contract

```text
plugin-repository/
├── src/                     # sources, never used by the registry
├── dist/
│   └── plugin.js            # compiled bundle, the install artifact
├── package.json
└── sunbird.plugin.json      # optional metadata
```

- The artifact must be **compiled JavaScript** committed under `dist/`. `.ts`, `.tsx`, `.mts` and
  `.cts` files are rejected.
- Entry resolution order: `entry` in `sunbird.plugin.json` → `main` in `package.json` →
  `dist/plugin.js` → `dist/index.js` → the only `.js` file under `dist/`. If several candidates
  remain, the submission fails and asks for an explicit `entry`.
- An entry outside `dist/` is accepted but flagged with a warning.
- Size limit: 2 MB. Files must be UTF-8 text and must parse as JavaScript (the check compiles the
  source in a throwaway function; it never calls it).
- Metadata is read from `sunbird.plugin.json` when present. Otherwise the registry falls back to
  Sunbird's `// @description`, `// @version`, `// @author` and `// @permissions` header comments.
- Public gists are supported when they contain the manifest and a `dist/` JavaScript file.

```json
{
  "name": "Clear URLs",
  "version": "1.2.0",
  "entry": "dist/plugin.js",
  "permissions": ["http"],
  "minSunbird": "1.0.0"
}
```

The registry does not run `npm install`, does not run build scripts, and does not execute the
artifact. The developer compiles with their own tooling and commits the output.

### Publishing an update

The plugin's owner submits the same name again with the new commit. The catalog keeps serving the
approved version until a maintainer approves the update; approval replaces the pinned commit,
checksum and version while keeping install counts, the feature flag and the audit trail. Only the
owner can submit an update for an existing name. A different account submitting the same name is
rejected.

## Security model

- All database access happens server-side with the Admin SDK. Firestore rules deny client writes and
  expose only published plugin documents.
- Maintainer status is derived from `MAINTAINER_GITHUB_IDS` on every request. A username, role or ID
  sent by a client is never trusted.
- The GitHub client secret stays on the server. The OAuth state cookie is HttpOnly, signed and
  short-lived; only same-origin paths are accepted as a post-sign-in destination.
- Repository URLs must be `https://github.com/{owner}/{repo}` or a public gist. Only `api.github.com`
  and the two GitHub raw hosts are ever fetched, so user input cannot cause SSRF.
- Artifacts are pinned to a commit SHA. The stored install URL contains that SHA, so later pushes do
  not change an approved version.
- Approval is a transaction: submission status, plugin publication, approval record and audit log are
  written together. Duplicate approvals by the same reviewer are impossible (deterministic record ID).
- Mutations authenticated by the session cookie require a same-origin request. Bearer tokens are
  verified with revocation checks.
- GitHub rate limits are surfaced as `429` with `Retry-After`.
- Audit logs record every approval, rejection, change request, suspension, restoration and feature
  change.
- Secrets live only in the server environment. Nothing sensitive is exposed to the browser.

## Downloads and ranking

- `GET /api/v1/plugins/{id}/download` records the install and returns a `302` to the pinned artifact.
- One install is counted per client, per plugin, per 10 minutes. The dedupe key is a salted hash of
  the client IP; raw addresses are never stored.
- Each plugin keeps total installs plus a per-day counter for the last 14 days.
- **Trending** is the sum of recorded installs over the last 7 days. Ties break on total installs,
  then on publish date. No synthetic weighting is applied.
- **Most downloaded** is lifetime recorded installs. **Recently added** is publish date, newest first.
- **Featured** is curated by maintainers; it is not automatic.

## Data model

Collections: `users`, `plugins`, `submissions`, `approvals`, `downloads`, `featured`, `auditLogs`.
Full field lists, indexes and rule rationale: [docs/DATABASE.md](docs/DATABASE.md).

## API

Public catalog, submissions and administration endpoints live under `/api/v1`. The complete
reference — authentication, parameters, schemas, error codes, rate limits, CORS — is in
[docs/API.md](docs/API.md) and rendered at `/docs/api`.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the development server. |
| `npm run build` | Production build. |
| `npm start` | Serve the production build. |
| `npm run typecheck` | TypeScript, no emit. |
| `npm run maintainers` | Resolve maintainer GitHub IDs for `MAINTAINER_GITHUB_IDS`. |

## Documentation

- [API reference](docs/API.md)
- [Database schema, indexes and rules](docs/DATABASE.md)
- [Deployment guide](docs/DEPLOYMENT.md)
