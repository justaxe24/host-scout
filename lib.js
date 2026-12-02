// Shared code for Host Scout: storage, markets, categories, scoring, audit math, templates.
// Loaded by the extension pages (<script src="lib.js">) and by background.js (importScripts).
(function (g) {
  const MARKETS = [
    { id: 'big-bear', name: 'Big Bear Lake', query: 'Big Bear Lake, CA' },
    { id: 'joshua-tree', name: 'Joshua Tree', query: 'Joshua Tree, CA' },
    { id: 'lake-arrowhead', name: 'Lake Arrowhead', query: 'Lake Arrowhead, CA' }
  ];

  const STAGES = ['To contact', 'Messaged', 'Replied', 'Call booked', 'Signed', 'Not a fit'];
  const CHANNELS = ['Instagram', 'Facebook', 'Email', 'Website form', 'Phone', 'In person', 'Other'];

  // Why a host needs you. Order = pitch priority when a host falls into several.
  const CATEGORIES = [
    { id: 'slow', name: 'Slow replies', color: 'red', tpl: 'cat-slow', sell: 'Full guest messaging' },
    { id: 'empty', name: 'Empty calendar', color: 'red', tpl: 'cat-empty', sell: 'Pricing and listing tune-up' },
    { id: 'guest', name: 'Guest experience', color: 'orange', tpl: 'cat-guest', sell: 'Messaging, cleaning standards, check-in' },
    { id: 'weak', name: 'Weak listing', color: 'orange', tpl: 'cat-weak', sell: 'Listing rebuild into management' },
    { id: 'price', name: 'Mispriced', color: 'grey', tpl: 'cat-price', sell: 'Pricing management' },
    { id: 'new', name: 'Brand new', color: 'grey', tpl: 'cat-new', sell: 'Launch package' }
  ];
  const ISSUE_CAT = {
    open: 'empty', response: 'slow', responsetime: 'slow', rating: 'guest', complaints: 'guest',
    photos: 'weak', desc: 'weak', title: 'weak', amenities: 'weak',
    overpriced: 'price', underpriced: 'price', noreviews: 'new', fewreviews: 'new'
  };

  const DEFAULT_SETTINGS = {
    pages: 2,          // search result pages per market (about 18 listings each)
    deep: 15,          // listings per market to open and read in full
    hostCheck: true,   // also open the host profile for Warm and Hot prospects
    minDelay: 6,       // seconds between page loads (human pace)
    maxDelay: 12,
    nights: 2,
    coHostFeePct: 20,
    targetOccupancy: 65,
    hidePros: true
  };

  const DEFAULT_TEMPLATES = [
    { id: 'cat-slow', name: 'Slow replies', body: 'Hi {first}, I came across {listing} in {city}. Beautiful spot. I noticed {top_issue}. Airbnb ranks hosts who reply within an hour higher, and guests book whoever answers first. I handle guest messaging for hosts remotely, every day, so no message waits. Want me to send over a free audit of your listing?\n\nJustin' },
    { id: 'cat-empty', name: 'Empty calendar', body: 'Hi {first}, I was looking at rentals in {city} and came across {listing}. Great place, but I noticed {top_issue}. That usually comes down to pricing and how the listing shows up in search, which is exactly what I fix: {fix}. From what I can see, roughly {lift} a month is going unbooked. Open to a quick 15 minute call? I can send a free audit either way.\n\nJustin' },
    { id: 'cat-guest', name: 'Guest experience', body: 'Hi {first}, I saw {listing} in {city}. I noticed {top_issue}. Small fixes to check-in, cleaning standards and guest communication usually move a rating up fast, and that moves you up in search. I help hosts with exactly that. Want me to send a free audit with what I would fix first?\n\nJustin' },
    { id: 'cat-weak', name: 'Weak listing', body: 'Hi {first}, I came across {listing} in {city}. The place looks great, but the listing is underselling it: {top_issue}. I rebuild listings (photo plan, title, description) so more of the people who see them actually book. I put together a free audit of yours. Want me to send it?\n\nJustin' },
    { id: 'cat-price', name: 'Mispriced', body: 'Hi {first}, I was comparing rentals in {city} and noticed {top_issue}. Pricing night by night against the market usually fills open dates without dropping your average. I manage pricing for hosts remotely. Want a free look at what I would change on {listing}?\n\nJustin' },
    { id: 'cat-new', name: 'Brand new', body: 'Hi {first}, congrats on launching {listing} in {city}. The first 10 reviews decide how Airbnb ranks a new listing for months. I help new hosts set up launch pricing, guest messaging and a review plan so they start strong. Want me to send a free launch checklist for your place?\n\nJustin' },
    { id: 'followup', name: 'Follow up', body: 'Hi {first}, following up on my note about {listing}. The free audit is ready whenever you want it, no strings attached.\n\nJustin' }
  ];

  const THEME_FIX = {
    communication: 'fast, consistent guest messaging',
    cleanliness: 'a photo checked cleaning checklist for every turnover',
    'check-in': 'clear self check-in instructions sent before arrival',
    maintenance: 'a pre-arrival maintenance check',
    accuracy: 'photos and a description that match the stay'
  };

  async function get(key, fallback) {
    const r = await chrome.storage.local.get(key);
    return r[key] === undefined ? fallback : r[key];
  }
  async function set(key, value) { await chrome.storage.local.set({ [key]: value }); }
  async function settings() { return Object.assign({}, DEFAULT_SETTINGS, await get('settings', {})); }
  async function templates() {
    const saved = await get('templates', null);
    if (!saved) return JSON.parse(JSON.stringify(DEFAULT_TEMPLATES));
    const out = saved.slice();
    for (const d of DEFAULT_TEMPLATES) if (!out.some(t => t.id === d.id)) out.push(JSON.parse(JSON.stringify(d)));
    return out;
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function money(n) { return n ? '$' + Math.round(n).toLocaleString('en-US') : 'n/a'; }
  function median(arr) {
    const a = arr.filter(x => x > 0).sort((x, y) => x - y);
    if (!a.length) return 0;
    const m = Math.floor(a.length / 2);
    return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
  }
  function firstName(name) {
    const n = String(name || '').trim().split(/\s+|&/)[0];
    return n || 'there';
  }
  function catById(id) { return CATEGORIES.find(c => c.id === id); }

  const PRO_WORDS = /\b(llc|inc|properties|property|management|managed|rentals|vacation|hospitality|stays?|group|realty|retreats|cabins|lodging|host team|hosting|resorts?|collection|homes)\b|avantstay|vacasa|evolve|casago|sonder|turnkey|awaze|guesty|hostaway|vrbo|destination|getaways|escapes/i;

  function outOfTown(L) {
    if (!L.hostLivesIn) return false;
    const key = String(L.city || L.market || '').split(',')[0].trim().toLowerCase();
    if (!key) return false;
    return !L.hostLivesIn.toLowerCase().includes(key);
  }

  // Score a listing as a co-hosting prospect and sort it into categories.
  // Works with search-card data only (quick score) and gets sharper once the
  // listing page and host profile have been read.
  function score(L, ctx) {
    ctx = ctx || {};
    const med = ctx.median || 0;
    const issues = [];
    const flags = [];
    let pts = 0;
    const add = (key, sev, text, fix, p) => { issues.push({ key, sev, text, fix, cat: ISSUE_CAT[key] || '' }); pts += p; };

    const cal = L.calendar && L.calendar.checked >= 10 ? L.calendar : null;
    const openRate = cal ? cal.open / cal.checked : null;
    if (cal && openRate > 0.3) {
      add(openRate >= 0.5 ? 'open' : 'openlow', openRate >= 0.6 ? 3 : 2,
        `${cal.open} of the next ${cal.checked} nights are still open`,
        'tune pricing by day of week, loosen minimum stays and refresh the cover photo to lift bookings',
        Math.round(25 * Math.min(1, (openRate - 0.3) / 0.5)));
    }

    if (L.isNew || L.reviews === 0) {
      add('noreviews', 2, 'the listing has no reviews yet', 'launch pricing and a 5 star review plan for the first stays', 8);
    } else if (L.rating) {
      if (L.rating < 4.7) add('rating', 3, `the rating is ${L.rating.toFixed(2)}, below the 4.8 most guests filter for`, 'fix what guests mention in reviews and tighten the cleaning checklist', 15);
      else if (L.rating < 4.8) add('rating', 2, `the rating is ${L.rating.toFixed(2)}, just under the 4.8 guests filter for`, 'small guest experience upgrades and faster replies to push it over 4.9', 8);
      else if (L.rating < 4.85 && !L.guestFav) add('ratingsoft', 1, `the rating is ${L.rating.toFixed(2)}, just under Guest favorite territory`, 'small guest experience upgrades to push it over 4.9', 4);
    }
    if (L.reviews > 0 && L.reviews < 5) add('fewreviews', 1, `only ${L.reviews} reviews so far`, 'a review request after every stay', 5);
    else if (L.reviews >= 5 && L.reviews < 10) add('fewreviewssoft', 1, `only ${L.reviews} reviews so far`, 'a review request after every stay', 3);

    const themes = L.complaintThemes || [];
    if (themes.length) {
      add('complaints', themes.length > 1 ? 3 : 2, `recent reviews mention ${themes.join(' and ')} problems`,
        themes.map(t => THEME_FIX[t] || t).join(', '), Math.min(9, 3 * (L.reviewComplaints || []).length));
    }

    if (L.detailed && !L.superhost && !L.guestFav) add('status', 1, 'it is not a Superhost or Guest favorite listing', 'consistent 5 star stays and fast replies to earn the badges that boost search rank', 8);
    else if (!L.detailed && !L.guestFav) pts += 4;

    if (L.responseRate != null && L.responseRate < 95) add('response', 3, `the host response rate is ${L.responseRate}%`, 'guest messaging handled within the hour, every day', 12);
    if (L.responseTime && /day|few hours/i.test(L.responseTime)) add('responsetime', 2, `the host typically responds ${L.responseTime}`, 'messages answered within an hour, which Airbnb rewards in search', 8);

    if (L.photos != null && L.photos > 0) {
      if (L.photos < 12) add('photos', 3, `there are only ${L.photos} photos`, 'a full photo set with a stronger cover image', 10);
      else if (L.photos < 20) add('photos', 2, `there are ${L.photos} photos, fewer than top listings`, 'more photos covering every room and the outdoor space', 6);
    }
    if (L.descLength != null && L.descLength > 0 && L.descLength < 500) add('desc', 2, 'the description is short', 'a rewritten description that sells the stay', 6);
    if (L.title && (L.title.length < 25 || L.title === L.title.toUpperCase())) add('title', 1, 'the title is weak', 'a clearer, keyword rich title', 4);
    if (L.amenities != null && L.amenities > 0 && L.amenities < 25) add('amenities', 1, `only ${L.amenities} amenities are listed`, 'list every amenity guests filter by', 3);

    if (med && L.price) {
      if (L.price > med * 1.25 && openRate != null && openRate >= 0.5) add('overpriced', 2, `it is priced ${Math.round((L.price / med - 1) * 100)}% above the area median while mostly open`, 'market based pricing that fills open nights', 6);
      if (L.price < med * 0.7 && openRate != null && openRate < 0.3) add('underpriced', 1, 'it books up but looks underpriced for the area', 'raise rates on peak nights', 4);
      pts += Math.round(10 * Math.min(1, L.price / (med * 1.5))); // bigger listings are worth more to you
    }

    const away = outOfTown(L);
    if (away) { flags.push('Out of town owner'); pts += 10; }

    let penalty = 0;
    if (L.coHosts) { flags.push('Has co-host'); penalty += 30; }
    if ((L.hostName && PRO_WORDS.test(L.hostName)) || (L.hostListings && L.hostListings >= 5)) { flags.push('Pro manager'); penalty += 40; }
    if (L.inLA) flags.push('LA rules');
    if (L.isNew) flags.push('New');
    if (L.guestFav) flags.push('Guest favorite');
    if (L.superhost) flags.push('Superhost');

    // Categories: weak listing needs photos or description, or title plus amenities.
    const keys = new Set(issues.map(i => i.key));
    const cats = new Set();
    for (const i of issues) if (i.cat && i.cat !== 'weak') cats.add(i.cat);
    if (keys.has('photos') || keys.has('desc') || (keys.has('title') && keys.has('amenities'))) cats.add('weak');
    const categories = CATEGORIES.map(c => c.id).filter(id => cats.has(id));
    const reds = categories.filter(id => catById(id).color === 'red').length;
    if (reds >= 2 || (reds >= 1 && categories.length >= 3)) flags.unshift('Top lead');

    let s = Math.max(0, Math.min(100, pts - penalty));
    // Hosts who already have help are capped so they never outrank real prospects.
    if (flags.includes('Pro manager')) s = Math.min(s, 25);
    else if (flags.includes('Has co-host')) s = Math.min(s, 40);
    if (penalty && flags[0] === 'Top lead') flags.shift();
    issues.sort((a, b) => b.sev - a.sev);
    return { score: s, tier: s >= 60 ? 'Hot' : s >= 35 ? 'Warm' : 'Cold', issues, flags, categories, openRate, away };
  }

  // Rough monthly revenue math for the audit and the {lift} template variable.
  function estimate(L, st) {
    st = st || DEFAULT_SETTINGS;
    if (!L.price) return null;
    const cal = L.calendar && L.calendar.checked >= 10 ? L.calendar : null;
    const current = cal ? 1 - cal.open / cal.checked : 0.45;
    const target = Math.min(0.85, Math.max(current + 0.15, st.targetOccupancy / 100));
    const revNow = L.price * current * 30;
    const revTarget = L.price * target * 30;
    return { current, target, revNow, revTarget, lift: Math.max(0, revTarget - revNow), fee: revTarget * st.coHostFeePct / 100, measured: !!cal };
  }

  // Template for a listing: its highest priority category, else Empty calendar.
  function bestTemplateId(L) {
    const sc = L.scoreInfo || score(L);
    const c = sc.categories && sc.categories[0];
    return c ? catById(c).tpl : 'cat-empty';
  }

  function fill(body, L, st, tplId) {
    const sc = L.scoreInfo || score(L);
    const cat = (CATEGORIES.find(c => c.tpl === tplId) || {}).id;
    const top = (cat && sc.issues.find(i => i.cat === cat || (cat === 'empty' && i.key === 'openlow'))) || sc.issues[0];
    const est = estimate(L, st);
    const vars = {
      first: firstName(L.hostName),
      name: L.hostName || 'there',
      listing: L.title ? `"${L.title}"` : 'your listing',
      city: L.city || L.market || 'the area',
      top_issue: top ? top.text : 'a few quick wins in the listing',
      fix: top ? top.fix : 'pricing, photos and guest messaging',
      lift: est ? money(est.lift) : 'some revenue',
      price: L.price ? money(L.price) : '',
      rating: L.rating ? L.rating.toFixed(2) : 'new'
    };
    return body.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
  }

  function catPills(sc) {
    return (sc.categories || []).map(id => { const c = catById(id); return `<span class="pill cat-${c.color}">${esc(c.name)}</span>`; }).join('');
  }

  function csv(rows) {
    return rows.map(r => r.map(v => {
      const s = String(v == null ? '' : v);
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }).join(',')).join('\n');
  }

  g.HS = { MARKETS, STAGES, CHANNELS, CATEGORIES, DEFAULT_SETTINGS, DEFAULT_TEMPLATES, get, set, settings, templates, esc, money, median, firstName, catById, score, estimate, bestTemplateId, fill, catPills, csv };
})(typeof self !== 'undefined' ? self : globalThis);
