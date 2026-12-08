import crypto from 'node:crypto';
import type {SocialProvider} from '@/lib/parimutuel';

export type OAuthSocialProvider = Exclude<SocialProvider, 'Email'>;

export const OAUTH_SOCIAL_PROVIDERS: OAuthSocialProvider[] = [
  'Apple',
  'Google',
  'TikTok',
  'Instagram',
  'Snapchat',
  'Whop',
];

export interface OAuthStatePayload {
  provider: OAuthSocialProvider;
  origin: string;
  handleHint?: string;
  mode: 'supabase' | 'direct';
  exp: number;
  nonce: string;
}

function getOAuthStateSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    return process.env.SESSION_SECRET;
  }
  if (!globalThis.__810SessionSecret) {
    globalThis.__810SessionSecret = crypto.randomBytes(32).toString('hex');
  }
  return globalThis.__810SessionSecret;
}

export function signOAuthState(payload: OAuthStatePayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url'
  );
  const sig = crypto
    .createHmac('sha256', getOAuthStateSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyOAuthState(token: string): OAuthStatePayload | null {
  try {
    const dotIdx = token.indexOf('.');
    if (dotIdx === -1) return null;
    const encoded = token.slice(0, dotIdx);
    const sig = token.slice(dotIdx + 1);
    if (!encoded || !sig) return null;

    const expected = crypto
      .createHmac('sha256', getOAuthStateSecret())
      .update(encoded)
      .digest('base64url');

    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as OAuthStatePayload;
    if (!parsed || typeof parsed.exp !== 'number' || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function isSupabaseOAuthConfigured(): boolean {
  return Boolean(
    process.env.SUPABASE_URL?.trim() && process.env.SUPABASE_ANON_KEY?.trim()
  );
}

const SUPABASE_PROVIDER_MAP: Partial<Record<OAuthSocialProvider, string>> = {
  Google: 'google',
  Apple: 'apple',
};

export function hasDirectProviderOAuthCreds(
  provider: OAuthSocialProvider
): boolean {
  switch (provider) {
    case 'Google':
      return Boolean(
        process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
      );
    case 'Apple':
      return Boolean(
        process.env.APPLE_CLIENT_ID && process.env.APPLE_CLIENT_SECRET
      );
    case 'TikTok':
      return Boolean(
        process.env.TIKTOK_CLIENT_KEY && process.env.TIKTOK_CLIENT_SECRET
      );
    case 'Instagram':
      return Boolean(
        process.env.INSTAGRAM_APP_ID && process.env.INSTAGRAM_APP_SECRET
      );
    case 'Snapchat':
      return Boolean(
        process.env.SNAPCHAT_CLIENT_ID && process.env.SNAPCHAT_CLIENT_SECRET
      );
    case 'Whop':
      return Boolean(
        process.env.WHOP_CLIENT_ID && process.env.WHOP_CLIENT_SECRET
      );
    default:
      return false;
  }
}

export function buildProviderAuthorizationUrl(params: {
  provider: OAuthSocialProvider;
  origin: string;
  handleHint?: string;
}): {
  configured: boolean;
  mode: 'supabase' | 'direct' | 'preview';
  url?: string;
  providerLabel: string;
} {
  const {provider, origin, handleHint} = params;
  const cleanOrigin = origin.replace(/\/+$/, '');
  const callbackUrl = `${cleanOrigin}/api/auth/oauth/callback`;
  const supabaseUrl = process.env.SUPABASE_URL?.trim().replace(/\/+$/, '');
  const supabaseKey = process.env.SUPABASE_ANON_KEY?.trim();
  const supabaseProvider = SUPABASE_PROVIDER_MAP[provider];

  // 1. Direct provider OAuth when dedicated provider keys are configured
  if (hasDirectProviderOAuthCreds(provider)) {
    const state = signOAuthState({
      provider,
      origin: cleanOrigin,
      handleHint,
      mode: 'direct',
      exp: Date.now() + 10 * 60 * 1000,
      nonce: crypto.randomBytes(8).toString('hex'),
    });

    if (provider === 'Google') {
      const qs = new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID!,
        redirect_uri: callbackUrl,
        response_type: 'code',
        scope: 'openid email profile',
        access_type: 'offline',
        prompt: 'select_account',
        state,
      });
      return {
        configured: true,
        mode: 'direct',
        url: `https://accounts.google.com/o/oauth2/v2/auth?${qs.toString()}`,
        providerLabel: 'Google OAuth',
      };
    }

    if (provider === 'Apple') {
      const qs = new URLSearchParams({
        client_id: process.env.APPLE_CLIENT_ID!,
        redirect_uri: callbackUrl,
        response_type: 'code',
        response_mode: 'form_post',
        scope: 'name email',
        state,
      });
      return {
        configured: true,
        mode: 'direct',
        url: `https://appleid.apple.com/auth/authorize?${qs.toString()}`,
        providerLabel: 'Sign in with Apple',
      };
    }

    if (provider === 'TikTok') {
      const qs = new URLSearchParams({
        client_key: process.env.TIKTOK_CLIENT_KEY!,
        redirect_uri: callbackUrl,
        response_type: 'code',
        scope: 'user.info.basic',
        state,
      });
      return {
        configured: true,
        mode: 'direct',
        url: `https://www.tiktok.com/v2/auth/authorize/?${qs.toString()}`,
        providerLabel: 'TikTok OAuth',
      };
    }

    if (provider === 'Instagram') {
      const qs = new URLSearchParams({
        client_id: process.env.INSTAGRAM_APP_ID!,
        redirect_uri: callbackUrl,
        response_type: 'code',
        scope: 'instagram_business_basic',
        state,
      });
      return {
        configured: true,
        mode: 'direct',
        url: `https://www.instagram.com/oauth/authorize?${qs.toString()}`,
        providerLabel: 'Instagram OAuth',
      };
    }

    if (provider === 'Snapchat') {
      const qs = new URLSearchParams({
        client_id: process.env.SNAPCHAT_CLIENT_ID!,
        redirect_uri: callbackUrl,
        response_type: 'code',
        scope: 'https://auth.snapchat.com/oauth2/api/user.display_name',
        state,
      });
      return {
        configured: true,
        mode: 'direct',
        url: `https://accounts.snapchat.com/accounts/oauth2/auth?${qs.toString()}`,
        providerLabel: 'Snapchat OAuth',
      };
    }

    if (provider === 'Whop') {
      const qs = new URLSearchParams({
        client_id: process.env.WHOP_CLIENT_ID!,
        redirect_uri: callbackUrl,
        response_type: 'code',
        state,
      });
      return {
        configured: true,
        mode: 'direct',
        url: `https://whop.com/oauth?${qs.toString()}`,
        providerLabel: 'Whop OAuth',
      };
    }
  }

  // 2. Supabase Auth OAuth when SUPABASE_URL & SUPABASE_ANON_KEY are configured
  if (supabaseUrl && supabaseKey && supabaseProvider) {
    const redirectQs = new URLSearchParams({
      provider,
      ...(handleHint ? {handleHint} : {}),
    });
    const supabaseRedirectTo = `${callbackUrl}?${redirectQs.toString()}`;
    const qs = new URLSearchParams({
      provider: supabaseProvider,
      redirect_to: supabaseRedirectTo,
    });
    return {
      configured: true,
      mode: 'supabase',
      url: `${supabaseUrl}/auth/v1/authorize?${qs.toString()}`,
      providerLabel: `Supabase · ${provider}`,
    };
  }

  return {
    configured: false,
    mode: 'preview',
    providerLabel: provider,
  };
}
