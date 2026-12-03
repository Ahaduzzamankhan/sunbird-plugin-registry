/** URLs for repo-backed records, built from validated parts only. */
export function commitUrl(record: {
  source: "github" | "gist";
  repository: string;
  commitSha: string;
}): string {
  return record.source === "gist"
    ? `${record.repository}/${record.commitSha}`
    : `${record.repository}/commit/${record.commitSha}`;
}

export function repositoryLabel(record: { source: "github" | "gist"; repoOwner: string; repoName: string }): string {
  return record.source === "gist" ? `gist ${record.repoName}` : `${record.repoOwner}/${record.repoName}`;
}
