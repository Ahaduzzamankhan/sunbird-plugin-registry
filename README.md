# Sunbird Plugin Registry

The registry for [Sunbird](https://github.com/sunbird-tools/sunbird) plugins. A developer submits a GitHub repository containing a prebuilt bundle under `dist/`; the registry pins a commit, validates the artifact without executing it, and a maintainer approves it. Only approved plugins reach the catalog and the versioned API.

Plugins must commit compiled JavaScript under `dist/`; TypeScript sources are rejected. Missing credentials show a setup notice instead of data, and secrets stay server-side.

Stack: Next.js, TypeScript, Tailwind, Firebase Auth, Firestore, GitHub App.

```bash
npm install
cp .env.example .env.local   # fill in the values
npm run dev
```

Guides: [API](docs/API.md) · [Database](docs/DATABASE.md) · [Deployment](docs/DEPLOYMENT.md)
