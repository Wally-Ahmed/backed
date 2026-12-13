// Stub. Replaced by L1.
export default async function handler(_req: Request): Promise<Response> {
  return new Response(JSON.stringify({ error: { code: 'NOT_IMPLEMENTED', message: 'L1' } }), {
    status: 501,
    headers: { 'content-type': 'application/json' },
  });
}
