#!/usr/bin/env node
/**
 * Resolves the maintainers' immutable GitHub account IDs.
 *
 * Usage: npm run maintainers -- <login> [<login> ...]
 * Optional: GITHUB_TOKEN=... npm run maintainers -- <login> ...   (higher rate limit)
 *
 * Copy the printed MAINTAINER_GITHUB_IDS line into the environment. The
 * registry authorizes by account ID, not by username, so renames do not change
 * who can review.
 */

const LOGINS = process.argv
  .slice(2)
  .map((login) => login.trim())
  .filter(Boolean);

async function main() {
  if (LOGINS.length === 0) {
    console.error("Usage: npm run maintainers -- <github-login> [<github-login> ...]");
    process.exitCode = 1;
    return;
  }

  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "sunbird-plugin-registry-setup",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

  const results = [];
  for (const login of LOGINS) {
    const response = await fetch(`https://api.github.com/users/${encodeURIComponent(login)}`, { headers });
    if (!response.ok) {
      console.error(`Could not resolve @${login}: GitHub returned ${response.status}.`);
      process.exitCode = 1;
      return;
    }
    const profile = await response.json();
    if (!profile || typeof profile.id !== "number") {
      console.error(`GitHub returned no account id for @${login}.`);
      process.exitCode = 1;
      return;
    }
    results.push({ login: profile.login, id: String(profile.id) });
  }

  console.table(results);
  console.log("");
  console.log("Add this to your environment:");
  console.log(`MAINTAINER_GITHUB_IDS=${results.map((entry) => entry.id).join(",")}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
