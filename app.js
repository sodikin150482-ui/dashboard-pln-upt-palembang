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
          if (ds._raw) return;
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
  const DATA = window.MTU_DASHBOARD_DATA;
  const is20kVSwitchgear = a => ['PMT', 'CT', 'CVT-PT', 'PT'].includes(a.mtu) && (/^(20|22|24|6\.3|6,3)(\s*kv)?$/i.test(String(a.kv ?? '').trim()) || /CUBICLE|KUBIKEL/i.test(String(a.bay ?? '')));
  const ALL = (DATA.assets || []).filter(a => !is20kVSwitchgear(a));
  const MTUS = DATA.meta.mtus;
  const AHI_ORDER = ['1 - Very Good', '2 - Good', '3 - Fair', '4 - Poor', '5 - Critical', 'Belum Dinilai'];
  const AHI_COLORS = {
    '1 - Very Good': '#10b981',
    '2 - Good': '#84cc16',
    '3 - Fair': '#facc15',
    '4 - Poor': '#f97316',
    '5 - Critical': '#ef4444',
    'Belum Dinilai': '#cbd5e1'
  };

  let state = { mtu: '', ultg: '', gi: '', bay: '', ahi: '', prio: '', trend: '', search: '', page: 1, pageSize: 25 };
  let filtered = [];
  let charts = { donut: null, mtu: null, gi: null, trend: null, detail: null, perMtuHi: {} };

  // Elements
  const el = id => document.getElementById(id);
  el('genTime').textContent = DATA.meta.generatedAt;
  el('sheetLink').href = DATA.meta.sheetUrl;

  function fmtNum(n) { return Number(n).toLocaleString('id-ID'); }
  function esc(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function ahiPill(a) {
    const cls = a === '1 - Very Good' ? 'pill-vg'
      : a === '2 - Good' ? 'pill-g'
      : a === '3 - Fair' ? 'pill-m'
      : a === '4 - Poor' ? 'pill-p'
      : a === '5 - Critical' ? 'pill-vp' : 'pill-u';
    return `<span class="pill ${cls}">${esc(a)}</span>`;
  }
  function prioPill(p) {
    const v = p || 'Belum Dinilai';
    const styles = {
      'P0 - Diganti Segera':       'background:#fee2e2;color:#b91c1c;border:1px solid #fecaca',
      'P1 - Maks 1 Tahun':         'background:#ffedd5;color:#c2410c;border:1px solid #fed7aa',
      'P2 - Obsolete / Perhatian': 'background:#fef9c3;color:#a16207;border:1px solid #fef08a',
      'P3 - Proyeksi / Pantau':    'background:#e0f2fe;color:#0369a1;border:1px solid #bae6fd',
      'P4 - Normal / Rutin':       'background:#dcfce7;color:#15803d;border:1px solid #bbf7d0',
      'Belum Dinilai':             'background:#f1f5f9;color:#475569;border:1px solid #e2e8f0'
    };
    const st = styles[v] || styles['Belum Dinilai'];
    const shortLbl = v.startsWith('P') ? v.split(' - ')[0] + ' • ' + v.split(' - ')[1] : v;
    return `<span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:10.5px;font-weight:700;white-space:nowrap;${st}">${esc(shortLbl)}</span>`;
  }
  function trendPill(t) {
    if (t === 'MEMBURUK') return `<span class="pill pill-bad">MEMBURUK</span>`;
    if (t === 'MEMBAIK')  return `<span class="pill pill-ok">MEMBAIK</span>`;
    if (t === 'STABIL')   return `<span class="pill pill-stb">STABIL</span>`;
    return `<span class="pill pill-u">-</span>`;
  }

  // Build MTU Tabs
  function buildMtuTabs() {
    const counts = {};
    ALL.forEach(a => counts[a.mtu] = (counts[a.mtu] || 0) + 1);
    const wrap = el('mtuTabs');
    let html = `<button class="mtu-tab ${state.mtu === '' ? 'active' : ''}" data-mtu="">Semua MTU <span class="cnt">${fmtNum(ALL.length)}</span></button>`;
    MTUS.forEach(m => {
      html += `<button class="mtu-tab ${state.mtu === m ? 'active' : ''}" data-mtu="${m}">${m} <span class="cnt">${fmtNum(counts[m] || 0)}</span></button>`;
    });
    wrap.innerHTML = html;
    wrap.querySelectorAll('.mtu-tab').forEach(b => {
      b.addEventListener('click', () => {
        state.mtu = b.dataset.mtu;
        state.page = 1;
        buildMtuTabs();
        applyFilters();
      });
    });
  }

  // Populate ULTG & GI dropdowns
  function initDropdowns() {
    const ultgs = [...new Set(ALL.map(a => a.ultg).filter(Boolean))].sort();
    el('fUltg').innerHTML = '<option value="">Semua ULTG</option>' + ultgs.map(u => `<option value="${esc(u)}">${esc(u)}</option>`).join('');
    updateGiDropdown();
  }
  function updateGiDropdown() {
    const gis = [...new Set(ALL.filter(a => !state.ultg || a.ultg === state.ultg).map(a => a.gi).filter(Boolean))].sort();
    const cur = state.gi;
    el('fGi').innerHTML = '<option value="">Semua GI</option>' + gis.map(g => `<option value="${esc(g)}">${esc(g)}</option>`).join('');
    if (gis.includes(cur)) el('fGi').value = cur;
    else { state.gi = ''; el('fGi').value = ''; }
    updateBayDropdown();
  }
  function updateBayDropdown() {
    const baySel = el('fBay');
    if (!baySel) return;
    const bays = [...new Set(ALL.filter(a => (!state.mtu || a.mtu === state.mtu) && (!state.ultg || a.ultg === state.ultg) && (!state.gi || a.gi === state.gi)).map(a => a.bay).filter(Boolean))].sort();
    const cur = state.bay;
    baySel.innerHTML = '<option value="">Semua Bay</option>' + bays.map(b => `<option value="${esc(b)}">${esc(b)}</option>`).join('');
    if (bays.includes(cur)) baySel.value = cur;
    else { state.bay = ''; baySel.value = ''; }
  }

  function applyFilters() {
    const q = state.search.trim().toLowerCase();
    filtered = ALL.filter(a => {
      if (state.mtu && a.mtu !== state.mtu) return false;
      if (state.ultg && a.ultg !== state.ultg) return false;
      if (state.gi && a.gi !== state.gi) return false;
      if (state.bay && a.bay !== state.bay) return false;
      if (state.ahi && a.ahi !== state.ahi) return false;
      if (state.prio && (a.prio || 'Belum Dinilai') !== state.prio) return false;
      if (state.trend && a.tr !== state.trend) return false;
      if (q) {
        const hay = `${a.mtu} ${a.ultg} ${a.gi} ${a.bay} ${a.pen} ${a.trig} ${a.ahi} ${a.prio || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    const ahiSortRank = a => {
      const s = String(a.ahi || '').trim();
      if (s.startsWith('5')) return 0;
      if (s.startsWith('4')) return 1;
      if (s.startsWith('3')) return 2;
      if (s.startsWith('2')) return 3;
      if (s.startsWith('1')) return 4;
      return 5;
    };
    const prioSortRank = a => {
      const p = String(a.prio || '').trim();
      if (p.startsWith('P0')) return 0;
      if (p.startsWith('P1')) return 1;
      if (p.startsWith('P2')) return 2;
      if (p.startsWith('P3')) return 3;
      if (p.startsWith('P4')) return 4;
      return 5;
    };
    filtered.sort((a, b) => {
      const da = ahiSortRank(a) - ahiSortRank(b);
      if (da !== 0) return da;
      const dp = prioSortRank(a) - prioSortRank(b);
      if (dp !== 0) return dp;
      const dg = String(a.gi || '').localeCompare(String(b.gi || ''));
      if (dg !== 0) return dg;
      return String(a.bay || '').localeCompare(String(b.bay || ''));
    });
    renderKpis();
    renderCharts();
    renderTable();
  }

  function renderKpis() {
    const tot = filtered.length;
    const cnt = {};
    let worst = 0, tested = 0;
    filtered.forEach(a => {
      cnt[a.ahi] = (cnt[a.ahi] || 0) + 1;
      if (a.tr === 'MEMBURUK') worst++;
      if (a.ahi !== 'Belum Dinilai') tested++;
    });
    const good = (cnt['1 - Very Good'] || 0) + (cnt['2 - Good'] || 0);
    const pct = n => tot ? ((n / tot) * 100).toFixed(1) + '%' : '0%';

    el('kTotal').textContent = fmtNum(tot);
    el('kTestedSub').textContent = `${pct(tested)} sudah diuji (${fmtNum(tested)})`;
    el('kGood').textContent = fmtNum(good);
    el('kGoodSub').textContent = `${pct(good)} aset sehat`;
    el('kMod').textContent = fmtNum(cnt['3 - Fair'] || 0);
    el('kModSub').textContent = `${pct(cnt['3 - Fair'] || 0)} perlu pantauan`;
    el('kPoor').textContent = fmtNum(cnt['4 - Poor'] || 0);
    el('kPoorSub').textContent = `${pct(cnt['4 - Poor'] || 0)} prioritas korektif`;
    el('kVp').textContent = fmtNum(cnt['5 - Critical'] || 0);
    el('kVpSub').textContent = `${pct(cnt['5 - Critical'] || 0)} tindak lanjut segera`;
    el('kWorst').textContent = fmtNum(worst);
    el('kWorstSub').textContent = `${pct(worst)} tren menurun`;
  }

  function renderCharts() {
    // Basis grafik AHI: tetap ikuti filter MTU, ULTG, GI, Tren & Pencarian,
    // tetapi JANGAN menghilangkan kelas AHI lain (Very Good, Good, Fair, Poor, Critical)
    // saat pengguna sedang memfilter satu kelas AHI atau Prioritas P0-P4.
    const q = state.search.trim().toLowerCase();
    const chartBase = ALL.filter(a => {
      if (state.mtu && a.mtu !== state.mtu) return false;
      if (state.ultg && a.ultg !== state.ultg) return false;
      if (state.gi && a.gi !== state.gi) return false;
      if (state.bay && a.bay !== state.bay) return false;
      if (state.trend && a.tr !== state.trend) return false;
      if (q) {
        const hay = `${a.mtu} ${a.ultg} ${a.gi} ${a.bay} ${a.pen} ${a.trig} ${a.ahi} ${a.prio || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    // 1. Donut AHI (selalu tampilkan Very Good, Good, Fair, Poor, Critical, Belum Dinilai)
    const ahiCounts = AHI_ORDER.map(k => chartBase.filter(a => a.ahi === k).length);
    if (charts.donut) charts.donut.destroy();
    charts.donut = new Chart(el('chartAhiDonut'), {
      type: 'doughnut',
      data: {
        labels: AHI_ORDER,
        datasets: [{
          data: ahiCounts,
          backgroundColor: AHI_ORDER.map(k => AHI_COLORS[k]),
          borderWidth: 2,
          borderColor: '#fff',
          offset: AHI_ORDER.map(k => state.ahi === k ? 10 : 0)
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false, cutout: '56%',
        onClick: (evt, elems) => {
          if (!elems.length) return;
          const picked = AHI_ORDER[elems[0].index];
          state.ahi = (state.ahi === picked) ? '' : picked;
          state.prio = '';
          el('fAhi').value = state.ahi;
          if (el('fPrio')) el('fPrio').value = '';
          state.page = 1;
          applyFilters();
        },
        plugins: {
          legend: { position: 'right', labels: { boxWidth: 12, font: { size: 11 } } },
          tooltip: {
            callbacks: {
              label: ctx => {
                const v = ctx.raw;
                const p = chartBase.length ? ((v / chartBase.length) * 100).toFixed(1) : 0;
                return ` ${ctx.label}: ${fmtNum(v)} (${p}%) — klik untuk filter`;
              }
            }
          }
        }
      }
    });

    // 2. Stacked Bar AHI per MTU (selalu tampilkan seluruh 5 kelas AHI + Belum Dinilai)
    const mtuDatasets = AHI_ORDER.map(k => ({
      label: k,
      backgroundColor: AHI_COLORS[k],
      data: MTUS.map(m => chartBase.filter(a => a.mtu === m && a.ahi === k).length)
    }));
    if (charts.mtu) charts.mtu.destroy();
    charts.mtu = new Chart(el('chartMtuStack'), {
      type: 'bar',
      data: { labels: MTUS, datasets: mtuDatasets },
      options: {
        responsive: true, maintainAspectRatio: false,
        onClick: (evt, elems) => {
          if (!elems.length) return;
          const picked = AHI_ORDER[elems[0].datasetIndex];
          state.ahi = (state.ahi === picked) ? '' : picked;
          state.prio = '';
          el('fAhi').value = state.ahi;
          if (el('fPrio')) el('fPrio').value = '';
          state.page = 1;
          applyFilters();
        },
        scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true } },
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } } }
      }
    });

    // 3. Top 10 GI with Most Critical + Poor
    const giMap = {};
    filtered.forEach(a => {
      if (a.ahi === '5 - Critical' || a.ahi === '4 - Poor') {
        if (!giMap[a.gi]) giMap[a.gi] = { vp: 0, p: 0 };
        if (a.ahi === '5 - Critical') giMap[a.gi].vp++; else giMap[a.gi].p++;
      }
    });
    const topGi = Object.entries(giMap).sort((a, b) => (b[1].vp + b[1].p) - (a[1].vp + a[1].p)).slice(0, 10);
    if (charts.gi) charts.gi.destroy();
    charts.gi = new Chart(el('chartTopGi'), {
      type: 'bar',
      data: {
        labels: topGi.map(x => x[0].replace(/^GI\s+/i, '')),
        datasets: [
          { label: '5 - Critical', data: topGi.map(x => x[1].vp), backgroundColor: '#ef4444' },
          { label: '4 - Poor', data: topGi.map(x => x[1].p), backgroundColor: '#f97316' }
        ]
      },
      options: {
        indexAxis: 'y', responsive: true, maintainAspectRatio: false,
        scales: { x: { stacked: true, beginAtZero: true }, y: { stacked: true, ticks: { font: { size: 10.5 } } } },
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 11 } } } }
      }
    });

    // 4. Trend Bar
    const trLabels = ['MEMBURUK', 'STABIL', 'MEMBAIK', 'Belum Ada Tren'];
    const trKeys = ['MEMBURUK', 'STABIL', 'MEMBAIK', '-'];
    const trCounts = trKeys.map(k => filtered.filter(a => a.tr === k).length);
    if (charts.trend) charts.trend.destroy();
    charts.trend = new Chart(el('chartTrendBar'), {
      type: 'bar',
      data: {
        labels: trLabels,
        datasets: [{
          label: 'Jumlah Aset',
          data: trCounts,
          backgroundColor: ['#e11d48', '#0284c7', '#16a34a', '#94a3b8'],
          borderRadius: 6
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        scales: { y: { beginAtZero: true } },
        plugins: { legend: { display: false } }
      }
    });

    // 5. Grafik Health Index (HI / AHI) per Jenis MTU (6 Card: TRAFO, PMT, CT, CVT-PT, PMS, LA)
    renderHiPerMtuCharts();
  }

  function renderHiPerMtuCharts() {
    const grid = el('hiPerMtuGrid');
    if (!grid) return;
    Object.values(charts.perMtuHi || {}).forEach(c => { if (c) c.destroy(); });
    charts.perMtuHi = {};

    const q = state.search.trim().toLowerCase();
    const baseAllMtu = ALL.filter(a => {
      if (state.ultg && a.ultg !== state.ultg) return false;
      if (state.gi && a.gi !== state.gi) return false;
      if (state.bay && a.bay !== state.bay) return false;
      if (state.trend && a.tr !== state.trend) return false;
      if (q) {
        const hay = `${a.mtu} ${a.ultg} ${a.gi} ${a.bay} ${a.pen} ${a.trig} ${a.ahi} ${a.prio || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const HI_SCORE_MAP = {
      '1 - Very Good': 100,
      '2 - Good': 80,
      '3 - Fair': 60,
      '4 - Poor': 40,
      '5 - Critical': 20
    };
    const SHORT_PILLS = [
      { key: '1 - Very Good', lbl: 'VG',   bg: '#d1fae5', fg: '#065f46' },
      { key: '2 - Good',      lbl: 'Good', bg: '#ecfccb', fg: '#3f6212' },
      { key: '3 - Fair',      lbl: 'Fair', bg: '#fef9c3', fg: '#854d0e' },
      { key: '4 - Poor',      lbl: 'Poor', bg: '#ffedd5', fg: '#9a3412' },
      { key: '5 - Critical',  lbl: 'Crit', bg: '#fee2e2', fg: '#991b1b' },
      { key: 'Belum Dinilai', lbl: 'BD',   bg: '#f1f5f9', fg: '#475569' }
    ];

    const shownMtus = state.mtu ? MTUS.filter(m => m === state.mtu) : MTUS;
    grid.style.gridTemplateColumns = state.mtu ? 'minmax(0, 520px)' : '';
    const secLbl = grid.previousElementSibling?.querySelector('.section-lbl');
    if (secLbl) {
      secLbl.textContent = state.mtu
        ? `Grafik Health Index (HI / AHI) — Khusus ${state.mtu}`
        : 'Grafik Health Index (HI / AHI) per Jenis MTU (TRAFO, PMT, CT, CVT-PT, PMS, LA, REAKTOR, KAPASITOR)';
    }

    grid.innerHTML = shownMtus.map(m => {
      const rows = baseAllMtu.filter(a => a.mtu === m);
      const cnt = {};
      let sumHi = 0, tested = 0;
      rows.forEach(a => {
        cnt[a.ahi] = (cnt[a.ahi] || 0) + 1;
        if (HI_SCORE_MAP[a.ahi] != null) { sumHi += HI_SCORE_MAP[a.ahi]; tested++; }
      });
      const avgHi = tested ? (sumHi / tested) : 0;
      const hiCls = !tested ? 'hi-score-fair' : avgHi >= 75 ? 'hi-score-good' : avgHi >= 60 ? 'hi-score-fair' : 'hi-score-bad';
      const hiText = tested ? `HI ${avgHi.toFixed(1)}% • ${fmtNum(rows.length)} unit` : `${fmtNum(rows.length)} unit`;
      const safeId = m.replace(/[^a-zA-Z0-9]/g, '_');
      const pillsHtml = SHORT_PILLS.map(p => {
        const c = cnt[p.key] || 0;
        if (!c) return '';
        return `<span class="hi-mini-pill" data-mtu="${esc(m)}" data-ahi="${esc(p.key)}" style="background:${p.bg};color:${p.fg}" title="Filter ${esc(m)} • ${esc(p.key)}">${p.lbl}: ${fmtNum(c)}</span>`;
      }).join('');
      return `
        <div class="hi-mtu-card ${state.mtu === m ? 'is-active' : ''}">
          <div class="hi-mtu-head">
            <div class="hi-mtu-title" data-pick-mtu="${esc(m)}" title="Klik untuk filter ${esc(m)}">HI ${esc(m)}</div>
            <span class="hi-mtu-score ${hiCls}">${hiText}</span>
          </div>
          <div class="hi-mtu-wrap"><canvas id="chartHiMtu_${safeId}"></canvas></div>
          <div class="hi-mtu-pills">${pillsHtml || '<span style="color:#94a3b8">Tidak ada data</span>'}</div>
        </div>
      `;
    }).join('');

    grid.querySelectorAll('[data-pick-mtu]').forEach(t => {
      t.addEventListener('click', () => {
        const m = t.dataset.pickMtu;
        state.mtu = (state.mtu === m) ? '' : m;
        state.page = 1;
        buildMtuTabs();
        updateBayDropdown();
        applyFilters();
      });
    });
    grid.querySelectorAll('.hi-mini-pill').forEach(p => {
      p.addEventListener('click', () => {
        const same = (state.mtu === p.dataset.mtu && state.ahi === p.dataset.ahi);
        state.mtu = p.dataset.mtu;
        state.ahi = same ? '' : p.dataset.ahi;
        state.prio = '';
        el('fAhi').value = state.ahi;
        if (el('fPrio')) el('fPrio').value = '';
        state.page = 1;
        buildMtuTabs();
        updateBayDropdown();
        applyFilters();
      });
    });

    shownMtus.forEach(m => {
      const safeId = m.replace(/[^a-zA-Z0-9]/g, '_');
      const canvas = el(`chartHiMtu_${safeId}`);
      if (!canvas) return;
      const rows = baseAllMtu.filter(a => a.mtu === m);
      const counts = AHI_ORDER.map(k => rows.filter(a => a.ahi === k).length);
      charts.perMtuHi[m] = new Chart(canvas, {
        type: 'doughnut',
        data: {
          labels: AHI_ORDER,
          datasets: [{
            data: counts,
            backgroundColor: AHI_ORDER.map(k => AHI_COLORS[k]),
            borderWidth: 2,
            borderColor: '#fff',
            offset: AHI_ORDER.map(k => (state.mtu === m && state.ahi === k) ? 8 : 0)
          }]
        },
        options: {
          responsive: true, maintainAspectRatio: false, cutout: '54%',
          onClick: (evt, elems) => {
            if (!elems.length) return;
            const picked = AHI_ORDER[elems[0].index];
            const same = (state.mtu === m && state.ahi === picked);
            state.mtu = m;
            state.ahi = same ? '' : picked;
            state.prio = '';
            el('fAhi').value = state.ahi;
            if (el('fPrio')) el('fPrio').value = '';
            state.page = 1;
            buildMtuTabs();
            updateBayDropdown();
            applyFilters();
          },
          plugins: {
            legend: { position: 'right', labels: { boxWidth: 10, font: { size: 10 }, padding: 6 } },
            tooltip: {
              callbacks: {
                label: ctx => {
                  const v = ctx.raw;
                  const pct = rows.length ? ((v / rows.length) * 100).toFixed(1) : '0.0';
                  return ` ${ctx.label}: ${fmtNum(v)} (${pct}%)`;
                }
              }
            }
          }
        }
      });
    });
  }

  function renderTable() {
    const totalPages = Math.max(1, Math.ceil(filtered.length / state.pageSize));
    if (state.page > totalPages) state.page = totalPages;
    const start = (state.page - 1) * state.pageSize;
    const slice = filtered.slice(start, start + state.pageSize);

    el('rowCountInfo').textContent = `Menampilkan ${fmtNum(slice.length)} dari ${fmtNum(filtered.length)} aset`;
    el('pageInfo').textContent = `Halaman ${state.page} / ${totalPages}`;
    el('btnPrev').disabled = state.page <= 1;
    el('btnNext').disabled = state.page >= totalPages;

    const strip = el('prioStrip');
    if (strip) {
      const baseForStrip = ALL.filter(a => {
        if (state.mtu && a.mtu !== state.mtu) return false;
        if (state.ultg && a.ultg !== state.ultg) return false;
        if (state.gi && a.gi !== state.gi) return false;
        if (state.ahi && a.ahi !== state.ahi) return false;
        if (state.trend && a.tr !== state.trend) return false;
        return true;
      });
      const pDefs = [
        { k: 'P0 - Diganti Segera',       lbl: 'P0 Diganti Segera', bg: '#fee2e2', fg: '#b91c1c', bd: '#fca5a5' },
        { k: 'P1 - Maks 1 Tahun',         lbl: 'P1 Maks 1 Thn',     bg: '#ffedd5', fg: '#c2410c', bd: '#fdba74' },
        { k: 'P2 - Obsolete / Perhatian', lbl: 'P2 Obsolete/Fair',  bg: '#fef9c3', fg: '#a16207', bd: '#fde047' },
        { k: 'P3 - Proyeksi / Pantau',    lbl: 'P3 Proyeksi/Pantau',bg: '#e0f2fe', fg: '#0369a1', bd: '#7dd3fc' },
        { k: 'P4 - Normal / Rutin',       lbl: 'P4 Normal/Rutin',   bg: '#dcfce7', fg: '#15803d', bd: '#86efac' }
      ];
      strip.innerHTML = '<span style="font-size:12px;font-weight:700;color:#334155">Filter Cepat Prioritas:</span>' +
        pDefs.map(d => {
          const c = baseForStrip.filter(a => a.prio === d.k).length;
          const act = state.prio === d.k;
          return `<button type="button" class="prio-chip" data-prio="${d.k}" style="cursor:pointer;display:inline-flex;align-items:center;gap:6px;padding:5px 11px;border-radius:999px;font-size:11.5px;font-weight:700;background:${d.bg};color:${d.fg};border:${act ? '2px solid #0f2942' : '1px solid ' + d.bd};box-shadow:${act ? '0 0 0 2px rgba(0,162,185,0.35)' : 'none'}">${d.lbl} <span style="background:rgba(255,255,255,0.75);padding:1px 7px;border-radius:999px">${fmtNum(c)}</span></button>`;
        }).join('') +
        (state.prio ? `<button type="button" class="prio-chip" data-prio="" style="cursor:pointer;padding:5px 10px;border-radius:999px;font-size:11.5px;font-weight:600;background:#f1f5f9;color:#334155;border:1px solid #cbd5e1">Tampilkan Semua &times;</button>` : '');
      strip.querySelectorAll('.prio-chip').forEach(btn => {
        btn.addEventListener('click', () => {
          const val = btn.dataset.prio;
          state.prio = (state.prio === val) ? '' : val;
          if (el('fPrio')) el('fPrio').value = state.prio;
          state.page = 1;
          applyFilters();
        });
      });
    }

    const tbody = el('assetTbody');
    if (slice.length === 0) {
      tbody.innerHTML = `<tr><td colspan="14" style="text-align:center;padding:28px;color:#64748b">Tidak ada aset yang cocok dengan filter.</td></tr>`;
      return;
    }

    function fmtCvtShortVal(name, rawVal) {
      const n = Number(String(rawVal).replace(',', '.'));
      if (!Number.isFinite(n)) return esc(rawVal);
      if (name.toLowerCase().includes('isolasi')) return n.toLocaleString('id-ID') + ' MΩ';
      return n + '%';
    }
    function evalCvtParamLvl(name, rawVal, teg) {
      if (rawVal === null || rawVal === undefined || rawVal === '' || rawVal === '-') return 0;
      const n = Number(String(rawVal).replace(',', '.'));
      if (!Number.isFinite(n)) return 0;
      const kvM = String(teg || '').match(/(\d+)/);
      const kv = kvM ? Number(kvM[1]) : 150;
      const nm = String(name || '').toLowerCase();
      if (nm.includes('rasio')) return Math.abs(n) >= 1.2 ? 4 : 2;
      if (nm.includes('isolasi')) { const r = kv > 0 ? n / kv : n; return r <= 2 ? 5 : r <= 5 ? 4 : r <= 10 ? 3 : 2; }
      if (nm.includes('kapasitansi')) return (n > 10 || n < -5) ? 5 : 2;
      if (nm.includes('tan delta')) return n >= 1.0 ? 5 : n > 0.5 ? 2 : 1;
      return 0;
    }
    function renderTrigCell(a) {
      if (a.mtu !== 'CVT-PT' || !Array.isArray(a.m)) return esc(a.trig);
      const shortLabels = {
        'Error Rasio (%)': 'Rasio',
        'Isolasi P-G (MΩ)': 'Iso P-G',
        'Isolasi P-S (MΩ)': 'Iso P-S',
        'Dev Kapasitansi (%)': 'Cap',
        'Tan Delta (%)': 'Tanδ'
      };
      const chips = [];
      a.m.forEach(m => {
        if (m.p1 === null || m.p1 === undefined || m.p1 === '' || m.p1 === '-') return;
        const lvl = evalCvtParamLvl(m.n, m.p1, a.teg);
        const lbl = shortLabels[m.n] || m.n;
        const valStr = fmtCvtShortVal(m.n, m.p1);
        if (lvl >= 4) {
          chips.push(`<span style="display:inline-block;margin:1px 3px 1px 0;padding:1px 6px;border-radius:6px;font-size:11px;font-weight:700;background:#fee2e2;color:#b91c1c;border:1px solid #fca5a5" title="Tidak sesuai standar (pengingat)">&#9888; ${esc(lbl)}: ${valStr}</span>`);
        } else {
          chips.push(`<span style="display:inline-block;margin:1px 3px 1px 0;padding:1px 6px;border-radius:6px;font-size:11px;background:#f8fafc;color:#334155;border:1px solid #e2e8f0">${esc(lbl)}: ${valStr}</span>`);
        }
      });
      if (!chips.length) return esc(a.trig || '-');
      return chips.join('');
    }

    tbody.innerHTML = slice.map((a, idx) => `
      <tr data-id="${a.id}">
        <td>${start + idx + 1}</td>
        <td><span class="pill pill-mtu">${esc(a.mtu)}</span></td>
        <td>${prioPill(a.prio)}</td>
        <td>${esc(a.ultg)}</td>
        <td><strong>${esc(a.gi)}</strong></td>
        <td>${esc(a.bay)}</td>
        <td>${esc(a.pen)}</td>
        <td>${esc(a.ph)}</td>
        <td>${esc(a.teg)}</td>
        <td style="white-space:nowrap">${esc(a.d1)}</td>
        <td>${ahiPill(a.ahi)}</td>
        <td>${trendPill(a.tr)}</td>
        <td class="col-wrap">${renderTrigCell(a)}</td>
        <td class="col-wrap">${esc(a.rec)}</td>
      </tr>
    `).join('');

    tbody.querySelectorAll('tr[data-id]').forEach(tr => {
      tr.addEventListener('click', () => {
        const asset = ALL.find(x => x.id === Number(tr.dataset.id));
        if (asset) openModal(asset);
      });
    });
  }

  let currentModalAsset = null;
  function openModal(a) {
    currentModalAsset = a;
    el('mBadges').innerHTML = `<span class="pill pill-mtu">${esc(a.mtu)}</span> ${prioPill(a.prio)} ${ahiPill(a.ahi)} ${trendPill(a.tr)}`;
    el('mTitle').textContent = `${a.gi} — ${a.bay}`;
    const tegDisp = /kv/i.test(String(a.teg || '')) ? a.teg : `${a.teg} kV`;
    el('mSubtitle').textContent = `${a.ultg} • Penempatan: ${a.pen} • Fasa: ${a.ph} • Tegangan: ${tegDisp}`;

    el('mInfoGrid').innerHTML = `
      <div class="info-item"><div class="lbl">Prioritas (P0–P4)</div><div class="val">${esc(a.prio || 'Belum Dinilai')}</div></div>
      <div class="info-item"><div class="lbl">AHI Power Inspect</div><div class="val">${esc(a.ahip)}</div></div>
      <div class="info-item"><div class="lbl">Klasifikasi AHI (Uji)</div><div class="val">${esc(a.ahi)}</div></div>
      <div class="info-item"><div class="lbl">Tanggal Uji Terakhir</div><div class="val">${esc(a.d1)}</div></div>
    `;

    el('thP3').textContent = `P3 (${a.d3})`;
    el('thP2').textContent = `P2 (${a.d2})`;
    el('thP1').textContent = `P1 (${a.d1})`;

    function evalMtuParamLevel(mtu, name, rawVal, teg, bay) {
      if (rawVal === null || rawVal === undefined || rawVal === '' || rawVal === '-') return 0;
      const n = Number(String(rawVal).replace(',', '.'));
      if (!Number.isFinite(n)) return 0;
      const kvM = String(teg || '').match(/(\d+)/);
      const kv = kvM ? Number(kvM[1]) : 150;
      const isReaktor = /REAKTOR|REACTOR/i.test(String(bay || ''));
      const nm = String(name || '').toLowerCase();

      if (mtu === 'TRAFO' || mtu === 'REAKTOR') {
        if (nm.includes('isolasi')) { const r = kv > 0 ? n / kv : n; return r < 1 ? 5 : r <= 5 ? 4 : r <= 10 ? 3 : 2; }
        if (nm.includes('pi min') || nm === 'pi') { return n < 1.11 ? 5 : n <= 1.25 ? 4 : n <= 1.5 ? 3 : n <= 2.0 ? 2 : 1; }
        if (nm.includes('bushing')) { return n > 0.7 ? 5 : n > 0.5 ? 4 : n > 0.4 ? 3 : 1; }
        if (nm.includes('tan delta')) {
          return isReaktor ? (n > 1 ? 5 : n > 0.5 ? 3 : 1) : (n > 2 ? 5 : n > 1.5 ? 4 : n > 1 ? 3 : n >= 0.5 ? 2 : 1);
        }
        if (nm.includes('furan') || nm.includes('2-fal')) {
          return n > 2500 ? 5 : n > 1000 ? 4 : n > 250 ? 3 : n >= 100 ? 2 : 1;
        }
        if (nm.includes('bdv') && nm.includes('oltc')) {
          // Norm AHI Power Inspect: Tegangan Tembus OLTC >= 30 kV = 2 - Good; 0 - < 30 kV = 5 - Critical
          return n < 30 ? 5 : 2;
        }
        if (nm.includes('air') && nm.includes('oltc')) {
          return n > 40 ? 4 : n >= 30 ? 3 : n >= 20 ? 2 : 1;
        }
        if (nm.includes('counter') && nm.includes('oltc')) { return 0; }
        if (nm.includes('bdv')) {
          if (kv < 72.5) return n < 30 ? 5 : n <= 40 ? 3 : n <= 55 ? 2 : 1;
          if (kv <= 170) return n < 40 ? 5 : n <= 50 ? 3 : n <= 60 ? 2 : 1;
          return n < 50 ? 5 : n <= 60 ? 3 : 1;
        }
        if (nm.includes('kadar air')) {
          if (kv < 72.5) return n > 40 ? 5 : n >= 30 ? 3 : n > 20 ? 2 : 1;
          if (kv <= 170) return n > 30 ? 5 : n >= 20 ? 3 : n > 10 ? 2 : 1;
          return n > 20 ? 5 : n >= 15 ? 3 : n > 10 ? 2 : 1;
        }
        if (nm.includes('warna')) { return n > 4.0 ? 5 : n > 2.5 ? 4 : n > 1.0 ? 3 : n > 0.5 ? 2 : 1; }
        if (nm.includes('asam') || nm.includes('acidity')) {
          if (kv < 72.5) return n > 0.3 ? 5 : n >= 0.15 ? 3 : n > 0.03 ? 2 : 1;
          if (kv <= 170) return n > 0.2 ? 5 : n >= 0.1 ? 3 : n > 0.03 ? 2 : 1;
          return n > 0.15 ? 5 : n >= 0.1 ? 3 : n > 0.03 ? 2 : 1;
        }
        if (nm.includes('ift')) {
          return n < 20 ? 5 : n <= 25 ? 3 : n <= 35 ? 2 : 1;
        }
        if (nm.includes('tdcg')) { return n > 4630 ? 5 : n > 1920 ? 4 : n > 720 ? 3 : 1; }
        if (nm.includes('c2h2')) { return n > 35 ? 5 : n >= 11 ? 4 : n >= 1 ? 3 : n > 0 ? 2 : 1; }
        if (nm.includes('c2h4')) { return n > 250 ? 5 : n > 200 ? 4 : n > 100 ? 3 : n > 50 ? 2 : 1; }
        if (nm.includes('c2h6')) { return n > 500 ? 5 : n > 200 ? 4 : n > 100 ? 3 : n >= 65 ? 2 : 1; }
        if (nm.includes('ch4'))  { return n > 1500 ? 5 : n > 1200 ? 4 : n > 400 ? 3 : n > 120 ? 2 : 1; }
        if (/\bh2\b/.test(nm))   { return n > 1800 ? 5 : n >= 700 ? 4 : n >= 100 ? 3 : n >= 30 ? 2 : 1; }
        if (nm.includes('co2'))  { return n > 17500 ? 5 : n > 10000 ? 4 : n > 4000 ? 3 : n >= 2500 ? 2 : 1; }
        if (/\bco\b/.test(nm))   { return n > 5000 ? 5 : n > 2500 ? 4 : n > 570 ? 3 : n > 350 ? 2 : 1; }
        if (nm.includes('rdc'))  { return Math.abs(n) > 5 ? 5 : Math.abs(n) > 2 ? 3 : 1; }
        if (nm.includes('rasio')) { return Math.abs(n) > 0.5 ? 5 : Math.abs(n) > 0.2 ? 3 : 1; }
      } else if (mtu === 'PMT') {
        if (nm.includes('opening')) {
          const opCrit = kv >= 275 ? 45 : kv >= 150 ? 55 : 70;
          const opPoor = kv >= 150 ? 40 : 50;
          return n > opCrit ? 5 : n > opPoor ? 4 : 2;
        }
        if (nm.includes('closing')) { return n > 110 ? 5 : 2; }
        if (nm.includes('serempak')) { return n > 4 ? 5 : 2; }
        if (nm.includes('isolasi')) { return n < 1000 ? 5 : n <= 2000 ? 4 : n <= 5000 ? 3 : n <= 10000 ? 2 : 1; }
        if (nm.includes('kontak')) { return n > 100 ? 5 : n > 80 ? 4 : n >= 40 ? 3 : 2; }
        if (nm.includes('purity')) { return n < 97 ? 5 : n < 98.5 ? 2 : 1; }
        if (nm.includes('so2')) { return n >= 12 ? 5 : 2; }
        if (nm.includes('dew point')) { return n >= -5 ? 5 : 2; }
        if (nm.includes('moisture')) { return n > 300 ? 5 : n > 150 ? 3 : 2; }
      } else if (mtu === 'CT') {
        if (nm.includes('rasio')) { return Math.abs(n) >= 1.2 ? 4 : 2; }
        if (nm.includes('p-s') || nm.includes('sekunder')) { return n < 500 ? 5 : n <= 1000 ? 3 : 2; }
        if (nm.includes('isolasi')) { const r = kv > 0 ? n / kv : n; return r < 1 ? 5 : r <= 5 ? 4 : r <= 10 ? 3 : 2; }
        if (nm.includes('kapasitansi')) {
          if (Math.abs(n) >= 60) return 0; // artefak salah input nameplate kapasitansi di form
          return Math.abs(n) > 10 ? 5 : Math.abs(n) > 5 ? 3 : 2;
        }
        if (nm.includes('tan delta')) {
          return n > 1.0 ? 5 : n >= 0.7 ? 4 : n > 0.5 ? 3 : 1;
        }
      } else if (mtu === 'CVT-PT') {
        if (nm.includes('rasio')) { return Math.abs(n) >= 1.2 ? 4 : 2; }
        if (nm.includes('isolasi')) { const r = kv > 0 ? n / kv : n; return r <= 2 ? 5 : r <= 5 ? 4 : r <= 10 ? 3 : 2; }
        if (nm.includes('kapasitansi')) {
          if (kv < 72.5 || Math.abs(n) >= 60) return 0; // PT induktif 70 kV tidak punya stack kapasitor; >=60% artefak 10x nameplate
          return (n > 10 || n < -5) ? 5 : 2;
        }
        if (nm.includes('tan delta')) {
          // 70 kV = PT Induktif (batas SKDIR 520 <= 2.5-3.0%); >=150 kV = CVT Kapasitif (batas < 1.0%)
          if (kv < 72.5) return n > 3.0 ? 5 : n > 2.5 ? 3 : n > 1.5 ? 2 : 1;
          return n >= 1.0 ? 5 : n > 0.7 ? 4 : n > 0.5 ? 3 : 1;
        }
      } else if (mtu === 'PMS') {
        if (nm.includes('isolasi')) {
          const lim = kv >= 500 ? 289 : kv >= 275 ? 159 : kv >= 150 ? 87 : 41;
          return n < lim ? 5 : n > 10000 ? 1 : 2;
        }
        if (nm.includes('kontak')) { return n > 200 ? 5 : n > 120 ? 4 : n > 100 ? 3 : n < 50 ? 1 : 2; }
        if (nm.includes('motor')) { return (n < 187 || n > 253) ? 3 : 2; }
      } else if (mtu === 'KAPASITOR') {
        if (nm.includes('isolasi')) { const r = kv > 0 ? n / kv : n; return r < 1 ? 5 : r <= 5 ? 4 : r <= 10 ? 3 : 2; }
        if (nm.includes('tan delta')) { return n > 1.0 ? 5 : n > 0.5 ? 3 : 1; }
        if (nm.includes('kapasitansi')) { return (n > 10 || n < -5) ? 5 : (n > 5 || n < -2) ? 2 : 1; }
        if (nm.includes('pentanahan')) { return n > 5 ? 5 : n > 1 ? 3 : 1; }
      } else if (mtu === 'LA') {
        if (nm.includes('isolasi') || nm.includes('tumpu')) { return n < 1000 ? 5 : 2; }
        if (nm.includes('lcm') || nm.includes('bocor')) {
          const cLim = kv >= 500 ? 250 : kv >= 275 ? 200 : kv >= 150 ? 150 : 100;
          const pLim = kv >= 500 ? 200 : kv >= 275 ? 160 : kv >= 150 ? 100 : 80;
          return n >= cLim ? 5 : n >= pLim ? 4 : 2;
        }
      }
      return 0;
    }

    function evalMtuParamCond(mtu, name, rawVal, teg, bay) {
      const lvl = evalMtuParamLevel(mtu, name, rawVal, teg, bay);
      const lbl = lvl === 5 ? '5 - Critical' : lvl === 4 ? '4 - Poor' : lvl === 3 ? '3 - Fair' : lvl === 2 ? '2 - Good' : lvl === 1 ? '1 - Very Good' : '';
      if (!lbl) return '-';
      const styles = {
        '5 - Critical':  'background:#fee2e2;color:#b91c1c;border:1px solid #fecaca',
        '4 - Poor':      'background:#ffedd5;color:#c2410c;border:1px solid #fed7aa',
        '3 - Fair':      'background:#fef9c3;color:#a16207;border:1px solid #fef08a',
        '2 - Good':      'background:#dcfce7;color:#15803d;border:1px solid #bbf7d0',
        '1 - Very Good': 'background:#e0f2fe;color:#0369a1;border:1px solid #bae6fd'
      };
      return `<span style="display:inline-block;padding:2px 7px;border-radius:999px;font-size:10.5px;font-weight:600;line-height:1.35;white-space:nowrap;${styles[lbl]}">${lbl}</span>`;
    }

    let worstIdx = 0, worstLvl = 0;
    if (a.mtu === 'CVT-PT') {
      worstIdx = Math.max(0, a.m.findIndex(m => String(m.n || '').toLowerCase().includes('isolasi')));
    } else {
      a.m.forEach((m, idx) => {
        const l1 = evalMtuParamLevel(a.mtu, m.n, m.p1, a.teg, a.bay);
        if (l1 > worstLvl) { worstLvl = l1; worstIdx = idx; }
      });
    }

    const isOilParam = name => /bdv|kadar air|warna minyak|kadar asam|acidity|\bift\b|tdcg|\bdga\b|furan|2-fal|oltc/i.test(String(name || ''));
    const hasSplitOil = (a.mtu === 'TRAFO' || a.mtu === 'REAKTOR') && a.oilTable && Array.isArray(a.oilTable.rows);
    const paramTitleEl = el('mParamTitle');
    if (paramTitleEl) paramTitleEl.textContent = hasSplitOil ? 'Pengujian Elektrik (HAR 2 Tahunan)' : 'Ringkasan Nilai Uji 3 Periode';

    const elecMetrics = hasSplitOil ? a.m.filter(m => !isOilParam(m.n)) : a.m;
    const valCls = lvl => lvl >= 4 ? ' style="color:#dc2626;font-weight:700"' : '';

    el('mParamTbody').innerHTML = elecMetrics.map(m => {
      const l3 = evalMtuParamLevel(a.mtu, m.n, m.p3, a.teg, a.bay);
      const l2 = evalMtuParamLevel(a.mtu, m.n, m.p2, a.teg, a.bay);
      const l1 = evalMtuParamLevel(a.mtu, m.n, m.p1, a.teg, a.bay);
      const rowBg = l1 >= 4 ? ' style="background:#fef2f2"' : '';
      return `
      <tr${rowBg}>
        <td><strong>${esc(m.n)}</strong></td>
        <td${valCls(l3)}>${esc(m.p3)}</td>
        <td>${evalMtuParamCond(a.mtu, m.n, m.p3, a.teg, a.bay)}</td>
        <td${valCls(l2)}>${esc(m.p2)}</td>
        <td>${evalMtuParamCond(a.mtu, m.n, m.p2, a.teg, a.bay)}</td>
        <td${valCls(l1)}><strong>${esc(m.p1)}</strong></td>
        <td>${evalMtuParamCond(a.mtu, m.n, m.p1, a.teg, a.bay)}</td>
      </tr>
    `;
    }).join('') + ((/Pemeriksaan level minyak/i.test(String(a.trig || '')) && String(a.ahi || '').startsWith('4'))
      ? `<tr style="background:#fef2f2"><td><strong>Inspeksi Visual (Power Inspect)</strong></td><td>-</td><td>-</td><td>-</td><td>-</td><td style="color:#dc2626;font-weight:700"><strong>Level Minyak &lt; Normal</strong></td><td><span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;background:#ffedd5;color:#c2410c;border:1px solid #fed7aa">4 - Poor</span></td></tr>`
      : '');

    const oilWrap = el('mOilTableWrap');
    if (oilWrap) {
      if (hasSplitOil) {
        const ot = a.oilTable;
        const dt = ot.dates || {};
        const showUu = !!ot.hasUu;
        const uuBadge = showUu
          ? ` <span style="display:inline-block;margin-left:6px;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:600;background:#e0f2fe;color:#0369a1;border:1px solid #bae6fd">Ada Uji Ulang (${esc(dt.uu || '2026')})</span>`
          : '';
        const uuTh = showUu
          ? `<th style="background:#e0f2fe;color:#0369a1">Uji Ulang (${esc(dt.uu || '2026')})</th><th style="background:#e0f2fe;color:#0369a1">Kondisi</th>`
          : '';
        const furanM = a.m.find(m => /furan|2-fal/i.test(String(m.n || '')));
        const oilRowsAll = furanM
          ? [...ot.rows, { n: furanM.n, v24: furanM.p3, v25: furanM.p2, v26: furanM.p1, vuu: '-' }]
          : ot.rows;
        const oilBodyHtml = oilRowsAll.map(r => {
          const l24 = evalMtuParamLevel(a.mtu, r.n, r.v24, a.teg, a.bay);
          const l25 = evalMtuParamLevel(a.mtu, r.n, r.v25, a.teg, a.bay);
          const l26 = evalMtuParamLevel(a.mtu, r.n, r.v26, a.teg, a.bay);
          const luu = showUu ? evalMtuParamLevel(a.mtu, r.n, r.vuu, a.teg, a.bay) : 0;
          const effLvl = (showUu && r.vuu !== '-' && r.vuu !== null && r.vuu !== undefined) ? luu : l26;
          const rowBg = effLvl >= 4 ? ' style="background:#fef2f2"' : '';
          const uuTd = showUu
            ? `<td${valCls(luu)} style="${luu >= 4 ? 'color:#dc2626;font-weight:700;' : ''}background:#f0f9ff"><strong>${esc(r.vuu)}</strong></td><td style="background:#f0f9ff">${evalMtuParamCond(a.mtu, r.n, r.vuu, a.teg, a.bay)}</td>`
            : '';
          return `
            <tr${rowBg}>
              <td><strong>${esc(r.n)}</strong></td>
              <td${valCls(l24)}>${esc(r.v24)}</td>
              <td>${evalMtuParamCond(a.mtu, r.n, r.v24, a.teg, a.bay)}</td>
              <td${valCls(l25)}>${esc(r.v25)}</td>
              <td>${evalMtuParamCond(a.mtu, r.n, r.v25, a.teg, a.bay)}</td>
              <td${valCls(l26)}><strong>${esc(r.v26)}</strong></td>
              <td>${evalMtuParamCond(a.mtu, r.n, r.v26, a.teg, a.bay)}</td>
              ${uuTd}
            </tr>
          `;
        }).join('');
        oilWrap.style.display = 'block';
        const fmtYrHdr = (yr, d) => (!d || String(d).trim() === yr) ? yr : `${yr} (${esc(d)})`;
        oilWrap.innerHTML = `
          <h4 style="margin-bottom:8px">Pengujian Minyak Tahunan (Karakteristik Minyak, DGA &amp; OLTC)${uuBadge}</h4>
          <div style="overflow-x:auto">
            <table class="mini-table">
              <thead>
                <tr>
                  <th>Parameter Uji</th>
                  <th>${fmtYrHdr('2024', dt.y24)}</th>
                  <th>Kondisi</th>
                  <th>${fmtYrHdr('2025', dt.y25)}</th>
                  <th>Kondisi</th>
                  <th>${fmtYrHdr('2026', dt.y26)}</th>
                  <th>Kondisi</th>
                  ${uuTh}
                </tr>
              </thead>
              <tbody>${oilBodyHtml}</tbody>
            </table>
          </div>
        `;
      } else {
        oilWrap.style.display = 'none';
        oilWrap.innerHTML = '';
      }
    }

    const cvtAlerts = a.mtu === 'CVT-PT'
      ? a.m.filter(m => !String(m.n || '').toLowerCase().includes('isolasi') && evalMtuParamLevel(a.mtu, m.n, m.p1, a.teg, a.bay) >= 4)
           .map(m => `${m.n}: ${m.p1}`)
      : [];
    const cvtAlertHtml = cvtAlerts.length
      ? `<div style="margin-top:8px;padding:7px 10px;border-radius:8px;background:#fee2e2;border:1px solid #fca5a5;color:#b91c1c;font-size:12px"><strong>&#9888; Pengingat Hasil Uji Tidak Sesuai Standar (Non-PI):</strong> ${esc(cvtAlerts.join(' • '))}</div>`
      : '';
    const cvtNote = a.mtu === 'CVT-PT'
      ? `${cvtAlertHtml}<div style="margin-top:6px;font-size:11.5px;color:#0369a1"><strong>Catatan PI CVT-PT:</strong> Perhitungan PI/AHI keseluruhan CVT-PT hanya berdasarkan <em>Tahanan Isolasi Primer (M&Omega;/kV)</em>. Nilai &amp; kondisi hasil uji Error Rasio, Deviasi Kapasitansi, dan Tan Delta tetap ditampilkan per parameter (merah jika di luar standar sebagai pengingat).</div>`
      : '';
    const oltcNote = (a.mtu === 'TRAFO' && a.oltcSt && a.oltcSt !== '-')
      ? `<div style="margin-top:6px"><strong>Status HI Minyak OLTC:</strong> ${esc(a.oltcSt)}${a.oltcRec && a.oltcRec !== '-' ? ' — ' + esc(a.oltcRec) : ''}</div>`
      : '';
    el('mRecBox').innerHTML = `
      <div><strong>Parameter Pemicu:</strong> ${esc(a.trig)}</div>
      <div style="margin-top:6px"><strong>Rekomendasi Tindak Lanjut:</strong> ${esc(a.rec)}</div>
      ${oltcNote}
      ${cvtNote}
    `;

    const parseIdNum = v => {
      if (v === '-' || v === '' || v === null || v === undefined) return null;
      if (typeof v === 'number') return isNaN(v) ? null : v;
      let s = String(v).trim();
      if (!s || s === '-') return null;
      if (s.includes(',') && s.includes('.')) s = s.replace(/\./g, '').replace(',', '.');
      else if (s.includes(',')) s = s.replace(',', '.');
      const n = Number(s);
      return isNaN(n) ? null : n;
    };
    const validMetrics = a.m.map((m, i) => ({
      m, i,
      l3: evalMtuParamLevel(a.mtu, m.n, m.p3, a.teg, a.bay),
      l2: evalMtuParamLevel(a.mtu, m.n, m.p2, a.teg, a.bay),
      l1: evalMtuParamLevel(a.mtu, m.n, m.p1, a.teg, a.bay)
    })).filter(x => parseIdNum(x.m.p3) !== null || parseIdNum(x.m.p2) !== null || parseIdNum(x.m.p1) !== null);

    // Group classification for TRAFO / REAKTOR
    const classifyGroup = name => {
      const nm = String(name || '').toLowerCase();
      if (nm.includes('oltc')) return 'OLTC';
      if (nm.includes('dga') || nm.includes('tdcg') || /\b(h2|ch4|co|co2|c2h4|c2h6|c2h2)\b/.test(nm)) return 'DGA';
      if (nm.includes('bdv') || nm.includes('kadar air') || nm.includes('warna') || nm.includes('asam') || nm.includes('ift')) return 'MINYAK';
      return 'LISTRIK';
    };

    const grpWrap = el('mGroupPills');
    const pillsWrap = el('mMetricPills');
    let curView = 'GRP:ALL';
    let curChartType = 'line';

    const grpDefs = (a.mtu === 'TRAFO' || a.mtu === 'REAKTOR')
      ? [
          { key: 'ALL',     label: `Semua (${validMetrics.length})`, items: validMetrics },
          { key: 'LISTRIK', label: `Listrik (${validMetrics.filter(x => classifyGroup(x.m.n) === 'LISTRIK').length})`, items: validMetrics.filter(x => classifyGroup(x.m.n) === 'LISTRIK') },
          { key: 'MINYAK',  label: `Minyak (${validMetrics.filter(x => classifyGroup(x.m.n) === 'MINYAK').length})`,   items: validMetrics.filter(x => classifyGroup(x.m.n) === 'MINYAK') },
          { key: 'DGA',     label: `DGA (${validMetrics.filter(x => classifyGroup(x.m.n) === 'DGA').length})`,         items: validMetrics.filter(x => classifyGroup(x.m.n) === 'DGA') },
          { key: 'OLTC',    label: `OLTC (${validMetrics.filter(x => classifyGroup(x.m.n) === 'OLTC').length})`,       items: validMetrics.filter(x => classifyGroup(x.m.n) === 'OLTC') }
        ].filter(g => g.items.length > 0)
      : [{ key: 'ALL', label: `Semua Gabungan (${validMetrics.length})`, items: validMetrics }];

    if (grpWrap) {
      grpWrap.innerHTML = grpDefs.map(g =>
        `<button class="metric-pill ${g.key === 'ALL' ? 'active' : ''}" data-grp="${g.key}" style="font-weight:700">${esc(g.label)}</button>`
      ).join('');
    }
    pillsWrap.innerHTML = a.m.map((m, i) => {
      const l1 = evalMtuParamLevel(a.mtu, m.n, m.p1, a.teg, a.bay);
      const dot = l1 === 5 ? ' <span style="color:#dc2626">●</span>' : l1 === 4 ? ' <span style="color:#ea580c">●</span>' : '';
      return `<button class="metric-pill" data-idx="${i}">${esc(m.n)}${dot}</button>`;
    }).join('');

    const syncChartTypeBtns = () => {
      const bL = el('btnChartLine'), bB = el('btnChartBar');
      if (bL) { bL.style.background = curChartType === 'line' ? '#0f2942' : '#f8fafc'; bL.style.color = curChartType === 'line' ? '#fff' : '#334155'; }
      if (bB) { bB.style.background = curChartType === 'bar'  ? '#0f2942' : '#f8fafc'; bB.style.color = curChartType === 'bar'  ? '#fff' : '#334155'; }
    };

    const renderModalChart = () => {
      syncChartTypeBtns();
      if (grpWrap) grpWrap.querySelectorAll('.metric-pill').forEach(x => x.classList.toggle('active', curView === 'GRP:' + x.dataset.grp));
      pillsWrap.querySelectorAll('.metric-pill').forEach(x => x.classList.toggle('active', curView === 'IDX:' + x.dataset.idx));
      if (curView.startsWith('GRP:')) {
        const gKey = curView.slice(4);
        const gObj = grpDefs.find(g => g.key === gKey) || grpDefs[0];
        drawCombinedDetailChart(a, gObj ? gObj.items : validMetrics, idx => { curView = 'IDX:' + idx; renderModalChart(); }, curChartType, gObj ? gObj.label : 'Semua');
      } else {
        const idx = Number(curView.slice(4));
        drawDetailChart(a, idx, curChartType, evalMtuParamLevel);
      }
    };

    if (grpWrap) {
      grpWrap.querySelectorAll('.metric-pill').forEach(btn => {
        btn.addEventListener('click', () => { curView = 'GRP:' + btn.dataset.grp; renderModalChart(); });
      });
    }
    pillsWrap.querySelectorAll('.metric-pill').forEach(btn => {
      btn.addEventListener('click', () => { curView = 'IDX:' + btn.dataset.idx; renderModalChart(); });
    });
    if (el('btnChartLine')) el('btnChartLine').onclick = () => { curChartType = 'line'; renderModalChart(); };
    if (el('btnChartBar'))  el('btnChartBar').onclick  = () => { curChartType = 'bar';  renderModalChart(); };

    el('assetModal').classList.remove('hidden');
    renderModalChart();
  }
  window.openMtuAssetModal = openModal;

  const MULTI_PALETTE = [
    '#0284c7', '#dc2626', '#16a34a', '#ea580c', '#7c3aed', '#0d9488',
    '#d97706', '#db2777', '#2563eb', '#65a30d', '#be123c', '#0891b2',
    '#4f46e5', '#b45309', '#059669', '#9333ea', '#e11d48', '#0369a1',
    '#ca8a04', '#15803d', '#c2410c', '#6d28d9'
  ];

  const LVL_COLORS = { 5: '#dc2626', 4: '#ea580c', 3: '#eab308', 2: '#16a34a', 1: '#0284c7', 0: '#0f2942' };

  function getParamThresholds(mtu, name, teg, bay) {
    const nm = String(name || '').toLowerCase();
    const kvM = String(teg || '').match(/(\d+)/);
    const kv = kvM ? Number(kvM[1]) : 150;
    const isReaktor = /reaktor|reactor/i.test(String(bay || '') + ' ' + String(mtu || ''));
    if (mtu === 'TRAFO' || mtu === 'REAKTOR') {
      if (nm.includes('bdv') && nm.includes('oltc')) return { crit: 30 };
      if (nm.includes('air') && nm.includes('oltc')) return { poor: 40 };
      if (nm.includes('bdv')) return kv < 72.5 ? { crit: 30 } : kv <= 170 ? { crit: 40 } : { crit: 50 };
      if (nm.includes('kadar air')) return kv < 72.5 ? { crit: 40 } : kv <= 170 ? { crit: 30 } : { crit: 20 };
      if (nm.includes('warna')) return { crit: 4.0, poor: 2.5 };
      if (nm.includes('asam') || nm.includes('acidity')) return kv < 72.5 ? { crit: 0.3 } : kv <= 170 ? { crit: 0.2 } : { crit: 0.15 };
      if (nm.includes('ift')) return { crit: 20 };
      if (nm.includes('pi min') || nm === 'pi') return { crit: 1.11, poor: 1.25 };
      if (nm.includes('bushing')) return { crit: 0.7, poor: 0.5 };
      if (nm.includes('tan delta')) return isReaktor ? { crit: 1.0 } : { crit: 2.0, poor: 1.5 };
      if (nm.includes('tdcg')) return { crit: 4630, poor: 1920 };
      if (nm.includes('h2'))   return { crit: 1800, poor: 700 };
      if (nm.includes('ch4'))  return { crit: 1500, poor: 1200 };
      if (nm.includes('co2'))  return { crit: 17500, poor: 10000 };
      if (nm.includes('co'))   return { crit: 5000, poor: 2500 };
      if (nm.includes('c2h4')) return { crit: 250, poor: 200 };
      if (nm.includes('c2h6')) return { crit: 500, poor: 200 };
      if (nm.includes('c2h2')) return { crit: 35, poor: 11 };
      if (nm.includes('rdc'))  return { crit: 5 };
      if (nm.includes('rasio')) return { crit: 0.5 };
    } else if (mtu === 'PMT') {
      if (nm.includes('opening')) return kv >= 275 ? { crit: 45, poor: 35 } : kv >= 150 ? { crit: 55, poor: 40 } : { crit: 70, poor: 50 };
      if (nm.includes('closing')) return { crit: 110 };
      if (nm.includes('serempak')) return { crit: 10, poor: 5 };
      if (nm.includes('kontak')) return { crit: 100, poor: 80 };
      if (nm.includes('purity')) return { crit: 97 };
      if (nm.includes('so2')) return { crit: 50 };
      if (nm.includes('moisture')) return { crit: 300 };
    } else if (mtu === 'CT' || mtu === 'CVT-PT') {
      if (nm.includes('rasio')) return { poor: 1.2 };
      if (nm.includes('tan delta')) return { crit: 1.0 };
    } else if (mtu === 'PMS') {
      if (nm.includes('kontak')) return { crit: 200, poor: 120 };
    } else if (mtu === 'LA') {
      if (nm.includes('lcm') || nm.includes('bocor')) return kv >= 500 ? { crit: 250, poor: 200 } : kv >= 275 ? { crit: 200, poor: 160 } : kv >= 150 ? { crit: 150, poor: 100 } : { crit: 100, poor: 80 };
    } else if (mtu === 'KAPASITOR') {
      if (nm.includes('tan delta')) return { crit: 1.0 };
      if (nm.includes('pentanahan')) return { crit: 5 };
    }
    return {};
  }

  function parseIdNumGlobal(v) {
    if (v === '-' || v === '' || v === null || v === undefined) return null;
    if (typeof v === 'number') return isNaN(v) ? null : v;
    let s = String(v).trim();
    if (!s || s === '-') return null;
    if (s.includes(',') && s.includes('.')) s = s.replace(/\./g, '').replace(',', '.');
    else if (s.includes(',')) s = s.replace(',', '.');
    const n = Number(s);
    return isNaN(n) ? null : n;
  }

  function drawCombinedDetailChart(a, validMetrics, onPickMetric, chartType = 'line', grpLabel = 'Semua') {
    if (charts.detail) { charts.detail.destroy(); charts.detail = null; }
    const hint = el('mChartHint');
    if (hint) {
      hint.innerHTML = `Grup <strong>${esc(grpLabel)}</strong> — skala relatif 0–100% (arahkan kursor untuk nilai asli). <strong>Klik tombol parameter atau garis/batang</strong> untuk melihat nilai asli + garis batas ambang Norm AHI 2024.`;
    }
    const isOltcGrp = /oltc/i.test(grpLabel);
    const labels = isOltcGrp ? ['2024', '2025', '2026 / Ulang'] : [`P3 (${a.d3 || '-'})`, `P2 (${a.d2 || '-'})`, `P1 (${a.d1 || '-'})`];

    const datasets = validMetrics.map((x, k) => {
      const rawPts = [parseIdNumGlobal(x.m.p3), parseIdNumGlobal(x.m.p2), parseIdNumGlobal(x.m.p1)];
      const vals = rawPts.filter(v => v !== null);
      const maxAbs = Math.max(...vals.map(v => Math.abs(v)), 0);
      const normPts = rawPts.map(v => v === null ? null : (maxAbs > 0 ? +((Math.abs(v) / maxAbs) * 100).toFixed(1) : 0));
      const col = x.l1 === 5 ? '#dc2626' : x.l1 === 4 ? '#ea580c' : MULTI_PALETTE[k % MULTI_PALETTE.length];
      return {
        label: x.m.n,
        data: normPts,
        _raw: rawPts,
        _midx: x.i,
        borderColor: col,
        backgroundColor: chartType === 'bar' ? col + 'cc' : col,
        borderWidth: x.l1 >= 4 ? 2.6 : 1.8,
        borderRadius: chartType === 'bar' ? 4 : 0,
        pointRadius: x.l1 >= 4 ? 4.5 : 3.5,
        pointHoverRadius: 6.5,
        fill: false,
        tension: 0.22,
        spanGaps: true
      };
    });

    charts.detail = new Chart(el('chartAssetDetail'), {
      type: chartType,
      data: { labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'nearest', intersect: false },
        onClick: (evt, elems) => {
          if (!elems || !elems.length) return;
          const ds = datasets[elems[0].datasetIndex];
          if (ds && ds._midx != null && onPickMetric) onPickMetric(ds._midx);
        },
        plugins: {
          legend: {
            display: true,
            position: 'bottom',
            labels: { boxWidth: 10, padding: 8, font: { size: 10.5 } }
          },
          tooltip: {
            callbacks: {
              label: ctx => {
                const rawVal = ctx.dataset._raw?.[ctx.dataIndex];
                return `${ctx.dataset.label}: ${rawVal != null ? rawVal.toLocaleString('id-ID') : '-'}`;
              }
            }
          }
        },
        scales: {
          y: {
            min: 0,
            max: 110,
            ticks: { callback: v => (v <= 100 ? v + '%' : ''), font: { size: 10 } },
            title: { display: true, text: 'Skala Relatif Tren (% thd Maks)', font: { size: 10.5 } }
          }
        }
      }
    });
  }

  function drawDetailChart(a, metricIdx, chartType = 'line', evalLvlFn) {
    const m = a.m[metricIdx];
    const pts = [parseIdNumGlobal(m.p3), parseIdNumGlobal(m.p2), parseIdNumGlobal(m.p1)];
    const lvls = evalLvlFn
      ? [evalLvlFn(a.mtu, m.n, m.p3, a.teg, a.bay), evalLvlFn(a.mtu, m.n, m.p2, a.teg, a.bay), evalLvlFn(a.mtu, m.n, m.p1, a.teg, a.bay)]
      : [0, 0, 0];
    const ptCols = lvls.map(l => LVL_COLORS[l] || '#0f2942');
    const labels = /oltc/i.test(String(m.n || '')) ? ['2024', '2025', '2026 / Ulang'] : [`P3 (${a.d3})`, `P2 (${a.d2})`, `P1 (${a.d1})`];
    const thr = getParamThresholds(a.mtu, m.n, a.teg, a.bay);
    const thrNotes = [];
    if (thr.poor != null) thrNotes.push(`<span style="color:#ea580c;font-weight:700">Batas Poor: ${thr.poor}</span>`);
    if (thr.crit != null) thrNotes.push(`<span style="color:#dc2626;font-weight:700">Batas Critical: ${thr.crit}</span>`);

    const hint = el('mChartHint');
    if (hint) {
      hint.innerHTML = `Nilai asli <strong>${esc(m.n)}</strong> (warna titik/batang mengikuti kondisi AHI tiap periode)${thrNotes.length ? ' &bull; ' + thrNotes.join(' &bull; ') : ''}.`;
    }

    const datasets = [{
      type: chartType,
      label: m.n,
      data: pts,
      borderColor: '#00a2b9',
      backgroundColor: chartType === 'bar' ? ptCols.map(c => c + 'cc') : 'rgba(0, 162, 185, 0.14)',
      borderWidth: chartType === 'bar' ? 1.5 : 3,
      borderRadius: chartType === 'bar' ? 6 : 0,
      pointRadius: 7,
      pointHoverRadius: 9,
      pointBackgroundColor: ptCols,
      pointBorderColor: '#ffffff',
      pointBorderWidth: 2,
      fill: chartType === 'line',
      tension: 0.25,
      spanGaps: true
    }];

    if (thr.poor != null) {
      datasets.push({
        type: 'line',
        label: `Batas Poor (${thr.poor})`,
        data: [thr.poor, thr.poor, thr.poor],
        _raw: true,
        borderColor: '#ea580c',
        borderWidth: 1.6,
        borderDash: [6, 4],
        pointRadius: 0,
        fill: false
      });
    }
    if (thr.crit != null) {
      datasets.push({
        type: 'line',
        label: `Batas Critical (${thr.crit})`,
        data: [thr.crit, thr.crit, thr.crit],
        _raw: true,
        borderColor: '#dc2626',
        borderWidth: 1.8,
        borderDash: [6, 4],
        pointRadius: 0,
        fill: false
      });
    }

    if (charts.detail) charts.detail.destroy();
    charts.detail = new Chart(el('chartAssetDetail'), {
      type: chartType,
      data: { labels, datasets },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: true, position: 'top' } },
        scales: { y: { beginAtZero: false } }
      }
    });
  }

  // Export PDF (Laporan Ringkasan + Tabel sesuai Filter Aktif)
  function exportPdf() {
    const nowStr = new Date().toLocaleString('id-ID', { dateStyle: 'long', timeStyle: 'short' });
    const fDesc = [
      state.mtu ? `MTU: ${state.mtu}` : 'Semua MTU',
      state.ultg ? `ULTG: ${state.ultg}` : '',
      state.gi ? `GI: ${state.gi}` : '',
      state.bay ? `Bay: ${state.bay}` : '',
      state.ahi ? `AHI: ${state.ahi}` : '',
      state.prio ? `Prioritas: ${state.prio}` : '',
      state.trend ? `Tren: ${state.trend}` : '',
      state.search ? `Cari: "${state.search}"` : ''
    ].filter(Boolean).join(' &bull; ');

    const cnt = k => filtered.filter(a => a.ahi === k).length;
    const badgeCss = a => a === '5 - Critical' ? 'background:#fee2e2;color:#b91c1c'
      : a === '4 - Poor' ? 'background:#ffedd5;color:#c2410c'
      : a === '3 - Fair' ? 'background:#fef9c3;color:#a16207'
      : a === '2 - Good' ? 'background:#dcfce7;color:#15803d'
      : a === '1 - Very Good' ? 'background:#e0f2fe;color:#0369a1'
      : 'background:#f1f5f9;color:#475569';

    const rowsHtml = filtered.map((a, i) => `
      <tr>
        <td style="text-align:center">${i + 1}</td>
        <td><strong>${esc(a.mtu)}</strong></td>
        <td>${esc(a.prio || '-')}</td>
        <td>${esc(a.ultg)}</td>
        <td><strong>${esc(a.gi)}</strong></td>
        <td>${esc(a.bay)}</td>
        <td style="text-align:center">${esc(a.ph)}</td>
        <td style="text-align:center">${esc(a.teg)}</td>
        <td style="white-space:nowrap">${esc(a.d1)}</td>
        <td style="text-align:center"><span class="pill" style="${badgeCss(a.ahi)}">${esc(a.ahi)}</span></td>
        <td style="text-align:center">${esc(a.tr)}</td>
        <td>${esc(a.trig)}</td>
        <td>${esc(a.rec)}</td>
      </tr>
    `).join('');

    const html = `<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8">
      <title>Laporan Trend &amp; AHI MTU — PT PLN (Persero) UPT Palembang</title>
      <style>
        @page { size: A4 landscape; margin: 10mm; }
        body { font-family: "Segoe UI", Arial, sans-serif; color: #0f172a; margin: 0; font-size: 9.5px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .hdr { background: #0f2942; color: #fff; padding: 12px 16px; border-radius: 8px; display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
        .hdr h1 { margin: 0; font-size: 15px; }
        .hdr .sub { font-size: 10px; opacity: .88; margin-top: 3px; }
        .kpis { display: grid; grid-template-columns: repeat(7, 1fr); gap: 6px; margin-bottom: 10px; }
        .kpi { border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px 8px; text-align: center; background: #f8fafc; }
        .kpi .l { font-size: 8.5px; color: #475569; font-weight: 700; text-transform: uppercase; }
        .kpi .v { font-size: 14px; font-weight: 800; margin-top: 2px; }
        table { width: 100%; border-collapse: collapse; }
        th, td { border: 1px solid #cbd5e1; padding: 4px 5px; vertical-align: top; text-align: left; }
        th { background: #0f2942; color: #fff; font-size: 9px; text-align: center; }
        tr:nth-child(even) { background: #f8fafc; }
        .pill { display: inline-block; padding: 1px 6px; border-radius: 999px; font-weight: 700; font-size: 8.5px; white-space: nowrap; }
        .no-print { text-align: right; margin-bottom: 8px; }
        .no-print button { background: #0f2942; color: #fff; border: none; padding: 7px 14px; border-radius: 6px; font-weight: 700; cursor: pointer; }
        @media print { .no-print { display: none; } }
      </style></head><body>
      <div class="no-print"><button onclick="window.print()">Cetak / Simpan PDF</button></div>
      <div class="hdr">
        <div>
          <h1>LAPORAN TREND PENGUJIAN &amp; HEALTH INDEX (AHI) MTU</h1>
          <div class="sub">PT PLN (PERSERO) UIP3B SUMATERA &bull; UPT PALEMBANG &bull; Filter: ${fDesc}</div>
        </div>
        <div style="text-align:right;font-size:9.5px"><div>Dicetak: ${esc(nowStr)}</div><div>Total: <strong>${fmtNum(filtered.length)} unit</strong></div></div>
      </div>
      <div class="kpis">
        <div class="kpi"><div class="l">Total Aset</div><div class="v">${fmtNum(filtered.length)}</div></div>
        <div class="kpi" style="border-top:3px solid #dc2626"><div class="l">5 - Critical</div><div class="v" style="color:#b91c1c">${fmtNum(cnt('5 - Critical'))}</div></div>
        <div class="kpi" style="border-top:3px solid #f97316"><div class="l">4 - Poor</div><div class="v" style="color:#c2410c">${fmtNum(cnt('4 - Poor'))}</div></div>
        <div class="kpi" style="border-top:3px solid #eab308"><div class="l">3 - Fair</div><div class="v" style="color:#a16207">${fmtNum(cnt('3 - Fair'))}</div></div>
        <div class="kpi" style="border-top:3px solid #84cc16"><div class="l">2 - Good</div><div class="v" style="color:#15803d">${fmtNum(cnt('2 - Good'))}</div></div>
        <div class="kpi" style="border-top:3px solid #10b981"><div class="l">1 - Very Good</div><div class="v" style="color:#0369a1">${fmtNum(cnt('1 - Very Good'))}</div></div>
        <div class="kpi"><div class="l">Belum Dinilai</div><div class="v" style="color:#64748b">${fmtNum(cnt('Belum Dinilai'))}</div></div>
      </div>
      <table>
        <thead><tr>
          <th style="width:24px">#</th><th>MTU</th><th>Prioritas</th><th>ULTG</th><th>Gardu Induk</th><th>Bay</th>
          <th>Fasa</th><th>Teg</th><th>Tgl Uji P1</th><th>AHI</th><th>Tren</th><th>Parameter Pemicu</th><th>Rekomendasi</th>
        </tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 350); };</script>
    </body></html>`;
    const w = window.open('', '_blank');
    if (!w) { alert('Mohon izinkan pop-up pada browser untuk mengunduh PDF.'); return; }
    w.document.open(); w.document.write(html); w.document.close();
  }

  // Export PDF Detail per Aset (Pure vector jsPDF + autoTable + Chart PNG — 100% pasti terisi & tajam)
  function exportModalAssetPdf() {
    const a = currentModalAsset;
    if (!a) return;
    const nowStr = new Date().toLocaleString('id-ID', { dateStyle: 'long', timeStyle: 'short' });
    const safeName = `Hasil_Uji_${a.mtu}_${a.gi}_${a.bay}`.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 80) + '.pdf';

    if (window.jspdf && window.jspdf.jsPDF) {
      const { jsPDF } = window.jspdf;
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pageW = doc.internal.pageSize.getWidth();
      const margin = 12;
      const contentW = pageW - margin * 2;

      // 1. Header Banner
      doc.setFillColor(15, 41, 66);
      doc.roundedRect(margin, 10, contentW, 24, 2.5, 2.5, 'F');
      doc.setTextColor(220, 232, 245);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.text(`PT PLN (PERSERO) UIP3B SUMATERA  |  UPT PALEMBANG  |  LAPORAN HASIL UJI 3 PERIODE (${a.mtu})`, margin + 4, 15.5);
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(12.5);
      doc.text(`${a.gi} - ${a.bay}`, margin + 4, 22);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(215, 228, 240);
      const tegPdf = /kv/i.test(String(a.teg || '')) ? a.teg : `${a.teg || '-'} kV`;
      doc.text(`${a.ultg}  |  Fasa: ${a.ph || '-'}  |  Tegangan: ${tegPdf}  |  Dicetak: ${nowStr}`, margin + 4, 28.5);

      // 2. 4 Info Boxes
      let y = 38;
      const boxW = (contentW - 9) / 4;
      const infos = [
        ['PRIORITAS (P0-P4)', String(a.prio || '-')],
        ['AHI POWER INSPECT', String(a.ahip || '-')],
        ['KLASIFIKASI AHI (UJI)', String(a.ahi || '-')],
        ['TGL UJI TERAKHIR (P1)', `${a.d1 || '-'} (${a.tr || '-'})`]
      ];
      infos.forEach((it, idx) => {
        const bx = margin + idx * (boxW + 3);
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(203, 213, 225);
        doc.roundedRect(bx, y, boxW, 13, 1.5, 1.5, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.8);
        doc.setTextColor(100, 116, 139);
        doc.text(it[0], bx + 2.5, y + 4.5);
        doc.setFontSize(8.5);
        doc.setTextColor(15, 23, 42);
        doc.text(doc.splitTextToSize(it[1], boxW - 5)[0] || '-', bx + 2.5, y + 10);
      });
      y += 17;

      // 3. Trend Chart Image
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(15, 41, 66);
      doc.text('Grafik Tren Pengujian 3 Periode (P3 -> P2 -> P1)', margin, y);
      y += 2.5;
      const cv = el('chartAssetDetail');
      if (cv && cv.width > 0 && cv.height > 0) {
        try {
          const imgData = (charts.detail && charts.detail.toBase64Image) ? charts.detail.toBase64Image('image/png', 1) : cv.toDataURL('image/png');
          const ratio = cv.height / cv.width;
          const imgH = Math.min(68, Math.max(46, contentW * ratio));
          doc.setDrawColor(203, 213, 225);
          doc.setFillColor(255, 255, 255);
          doc.roundedRect(margin, y, contentW, imgH + 4, 2, 2, 'FD');
          doc.addImage(imgData, 'PNG', margin + 2, y + 2, contentW - 4, imgH);
          y += imgH + 8;
        } catch {}
      }

      // 4. 3-Period Parameter Table (extracted cleanly from visible modal table)
      const tbl1Title = (el('mParamTitle') && el('mParamTitle').textContent.trim()) || 'Ringkasan Nilai Uji 3 Periode';
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(15, 41, 66);
      doc.text(tbl1Title, margin, y);
      y += 2.5;

      const bodyRows = [];
      const trs = el('mParamTbody') ? el('mParamTbody').querySelectorAll('tr') : [];
      trs.forEach(tr => {
        const cells = [...tr.querySelectorAll('td')].map(td => td.textContent.replace(/\s+/g, ' ').trim());
        if (cells.length >= 7) bodyRows.push(cells.slice(0, 7));
      });

      const condStyle = txt => {
        if (/5 - Critical/i.test(txt)) return { fillColor: [254, 226, 226], textColor: [185, 28, 28], fontStyle: 'bold' };
        if (/4 - Poor/i.test(txt))     return { fillColor: [255, 237, 213], textColor: [194, 65, 12], fontStyle: 'bold' };
        if (/3 - Fair/i.test(txt))     return { fillColor: [254, 249, 195], textColor: [161, 98, 7], fontStyle: 'bold' };
        if (/2 - Good/i.test(txt))     return { fillColor: [220, 252, 231], textColor: [21, 128, 61], fontStyle: 'bold' };
        if (/1 - Very Good/i.test(txt))return { fillColor: [224, 242, 254], textColor: [3, 105, 161], fontStyle: 'bold' };
        return null;
      };

      doc.autoTable({
        startY: y,
        margin: { left: margin, right: margin },
        head: [[
          'Parameter Uji',
          `P3 (${a.d3 || '-'})`, 'Kondisi',
          `P2 (${a.d2 || '-'})`, 'Kondisi',
          `P1 (${a.d1 || '-'})`, 'Kondisi'
        ]],
        body: bodyRows,
        theme: 'grid',
        styles: { fontSize: 7.5, cellPadding: 2, textColor: [15, 23, 42], lineColor: [203, 213, 225], lineWidth: 0.2 },
        headStyles: { fillColor: [15, 41, 66], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 7.5 },
        columnStyles: {
          0: { fontStyle: 'bold', cellWidth: 42 },
          1: { halign: 'center' }, 2: { halign: 'center', cellWidth: 22 },
          3: { halign: 'center' }, 4: { halign: 'center', cellWidth: 22 },
          5: { halign: 'center', fontStyle: 'bold' }, 6: { halign: 'center', cellWidth: 22 }
        },
        didParseCell: data => {
          if (data.section === 'body' && (data.column.index === 2 || data.column.index === 4 || data.column.index === 6)) {
            const st = condStyle(String(data.cell.raw || ''));
            if (st) Object.assign(data.cell.styles, st);
          }
        }
      });

      // 4b. Annual Oil / DGA / OLTC Table (+ Uji Ulang if visible in modal)
      const oilWrapPdf = el('mOilTableWrap');
      if (oilWrapPdf && oilWrapPdf.style.display !== 'none') {
        const oilTbl = oilWrapPdf.querySelector('table');
        if (oilTbl) {
          const oilHead = [...oilTbl.querySelectorAll('thead th')].map(th => th.textContent.replace(/\s+/g, ' ').trim());
          const oilBody = [...oilTbl.querySelectorAll('tbody tr')].map(tr =>
            [...tr.querySelectorAll('td')].map(td => td.textContent.replace(/\s+/g, ' ').trim())
          ).filter(r => r.length >= 7);
          if (oilBody.length) {
            let yOil = (doc.lastAutoTable ? doc.lastAutoTable.finalY : y) + 7;
            if (yOil > doc.internal.pageSize.getHeight() - 35) { doc.addPage(); yOil = 16; }
            const oilTitle = (oilWrapPdf.querySelector('h4') && oilWrapPdf.querySelector('h4').textContent.replace(/\s+/g, ' ').trim()) || 'Pengujian Minyak Tahunan (Karakteristik Minyak, DGA & OLTC)';
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(9.5);
            doc.setTextColor(15, 41, 66);
            doc.text(oilTitle, margin, yOil);
            const hasUuCol = oilHead.length >= 9;
            doc.autoTable({
              startY: yOil + 2.5,
              margin: { left: margin, right: margin },
              head: [oilHead],
              body: oilBody,
              theme: 'grid',
              styles: { fontSize: hasUuCol ? 6.8 : 7.3, cellPadding: 1.8, textColor: [15, 23, 42], lineColor: [203, 213, 225], lineWidth: 0.2 },
              headStyles: { fillColor: [15, 41, 66], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: hasUuCol ? 6.8 : 7.3 },
              columnStyles: hasUuCol
                ? { 0: { fontStyle: 'bold', cellWidth: 34 }, 1: { halign: 'center' }, 2: { halign: 'center', cellWidth: 19 }, 3: { halign: 'center' }, 4: { halign: 'center', cellWidth: 19 }, 5: { halign: 'center', fontStyle: 'bold' }, 6: { halign: 'center', cellWidth: 19 }, 7: { halign: 'center', fontStyle: 'bold' }, 8: { halign: 'center', cellWidth: 19 } }
                : { 0: { fontStyle: 'bold', cellWidth: 42 }, 1: { halign: 'center' }, 2: { halign: 'center', cellWidth: 22 }, 3: { halign: 'center' }, 4: { halign: 'center', cellWidth: 22 }, 5: { halign: 'center', fontStyle: 'bold' }, 6: { halign: 'center', cellWidth: 22 } },
              didParseCell: data => {
                if (data.section === 'body' && (data.column.index === 2 || data.column.index === 4 || data.column.index === 6 || data.column.index === 8)) {
                  const st = condStyle(String(data.cell.raw || ''));
                  if (st) Object.assign(data.cell.styles, st);
                }
              }
            });
          }
        }
      }

      // 5. Parameter Pemicu & Rekomendasi Box
      let recY = (doc.lastAutoTable ? doc.lastAutoTable.finalY : y + 20) + 6;
      const recLines = [
        `Parameter Pemicu: ${a.trig || '-'}`,
        `Rekomendasi Tindak Lanjut: ${a.rec || '-'}`
      ];
      if (a.mtu === 'TRAFO' && a.oltcSt && a.oltcSt !== '-') {
        recLines.push(`Status HI Minyak OLTC: ${a.oltcSt}${a.oltcRec && a.oltcRec !== '-' ? ' - ' + a.oltcRec : ''}`);
      }
      const wrapped = [];
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      recLines.forEach(line => { wrapped.push(...doc.splitTextToSize(line, contentW - 8)); });
      const boxH = wrapped.length * 4.2 + 7;
      if (recY + boxH > 285) { doc.addPage(); recY = 14; }
      doc.setFillColor(240, 249, 255);
      doc.setDrawColor(186, 230, 253);
      doc.roundedRect(margin, recY, contentW, boxH, 2, 2, 'FD');
      doc.setTextColor(15, 41, 66);
      doc.text(wrapped, margin + 4, recY + 5.5);

      doc.save(safeName);
      return;
    }

    alert('Library PDF sedang dimuat, silakan coba klik ulang atau tekan Ctrl+F5.');
  }

  // Export CSV
  function exportCsv() {
    const headers = ['MTU','PRIORITAS_P0_P4','ULTG','GI','BAY','PENEMPATAN','FASA','TEG_KV','TGL_P3','TGL_P2','TGL_P1','AHI_POWER_INSPECT','KLASIFIKASI_AHI','STATUS','TREN','PARAMETER_PEMICU','REKOMENDASI'];
    const csvEscape = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [headers.join(',')];
    filtered.forEach(a => {
      lines.push([a.mtu,a.prio||'',a.ultg,a.gi,a.bay,a.pen,a.ph,a.teg,a.d3,a.d2,a.d1,a.ahip,a.ahi,a.st,a.tr,a.trig,a.rec].map(csvEscape).join(','));
    });
    const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `trend_ahi_mtu_upt_palembang_${state.mtu || 'ALL'}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  // Event listeners
  el('fUltg').addEventListener('change', e => { state.ultg = e.target.value; state.page = 1; updateGiDropdown(); applyFilters(); });
  el('fGi').addEventListener('change', e => { state.gi = e.target.value; state.page = 1; updateBayDropdown(); applyFilters(); });
  if (el('fBay')) el('fBay').addEventListener('change', e => { state.bay = e.target.value; state.page = 1; applyFilters(); });
  el('fAhi').addEventListener('change', e => { state.ahi = e.target.value; state.page = 1; applyFilters(); });
  if (el('fPrio')) el('fPrio').addEventListener('change', e => { state.prio = e.target.value; state.page = 1; applyFilters(); });
  el('fTrend').addEventListener('change', e => { state.trend = e.target.value; state.page = 1; applyFilters(); });
  el('fSearch').addEventListener('input', e => { state.search = e.target.value; state.page = 1; applyFilters(); });
  el('pageSize').addEventListener('change', e => { state.pageSize = Number(e.target.value); state.page = 1; renderTable(); });
  el('btnPrev').addEventListener('click', () => { if (state.page > 1) { state.page--; renderTable(); } });
  el('btnNext').addEventListener('click', () => { state.page++; renderTable(); });
  el('btnExportCsv').addEventListener('click', exportCsv);
  if (el('btnExportPdf')) el('btnExportPdf').addEventListener('click', exportPdf);
  if (el('btnModalPdf')) el('btnModalPdf').addEventListener('click', exportModalAssetPdf);
  el('btnReset').addEventListener('click', () => {
    state = { mtu: '', ultg: '', gi: '', bay: '', ahi: '', prio: '', trend: '', search: '', page: 1, pageSize: state.pageSize };
    el('fUltg').value = ''; el('fGi').value = ''; if (el('fBay')) el('fBay').value = ''; el('fAhi').value = ''; if (el('fPrio')) el('fPrio').value = ''; el('fTrend').value = ''; el('fSearch').value = '';
    updateGiDropdown(); buildMtuTabs(); applyFilters();
  });
  document.querySelectorAll('.kpi-card').forEach(c => {
    c.addEventListener('click', () => {
      if (c.dataset.quickTrend) {
        state.trend = state.trend === c.dataset.quickTrend ? '' : c.dataset.quickTrend;
        el('fTrend').value = state.trend;
      } else {
        const nextAhi = c.dataset.quickAhi || '';
        state.ahi = (nextAhi && state.ahi === nextAhi) ? '' : nextAhi;
        state.prio = '';
        el('fAhi').value = state.ahi;
        if (el('fPrio')) el('fPrio').value = '';
      }
      state.page = 1;
      applyFilters();
    });
  });
  el('btnCloseModal').addEventListener('click', () => el('assetModal').classList.add('hidden'));
  el('assetModal').addEventListener('click', e => { if (e.target === el('assetModal')) el('assetModal').classList.add('hidden'); });

  // Init
  buildMtuTabs();
  initDropdowns();
  applyFilters();

  // =========================================================================
  // VIEW 2: GRAFIK & AHI PER MTU (PERIODE TERAKHIR)
  // =========================================================================
  const MTU_LABELS = {
    'TRAFO': 'TRAFO / IBT',
    'PMT': 'PMT (Circuit Breaker)',
    'CT': 'CT (Current Transformer)',
    'CVT-PT': 'CVT / PT',
    'PMS': 'PMS (Disconnecting Switch)',
    'LA': 'LA (Lightning Arrester)',
    'REAKTOR': 'REAKTOR (Shunt Reactor)',
    'KAPASITOR': 'KAPASITOR (Capacitor Bank)'
  };
  const AHI_SCORE = { '1 - Very Good': 1, '2 - Good': 2, '3 - Fair': 3, '4 - Poor': 4, '5 - Critical': 5 };
  let pmState = { ultg: '', gi: '', year: '', chartMode: 'coverage3p' };
  let pmSelectedMetric = { 'CVT-PT': 1 }; // per-MTU selected metric index (CVT-PT default: Isolasi P-G)
  let pmCharts = [];
  let pmLeftCharts = {}; // per-MTU left chart instance
  let currentView = 'overview';

  function getP1Year(a) {
    if (!a.d1 || a.d1 === '-') return null;
    const m = String(a.d1).match(/^(\d{4})/);
    return m ? Number(m[1]) : null;
  }
  function toNumOrNull(v) {
    if (v === null || v === undefined || v === '' || v === '-') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  function avgArr(arr) {
    if (!arr.length) return null;
    return arr.reduce((s, x) => s + x, 0) / arr.length;
  }
  function fmtMetricVal(v) {
    if (v === null || v === undefined) return '-';
    if (Math.abs(v) >= 1000) return Math.round(v).toLocaleString('id-ID');
    if (Math.abs(v) >= 10) return v.toFixed(1);
    return v.toFixed(2);
  }
  function isHigherBetter(metricName) {
    return /isolasi|pi min|bdv/i.test(metricName);
  }

  function initPerMtuFilters() {
    const ultgs = [...new Set(ALL.map(a => a.ultg).filter(Boolean))].sort();
    el('pmUltg').innerHTML = '<option value="">Semua ULTG</option>' + ultgs.map(u => `<option value="${esc(u)}">${esc(u)}</option>`).join('');
    updatePmGi();
  }
  function updatePmGi() {
    const gis = [...new Set(ALL.filter(a => !pmState.ultg || a.ultg === pmState.ultg).map(a => a.gi).filter(Boolean))].sort();
    const cur = pmState.gi;
    el('pmGi').innerHTML = '<option value="">Semua GI</option>' + gis.map(g => `<option value="${esc(g)}">${esc(g)}</option>`).join('');
    if (gis.includes(cur)) el('pmGi').value = cur;
    else { pmState.gi = ''; el('pmGi').value = ''; }
  }

  function scoreClass(avg) {
    if (avg === null) return { cls: 'pill-u', lbl: 'Belum Dinilai' };
    if (avg <= 1.5) return { cls: 'pill-vg', lbl: `${avg.toFixed(2)} • Very Good` };
    if (avg <= 2.3) return { cls: 'pill-g',  lbl: `${avg.toFixed(2)} • Good` };
    if (avg <= 3.2) return { cls: 'pill-m',  lbl: `${avg.toFixed(2)} • Fair` };
    if (avg <= 4.0) return { cls: 'pill-p',  lbl: `${avg.toFixed(2)} • Poor` };
    return { cls: 'pill-vp', lbl: `${avg.toFixed(2)} • Critical` };
  }

  function computeMtuMetricStats(list) {
    if (!list.length || !list[0].m) return [];
    const mCount = list[0].m.length;
    const stats = [];
    for (let i = 0; i < mCount; i++) {
      const name = list[0].m[i].n;
      const v3 = [], v2 = [], v1 = [];
      list.forEach(a => {
        if (!a.m || !a.m[i]) return;
        const n3 = toNumOrNull(a.m[i].p3); if (n3 !== null) v3.push(n3);
        const n2 = toNumOrNull(a.m[i].p2); if (n2 !== null) v2.push(n2);
        const n1 = toNumOrNull(a.m[i].p1); if (n1 !== null) v1.push(n1);
      });
      stats.push({ name, a3: avgArr(v3), a2: avgArr(v2), a1: avgArr(v1), c3: v3.length, c2: v2.length, c1: v1.length });
    }
    return stats;
  }

  function drawMtuLeftChart(mtu, safeId, stats, mIdx) {
    if (pmLeftCharts[mtu]) { try { pmLeftCharts[mtu].destroy(); } catch (e) {} }
    const st = stats[mIdx] || stats[0];
    if (!st) return;
    const c = new Chart(el(`pmParam_${safeId}`), {
      type: 'bar',
      data: {
        labels: [`P3 (4 Thn Lalu)\n[n=${st.c3}]`, `P2 (2 Thn Lalu)\n[n=${st.c2}]`, `P1 (Terakhir)\n[n=${st.c1}]`],
        datasets: [{
          label: `Rata-rata ${st.name}`,
          data: [st.a3, st.a2, st.a1],
          backgroundColor: ['#94a3b8', '#38bdf8', '#0f2942'],
          borderRadius: 6
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        scales: { y: { beginAtZero: true, ticks: { font: { size: 10 } } }, x: { ticks: { font: { size: 10 } } } },
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: ctx => ` Rata-rata ${st.name}: ${fmtMetricVal(ctx.raw)}` } }
        }
      }
    });
    pmLeftCharts[mtu] = c;
    pmCharts.push(c);
  }

  function renderPerMtuView() {
    pmCharts.forEach(c => { try { c.destroy(); } catch (e) {} });
    pmCharts = [];
    pmLeftCharts = {};

    const baseList = ALL.filter(a => {
      if (pmState.ultg && a.ultg !== pmState.ultg) return false;
      if (pmState.gi && a.gi !== pmState.gi) return false;
      if (pmState.year) {
        const y = getP1Year(a);
        if (pmState.year === 'OLD') { if (!y || y > 2022) return false; }
        else { if (String(y) !== pmState.year) return false; }
      }
      return true;
    });

    const tbody = el('pmSummaryTbody');
    const sumRows = [];
    let grand = { tot: 0, p3: 0, p2: 0, p1: 0, good: 0, m: 0, p: 0, vp: 0, worst: 0, scoreSum: 0, scoreCnt: 0 };

    const grid = el('pmCardsGrid');
    grid.innerHTML = '';

    MTUS.forEach(mtu => {
      const list = baseList.filter(a => a.mtu === mtu);
      const cnt = { '1 - Very Good': 0, '2 - Good': 0, '3 - Fair': 0, '4 - Poor': 0, '5 - Critical': 0, 'Belum Dinilai': 0 };
      let scoreSum = 0, scoreCnt = 0, cP3 = 0, cP2 = 0, cP1 = 0;
      const trBuckets = { 'MEMBURUK': 0, 'STABIL': 0, 'MEMBAIK': 0, '-': 0 };

      list.forEach(a => {
        cnt[a.ahi] = (cnt[a.ahi] || 0) + 1;
        if (AHI_SCORE[a.ahi]) { scoreSum += AHI_SCORE[a.ahi]; scoreCnt++; }
        if (a.d3 && a.d3 !== '-') cP3++;
        if (a.d2 && a.d2 !== '-') cP2++;
        if (a.d1 && a.d1 !== '-') cP1++;
        trBuckets[a.tr] = (trBuckets[a.tr] || 0) + 1;
      });

      const avg = scoreCnt ? scoreSum / scoreCnt : null;
      const sc = scoreClass(avg);
      const goodCnt = cnt['1 - Very Good'] + cnt['2 - Good'];
      const pct = n => list.length ? ((n / list.length) * 100).toFixed(0) + '%' : '0%';

      grand.tot += list.length; grand.p3 += cP3; grand.p2 += cP2; grand.p1 += cP1;
      grand.good += goodCnt; grand.m += cnt['3 - Fair']; grand.p += cnt['4 - Poor']; grand.vp += cnt['5 - Critical'];
      grand.worst += trBuckets['MEMBURUK']; grand.scoreSum += scoreSum; grand.scoreCnt += scoreCnt;

      sumRows.push(`
        <tr data-jump-mtu="${mtu}">
          <td><span class="pill pill-mtu">${mtu}</span></td>
          <td><strong>${fmtNum(list.length)}</strong></td>
          <td>${fmtNum(cP3)} <span style="color:#64748b">(${pct(cP3)})</span></td>
          <td>${fmtNum(cP2)} <span style="color:#64748b">(${pct(cP2)})</span></td>
          <td><strong>${fmtNum(cP1)}</strong> <span style="color:#0369a1;font-weight:700">(${pct(cP1)})</span></td>
          <td><span class="pill pill-vg">${fmtNum(goodCnt)}</span></td>
          <td><span class="pill pill-m">${fmtNum(cnt['3 - Fair'])}</span></td>
          <td><span class="pill pill-p">${fmtNum(cnt['4 - Poor'])}</span></td>
          <td><span class="pill pill-vp">${fmtNum(cnt['5 - Critical'])}</span></td>
          <td><span class="pill pill-bad">${fmtNum(trBuckets['MEMBURUK'])}</span></td>
          <td><span class="pill ${sc.cls}">${sc.lbl}</span></td>
        </tr>
      `);

      const stats = computeMtuMetricStats(list);
      const selIdx = Math.min(pmSelectedMetric[mtu] || 0, Math.max(0, stats.length - 1));
      pmSelectedMetric[mtu] = selIdx;

      const paramRowsHtml = stats.map((st, idx) => {
        let deltaHtml = '<span class="delta-fl">-</span>';
        if (st.a2 !== null && st.a1 !== null && st.a2 !== 0) {
          const dPct = ((st.a1 - st.a2) / Math.abs(st.a2)) * 100;
          const better = isHigherBetter(st.name) ? dPct > 0 : dPct < 0;
          const cls = Math.abs(dPct) < 5 ? 'delta-fl' : (better ? 'delta-up' : 'delta-dn');
          deltaHtml = `<span class="${cls}">${dPct >= 0 ? '+' : ''}${dPct.toFixed(1)}%</span>`;
        }
        return `
          <tr class="${idx === selIdx ? 'active-row' : ''}" data-pick-metric="${idx}">
            <td>${esc(st.name)}</td>
            <td>${fmtMetricVal(st.a3)}</td>
            <td>${fmtMetricVal(st.a2)}</td>
            <td><strong>${fmtMetricVal(st.a1)}</strong></td>
            <td>${deltaHtml}</td>
          </tr>
        `;
      }).join('');

      const prio = list.filter(a => a.ahi === '5 - Critical' || a.ahi === '4 - Poor').slice(0, 3);
      const prioHtml = prio.length
        ? `<div class="priority-box">
             <div class="priority-title">Top Aset Prioritas (${mtu}) — Klik untuk Grafik Tren Aset</div>
             ${prio.map(a => `
               <div class="priority-item" data-open-id="${a.id}">
                 <div>
                   <div class="priority-name">${esc(a.gi)} — ${esc(a.bay)} <span style="font-weight:500;color:#64748b">(${esc(a.ph)})</span></div>
                   <div class="priority-trig">${esc(a.trig)}</div>
                 </div>
                 ${ahiPill(a.ahi)}
               </div>
             `).join('')}
           </div>`
        : `<div class="priority-box healthy">
             <div class="priority-title">Status Prioritas (${mtu})</div>
             <div style="font-size:12px;color:#166534">Tidak ada aset berkategori 4 - Poor atau 5 - Critical pada filter ini.</div>
           </div>`;

      const safeId = mtu.replace(/[^A-Za-z0-9]/g, '_');
      const rightTitle = pmState.chartMode === 'coverage3p' ? 'Cakupan Uji 3 Periode (P3 → P2 → P1)'
        : pmState.chartMode === 'ahi' ? 'Distribusi Klasifikasi AHI' : 'Arah Tren 3 Periode';

      const card = document.createElement('div');
      card.className = 'mtu-panel';
      card.innerHTML = `
        <div class="mtu-panel-head">
          <div class="mtu-panel-title">
            <span class="pill pill-mtu" style="font-size:12px;padding:4px 10px">${mtu}</span>
            <div>
              <h3>${MTU_LABELS[mtu] || mtu}</h3>
              <div class="mtu-panel-meta">Total: <strong>${fmtNum(list.length)}</strong> • P3: <strong>${fmtNum(cP3)}</strong> &rarr; P2: <strong>${fmtNum(cP2)}</strong> &rarr; P1: <strong>${fmtNum(cP1)}</strong></div>
            </div>
          </div>
          <div class="mtu-panel-actions">
            <span class="ahi-score-badge ${sc.cls}">${sc.lbl}</span>
            <button class="btn btn-outline btn-sm" data-goto-mtu="${mtu}" style="color:var(--navy);border-color:var(--border);background:#fff">Detail &rarr;</button>
          </div>
        </div>
        <div class="ahi-strip">
          <span class="ahi-chip pill-vg">1-VG: ${fmtNum(cnt['1 - Very Good'])}</span>
          <span class="ahi-chip pill-g">2-Good: ${fmtNum(cnt['2 - Good'])}</span>
          <span class="ahi-chip pill-m">3-Fair: ${fmtNum(cnt['3 - Fair'])}</span>
          <span class="ahi-chip pill-p">4-Poor: ${fmtNum(cnt['4 - Poor'])}</span>
          <span class="ahi-chip pill-vp">5-Crit: ${fmtNum(cnt['5 - Critical'])}</span>
          <span class="ahi-chip pill-u">Belum: ${fmtNum(cnt['Belum Dinilai'])}</span>
        </div>
        <div class="mtu-panel-charts">
          <div class="mini-chart-box">
            <div class="mini-chart-head">
              <div class="mini-chart-title">Perbandingan 3 Periode</div>
              <select class="mini-metric-sel" id="pmSel_${safeId}">
                ${stats.map((s, i) => `<option value="${i}" ${i === selIdx ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
              </select>
            </div>
            <div class="mini-chart-wrap"><canvas id="pmParam_${safeId}"></canvas></div>
          </div>
          <div class="mini-chart-box">
            <div class="mini-chart-head">
              <div class="mini-chart-title">${rightTitle}</div>
            </div>
            <div class="mini-chart-wrap"><canvas id="pmRight_${safeId}"></canvas></div>
          </div>
        </div>
        <table class="p3-table" id="pmTbl_${safeId}">
          <thead>
            <tr>
              <th>Rata-rata Parameter Uji (Klik baris untuk grafik)</th>
              <th>P3 (4 Thn)</th>
              <th>P2 (2 Thn)</th>
              <th>P1 (Akhir)</th>
              <th>&Delta; P2&rarr;P1</th>
            </tr>
          </thead>
          <tbody>${paramRowsHtml}</tbody>
        </table>
        ${prioHtml}
      `;
      grid.appendChild(card);

      // Draw Left Chart (3-Period Parameter Comparison)
      drawMtuLeftChart(mtu, safeId, stats, selIdx);

      // Wire metric selector & table row click
      const selEl = el(`pmSel_${safeId}`);
      const tblEl = el(`pmTbl_${safeId}`);
      const updateSelectedMetric = idx => {
        pmSelectedMetric[mtu] = idx;
        if (selEl) selEl.value = String(idx);
        tblEl.querySelectorAll('tbody tr').forEach((tr, i) => tr.classList.toggle('active-row', i === idx));
        drawMtuLeftChart(mtu, safeId, stats, idx);
      };
      if (selEl) selEl.addEventListener('change', e => updateSelectedMetric(Number(e.target.value)));
      tblEl.querySelectorAll('tbody tr[data-pick-metric]').forEach(tr => {
        tr.addEventListener('click', () => updateSelectedMetric(Number(tr.dataset.pickMetric)));
      });

      // Draw Right Chart based on pmState.chartMode
      let cRight;
      if (pmState.chartMode === 'coverage3p') {
        cRight = new Chart(el(`pmRight_${safeId}`), {
          type: 'bar',
          data: {
            labels: ['P3 (4 Thn Lalu)', 'P2 (2 Thn Lalu)', 'P1 (Terakhir)'],
            datasets: [
              { label: 'Sudah Diuji', data: [cP3, cP2, cP1], backgroundColor: '#00a2b9', borderRadius: 5 },
              { label: 'Belum Diuji', data: [list.length - cP3, list.length - cP2, list.length - cP1], backgroundColor: '#e2e8f0', borderRadius: 5 }
            ]
          },
          options: {
            responsive: true, maintainAspectRatio: false,
            scales: { x: { stacked: true, ticks: { font: { size: 10 } } }, y: { stacked: true, beginAtZero: true, ticks: { font: { size: 10 } } } },
            plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } } }
          }
        });
      } else if (pmState.chartMode === 'ahi') {
        cRight = new Chart(el(`pmRight_${safeId}`), {
          type: 'doughnut',
          data: {
            labels: AHI_ORDER,
            datasets: [{ data: AHI_ORDER.map(k => cnt[k]), backgroundColor: AHI_ORDER.map(k => AHI_COLORS[k]), borderWidth: 1.5, borderColor: '#fff' }]
          },
          options: {
            responsive: true, maintainAspectRatio: false, cutout: '54%',
            plugins: { legend: { position: 'right', labels: { boxWidth: 10, font: { size: 10 } } } }
          }
        });
      } else {
        cRight = new Chart(el(`pmRight_${safeId}`), {
          type: 'bar',
          data: {
            labels: ['MEMBURUK', 'STABIL', 'MEMBAIK', 'Belum'],
            datasets: [{ data: [trBuckets['MEMBURUK'], trBuckets['STABIL'], trBuckets['MEMBAIK'], trBuckets['-']], backgroundColor: ['#e11d48', '#0284c7', '#16a34a', '#94a3b8'], borderRadius: 5 }]
          },
          options: {
            responsive: true, maintainAspectRatio: false,
            scales: { y: { beginAtZero: true, ticks: { font: { size: 10 } } }, x: { ticks: { font: { size: 10 } } } },
            plugins: { legend: { display: false } }
          }
        });
      }
      pmCharts.push(cRight);
    });

    // Grand total row
    const gAvg = grand.scoreCnt ? grand.scoreSum / grand.scoreCnt : null;
    const gSc = scoreClass(gAvg);
    const gPct = n => grand.tot ? ((n / grand.tot) * 100).toFixed(0) + '%' : '0%';
    sumRows.push(`
      <tr style="background:#f1f5f9;font-weight:700;cursor:default">
        <td>TOTAL 6 MTU</td>
        <td>${fmtNum(grand.tot)}</td>
        <td>${fmtNum(grand.p3)} (${gPct(grand.p3)})</td>
        <td>${fmtNum(grand.p2)} (${gPct(grand.p2)})</td>
        <td>${fmtNum(grand.p1)} (${gPct(grand.p1)})</td>
        <td>${fmtNum(grand.good)}</td>
        <td>${fmtNum(grand.m)}</td>
        <td>${fmtNum(grand.p)}</td>
        <td>${fmtNum(grand.vp)}</td>
        <td>${fmtNum(grand.worst)}</td>
        <td><span class="pill ${gSc.cls}">${gSc.lbl}</span></td>
      </tr>
    `);
    tbody.innerHTML = sumRows.join('');

    grid.querySelectorAll('[data-open-id]').forEach(item => {
      item.addEventListener('click', () => {
        const asset = ALL.find(x => x.id === Number(item.dataset.openId));
        if (asset) openModal(asset);
      });
    });
    const jumpToMtu = mtu => {
      state.mtu = mtu;
      state.ultg = pmState.ultg; el('fUltg').value = pmState.ultg;
      updateGiDropdown();
      state.gi = pmState.gi; el('fGi').value = pmState.gi;
      state.page = 1;
      switchView('overview');
      buildMtuTabs();
      applyFilters();
    };
    grid.querySelectorAll('[data-goto-mtu]').forEach(btn => btn.addEventListener('click', () => jumpToMtu(btn.dataset.gotoMtu)));
    tbody.querySelectorAll('tr[data-jump-mtu]').forEach(tr => tr.addEventListener('click', () => jumpToMtu(tr.dataset.jumpMtu)));
  }

  function switchView(view) {
    currentView = view;
    el('mainNav').querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.view === view));
    el('viewOverview').classList.toggle('hidden', view !== 'overview');
    el('viewPerMtu').classList.toggle('hidden', view !== 'per-mtu');
    const vRm = el('viewRoadmap');
    if (vRm) vRm.classList.toggle('hidden', view !== 'roadmap');
    const vRw = el('viewRiwayat');
    if (vRw) vRw.classList.toggle('hidden', view !== 'riwayat');
    const vSld = el('viewSld');
    if (vSld) vSld.classList.toggle('hidden', view !== 'sld');
    const vPstPi = el('viewPstPi');
    if (vPstPi) vPstPi.classList.toggle('hidden', view !== 'pst-pi');
    const vPd = el('viewPdOnline');
    if (vPd) vPd.classList.toggle('hidden', view !== 'pd-online');
    if (view === 'per-mtu') renderPerMtuView();
    if (view === 'roadmap' && window.renderRoadmapView) window.renderRoadmapView();
    if (view === 'riwayat' && window.renderRiwayatView) window.renderRiwayatView();
    if (view === 'sld' && window.renderSldView) window.renderSldView();
    if (view === 'pst-pi') {
      const fr = el('iframePstPi');
      if (fr && !fr.dataset.loaded) {
        fr.src = './aset-pst-pi/index.html?embed=1&v=20261216_14';
        fr.dataset.loaded = '1';
      }
    }
    if (view === 'pd-online') {
      const fr = el('iframePdOnline');
      if (fr && !fr.dataset.loaded) {
        fr.src = './pd-online/index.html?embed=1&v=20261216_1';
        fr.dataset.loaded = '1';
      }
    }
  }

  el('mainNav').querySelectorAll('.nav-btn').forEach(b => b.addEventListener('click', () => switchView(b.dataset.view)));
  el('pmUltg').addEventListener('change', e => { pmState.ultg = e.target.value; updatePmGi(); renderPerMtuView(); });
  el('pmGi').addEventListener('change', e => { pmState.gi = e.target.value; renderPerMtuView(); });
  el('pmYear').addEventListener('change', e => { pmState.year = e.target.value; renderPerMtuView(); });
  el('pmChartMode').addEventListener('change', e => { pmState.chartMode = e.target.value; renderPerMtuView(); });
  initPerMtuFilters();
})();
