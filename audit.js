{
  const $ = id => document.getElementById(id);
  const SEV = { 3: 'High impact', 2: 'Medium', 1: 'Quick win' };
  let st;

  function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('show'); setTimeout(() => el.classList.remove('show'), 1800); }

  function auditText(L, s, est) {
    const lines = [];
    lines.push(`Listing audit: ${L.title || 'Airbnb listing'}${L.city ? ' (' + L.city + ')' : ''}`);
    lines.push('');
    if (est) {
      lines.push(`Estimated booked nights, next 30 days: ${Math.round(est.current * 100)}%${est.measured ? '' : ' (assumed)'}`);
      lines.push(`Monthly revenue now: about ${HS.money(est.revNow)}. At ${Math.round(est.target * 100)}% booked: about ${HS.money(est.revTarget)}.`);
      lines.push(`Opportunity: about ${HS.money(est.lift)} a month.`);
      lines.push('');
    }
    if ((s.categories || []).length) { lines.push('Main areas: ' + s.categories.map(id => HS.catById(id).name).join(', ') + '.'); lines.push(''); }
    if ((L.reviewComplaints || []).length) { lines.push('What recent guests mentioned:'); L.reviewComplaints.slice(0, 3).forEach(c => lines.push('  "' + c.text + '"')); lines.push(''); }
    lines.push('What I would fix, in order:');
    s.issues.forEach((i, n) => lines.push(`${n + 1}. ${i.text[0].toUpperCase() + i.text.slice(1)}. Fix: ${i.fix}.`));
    if (!s.issues.length) lines.push('This listing is in good shape. Small gains only.');
    lines.push('');
    lines.push('Numbers are rough estimates from public listing data.');
    return lines.join('\n');
  }

  async function showReport(id) {
    const listings = await HS.get('listings', {});
    const pipe = await HS.get('pipeline', {});
    const L = listings[id];
    if (!L) { $('report').innerHTML = '<div class="empty">That listing has not been read yet. Paste its link above.</div>'; return; }
    const s = L.scoreInfo || HS.score(L);
    const est = HS.estimate(L, st);
    const pct = x => Math.round(x * 100) + '%';
    $('report').innerHTML = `
      <section class="panel">
        <div class="row" style="align-items:flex-start;gap:16px">
          ${L.thumb ? `<img src="${HS.esc(L.thumb)}" alt="" style="width:180px;height:120px;object-fit:cover;border-radius:8px">` : ''}
          <div style="flex:1 1 300px">
            <div class="mute small">Listing audit</div>
            <h1>${HS.esc(L.title || 'Listing ' + L.id)}</h1>
            <div class="mute">${HS.esc(L.city || L.market || '')} · Hosted by ${HS.esc(L.hostName || 'unknown')} · ${HS.money(L.price)} / night · ${L.rating ? L.rating.toFixed(2) + ' (' + (L.reviews || 0) + ' reviews)' : 'no rating yet'}</div>
            ${L.hostLivesIn || L.hostListings || L.hostYears ? `<div class="mute small">${[L.hostLivesIn ? 'Host lives in ' + HS.esc(L.hostLivesIn) : '', L.hostListings ? L.hostListings + ' listing' + (L.hostListings > 1 ? 's' : '') : '', L.hostYears ? L.hostYears + ' years hosting' : ''].filter(Boolean).join(' · ')}</div>` : ''}
            <div style="margin-top:6px">${HS.catPills(s)}${s.flags.map(f => `<span class="pill ${f === 'Top lead' ? 'red' : f === 'Pro manager' || f === 'Has co-host' || f === 'LA rules' ? 'warn' : ''}">${HS.esc(f)}</span>`).join('')}</div>
          </div>
          <div style="text-align:center"><span class="tier ${s.tier}" style="width:64px;height:64px;font-size:22px">${s.score}</span><div class="mute small">${s.tier} prospect</div></div>
        </div>
      </section>
      ${est ? `<div class="stats" style="margin-bottom:16px">
        <div class="stat"><b>${pct(est.current)}</b><span>Booked, next 30 days${est.measured ? '' : ' (assumed)'}</span></div>
        <div class="stat"><b>${HS.money(est.revNow)}</b><span>Est. revenue / month now</span></div>
        <div class="stat"><b>${HS.money(est.revTarget)}</b><span>At ${pct(est.target)} booked</span></div>
        <div class="stat" style="border-color:var(--red)"><b style="color:var(--red)">${HS.money(est.lift)}</b><span>Monthly opportunity</span></div>
        <div class="stat"><b>${HS.money(est.fee)}</b><span>Your fee at ${st.coHostFeePct}% (est.)</span></div>
      </div>` : ''}
      <section class="panel">
        <h2>What to fix, in order</h2>
        ${s.issues.length ? `<table><thead><tr><th>Impact</th><th>Problem</th><th>Fix</th></tr></thead><tbody>${s.issues.map(i => `<tr><td><span class="pill ${i.sev === 3 ? 'red' : ''}">${SEV[i.sev]}</span></td><td>${HS.esc(i.text[0].toUpperCase() + i.text.slice(1))}</td><td>${HS.esc(i.fix[0].toUpperCase() + i.fix.slice(1))}</td></tr>`).join('')}</tbody></table>` : '<p class="mute">No major problems found. This host may not need much help.</p>'}
        ${(L.reviewComplaints || []).length ? `<h2 style="margin-top:16px">What guests are saying</h2>${L.reviewComplaints.map(c => `<div class="quote"><span class="pill">${HS.esc(c.theme)}</span> ${HS.esc(c.text)}</div>`).join('')}` : ''}
        ${(s.categories || []).length ? `<h2 style="margin-top:16px">How I would help</h2><ul>${s.categories.map(id => { const c = HS.catById(id); return `<li><b>${HS.esc(c.name)}:</b> ${HS.esc(c.sell)}</li>`; }).join('')}</ul>` : ''}
        <p class="mute small">Booked share is read from the listing calendar and includes nights the owner blocked, so treat it as a rough signal. Revenue figures are estimates.</p>
      </section>
      <div class="row noprint">
        <button class="primary" id="copy">Copy audit as text</button>
        <button id="print">Print or save as PDF</button>
        <button id="pipe" ${pipe[L.id] ? 'disabled' : ''}>${pipe[L.id] ? 'In pipeline' : '+ Add to pipeline'}</button>
        <a class="btn" href="${HS.esc(L.url || 'https://www.airbnb.com/rooms/' + L.id)}" target="_blank">Open listing</a>
      </div>`;
    $('copy').onclick = async () => { try { await navigator.clipboard.writeText(auditText(L, s, est)); toast('Audit copied'); } catch (e) { toast('Copy failed'); } };
    $('print').onclick = () => window.print();
    $('pipe').onclick = async () => { await chrome.runtime.sendMessage({ type: 'addToPipeline', id: L.id }); toast('Added to pipeline'); showReport(id); };
  }

  async function showList() {
    const listings = await HS.get('listings', {});
    const list = Object.values(listings).filter(L => L.detailed && L.scoreInfo).sort((a, b) => b.scoreInfo.score - a.scoreInfo.score).slice(0, 60);
    $('list').innerHTML = `<section class="panel"><h2>Listings ready to audit</h2>${list.length ? `<table><tbody>${list.map(L => `<tr><td><span class="tier ${L.scoreInfo.tier}">${L.scoreInfo.score}</span></td><td><a href="audit.html?id=${L.id}" class="title">${HS.esc(L.title || L.id)}</a><div class="mute small">${HS.esc(L.city || L.market || '')} · ${HS.esc(L.hostName || '')}</div></td></tr>`).join('')}</tbody></table>` : '<div class="empty">Run a scan on the Find page, or paste a listing link above.</div>'}</section>`;
  }

  $('run').addEventListener('click', async () => {
    const url = $('url').value.trim(); if (!url) return;
    $('run').disabled = true; $('status').textContent = 'Reading the listing in a helper window...';
    const res = await chrome.runtime.sendMessage({ type: 'auditUrl', url });
    $('run').disabled = false; $('status').textContent = '';
    if (res && res.error) toast(res.error); else location.search = '?id=' + res.id;
  });

  (async () => {
    st = await HS.settings();
    const id = new URLSearchParams(location.search).get('id');
    if (id) showReport(id); else showList();
  })();
}
