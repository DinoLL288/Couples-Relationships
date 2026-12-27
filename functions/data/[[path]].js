// This directory is repository storage, never a public Pages asset.
export function onRequest() {
  return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
}
