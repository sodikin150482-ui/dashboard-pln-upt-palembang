(function () {
  const DATA = window.LOGSHEET_2026_DATA;
  const COMP = DATA.completeness || [];
  const TRAFOS = DATA.trafos || [];
  const SF6 = DATA.sf6Pmt || [];
  const OLTC = DATA.oltcCounters || [];
  const MONTHLY = DATA.monthlyPeaks || [];
  const LINES = DATA.lines || [];
  const PMT_CNT = DATA.pmtCounters || [];

  const state = { view: 'penyaluran', ultg: '', gi: '', bay: '', search: '', compFilter: '', loadPick: '', linePick: '', tempPick: '', sf6Pick: '', oltcPick: '', mpPick: '' };
  const charts = {};
  const el = id => document.getElementById(id);

  el('genTime').textContent = DATA.meta.generatedAt;
  el('bGi').textContent = COMP.length;
  el('bTrafo').textContent = TRAFOS.length;
  if (el('bLines')) el('bLines').textContent = LINES.length;
  if (el('bMonthly')) el('bMonthly').textContent = MONTHLY.length;
  el('bSf6').textContent = SF6.length;
  el('bOltc').textContent = OLTC.length;

  function esc(s) { return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
  function fmt(v, d = 1) { return (v === null || v === undefined || v === '') ? '-' : Number(v).toLocaleString('id-ID', { maximumFractionDigits: d }); }
  function pill(val) {
    const s = String(val || '-');
    let cls = 'p-na';
    if (/Critical|^P0|Kritis|Tinggi/i.test(s)) cls = 'p-crit';
    else if (/Poor|^P1|Waspada/i.test(s)) cls = 'p-poor';
    else if (/Fair|^P2|Sedang/i.test(s)) cls = 'p-fair';
    else if (/Very Good/i.test(s)) cls = 'p-vg';
    else if (/Good|^P4|Normal|Aman/i.test(s)) cls = 'p-good';
    else if (/^P3/i.test(s)) cls = 'p-blue';
    return `<span class="pill ${cls}">${esc(s)}</span>`;
  }
  function mkChart(id, cfg) {
    if (charts[id]) charts[id].destroy();
    const ctx = el(id);
    if (!ctx) return;
    charts[id] = new Chart(ctx, cfg);
  }
  function normGiMatch(itemGi, filterGi) {
    if (!filterGi) return true;
    const a = String(itemGi || '').toUpperCase().replace(/^GI[ST]?(ET)?\s+/, '').trim();
    const b = String(filterGi || '').toUpperCase().replace(/^GI[ST]?(ET)?\s+/, '').trim();
    return a === b || a.includes(b) || b.includes(a);
  }

  function initDropdowns() {
    const ultgs = [...new Set([...COMP, ...TRAFOS, ...SF6, ...OLTC].map(x => x.ultg).filter(Boolean))].sort();
    el('fUltg').innerHTML = '<option value="">Semua ULTG</option>' + ultgs.map(u => `<option value="${esc(u)}">${esc(u)}</option>`).join('');
    updateGi();
  }
  function updateGi() {
    const gis = [...new Set(COMP.filter(x => !state.ultg || x.ultg === state.ultg).map(x => x.gi).filter(Boolean))].sort();
    const cur = state.gi;
    el('fGi').innerHTML = '<option value="">Semua GI</option>' + gis.map(g => `<option value="${esc(g)}">${esc(g)}</option>`).join('');
    if (gis.includes(cur)) el('fGi').value = cur; else { state.gi = ''; el('fGi').value = ''; }
    updateBay();
  }
  function updateBay() {
    const baySel = el('fBay');
    if (!baySel) return;
    const pJobs = (window.PENYALURAN_2026_DATA?.jobs || []);
    const allBays = [
      ...TRAFOS.filter(x => (!state.ultg || x.ultg === state.ultg) && (!state.gi || normGiMatch(x.gi, state.gi))).map(x => x.trafo),
      ...LINES.filter(x => (!state.ultg || x.ultg === state.ultg) && (!state.gi || normGiMatch(x.gi, state.gi))).map(x => x.line),
      ...SF6.filter(x => (!state.ultg || x.ultg === state.ultg) && (!state.gi || normGiMatch(x.gi, state.gi))).map(x => x.bay),
      ...OLTC.filter(x => (!state.ultg || x.ultg === state.ultg) && (!state.gi || normGiMatch(x.gi, state.gi))).map(x => x.bay),
      ...pJobs.filter(x => (!state.ultg || x.ultg === state.ultg) && (!state.gi || normGiMatch(x.lok, state.gi))).map(x => x.bay)
    ].map(b => String(b || '').trim()).filter(b => b && b !== '-');
    const uniq = [...new Set(allBays)].sort();
    const cur = state.bay;
    baySel.innerHTML = '<option value="">Semua Bay</option>' + uniq.map(b => `<option value="${esc(b)}">${esc(b)}</option>`).join('');
    if (uniq.includes(cur)) baySel.value = cur; else { state.bay = ''; baySel.value = ''; }
  }

  function filterList(list, fieldsFn) {
    const q = state.search.trim().toLowerCase();
    const bayQ = state.bay.trim().toLowerCase();
    return list.filter(x => {
      if (state.ultg && String(x.ultg || '').toUpperCase() !== state.ultg.toUpperCase()) return false;
      if (state.gi && !normGiMatch(x.gi, state.gi)) return false;
      if (bayQ) {
        const bVal = String(x.bay || x.trafo || x.line || '').toLowerCase();
        if (bVal && !bVal.includes(bayQ) && !bayQ.includes(bVal)) return false;
      }
      if (q && !fieldsFn(x).toLowerCase().includes(q)) return false;
      return true;
    });
  }

  function renderCurrent() {
    if (state.view === 'penyaluran') { if (window.renderPenyaluranView) window.renderPenyaluranView(); }
    else if (state.view === 'deviasi') { if (window.renderDeviasiView) window.renderDeviasiView(); }
    else if (state.view === 'completeness') renderCompleteness();
    else if (state.view === 'load') renderLoad();
    else if (state.view === 'lines') renderLines();
    else if (state.view === 'monthly') renderMonthly();
    else if (state.view === 'temp') renderTemp();
    else if (state.view === 'sf6') renderSf6();
    else if (state.view === 'oltc') renderOltc();
  }

  // ==================== TAB 1: KELENGKAPAN ====================
  function renderCompleteness() {
    const base = filterList(COMP, g => `${g.ultg} ${g.gi} ${g.latestDate}`);
    const fullCnt = base.filter(g => g.filled >= 12).length;
    const partCnt = base.length - fullCnt;
    const totalFilled = base.reduce((s, g) => s + g.filled, 0);
    const totalSlots = base.length * 12;
    const pct = totalSlots ? ((totalFilled / totalSlots) * 100).toFixed(1) : '0';

    el('kGiTotal').textContent = base.length;
    el('kGiFull').textContent = fullCnt;
    el('kGiPartial').textContent = partCnt;
    el('kCompPct').textContent = pct + '%';
    el('kCompSub').textContent = `${totalFilled} file aktif dari ${totalSlots} GI-bulan`;

    document.querySelectorAll('#view-completeness .kpi-card[data-comp-filter]').forEach(c => {
      c.classList.toggle('active', c.dataset.compFilter && c.dataset.compFilter === state.compFilter);
    });

    const mLabels = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
    const mFilled = mLabels.map((_, i) => base.filter(g => g.months[i]?.status === 'filled').length);
    const mTpl = mLabels.map((_, i) => base.filter(g => g.months[i]?.status === 'template').length);
    const mMiss = mLabels.map((_, i) => base.filter(g => g.months[i]?.status === 'missing').length);
    mkChart('chCompMonth', {
      type: 'bar',
      data: {
        labels: mLabels,
        datasets: [
          { label: 'Terisi Aktif', data: mFilled, backgroundColor: '#16a34a' },
          { label: 'Template Kosong', data: mTpl, backgroundColor: '#facc15' },
          { label: 'Belum Ada File', data: mMiss, backgroundColor: '#cbd5e1' }
        ]
      },
      options: { responsive: true, maintainAspectRatio: false, scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true } } }
    });

    const ultgs = [...new Set(base.map(g => g.ultg))].sort();
    const uPcts = ultgs.map(u => {
      const sub = base.filter(g => g.ultg === u);
      const tot = sub.reduce((s, g) => s + g.filled, 0);
      return sub.length ? +((tot / (sub.length * 12)) * 100).toFixed(1) : 0;
    });
    mkChart('chCompUltg', {
      type: 'bar',
      data: {
        labels: ultgs.map(u => u.replace(/^ULTG\s+/, '')),
        datasets: [{ label: 'Kepatuhan (%)', data: uPcts, backgroundColor: uPcts.map(p => p >= 80 ? '#16a34a' : p >= 60 ? '#00a2b9' : '#f97316'), borderRadius: 6 }]
      },
      options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true, max: 100 } }, plugins: { legend: { display: false } } }
    });

    const rows = state.compFilter === 'full' ? base.filter(g => g.filled >= 12)
      : state.compFilter === 'partial' ? base.filter(g => g.filled < 12)
      : base;

    el('tbComp').innerHTML = rows.map((g, i) => {
      const cells = g.months.map(m => {
        if (m.status === 'filled') return `<td><a class="m-cell m-filled" href="${esc(m.url)}" target="_blank" title="${esc(m.name)} (Update: ${esc(m.mod)})">✓</a></td>`;
        if (m.status === 'template') return `<td><a class="m-cell m-tpl" href="${esc(m.url)}" target="_blank" title="Template belum diisi: ${esc(m.name)}">○</a></td>`;
        return `<td><span class="m-cell m-miss" title="Belum ada file">—</span></td>`;
      }).join('');
      const pctBadge = g.pct >= 90 ? 'p-good' : g.pct >= 60 ? 'p-fair' : 'p-crit';
      return `<tr>
        <td>${i + 1}</td>
        <td class="left">${esc(g.ultg)}</td>
        <td class="left"><strong>${esc(g.gi)}</strong></td>
        ${cells}
        <td><strong>${g.filled}/12</strong></td>
        <td><span class="pill ${pctBadge}">${g.pct}%</span></td>
        <td class="left">${g.parsed ? `<span class="pill p-blue">${esc(g.latestDate)} (${g.trafoCount} TD)</span>` : `<span class="pill p-na">Belum ada jam-an</span>`}</td>
      </tr>`;
    }).join('');
  }

  // ==================== TAB 2: TREN BEBAN ====================
  function renderLoad() {
    const list = filterList(TRAFOS, t => `${t.ultg} ${t.gi} ${t.trafo} ${t.dateStr}`)
      .slice().sort((a, b) => (b.mwMax ?? -1) - (a.mwMax ?? -1));
    const withMw = list.filter(t => t.mwMax !== null && t.mwMax > 0);
    const top = withMw[0];
    const highLoad = list.filter(t => t.loadPct !== null && t.loadPct >= 70);
    const withPct = list.filter(t => t.loadPct !== null);
    const avgPct = withPct.length ? (withPct.reduce((s, t) => s + t.loadPct, 0) / withPct.length).toFixed(1) : '-';

    el('kLoadCnt').textContent = list.length;
    el('kLoadMaxMw').textContent = top ? `${fmt(top.mwMax, 1)} MW` : '-';
    el('kLoadMaxSub').textContent = top ? `${top.gi} • ${top.trafo.slice(0, 26)} (${top.peakHour})` : '-';
    el('kLoadHigh').textContent = highLoad.length;
    el('kLoadAvgPct').textContent = avgPct === '-' ? '-' : avgPct + '%';

    document.querySelectorAll('#view-load .kpi-card[data-load-pick]').forEach(c => {
      c.classList.toggle('active', c.dataset.loadPick && c.dataset.loadPick === state.loadPick);
    });

    const top12 = withMw.slice(0, 12);
    mkChart('chTopLoad', {
      type: 'bar',
      data: {
        labels: top12.map(t => `${t.gi.replace(/^GI\s+/,'')} • ${t.trafo.replace(/TRANSFORMATOR\s*/i,'TD ').slice(0,18)}`),
        datasets: [{ label: 'MW Puncak', data: top12.map(t => t.mwMax), backgroundColor: top12.map(t => (t.loadPct||0) >= 80 ? '#dc2626' : (t.loadPct||0) >= 65 ? '#f97316' : '#00a2b9') }]
      },
      options: { responsive: true, maintainAspectRatio: false, indexAxis: 'y', scales: { x: { beginAtZero: true } }, plugins: { legend: { display: false } } }
    });

    const hrs = ['01.00','02.00','03.00','04.00','05.00','06.00','07.00','08.00','09.00','10.00','11.00','12.00','13.00','14.00','15.00','16.00','17.00','18.00','19.00','20.00','21.00','22.00','23.00','24.00'];
    const cols = ['#dc2626','#2563eb','#16a34a','#ea580c','#7c3aed'];
    const cleanCurve = (hourly, field) => {
      const arr = hrs.map(h => {
        const p = (hourly || []).find(x => x.h === h);
        const v = p ? p[field] : null;
        return (v !== null && v !== undefined && v > 0) ? v : null;
      });
      return arr;
    };
    mkChart('chCurve24', {
      type: 'line',
      data: {
        labels: hrs,
        datasets: withMw.slice(0, 5).map((t, i) => ({
          label: `${t.gi.replace(/^GI[ST]?(ET)?\s+/,'')} • ${t.trafo.replace(/TRANSFORMATOR\s*/i,'TD ').slice(0,14)} (${fmt(t.mwMax,1)} MW)`,
          data: cleanCurve(t.hourly, 'mw'),
          borderColor: cols[i], backgroundColor: cols[i] + '18',
          fill: false, tension: 0.42, cubicInterpolationMode: 'monotone',
          borderWidth: 2.5, spanGaps: true, pointRadius: 2.5, pointHoverRadius: 5
        }))
      },
      options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true, title: { display: true, text: 'MW' } } } }
    });

    let loadRows = list;
    if (state.loadPick === 'high') loadRows = highLoad;
    else if (state.loadPick === 'withpct') loadRows = withPct.slice().sort((a, b) => (b.loadPct ?? -1) - (a.loadPct ?? -1));

    el('tbLoad').innerHTML = loadRows.map((t, i) => {
      const st = t.loadPct === null ? 'Belum Dinilai' : t.loadPct >= 80 ? 'Tinggi (≥80%)' : t.loadPct >= 65 ? 'Waspada' : 'Normal';
      return `<tr class="clickable" data-tid="${t.id}">
        <td>${i + 1}</td>
        <td class="left">${esc(t.ultg)}</td>
        <td class="left"><strong>${esc(t.gi)}</strong></td>
        <td class="left">${esc(t.trafo)}</td>
        <td>${t.mva ? t.mva + ' MVA' : '-'}</td>
        <td>${esc(t.dateStr)}</td>
        <td>${fmt(t.mwMin, 1)}</td>
        <td>${fmt(t.mwAvg, 1)}</td>
        <td><strong>${fmt(t.mwMax, 1)}</strong></td>
        <td>${esc(t.peakHour)}</td>
        <td><strong>${t.loadPct !== null ? fmt(t.loadPct, 1) + '%' : '-'}</strong></td>
        <td>${fmt(t.ampMax, 0)}</td>
        <td>${pill(st)}</td>
      </tr>`;
    }).join('');
    bindTrafoClicks('tbLoad');
  }

  // ==================== TAB 2L: BEBAN PENGHANTAR / SUTT ====================
  function renderLines() {
    const base = filterList(LINES, l => `${l.ultg} ${l.gi} ${l.line} ${l.tegKv} ${l.dateStr}`)
      .slice().sort((a, b) => (b.mwMax ?? -1) - (a.mwMax ?? -1));
    const topMw = base.find(l => l.mwMax !== null);
    const topAmp = [...base].filter(l => l.ampMax !== null).sort((a, b) => b.ampMax - a.ampMax)[0];
    const cnt150 = base.filter(l => l.tegKv === 150).length;
    const cnt275 = base.filter(l => l.tegKv >= 275).length;

    el('kLineCnt').textContent = base.length;
    el('kLineMaxMw').textContent = topMw ? `${fmt(topMw.mwMax, 1)} MW` : '-';
    el('kLineMaxMwSub').textContent = topMw ? `${topMw.gi} • ${topMw.line.slice(0, 26)} (${topMw.peakHour})` : '-';
    el('kLineMaxAmp').textContent = topAmp ? `${fmt(topAmp.ampMax, 0)} A` : '-';
    el('kLineMaxAmpSub').textContent = topAmp ? `${topAmp.gi} • ${topAmp.line.slice(0, 26)}` : '-';
    el('kLineHv').textContent = `${cnt150} / ${cnt275}`;
    el('kLineHvSub').textContent = `150 kV: ${cnt150} • 275 kV: ${cnt275} • 70 kV: ${base.length - cnt150 - cnt275}`;

    document.querySelectorAll('#view-lines .kpi-card[data-line-pick]').forEach(c => {
      c.classList.toggle('active', c.dataset.linePick && c.dataset.linePick === state.linePick);
    });

    const rows = state.linePick === '150' ? base.filter(l => l.tegKv === 150) : base;

    const top15Mw = rows.filter(l => l.mwMax !== null).slice(0, 15);
    mkChart('chLineTopMw', {
      type: 'bar',
      data: {
        labels: top15Mw.map(l => `${l.gi.replace(/^GI[ST]?(ET)?\s+/,'')} • ${l.line.replace(/JURUSAN\s*/i,'').slice(0,22)}`),
        datasets: [{ label: 'MW Tertinggi', data: top15Mw.map(l => l.mwMax), backgroundColor: top15Mw.map(l => l.tegKv >= 275 ? '#dc2626' : l.tegKv === 150 ? '#00a2b9' : '#f97316') }]
      },
      options: { responsive: true, maintainAspectRatio: false, indexAxis: 'y', scales: { x: { beginAtZero: true } }, plugins: { legend: { display: false } } }
    });

    const hrsL = ['01.00','02.00','03.00','04.00','05.00','06.00','07.00','08.00','09.00','10.00','11.00','12.00','13.00','14.00','15.00','16.00','17.00','18.00','19.00','20.00','21.00','22.00','23.00','24.00'];
    const colsL = ['#dc2626','#2563eb','#16a34a','#ea580c','#7c3aed'];
    mkChart('chLineCurve24', {
      type: 'line',
      data: {
        labels: hrsL,
        datasets: top15Mw.slice(0, 5).map((l, i) => ({
          label: `${l.gi.replace(/^GI[ST]?(ET)?\s+/,'')} • ${l.line.replace(/JURUSAN\s*/i,'').slice(0,18)} (${fmt(l.mwMax,1)} MW)`,
          data: hrsL.map(h => {
            const p = (l.hourly || []).find(x => x.h === h);
            return (p && p.mw !== null && p.mw > 0) ? p.mw : null;
          }),
          borderColor: colsL[i], backgroundColor: colsL[i] + '18',
          fill: false, tension: 0.42, cubicInterpolationMode: 'monotone',
          borderWidth: 2.5, spanGaps: true, pointRadius: 2.5, pointHoverRadius: 5
        }))
      },
      options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true, title: { display: true, text: 'MW' } } } }
    });

    el('tbLines').innerHTML = rows.map((l, i) => `<tr class="clickable" data-lid="${l.id}">
      <td>${i + 1}</td>
      <td class="left">${esc(l.ultg)}</td>
      <td class="left"><strong>${esc(l.gi)}</strong></td>
      <td class="left"><strong>${esc(l.line)}</strong></td>
      <td><span class="pill ${l.tegKv >= 275 ? 'p-crit' : l.tegKv === 150 ? 'p-blue' : 'p-fair'}">${l.tegKv} kV</span></td>
      <td>${esc(l.dateStr)}</td>
      <td>${fmt(l.mwAvg, 1)}</td>
      <td><strong style="color:#b91c1c">${fmt(l.mwMax, 1)} MW</strong></td>
      <td><strong>${fmt(l.ampMax, 0)} A</strong></td>
      <td>${fmt(l.kvAvg, 1)} kV</td>
      <td>${esc(l.peakHour)}</td>
    </tr>`).join('');
    el('tbLines').querySelectorAll('tr[data-lid]').forEach(tr => {
      tr.addEventListener('click', () => {
        const ln = LINES.find(x => x.id === Number(tr.dataset.lid));
        if (ln) openLineModal(ln);
      });
    });
  }

  function openLineModal(l) {
    el('trafoModal').classList.remove('hidden');
    document.querySelector('#trafoModal .modal-charts').style.display = 'grid';
    el('mTitle').textContent = `${l.gi} — ${l.line} (${l.tegKv} kV)`;
    el('mSub').textContent = `${l.ultg} • Logsheet: ${l.dateStr}`;
    el('mBadges').innerHTML = [
      `<span class="pill p-crit">MW Tertinggi: ${fmt(l.mwMax, 2)} MW (${l.peakHour})</span>`,
      `<span class="pill p-poor">Arus Max: ${fmt(l.ampMax, 1)} A</span>`,
      `<span class="pill p-blue">Tegangan Rata²: ${fmt(l.kvAvg, 1)} kV</span>`,
      `<a href="${esc(l.fileUrl)}" target="_blank" class="pill p-blue" style="text-decoration:none">Buka File Logsheet ↗</a>`
    ].join(' ');
    const hrs = (l.hourly || []).map(x => x.h);
    mkChart('mChLoad', {
      type: 'line',
      data: { labels: hrs, datasets: [{ label: 'Beban Penghantar (MW)', data: l.hourly.map(x => (x.mw > 0 ? x.mw : null)), borderColor: '#dc2626', backgroundColor: 'rgba(220,38,38,.12)', fill: true, tension: 0.42, cubicInterpolationMode: 'monotone', borderWidth: 2.5, spanGaps: true }] },
      options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } } }
    });
    mkChart('mChTemp', {
      type: 'line',
      data: { labels: hrs, datasets: [{ label: 'Arus Penghantar (A)', data: l.hourly.map(x => (x.amp > 0 ? x.amp : null)), borderColor: '#7c3aed', tension: 0.42, cubicInterpolationMode: 'monotone', borderWidth: 2.5, spanGaps: true }] },
      options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } } }
    });
    mkChart('mChTap', {
      type: 'line',
      data: { labels: hrs, datasets: [{ label: 'Tegangan (kV)', data: l.hourly.map(x => x.kv), borderColor: '#00a2b9', tension: 0.42, cubicInterpolationMode: 'monotone', borderWidth: 2.5, spanGaps: true }] },
      options: { responsive: true, maintainAspectRatio: false }
    });
    el('mTableWrap').innerHTML = `<table class="data-table"><thead><tr><th>Jam</th><th>MW</th><th>Arus (A)</th><th>Tegangan (kV)</th></tr></thead><tbody>` +
      (l.hourly || []).map(x => `<tr><td><strong>${esc(x.h)}</strong></td><td>${fmt(x.mw, 2)}</td><td>${fmt(x.amp, 1)}</td><td>${fmt(x.kv, 1)}</td></tr>`).join('') + `</tbody></table>`;
  }

  // ==================== TAB 2B: BEBAN PUNCAK BULANAN ====================
  function renderMonthly() {
    const mNames = ['','Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
    const base = filterList(MONTHLY, r => `${r.ultg} ${r.gi} ${r.trafo} ${r.source || ''}`)
      .slice().sort((a, b) => (b.yearMax ?? -1) - (a.yearMax ?? -1));
    const withVal = base.filter(r => r.yearMax !== null && r.yearMax > 0);
    const top = withVal[0];
    const high = base.filter(r => r.loadPctMax !== null && r.loadPctMax >= 75);
    const full12 = base.filter(r => r.coverage >= 11);

    el('kMpCnt').textContent = withVal.length;
    el('kMpMax').textContent = top ? `${fmt(top.yearMax, 1)} MW` : '-';
    el('kMpMaxSub').textContent = top ? `${top.gi} • ${top.trafo.slice(0, 24)} (${mNames[top.yearMaxMonth] || '-'})` : '-';
    el('kMpHigh').textContent = high.length;
    el('kMpFull').textContent = full12.length;

    document.querySelectorAll('#view-monthly .kpi-card[data-mp-pick]').forEach(c => {
      c.classList.toggle('active', c.dataset.mpPick && c.dataset.mpPick === state.mpPick);
    });

    const mLabels = mNames.slice(1);
    const cols = ['#dc2626','#2563eb','#16a34a','#ea580c','#7c3aed','#00a2b9'];
    const trendTop = full12.slice(0, 6);
    mkChart('chMpTrend', {
      type: 'line',
      data: {
        labels: mLabels,
        datasets: trendTop.map((r, i) => ({
          label: `${r.gi.replace(/^GI\s+/,'')} ${r.trafo.replace(/\s*\(.*\)/,'')}`,
          data: [1,2,3,4,5,6,7,8,9,10,11,12].map(m => r.months[m] ?? null),
          borderColor: cols[i % cols.length], backgroundColor: 'transparent', tension: 0.42, cubicInterpolationMode: 'monotone', borderWidth: 2.5, spanGaps: true, pointRadius: 3
        }))
      },
      options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true, title: { display: true, text: 'MW' } } } }
    });

    const top12 = withVal.slice(0, 12);
    mkChart('chMpTop', {
      type: 'bar',
      data: {
        labels: top12.map(r => `${r.gi.replace(/^GI\s+/,'')} • ${r.trafo.replace(/TRANSFORMATOR\s*/i,'TD ').slice(0,18)}`),
        datasets: [{ label: 'Beban Puncak 2026 (MW)', data: top12.map(r => r.yearMax), backgroundColor: top12.map(r => (r.loadPctMax||0) >= 80 ? '#dc2626' : (r.loadPctMax||0) >= 65 ? '#f97316' : '#00a2b9') }]
      },
      options: { responsive: true, maintainAspectRatio: false, indexAxis: 'y', scales: { x: { beginAtZero: true } }, plugins: { legend: { display: false } } }
    });

    const rows = state.mpPick === 'high' ? high : state.mpPick === 'full12' ? full12 : withVal;
    el('tbMonthly').innerHTML = rows.map((r, i) => {
      const cells = [1,2,3,4,5,6,7,8,9,10,11,12].map(m => {
        const v = r.months[m];
        if (v === undefined || v === null) return `<td style="color:#cbd5e1">-</td>`;
        const isPk = m === r.yearMaxMonth;
        return `<td style="${isPk ? 'background:#fef2f2;color:#b91c1c;font-weight:800' : ''}">${fmt(v, 1)}</td>`;
      }).join('');
      const pctCls = r.loadPctMax === null ? 'p-na' : r.loadPctMax >= 80 ? 'p-crit' : r.loadPctMax >= 65 ? 'p-poor' : 'p-good';
      return `<tr class="clickable" data-mp-idx="${i}">
        <td>${i + 1}</td>
        <td class="left">${esc(r.ultg)}</td>
        <td class="left"><strong>${esc(r.gi)}</strong></td>
        <td class="left">${esc(r.trafo)}</td>
        <td>${r.mva ? r.mva : '-'}</td>
        ${cells}
        <td><strong>${fmt(r.yearMax, 1)}</strong></td>
        <td><span class="pill p-blue">${mNames[r.yearMaxMonth] || '-'}${r.peakDay ? ' (Tgl ' + r.peakDay + ')' : ''}</span></td>
        <td><span class="pill ${pctCls}">${r.loadPctMax !== null ? fmt(r.loadPctMax, 1) + '%' : '-'}</span></td>
      </tr>`;
    }).join('');
    el('tbMonthly').querySelectorAll('tr[data-mp-idx]').forEach(tr => {
      tr.addEventListener('click', () => {
        const r = rows[Number(tr.dataset.mpIdx)];
        if (r) openMonthlyModal(r);
      });
    });
  }

  // ==================== TAB 3: TREN SUHU ====================
  function renderTemp() {
    const list = filterList(TRAFOS, t => `${t.ultg} ${t.gi} ${t.trafo} ${t.tempStatus}`)
      .slice().sort((a, b) => Math.max(b.windMax ?? 0, b.oilMax ?? 0) - Math.max(a.windMax ?? 0, a.oilMax ?? 0));
    const withOil = list.filter(t => t.oilMax !== null);
    const withWind = list.filter(t => t.windMax !== null);
    const maxOilT = [...withOil].sort((a, b) => b.oilMax - a.oilMax)[0];
    const maxWindT = [...withWind].sort((a, b) => b.windMax - a.windMax)[0];
    const warnCnt = list.filter(t => t.tempStatus === 'Waspada' || t.tempStatus === 'Kritis').length;
    const normCnt = list.filter(t => t.tempStatus === 'Normal').length;

    el('kOilMax').textContent = maxOilT ? `${fmt(maxOilT.oilMax, 1)} °C` : '-';
    el('kOilMaxSub').textContent = maxOilT ? `${maxOilT.gi} • ${maxOilT.trafo.slice(0, 26)}` : '-';
    el('kWindMax').textContent = maxWindT ? `${fmt(maxWindT.windMax, 1)} °C` : '-';
    el('kWindMaxSub').textContent = maxWindT ? `${maxWindT.gi} • ${maxWindT.trafo.slice(0, 26)}` : '-';
    el('kTempWarn').textContent = warnCnt;
    el('kTempNorm').textContent = normCnt;

    document.querySelectorAll('#view-temp .kpi-card[data-temp-pick]').forEach(c => {
      c.classList.toggle('active', c.dataset.tempPick && c.dataset.tempPick === state.tempPick);
    });

    const top12 = list.filter(t => t.oilMax !== null || t.windMax !== null).slice(0, 12);
    mkChart('chTopTemp', {
      type: 'bar',
      data: {
        labels: top12.map(t => `${t.gi.replace(/^GI\s+/,'')} • ${t.trafo.replace(/TRANSFORMATOR\s*/i,'TD ').slice(0,16)}`),
        datasets: [
          { label: 'Suhu Minyak Max (°C)', data: top12.map(t => t.oilMax || 0), backgroundColor: '#f97316' },
          { label: 'Suhu Lilitan Max (°C)', data: top12.map(t => t.windMax || 0), backgroundColor: '#dc2626' }
        ]
      },
      options: { responsive: true, maintainAspectRatio: false, indexAxis: 'y', scales: { x: { beginAtZero: true } } }
    });

    const stMap = { Normal: 0, Waspada: 0, Kritis: 0, 'Belum Tercatat': 0 };
    list.forEach(t => { stMap[t.tempStatus] = (stMap[t.tempStatus] || 0) + 1; });
    mkChart('chTempDist', {
      type: 'doughnut',
      data: {
        labels: Object.keys(stMap),
        datasets: [{ data: Object.values(stMap), backgroundColor: ['#16a34a', '#f97316', '#dc2626', '#cbd5e1'] }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'right' } } }
    });

    let tempRows = list;
    if (state.tempPick === 'warn') tempRows = list.filter(t => t.tempStatus === 'Waspada' || t.tempStatus === 'Kritis');
    else if (state.tempPick === 'norm') tempRows = list.filter(t => t.tempStatus === 'Normal');

    el('tbTemp').innerHTML = tempRows.map((t, i) => `<tr class="clickable" data-tid="${t.id}">
      <td>${i + 1}</td>
      <td class="left">${esc(t.ultg)}</td>
      <td class="left"><strong>${esc(t.gi)}</strong></td>
      <td class="left">${esc(t.trafo)}</td>
      <td>${esc(t.dateStr)}</td>
      <td>${t.oilAvg !== null ? fmt(t.oilAvg, 1) + ' °C' : '-'}</td>
      <td><strong>${t.oilMax !== null ? fmt(t.oilMax, 1) + ' °C' : '-'}</strong></td>
      <td>${t.windAvg !== null ? fmt(t.windAvg, 1) + ' °C' : '-'}</td>
      <td><strong>${t.windMax !== null ? fmt(t.windMax, 1) + ' °C' : '-'}</strong></td>
      <td>${fmt(t.mwMax, 1)} MW</td>
      <td>${pill(t.tempStatus)}</td>
    </tr>`).join('');
    bindTrafoClicks('tbTemp');
  }

  // ==================== TAB 4: SF6 PMT ====================
  function renderSf6() {
    const ahiRank = a => a === '5 - Critical' ? 0 : a === '4 - Poor' ? 1 : a === '3 - Fair' ? 2 : a === '2 - Good' ? 3 : a === '1 - Very Good' ? 4 : 5;
    const base = filterList(SF6, p => `${p.ultg} ${p.gi} ${p.bay} ${p.ahi} ${p.prio} ${p.trig}`);
    const tested = base.filter(p => p.purity !== null || p.dewPoint !== null || p.so2 !== null);
    const bad = base.filter(p => p.ahi === '5 - Critical' || p.ahi === '4 - Poor');
    const good = base.filter(p => p.ahi === '1 - Very Good' || p.ahi === '2 - Good');

    el('kSf6Total').textContent = base.length;
    el('kSf6Tested').textContent = tested.length;
    el('kSf6Bad').textContent = bad.length;
    el('kSf6Good').textContent = good.length;

    document.querySelectorAll('#view-sf6 .kpi-card[data-sf6-pick]').forEach(c => {
      c.classList.toggle('active', c.dataset.sf6Pick && c.dataset.sf6Pick === state.sf6Pick);
    });

    const ultgs = [...new Set(base.map(p => p.ultg).filter(Boolean))].sort();
    mkChart('chSf6Ultg', {
      type: 'bar',
      data: {
        labels: ultgs.map(u => u.replace(/^ULTG\s+/, '')),
        datasets: [
          { label: 'Critical / Poor', data: ultgs.map(u => base.filter(p => p.ultg === u && (p.ahi === '5 - Critical' || p.ahi === '4 - Poor')).length), backgroundColor: '#dc2626' },
          { label: 'Fair', data: ultgs.map(u => base.filter(p => p.ultg === u && p.ahi === '3 - Fair').length), backgroundColor: '#facc15' },
          { label: 'Good / Very Good', data: ultgs.map(u => base.filter(p => p.ultg === u && (p.ahi === '2 - Good' || p.ahi === '1 - Very Good')).length), backgroundColor: '#16a34a' }
        ]
      },
      options: { responsive: true, maintainAspectRatio: false, scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true } } }
    });

    const purBins = { '≥ 99% (Prima)': 0, '97–98.9% (Baik)': 0, '< 97% (Anomali)': 0, 'Belum Uji Purity': 0 };
    base.forEach(p => {
      if (p.purity === null) purBins['Belum Uji Purity']++;
      else if (p.purity >= 99) purBins['≥ 99% (Prima)']++;
      else if (p.purity >= 97) purBins['97–98.9% (Baik)']++;
      else purBins['< 97% (Anomali)']++;
    });
    mkChart('chSf6Purity', {
      type: 'doughnut',
      data: { labels: Object.keys(purBins), datasets: [{ data: Object.values(purBins), backgroundColor: ['#10b981', '#84cc16', '#dc2626', '#cbd5e1'] }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'right' } } }
    });

    let rows = state.sf6Pick === 'tested' ? tested : state.sf6Pick === 'bad' ? bad : state.sf6Pick === 'good' ? good : base;
    rows = rows.slice().sort((a, b) => (ahiRank(a.ahi) - ahiRank(b.ahi)) || String(a.gi).localeCompare(String(b.gi)));
    const sf6Slice = rows.slice(0, 300);
    el('tbSf6').innerHTML = sf6Slice.map((p, i) => `<tr class="clickable" data-sf6-idx="${i}" title="Klik untuk melihat detail hasil uji PMT & gas SF6">
      <td>${i + 1}</td>
      <td class="left">${esc(p.ultg)}</td>
      <td class="left"><strong>${esc(p.gi)}</strong></td>
      <td class="left">${esc(p.bay)}</td>
      <td>${esc(p.ph || '-')}</td>
      <td>${esc(p.teg || '-')}</td>
      <td>${esc(p.tgl || '-')}</td>
      <td><strong>${p.purity !== null ? fmt(p.purity, 2) + '%' : '-'}</strong></td>
      <td>${p.dewPoint !== null ? fmt(p.dewPoint, 1) + ' °C' : '-'}</td>
      <td>${p.so2 !== null ? fmt(p.so2, 1) : '-'}</td>
      <td>${pill(p.ahi)}</td>
      <td>${pill(p.prio)}</td>
      <td class="left" style="white-space:normal;min-width:200px">${esc(p.trig)}</td>
    </tr>`).join('');
    el('tbSf6').querySelectorAll('tr[data-sf6-idx]').forEach(tr => {
      tr.addEventListener('click', () => {
        const p = sf6Slice[Number(tr.dataset.sf6Idx)];
        if (p) openSf6Modal(p);
      });
    });

    // Render Counter Kerja PMT (LU21 - Okt 2026)
    const pCntBase = filterList(PMT_CNT, p => `${p.ultg} ${p.gi} ${p.bay} ${p.ket}`);
    const top15P = pCntBase.slice(0, 15);
    mkChart('chPmtTopCnt', {
      type: 'bar',
      data: {
        labels: top15P.map(p => `${p.gi.replace(/^GI[ST]?(ET)?\s+/,'')} • ${p.bay.slice(0,22)}`),
        datasets: [{ label: 'Komulatif Kerja PMT', data: top15P.map(p => p.kumulatif), backgroundColor: top15P.map(p => p.kumulatif >= 2000 ? '#dc2626' : p.kumulatif >= 1000 ? '#ea580c' : '#00a2b9') }]
      },
      options: { responsive: true, maintainAspectRatio: false, indexAxis: 'y', scales: { x: { beginAtZero: true } }, plugins: { legend: { display: false } } }
    });

    const mLabelsP = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt'];
    const mSumsP = mLabelsP.map((_, idx) => pCntBase.reduce((s, p) => s + ((p.months && p.months[idx]) || 0), 0));
    mkChart('chPmtMonth', {
      type: 'bar',
      data: {
        labels: mLabelsP,
        datasets: [{ label: 'Total Kali Kerja PMT (2026)', data: mSumsP, backgroundColor: '#1e3a5f', borderRadius: 5 }]
      },
      options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } }, plugins: { legend: { display: false } } }
    });

    const tbPc = el('tbPmtCounter');
    if (tbPc) {
      tbPc.innerHTML = pCntBase.map((p, i) => `<tr class="clickable" data-pcid="${p.id}" title="Klik untuk grafik kerja bulanan PMT">
        <td>${i + 1}</td>
        <td class="left">${esc(p.ultg)}</td>
        <td class="left"><strong>${esc(p.gi)}</strong></td>
        <td class="left"><strong>${esc(p.bay)}</strong></td>
        <td>${fmt(p.prev2025, 0)}</td>
        ${(p.months || []).map(v => `<td style="${v > 0 ? 'font-weight:700;color:#0f2744' : 'color:#cbd5e1'}">${v || '-'}</td>`).join('')}
        <td><span class="pill ${p.kerja2026 >= 50 ? 'p-poor' : p.kerja2026 > 0 ? 'p-blue' : 'p-na'}">+${fmt(p.kerja2026, 0)}</span></td>
        <td><strong style="color:${p.kumulatif >= 2000 ? '#b91c1c' : '#0f2744'}">${fmt(p.kumulatif, 0)}</strong></td>
        <td class="left">${esc(p.ket)}</td>
      </tr>`).join('');
      tbPc.querySelectorAll('tr[data-pcid]').forEach(tr => {
        tr.addEventListener('click', () => {
          const item = PMT_CNT.find(x => x.id === Number(tr.dataset.pcid));
          if (item) openPmtCounterModal(item);
        });
      });
    }
  }

  function openPmtCounterModal(p) {
    const mNames = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt'];
    el('trafoModal').classList.remove('hidden');
    document.querySelector('#trafoModal .modal-charts').style.display = 'grid';
    el('mTitle').textContent = `${p.gi} — ${p.bay} (Counter Kerja PMT)`;
    el('mSub').textContent = `${p.ultg} • Sumber: Laporan Pengusahaan UPT PLM Oktober 2026 (LU21)`;
    el('mBadges').innerHTML = [
      `<span class="pill p-crit">Komulatif s/d Okt 2026: ${fmt(p.kumulatif, 0)}x</span>`,
      `<span class="pill p-blue">Kerja 2026 (Jan–Okt): +${fmt(p.kerja2026, 0)}x</span>`,
      `<span class="pill p-na">Akhir 2025: ${fmt(p.prev2025, 0)}x</span>`,
      p.ket && p.ket !== '-' ? `<span class="pill p-fair">${esc(p.ket)}</span>` : '',
      `<a href="https://docs.google.com/spreadsheets/d/1DPREH8qpNniJY984nlWRZ4vwMBGCtTjm77Z_Ky0iC5k/edit" target="_blank" class="pill p-blue" style="text-decoration:none">Buka Sheet LU21 ↗</a>`
    ].filter(Boolean).join(' ');
    mkChart('mChLoad', {
      type: 'bar',
      data: { labels: mNames, datasets: [{ label: 'Kali Kerja PMT / Bulan (2026)', data: p.months || [], backgroundColor: '#00a2b9', borderRadius: 5 }] },
      options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } } }
    });
    if (charts['mChTemp']) charts['mChTemp'].destroy();
    if (charts['mChTap']) charts['mChTap'].destroy();
    el('mTableWrap').innerHTML = `<table class="data-table"><thead><tr><th>Akhir 2025</th>${mNames.map(m => `<th>${m}</th>`).join('')}<th>Total 2026</th><th>Komulatif</th></tr></thead><tbody><tr><td>${fmt(p.prev2025,0)}</td>${(p.months||[]).map(v => `<td>${v}</td>`).join('')}<td><strong>+${fmt(p.kerja2026,0)}</strong></td><td><strong>${fmt(p.kumulatif,0)}</strong></td></tr></tbody></table>`;
  }

  // ==================== TAB 5: OLTC COUNTER ====================
  function renderOltc() {
    const oRank = p => /^P0/i.test(p) ? 0 : /^P1/i.test(p) ? 1 : /^P2/i.test(p) ? 2 : /^P3/i.test(p) ? 3 : /^P4/i.test(p) ? 4 : 5;
    const baseO = filterList(OLTC, o => `${o.ultg} ${o.gi} ${o.bay} ${o.merk} ${o.prio} ${o.rec}`);
    const baseT = filterList(TRAFOS, t => `${t.ultg} ${t.gi} ${t.trafo}`);

    const p0Cnt = baseO.filter(o => /^P0/i.test(o.prio)).length;
    const p1Cnt = baseO.filter(o => /^P1/i.test(o.prio)).length;
    const topCnt = [...baseO].filter(o => o.counter !== null).sort((a, b) => b.counter - a.counter)[0];
    const totTapOps = baseT.reduce((s, t) => s + (t.tapChanges || 0), 0);

    el('kOltcP0').textContent = p0Cnt;
    el('kOltcP1').textContent = p1Cnt;
    el('kOltcMax').textContent = topCnt ? fmt(topCnt.counter, 0) : '-';
    el('kOltcMaxSub').textContent = topCnt ? `${topCnt.gi} • ${topCnt.bay}` : '-';
    el('kTapOps').textContent = fmt(totTapOps, 0);

    document.querySelectorAll('#view-oltc .kpi-card[data-oltc-pick]').forEach(c => {
      c.classList.toggle('active', c.dataset.oltcPick && c.dataset.oltcPick === state.oltcPick);
    });

    const top12 = [...baseO].filter(o => o.counter !== null && o.counter > 0).sort((a, b) => b.counter - a.counter).slice(0, 12);
    mkChart('chOltcTopCnt', {
      type: 'bar',
      data: {
        labels: top12.map(o => `${o.gi} ${o.bay}`),
        datasets: [{ label: 'Counter Kumulatif', data: top12.map(o => o.counter), backgroundColor: top12.map(o => /^P0/i.test(o.prio) ? '#dc2626' : /^P1/i.test(o.prio) ? '#ea580c' : '#7c3aed') }]
      },
      options: { responsive: true, maintainAspectRatio: false, indexAxis: 'y', scales: { x: { beginAtZero: true } }, plugins: { legend: { display: false } } }
    });

    const pMap = {};
    baseO.forEach(o => { const k = o.prio || 'Non-OLTC'; pMap[k] = (pMap[k] || 0) + 1; });
    mkChart('chOltcPrio', {
      type: 'doughnut',
      data: {
        labels: Object.keys(pMap),
        datasets: [{ data: Object.values(pMap), backgroundColor: Object.keys(pMap).map(k => /^P0/i.test(k)?'#dc2626':/^P1/i.test(k)?'#ea580c':/^P2/i.test(k)?'#facc15':/^P4/i.test(k)?'#16a34a':'#94a3b8') }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'right' } } }
    });

    const tapSorted = baseT.slice().sort((a, b) => (b.tapChanges || 0) - (a.tapChanges || 0));
    el('tbTapDaily').innerHTML = tapSorted.map((t, i) => `<tr class="clickable" data-tid="${t.id}">
      <td>${i + 1}</td>
      <td class="left">${esc(t.ultg)}</td>
      <td class="left"><strong>${esc(t.gi)}</strong></td>
      <td class="left">${esc(t.trafo)}</td>
      <td>${esc(t.dateStr)}</td>
      <td>${t.tapMin ?? '-'}</td>
      <td>${t.tapMax ?? '-'}</td>
      <td><strong>${t.tapLatest ?? '-'}</strong></td>
      <td><span class="pill ${t.tapChanges >= 6 ? 'p-poor' : t.tapChanges > 0 ? 'p-blue' : 'p-na'}">${t.tapChanges}x / hari</span></td>
      <td>${t.oltcStandAkhir !== null ? fmt(t.oltcStandAkhir, 0) : '-'}</td>
    </tr>`).join('');
    bindTrafoClicks('tbTapDaily');

    let oRows = state.oltcPick ? baseO.filter(o => new RegExp('^' + state.oltcPick, 'i').test(o.prio)) : baseO;
    oRows = oRows.slice().sort((a, b) => (oRank(a.prio) - oRank(b.prio)) || ((a.bdvLatest ?? 999) - (b.bdvLatest ?? 999)));
    el('tbOltcMaster').innerHTML = oRows.map((o, i) => `<tr class="clickable" data-oltc-idx="${i}" title="Klik untuk melihat detail Counter & Tren BDV OLTC">
      <td>${i + 1}</td>
      <td class="left">${esc(o.ultg)}</td>
      <td class="left"><strong>${esc(o.gi)}</strong></td>
      <td class="left">${esc(o.bay)}</td>
      <td>${fmt(o.mva, 0)}</td>
      <td class="left">${esc(o.merk)}</td>
      <td><strong>${fmt(o.counter, 0)}</strong></td>
      <td>${fmt(o.bdv24, 1)}</td>
      <td>${fmt(o.bdv25, 1)}</td>
      <td><strong>${fmt(o.bdv26, 1)}</strong></td>
      <td>${fmt(o.bdvUlang, 1)}</td>
      <td>${pill(o.prio)}</td>
      <td class="left" style="white-space:normal;min-width:200px">${esc(o.rec)}</td>
    </tr>`).join('');
    el('tbOltcMaster').querySelectorAll('tr[data-oltc-idx]').forEach(tr => {
      tr.addEventListener('click', () => {
        const o = oRows[Number(tr.dataset.oltcIdx)];
        if (o) openOltcModal(o);
      });
    });
  }

  // ==================== MODAL 24 JAM ====================
  function bindTrafoClicks(tbId) {
    el(tbId).querySelectorAll('tr[data-tid]').forEach(tr => {
      tr.addEventListener('click', () => {
        const t = TRAFOS.find(x => x.id === Number(tr.dataset.tid));
        if (t) openModal(t);
      });
    });
  }

  function openModal(t) {
    el('trafoModal').classList.remove('hidden');
    document.querySelector('#trafoModal .modal-charts').style.display = 'grid';
    el('mTitle').textContent = `${t.gi} — ${t.trafo}`;
    el('mSub').textContent = `${t.ultg} • Logsheet: ${t.dateStr} (${t.fileName})`;
    el('mBadges').innerHTML = [
      `<span class="pill p-blue">Kapasitas: ${t.mva ? t.mva + ' MVA' : '-'}</span>`,
      `<span class="pill p-good">MW Puncak: ${fmt(t.mwMax, 1)} MW (${t.peakHour})</span>`,
      t.loadPct !== null ? `<span class="pill ${t.loadPct >= 80 ? 'p-crit' : 'p-blue'}">Beban: ${fmt(t.loadPct, 1)}%</span>` : '',
      t.oilMax !== null ? `<span class="pill p-poor">Suhu Minyak Max: ${fmt(t.oilMax, 1)} °C</span>` : '',
      t.windMax !== null ? `<span class="pill p-crit">Suhu Lilitan Max: ${fmt(t.windMax, 1)} °C</span>` : '',
      `<span class="pill p-na">Perpindahan Tap: ${t.tapChanges}x</span>`,
      `<a href="${esc(t.fileUrl)}" target="_blank" class="pill p-blue" style="text-decoration:none">Buka File Logsheet ↗</a>`
    ].filter(Boolean).join(' ');

    const hrs = (t.hourly || []).map(x => x.h);
    mkChart('mChLoad', {
      type: 'line',
      data: {
        labels: hrs,
        datasets: [
          { label: 'MW', data: t.hourly.map(x => (x.mw > 0 ? x.mw : null)), borderColor: '#00a2b9', backgroundColor: 'rgba(0,162,185,.12)', fill: true, tension: 0.42, cubicInterpolationMode: 'monotone', borderWidth: 2.5, spanGaps: true },
          { label: 'MVAR', data: t.hourly.map(x => x.mvar), borderColor: '#7c3aed', backgroundColor: 'transparent', tension: 0.42, cubicInterpolationMode: 'monotone', borderWidth: 2, spanGaps: true }
        ]
      },
      options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } } }
    });
    mkChart('mChTemp', {
      type: 'line',
      data: {
        labels: hrs,
        datasets: [
          { label: 'Suhu Minyak (°C)', data: t.hourly.map(x => x.tOil), borderColor: '#f97316', tension: 0.2, spanGaps: true },
          { label: 'Suhu Lilitan (°C)', data: t.hourly.map(x => x.tWind), borderColor: '#dc2626', tension: 0.2, spanGaps: true }
        ]
      },
      options: { responsive: true, maintainAspectRatio: false }
    });
    mkChart('mChTap', {
      type: 'line',
      data: {
        labels: hrs,
        datasets: [{ label: 'Posisi Tap', data: t.hourly.map(x => x.tap), borderColor: '#2563eb', stepped: true, spanGaps: true }]
      },
      options: { responsive: true, maintainAspectRatio: false }
    });

    el('mTableWrap').innerHTML = `<table class="data-table"><thead><tr><th>Jam</th><th>MW</th><th>MVAR</th><th>Teg 20kV (kV)</th><th>Arus (A)</th><th>Suhu Minyak (°C)</th><th>Suhu Lilitan (°C)</th><th>Posisi Tap</th></tr></thead><tbody>` +
      (t.hourly || []).map(x => `<tr><td><strong>${esc(x.h)}</strong></td><td>${fmt(x.mw, 2)}</td><td>${fmt(x.mvar, 2)}</td><td>${fmt(x.kv, 2)}</td><td>${fmt(x.amp, 1)}</td><td>${fmt(x.tOil, 1)}</td><td>${fmt(x.tWind, 1)}</td><td>${x.tap ?? '-'}</td></tr>`).join('') +
      `</tbody></table>`;
  }

  function openSf6Modal(p) {
    el('trafoModal').classList.remove('hidden');
    document.querySelector('#trafoModal .modal-charts').style.display = 'none';
    el('mTitle').textContent = `${p.gi} — ${p.bay} (PMT Fasa ${p.ph || '-'})`;
    el('mSub').textContent = `${p.ultg} • Tegangan: ${p.teg || '-'} kV • Tgl Uji Terakhir: ${p.tgl || '-'}`;
    el('mBadges').innerHTML = [
      pill(p.ahi), pill(p.prio),
      `<a href="https://sodikin150482-ui.github.io/dashboard-pln-upt-palembang/" target="_blank" class="pill p-blue" style="text-decoration:none">Buka Detail Lengkap di Dashboard MTU ↗</a>`
    ].join(' ');
    const purSt = p.purity === null ? 'Belum Diuji' : p.purity >= 97 ? 'Normal' : 'Critical';
    const dpSt  = p.dewPoint === null ? 'Belum Diuji' : p.dewPoint <= -15 ? 'Normal' : 'Waspada';
    const so2St = p.so2 === null ? 'Belum Diuji' : p.so2 <= 1 ? 'Normal' : 'Waspada';
    el('mTableWrap').innerHTML = `
      <table class="data-table">
        <thead><tr><th>Parameter Uji PMT &amp; Gas SF6</th><th>Nilai Hasil Uji Terakhir</th><th>Batas Standar PLN</th><th>Status</th></tr></thead>
        <tbody>
          <tr><td class="left"><strong>Kemurnian Gas SF6 (Purity)</strong></td><td><strong>${p.purity !== null ? fmt(p.purity, 2) + ' %' : '-'}</strong></td><td>≥ 97 % (IEC 60480 / PLN)</td><td>${pill(purSt)}</td></tr>
          <tr><td class="left"><strong>Titik Embun Gas SF6 (Dew Point)</strong></td><td><strong>${p.dewPoint !== null ? fmt(p.dewPoint, 1) + ' °C' : '-'}</strong></td><td>≤ -15 °C (pada tekanan operasi)</td><td>${pill(dpSt)}</td></tr>
          <tr><td class="left"><strong>Kandungan Gas Dekomposisi (SO2)</strong></td><td><strong>${p.so2 !== null ? fmt(p.so2, 2) + ' ppm' : '-'}</strong></td><td>≤ 1 ppm (Normal), &gt; 5 ppm Kritis</td><td>${pill(so2St)}</td></tr>
          <tr><td class="left"><strong>Tahanan Kontak PMT</strong></td><td><strong>${p.tKontak !== null ? fmt(p.tKontak, 1) + ' µΩ' : '-'}</strong></td><td>≤ 50–100 µΩ (sesuai tipe PMT)</td><td>${pill(p.tKontak !== null ? 'Tercatat' : 'Belum Diuji')}</td></tr>
          <tr><td class="left"><strong>Parameter Pemicu AHI</strong></td><td class="left" colspan="3" style="white-space:normal">${esc(p.trig || '-')}</td></tr>
          <tr><td class="left"><strong>Rekomendasi Tindak Lanjut</strong></td><td class="left" colspan="3" style="white-space:normal"><strong>${esc(p.rec || '-')}</strong></td></tr>
        </tbody>
      </table>`;
  }

  function openOltcModal(o) {
    el('trafoModal').classList.remove('hidden');
    document.querySelector('#trafoModal .modal-charts').style.display = 'grid';
    el('mTitle').textContent = `${o.gi} — ${o.bay} (OLTC)`;
    el('mSub').textContent = `${o.ultg} • ${o.mva ? o.mva + ' MVA • ' : ''}Merk/Tipe OLTC: ${o.merk}`;
    el('mBadges').innerHTML = [
      pill(o.prio),
      `<span class="pill p-blue">Counter Kumulatif: ${fmt(o.counter, 0)}</span>`,
      `<span class="pill p-na">BDV Terbaru: ${fmt(o.bdvLatest, 1)} kV</span>`,
      `<a href="https://sodikin150482-ui.github.io/dashboard-pln-upt-palembang/minyak-trafo/" target="_blank" class="pill p-blue" style="text-decoration:none">Buka di Dashboard Minyak Trafo ↗</a>`
    ].join(' ');
    mkChart('mChLoad', {
      type: 'bar',
      data: {
        labels: ['2024', '2025', '2026 (T1)', 'Uji Ulang'],
        datasets: [{ label: 'BDV Minyak OLTC (kV)', data: [o.bdv24, o.bdv25, o.bdv26, o.bdvUlang], backgroundColor: ['#94a3b8','#3b82f6','#00a2b9','#16a34a'] }]
      },
      options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } } }
    });
    if (charts['mChTemp']) charts['mChTemp'].destroy();
    if (charts['mChTap']) charts['mChTap'].destroy();
    el('mTableWrap').innerHTML = `
      <table class="data-table">
        <thead><tr><th>Parameter OLTC</th><th>Nilai</th><th>Keterangan</th></tr></thead>
        <tbody>
          <tr><td class="left"><strong>Counter Kumulatif OLTC</strong></td><td><strong>${fmt(o.counter, 0)}</strong></td><td class="left">Jumlah operasi tap changer kumulatif</td></tr>
          <tr><td class="left"><strong>BDV 2024 / 2025 / 2026 / Uji Ulang</strong></td><td>${fmt(o.bdv24,1)} / ${fmt(o.bdv25,1)} / <strong>${fmt(o.bdv26,1)}</strong> / <strong>${fmt(o.bdvUlang,1)} kV</strong></td><td class="left">Batas P0 &lt; 25 kV • P1 25–30 kV</td></tr>
          <tr><td class="left"><strong>Kadar Air OLTC 2026</strong></td><td><strong>${o.air26 !== null ? fmt(o.air26, 1) + ' ppm' : '-'}</strong></td><td class="left">Batas P1 &gt; 40 ppm</td></tr>
          <tr><td class="left"><strong>Prioritas &amp; Rekomendasi</strong></td><td>${pill(o.prio)}</td><td class="left" style="white-space:normal"><strong>${esc(o.rec)}</strong></td></tr>
        </tbody>
      </table>`;
  }

  function openMonthlyModal(r) {
    const mNames = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
    el('trafoModal').classList.remove('hidden');
    document.querySelector('#trafoModal .modal-charts').style.display = 'grid';
    el('mTitle').textContent = `${r.gi} — ${r.trafo} (Beban Puncak Bulanan 2026)`;
    el('mSub').textContent = `${r.ultg} • Kapasitas: ${r.mva ? r.mva + ' MVA' : '-'} • Sumber: ${r.source || '-'}`;
    el('mBadges').innerHTML = [
      `<span class="pill p-crit">Puncak 2026: ${fmt(r.yearMax, 2)} MW (${mNames[(r.yearMaxMonth||1)-1]})</span>`,
      r.loadPctMax !== null ? `<span class="pill ${r.loadPctMax >= 80 ? 'p-crit' : 'p-blue'}">% Pembebanan Max: ${fmt(r.loadPctMax, 1)}%</span>` : '',
      `<span class="pill p-good">Cakupan: ${r.coverage}/12 bulan</span>`
    ].filter(Boolean).join(' ');
    mkChart('mChLoad', {
      type: 'bar',
      data: {
        labels: mNames,
        datasets: [{
          label: 'Beban Puncak Bulanan (MW)',
          data: [1,2,3,4,5,6,7,8,9,10,11,12].map(m => r.months[m] ?? null),
          backgroundColor: [1,2,3,4,5,6,7,8,9,10,11,12].map(m => m === r.yearMaxMonth ? '#dc2626' : '#00a2b9')
        }]
      },
      options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } } }
    });
    if (charts['mChTemp']) charts['mChTemp'].destroy();
    if (charts['mChTap']) charts['mChTap'].destroy();
    el('mTableWrap').innerHTML = `<table class="data-table"><thead><tr>${mNames.map(m => `<th>${m}</th>`).join('')}</tr></thead><tbody><tr>` +
      [1,2,3,4,5,6,7,8,9,10,11,12].map(m => {
        const v = r.months[m];
        return `<td style="${m === r.yearMaxMonth ? 'background:#fef2f2;color:#b91c1c;font-weight:800' : ''}">${v !== undefined && v !== null ? fmt(v, 2) + ' MW' : '-'}</td>`;
      }).join('') + `</tr></tbody></table>`;
  }

  // ==================== EVENTS ====================
  document.querySelectorAll('.nav-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.nav-tab').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
      btn.classList.add('active');
      state.view = btn.dataset.view;
      el(`view-${state.view}`).classList.add('active');
      renderCurrent();
    });
  });

  el('fUltg').addEventListener('change', e => { state.ultg = e.target.value; updateGi(); renderCurrent(); });
  el('fGi').addEventListener('change', e => { state.gi = e.target.value; updateBay(); renderCurrent(); });
  if (el('fBay')) el('fBay').addEventListener('change', e => { state.bay = e.target.value; renderCurrent(); });
  el('fSearch').addEventListener('input', e => { state.search = e.target.value; renderCurrent(); });
  el('btnReset').addEventListener('click', () => {
    state.ultg = state.gi = state.bay = state.search = state.compFilter = state.loadPick = state.linePick = state.tempPick = state.sf6Pick = state.oltcPick = state.mpPick = '';
    el('fUltg').value = el('fGi').value = el('fSearch').value = '';
    if (el('fBay')) el('fBay').value = '';
    if (window.resetPenyaluranFilters) window.resetPenyaluranFilters();
    updateGi(); renderCurrent();
  });

  document.querySelectorAll('#view-lines .kpi-card[data-line-pick]').forEach(c => {
    c.addEventListener('click', () => {
      const f = c.dataset.linePick;
      const base = filterList(LINES, l => `${l.ultg} ${l.gi} ${l.line} ${l.tegKv} ${l.dateStr}`);
      if (f === 'topmw') {
        const top = base.filter(l => l.mwMax !== null).sort((a, b) => b.mwMax - a.mwMax)[0];
        if (top) openLineModal(top);
        return;
      }
      if (f === 'topamp') {
        const top = base.filter(l => l.ampMax !== null).sort((a, b) => b.ampMax - a.ampMax)[0];
        if (top) openLineModal(top);
        return;
      }
      state.linePick = (f && state.linePick === f) ? '' : f;
      renderLines();
      const tbl = el('cardLineTable');
      if (tbl) tbl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  document.querySelectorAll('#view-load .kpi-card[data-load-pick]').forEach(c => {
    c.addEventListener('click', () => {
      const f = c.dataset.loadPick;
      if (f === 'top') {
        const list = filterList(TRAFOS, t => `${t.ultg} ${t.gi} ${t.trafo} ${t.dateStr}`)
          .filter(t => t.mwMax !== null && t.mwMax > 0).sort((a, b) => b.mwMax - a.mwMax);
        if (list[0]) openModal(list[0]);
        return;
      }
      state.loadPick = (f && state.loadPick === f) ? '' : f;
      renderLoad();
      const tbl = el('cardLoadTable');
      if (tbl) tbl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  document.querySelectorAll('#view-temp .kpi-card[data-temp-pick]').forEach(c => {
    c.addEventListener('click', () => {
      const f = c.dataset.tempPick;
      const list = filterList(TRAFOS, t => `${t.ultg} ${t.gi} ${t.trafo} ${t.tempStatus}`);
      if (f === 'maxoil') {
        const top = list.filter(t => t.oilMax !== null).sort((a, b) => b.oilMax - a.oilMax)[0];
        if (top) openModal(top);
        return;
      }
      if (f === 'maxwind') {
        const top = list.filter(t => t.windMax !== null).sort((a, b) => b.windMax - a.windMax)[0];
        if (top) openModal(top);
        return;
      }
      state.tempPick = (f && state.tempPick === f) ? '' : f;
      renderTemp();
      const tbl = el('cardTempTable');
      if (tbl) tbl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  document.querySelectorAll('#view-monthly .kpi-card[data-mp-pick]').forEach(c => {
    c.addEventListener('click', () => {
      const f = c.dataset.mpPick;
      if (f === 'top') {
        const top = filterList(MONTHLY, r => `${r.ultg} ${r.gi} ${r.trafo} ${r.source || ''}`)
          .filter(r => r.yearMax !== null && r.yearMax > 0).sort((a, b) => b.yearMax - a.yearMax)[0];
        if (top) openMonthlyModal(top);
        return;
      }
      state.mpPick = (f && state.mpPick === f) ? '' : f;
      renderMonthly();
    });
  });

  document.querySelectorAll('#view-completeness .kpi-card[data-comp-filter]').forEach(c => {
    c.addEventListener('click', () => {
      const f = c.dataset.compFilter;
      state.compFilter = (f && state.compFilter === f) ? '' : f;
      renderCompleteness();
    });
  });
  document.querySelectorAll('#view-sf6 .kpi-card[data-sf6-pick]').forEach(c => {
    c.addEventListener('click', () => {
      const f = c.dataset.sf6Pick;
      state.sf6Pick = (f && state.sf6Pick === f) ? '' : f;
      renderSf6();
    });
  });
  document.querySelectorAll('#view-oltc .kpi-card[data-oltc-pick]').forEach(c => {
    c.addEventListener('click', () => {
      const f = c.dataset.oltcPick;
      state.oltcPick = (f && state.oltcPick === f) ? '' : f;
      renderOltc();
    });
  });

  el('mClose').addEventListener('click', () => el('trafoModal').classList.add('hidden'));
  document.querySelector('.modal-backdrop').addEventListener('click', () => el('trafoModal').classList.add('hidden'));

  el('btnExportCsv').addEventListener('click', () => {
    if (state.view === 'penyaluran' && window.exportPenyaluranCsv) { window.exportPenyaluranCsv(false); return; }
    if (state.view === 'deviasi' && window.exportPenyaluranCsv) { window.exportPenyaluranCsv(true); return; }
    let lines = [], fn = 'penyaluran_upt_palembang_2026.csv';
    if (state.view === 'completeness') {
      lines = ['ULTG,GI,TERISI_BULAN,TEMPLATE_KOSONG,BELUM_ADA,KELENGKAPAN_PCT,TGL_TEREKSTRAK'];
      COMP.forEach(g => lines.push([g.ultg,g.gi,g.filled,g.template,g.missing,g.pct,g.latestDate].map(v=>`"${String(v??'').replace(/"/g,'""')}"`).join(',')));
      fn = 'rekap_kelengkapan_logsheet_2026.csv';
    } else if (state.view === 'lines') {
      lines = ['ULTG,GI,PENGHANTAR,TEG_KV,TGL,MW_AVG,MW_MAX,ARUS_MAX_A,KV_AVG,JAM_PUNCAK'];
      LINES.forEach(l => lines.push([l.ultg,l.gi,l.line,l.tegKv,l.dateStr,l.mwAvg??'',l.mwMax??'',l.ampMax??'',l.kvAvg??'',l.peakHour].map(v=>`"${String(v??'').replace(/"/g,'""')}"`).join(',')));
      fn = 'beban_tertinggi_penghantar_2026_upt_palembang.csv';
    } else if (state.view === 'monthly') {
      lines = ['ULTG,GI,TRAFO,MVA,JAN,FEB,MAR,APR,MEI,JUN,JUL,AGU,SEP,OKT,NOV,DES,MAX_2026_MW,BLN_PUNCAK,LOAD_PCT_MAX'];
      MONTHLY.forEach(r => lines.push([r.ultg,r.gi,r.trafo,r.mva??'',...[1,2,3,4,5,6,7,8,9,10,11,12].map(m=>r.months[m]??''),r.yearMax??'',r.yearMaxMonth??'',r.loadPctMax??''].map(v=>`"${String(v??'').replace(/"/g,'""')}"`).join(',')));
      fn = 'beban_puncak_bulanan_2026_upt_palembang.csv';
    } else if (state.view === 'load' || state.view === 'temp') {
      lines = ['ULTG,GI,TRAFO,MVA,TGL,MW_MIN,MW_AVG,MW_MAX,JAM_PUNCAK,LOAD_PCT,OIL_MAX_C,WIND_MAX_C,STATUS_SUHU,TAP_CHANGES'];
      TRAFOS.forEach(t => lines.push([t.ultg,t.gi,t.trafo,t.mva??'',t.dateStr,t.mwMin??'',t.mwAvg??'',t.mwMax??'',t.peakHour,t.loadPct??'',t.oilMax??'',t.windMax??'',t.tempStatus,t.tapChanges].map(v=>`"${String(v??'').replace(/"/g,'""')}"`).join(',')));
      fn = 'tren_beban_suhu_logsheet_2026.csv';
    } else if (state.view === 'sf6') {
      lines = ['ULTG,GI,BAY,FASA,TEG_KV,TGL_UJI,PURITY_PCT,DEW_POINT_C,SO2_PPM,AHI,PRIORITAS'];
      SF6.forEach(p => lines.push([p.ultg,p.gi,p.bay,p.ph,p.teg,p.tgl,p.purity??'',p.dewPoint??'',p.so2??'',p.ahi,p.prio].map(v=>`"${String(v??'').replace(/"/g,'""')}"`).join(',')));
      fn = 'monitoring_sf6_pmt_upt_palembang.csv';
    } else {
      lines = ['ULTG,GI,BAY,MVA,MERK_OLTC,COUNTER,BDV24,BDV25,BDV26,BDV_ULANG,PRIORITAS,REKOMENDASI'];
      OLTC.forEach(o => lines.push([o.ultg,o.gi,o.bay,o.mva??'',o.merk,o.counter??'',o.bdv24??'',o.bdv25??'',o.bdv26??'',o.bdvUlang??'',o.prio,o.rec].map(v=>`"${String(v??'').replace(/"/g,'""')}"`).join(',')));
      fn = 'counter_oltc_upt_palembang.csv';
    }
    const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fn; a.click();
  });

  initDropdowns();
  // Defer initial render slightly so penyaluran_view.js (loaded right after app.js) is registered
  setTimeout(() => renderCurrent(), 0);
})();
