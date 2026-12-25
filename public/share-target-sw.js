// "Delen, ASCEND" for a MacroFactor export (Web Share Target), loaded with importScripts; it only handles the one
// POST Android sends and leaves workbox alone. The file is passed as binary (an xlsx is a zip) into its own cache,
// and the page is redirected to read and delete it. Nothing goes over the network.
// Keep the names in step with storage/integrations/macrofactor.ts (share-target-sw.test.ts checks).

const SHARED_CACHE = 'ascend-gedeeld-v1';
const SHARED_FILE_PATH = 'gedeeld-bestand';
const SHARED_NAME_HEADER = 'x-bestandsnaam';
const SHARE_ACTION_PATH = 'delen/macrofactor';
const FILE_FIELD = 'bestand';
const LANDING = '#/koppelen/macrofactor';

function scopeUrl(path) {
  return new URL(path, self.registration.scope);
}

async function receiveSharedFile(request) {
  let outcome = 'ok';
  try {
    const form = await request.formData();
    const file = form.get(FILE_FIELD);
    if (file && typeof file === 'object' && typeof file.arrayBuffer === 'function') {
      const cache = await caches.open(SHARED_CACHE);
      await cache.put(
        scopeUrl(SHARED_FILE_PATH).toString(),
        new Response(file, { headers: { 'content-type': file.type || 'application/octet-stream', [SHARED_NAME_HEADER]: encodeURIComponent(file.name || '') } }),
      );
    } else {
      outcome = 'leeg';
    }
  } catch {
    outcome = 'fout';
  }
  // 303: after the POST, the browser opens the landing screen with a GET.
  return Response.redirect(`${scopeUrl('./').toString()}${LANDING}?gedeeld=${outcome}`, 303);
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'POST') return;
  if (new URL(request.url).pathname !== scopeUrl(SHARE_ACTION_PATH).pathname) return;
  event.respondWith(receiveSharedFile(request));
});
