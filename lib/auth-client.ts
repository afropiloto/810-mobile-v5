/**
 * Client-side bridge between the Privy React SDK (components/AuthProvider.tsx) and
 * code outside React (lib/sources/api.ts). Privy registers its login/logout here.
 */

interface AuthHandlers {
  /** Opens the sign-in sheet. Resolves true once signed in, false if cancelled or failed. */
  login(): Promise<boolean>;
  logout(): Promise<void>;
}

let handlers: AuthHandlers | null = null;
const listeners = new Set<() => void>();

export function setAuthHandlers(h: AuthHandlers | null) {
  handlers = h;
}

export function authHandlers(): AuthHandlers | null {
  return handlers;
}

/** Notify the app that the signed-in state may have changed (session restored, signed out...). */
export function emitAuthChange() {
  listeners.forEach((fn) => fn());
}

export function onAuthChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
