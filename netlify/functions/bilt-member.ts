// Stub. Replaced by L3.
export default async function handler(_req: Request): Promise<Response> {
  return new Response(JSON.stringify({ error: { code: 'NOT_IMPLEMENTED', message: 'L3' } }), {
    status: 501,
    headers: { 'content-type': 'application/json' },
  });
}
