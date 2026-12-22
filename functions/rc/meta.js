// GET /rc/meta?link=<link meet Reclub>
// Membaca halaman publik meet Reclub dan mengembalikan data event (judul, jam, durasi, venue, harga, kuota)
// serta peserta berstatus Confirmed dan jumlah Waitlisted. Hanya membaca; TMP tidak mendaftarkan atau membayar apa pun.

const CODE_RE = /(?:^|\/)m\/([A-Za-z0-9]{4,12})(?:[/?#]|$)/;

function decode(s) {
  return String(s || '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
}

// Nuxt menyimpan data halaman sebagai array "devalue": objek berisi indeks ke elemen lain.
function nuxtEvent(html) {
  const m = html.match(/<script[^>]*id="__NUXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) return null;
  let A;
  try { A = JSON.parse(m[1]); } catch (e) { return null; }
  const R = (i, d = 0) => {
    if (typeof i !== 'number' || d > 6) return null;
    const v = A[i];
    if (Array.isArray(v)) {
      if (['Reactive', 'ShallowReactive', 'Ref', 'ShallowRef'].includes(v[0]) && v.length === 2) return R(v[1], d + 1);
      if (v[0] === 'EmptyRef' || v[0] === 'EmptyShallowRef') return null;
      return v.map(x => R(x, d + 1));
    }
    if (v && typeof v === 'object') { const o = {}; for (const [k, j] of Object.entries(v)) o[k] = R(j, d + 1); return o; }
    return v;
  };
  const idx = A.findIndex(x => x && typeof x === 'object' && !Array.isArray(x) && 'startDatetime' in x && 'referenceCode' in x);
  if (idx < 0) return null;
  const o = A[idx], g = k => (k in o ? R(o[k]) : null);
  const ven = g('venue') || {};
  const loc = ven.location || {};
  return {
    title: typeof g('name') === 'string' ? g('name') : '',
    code: g('referenceCode'),
    start: +g('startDatetime') || null,
    duration: +g('duration') || null,
    quota: +g('numPlayers') || null,
    price: +g('feeAmount') || null,
    currency: g('feeCurrency') || '',
    venue: typeof ven.name === 'string' ? ven.name : '',
    address: typeof loc.address === 'string' ? loc.address : '',
    tz: typeof loc.timezone === 'string' ? loc.timezone : 'Asia/Jakarta',
    cancelled: g('isCancelled') === true,
    past: g('isPast') === true,
  };
}

function participants(html) {
  const HEAD = '<p class="font-bold text-lg pb-1 mb-2">';
  let names = null, count = null, waitlist = 0;
  for (const sec of html.split(HEAD).slice(1)) {
    const label = sec.slice(0, 80).replace(/<[^>]+>/g, '');
    const n = +((label.match(/·\s*(\d+)/) || [])[1] || 0);
    if (!/^\s*(Confirmed|Dikonfirmasi)\b/i.test(label)) continue;
    count = n;
    names = [...sec.matchAll(/<a href="\/(?:[a-z]{2}\/)?players\/@[^"]+"[^>]*>[\s\S]*?<p class="font-semibold[^"]*">([^<]+)<\/p>/g)].map(x => decode(x[1])).filter(Boolean);
  }
  const w = html.match(/<p class="font-bold[^"]*">\s*(?:Waitlisted|Waitlist|Daftar tunggu)\s*(?:<span>)?\s*·\s*(\d+)/i);
  if (w) waitlist = +w[1];
  return { names: names || [], count: count != null ? count : (names ? names.length : 0), waitlist };
}

export function parseMeet(html) {
  const ev = nuxtEvent(html) || {};
  if (!ev.title) ev.title = decode(((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1] || '').replace(/<[^>]+>/g, ''));
  const p = participants(html);
  return { ...ev, confirmed: p.names, count: p.count, waitlist: p.waitlist };
}

function json(body, status = 200, maxAge = 60) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': `public, max-age=${maxAge}`, 'access-control-allow-origin': '*' },
  });
}

export async function onRequestGet({ request }) {
  const url = new URL(request.url);
  const link = (url.searchParams.get('link') || url.searchParams.get('code') || '').trim();
  const m = CODE_RE.exec(link) || (/^[A-Za-z0-9]{4,12}$/.test(link) ? [null, link] : null);
  if (!m) return json({ ok: false, error: 'bad_link' }, 400, 0);
  const code = m[1].toUpperCase();
  let res;
  try {
    res = await fetch('https://reclub.co/m/' + code, {
      headers: { 'Accept': 'text/html', 'Accept-Language': 'en', 'User-Agent': 'Mozilla/5.0 (compatible; TMP-Jadwal/1.0)' },
      cf: { cacheTtl: 60, cacheEverything: true },
    });
  } catch (e) {
    return json({ ok: false, error: 'unreachable', code }, 502, 0);
  }
  if (res.status === 404) return json({ ok: false, error: 'not_found', code }, 404, 30);
  if (!res.ok) return json({ ok: false, error: 'upstream', status: res.status, code }, 502, 0);
  const d = parseMeet(await res.text());
  if (!d.title && !d.start) return json({ ok: false, error: 'unreadable', code }, 422, 30);
  return json({ ok: true, ...d, code });
}
