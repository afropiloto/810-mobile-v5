'use client';

import {useEffect, useRef, type ReactNode} from 'react';
import {PrivyProvider, useLogin, usePrivy} from '@privy-io/react-auth';
import {setAccessTokenGetter} from '@/lib/api-client';
import {emitAuthChange, setAuthHandlers} from '@/lib/auth-client';

const APP_ID = process.env.NEXT_PUBLIC_PRIVY_APP_ID;

/**
 * Privy sign-in. Login methods come from the Privy dashboard (single source of truth).
 * Before the iOS build, Sign in with Apple must be enabled there (App Store 4.8).
 * No crypto wallets are created. Without an app ID configured
 * the app runs signed-out and the sign-in button explains that it is not available yet.
 */
export default function AuthProvider({children}: {children: ReactNode}) {
  if (!APP_ID) return <>{children}</>;
  return (
    <PrivyProvider
      appId={APP_ID}
      config={{
        appearance: {theme: 'dark', accentColor: '#CCFF00', landingHeader: 'Sign in to 810'},
        embeddedWallets: {ethereum: {createOnLogin: 'off'}, solana: {createOnLogin: 'off'}},
      }}
    >
      <AuthBridge />
      {children}
    </PrivyProvider>
  );
}

function AuthBridge() {
  const {ready, authenticated, getAccessToken, logout} = usePrivy();
  const pending = useRef<((ok: boolean) => void) | null>(null);

  const settle = (ok: boolean) => {
    pending.current?.(ok);
    pending.current = null;
  };
  const {login} = useLogin({onComplete: () => settle(true), onError: () => settle(false)});

  useEffect(() => {
    setAccessTokenGetter(async () => (authenticated ? getAccessToken() : null));
  }, [authenticated, getAccessToken]);

  useEffect(() => {
    // Until Privy has loaded, sign-in reports "not available" instead of waiting forever.
    if (!ready) return setAuthHandlers(null);
    setAuthHandlers({
      login: () =>
        new Promise<boolean>((resolve) => {
          pending.current = resolve;
          login();
        }),
      logout,
    });
    return () => setAuthHandlers(null);
  }, [ready, login, logout]);

  useEffect(() => {
    if (ready) emitAuthChange();
  }, [ready, authenticated]);

  return null;
}
