// Halaman jadwal publik: /jadwal/<slug>
// Menyajikan index.html yang sama, plus <base href="/"> dan meta pratinjau link (WhatsApp, IG, dll.)
// yang diisi dari dokumen publik live/jadwal_<slug> di Firestore.
const FS = 'https://firestore.googleapis.com/v1/projects/temanmainpadelmu/databases/(default)/documents/live/';
const KEY = 'AIzaSyCWwyOOyFcXWYqwoaq1y6z_a-Vo4cMaPeM';
const D = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const M = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function when(dt) {
  // dt adalah waktu lokal WIB tanpa zona, mis. "2026-12-19T16:00"
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(dt || ''));
  if (!m) return '';
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return `${D[d.getUTCDay()]} ${+m[3]} ${M[+m[2] - 1]} · ${m[4]}.${m[5]}`;
}

export async function onRequest({ request, params, env }) {
  const url = new URL(request.url);
  const slug = String(params.slug || '').toLowerCase();
  const page = await env.ASSETS.fetch(new URL('/', url));
  let html = await page.text();

  let title = 'Jadwal mabar · TMP';
  let desc = 'Lihat jadwal mabar, cek sisa slot, lalu daftar lewat Reclub.';
  if (/^[a-z0-9-]{3,30}$/.test(slug)) {
    try {
      const r = await fetch(FS + 'jadwal_' + slug + '?key=' + KEY, { cf: { cacheTtl: 60, cacheEverything: true } });
      if (r.ok) {
        const doc = await r.json();
        const j = JSON.parse(doc.fields.json.stringValue);
        const now = Date.now() + 7 * 3600e3; // bandingkan dalam WIB
        const ev = (j.ev || []).filter(e => {
          const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(e.date || '');
          return !m || Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) + (e.hrs || 2) * 3600e3 > now;
        });
        title = 'Jadwal mabar · ' + (j.title || 'TMP');
        if (ev.length) {
          const e = ev[0];
          desc = `Berikutnya: ${e.name} · ${when(e.date)}${e.venue ? ' · ' + e.venue : ''}. ${ev.length > 1 ? ev.length + ' chapter terjadwal. ' : ''}Cek sisa slot & daftar di Reclub.`;
        } else if (j.about) {
          desc = j.about;
        }
      }
    } catch (e) { /* tetap pakai teks umum */ }
  }

  const img = url.origin + '/icons/icon-512.png';
  const meta = `<base href="/">
<meta property="og:type" content="website">
<meta property="og:url" content="${esc(url.origin + url.pathname)}">
<meta property="og:site_name" content="TMP · Teman Main Padelmu">
<meta name="twitter:card" content="summary">`;
  html = html
    .replace('<meta charset="utf-8">', '<meta charset="utf-8">\n' + meta)
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(desc)}">`)
    .replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${esc(title)}">`)
    .replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${esc(desc)}">`)
    .replace(/<meta property="og:image" content="[^"]*">/, `<meta property="og:image" content="${esc(img)}">`);

  const h = new Headers(page.headers);
  h.set('content-type', 'text/html; charset=utf-8');
  h.set('cache-control', 'no-cache');
  h.delete('content-length');
  return new Response(html, { status: 200, headers: h });
}
