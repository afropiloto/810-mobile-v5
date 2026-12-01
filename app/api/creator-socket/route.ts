import {isLiveStoreMode} from '@/lib/live/config';
import {NextRequest} from 'next/server';
import {subscribeToCreatorSocket} from '@/lib/server-store';
import {getVerifiedPlayerId} from '@/lib/session-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  // Serverless instances don't share memory, so live mode polls /api/markets instead.
  if (isLiveStoreMode()) return new Response(null, {status: 204});
  const playerId = getVerifiedPlayerId(req);
  const encoder = new TextEncoder();
  let unsubscribe: (() => void) | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;

  const stream = new ReadableStream({
    start(controller) {
      const send = (payload: unknown) => {
        try {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(payload)}\n\n`)
          );
        } catch {
          if (unsubscribe) unsubscribe();
          if (heartbeat) clearInterval(heartbeat);
        }
      };

      unsubscribe = subscribeToCreatorSocket((event) => {
        send(event);
      }, playerId);

      heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(': ping\n\n'));
        } catch {
          if (unsubscribe) unsubscribe();
          if (heartbeat) clearInterval(heartbeat);
        }
      }, 15000);
    },
    cancel() {
      if (unsubscribe) unsubscribe();
      if (heartbeat) clearInterval(heartbeat);
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
