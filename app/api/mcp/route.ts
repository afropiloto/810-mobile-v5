import crypto from 'node:crypto';
import {NextRequest, NextResponse} from 'next/server';
import {
  buildDataThesisSnapshot,
  buildMcpCorsHeaders,
  getPublicBaseUrl,
  handleMcpRpcMessage,
  type JsonRpcRequest,
  MCP_INSTRUCTIONS,
  MCP_PROMPTS,
  MCP_RESOURCES,
  MCP_SERVER_INFO,
  MCP_TOOLS,
  SUPPORTED_MCP_PROTOCOL_VERSIONS,
} from '@/lib/mcp-server';
import {ensureStoreHydrated} from '@/lib/server-store';
import {checkRateLimit, getClientIp} from '@/lib/session-auth';

export const dynamic = 'force-dynamic';

/**
 * Remote Streamable HTTP MCP endpoint for 810 / LockIn Attention Markets.
 * Plug directly into Claude Custom Connectors, Claude Code, ChatGPT, or Cursor.
 */
function isMcpAuthorized(req: NextRequest): boolean {
  const configuredKey = process.env.MCP_API_KEY?.trim();
  // Open read-only discovery until MCP_API_KEY is configured for gated B2B access
  if (!configuredKey) return true;

  const authHeader = req.headers.get('authorization');
  const bearer =
    authHeader && authHeader.toLowerCase().startsWith('bearer ')
      ? authHeader.slice(7).trim()
      : null;
  const apiKey = req.headers.get('x-api-key')?.trim() || bearer;
  if (!apiKey) return false;

  const a = Buffer.from(configuredKey, 'utf8');
  const b = Buffer.from(apiKey, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, {
    status: 204,
    headers: buildMcpCorsHeaders(req),
  });
}

export async function GET(req: NextRequest) {
  if (!isMcpAuthorized(req)) {
    return NextResponse.json(
      {ok: false, error: 'Unauthorized MCP client.'},
      {status: 401, headers: buildMcpCorsHeaders(req)}
    );
  }

  const clientIp = getClientIp(req);
  if (!checkRateLimit(`mcp-get:${clientIp}`, 120, 60_000)) {
    return NextResponse.json(
      {ok: false, error: 'Rate limit exceeded.'},
      {status: 429, headers: buildMcpCorsHeaders(req)}
    );
  }

  const accept = (req.headers.get('accept') || '').toLowerCase();
  if (
    accept.includes('text/event-stream') &&
    !accept.includes('application/json')
  ) {
    const encoder = new TextEncoder();
    let heartbeat: ReturnType<typeof setInterval> | null = null;
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode(': connected\n\n'));
        heartbeat = setInterval(() => {
          try {
            controller.enqueue(encoder.encode(': ping\n\n'));
          } catch {
            if (heartbeat) clearInterval(heartbeat);
          }
        }, 15000);
        req.signal.addEventListener('abort', () => {
          if (heartbeat) clearInterval(heartbeat);
          try {
            controller.close();
          } catch {
            // Stream already closed by client
          }
        });
      },
      cancel() {
        if (heartbeat) clearInterval(heartbeat);
      },
    });

    return new Response(stream, {
      status: 200,
      headers: buildMcpCorsHeaders(req, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      }),
    });
  }

  await ensureStoreHydrated();
  const baseUrl = getPublicBaseUrl(req);
  const thesis = buildDataThesisSnapshot(baseUrl);

  return NextResponse.json(
    {
      ok: true,
      transport: 'streamable-http',
      protocolVersions: SUPPORTED_MCP_PROTOCOL_VERSIONS,
      serverInfo: MCP_SERVER_INFO,
      instructions: MCP_INSTRUCTIONS,
      endpoint: `${baseUrl}/api/mcp`,
      discoveryUrl: `${baseUrl}/.well-known/mcp.json`,
      llmsTxtUrl: `${baseUrl}/llms.txt`,
      privacyPolicyUrl: `${baseUrl}/privacy`,
      termsOfServiceUrl: `${baseUrl}/terms`,
      authRequired: Boolean(process.env.MCP_API_KEY?.trim()),
      liveMarketsCount: thesis.currentStage.liveSummary.liveMarkets,
      currentStage: thesis.currentStage,
      proprietaryDataAssetsCreated: thesis.proprietaryDataAssetsCreated,
      phase2CommercialRoadmap: thesis.phase2CommercialRoadmap,
      tools: MCP_TOOLS.map((t) => ({name: t.name, description: t.description})),
      resources: MCP_RESOURCES.map((r) => ({uri: r.uri, name: r.name})),
      prompts: MCP_PROMPTS.map((p) => ({
        name: p.name,
        description: p.description,
      })),
    },
    {status: 200, headers: buildMcpCorsHeaders(req)}
  );
}

export async function POST(req: NextRequest) {
  if (!isMcpAuthorized(req)) {
    return NextResponse.json(
      {
        jsonrpc: '2.0',
        id: null,
        error: {code: -32001, message: 'Unauthorized MCP client.'},
      },
      {status: 401, headers: buildMcpCorsHeaders(req)}
    );
  }

  const clientIp = getClientIp(req);
  if (!checkRateLimit(`mcp-post:${clientIp}`, 120, 60_000)) {
    return NextResponse.json(
      {
        jsonrpc: '2.0',
        id: null,
        error: {code: -32000, message: 'Rate limit exceeded.'},
      },
      {status: 429, headers: buildMcpCorsHeaders(req)}
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      {
        jsonrpc: '2.0',
        id: null,
        error: {code: -32700, message: 'Parse error: invalid JSON.'},
      },
      {status: 400, headers: buildMcpCorsHeaders(req)}
    );
  }

  const baseUrl = getPublicBaseUrl(req);
  const incomingSessionId = req.headers.get('mcp-session-id');
  let sessionId = incomingSessionId || undefined;

  if (Array.isArray(body)) {
    if (body.length === 0 || body.length > 20) {
      return NextResponse.json(
        {
          jsonrpc: '2.0',
          id: null,
          error: {code: -32600, message: 'Invalid batch size.'},
        },
        {status: 400, headers: buildMcpCorsHeaders(req)}
      );
    }

    const responses = [];
    for (const item of body) {
      const rpc = item as JsonRpcRequest;
      if (rpc?.method === 'initialize' && !sessionId) {
        sessionId = crypto.randomUUID();
      }
      const res = await handleMcpRpcMessage(rpc, baseUrl);
      if (res) responses.push(res);
    }

    const headers = buildMcpCorsHeaders(
      req,
      sessionId ? {'Mcp-Session-Id': sessionId} : {}
    );
    if (responses.length === 0) {
      return new NextResponse(null, {status: 202, headers});
    }
    return NextResponse.json(responses, {status: 200, headers});
  }

  const single = body as JsonRpcRequest;
  if (single?.method === 'initialize' && !sessionId) {
    sessionId = crypto.randomUUID();
  }

  const res = await handleMcpRpcMessage(single, baseUrl);
  const negotiatedVersion =
    single?.method === 'initialize' &&
    res?.result &&
    typeof (res.result as {protocolVersion?: unknown}).protocolVersion ===
      'string'
      ? (res.result as {protocolVersion: string}).protocolVersion
      : undefined;

  const headers = buildMcpCorsHeaders(req, {
    ...(sessionId ? {'Mcp-Session-Id': sessionId} : {}),
    ...(negotiatedVersion
      ? {'Mcp-Protocol-Version': negotiatedVersion}
      : {}),
  });

  if (!res) {
    return new NextResponse(null, {status: 202, headers});
  }

  return NextResponse.json(res, {status: 200, headers});
}

export async function DELETE(req: NextRequest) {
  return NextResponse.json(
    {ok: true, closed: true},
    {status: 200, headers: buildMcpCorsHeaders(req)}
  );
}
