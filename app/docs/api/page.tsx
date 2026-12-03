import type { Metadata } from "next";
import { Code2, Globe, Lock, ShieldCheck } from "lucide-react";
import { Chip } from "@/components/ui/chip";
import { Panel, PanelHeader } from "@/components/ui/panel";
import {
  ADMIN_ENDPOINTS,
  ERROR_CODES,
  PUBLIC_ENDPOINTS,
  RATE_LIMITS,
  SUBMISSION_ENDPOINTS,
  type EndpointDoc,
} from "@/lib/api-docs";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "API reference",
  description: "Versioned REST API for the Sunbird plugin registry.",
};

function Method({ method }: { method: "GET" | "POST" }) {
  return (
    <span
      className={cn(
        "inline-flex w-14 justify-center rounded-xs px-1.5 py-0.5 font-mono text-[11px] font-medium",
        method === "GET" ? "bg-primary-container/60 text-on-primary-container" : "bg-secondary-container text-on-secondary-container",
      )}
    >
      {method}
    </span>
  );
}

function Endpoint({ endpoint }: { endpoint: EndpointDoc }) {
  return (
    <li className="space-y-3 border-b border-outline-variant p-4 last:border-b-0 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <Method method={endpoint.method} />
        <code className="text-sm text-on-surface">{endpoint.path}</code>
        <Chip className="ml-auto">{endpoint.auth}</Chip>
      </div>

      <p className="text-sm text-on-surface-variant">{endpoint.summary}</p>

      {endpoint.params?.length ? (
        <div className="overflow-x-auto rounded-sm border border-outline-variant">
          <table className="w-full min-w-[420px] text-left text-xs">
            <thead>
              <tr className="border-b border-outline-variant bg-surface-2/60 text-on-surface-variant">
                <th scope="col" className="px-3 py-2 font-medium">Field</th>
                <th scope="col" className="px-3 py-2 font-medium">Type</th>
                <th scope="col" className="px-3 py-2 font-medium">Notes</th>
              </tr>
            </thead>
            <tbody>
              {endpoint.params.map((param) => (
                <tr key={param.name} className="border-b border-outline-variant last:border-b-0">
                  <td className="px-3 py-2 font-mono text-[11px] text-on-surface">{param.name}</td>
                  <td className="px-3 py-2 font-mono text-[11px] text-on-surface-variant">{param.type}</td>
                  <td className="px-3 py-2 text-on-surface-variant">{param.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      <p className="text-xs text-on-surface-variant">
        <span className="font-medium text-on-surface">Returns </span>
        {endpoint.returns}
      </p>

      {endpoint.notes?.length ? (
        <ul className="list-inside list-disc space-y-0.5 text-xs text-on-surface-variant">
          {endpoint.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}

function EndpointGroup({ title, description, endpoints }: { title: string; description: string; endpoints: EndpointDoc[] }) {
  return (
    <Panel className="overflow-hidden">
      <PanelHeader title={title} description={description} />
      <ul>
        {endpoints.map((endpoint) => (
          <Endpoint key={`${endpoint.method}-${endpoint.path}`} endpoint={endpoint} />
        ))}
      </ul>
    </Panel>
  );
}

export default function ApiDocsPage() {
  return (
    <div className="space-y-8">
      <header className="space-y-3 border-b border-outline-variant pb-6">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-3xl font-medium tracking-tight sm:text-4xl">Registry API</h1>
          <Chip tone="primary">v1</Chip>
        </div>
        <p className="max-w-3xl text-[15px] leading-relaxed text-on-surface-variant">
          A versioned JSON API over the published catalog. It is designed so a marketplace — such as
          a future Discord integration — can list plugins, read metadata and obtain install URLs
          without using the website.
        </p>
        <div className="flex flex-wrap gap-2 text-xs text-on-surface-variant">
          <Chip>
            <Globe aria-hidden="true" className="size-3.5" />
            Same origin as the site
          </Chip>
          <Chip>
            <ShieldCheck aria-hidden="true" className="size-3.5" />
            Published plugins only
          </Chip>
          <Chip>
            <Lock aria-hidden="true" className="size-3.5" />
            Bearer authentication for writes
          </Chip>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel>
          <PanelHeader title="Authentication" />
          <div className="space-y-3 p-4 text-sm text-on-surface-variant sm:p-5">
            <p>
              Public endpoints need no credentials. Protected endpoints accept either the registry
              session cookie (same-origin browser requests) or a Firebase ID token:
            </p>
            <pre className="overflow-x-auto rounded-sm bg-surface-2 p-3 text-[11px] text-on-surface">
{`Authorization: Bearer <firebase-id-token>`}
            </pre>
            <p>
              Obtain an ID token from the client SDK after signing in with GitHub, or call the
              endpoints from the website, which sends its own session.
            </p>
            <p>
              Authorization is decided on the server from the immutable GitHub account ID. Roles are
              never read from the request body.
            </p>
          </div>
        </Panel>

        <Panel>
          <PanelHeader title="Response shape" />
          <div className="space-y-3 p-4 text-sm text-on-surface-variant sm:p-5">
            <pre className="overflow-x-auto rounded-sm bg-surface-2 p-3 text-[11px] text-on-surface">
{`{
  "data": [ … ],
  "pagination": {
    "page": 1, "limit": 20, "total": 3, "hasMore": false
  },
  "meta": { "version": "v1", "generatedAt": "…" }
}`}
            </pre>
            <p>Errors always use the same envelope:</p>
            <pre className="overflow-x-auto rounded-sm bg-surface-2 p-3 text-[11px] text-on-surface">
{`{
  "error": {
    "code": "not_found",
    "message": "Plugin not found.",
    "requestId": "…"
  }
}`}
            </pre>
            <p className="text-xs">Every response carries an X-Request-Id header.</p>
          </div>
        </Panel>
      </div>

      <EndpointGroup title="Catalog" description="Read-only, published and unsuspended plugins." endpoints={PUBLIC_ENDPOINTS} />
      <EndpointGroup title="Submissions" description="Developer endpoints. Writes require a session or bearer token." endpoints={SUBMISSION_ENDPOINTS} />
      <EndpointGroup title="Administration" description="Restricted to authorized Sunbird maintainers." endpoints={ADMIN_ENDPOINTS} />

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel>
          <PanelHeader title="Rate limits" description="Per server instance, with download deduplication in Firestore." />
          <dl className="divide-y divide-outline-variant px-4 sm:px-5">
            {RATE_LIMITS.map((entry) => (
              <div key={entry.scope} className="flex items-start justify-between gap-4 py-2.5">
                <dt className="text-xs text-on-surface">{entry.scope}</dt>
                <dd className="text-right text-xs text-on-surface-variant">{entry.limit}</dd>
              </div>
            ))}
          </dl>
        </Panel>

        <Panel>
          <PanelHeader title="Error codes" />
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-outline-variant text-on-surface-variant">
                  <th scope="col" className="px-4 py-2 font-medium">Status</th>
                  <th scope="col" className="px-4 py-2 font-medium">Code</th>
                  <th scope="col" className="px-4 py-2 font-medium">Meaning</th>
                </tr>
              </thead>
              <tbody>
                {ERROR_CODES.map((entry) => (
                  <tr key={entry.code} className="border-b border-outline-variant last:border-b-0">
                    <td className="px-4 py-2 font-mono">{entry.status}</td>
                    <td className="px-4 py-2 font-mono text-[11px]">{entry.code}</td>
                    <td className="px-4 py-2 text-on-surface-variant">{entry.meaning}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      <Panel>
        <PanelHeader title="Example" description="List trending plugins and install the first one." />
        <div className="space-y-3 p-4 sm:p-5">
          <pre className="overflow-x-auto rounded-sm bg-surface-2 p-3 text-[11px] text-on-surface">
{`const response = await fetch("https://your-registry.example/api/v1/plugins/trending?limit=5");
const { data, meta } = await response.json();

const plugin = data[0];
console.log(plugin.name, plugin.version, plugin.downloads.total);

// plugin.installUrl always points at the registry download endpoint,
// which redirects to the artifact pinned to the approved commit.
const artifact = await fetch(plugin.installUrl, { redirect: "follow" });`}
          </pre>
          <p className="text-xs text-on-surface-variant">
            JSON responses are never cached by intermediaries (<code>Cache-Control: no-store</code>).
            Install URLs are absolute and derived from the deployment origin.
          </p>
        </div>
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel>
          <PanelHeader title="CORS" />
          <div className="space-y-2 p-4 text-sm text-on-surface-variant sm:p-5">
            <p>
              Cross-origin access is limited to origins listed in{" "}
              <code className="text-xs">API_ALLOWED_ORIGINS</code>. Preflight requests return the
              allowed methods and headers for those origins only.
            </p>
            <p className="text-xs">Requests from the registry's own origin do not need CORS.</p>
          </div>
        </Panel>

        <Panel>
          <PanelHeader title="Versioning" />
          <div className="space-y-2 p-4 text-sm text-on-surface-variant sm:p-5">
            <p>
              The path carries the version (<code className="text-xs">/api/v1</code>). Fields may be
              added, but existing field names, types and status codes will not change within v1.
            </p>
            <p className="text-xs">
              A breaking change ships as <code className="text-xs">/api/v2</code> with both versions
              served during a migration window.
            </p>
          </div>
        </Panel>
      </div>

      <div className="flex items-start gap-3 rounded-md border border-outline-variant bg-surface-1 p-4 text-xs text-on-surface-variant">
        <Code2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
        <p>
          The Discord marketplace integration is not part of this release. These endpoints are the
          contract it will use: catalog, search, metadata and install URLs.
        </p>
      </div>
    </div>
  );
}
