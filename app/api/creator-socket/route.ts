// The live stream was removed: each open connection kept a server instance
// running (and billed) for as long as a tab stayed open. Clients poll
// /api/markets instead. 204 tells old EventSource clients to stop reconnecting.
export function GET() {
  return new Response(null, {status: 204});
}
