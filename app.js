{
  const $ = id => document.getElementById(id);
  const selected = new Set(HS.MARKETS.map(m => m.id));
  let catFilter = '';
  let st;

  function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('show'); setTimeout(() => el.classList.remove('show'), 1800); }

  function drawChips() {
    $('markets').innerHTML = HS.MARKETS.map(m => `<span class="chip ${selected.has(m.id) ? 'on' : ''}" data-id="${m.id}">${HS.esc(m.name)}</span>`).join('');
  }
  $('markets').addEventListener('click', e => {
    const c = e.target.closest('.chip'); if (!c) return;
    selected.has(c.dataset.id) ? selected.delete(c.dataset.id) : selected.add(c.dataset.id);
    drawChips();
  });

  async function render() {
    const listings = await HS.get('listings', {});
    const pipe = await HS.get('pipeline', {});
    const scans = await HS.get('scans', {});
    const mf = $('mfilter');
    const cur = mf.value;
    mf.innerHTML = '<option value="">All markets</option>' + Object.entries(scans).map(([id, s]) => `<option value="${HS.esc(id)}">${HS.esc(s.name)}</option>`).join('');
    mf.value = cur;
    const tf = $('tfilter').value, hide = $('hidepros').checked, deepOnly = $('deeponly').checked;
    const base = Object.values(listings)
      .filter(L => L.scoreInfo)
      .filter(L => !mf.value || L.marketId === mf.value)
      .filter(L => !tf || L.scoreInfo.tier === tf)
      .filter(L => !hide || !L.scoreInfo.flags.some(f => f === 'Pro manager' || f === 'Has co-host'))
      .filter(L => !deepOnly || L.detailed);
    const inCat = (L, c) => c === 'top' ? L.scoreInfo.flags.includes('Top lead') : c === 'away' ? L.scoreInfo.flags.includes('Out of town owner') : (L.scoreInfo.categories || []).includes(c);
    const chips = [['', 'All', '']].concat([['top', 'Top leads', 'red']], HS.CATEGORIES.map(c => [c.id, c.name, c.color]), [['away', 'Out of town owner', '']]);
    $('cats').innerHTML = chips.map(([id, name, color]) => `<span class="chip ${catFilter === id ? 'on' : ''}" data-cat="${id}">${color ? `<i class="dot ${color}"></i>` : ''}${HS.esc(name)} <span class="mute">${id ? base.filter(L => inCat(L, id)).length : base.length}</span></span>`).join('');
    const list = base.filter(L => !catFilter || inCat(L, catFilter)).sort((a, b) => b.scoreInfo.score - a.scoreInfo.score);
    $('empty').style.display = list.length ? 'none' : 'block';
    $('rows').innerHTML = list.map(L => {
      const s = L.scoreInfo;
      const open = L.calendar ? `${L.calendar.open}/${L.calendar.checked}` : 'n/a';
      const why = s.issues.slice(0, 2).map(i => `<div class="small">• ${HS.esc(i.text)}</div>`).join('') || '<span class="mute small">Not read in full yet</span>';
      const flags = HS.catPills(s) + s.flags.map(f => `<span class="pill ${f === 'Top lead' ? 'red' : f === 'Pro manager' || f === 'Has co-host' || f === 'LA rules' ? 'warn' : ''}">${HS.esc(f)}</span>`).join('');
      const inPipe = !!pipe[L.id];
      return `<tr>
        <td><span class="tier ${s.tier}">${s.score}</span></td>
        <td>${L.thumb ? `<img class="thumb" src="${HS.esc(L.thumb)}" alt="">` : ''}</td>
        <td><div class="title">${HS.esc(L.title || 'Listing ' + L.id)}</div><div class="mute small">${HS.esc(L.city || L.market || '')}</div>${flags}</td>
        <td>${HS.esc(L.hostName || '')}${L.responseRate != null ? `<div class="mute small">${L.responseRate}% response</div>` : ''}${L.hostLivesIn ? `<div class="mute small">Lives in ${HS.esc(L.hostLivesIn)}</div>` : ''}${L.hostListings ? `<div class="mute small">${L.hostListings} listing${L.hostListings > 1 ? 's' : ''}</div>` : ''}</td>
        <td class="num">${HS.money(L.price)}</td>
        <td class="num">${L.rating ? L.rating.toFixed(2) : (L.isNew ? 'New' : 'n/a')}<div class="mute small">${L.reviews != null ? L.reviews + ' reviews' : ''}</div></td>
        <td class="num">${open}</td>
        <td>${why}</td>
        <td><div class="row" style="flex-wrap:nowrap">
          <button data-act="pipe" data-id="${L.id}" ${inPipe ? 'disabled' : ''}>${inPipe ? 'In pipeline' : '+ Pipeline'}</button>
          <a class="btn" href="audit.html?id=${L.id}">Audit</a>
          <a class="btn" href="${HS.esc(L.url || 'https://www.airbnb.com/rooms/' + L.id)}" target="_blank">Open</a>
        </div></td></tr>`;
    }).join('');
  }

  $('rows').addEventListener('click', async e => {
    const b = e.target.closest('button[data-act="pipe"]'); if (!b) return;
    await chrome.runtime.sendMessage({ type: 'addToPipeline', id: b.dataset.id });
    toast('Added to pipeline'); render();
  });
  ['mfilter', 'tfilter', 'hidepros', 'deeponly'].forEach(id => $(id).addEventListener('change', render));
  $('cats').addEventListener('click', e => { const c = e.target.closest('.chip'); if (!c) return; catFilter = c.dataset.cat; render(); });

  function setRunning(on) {
    $('go').disabled = on; $('stop').disabled = !on;
    $('pbar').style.display = on ? 'block' : $('pbar').style.display;
  }
  function log(t) { const el = $('log'); el.textContent = (new Date().toLocaleTimeString() + '  ' + t + '\n') + el.textContent; }

  $('go').addEventListener('click', async () => {
    const custom = $('custom').value.trim();
    if (!selected.size && !custom) { toast('Pick at least one market'); return; }
    const opts = { type: 'scan', markets: [...selected], custom, nights: +$('nights').value, pages: +$('pages').value, deep: +$('deep').value };
    st = Object.assign(st, { nights: opts.nights, pages: opts.pages, deep: opts.deep });
    await HS.set('settings', st);
    setRunning(true);
    $('pbar').querySelector('i').style.width = '0';
    log('Starting scan. A helper window will open; leave it alone and it closes itself.');
    chrome.runtime.sendMessage(opts);
  });
  $('stop').addEventListener('click', () => { chrome.runtime.sendMessage({ type: 'stop' }); log('Stopping after the current page.'); });

  chrome.runtime.onMessage.addListener(msg => {
    if (msg.type === 'progress') { log(msg.text); $('pbar').style.display = 'block'; $('pbar').querySelector('i').style.width = (msg.pct || 0) + '%'; }
    if (msg.type === 'updated') render();
    if (msg.type === 'done') { setRunning(false); log(msg.stopped ? 'Stopped.' : 'Scan finished.'); render(); }
  });

  (async () => {
    st = await HS.settings();
    $('nights').value = st.nights; $('pages').value = st.pages; $('deep').value = st.deep; $('hidepros').checked = st.hidePros;
    $('hidepros').addEventListener('change', async () => { st.hidePros = $('hidepros').checked; await HS.set('settings', st); });
    drawChips();
    const s = await chrome.runtime.sendMessage({ type: 'status' });
    if (s && s.running) { setRunning(true); log('A scan is running.'); }
    render();
  })();
}
