{
  const $ = id => document.getElementById(id);
  let stageFilter = '';
  let tpls = [];
  let st;

  function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('show'); setTimeout(() => el.classList.remove('show'), 1800); }
  const today = () => new Date().toISOString().slice(0, 10);
  const plusDays = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };


  async function render() {
    const pipe = await HS.get('pipeline', {});
    const listings = await HS.get('listings', {});
    const entries = Object.values(pipe).map(p => ({ p, L: listings[p.id] || { id: p.id } }));

    const count = s => entries.filter(e => e.p.stage === s).length;
    const messaged = entries.filter(e => e.p.stage !== 'To contact').length;
    const replied = entries.filter(e => ['Replied', 'Call booked', 'Signed'].includes(e.p.stage)).length;
    const revenue = entries.filter(e => e.p.stage === 'Signed').reduce((a, e) => { const est = HS.estimate(e.L, st); return a + (est ? est.fee : 0); }, 0);
    $('stats').innerHTML = [
      ['In pipeline', entries.length], ['Messaged', messaged], ['Reply rate', messaged ? Math.round(100 * replied / messaged) + '%' : 'n/a'],
      ['Calls booked', count('Call booked')], ['Signed', count('Signed')], ['Signed fees / mo (est.)', HS.money(revenue)]
    ].map(([k, v]) => `<div class="stat"><b>${v}</b><span>${k}</span></div>`).join('');

    const catRows = HS.CATEGORIES.map(c => {
      const es = entries.filter(e => ((e.L.scoreInfo || {}).categories || [])[0] === c.id);
      const msg = es.filter(e => e.p.stage !== 'To contact').length;
      const rep = es.filter(e => ['Replied', 'Call booked', 'Signed'].includes(e.p.stage)).length;
      const sig = es.filter(e => e.p.stage === 'Signed').length;
      return `<tr><td><i class="dot ${c.color}"></i>${HS.esc(c.name)}</td><td class="mute small">${HS.esc(c.sell)}</td><td class="num">${es.length}</td><td class="num">${msg}</td><td class="num">${msg ? Math.round(100 * rep / msg) + '%' : 'n/a'}</td><td class="num">${sig}</td></tr>`;
    }).join('');
    $('catstats').innerHTML = `<table><thead><tr><th>Lead category</th><th>What you sell them</th><th class="num">Hosts</th><th class="num">Messaged</th><th class="num">Reply rate</th><th class="num">Signed</th></tr></thead><tbody>${catRows}</tbody></table><div class="mute small" style="margin-top:6px">Each host counts under its lead category, the one its message is built around.</div>`;

    $('stagefilter').innerHTML = ['', ...HS.STAGES].map(s => `<span class="chip ${stageFilter === s ? 'on' : ''}" data-s="${HS.esc(s)}">${s || 'All'} (${s ? count(s) : entries.length})</span>`).join('');

    const t = today();
    const list = entries.filter(e => !stageFilter || e.p.stage === stageFilter).sort((a, b) => {
      const da = a.p.followUp && a.p.followUp <= t ? 0 : 1, db = b.p.followUp && b.p.followUp <= t ? 0 : 1;
      if (da !== db) return da - db;
      return ((b.L.scoreInfo || {}).score || 0) - ((a.L.scoreInfo || {}).score || 0);
    });
    $('empty').style.display = list.length ? 'none' : 'block';
    const best = {};
    $('cards').innerHTML = list.map(({ p, L }) => {
      const s = L.scoreInfo || { score: 0, tier: 'Cold', issues: [], categories: [], flags: [] };
      const due = p.followUp && p.followUp <= t && !['Signed', 'Not a fit'].includes(p.stage);
      best[p.id] = HS.bestTemplateId(L);
      return `<div class="panel" data-id="${p.id}">
        <div class="row" style="align-items:flex-start;gap:14px">
          <span class="tier ${s.tier}">${s.score}</span>
          <div style="flex:1 1 280px">
            <div class="title">${HS.esc(L.hostName || 'Unknown host')} · ${HS.esc(L.title || 'Listing ' + p.id)}</div>
            <div class="mute small">${HS.esc(L.city || L.market || '')} · ${HS.money(L.price)} / night · ${L.rating ? L.rating.toFixed(2) + ' rating' : 'no rating'}</div>
            <div>${due ? '<span class="pill red">Follow up due</span>' : ''}${HS.catPills(s)}${(s.flags || []).filter(f => f === 'Top lead' || f === 'Out of town owner').map(f => `<span class="pill ${f === 'Top lead' ? 'red' : ''}">${HS.esc(f)}</span>`).join('')}</div>
            <div>${s.issues.slice(0, 3).map(i => `<span class="pill">${HS.esc(i.text)}</span>`).join('')}</div>
            ${L.hostLivesIn || L.hostListings ? `<div class="mute small">${L.hostLivesIn ? 'Lives in ' + HS.esc(L.hostLivesIn) : ''}${L.hostLivesIn && L.hostListings ? ' · ' : ''}${L.hostListings ? L.hostListings + ' listing' + (L.hostListings > 1 ? 's' : '') : ''}</div>` : ''}
          </div>
          <div class="row">
            <a class="btn" href="audit.html?id=${p.id}">Audit</a>
            <a class="btn" href="${HS.esc(L.url || 'https://www.airbnb.com/rooms/' + p.id)}" target="_blank">Listing</a>
            <button data-act="remove">Remove</button>
          </div>
        </div>
        <div class="row" style="margin-top:12px">
          <label>Stage<select data-f="stage">${HS.STAGES.map(x => `<option ${x === p.stage ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
          <label>Channel<select data-f="channel"><option value="">Pick one</option>${HS.CHANNELS.map(x => `<option ${x === p.channel ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
          <label>Handle or contact<input data-f="handle" value="${HS.esc(p.handle)}" placeholder="@handle, email or site"></label>
          <label>Follow up on<input type="date" data-f="followUp" value="${HS.esc(p.followUp)}"></label>
          <label style="flex:1 1 240px">Notes<input data-f="notes" value="${HS.esc(p.notes)}"></label>
        </div>
        <div class="row" style="margin-top:10px">
          <select data-act="tpl">${tpls.map(x => `<option value="${HS.esc(x.id)}" ${x.id === best[p.id] ? 'selected' : ''}>${x.id === best[p.id] ? '★ ' : ''}${HS.esc(x.name)}</option>`).join('')}</select>
          <button class="primary" data-act="copy">Copy message</button>
          <a class="btn" target="_blank" href="https://www.google.com/search?q=${encodeURIComponent((L.hostName || '') + ' ' + (L.city || L.market || '') + ' airbnb host instagram')}">Find host online</a>
        </div>
      </div>`;
    }).join('');
  }

  $('stagefilter').addEventListener('click', e => { const c = e.target.closest('.chip'); if (!c) return; stageFilter = c.dataset.s; render(); });

  $('cards').addEventListener('change', async e => {
    const f = e.target.dataset.f; if (!f) return;
    const id = e.target.closest('[data-id]').dataset.id;
    const pipe = await HS.get('pipeline', {});
    const p = pipe[id]; if (!p) return;
    p[f] = e.target.value;
    if (f === 'stage') {
      p.history = (p.history || []).concat({ at: Date.now(), stage: p.stage });
      if (p.stage === 'Messaged' && !p.followUp) p.followUp = plusDays(3);
      if (p.stage === 'Replied') p.followUp = '';
    }
    await HS.set('pipeline', pipe);
    if (f === 'stage') render();
  });

  $('cards').addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    const id = b.closest('[data-id]').dataset.id;
    if (b.dataset.act === 'remove') {
      const pipe = await HS.get('pipeline', {}); delete pipe[id]; await HS.set('pipeline', pipe); render();
    }
    if (b.dataset.act === 'copy') {
      const listings = await HS.get('listings', {});
      const tid = b.closest('[data-id]').querySelector('[data-act="tpl"]').value;
      const tpl = tpls.find(x => x.id === tid) || tpls[0];
      const text = HS.fill(tpl.body, listings[id] || { id }, st, tpl.id);
      try { await navigator.clipboard.writeText(text); toast('Message copied'); } catch (err) { toast('Copy failed'); }
    }
  });

  $('addbtn').addEventListener('click', async () => {
    const url = $('addurl').value.trim(); if (!url) return;
    $('addbtn').disabled = true; $('addbtn').textContent = 'Reading listing...';
    const res = await chrome.runtime.sendMessage({ type: 'auditUrl', url, then: 'pipeline' });
    $('addbtn').disabled = false; $('addbtn').textContent = 'Add';
    if (res && res.error) toast(res.error); else { $('addurl').value = ''; toast('Added'); render(); }
  });

  $('export').addEventListener('click', async () => {
    const pipe = await HS.get('pipeline', {}); const listings = await HS.get('listings', {});
    const rows = [['Host', 'Listing', 'City', 'URL', 'Score', 'Tier', 'Stage', 'Channel', 'Handle', 'Follow up', 'Notes', 'Night price', 'Rating', 'Reviews', 'Categories', 'Lives in', 'Host listings', 'Top issue']];
    for (const p of Object.values(pipe)) {
      const L = listings[p.id] || {}; const s = L.scoreInfo || { issues: [], categories: [] };
      rows.push([L.hostName, L.title, L.city || L.market, L.url, s.score, s.tier, p.stage, p.channel, p.handle, p.followUp, p.notes, L.price, L.rating, L.reviews, (s.categories || []).map(c => HS.catById(c).name).join('; '), L.hostLivesIn, L.hostListings, (s.issues[0] || {}).text]);
    }
    const text = HS.csv(rows);
    try { await navigator.clipboard.writeText(text); toast('CSV copied. Paste it into Sheets.'); } catch (err) { toast('Copy failed'); }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = 'host-scout-pipeline.csv'; a.click();
  });

  function drawTpls() {
    $('tpls').innerHTML = tpls.map((x, i) => `<div style="margin-bottom:12px" data-i="${i}"><input data-t="name" value="${HS.esc(x.name)}" style="width:300px;margin-bottom:6px"><textarea data-t="body">${HS.esc(x.body)}</textarea></div>`).join('');
  }
  $('tpls').addEventListener('input', e => { const i = e.target.closest('[data-i]').dataset.i; tpls[i][e.target.dataset.t] = e.target.value; });
  $('addtpl').addEventListener('click', () => { tpls.push({ id: 't' + Date.now(), name: 'New template', body: 'Hi {first}, ' }); drawTpls(); });
  $('savetpl').addEventListener('click', async () => { await HS.set('templates', tpls); toast('Templates saved'); render(); });
  $('resettpl').addEventListener('click', async () => { tpls = JSON.parse(JSON.stringify(HS.DEFAULT_TEMPLATES)); await HS.set('templates', tpls); drawTpls(); render(); });

  (async () => { st = await HS.settings(); tpls = await HS.templates(); drawTpls(); render(); })();
}
