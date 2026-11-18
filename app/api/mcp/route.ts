import {WebStandardStreamableHTTPServerTransport} from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import {db} from '@/lib/db';
import {CORS, preflight} from '@/lib/public/http';
import {createMcpServer} from '@/lib/public/mcp';

export const dynamic = 'force-dynamic';

/**
 * MCP over Streamable HTTP, stateless (a fresh server per request, JSON responses),
 * so it runs on serverless. Connect an MCP client to https://<beta-domain>/api/mcp.
 */
async function handle(req: Request): Promise<Response> {
  const server = createMcpServer(db());
  const transport = new WebStandardStreamableHTTPServerTransport({sessionIdGenerator: undefined, enableJsonResponse: true});
  await server.connect(transport);
  const res = await transport.handleRequest(req);
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(CORS)) headers.set(k, v);
  return new Response(res.body, {status: res.status, headers});
}

export const POST = handle;
export const GET = handle;
export const DELETE = handle;
export const OPTIONS = preflight;
