# Deployment

The registry is a Next.js App Router application with server-side Firebase Admin and GitHub App
access. It runs on Vercel and on any Node.js host that can serve Next.js. It is **not** a static site:
server routes, session cookies and Firestore writes are required.

## 0. Prerequisites

- Node.js 20 or newer
- A Firebase project with Firestore and Authentication
- A GitHub account that can create a GitHub App
- The GitHub accounts (or numeric IDs) of the people who will review submissions

## 1. Firebase

1. Add a Web app to the project and copy the config into `NEXT_PUBLIC_FIREBASE_*`.
2. Enable **Authentication → Sign-in method → GitHub**. Firebase only needs the provider enabled; the
   registry performs the GitHub OAuth exchange itself, so the client ID and client secret live in the
   server environment (see section 2 and section 4):
   - Use the GitHub App's **Client ID** and **Client secret** (App settings → *Client secrets*).
   - Register `{origin}/api/auth/github/callback` under the App's *User authorization callback URL*.
     Add one URL per origin you actually use (local, production, and a stable preview domain if you
     need sign-in on previews). GitHub does not accept wildcards.
   - Firebase's `https://<project-id>.firebaseapp.com/__/auth/handler` is not used.
3. Under **Authentication → Settings → Authorized domains**, add `localhost` and the production
   domain (and any stable preview domain).
4. Create a service account: **Project settings → Service accounts → Generate new private key**.
   Put the values in `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL` and `FIREBASE_PRIVATE_KEY`.
5. Deploy rules and indexes:

   ```bash
   npx firebase-tools login
   npx firebase-tools deploy --only firestore:rules,firestore:indexes --project <project-id>
   ```

6. Add the TTL policy: Firestore → **TTL** → create a policy for collection `downloads`, field
   `expiresAt`, no other filter. Without it deduplication records accumulate (the counter still works).

## 2. GitHub App

GitHub → Settings → Developer settings → GitHub Apps → **New GitHub App**.

| Setting | Value |
| --- | --- |
| Homepage URL | Your registry origin |
| Identifying and authorizing users | Client ID + client secret; callback `{APP_ORIGIN}/api/auth/github/callback` |
| Webhook | Inactive |
| Repository permissions | Metadata: read · Contents: read |
| Account permissions | None |
| Where can this be installed? | Any account |

Generate a private key. Set:

```
GITHUB_APP_ID=<app id>
GITHUB_APP_PRIVATE_KEY="-----BEGIN RSA PRIVATE KEY-----\n...\n-----END RSA PRIVATE KEY-----\n"
GITHUB_APP_SLUG=<slug from https://github.com/apps/<slug>>
```

The registry requests an installation token per repository, caches it for 55 minutes, and never asks
for write access. Developers install the App on repositories they do not own personally, and the App
installation is part of the ownership check.

## 3. Maintainers

```bash
npm run maintainers -- <github-login> [<github-login> ...]
```

This resolves the immutable account IDs for the logins you pass it and prints a
`MAINTAINER_GITHUB_IDS=…` line. Store it in the environment. If the variable is empty, every admin
route returns the "maintainers only" page and every admin API returns `403`.

> The App API requires outbound access to `api.github.com`, `raw.githubusercontent.com` and
> `gist.githubusercontent.com`.

## 4. Environment

Set these in the hosting provider (Vercel → Project → Settings → Environment Variables). Full
descriptions are in `.env.example`.

```
NEXT_PUBLIC_FIREBASE_API_KEY
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
NEXT_PUBLIC_FIREBASE_PROJECT_ID
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID
NEXT_PUBLIC_FIREBASE_APP_ID

FIREBASE_PROJECT_ID
FIREBASE_CLIENT_EMAIL
FIREBASE_PRIVATE_KEY

GITHUB_APP_ID
GITHUB_APP_SLUG
GITHUB_APP_PRIVATE_KEY

GITHUB_CLIENT_ID
GITHUB_CLIENT_SECRET
AUTH_STATE_SECRET=<openssl rand -hex 32>

MAINTAINER_GITHUB_IDS
APP_ORIGIN=https://registry.example.com
API_ALLOWED_ORIGINS=
IP_HASH_SALT=<openssl rand -hex 32>
```

Notes:

- `APP_ORIGIN` must have no trailing slash. Leave it empty to derive the origin from each request
  (correct for Vercel production and previews). When set, it is used for absolute install URLs and as
  an additional allowed origin for cookie-authenticated writes.
- Multi-line private keys: keep them as a single quoted value with `\n` escapes. The code converts
  them back to newlines.
- `API_ALLOWED_ORIGINS` is only needed when a browser on another origin calls the API. Server-side
  integrations do not need CORS at all.

## 5. Vercel

1. Push the repository to GitHub.
2. Vercel → **Add New Project** → import the repository. Framework: Next.js. Build command
   `npm run build`. No custom output directory.
3. Add the environment variables for Production (and Preview if you test there). Set
   `GITHUB_CLIENT_SECRET` to the value generated in the GitHub App settings.
4. Leave `APP_ORIGIN` empty. The sign-in routes derive the origin from Vercel's
   `x-forwarded-host`/`x-forwarded-proto` headers, so production and preview hosts each build the
   correct `redirect_uri`.
5. Register the exact callback URL for every origin you use under the GitHub App's *User
   authorization callback URL*. GitHub does not accept wildcards, so a preview deployment with a
   random URL cannot complete sign-in unless you assign a stable preview domain.
6. Deploy. The app uses Node.js serverless functions; do not switch route handlers to the Edge
   runtime — the Firebase Admin SDK and `node:crypto` signing need Node.
7. Add the production domain (and any stable preview domain) to Firebase Authentication →
   Settings → Authorized domains.

### Firebase App Hosting / other Node hosts

Firebase App Hosting can run this Next.js app directly; use the same environment variables and make
sure `APP_ORIGIN` matches the App Hosting domain. A plain Node host works with:

```bash
npm ci
npm run build
npm start
```

Do not use `next export`: the application depends on server-side Firebase and GitHub calls.

## 6. Post-deploy verification

Run these with real credentials; they cannot be verified without them.

1. `/` shows the empty state ("No plugins published yet") or the catalog — not the configuration
   notice.
2. `/signin` opens GitHub, returns to `/dashboard`, and the header shows your GitHub username.
3. `POST /api/v1/submissions` with a repository you own passes inspection and appears in
   `/admin` for a maintainer.
4. Approving it publishes the plugin: it appears in `/plugins` and `GET /api/v1/plugins`.
5. `GET /api/v1/plugins/{id}/download` returns `302` with checksum headers; the install counter
   increases once, and a second request within 10 minutes does not increase it again.
6. Suspending the plugin makes `GET /api/v1/plugins/{id}` return `404` and removes it from the
   catalog.
7. A second maintainer's approval of the same submission returns `409`, as does a second approval by
   the same maintainer.
8. Cross-origin `POST` with the session cookie and a foreign `Origin` returns `403`.

## 7. Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| "Server configuration required" | Admin credentials missing or malformed. Check `firebaseConfigurationProblem()` output on the page and the private-key newlines. |
| `/signin?error=oauth_unconfigured` | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` or `AUTH_STATE_SECRET` is missing. Generate the client secret in GitHub App settings → *Client secrets*, set all three, and redeploy. The server log names the missing variables. |
| `/signin?error=unconfigured` after returning from GitHub | The callback has no `GITHUB_CLIENT_SECRET`. Same fix as above. |
| `/signin?error=state` | The state cookie expired, was cleared, or the callback host differs from the host that started sign-in. Make sure the same origin is used for both legs and that the callback URL is registered. |
| `/signin?error=failed` | The code exchange or session creation failed. Check the server log; a mismatched `redirect_uri` or a revoked client secret is the usual cause. |
| Sign-in popup closes, then "The server could not start a session" | `FIREBASE_*` service account values are wrong, or `createSessionCookie` was refused. The server logs the request id. |
| `auth/unauthorized-domain` | Add the domain in Firebase Authentication → Settings → Authorized domains. |
| `auth/operation-not-allowed` | GitHub provider is not enabled in Firebase Authentication. |
| Submission says the repository cannot be read | The repo is private and the App is not installed, or the App lacks Contents: read. Check the installation and permissions. |
| "GitHub App private key could not be used" | `GITHUB_APP_PRIVATE_KEY` is truncated or has literal newlines instead of `\n`. |
| Admin page says "Maintainers only" | `MAINTAINER_GITHUB_IDS` is empty or does not contain your numeric GitHub ID. Run `npm run maintainers`. |
| Firestore "index required" error | Deploy `firestore.indexes.json`. Index builds can take a few minutes. |
| Downloads never increase | Requests are deduplicated within 10 minutes per client, or the plugin is suspended. Check the admin plugin page. |
| `429 github_rate_limited` | App JWT requests are limited per app; unauthenticated reads are limited per IP. Set `GITHUB_TOKEN` for extra headroom on public repositories. |

## 8. Operations

- **Rotate** the Firebase service account and GitHub App key by replacing the environment values and
  redeploying. No code changes are needed.
- **Suspend** a plugin instead of deleting it; the record, checksum and audit trail remain.
- **Backups**: enable Firestore backups or scheduled exports for the project.
- **Monitoring**: server errors are logged with the request id returned in the API response. The
  admin dashboard shows the most recent installs per plugin.
- **Scale**: search and trending scan up to 500 published plugins (`CATALOG_SCAN_LIMIT` in
  `lib/plugins/repository.ts`). Beyond that, add a search index and a materialized trending field
  written by a scheduled job.
