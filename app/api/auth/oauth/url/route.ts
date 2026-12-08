import {NextRequest, NextResponse} from 'next/server';
import {
  buildProviderAuthorizationUrl,
  isSupabaseOAuthConfigured,
  OAUTH_SOCIAL_PROVIDERS,
  type OAuthSocialProvider,
} from '@/lib/oauth-providers';

export const dynamic = 'force-dynamic';

function resolveRequestOrigin(req: NextRequest): string {
  const proto = req.headers.get('x-forwarded-proto') || 'https';
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  const headerOrigin = host ? `${proto}://${host}` : req.nextUrl.origin;
  const appOrigin =
    process.env.APP_URL && /^https?:\/\//i.test(process.env.APP_URL)
      ? process.env.APP_URL.replace(/\/+$/, '')
      : null;

  const originParam = req.nextUrl.searchParams.get('origin');
  if (originParam) {
    try {
      const parsed = new URL(originParam);
      if (
        (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
        ((host && parsed.host === host) ||
          (appOrigin && parsed.origin === new URL(appOrigin).origin))
      ) {
        return parsed.origin;
      }
    } catch {
      // Ignore malformed origin parameter
    }
  }

  return appOrigin || headerOrigin;
}

export async function GET(req: NextRequest) {
  const origin = resolveRequestOrigin(req);
  const providerParam = req.nextUrl.searchParams.get('provider');
  const handleHint = req.nextUrl.searchParams.get('handleHint') || undefined;

  if (providerParam) {
    const matched = OAUTH_SOCIAL_PROVIDERS.find(
      (p) => p.toLowerCase() === providerParam.toLowerCase()
    ) as OAuthSocialProvider | undefined;
    if (!matched) {
      return NextResponse.json(
        {ok: false, error: 'Unsupported OAuth provider.'},
        {status: 400}
      );
    }

    const result = buildProviderAuthorizationUrl({
      provider: matched,
      origin,
      handleHint,
    });
    return NextResponse.json({
      ok: true,
      provider: matched,
      supabaseConfigured: isSupabaseOAuthConfigured(),
      callbackUrl: `${origin}/api/auth/oauth/callback`,
      ...result,
    });
  }

  const providers = Object.fromEntries(
    OAUTH_SOCIAL_PROVIDERS.map((provider) => [
      provider,
      buildProviderAuthorizationUrl({provider, origin, handleHint}),
    ])
  );

  return NextResponse.json({
    ok: true,
    supabaseConfigured: isSupabaseOAuthConfigured(),
    callbackUrl: `${origin}/api/auth/oauth/callback`,
    providers,
  });
}
