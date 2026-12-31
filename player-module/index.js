const BASE = 'https://ymovies.mom';
const IMG = 'https://image.tmdb.org/t/p/';
const PLAYER = 'https://embed.vidrift.net';
const VIX = 'https://vixsrc.to';

async function tmdb(path, params) {
  let url = BASE + '/api/tmdb.php?path=' + encodeURIComponent(path) + '&language=en-US';
  const extra = params || {};
  for (const k in extra) {
    const v = extra[k];
    if (v === undefined || v === null || v === '') continue;
    url += '&' + encodeURIComponent(k) + '=' + encodeURIComponent(String(v));
  }
  const r = await fetchv2(url, { Accept: 'application/json' }, 'GET', null, { followRedirects: true, maxBytesHint: 262144 });
  if (r.status === 0) throw Error('Network unavailable');
  if (r.status === 429) throw Error('Rate limited; retry later');
  if (!r.ok || r.bodyDropped) throw Error('Source unavailable: ' + r.status);
  let body;
  try { body = await r.json(); } catch (e) { throw Error('Invalid answer'); }
  if (!body || typeof body !== 'object') throw Error('Invalid answer');
  return body;
}

async function playerPage(path) {
  const r = await fetchv2(PLAYER + path, { Accept: 'text/html', 'Accept-Language': 'en-US,en;q=0.9', 'Sec-Fetch-Dest': 'document', 'Sec-Fetch-Mode': 'navigate', 'Sec-Fetch-Site': 'none' }, 'GET', null, { followRedirects: true, maxBytesHint: 262144 });
  if (r.status === 0) throw Error('Network unavailable');
  if (r.status === 429) throw Error('Rate limited; retry later');
  if (r.status === 404) throw Error('This title is not available to play');
  if (!r.ok || r.bodyDropped) throw Error('Source unavailable: ' + r.status);
  let body;
  try { body = await r.text(); } catch (e) { throw Error('Invalid answer'); }
  if (!body || typeof body !== 'string') throw Error('Invalid answer');
  return body;
}

function stripBase(id) {
  let s = String(id === undefined || id === null ? '' : id).trim();
  if (!s) throw Error('Unknown title');
  if (s.indexOf(BASE + '/') === 0) s = s.slice(BASE.length + 1);
  else if (/^[a-z]+:\/\//i.test(s)) throw Error('Unknown title');
  if (s.charAt(0) === '/') s = s.slice(1);
  return s;
}

function parseTitle(id) {
  const s = stripBase(id);
  const m = /^(movie|tv)-(\d+)$/.exec(s);
  if (!m) throw Error('Unknown title');
  return { type: m[1], id: m[2], key: m[0] };
}

function parsePart(id) {
  const s = stripBase(id);
  let m = /^movie-(\d+)$/.exec(s);
  if (m) return { type: 'movie', id: m[1], key: s };
  m = /^tv-(\d+)-(\d+)-(\d+)$/.exec(s);
  if (m) return { type: 'tv', id: m[1], season: m[2], episode: m[3], key: s };
  throw Error('Unknown part');
}

function imageOf(x) {
  if (!x) return '';
  if (x.poster_path) return IMG + 'w500' + x.poster_path;
  if (x.backdrop_path) return IMG + 'w780' + x.backdrop_path;
  return '';
}

function cardOf(x, forceType) {
  if (!x) return null;
  const type = forceType || x.media_type || (x.title ? 'movie' : 'tv');
  if (type !== 'movie' && type !== 'tv') return null;
  const title = x.title || x.name;
  if (!title || x.id === undefined || x.id === null) return null;
  const key = type + '-' + x.id;
  return { id: key, href: key, title: String(title), image: imageOf(x) };
}

function normItems(data, force, limit) {
  const out = [];
  const seen = {};
  const list = (data && data.results) || [];
  for (const x of list) {
    const c = cardOf(x, force);
    if (!c || seen[c.id]) continue;
    seen[c.id] = true;
    out.push(c);
    if (out.length >= limit) break;
  }
  return out;
}

const LANG_CODES = {
  eng: 'en', spa: 'es', fre: 'fr', fra: 'fr', ger: 'de', deu: 'de', ara: 'ar',
  hin: 'hi', urd: 'ur', tur: 'tr', ita: 'it', por: 'pt', rus: 'ru', jpn: 'ja',
  kor: 'ko', chi: 'zh', zho: 'zh', dut: 'nl', nld: 'nl', swe: 'sv', pol: 'pl',
  tam: 'ta', tel: 'te', mal: 'ml', ben: 'bn', vie: 'vi', tha: 'th', ind: 'id',
  heb: 'he', ell: 'el', gre: 'el', cze: 'cs', ces: 'cs', hun: 'hu', ukr: 'uk',
  dan: 'da', nor: 'no', fin: 'fi', rum: 'ro', ron: 'ro', bul: 'bg', hrv: 'hr',
  srp: 'sr', slo: 'sk', slk: 'sk', per: 'fa', fas: 'fa'
};
const LANG_NAMES = {
  en: 'English', es: 'Spanish', fr: 'French', de: 'German', ar: 'Arabic',
  hi: 'Hindi', ur: 'Urdu', tr: 'Turkish', it: 'Italian', pt: 'Portuguese',
  ru: 'Russian', ja: 'Japanese', ko: 'Korean', zh: 'Chinese', nl: 'Dutch',
  sv: 'Swedish', pl: 'Polish', ta: 'Tamil', te: 'Telugu', ml: 'Malayalam',
  bn: 'Bengali', vi: 'Vietnamese', th: 'Thai', id: 'Indonesian', he: 'Hebrew',
  el: 'Greek', cs: 'Czech', hu: 'Hungarian', uk: 'Ukrainian', da: 'Danish',
  no: 'Norwegian', fi: 'Finnish', ro: 'Romanian', bg: 'Bulgarian', hr: 'Croatian',
  sr: 'Serbian', sk: 'Slovak', fa: 'Persian'
};

function langCode(code) {
  const c = String(code || '').toLowerCase().slice(0, 3);
  if (!c) return 'und';
  return LANG_CODES[c] || c.slice(0, 2);
}

globalThis.searchResults = async function (query) {
  const q = String(query === undefined || query === null ? '' : query).trim();
  const data = q
    ? await tmdb('/search/multi', { query: q, include_adult: 'false', page: 1 })
    : await tmdb('/trending/all/day', { page: 1 });
  return normItems(data, null, 24);
};

globalThis.extractDetails = async function (id) {
  const t = parseTitle(id);
  const d = await tmdb('/' + t.type + '/' + t.id, {});
  const title = t.type === 'movie' ? d.title : d.name;
  if (!title) throw Error('Title not found');
  return {
    title: String(title),
    description: String(d.overview || ''),
    poster: imageOf(d),
    href: t.key
  };
};

globalThis.extractEpisodes = async function (id) {
  const t = parseTitle(id);
  if (t.type === 'movie') {
    const d = await tmdb('/movie/' + t.id, {});
    if (!d.title) throw Error('Title not found');
    return [{ number: 1, href: t.key, title: String(d.title), subAvailable: true, dubAvailable: false }];
  }
  const d = await tmdb('/tv/' + t.id, {});
  if (!d.name) throw Error('Title not found');
  const seasons = (d.seasons || [])
    .filter(s => s && s.season_number > 0 && (s.episode_count || 0) > 0)
    .sort((a, b) => a.season_number - b.season_number);
  if (!seasons.length) throw Error('No episodes found');
  const lists = await Promise.all(seasons.map(s => tmdb('/tv/' + t.id + '/season/' + s.season_number, {})));
  const parts = [];
  let num = 0;
  for (let i = 0; i < seasons.length; i++) {
    const sNum = seasons[i].season_number;
    const eps = ((lists[i] && lists[i].episodes) || []).slice().sort((a, b) => a.episode_number - b.episode_number);
    for (const e of eps) {
      if (!e || e.episode_number === undefined || e.episode_number === null) continue;
      num++;
      const name = e.name ? ' \u00b7 ' + String(e.name) : '';
      parts.push({
        number: num,
        href: 'tv-' + t.id + '-' + sNum + '-' + e.episode_number,
        title: 'S' + sNum + ' E' + e.episode_number + name,
        subAvailable: true,
        dubAvailable: false
      });
    }
  }
  if (!parts.length) throw Error('No episodes found');
  return parts;
};

async function vixPlaylist(p) {
  const apiPath = p.type === 'movie'
    ? '/api/movie/' + p.id + '?lang=en'
    : '/api/tv/' + p.id + '/' + p.season + '/' + p.episode + '?lang=en';
  const ar = await fetchv2(VIX + apiPath, { Accept: 'application/json' }, 'GET', null, { followRedirects: true, maxBytesHint: 131072 });
  if (!ar.ok || ar.bodyDropped) return '';
  let aj;
  try { aj = await ar.json(); } catch (e) { return ''; }
  const raw = aj && typeof aj.src === 'string' ? aj.src.replace(/\\\//g, '/') : '';
  if (!raw) return '';
  const im = /\/embed\/(\d+)/.exec(raw);
  if (!im) return '';
  let token = '';
  let expires = '';
  const qm = /\?(.+)$/.exec(raw);
  if (qm) {
    for (const pair of qm[1].split('&')) {
      const eq = pair.indexOf('=');
      if (eq < 0) continue;
      const k = pair.slice(0, eq);
      const v = pair.slice(eq + 1);
      if (k === 'token') token = decodeURIComponent(v);
      else if (k === 'expires') expires = decodeURIComponent(v);
    }
  }
  let embedUrl = raw;
  if (embedUrl.indexOf('http') !== 0) embedUrl = VIX + (embedUrl.charAt(0) === '/' ? '' : '/') + embedUrl;
  try {
    const er = await fetchv2(embedUrl, { Accept: 'text/html', Referer: VIX + '/' }, 'GET', null, { followRedirects: true, maxBytesHint: 131072 });
    if (er.ok && !er.bodyDropped) {
      const html = await er.text();
      const tm = /'token'\s*:\s*'([^']+)'/.exec(html);
      const em = /'expires'\s*:\s*'([^']+)'/.exec(html);
      if (tm && em) {
        token = tm[1];
        expires = em[1];
      }
    }
  } catch (e) {}
  if (!token || !expires) return '';
  return VIX + '/playlist/' + im[1] + '?token=' + encodeURIComponent(token) + '&expires=' + encodeURIComponent(expires) + '&lang=en&cf=1';
}

globalThis.extractStreamUrl = async function (partId, lang) {
  const p = parsePart(partId);
  const l = String(lang === undefined || lang === null ? '' : lang).trim().toLowerCase();
  if (l && l !== 'sub') throw Error('Edition not available');
  let url = '';
  try { url = await vixPlaylist(p); } catch (e) { url = ''; }
  if (/^https:\/\//i.test(url)) {
    return {
      streams: ['Auto', url],
      headers: {},
      isLive: false,
      subtitles: []
    };
  }
  const path = p.type === 'movie'
    ? '/embed/movie/' + p.id
    : '/embed/tv/' + p.id + '/' + p.season + '/' + p.episode;
  const html = await playerPage(path);
  let headers = {};
  const bm = /"bigbangUrl":"([^"]+)"/.exec(html);
  if (bm) url = bm[1].replace(/\\\//g, '/');
  if (!/^https:\/\//i.test(url)) {
    const om = /"orionStreams":(\[[^\]]*\])/.exec(html);
    if (om) {
      const sm2 = /"url":"([^"]+)"/.exec(om[1]);
      if (sm2) {
        const raw = sm2[1].replace(/\\\//g, '/');
        url = raw.indexOf('https://') === 0 ? raw : PLAYER + (raw.charAt(0) === '/' ? raw : '/' + raw);
        headers = { Referer: PLAYER + '/', Origin: PLAYER };
      }
    }
  }
  if (!/^https:\/\//i.test(url)) throw Error('No playable stream');
  const subtitles = [];
  const sm = /"bigbangSubtitles":(\[[^\]]*\])/.exec(html);
  if (sm) {
    let list = [];
    try { list = JSON.parse(sm[1]); } catch (e) { list = []; }
    if (Array.isArray(list)) {
      for (const s of list) {
        if (!s || typeof s.url !== 'string' || !/^https:\/\//i.test(s.url)) continue;
        const code = langCode(s.lang || s.language);
        const name = LANG_NAMES[code] || (s.lang ? String(s.lang).toUpperCase() : 'Unknown');
        subtitles.push({ label: s.label ? String(s.label) : name, language: code, url: s.url });
      }
    }
  }
  return {
    streams: ['Auto', url],
    headers,
    isLive: false,
    subtitles
  };
};

globalThis.discoveryHome = async function () {
  const results = await Promise.all([
    tmdb('/trending/all/day', { page: 1 }),
    tmdb('/movie/popular', { page: 1 }),
    tmdb('/tv/popular', { page: 1 })
  ]);
  const sections = [];
  const add = (id, title, items) => {
    if (items.length) sections.push({ id, title, style: 'poster', items });
  };
  add('trending', 'Trending Today', normItems(results[0], null, 30));
  add('movies', 'Popular Movies', normItems(results[1], 'movie', 30));
  add('tv', 'Popular TV Shows', normItems(results[2], 'tv', 30));
  if (!sections.length) throw Error('Nothing available');
  return { sections };
};

globalThis.discoveryFeed = async function (feedId, page) {
  const kind = String(feedId === undefined || feedId === null ? '' : feedId).trim();
  const p = Math.max(1, parseInt(page, 10) || 1);
  let data;
  let force = null;
  if (kind === 'trending') data = await tmdb('/trending/all/day', { page: p });
  else if (kind === 'movies') { data = await tmdb('/movie/popular', { page: p }); force = 'movie'; }
  else if (kind === 'tv') { data = await tmdb('/tv/popular', { page: p }); force = 'tv'; }
  else throw Error('Unknown feed');
  const total = Math.max(1, parseInt(data.total_pages, 10) || 1);
  const items = normItems(data, force, 30);
  return { items, page: p, hasMore: p < total && items.length > 0 };
};
