importScripts('lib.js');

// ---------- Page readers (injected into Airbnb tabs; must be self contained) ----------

async function readSearchPage() {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const bodyText = () => (document.body && document.body.innerText) || '';
  for (let i = 0; i < 40 && !document.querySelector('a[href*="/rooms/"]'); i++) {
    if (/access denied|verify you are a human|captcha/i.test(bodyText())) return { blocked: true, cards: [] };
    await sleep(500);
  }
  for (let i = 0; i < 6; i++) { window.scrollBy(0, window.innerHeight); await sleep(700); }
  await sleep(1200);

  const byId = {};
  for (const a of document.querySelectorAll('a[href*="/rooms/"]')) {
    const m = a.getAttribute('href').match(/\/rooms\/(?:plus\/)?(\d+)/);
    if (!m || byId[m[1]]) continue;
    let card = a.closest('[itemprop="itemListElement"]') || a.closest('[data-testid="card-container"]');
    if (!card) { card = a; for (let k = 0; k < 6 && card.parentElement; k++) { card = card.parentElement; if (/\$\s?[\d,]+/.test(card.innerText || '')) break; } }
    const t = (card.innerText || '').replace(/ /g, ' ');
    const meta = card.querySelector('meta[itemprop="name"]');
    const titleEl = card.querySelector('[data-testid="listing-card-title"]');
    const subEl = card.querySelector('[data-testid="listing-card-subtitle"]');
    let rating = null, reviews = null;
    let rm = t.match(/(\d\.\d{1,2})\s*\((\d[\d,]*)\)/) || t.match(/(\d\.\d{1,2}) out of 5 average rating,?\s*(\d[\d,]*) reviews?/i);
    if (rm) { rating = parseFloat(rm[1]); reviews = parseInt(rm[2].replace(/,/g, ''), 10); }
    let price = null;
    const nights = t.match(/\$\s?([\d,]+)\s*(?:total\s*)?for\s*(\d+)\s*nights?/i);
    const perNight = t.match(/\$\s?([\d,]+)\s*(?:\/\s*)?night/i);
    if (perNight) price = parseInt(perNight[1].replace(/,/g, ''), 10);
    else if (nights) price = Math.round(parseInt(nights[1].replace(/,/g, ''), 10) / parseInt(nights[2], 10));
    else { const any = [...t.matchAll(/\$\s?([\d,]+)/g)].map(x => parseInt(x[1].replace(/,/g, ''), 10)); if (any.length) price = any[any.length - 1]; }
    const img = card.querySelector('img');
    byId[m[1]] = {
      id: m[1],
      title: (titleEl && titleEl.innerText.trim()) || (meta && meta.content) || t.split('\n')[0],
      subtitle: subEl ? subEl.innerText.trim() : '',
      rating, reviews,
      isNew: /(^|\n)\s*New\s*(\n|$)/.test(t),
      guestFav: /guest favou?rite/i.test(t),
      superhost: /superhost/i.test(t),
      price,
      thumb: img ? img.currentSrc || img.src : ''
    };
  }
  return { blocked: false, cards: Object.values(byId) };
}

async function readListingPage() {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const bodyText = () => (document.body && document.body.innerText) || '';
  for (let i = 0; i < 40 && !document.querySelector('h1'); i++) {
    if (/access denied|verify you are a human|captcha/i.test(bodyText())) return { blocked: true };
    await sleep(500);
  }
  const h = document.body.scrollHeight;
  for (let y = 0; y < h; y += Math.round(window.innerHeight * 0.8)) { window.scrollTo(0, y); await sleep(450); }
  await sleep(1500);
  window.scrollTo(0, 0);

  const t = bodyText().replace(/ /g, ' ');
  const html = document.documentElement.innerHTML;
  const num = (re, s = t) => { const m = s.match(re); return m ? parseFloat(m[1].replace(/,/g, '')) : null; };
  const idm = location.pathname.match(/\/rooms\/(?:plus\/)?(\d+)/);
  const og = (document.querySelector('meta[property="og:title"]') || {}).content || '';
  const h1 = document.querySelector('h1');

  let city = '';
  const cm = (og + '\n' + t).match(/\bin ([A-Z][^·\n,]+(?:, [A-Z][^·\n]+)?)/);
  if (cm) city = cm[1].trim();

  let hostName = '';
  const hm = t.match(/Hosted by ([^\n·]+)/i) || t.match(/Meet your host[\s\S]{0,80}?\n([^\n]+)\n/i);
  if (hm) hostName = hm[1].split(/Response rate|Responds|Joined|Superhost|Co-?host/i)[0].trim().slice(0, 60);

  const photoSet = new Set();
  for (const m of html.matchAll(/muscache\.com\/im\/pictures\/([^"'?\s\\]+)/g)) {
    if (!/\/user\/|avatar|profile/i.test(m[1])) photoSet.add(m[1].replace(/\.(jpe?g|png|webp).*$/i, ''));
  }
  const showAll = num(/Show all (\d+) photos/i);

  const desc = document.querySelector('[data-section-id^="DESCRIPTION"]');
  const descLength = desc ? desc.innerText.trim().length : null;

  // Calendar: count open vs blocked days over the next 30 days.
  let calendar = null;
  const days = document.querySelectorAll('[data-testid^="calendar-day-"]');
  if (days.length) {
    const now = new Date(); now.setHours(0, 0, 0, 0);
    const end = new Date(now); end.setDate(end.getDate() + 30);
    let checked = 0, open = 0;
    const seen = new Set();
    for (const d of days) {
      const dm = d.getAttribute('data-testid').match(/(\d{2})\/(\d{2})\/(\d{4})/);
      if (!dm || seen.has(dm[0])) continue;
      seen.add(dm[0]);
      const dt = new Date(+dm[3], +dm[1] - 1, +dm[2]);
      if (dt < now || dt >= end) continue;
      checked++;
      const blocked = d.getAttribute('data-is-day-blocked') === 'true' || d.getAttribute('aria-disabled') === 'true';
      if (!blocked) open++;
    }
    if (checked) calendar = { checked, open };
  }

  let price = num(/\$\s?([\d,]+)\s*(?:\/\s*)?night/i);
  if (!price) {
    const tot = t.match(/\$\s?([\d,]+)\s*(?:total\s*)?for\s*(\d+)\s*nights?/i);
    if (tot) price = Math.round(parseInt(tot[1].replace(/,/g, ''), 10) / parseInt(tot[2], 10));
  }

  const rt = t.match(/Respond(?:s)? (within an hour|within a few hours|within a day|in a few days or more)/i);

  // Host profile link (for the host check) and review complaints.
  const hostA = document.querySelector('a[href*="/users/show/"], a[href*="/users/profile/"]');
  const hostUrl = hostA ? new URL(hostA.getAttribute('href'), location.origin).href.split('?')[0] : '';
  const THEMES = {
    communication: /(slow to respond|did ?n[o']?t respond|no response|hard to reach|never (?:responded|replied|heard back)|unresponsive|took (?:hours|a day|forever) to (?:respond|reply))/i,
    cleanliness: /(dirty|not clean|was ?n[o']?t clean|unclean|hair (?:in|on)|stain|smell|smelled|dusty|mold|bugs|ants|cobweb)/i,
    'check-in': /(check.?in (?:was|issue|problem|instructions were)|could ?n[o']?t get in|lock ?box|door code|code did ?n[o']?t|locked out)/i,
    maintenance: /(broken|did ?n[o']?t work|not working|wi-?fi (?:was|did|kept)|no hot water|heater (?:was|did)|hot tub (?:was|did)|leak)/i,
    accuracy: /(not as (?:pictured|described|advertised)|misleading|smaller than (?:it looked|expected|pictured))/i
  };
  const revEl = document.querySelector('[data-section-id^="REVIEWS"]');
  const revText = revEl ? revEl.innerText : '';
  const reviewComplaints = [];
  for (const sentence of revText.split(/(?<=[.!?])\s+|\n+/)) {
    for (const [theme, re] of Object.entries(THEMES)) {
      if (re.test(sentence) && !/\b(not|never|no) (an? )?(issue|problem)s?\b/i.test(sentence)) {
        reviewComplaints.push({ theme, text: sentence.trim().slice(0, 160) });
        break;
      }
    }
    if (reviewComplaints.length >= 5) break;
  }
  const complaintThemes = [...new Set(reviewComplaints.map(c => c.theme))];
  return {
    blocked: false,
    detailed: true,
    id: idm ? idm[1] : '',
    url: location.origin + location.pathname,
    title: h1 ? h1.innerText.trim() : og,
    city,
    hostName,
    superhost: /\bSuperhost\b/.test(t),
    guestFav: /guest favou?rite/i.test(t),
    rating: num(/(\d\.\d{1,2})\s*(?:·|\n)\s*\d[\d,]*\s+reviews?/i) || num(/Rated (\d\.\d{1,2}) out of 5/i),
    reviews: num(/(\d[\d,]*)\s+reviews?/i),
    isNew: /(^|\n)\s*New\s*(·|\n)/.test(t) && !/\d+\s+reviews?/i.test(t),
    coHosts: /\bCo-?hosts?\b/i.test(t),
    responseRate: num(/Response rate:?\s*(\d+)%/i),
    responseTime: rt ? rt[1] : '',
    yearsHosting: num(/(\d+)\s+years? hosting/i),
    bedrooms: num(/(\d+)\s+bedrooms?/i),
    photos: Math.max(photoSet.size, showAll || 0) || null,
    descLength,
    amenities: num(/Show all (\d+) amenities/i),
    price,
    calendar,
    inLA: /Los Angeles, (?:California|CA)/i.test(t),
    hostUrl,
    reviewsRead: !!revEl,
    reviewComplaints,
    complaintThemes
  };
}

async function readHostPage() {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const bodyText = () => (document.body && document.body.innerText) || '';
  for (let i = 0; i < 30 && bodyText().length < 200; i++) {
    if (/access denied|verify you are a human|captcha/i.test(bodyText())) return { blocked: true };
    await sleep(500);
  }
  for (let i = 0; i < 4; i++) { window.scrollBy(0, window.innerHeight); await sleep(600); }
  await sleep(1000);
  const t = bodyText().replace(/\u00a0/g, ' ');
  if (/access denied|verify you are a human|captcha/i.test(t)) return { blocked: true };
  const num = re => { const m = t.match(re); return m ? parseFloat(m[1].replace(/,/g, '')) : null; };
  const lives = t.match(/Lives in ([^\n]+)/i);
  const rooms = new Set();
  for (const a of document.querySelectorAll('a[href*="/rooms/"]')) { const m = a.getAttribute('href').match(/\/rooms\/(?:plus\/)?(\d+)/); if (m) rooms.add(m[1]); }
  const listed = num(/(?:View all|Show all)\s+(\d+)\s+listings?/i) || num(/(\d+)\s+listings?\b/i);
  return {
    blocked: false,
    hostLivesIn: lives ? lives[1].trim().slice(0, 80) : '',
    hostListings: Math.max(rooms.size, listed || 0) || null,
    hostYears: num(/(\d+)\s+Years? hosting/i),
    hostChecked: true
  };
}

// ---------- Helper window and scan orchestration ----------

let stopFlag = false;
let running = false;
let helper = null; // { windowId, tabId }

function send(msg) { chrome.runtime.sendMessage(msg).catch(() => {}); }
function progress(text, pct) { send({ type: 'progress', text, pct }); }
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function humanPause(st) { await sleep(1000 * (st.minDelay + Math.random() * Math.max(0, st.maxDelay - st.minDelay))); }

async function openHelper() {
  const w = await chrome.windows.create({ url: 'https://www.airbnb.com/', focused: false, width: 1280, height: 900, type: 'normal' });
  await sleep(3000);
  helper = { windowId: w.id, tabId: w.tabs[0].id };
  return helper;
}
async function closeHelper() {
  if (helper) { try { await chrome.windows.remove(helper.windowId); } catch (e) {} }
  helper = null;
}
// Navigate the helper tab and wait until the Airbnb page itself has finished loading.
// Ignores the blank starting page and any earlier page still finishing.
function loadTab(tabId, url) {
  return new Promise((resolve, reject) => {
    let finished = false;
    const done = ok => {
      if (finished) return; finished = true;
      chrome.tabs.onUpdated.removeListener(fn); clearTimeout(timer);
      ok ? setTimeout(resolve, 1500) : reject(new Error('Page took too long to load'));
    };
    const fn = (id, info, tab) => {
      if (id === tabId && info.status === 'complete' && tab && /^https:\/\/www\.airbnb\.com\//.test(tab.url || '')) done(true);
    };
    const timer = setTimeout(async () => {
      try { const t = await chrome.tabs.get(tabId); done(/^https:\/\/www\.airbnb\.com\//.test(t.url || '')); } catch (e) { done(false); }
    }, 45000);
    chrome.tabs.onUpdated.addListener(fn);
    chrome.tabs.update(tabId, { url });
  });
}
async function run(tabId, func) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const t = await chrome.tabs.get(tabId);
    if (/^https:\/\/www\.airbnb\.com\//.test(t.url || '')) {
      const [res] = await chrome.scripting.executeScript({ target: { tabId }, func });
      return res ? res.result : null;
    }
    await sleep(2000);
  }
  throw new Error('Airbnb page did not open in the helper window');
}

function dates(nights) {
  const d = new Date();
  const add = (5 - d.getDay() + 7) % 7 || 7; // next Friday
  d.setDate(d.getDate() + add);
  const out = new Date(d); out.setDate(out.getDate() + nights);
  const f = x => x.toISOString().slice(0, 10);
  return { checkin: f(d), checkout: f(out) };
}

function searchUrl(market, page, dt) {
  const slug = market.query.replace(/,\s*/g, '--').replace(/\s+/g, '-');
  const p = new URLSearchParams({ query: market.query, adults: '2', checkin: dt.checkin, checkout: dt.checkout });
  if (page > 0) p.set('items_offset', String(page * 18));
  return `https://www.airbnb.com/s/${encodeURIComponent(slug)}/homes?${p}`;
}

async function hostInfo(tabId, hostUrl) {
  const cache = await HS.get('hosts', {});
  const key = hostUrl.replace(/\/$/, '');
  if (cache[key] && Date.now() - cache[key].at < 14 * 864e5) return cache[key].data;
  await loadTab(tabId, hostUrl);
  const H = await run(tabId, readHostPage);
  if (H && !H.blocked) { cache[key] = { at: Date.now(), data: H }; await HS.set('hosts', cache); }
  return H;
}

async function saveListing(L, ctx) {
  const listings = await HS.get('listings', {});
  const prev = listings[L.id] || {};
  const merged = Object.assign({}, prev, Object.fromEntries(Object.entries(L).filter(([, v]) => v !== null && v !== '' && v !== undefined)));
  merged.scoreInfo = HS.score(merged, ctx);
  merged.updatedAt = Date.now();
  listings[L.id] = merged;
  await HS.set('listings', listings);
  return merged;
}

async function scan(opts) {
  if (running) return;
  running = true; stopFlag = false;
  const st = await HS.settings();
  const markets = HS.MARKETS.filter(m => opts.markets.includes(m.id)).concat(opts.custom ? [{ id: 'custom-' + opts.custom.toLowerCase().replace(/\W+/g, '-'), name: opts.custom, query: opts.custom }] : []);
  const dt = dates(opts.nights || st.nights);
  const pages = opts.pages || st.pages, deep = opts.deep || st.deep;
  const totalSteps = markets.length * (pages + deep);
  let step = 0;
  const tick = text => progress(text, Math.round(100 * (++step) / totalSteps));
  try {
    const { tabId } = await openHelper();
    for (const market of markets) {
      if (stopFlag) break;
      let cards = [];
      for (let p = 0; p < pages && !stopFlag; p++) {
        await loadTab(tabId, searchUrl(market, p, dt));
        const res = await run(tabId, readSearchPage);
        if (!res || res.blocked) { progress(`Airbnb showed a check page on ${market.name}. Stopping so your account stays safe.`, 100); stopFlag = true; break; }
        cards = cards.concat(res.cards.filter(c => !cards.some(x => x.id === c.id)));
        tick(`${market.name}: read search page ${p + 1} (${cards.length} listings)`);
        await humanPause(st);
      }
      const med = HS.median(cards.map(c => c.price));
      const ctx = { median: med };
      for (const c of cards) await saveListing(Object.assign({ market: market.name, marketId: market.id, url: `https://www.airbnb.com/rooms/${c.id}` }, c), ctx);
      const ranked = cards.map(c => ({ c, s: HS.score(c, ctx).score })).sort((a, b) => b.s - a.s).slice(0, deep);
      let n = 0;
      for (const { c } of ranked) {
        if (stopFlag) break;
        n++;
        await loadTab(tabId, `https://www.airbnb.com/rooms/${c.id}?check_in=${dt.checkin}&check_out=${dt.checkout}&adults=2`);
        const L = await run(tabId, readListingPage);
        if (!L || L.blocked) { progress('Airbnb showed a check page. Stopping so your account stays safe.', 100); stopFlag = true; break; }
        L.id = L.id || c.id;
        let saved = await saveListing(Object.assign({ market: market.name, marketId: market.id }, L), ctx);
        if (st.hostCheck && L.hostUrl && saved.scoreInfo.score >= 35 && !stopFlag) {
          await humanPause(st);
          const H = await hostInfo(tabId, L.hostUrl);
          if (H && H.blocked) { progress('Airbnb showed a check page. Stopping so your account stays safe.', 100); stopFlag = true; break; }
          if (H) saved = await saveListing(Object.assign({ id: L.id }, H), ctx);
        }
        tick(`${market.name}: read listing ${n} of ${ranked.length}`);
        send({ type: 'updated' });
        await humanPause(st);
      }
      const scans = await HS.get('scans', {});
      scans[market.id] = { name: market.name, at: Date.now(), ids: cards.map(c => c.id), median: med };
      await HS.set('scans', scans);
      send({ type: 'updated' });
    }
  } catch (e) {
    progress('Scan error: ' + e.message, 100);
  } finally {
    await closeHelper();
    running = false;
    send({ type: 'done', stopped: stopFlag });
  }
}

async function auditUrl(url, then) {
  const m = String(url).match(/\/rooms\/(?:plus\/)?(\d+)/);
  if (!m) return { error: 'That does not look like an Airbnb listing link.' };
  const { tabId } = await openHelper();
  try {
    await loadTab(tabId, `https://www.airbnb.com/rooms/${m[1]}`);
    const L = await run(tabId, readListingPage);
    if (!L || L.blocked) return { error: 'Airbnb showed a check page. Try again later.' };
    L.id = L.id || m[1];
    const listings = await HS.get('listings', {});
    const prev = listings[L.id] || {};
    const scans = await HS.get('scans', {});
    const sc = prev.marketId && scans[prev.marketId];
    let saved = await saveListing(L, { median: sc ? sc.median : 0 });
    if (L.hostUrl) {
      await sleep(3000);
      const H = await hostInfo(tabId, L.hostUrl);
      if (H && !H.blocked) saved = await saveListing(Object.assign({ id: L.id }, H), { median: sc ? sc.median : 0 });
    }
    if (then === 'pipeline') await addToPipeline(saved.id);
    return { id: saved.id };
  } finally { await closeHelper(); }
}

async function addToPipeline(id) {
  const pipe = await HS.get('pipeline', {});
  if (!pipe[id]) pipe[id] = { id, stage: 'To contact', channel: '', handle: '', notes: '', followUp: '', addedAt: Date.now(), history: [{ at: Date.now(), stage: 'To contact' }] };
  await HS.set('pipeline', pipe);
}

// ---------- Wiring ----------

function openPage(page) { chrome.tabs.create({ url: chrome.runtime.getURL(page) }); }

chrome.action.onClicked.addListener(() => openPage('app.html'));
chrome.omnibox.onInputEntered.addListener(() => openPage('app.html'));

// Re-score everything already saved whenever the extension is installed, updated or reloaded,
// so scoring changes apply to old scans too.
async function rescoreAll() {
  const listings = await HS.get('listings', {});
  const scans = await HS.get('scans', {});
  for (const L of Object.values(listings)) {
    const sc = L.marketId && scans[L.marketId];
    L.scoreInfo = HS.score(L, { median: sc ? sc.median : 0 });
  }
  await HS.set('listings', listings);
}

chrome.runtime.onInstalled.addListener(() => {
  rescoreAll();
  chrome.contextMenus.removeAll(() => {
    const pat = ['https://www.airbnb.com/rooms/*'];
    chrome.contextMenus.create({ id: 'hs-audit', title: 'Host Scout: audit this listing', contexts: ['page'], documentUrlPatterns: pat });
    chrome.contextMenus.create({ id: 'hs-pipe', title: 'Host Scout: add host to pipeline', contexts: ['page'], documentUrlPatterns: pat });
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!tab || !tab.id) return;
  const L = await run(tab.id, readListingPage);
  if (!L || L.blocked || !L.id) return;
  const listings = await HS.get('listings', {});
  const prev = listings[L.id] || {};
  const scans = await HS.get('scans', {});
  const sc = prev.marketId && scans[prev.marketId];
  const saved = await saveListing(L, { median: sc ? sc.median : 0 });
  if (info.menuItemId === 'hs-pipe') { await addToPipeline(saved.id); openPage('pipeline.html'); }
  else openPage('audit.html?id=' + saved.id);
});

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg.type === 'scan') { scan(msg); reply({ ok: true }); return false; }
  if (msg.type === 'stop') { stopFlag = true; reply({ ok: true }); return false; }
  if (msg.type === 'status') { reply({ running }); return false; }
  if (msg.type === 'auditUrl') { auditUrl(msg.url, msg.then).then(reply); return true; }
  if (msg.type === 'addToPipeline') { addToPipeline(msg.id).then(() => reply({ ok: true })); return true; }
  return false;
});
