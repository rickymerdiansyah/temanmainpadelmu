// Login Google lewat domain sendiri: /__/auth/* dan /__/firebase/* diteruskan ke Firebase Hosting.
// Tujuannya supaya login (terutama mode redirect di Safari iPhone / ikon layar utama) tidak lintas domain,
// karena Safari memisahkan penyimpanan antar-domain dan login redirect jadi gagal ("missing initial state").
const ORIGIN = 'https://temanmainpadelmu.firebaseapp.com';
export async function onRequest({ request }) {
  const u = new URL(request.url);
  if (!/^\/__\/(auth|firebase)\//.test(u.pathname)) return new Response('Not found', { status: 404 });
  const h = new Headers(request.headers);
  for (const k of [...h.keys()]) if (k === 'host' || k.startsWith('cf-') || k === 'x-forwarded-host') h.delete(k);
  const r = await fetch(ORIGIN + u.pathname + u.search, {
    method: request.method, headers: h,
    body: ['GET', 'HEAD'].includes(request.method) ? undefined : request.body,
    redirect: 'manual',
  });
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: r.headers });
}
