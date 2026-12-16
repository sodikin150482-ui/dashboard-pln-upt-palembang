(function () {
  if (typeof Chart !== 'undefined' && !window.__plnDataLabelsRegistered) {
    window.__plnDataLabelsRegistered = true;
    const fmtVal = v => {
      if (v == null || isNaN(v)) return '';
      const n = Number(v);
      if (n === 0) return '';
      if (Number.isInteger(n)) return n.toLocaleString('id-ID');
      return Math.abs(n) >= 100 ? Math.round(n).toLocaleString('id-ID') : n.toFixed(1).replace(/\.0$/, '');
    };
    Chart.register({
      id: 'plnDataLabels',
      afterDatasetsDraw(chart) {
        const { ctx, config } = chart;
        const type = config.type;
        const isHoriz = config.options?.indexAxis === 'y';
        const isStacked = Boolean(config.options?.scales?.x?.stacked || config.options?.scales?.y?.stacked);
        ctx.save();
        ctx.font = '700 10.5px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        chart.data.datasets.forEach((ds, di) => {
          const meta = chart.getDatasetMeta(di);
          if (meta.hidden) return;
          const dsType = meta.type || type;
          meta.data.forEach((el, idx) => {
            const raw = ds.data[idx];
            const val = (raw && typeof raw === 'object') ? (raw.y ?? raw.x) : raw;
            const txt = fmtVal(val);
            if (!txt) return;
            if (dsType === 'doughnut' || dsType === 'pie') {
              const span = (el.endAngle || 0) - (el.startAngle || 0);
              if (span < 0.22) return;
              const pos = el.tooltipPosition();
              ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(15,23,42,.55)'; ctx.fillStyle = '#ffffff';
              ctx.strokeText(txt, pos.x, pos.y); ctx.fillText(txt, pos.x, pos.y);
            } else if (dsType === 'bar') {
              const props = el.getProps(['x', 'y', 'base'], true);
              if (isStacked) {
                const sz = isHoriz ? Math.abs(props.x - props.base) : Math.abs(props.base - props.y);
                if (sz < 15) return;
                const cx = isHoriz ? (props.x + props.base) / 2 : props.x;
                const cy = isHoriz ? props.y : (props.y + props.base) / 2;
                ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(15,23,42,.55)'; ctx.fillStyle = '#ffffff';
                ctx.strokeText(txt, cx, cy); ctx.fillText(txt, cx, cy);
              } else if (isHoriz) {
                ctx.textAlign = 'left'; ctx.fillStyle = '#0f172a';
                ctx.fillText(txt, props.x + 5, props.y);
                ctx.textAlign = 'center';
              } else {
                ctx.fillStyle = '#0f172a';
                ctx.fillText(txt, props.x, Math.max(10, props.y - 8));
              }
            } else if (dsType === 'line') {
              const pos = el.tooltipPosition();
              if (!pos || isNaN(pos.x) || isNaN(pos.y)) return;
              ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.fillStyle = '#0f172a';
              ctx.strokeText(txt, pos.x, Math.max(10, pos.y - 10));
              ctx.fillText(txt, pos.x, Math.max(10, pos.y - 10));
            }
          });
        });
        ctx.restore();
      }
    });
  }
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
  el('bSf6').textContent = PMT_CNT.length;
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
    const filt = (arr, giFn) => arr.filter(x => (!state.ultg || String(x.ultg || '').toUpperCase() === state.ultg.toUpperCase()) && (!state.gi || normGiMatch(giFn(x), state.gi)));
    let srcBays = [];
    if (state.view === 'lines') {
      srcBays = filt(LINES, x => x.gi).map(x => x.line);
    } else if (state.view === 'load' || state.view === 'temp' || state.view === 'monthly') {
      srcBays = filt(TRAFOS, x => x.gi).map(x => x.trafo);
    } else if (state.view === 'sf6') {
      srcBays = filt(SF6, x => x.gi).map(x => x.bay);
    } else if (state.view === 'oltc') {
      srcBays = filt(OLTC, x => x.gi).map(x => x.bay);
    } else if (state.view === 'penyaluran' || state.view === 'deviasi') {
      srcBays = filt(pJobs, x => x.lok).map(x => x.bay);
    } else {
      srcBays = [
        ...filt(TRAFOS, x => x.gi).map(x => x.trafo),
        ...filt(LINES, x => x.gi).map(x => x.line),
        ...filt(SF6, x => x.gi).map(x => x.bay),
        ...filt(OLTC, x => x.gi).map(x => x.bay),
        ...filt(pJobs, x => x.lok).map(x => x.bay)
      ];
    }
    const uniq = [...new Set(srcBays.map(b => String(b || '').trim()).filter(b => b && b !== '-'))].sort();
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
    else if (state.view === 'load') { renderLoad(); renderMonthly(); }
    else if (state.view === 'lines') renderLines();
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
    const list = filterList(TRAFOS, t => `${t.ultg} ${t.gi} ${t.trafo} ${t.prtMerk || ''} ${t.prtRatio || ''} ${t.dateStr}`)
      .slice().sort((a, b) => (b.loadPct ?? -1) - (a.loadPct ?? -1) || (b.mwMax ?? -1) - (a.mwMax ?? -1));
    const withMw = list.filter(t => t.mwMax !== null && t.mwMax > 0);
    const top = [...withMw].sort((a, b) => (b.mwMax ?? -1) - (a.mwMax ?? -1))[0];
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
      const pct = t.loadPct;
      const barCol = pct === null ? '#cbd5e1' : pct >= 80 ? '#dc2626' : pct >= 65 ? '#f97316' : '#16a34a';
      const pctHtml = pct !== null
        ? `<div style="display:flex;align-items:center;gap:6px;justify-content:center">
             <div style="width:54px;height:7px;background:#e2e8f0;border-radius:4px;overflow:hidden"><div style="width:${Math.min(100, pct)}%;height:100%;background:${barCol}"></div></div>
             <strong style="color:${barCol}">${fmt(pct, 1)}%</strong>
           </div>`
        : '-';
      const umurCls = t.prtUmur >= 30 ? 'p-crit' : t.prtUmur >= 20 ? 'p-poor' : 'p-na';
      const umurHtml = t.prtTahunOp ? `${t.prtTahunOp} <span class="pill ${umurCls}" style="font-size:10px;padding:1px 5px">${t.prtUmur} thn</span>` : (t.prtUmur !== null && t.prtUmur !== undefined ? `${t.prtUmur} thn` : '-');
      return `<tr class="clickable" data-tid="${t.id}">
        <td>${i + 1}</td>
        <td class="left">${esc(t.ultg)}</td>
        <td class="left"><strong>${esc(t.gi)}</strong></td>
        <td class="left">${esc(t.trafo)}</td>
        <td class="left">${esc(t.prtMerk || '-')}</td>
        <td>${umurHtml}</td>
        <td>${t.mva ? t.mva + ' MVA' : '-'}</td>
        <td>${esc(t.dateStr)}</td>
        <td>${fmt(t.mwAvg, 1)}</td>
        <td><strong>${fmt(t.mwMax, 1)}</strong></td>
        <td>${esc(t.peakHour)}</td>
        <td>${pctHtml}</td>
        <td>${fmt(t.ampMax, 0)}</td>
        <td>${pill(st)}</td>
      </tr>`;
    }).join('');
    bindTrafoClicks('tbLoad');
  }

  // ==================== TAB 2L: BEBAN PENGHANTAR / SUTT ====================
  function renderLines() {
    const base = filterList(LINES, l => `${l.ultg} ${l.gi} ${l.line} ${l.konduktor || ''} ${l.tegKv} ${l.dateStr}`)
      .slice().sort((a, b) => (b.loadPct ?? -1) - (a.loadPct ?? -1) || (b.mwMax ?? -1) - (a.mwMax ?? -1));
    const topMw = [...base].filter(l => l.mwMax !== null).sort((a, b) => b.mwMax - a.mwMax)[0];
    const topAmp = [...base].filter(l => l.ampMax !== null).sort((a, b) => b.ampMax - a.ampMax)[0];
    const topPct = [...base].filter(l => l.loadPct !== null && l.loadPct !== undefined).sort((a, b) => b.loadPct - a.loadPct)[0];

    el('kLineCnt').textContent = base.length;
    el('kLineMaxMw').textContent = topMw ? `${fmt(topMw.mwMax, 1)} MW` : '-';
    el('kLineMaxMwSub').textContent = topMw ? `${topMw.gi} • ${topMw.line.slice(0, 26)} (${topMw.peakHour})` : '-';
    el('kLineMaxAmp').textContent = topAmp ? `${fmt(topAmp.ampMax, 0)} A` : '-';
    el('kLineMaxAmpSub').textContent = topAmp ? `${topAmp.gi} • ${topAmp.line.slice(0, 26)}` : '-';
    el('kLineHv').textContent = topPct ? `${fmt(topPct.loadPct, 1)}%` : '-';
    el('kLineHvSub').textContent = topPct ? `${topPct.gi.replace(/^GI\s+/,'')} • ${topPct.line.replace(/JURUSAN\s*/i,'').slice(0,20)} (${fmt(topPct.ampMax,0)}/${topPct.khaAmp}A)` : 'Klik untuk urutkan berdasarkan % Beban';

    document.querySelectorAll('#view-lines .kpi-card[data-line-pick]').forEach(c => {
      c.classList.toggle('active', c.dataset.linePick && c.dataset.linePick === state.linePick);
    });

    const rows = state.linePick === 'pct'
      ? base.slice().sort((a, b) => (b.loadPct ?? -1) - (a.loadPct ?? -1))
      : base;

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

    el('tbLines').innerHTML = rows.map((l, i) => {
      const pct = (l.loadPct !== null && l.loadPct !== undefined) ? l.loadPct : null;
      const barCol = pct === null ? '#cbd5e1' : pct >= 80 ? '#dc2626' : pct >= 60 ? '#f97316' : pct >= 40 ? '#0284c7' : '#16a34a';
      const pctHtml = pct !== null
        ? `<div style="display:flex;align-items:center;gap:6px;justify-content:center">
             <div style="width:52px;height:7px;background:#e2e8f0;border-radius:4px;overflow:hidden"><div style="width:${Math.min(100, pct)}%;height:100%;background:${barCol}"></div></div>
             <strong style="color:${barCol}">${fmt(pct, 1)}%</strong>
           </div>`
        : '<span style="color:#94a3b8">-</span>';
      return `<tr class="clickable" data-lid="${l.id}">
        <td>${i + 1}</td>
        <td class="left">${esc(l.ultg)}</td>
        <td class="left"><strong>${esc(l.gi)}</strong></td>
        <td class="left"><strong>${esc(l.line)}</strong></td>
        <td><span class="pill ${l.tegKv >= 275 ? 'p-crit' : l.tegKv === 150 ? 'p-blue' : 'p-fair'}">${l.tegKv} kV</span></td>
        <td class="left" style="font-size:11.5px">${esc(l.konduktor || '-')}</td>
        <td>${l.panjangKms ? fmt(l.panjangKms, 2) + ' kms' : '-'}</td>
        <td><strong>${l.khaAmp ? fmt(l.khaAmp, 0) + ' A' : '-'}</strong></td>
        <td><strong>${fmt(l.ampMax, 0)} A</strong></td>
        <td><strong style="color:#b91c1c">${fmt(l.mwMax, 1)} MW</strong></td>
        <td>${pctHtml}</td>
        <td>${esc(l.peakHour)}</td>
      </tr>`;
    }).join('');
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
      `<span class="pill p-poor">Arus Max: ${fmt(l.ampMax, 1)} A${l.khaAmp ? ' / KHA ' + fmt(l.khaAmp, 0) + ' A' : ''}</span>`,
      l.loadPct !== null && l.loadPct !== undefined ? `<span class="pill ${l.loadPct >= 80 ? 'p-crit' : l.loadPct >= 60 ? 'p-poor' : 'p-good'}">% Pembebanan: ${fmt(l.loadPct, 1)}%</span>` : '',
      l.konduktor && l.konduktor !== '-' ? `<span class="pill p-blue">Konduktor: ${esc(l.konduktor)}</span>` : '',
      l.panjangKms ? `<span class="pill p-na">Panjang: ${fmt(l.panjangKms, 2)} kms${l.tahunOp ? ' • Op ' + l.tahunOp + ' (' + l.umur + ' thn)' : ''}</span>` : '',
      `<a href="${esc(l.fileUrl)}" target="_blank" class="pill p-blue" style="text-decoration:none">Buka File Logsheet ↗</a>`
    ].filter(Boolean).join(' ');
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
      .slice().sort((a, b) => (b.loadPctMax ?? -1) - (a.loadPctMax ?? -1) || (b.yearMax ?? -1) - (a.yearMax ?? -1));
    const withVal = base.filter(r => r.yearMax !== null && r.yearMax > 0);
    const top = withVal[0];
    const high = base.filter(r => r.loadPctMax !== null && r.loadPctMax >= 75);
    const full12 = base.filter(r => r.coverage >= 11);

    if (el('kMpCnt')) el('kMpCnt').textContent = withVal.length;
    if (el('kMpMax')) el('kMpMax').textContent = top ? `${fmt(top.yearMax, 1)} MW` : '-';
    if (el('kMpMaxSub')) el('kMpMaxSub').textContent = top ? `${top.gi} • ${top.trafo.slice(0, 24)} (${mNames[top.yearMaxMonth] || '-'})` : '-';
    if (el('kMpHigh')) el('kMpHigh').textContent = high.length;
    if (el('kMpFull')) el('kMpFull').textContent = full12.length;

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

  // ==================== TAB 4: MONITORING COUNTER PMT (FOKUS COUNTER) ====================
  function renderSf6() {
    const base = filterList(PMT_CNT, p => `${p.ultg} ${p.gi} ${p.bay} ${p.ket}`);
    const oktSum = base.reduce((s, p) => s + (p.okt2026 || 0), 0);
    const oktAct = base.filter(p => (p.okt2026 || 0) > 0).length;
    const sum26  = base.reduce((s, p) => s + (p.kerja2026 || 0), 0);
    const topP   = base[0];

    el('kPmtCntTotal').textContent = fmt(base.length, 0);
    el('kPmtOktSum').textContent   = fmt(oktSum, 0) + 'x';
    el('kPmtOktSub').textContent   = `${oktAct} bay aktif di Okt 2026`;
    el('kPmt26Sum').textContent    = fmt(sum26, 0) + 'x';
    el('kPmtMaxKum').textContent   = topP ? fmt(topP.kumulatif, 0) + 'x' : '-';
    el('kPmtMaxSub').textContent   = topP ? `${topP.gi} • ${topP.bay.slice(0, 24)}` : '-';

    document.querySelectorAll('#view-sf6 .kpi-card[data-sf6-pick]').forEach(c => {
      c.classList.toggle('active', c.dataset.sf6Pick && c.dataset.sf6Pick === state.sf6Pick);
    });

    const top15P = base.slice(0, 15);
    mkChart('chPmtTopCnt', {
      type: 'bar',
      data: {
        labels: top15P.map(p => `${p.gi.replace(/^GI[ST]?(ET)?\s+/,'')} • ${p.bay.slice(0,22)}`),
        datasets: [{ label: 'Counter Kumulatif', data: top15P.map(p => p.kumulatif), backgroundColor: top15P.map(p => p.kumulatif >= 2000 ? '#dc2626' : p.kumulatif >= 1000 ? '#ea580c' : '#00a2b9') }]
      },
      options: { responsive: true, maintainAspectRatio: false, indexAxis: 'y', scales: { x: { beginAtZero: true } }, plugins: { legend: { display: false } } }
    });

    const mLabelsP = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt'];
    const mSumsP = mLabelsP.map((_, idx) => base.reduce((s, p) => s + ((p.months && p.months[idx]) || 0), 0));
    mkChart('chPmtMonth', {
      type: 'bar',
      data: {
        labels: mLabelsP,
        datasets: [{ label: 'Total Kali Kerja PMT (2026)', data: mSumsP, backgroundColor: '#1e3a5f', borderRadius: 5 }]
      },
      options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } }, plugins: { legend: { display: false } } }
    });

    let rows = base;
    if (state.sf6Pick === 'okt') rows = base.filter(p => (p.okt2026 || 0) > 0);
    else if (state.sf6Pick === 'active26') rows = base.filter(p => (p.kerja2026 || 0) > 0);

    const tbPc = el('tbPmtCounter');
    if (tbPc) {
      tbPc.innerHTML = rows.map((p, i) => `<tr class="clickable" data-pcid="${p.id}" title="Klik untuk grafik kerja bulanan PMT">
        <td>${i + 1}</td>
        <td class="left">${esc(p.ultg)}</td>
        <td class="left"><strong>${esc(p.gi)}</strong></td>
        <td class="left"><strong>${esc(p.bay)}</strong></td>
        <td>${fmt(p.prev2025, 0)}</td>
        ${(p.months || []).map(v => `<td style="${v > 0 ? 'font-weight:700;color:#0f2744' : 'color:#cbd5e1'}">${v || '-'}</td>`).join('')}
        <td><span class="pill ${p.okt2026 > 0 ? 'p-poor' : 'p-na'}">${fmt(p.okt2026, 0)}x</span></td>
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

  // ==================== TAB 5: MONITORING COUNTER OLTC (STAND AWAL -> AKHIR & RATA-RATA KINERJA) ====================
  function renderOltc() {
    const baseO = filterList(OLTC, o => `${o.ultg} ${o.gi} ${o.bay} ${o.merk} ${o.basis || ''} ${o.periode || ''}`)
      .slice().sort((a, b) => (b.standAkhir ?? -1) - (a.standAkhir ?? -1));
    const baseT = filterList(TRAFOS, t => `${t.ultg} ${t.gi} ${t.trafo}`);

    const withRate = baseO.filter(o => o.avgPerDay !== null && o.avgPerDay !== undefined);
    const highCnt  = baseO.filter(o => (o.standAkhir || 0) >= 20000);
    const topCnt   = baseO.find(o => o.standAkhir !== null);
    const avgAllDay = withRate.length ? (withRate.reduce((s, o) => s + o.avgPerDay, 0) / withRate.length) : null;
    const topRate  = [...withRate].sort((a, b) => b.avgPerDay - a.avgPerDay)[0];

    el('kOltcTotal').textContent = fmt(baseO.length, 0);
    el('kOltcMax').textContent   = topCnt ? fmt(topCnt.standAkhir, 0) : '-';
    el('kOltcMaxSub').textContent = topCnt ? `${topCnt.gi} • ${topCnt.bay}` : '-';
    el('kOltcAvgDay').textContent = avgAllDay !== null ? `${fmt(avgAllDay, 2)} / hr` : '-';
    el('kOltcAvgSub').textContent = avgAllDay !== null ? `~${fmt(avgAllDay * 30, 0)} / bln • ${highCnt.length} unit ≥20rb` : '-';
    el('kOltcTopRate').textContent = topRate ? `${fmt(topRate.avgPerDay, 2)} / hr` : '-';
    el('kOltcTopRateSub').textContent = topRate ? `${topRate.gi} • ${topRate.bay} (${fmt(topRate.avgPerYear, 0)}/thn)` : '-';

    document.querySelectorAll('#view-oltc .kpi-card[data-oltc-pick]').forEach(c => {
      c.classList.toggle('active', c.dataset.oltcPick && c.dataset.oltcPick === state.oltcPick);
    });

    const top15 = baseO.filter(o => (o.standAkhir || 0) > 0).slice(0, 15);
    mkChart('chOltcTopCnt', {
      type: 'bar',
      data: {
        labels: top15.map(o => `${o.gi.replace(/^GI[ST]?(ET)?\s+/,'')} • ${o.bay}`),
        datasets: [{ label: 'Stand Akhir / Kumulatif', data: top15.map(o => o.standAkhir), backgroundColor: top15.map(o => o.standAkhir >= 30000 ? '#dc2626' : o.standAkhir >= 20000 ? '#ea580c' : '#7c3aed') }]
      },
      options: { responsive: true, maintainAspectRatio: false, indexAxis: 'y', scales: { x: { beginAtZero: true } }, plugins: { legend: { display: false } } }
    });

    const top15Rate = [...withRate].sort((a, b) => b.avgPerDay - a.avgPerDay).slice(0, 15);
    mkChart('chOltcTapTop', {
      type: 'bar',
      data: {
        labels: top15Rate.map(o => `${o.gi.replace(/^GI[ST]?(ET)?\s+/,'')} • ${o.bay}`),
        datasets: [{ label: 'Rata-rata Kinerja (Kali / Hari)', data: top15Rate.map(o => o.avgPerDay), backgroundColor: top15Rate.map(o => o.avgPerDay >= 8 ? '#dc2626' : o.avgPerDay >= 4 ? '#f97316' : '#00a2b9'), borderRadius: 5 }]
      },
      options: { responsive: true, maintainAspectRatio: false, indexAxis: 'y', scales: { x: { beginAtZero: true } }, plugins: { legend: { display: false } } }
    });

    const oRows = state.oltcPick === 'high' ? highCnt : baseO;
    el('tbOltcMaster').innerHTML = oRows.map((o, i) => {
      const pctCls = o.pctInterval === null ? 'p-na' : o.pctInterval >= 70 ? 'p-crit' : o.pctInterval >= 40 ? 'p-poor' : 'p-good';
      const isLog = String(o.basis || '').includes('Logsheet');
      return `<tr class="clickable" data-oltc-idx="${i}" title="Klik untuk melihat rincian perhitungan kinerja counter OLTC">
        <td>${i + 1}</td>
        <td class="left">${esc(o.ultg)}</td>
        <td class="left"><strong>${esc(o.gi)}</strong></td>
        <td class="left"><strong>${esc(o.bay)}</strong></td>
        <td>${fmt(o.mva, 0)}</td>
        <td class="left">${esc(o.merk)}</td>
        <td>${o.standAwal !== null ? fmt(o.standAwal, 0) : '-'}</td>
        <td><strong style="color:${(o.standAkhir||0) >= 30000 ? '#b91c1c' : '#0f2744'}">${o.standAkhir !== null ? fmt(o.standAkhir, 0) : '-'}</strong></td>
        <td><strong>${o.selisih !== null ? '+' + fmt(o.selisih, 0) : '-'}</strong></td>
        <td class="left"><span class="pill ${isLog ? 'p-good' : 'p-blue'}">${esc(o.periode || '-')}</span></td>
        <td><strong style="color:${(o.avgPerDay||0) >= 8 ? '#b91c1c' : '#0f2744'}">${o.avgPerDay !== null ? fmt(o.avgPerDay, 2) : '-'}</strong></td>
        <td>${o.avgPerMonth !== null ? fmt(o.avgPerMonth, 1) : '-'}</td>
        <td><strong>${o.avgPerYear !== null ? fmt(o.avgPerYear, 0) : '-'}</strong></td>
        <td><span class="pill ${pctCls}">${o.pctInterval !== null ? fmt(o.pctInterval, 1) + '%' : '-'}</span></td>
      </tr>`;
    }).join('');
    el('tbOltcMaster').querySelectorAll('tr[data-oltc-idx]').forEach(tr => {
      tr.addEventListener('click', () => {
        const o = oRows[Number(tr.dataset.oltcIdx)];
        if (o) openOltcModal(o);
      });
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
      <td><strong>${t.oltcStandAkhir ? fmt(t.oltcStandAkhir, 0) : '-'}</strong></td>
    </tr>`).join('');
    bindTrafoClicks('tbTapDaily');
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
    document.querySelector('#trafoModal .modal-charts').style.display = 'none';
    el('mTitle').textContent = `${o.gi} — ${o.bay} (Perhitungan Kinerja Counter OLTC)`;
    el('mSub').textContent = `${o.ultg} • ${o.mva ? o.mva + ' MVA • ' : ''}Merk/Tipe OLTC: ${o.merk} • Basis: ${o.basis || '-'}`;
    el('mBadges').innerHTML = [
      `<span class="pill p-blue">Stand Awal: ${o.standAwal !== null ? fmt(o.standAwal, 0) : '-'}</span>`,
      `<span class="pill p-crit">Stand Akhir: ${o.standAkhir !== null ? fmt(o.standAkhir, 0) : '-'}</span>`,
      `<span class="pill p-good">Selisih: ${o.selisih !== null ? '+' + fmt(o.selisih, 0) : '-'}</span>`,
      `<span class="pill p-poor">Rata-rata: ${o.avgPerDay !== null ? fmt(o.avgPerDay, 2) + ' / hari' : '-'}</span>`
    ].join(' ');
    el('mTableWrap').innerHTML = `
      <table class="data-table">
        <thead><tr><th>Komponen Perhitungan Kinerja Counter OLTC</th><th>Nilai</th><th>Keterangan</th></tr></thead>
        <tbody>
          <tr><td class="left"><strong>Stand Awal</strong></td><td><strong>${o.standAwal !== null ? fmt(o.standAwal, 0) : '-'}</strong></td><td class="left">${esc(o.periode || '-')}</td></tr>
          <tr><td class="left"><strong>Stand Akhir (Kumulatif)</strong></td><td><strong>${o.standAkhir !== null ? fmt(o.standAkhir, 0) : '-'}</strong></td><td class="left">Pembacaan terakhir / kumulatif 2026</td></tr>
          <tr><td class="left"><strong>Selisih Kerja (Stand Akhir − Stand Awal)</strong></td><td><strong>${o.selisih !== null ? '+' + fmt(o.selisih, 0) + ' kali' : '-'}</strong></td><td class="left">Basis: ${esc(o.basis || '-')}</td></tr>
          <tr><td class="left"><strong>Rata-rata Kinerja per Hari</strong></td><td><strong>${o.avgPerDay !== null ? fmt(o.avgPerDay, 2) + ' kali / hari' : '-'}</strong></td><td class="left">Selisih ÷ jumlah hari periode</td></tr>
          <tr><td class="left"><strong>Rata-rata Kinerja per Bulan</strong></td><td><strong>${o.avgPerMonth !== null ? fmt(o.avgPerMonth, 1) + ' kali / bulan' : '-'}</strong></td><td class="left">Rata-rata harian × 30 hari</td></tr>
          <tr><td class="left"><strong>Rata-rata Kinerja per Tahun</strong></td><td><strong>${o.avgPerYear !== null ? fmt(o.avgPerYear, 0) + ' kali / tahun' : '-'}</strong></td><td class="left">Rata-rata harian × 365 hari</td></tr>
          <tr><td class="left"><strong>Interval Har Diverter &amp; % Pemakaian</strong></td><td><strong>${o.intervalHar ? fmt(o.intervalHar, 0) : '-'}</strong> (${o.pctInterval !== null ? fmt(o.pctInterval, 1) + '%' : '-'})</td><td class="left">Batas overhaul diverter switch sesuai tipe OLTC</td></tr>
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
      updateBay();
      if (state.view === 'sld' && window.renderSldView) window.renderSldView();
      else renderCurrent();
    });
  });

  el('fUltg').addEventListener('change', e => { state.ultg = e.target.value; updateGi(); if (state.view === 'sld' && window.renderSldView) window.renderSldView(); else renderCurrent(); });
  el('fGi').addEventListener('change', e => { state.gi = e.target.value; updateBay(); if (state.view === 'sld' && window.renderSldView) window.renderSldView(); else renderCurrent(); });
  if (el('fBay')) el('fBay').addEventListener('change', e => { state.bay = e.target.value; renderCurrent(); });
  el('fSearch').addEventListener('input', e => { state.search = e.target.value; if (state.view === 'sld' && window.renderSldView) window.renderSldView(); else renderCurrent(); });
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
      if (f === 'top') {
        const base = filterList(PMT_CNT, p => `${p.ultg} ${p.gi} ${p.bay} ${p.ket}`);
        if (base[0]) openPmtCounterModal(base[0]);
        return;
      }
      state.sf6Pick = (f && state.sf6Pick === f) ? '' : f;
      renderSf6();
      const tbl = el('cardPmtTable');
      if (tbl) tbl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
  document.querySelectorAll('#view-oltc .kpi-card[data-oltc-pick]').forEach(c => {
    c.addEventListener('click', () => {
      const f = c.dataset.oltcPick;
      const base = filterList(OLTC, o => `${o.ultg} ${o.gi} ${o.bay} ${o.merk}`);
      if (f === 'top') {
        const top = base.slice().sort((a, b) => (b.standAkhir ?? -1) - (a.standAkhir ?? -1))[0];
        if (top) openOltcModal(top);
        return;
      }
      if (f === 'toprate') {
        const top = base.filter(o => o.avgPerDay !== null).sort((a, b) => b.avgPerDay - a.avgPerDay)[0];
        if (top) openOltcModal(top);
        return;
      }
      state.oltcPick = (f && state.oltcPick === f) ? '' : f;
      renderOltc();
      const tbl = el('cardOltcMaster');
      if (tbl) tbl.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
      lines = ['ULTG,GI,PENGHANTAR,TEG_KV,KONDUKTOR,PANJANG_KMS,KHA_AMP,ARUS_MAX_A,MW_MAX,PEMBEBANAN_PCT,JAM_PUNCAK,TGL'];
      LINES.forEach(l => lines.push([l.ultg,l.gi,l.line,l.tegKv,l.konduktor??'',l.panjangKms??'',l.khaAmp??'',l.ampMax??'',l.mwMax??'',l.loadPct??'',l.peakHour,l.dateStr].map(v=>`"${String(v??'').replace(/"/g,'""')}"`).join(',')));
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
      lines = ['ULTG,GI,BAY_PMT,AKHIR_2025,JAN,FEB,MAR,APR,MEI,JUN,JUL,AGU,SEP,OKT,COUNTER_TERAKHIR_OKT,TOTAL_2026,COUNTER_KUMULATIF,KETERANGAN'];
      PMT_CNT.forEach(p => lines.push([p.ultg,p.gi,p.bay,p.prev2025,...(p.months||[]),p.okt2026,p.kerja2026,p.kumulatif,p.ket].map(v=>`"${String(v??'').replace(/"/g,'""')}"`).join(',')));
      fn = 'counter_kerja_pmt_2026_upt_palembang.csv';
    } else {
      lines = ['ULTG,GI,BAY,MVA,MERK_OLTC,STAND_AWAL,STAND_AKHIR,SELISIH,PERIODE,BASIS,RATA2_HARI,RATA2_BULAN,RATA2_TAHUN,INTERVAL_HAR,PCT_INTERVAL'];
      OLTC.forEach(o => lines.push([o.ultg,o.gi,o.bay,o.mva??'',o.merk,o.standAwal??'',o.standAkhir??'',o.selisih??'',o.periode??'',o.basis??'',o.avgPerDay??'',o.avgPerMonth??'',o.avgPerYear??'',o.intervalHar??'',o.pctInterval??''].map(v=>`"${String(v??'').replace(/"/g,'""')}"`).join(',')));
      fn = 'kinerja_counter_oltc_upt_palembang.csv';
    }
    const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fn; a.click();
  });

  initDropdowns();
  // Defer initial render slightly so penyaluran_view.js (loaded right after app.js) is registered
  setTimeout(() => renderCurrent(), 0);
})();
