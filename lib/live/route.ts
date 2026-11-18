import {NextRequest, NextResponse} from 'next/server';
import {isLiveStoreMode} from './config';
import {withLiveStore} from './with-store';

/** Wraps a route handler so it runs against database-backed state in live mode. */
export function withLive(
  handler: (req: NextRequest, ctx?: unknown) => Promise<Response> | Response
) {
  return async (req: NextRequest, ctx?: unknown): Promise<Response> => {
    if (!isLiveStoreMode()) return handler(req, ctx);
    const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
    // The body can only be read once, but a conflict retry re-runs the handler.
    const bodyText = hasBody ? await req.text() : undefined;
    try {
      return await withLiveStore(async () => {
        const r = hasBody
          ? new NextRequest(req.url, {
              method: req.method,
              headers: req.headers,
              body: bodyText,
            })
          : req;
        return handler(r, ctx);
      });
    } catch {
      return NextResponse.json(
        {ok: false, error: 'Service is busy, please retry.'},
        {status: 503}
      );
    }
  };
}
