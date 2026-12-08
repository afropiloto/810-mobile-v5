import {NextRequest, NextResponse} from 'next/server';
import {
  buildDataThesisSnapshot,
  buildMcpCorsHeaders,
  getPublicBaseUrl,
  MCP_INSTRUCTIONS,
  MCP_PROMPTS,
  MCP_RESOURCES,
  MCP_SERVER_INFO,
  MCP_TOOLS,
  SUPPORTED_MCP_PROTOCOL_VERSIONS,
} from '@/lib/mcp-server';
import {ensureStoreHydrated} from '@/lib/server-store';

export const dynamic = 'force-dynamic';

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, {
    status: 204,
    headers: buildMcpCorsHeaders(req, {
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
    }),
  });
}

export async function GET(req: NextRequest) {
  await ensureStoreHydrated();
  const baseUrl = getPublicBaseUrl(req);
  const thesis = buildDataThesisSnapshot(baseUrl);
  const authType = process.env.MCP_API_KEY?.trim() ? 'bearer' : 'none';

  return NextResponse.json(
    {
      schemaVersion: '1.0',
      serverInfo: MCP_SERVER_INFO,
      description:
        'Live predictive crowd sentiment, campaign velocity, and outbound traffic attribution across creators, athletes, NIL, brands, sports, and live events.',
      instructions: MCP_INSTRUCTIONS,
      transport: 'streamable-http',
      mcpEndpoint: `${baseUrl}/api/mcp`,
      protocolVersions: SUPPORTED_MCP_PROTOCOL_VERSIONS,
      authentication: {
        type: authType,
        readOnly: true,
        phase: thesis.currentStage.phase,
      },
      capabilities: {
        tools: MCP_TOOLS.map((t) => ({
          name: t.name,
          description: t.description,
          inputSchema: t.inputSchema,
        })),
        resources: MCP_RESOURCES,
        prompts: MCP_PROMPTS,
      },
      stats: thesis.currentStage.liveSummary,
      proprietaryDataAssetsCreated: thesis.proprietaryDataAssetsCreated,
      phase2CommercialRoadmap: thesis.phase2CommercialRoadmap,
      links: {
        homepage: baseUrl,
        privacyPolicy: `${baseUrl}/privacy`,
        termsOfService: `${baseUrl}/terms`,
        llmsTxt: `${baseUrl}/llms.txt`,
      },
    },
    {
      status: 200,
      headers: buildMcpCorsHeaders(req, {
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
      }),
    }
  );
}
