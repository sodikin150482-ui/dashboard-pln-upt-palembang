(function () {
  // Global numeric data labels on all charts (PLN standard)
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
              if (span < 0.2) return;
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
            }
          });
        });
        ctx.restore();
      }
    });
  }

  const DATA = window.ASET_PST_PI_DATA;
  const is20kVSwitchgear = a => ['PMT', 'CT', 'CVT-PT', 'PT'].includes(a.jenis) && (/^(20|22|24|6\.3|6,3)(\s*kv)?$/i.test(String(a.teg ?? '').trim()) || /CUBICLE|KUBIKEL/i.test(String(a.bay ?? '')));
  const ASSETS = (DATA.assets || []).filter(a => !is20kVSwitchgear(a));
  const KEP = DATA.kepatuhan || [];
  const el = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const fmt = n => Number(n || 0).toLocaleString('id-ID');

  const state = {
    view: 'overview',
    ultg: '', gi: '', jenis: '', insp: '', match: '', ahi: '', search: '',
    onlyUninspBay: true,
    cmpFilter: 'DIFF', cmpPage: 1,
    actPrio: 'ALL', histDir: 'ALL', histDate: '', histMode: 'daily', histPage: 1,
    pivReg: 'ALL',
    page: 1, pageSize: 25
  };
  const AHI_ORDER = ['1 - Very Good', '2 - Good', '3 - Fair', '4 - Poor', '5 - Critical', 'Belum Dinilai'];
  const AHI_COLORS = {
    '1 - Very Good': '#10b981',
    '2 - Good': '#84cc16',
    '3 - Fair': '#facc15',
    '4 - Poor': '#f97316',
    '5 - Critical': '#ef4444',
    'Belum Dinilai': '#cbd5e1'
  };
  const HI_SCORE = { '1 - Very Good': 100, '2 - Good': 80, '3 - Fair': 60, '4 - Poor': 40, '5 - Critical': 20 };
  const AHI_SEV_RANK = { '5 - Critical': 0, '4 - Poor': 1, '3 - Fair': 2, '2 - Good': 3, '1 - Very Good': 4, 'Belum Dinilai': 5 };
  const sortBySeverity = arr => [...arr].sort((a, b) =>
    (AHI_SEV_RANK[a.ahi] ?? 5) - (AHI_SEV_RANK[b.ahi] ?? 5)
    || String(a.ultg || '').localeCompare(String(b.ultg || ''))
    || String(a.gi || '').localeCompare(String(b.gi || ''))
    || String(a.bay || '').localeCompare(String(b.bay || ''))
    || String(a.jenis || '').localeCompare(String(b.jenis || ''))
    || String(a.ph || '').localeCompare(String(b.ph || ''))
  );
  const expandedUltgs = new Set();
  const charts = {};
  const mkChart = (id, cfg) => {
    if (charts[id]) charts[id].destroy();
    const ctx = el(id);
    if (ctx) charts[id] = new Chart(ctx, cfg);
  };

  el('genTime').textContent = DATA.meta.generatedAt;

  function assetStatusPill(a) {
    const st = a.assetStatus || 'Operasi';
    const pstTag = a.pstKode && a.pstKode !== '-' ? ` (PST ${a.pstKode})` : '';
    return `<span class="pill pill-g">${esc(st)}${esc(pstTag)}</span>`;
  }
  function inspPill(st) {
    return st === 'Belum Terinspeksi'
      ? '<span class="pill pill-vp">Belum Terinspeksi</span>'
      : '<span class="pill pill-vg">Sudah Terinspeksi</span>';
  }
  function matchPill(st) {
    if (st === 'Cocok PST & PI') return '<span class="pill pill-g">Cocok PST &amp; PI</span>';
    if (st === 'Basis PI (Babel)') return '<span class="pill pill-blue">Basis PI (Babel)</span>';
    if (st.startsWith('Beda')) return `<span class="pill pill-p">${esc(st)}</span>`;
    return `<span class="pill pill-u">${esc(st)}</span>`;
  }
  function ahiPill(a) {
    if (a === '1 - Very Good') return '<span class="pill pill-vg">1 - Very Good</span>';
    if (a === '2 - Good') return '<span class="pill pill-g">2 - Good</span>';
    if (a === '3 - Fair') return '<span class="pill pill-m">3 - Fair</span>';
    if (a === '4 - Poor') return '<span class="pill pill-p">4 - Poor</span>';
    if (a === '5 - Critical') return '<span class="pill pill-vp">5 - Critical</span>';
    return '<span class="pill pill-u">Belum Dinilai</span>';
  }

  function initDropdowns() {
    const ultgs = [...new Set(ASSETS.map(a => a.ultg).filter(Boolean))].sort();
    el('fUltg').innerHTML = '<option value="">Semua ULTG</option>' + ultgs.map(u => `<option value="${esc(u)}">${esc(u)}</option>`).join('');
    const jenises = [...new Set(ASSETS.map(a => a.jenis).filter(Boolean))].sort();
    el('fJenis').innerHTML = '<option value="">Semua Jenis</option>' + jenises.map(j => `<option value="${esc(j)}">${esc(j)}</option>`).join('');
    updateGiDropdown();
  }
  function updateGiDropdown() {
    const gis = [...new Set(ASSETS.filter(a => !state.ultg || a.ultg === state.ultg).map(a => a.gi).filter(Boolean))].sort();
    const cur = state.gi;
    el('fGi').innerHTML = '<option value="">Semua GI</option>' + gis.map(g => `<option value="${esc(g)}">${esc(g)}</option>`).join('');
    if (gis.includes(cur)) el('fGi').value = cur; else { state.gi = ''; el('fGi').value = ''; }
  }

  function getFilteredAssets(ignoreInsp = false) {
    const q = state.search.trim().toLowerCase();
    return ASSETS.filter(a => {
      if (state.ultg && a.ultg !== state.ultg) return false;
      if (state.gi && a.gi !== state.gi) return false;
      if (state.jenis && a.jenis !== state.jenis) return false;
      if (!ignoreInsp && state.insp && a.inspStatus !== state.insp) return false;
      if (!ignoreInsp && state.ahi && a.ahi !== state.ahi) return false;
      if (state.match) {
        if (state.match === 'Beda' && !a.matchStatus.startsWith('Beda')) return false;
        else if (state.match === 'Hanya di PST' && !a.matchStatus.startsWith('Hanya di PST')) return false;
        else if (state.match !== 'Beda' && state.match !== 'Hanya di PST' && a.matchStatus !== state.match) return false;
      }
      if (q) {
        const hay = `${a.tid} ${a.ultg} ${a.gi} ${a.bay} ${a.jenis} ${a.jenisRaw} ${a.merk} ${a.tipe} ${a.sn} ${a.ahi} ${a.matchStatus}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function buildBaysFrom(list) {
    const map = new Map();
    for (const a of list) {
      const k = `${a.ultg}|${a.gi}|${a.bay}`;
      if (!map.has(k)) {
        map.set(k, { ultg: a.ultg, gi: a.gi, bay: a.bay, total: 0, inspected: 0, uninspected: 0, uninspJenis: {}, items: [] });
      }
      const b = map.get(k);
      b.total++;
      b.items.push(a);
      if (a.inspStatus === 'Sudah Terinspeksi') b.inspected++;
      else {
        b.uninspected++;
        b.uninspJenis[a.jenis] = (b.uninspJenis[a.jenis] || 0) + 1;
      }
    }
    return [...map.values()].map(b => ({
      ...b,
      pct: b.total ? +((b.inspected / b.total) * 100).toFixed(1) : 0,
      uninspList: Object.entries(b.uninspJenis).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} (${v})`).join(', ') || '-'
    })).sort((a, b) => (b.uninspected - a.uninspected) || (a.pct - b.pct) || a.gi.localeCompare(b.gi));
  }

  function renderAll() {
    const baseFull = getFilteredAssets(true);
    const list = getFilteredAssets(false);
    const bays = buildBaysFrom(baseFull);
    const bayWithUn = bays.filter(b => b.uninspected > 0);

    // KPIs selalu berbasis baseFull agar perbandingan Terinspeksi vs Belum selalu terlihat utuh
    const tot = baseFull.length;
    const insp = baseFull.filter(a => a.inspStatus === 'Sudah Terinspeksi').length;
    const uninsp = tot - insp;
    const match = baseFull.filter(a => a.matchStatus === 'Cocok PST & PI').length;
    const matchUn = baseFull.filter(a => a.matchStatus === 'Cocok PST & PI' && a.inspStatus === 'Belum Terinspeksi').length;
    const babelCnt = baseFull.filter(a => a.matchStatus === 'Basis PI (Babel)').length;
    const babelUn = baseFull.filter(a => a.matchStatus === 'Basis PI (Babel)' && a.inspStatus === 'Belum Terinspeksi').length;
    const pct = n => tot ? ((n / tot) * 100).toFixed(1) + '%' : '0%';

    el('kTotal').textContent = fmt(tot);
    el('kTotalSub').textContent = `Operasi • 11 MTU (incl. Batere & Rectifier)`;

    // Update AHI KPI Strip (VG -> G -> F -> P -> C + Rata-rata Skor AHI)
    const nVg = baseFull.filter(a => a.ahi === '1 - Very Good').length;
    const nG  = baseFull.filter(a => a.ahi === '2 - Good').length;
    const nF  = baseFull.filter(a => a.ahi === '3 - Fair').length;
    const nP  = baseFull.filter(a => a.ahi === '4 - Poor').length;
    const nC  = baseFull.filter(a => a.ahi === '5 - Critical').length;
    const nBd = tot - (nVg + nG + nF + nP + nC);
    const scoredN = nVg + nG + nF + nP + nC;
    const avgAhiVal = scoredN ? ((nVg * 100 + nG * 80 + nF * 60 + nP * 40 + nC * 20) / scoredN).toFixed(1) + '%' : '0%';
    if (el('kAhiVg')) { el('kAhiVg').textContent = fmt(nVg); el('kAhiVgSub').textContent = `${pct(nVg)} • Klik lihat aset`; }
    if (el('kAhiG'))  { el('kAhiG').textContent  = fmt(nG);  el('kAhiGSub').textContent  = `${pct(nG)} • Klik lihat aset`; }
    if (el('kAhiF'))  { el('kAhiF').textContent  = fmt(nF);  el('kAhiFSub').textContent  = `${pct(nF)} • Klik lihat aset`; }
    if (el('kAhiP'))  { el('kAhiP').textContent  = fmt(nP);  el('kAhiPSub').textContent  = `${pct(nP)} • Klik lihat aset`; }
    if (el('kAhiC'))  { el('kAhiC').textContent  = fmt(nC);  el('kAhiCSub').textContent  = `${pct(nC)} • Klik lihat aset`; }
    if (el('kAhiAvg')) { el('kAhiAvg').textContent = avgAhiVal; el('kAhiAvgSub').textContent = `${fmt(nBd)} belum dinilai (0%)`; }
    el('kInsp').textContent = fmt(insp);
    el('kInspSub').textContent = `${pct(insp)} Kualitas Data > 0%`;
    el('kUninsp').textContent = fmt(uninsp);
    el('kUninspSub').textContent = `${pct(uninsp)} masih 0% di PI`;
    el('kMatch').textContent = fmt(match);
    el('kMatchSub').textContent = `${fmt(matchUn)} unit masih 0%`;
    el('kGap').textContent = fmt(babelCnt);
    el('kGapSub').textContent = `${fmt(babelUn)} unit masih 0% di PI`;
    el('kBayUn').textContent = fmt(bayWithUn.length);
    el('kBaySub').textContent = `dari ${fmt(bays.length)} bay primary`;
    el('bBayCnt').textContent = `(${fmt(bayWithUn.length)})`;
    el('bAssetCnt').textContent = `(${fmt(list.length)})`;
    const cmpDiffCnt = baseFull.filter(a => a.cmpStatus === 'Trend Lebih Buruk' || a.cmpStatus === 'PI Lebih Buruk').length;
    if (el('bCmpCnt')) el('bCmpCnt').textContent = `(${fmt(cmpDiffCnt)} beda)`;
    const H = window.PI_HI_HISTORY;
    if (el('bHistCnt') && H && H.summary) el('bHistCnt').textContent = `(${fmt(H.summary.p0 + H.summary.p1 + H.summary.p2)} TL)`;

    if (state.view === 'overview') renderOverview(baseFull);
    else if (state.view === 'history') renderHistory();
    else if (state.view === 'compare') renderCompare(baseFull);
    else if (state.view === 'bays') renderBays(bays);
    else if (state.view === 'assets') renderAssets(list);
    else if (state.view === 'kepatuhan') renderKepatuhan();
  }

  function renderMtuCards(list) {
    const grid = el('mtuHiGrid');
    if (!grid) return;
    const MTU_ORDER = [
      { key: 'TRAFO',     label: 'TRAFO / IBT',  color: '#0f766e' },
      { key: 'PMT',       label: 'PMT',          color: '#d97706' },
      { key: 'CT',        label: 'CT',           color: '#2563eb' },
      { key: 'CVT-PT',    label: 'CVT / PT',     color: '#7c3aed' },
      { key: 'PMS',       label: 'PMS',          color: '#0284c7' },
      { key: 'LA',        label: 'LA',           color: '#dc2626' },
      { key: 'NGR',       label: 'NGR',          color: '#4f46e5' },
      { key: 'REAKTOR',   label: 'REAKTOR',      color: '#059669' },
      { key: 'CAPACITOR', label: 'CAPACITOR',    color: '#db2777' },
      { key: 'BATERE',    label: 'BATERE',       color: '#ea580c' },
      { key: 'RECTIFIER', label: 'RECTIFIER',    color: '#0891b2' }
    ];
    const PILLS = [
      { ahi: '1 - Very Good', short: '1-VG',   color: '#10b981' },
      { ahi: '2 - Good',      short: '2-Good', color: '#84cc16' },
      { ahi: '3 - Fair',      short: '3-Fair', color: '#facc15' },
      { ahi: '4 - Poor',      short: '4-Poor', color: '#f97316' },
      { ahi: '5 - Critical',  short: '5-Crit', color: '#ef4444' },
      { ahi: 'BELUM_0',       short: 'Belum',  color: '#94a3b8' }
    ];

    const activeMtus = MTU_ORDER.filter(m => list.some(a => a.jenis === m.key));
    grid.innerHTML = activeMtus.map(m => {
      const sub = list.filter(a => a.jenis === m.key);
      const tot = sub.length;
      const insp = sub.filter(a => a.inspStatus === 'Sudah Terinspeksi').length;
      const inspPct = tot ? ((insp / tot) * 100).toFixed(1) : '0.0';
      const scored = sub.filter(a => HI_SCORE[a.ahi]);
      const avgHi = scored.length ? (scored.reduce((s, a) => s + HI_SCORE[a.ahi], 0) / scored.length) : 0;
      const scoreCls = avgHi >= 80 ? '' : avgHi >= 65 ? 'warn' : 'bad';
      const cid = `chMtuCard_${m.key.replace(/[^A-Za-z0-9]/g, '')}`;

      const pillsHtml = PILLS.map(p => {
        const cnt = p.ahi === 'BELUM_0'
          ? sub.filter(a => a.inspStatus === 'Belum Terinspeksi').length
          : sub.filter(a => a.ahi === p.ahi).length;
        return `<button type="button" class="mtu-hi-pill" data-mtu="${esc(m.key)}" data-ahi="${esc(p.ahi)}"><span class="lbl"><span class="dot" style="background:${p.color}"></span>${p.short}</span><span class="cnt">${fmt(cnt)}</span></button>`;
      }).join('');

      return `
        <div class="mtu-hi-card" style="--mc:${m.color}">
          <div class="mtu-hi-head" data-mtu-all="${esc(m.key)}" title="Klik untuk lihat semua ${esc(m.label)}">
            <div>
              <div class="mtu-hi-title">${esc(m.label)}</div>
              <div class="mtu-hi-sub">${fmt(tot)} unit &bull; ${fmt(insp)} terinspeksi (${inspPct}%)</div>
            </div>
            <div class="mtu-hi-badges">
              <span class="mtu-hi-score ${scoreCls}">HI ${avgHi.toFixed(1)}%</span>
            </div>
          </div>
          <div class="mtu-hi-body">
            <div class="mtu-hi-donut"><canvas id="${cid}"></canvas></div>
            <div class="mtu-hi-pills">${pillsHtml}</div>
          </div>
        </div>`;
    }).join('');

    // Render mini doughnut chart for each MTU card
    activeMtus.forEach(m => {
      const sub = list.filter(a => a.jenis === m.key);
      const cid = `chMtuCard_${m.key.replace(/[^A-Za-z0-9]/g, '')}`;
      const vals = [
        sub.filter(a => a.ahi === '1 - Very Good').length,
        sub.filter(a => a.ahi === '2 - Good').length,
        sub.filter(a => a.ahi === '3 - Fair').length,
        sub.filter(a => a.ahi === '4 - Poor').length,
        sub.filter(a => a.ahi === '5 - Critical').length,
        sub.filter(a => a.inspStatus === 'Belum Terinspeksi').length
      ];
      mkChart(cid, {
        type: 'doughnut',
        data: {
          labels: ['1 - Very Good', '2 - Good', '3 - Fair', '4 - Poor', '5 - Critical', 'Belum (0%)'],
          datasets: [{ data: vals, backgroundColor: ['#10b981', '#84cc16', '#facc15', '#f97316', '#ef4444', '#cbd5e1'], borderWidth: 1.5, borderColor: '#fff' }]
        },
        options: {
          responsive: true, maintainAspectRatio: false, cutout: '58%',
          plugins: { legend: { display: false }, tooltip: { enabled: true } }
        }
      });
    });

    // Render 2 summary charts based on 9 MTU Utama (Inspection Stack + Average HI %)
    const mtuLabels = activeMtus.map(m => m.label);
    const mtuKeys   = activeMtus.map(m => m.key);
    const mtuInsp   = activeMtus.map(m => list.filter(a => a.jenis === m.key && a.inspStatus === 'Sudah Terinspeksi').length);
    const mtuUninsp = activeMtus.map(m => list.filter(a => a.jenis === m.key && a.inspStatus === 'Belum Terinspeksi').length);
    const mtuHiAvg  = activeMtus.map(m => {
      const sc = list.filter(a => a.jenis === m.key && HI_SCORE[a.ahi]);
      return sc.length ? Number((sc.reduce((s, a) => s + HI_SCORE[a.ahi], 0) / sc.length).toFixed(1)) : 0;
    });
    const onMtuBarClick = (evt, elems) => {
      if (!elems || !elems.length) return;
      const key = mtuKeys[elems[0].index];
      if (!key) return;
      state.jenis = key; state.ahi = ''; state.insp = '';
      if (el('fJenis')) el('fJenis').value = key;
      if (el('fAhi')) el('fAhi').value = '';
      if (el('fInsp')) el('fInsp').value = '';
      state.page = 1;
      switchView('assets');
    };
    mkChart('chMtuInspStack', {
      type: 'bar',
      data: {
        labels: mtuLabels,
        datasets: [
          { label: 'Sudah Terinspeksi', data: mtuInsp, backgroundColor: '#10b981', borderRadius: 4 },
          { label: 'Belum Terinspeksi', data: mtuUninsp, backgroundColor: '#ef4444', borderRadius: 4 }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false, onClick: onMtuBarClick,
        scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true } },
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 11, font: { size: 11 } } } }
      }
    });
    mkChart('chMtuHiScore', {
      type: 'bar',
      data: {
        labels: mtuLabels,
        datasets: [{
          label: 'Rata-rata Skor HI (%)',
          data: mtuHiAvg,
          backgroundColor: mtuHiAvg.map(v => v >= 85 ? '#10b981' : v >= 75 ? '#0284c7' : v >= 65 ? '#f59e0b' : '#ef4444'),
          borderRadius: 6
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false, onClick: onMtuBarClick,
        scales: { y: { beginAtZero: true, max: 110, title: { display: true, text: 'Skor HI (%)' } } },
        plugins: { legend: { display: false } }
      }
    });

    // Click bindings
    grid.querySelectorAll('[data-mtu-all]').forEach(hd => {
      hd.addEventListener('click', () => {
        state.jenis = hd.dataset.mtuAll;
        state.ahi = '';
        state.insp = '';
        if (el('fJenis')) el('fJenis').value = state.jenis;
        if (el('fAhi')) el('fAhi').value = '';
        if (el('fInsp')) el('fInsp').value = '';
        state.page = 1;
        switchView('assets');
      });
    });
    grid.querySelectorAll('.mtu-hi-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        state.jenis = btn.dataset.mtu;
        if (el('fJenis')) el('fJenis').value = state.jenis;
        if (btn.dataset.ahi === 'BELUM_0') {
          state.insp = 'Belum Terinspeksi';
          state.ahi = '';
        } else {
          state.ahi = btn.dataset.ahi;
          state.insp = '';
        }
        if (el('fAhi')) el('fAhi').value = state.ahi;
        if (el('fInsp')) el('fInsp').value = state.insp;
        state.page = 1;
        switchView('assets');
      });
    });
  }

  function renderPivotAhiTable(list) {
    const tb = el('tbPivotAhi'), tf = el('tfPivotAhi');
    if (!tb || !tf) return;
    const reg = state.pivReg || 'ALL';
    document.querySelectorAll('.piv-reg-btn').forEach(b => {
      const act = b.dataset.pivreg === reg;
      b.style.background = act ? '#0f2942' : '';
      b.style.color = act ? '#fff' : '';
    });
    const subList = list.filter(a => {
      if (reg === 'PLM') return a.matchStatus === 'Cocok PST & PI';
      if (reg === 'BABEL') return a.matchStatus === 'Basis PI (Babel)';
      return true;
    });

    const ROWS = [
      { key: 'CAPACITOR', label: 'Capacitor' },
      { key: 'PMT',       label: 'Circuit Breaker' },
      { key: 'CT',        label: 'Current Transformer' },
      { key: 'PMS',       label: 'Disconnecting Switch' },
      { key: 'LA',        label: 'Lightning Arrester' },
      { key: 'NGR',       label: 'Neutral Grounding Resistance' },
      { key: 'CVT-PT',    label: 'Potential Transformer' },
      { key: 'TRAFO',     label: 'Power Transformer' },
      { key: 'REAKTOR',   label: 'Reactor' },
      { key: 'BATERE',    label: 'Substation Battery' },
      { key: 'RECTIFIER', label: 'Substation Rectifier' }
    ];
    const COLS = ['1 - Very Good', '2 - Good', '3 - Fair', '4 - Poor', '5 - Critical', 'Belum Dinilai'];
    const tot = [0, 0, 0, 0, 0, 0, 0];

    const cellStyle = (ci, val) => {
      if (!val) return 'text-align:right;color:#cbd5e1';
      const cols = ['#047857', '#15803d', '#b45309', '#c2410c', '#b91c1c', '#64748b'];
      return `text-align:right;font-weight:700;cursor:pointer;color:${cols[ci]}`;
    };

    tb.innerHTML = ROWS.map(rw => {
      const sub = subList.filter(a => a.jenis === rw.key);
      const cnts = COLS.map(c => c === 'Belum Dinilai'
        ? sub.filter(a => a.inspStatus === 'Belum Terinspeksi').length
        : sub.filter(a => a.ahi === c).length);
      const rowTot = sub.length;
      const rowInsp = rowTot - cnts[5];
      const inspPct = rowTot ? ((rowInsp / rowTot) * 100).toFixed(1) + '%' : '-';
      const scored = sub.filter(a => HI_SCORE[a.ahi]);
      const hiAvg = scored.length ? (scored.reduce((s, a) => s + HI_SCORE[a.ahi], 0) / scored.length).toFixed(1) + '%' : '-';
      cnts.forEach((v, i) => tot[i] += v);
      tot[6] += rowTot;
      return `<tr>
        <td><strong>${esc(rw.label)}</strong></td>
        ${cnts.map((v, i) => `<td style="${cellStyle(i, v)}" data-pivj="${rw.key}" data-piva="${COLS[i]}">${v ? fmt(v) : ''}</td>`).join('')}
        <td style="text-align:right;font-weight:800;cursor:pointer;color:#0f2942" data-pivj="${rw.key}" data-piva="">${rowTot ? fmt(rowTot) : '0'}</td>
        <td style="text-align:right;font-weight:700;color:#0f766e">${inspPct}</td>
        <td style="text-align:right;font-weight:800;color:#0f2942">${hiAvg}</td>
      </tr>`;
    }).join('');

    const totInspPct = tot[6] ? (((tot[6] - tot[5]) / tot[6]) * 100).toFixed(1) + '%' : '-';
    const allScored = subList.filter(a => HI_SCORE[a.ahi]);
    const totHiAvg = allScored.length ? (allScored.reduce((s, a) => s + HI_SCORE[a.ahi], 0) / allScored.length).toFixed(1) + '%' : '-';
    tf.innerHTML = `<tr style="background:#e2e8f0;font-weight:800;border-top:2px solid #94a3b8;color:#0f172a">
      <td>Grand Total</td>
      ${tot.slice(0, 6).map(v => `<td style="text-align:right">${fmt(v)}</td>`).join('')}
      <td style="text-align:right">${fmt(tot[6])}</td>
      <td style="text-align:right">${totInspPct}</td>
      <td style="text-align:right">${totHiAvg}</td>
    </tr>`;

    tb.querySelectorAll('td[data-pivj]').forEach(td => {
      td.addEventListener('click', () => {
        if (!td.textContent.trim()) return;
        state.jenis = td.dataset.pivj;
        if (el('fJenis')) el('fJenis').value = state.jenis;
        if (reg === 'PLM') state.match = 'Cocok PST & PI';
        else if (reg === 'BABEL') state.match = 'Basis PI (Babel)';
        else state.match = '';
        if (el('fMatch')) el('fMatch').value = state.match;

        const a = td.dataset.piva;
        if (a === 'Belum Dinilai') { state.insp = 'Belum Terinspeksi'; state.ahi = ''; }
        else if (a) { state.ahi = a; state.insp = ''; }
        else { state.ahi = ''; state.insp = ''; }
        if (el('fAhi')) el('fAhi').value = state.ahi;
        if (el('fInsp')) el('fInsp').value = state.insp;
        state.page = 1;
        switchView('assets');
      });
    });
  }

  function renderOverview(list) {
    renderPivotAhiTable(list);
    renderMtuCards(list);
    // 1. Donut Status Pencocokan & Inspeksi
    const c1 = list.filter(a => a.matchStatus === 'Cocok PST & PI' && a.inspStatus === 'Sudah Terinspeksi').length;
    const c2 = list.filter(a => a.matchStatus === 'Cocok PST & PI' && a.inspStatus === 'Belum Terinspeksi').length;
    const c3 = list.filter(a => a.matchStatus !== 'Cocok PST & PI' && a.inspStatus === 'Sudah Terinspeksi').length;
    const c4 = list.filter(a => a.matchStatus !== 'Cocok PST & PI' && a.inspStatus === 'Belum Terinspeksi').length;
    mkChart('chMatchDonut', {
      type: 'doughnut',
      data: {
        labels: ['Palembang PST & PI (>0%)', 'Palembang PST & PI (0%)', 'Babel Basis PI (>0%)', 'Babel Basis PI (0%)'],
        datasets: [{ data: [c1, c2, c3, c4], backgroundColor: ['#10b981', '#ef4444', '#0284c7', '#f97316'], borderWidth: 2, borderColor: '#fff' }]
      },
      options: { responsive: true, maintainAspectRatio: false, cutout: '55%', plugins: { legend: { position: 'right', labels: { boxWidth: 11, font: { size: 11 } } } } }
    });

    // 2. Stacked Bar per ULTG
    const ultgs = [...new Set(list.map(a => a.ultg))].sort();
    mkChart('chUltgStack', {
      type: 'bar',
      data: {
        labels: ultgs.map(u => u.replace(/^ULTG\s+/, '')),
        datasets: [
          { label: 'Sudah Terinspeksi', data: ultgs.map(u => list.filter(a => a.ultg === u && a.inspStatus === 'Sudah Terinspeksi').length), backgroundColor: '#10b981' },
          { label: 'Belum Terinspeksi', data: ultgs.map(u => list.filter(a => a.ultg === u && a.inspStatus === 'Belum Terinspeksi').length), backgroundColor: '#ef4444' }
        ]
      },
      options: { responsive: true, maintainAspectRatio: false, scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true } }, plugins: { legend: { position: 'bottom', labels: { boxWidth: 11 } } } }
    });

    // 3. Top 10 Jenis Peralatan Belum Terinspeksi
    const jMap = {};
    list.filter(a => a.inspStatus === 'Belum Terinspeksi').forEach(a => jMap[a.jenis] = (jMap[a.jenis] || 0) + 1);
    const topJ = Object.entries(jMap).sort((a, b) => b[1] - a[1]).slice(0, 10);
    mkChart('chJenisUninsp', {
      type: 'bar',
      data: {
        labels: topJ.map(x => x[0]),
        datasets: [{ label: 'Belum Terinspeksi', data: topJ.map(x => x[1]), backgroundColor: '#f97316', borderRadius: 4 }]
      },
      options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, scales: { x: { beginAtZero: true } }, plugins: { legend: { display: false } } }
    });

    // 4. Top 12 GI Belum Terinspeksi
    const gMap = {};
    list.filter(a => a.inspStatus === 'Belum Terinspeksi').forEach(a => gMap[a.gi] = (gMap[a.gi] || 0) + 1);
    const topG = Object.entries(gMap).sort((a, b) => b[1] - a[1]).slice(0, 12);
    mkChart('chGiUninsp', {
      type: 'bar',
      data: {
        labels: topG.map(x => x[0].replace(/^GI[ST]?(ET)?\s+/i, '')),
        datasets: [{ label: 'Belum Terinspeksi', data: topG.map(x => x[1]), backgroundColor: '#dc2626', borderRadius: 4 }]
      },
      options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, scales: { x: { beginAtZero: true } }, plugins: { legend: { display: false } } }
    });

    // 5. Grafik HI / AHI Keseluruhan (Donut 5-Tier)
    const ahiCounts = AHI_ORDER.map(k => list.filter(a => a.ahi === k).length);
    let hiSum = 0, hiN = 0;
    list.forEach(a => { if (HI_SCORE[a.ahi] != null) { hiSum += HI_SCORE[a.ahi]; hiN++; } });
    const avgHiAll = hiN ? (hiSum / hiN).toFixed(1) : '0.0';
    if (el('hiAvgTag')) el('hiAvgTag').textContent = `Skor HI Rata-rata: ${avgHiAll}%`;
    mkChart('chHiDonut', {
      type: 'doughnut',
      data: {
        labels: AHI_ORDER,
        datasets: [{ data: ahiCounts, backgroundColor: AHI_ORDER.map(k => AHI_COLORS[k]), borderWidth: 2, borderColor: '#fff' }]
      },
      options: {
        responsive: true, maintainAspectRatio: false, cutout: '55%',
        onClick: (evt, elems) => {
          if (!elems.length) return;
          const picked = AHI_ORDER[elems[0].index];
          state.ahi = (state.ahi === picked) ? '' : picked;
          if (el('fAhi')) el('fAhi').value = state.ahi;
          switchView('assets');
        },
        plugins: { legend: { position: 'right', labels: { boxWidth: 11, font: { size: 11 } } } }
      }
    });

    // 6. Grafik HI / AHI per 9 MTU Utama (Stacked Bar)
    const MTU_ORDER = ['TRAFO', 'REAKTOR', 'CAPACITOR', 'LA', 'PMT', 'CT', 'CVT-PT', 'PMS', 'NGR', 'BATERE', 'RECTIFIER'];
    mkChart('chHiMtuStack', {
      type: 'bar',
      data: {
        labels: MTU_ORDER,
        datasets: AHI_ORDER.map(k => ({
          label: k,
          backgroundColor: AHI_COLORS[k],
          data: MTU_ORDER.map(m => list.filter(a => a.jenis === m && a.ahi === k).length)
        }))
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        onClick: (evt, elems) => {
          if (!elems.length) return;
          const m = MTU_ORDER[elems[0].index];
          const k = AHI_ORDER[elems[0].datasetIndex];
          state.jenis = m;
          state.ahi = k;
          if (el('fJenis')) el('fJenis').value = m;
          if (el('fAhi')) el('fAhi').value = k;
          state.page = 1;
          switchView('assets');
        },
        scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true } },
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10.5 } } } }
      }
    });

    // Rekap per 9 MTU Utama Table (urutan tetap + HI 5-tier + Skor HI % + baris TOTAL)
    const initHiObj = () => ({ tot: 0, insp: 0, un: 0, vg: 0, g: 0, f: 0, p: 0, c: 0, hiSum: 0, hiN: 0 });
    const addHi = (r, a) => {
      r.tot++;
      if (a.inspStatus === 'Sudah Terinspeksi') r.insp++; else r.un++;
      if (a.ahi === '1 - Very Good') r.vg++;
      else if (a.ahi === '2 - Good') r.g++;
      else if (a.ahi === '3 - Fair') r.f++;
      else if (a.ahi === '4 - Poor') r.p++;
      else if (a.ahi === '5 - Critical') r.c++;
      if (HI_SCORE[a.ahi] != null) { r.hiSum += HI_SCORE[a.ahi]; r.hiN++; }
    };
    const hiBadge = (hiSum, hiN) => {
      if (!hiN) return '<span class="pill pill-u">-</span>';
      const v = hiSum / hiN;
      const cls = v >= 75 ? 'pill-vg' : v >= 60 ? 'pill-m' : 'pill-vp';
      return `<span class="pill ${cls}">${v.toFixed(1)}%</span>`;
    };

    const jRekap = new Map();
    MTU_ORDER.forEach(m => jRekap.set(m, { jenis: m, ...initHiObj() }));
    for (const a of list) {
      if (!jRekap.has(a.jenis)) jRekap.set(a.jenis, { jenis: a.jenis, ...initHiObj() });
      addHi(jRekap.get(a.jenis), a);
    }
    const rows = [...jRekap.values()].filter(r => !state.jenis || r.tot > 0);
    const sumJ = rows.reduce((acc, r) => ({
      tot: acc.tot + r.tot, insp: acc.insp + r.insp, un: acc.un + r.un,
      vg: acc.vg + r.vg, g: acc.g + r.g, f: acc.f + r.f, p: acc.p + r.p, c: acc.c + r.c,
      hiSum: acc.hiSum + r.hiSum, hiN: acc.hiN + r.hiN
    }), initHiObj());

    if (el('tbJenisRekap')) {
    el('tbJenisRekap').innerHTML = rows.map(r => {
      const pNum = r.tot ? ((r.insp / r.tot) * 100) : 0;
      const p = pNum.toFixed(1);
      const col = pNum >= 95 ? '#16a34a' : pNum >= 80 ? '#eab308' : '#dc2626';
      return `
        <tr data-pick-jenis="${esc(r.jenis)}">
          <td><strong>${esc(r.jenis)}</strong></td>
          <td><strong>${fmt(r.tot)}</strong></td>
          <td><span class="pill pill-vg">${fmt(r.insp)}</span></td>
          <td>${r.un ? `<span class="pill pill-vp">${fmt(r.un)}</span>` : '<span class="pill pill-g">0</span>'}</td>
          <td><span class="pct-bar-wrap"><span class="pct-bar-fill" style="width:${p}%;background:${col}"></span></span><strong>${p}%</strong></td>
          <td>${r.vg ? `<span class="pill pill-vg" data-tier="1 - Very Good" style="cursor:pointer" title="Klik lihat unit 1 - Very Good">${fmt(r.vg)}</span>` : '0'}</td>
          <td>${r.g ? `<span class="pill pill-g" data-tier="2 - Good" style="cursor:pointer" title="Klik lihat unit 2 - Good">${fmt(r.g)}</span>` : '0'}</td>
          <td>${r.f ? `<span class="pill pill-m" data-tier="3 - Fair" style="cursor:pointer" title="Klik lihat unit 3 - Fair">${fmt(r.f)}</span>` : '0'}</td>
          <td>${r.p ? `<span class="pill pill-p" data-tier="4 - Poor" style="cursor:pointer" title="Klik lihat unit 4 - Poor">${fmt(r.p)}</span>` : '0'}</td>
          <td>${r.c ? `<span class="pill pill-vp" data-tier="5 - Critical" style="cursor:pointer" title="Klik lihat unit 5 - Critical">${fmt(r.c)}</span>` : '0'}</td>
          <td>${hiBadge(r.hiSum, r.hiN)}</td>
        </tr>
      `;
    }).join('');
    if (el('tfJenisRekap')) {
      const pTot = sumJ.tot ? ((sumJ.insp / sumJ.tot) * 100).toFixed(1) : '0.0';
      const cTot = Number(pTot) >= 95 ? '#16a34a' : Number(pTot) >= 80 ? '#eab308' : '#dc2626';
      el('tfJenisRekap').innerHTML = `
        <tr style="background:#f1f5f9;font-weight:800;border-top:2px solid #cbd5e1">
          <td>TOTAL 9 MTU UTAMA</td>
          <td>${fmt(sumJ.tot)}</td>
          <td><span class="pill pill-vg">${fmt(sumJ.insp)}</span></td>
          <td><span class="pill pill-vp">${fmt(sumJ.un)}</span></td>
          <td><span class="pct-bar-wrap"><span class="pct-bar-fill" style="width:${pTot}%;background:${cTot}"></span></span><strong>${pTot}%</strong></td>
          <td>${fmt(sumJ.vg)}</td>
          <td>${fmt(sumJ.g)}</td>
          <td>${fmt(sumJ.f)}</td>
          <td>${fmt(sumJ.p)}</td>
          <td>${fmt(sumJ.c)}</td>
          <td>${hiBadge(sumJ.hiSum, sumJ.hiN)}</td>
        </tr>
      `;
    }
    el('tbJenisRekap').querySelectorAll('tr[data-pick-jenis]').forEach(tr => {
      tr.addEventListener('click', e => {
        const j = tr.dataset.pickJenis;
        const tierEl = e.target.closest('[data-tier]');
        if (tierEl) {
          state.jenis = j;
          state.ahi = tierEl.dataset.tier;
          el('fJenis').value = j;
          if (el('fAhi')) el('fAhi').value = state.ahi;
          state.page = 1;
          switchView('assets');
          return;
        }
        state.jenis = (state.jenis === j) ? '' : j;
        el('fJenis').value = state.jenis;
        renderAll();
      });
    });
    }

    // Rekap per ULTG Terpadu (Klik baris ULTG untuk expand rincian 9 Jenis MTU + klik angka AHI untuk drill-down)
    const uRekap = new Map();
    for (const a of list) {
      if (!uRekap.has(a.ultg)) uRekap.set(a.ultg, { ultg: a.ultg, basis: a.matchStatus, ...initHiObj(), byJenis: new Map() });
      const ur = uRekap.get(a.ultg);
      addHi(ur, a);
      if (!ur.byJenis.has(a.jenis)) ur.byJenis.set(a.jenis, { jenis: a.jenis, ...initHiObj() });
      addHi(ur.byJenis.get(a.jenis), a);
    }
    const uRows = [...uRekap.values()].sort((a, b) => (b.un - a.un) || a.ultg.localeCompare(b.ultg));
    const mkTierPill = (val, u, j, tier, cls) => {
      if (!val) return '<span style="color:#cbd5e1">0</span>';
      return `<span class="pill ${cls}" data-pu="${esc(u)}" data-pj="${esc(j)}" data-pt="${esc(tier)}" style="cursor:pointer" title="Klik lihat ${val} unit (${esc(u)}${j ? ' • ' + esc(j) : ''} • ${esc(tier || 'Semua')})">${fmt(val)}</span>`;
    };
    if (el('tbUltgRekap')) {
      let uHtml = '';
      uRows.forEach(r => {
        const isOpen = expandedUltgs.has(r.ultg) || uRows.length === 1;
        const pNum = r.tot ? ((r.insp / r.tot) * 100) : 0;
        const p = pNum.toFixed(1);
        const col = pNum >= 95 ? '#16a34a' : pNum >= 80 ? '#eab308' : '#dc2626';
        uHtml += `
          <tr data-toggle-ultg="${esc(r.ultg)}" style="cursor:pointer;${isOpen ? 'background:#f0f9ff;' : ''}">
            <td style="white-space:nowrap"><span style="display:inline-block;width:18px;font-weight:800;color:var(--cyan)">${isOpen ? '▾' : '▸'}</span><strong>${esc(r.ultg)}</strong></td>
            <td>${matchPill(r.basis)}</td>
            <td><strong>${fmt(r.tot)}</strong></td>
            <td><span class="pill pill-vg">${fmt(r.insp)}</span></td>
            <td>${mkTierPill(r.un, r.ultg, '', 'Belum Dinilai', 'pill-vp')}</td>
            <td><span class="pct-bar-wrap"><span class="pct-bar-fill" style="width:${p}%;background:${col}"></span></span><strong>${p}%</strong></td>
            <td>${mkTierPill(r.vg, r.ultg, '', '1 - Very Good', 'pill-vg')}</td>
            <td>${mkTierPill(r.g,  r.ultg, '', '2 - Good',      'pill-g')}</td>
            <td>${mkTierPill(r.f,  r.ultg, '', '3 - Fair',      'pill-m')}</td>
            <td>${mkTierPill(r.p,  r.ultg, '', '4 - Poor',      'pill-p')}</td>
            <td>${mkTierPill(r.c,  r.ultg, '', '5 - Critical',  'pill-vp')}</td>
            <td>${hiBadge(r.hiSum, r.hiN)}</td>
          </tr>
        `;
        if (isOpen) {
          const jList = MTU_ORDER.map(m => r.byJenis.get(m)).filter(x => x && x.tot > 0);
          jList.forEach(jr => {
            const jpNum = jr.tot ? ((jr.insp / jr.tot) * 100) : 0;
            const jp = jpNum.toFixed(1);
            const jcol = jpNum >= 95 ? '#16a34a' : jpNum >= 80 ? '#eab308' : '#dc2626';
            uHtml += `
              <tr style="background:#f8fafc;font-size:11.5px">
                <td style="padding-left:32px;color:#334155">&#8627; <strong>${esc(jr.jenis)}</strong></td>
                <td style="color:#94a3b8;font-size:11px">Rincian ${esc(r.ultg.replace(/^ULTG\s+/, ''))}</td>
                <td>${fmt(jr.tot)}</td>
                <td>${fmt(jr.insp)}</td>
                <td>${mkTierPill(jr.un, r.ultg, jr.jenis, 'Belum Dinilai', 'pill-vp')}</td>
                <td><span class="pct-bar-wrap"><span class="pct-bar-fill" style="width:${jp}%;background:${jcol}"></span></span>${jp}%</td>
                <td>${mkTierPill(jr.vg, r.ultg, jr.jenis, '1 - Very Good', 'pill-vg')}</td>
                <td>${mkTierPill(jr.g,  r.ultg, jr.jenis, '2 - Good',      'pill-g')}</td>
                <td>${mkTierPill(jr.f,  r.ultg, jr.jenis, '3 - Fair',      'pill-m')}</td>
                <td>${mkTierPill(jr.p,  r.ultg, jr.jenis, '4 - Poor',      'pill-p')}</td>
                <td>${mkTierPill(jr.c,  r.ultg, jr.jenis, '5 - Critical',  'pill-vp')}</td>
                <td>${hiBadge(jr.hiSum, jr.hiN)}</td>
              </tr>
            `;
          });
        }
      });
      el('tbUltgRekap').innerHTML = uHtml;
      el('tbUltgRekap').querySelectorAll('tr[data-toggle-ultg]').forEach(tr => {
        tr.addEventListener('click', e => {
          if (e.target.closest('[data-pu]')) return;
          const u = tr.dataset.toggleUltg;
          if (expandedUltgs.has(u)) expandedUltgs.delete(u);
          else expandedUltgs.add(u);
          renderAll();
        });
      });
      el('tbUltgRekap').querySelectorAll('[data-pu]').forEach(pill => {
        pill.addEventListener('click', e => {
          e.stopPropagation();
          state.ultg = pill.dataset.pu;
          state.jenis = pill.dataset.pj;
          state.ahi = pill.dataset.pt;
          el('fUltg').value = state.ultg;
          updateGiDropdown();
          el('fJenis').value = state.jenis;
          if (el('fAhi')) el('fAhi').value = state.ahi;
          state.page = 1;
          switchView('assets');
        });
      });
    }
    if (el('btnToggleAllUltg')) {
      el('btnToggleAllUltg').textContent = expandedUltgs.size >= uRows.length && uRows.length > 0 ? 'Lipat Semua ULTG' : 'Buka Semua ULTG';
    }
    if (el('tfUltgRekap')) {
      const pTot = sumJ.tot ? ((sumJ.insp / sumJ.tot) * 100).toFixed(1) : '0.0';
      const cTot = Number(pTot) >= 95 ? '#16a34a' : Number(pTot) >= 80 ? '#eab308' : '#dc2626';
      el('tfUltgRekap').innerHTML = `
        <tr style="background:#f1f5f9;font-weight:800;border-top:2px solid #cbd5e1">
          <td>TOTAL UPT PALEMBANG</td>
          <td>PST &amp; PI + Basis PI Babel</td>
          <td>${fmt(sumJ.tot)}</td>
          <td><span class="pill pill-vg">${fmt(sumJ.insp)}</span></td>
          <td><span class="pill pill-vp">${fmt(sumJ.un)}</span></td>
          <td><span class="pct-bar-wrap"><span class="pct-bar-fill" style="width:${pTot}%;background:${cTot}"></span></span><strong>${pTot}%</strong></td>
          <td>${fmt(sumJ.vg)}</td>
          <td>${fmt(sumJ.g)}</td>
          <td>${fmt(sumJ.f)}</td>
          <td>${fmt(sumJ.p)}</td>
          <td>${fmt(sumJ.c)}</td>
          <td>${hiBadge(sumJ.hiSum, sumJ.hiN)}</td>
        </tr>
      `;
    }

    // Daftar langsung MTU yang Belum Terinspeksi di halaman Overview
    const uninspList = list.filter(a => a.inspStatus === 'Belum Terinspeksi');
    if (el('ovUninspCnt')) el('ovUninspCnt').textContent = fmt(uninspList.length);
    if (el('btnOnlyPstMatch')) {
      el('btnOnlyPstMatch').textContent = state.match === 'Cocok PST & PI'
        ? '✓ Palembang (PST & PI)'
        : 'Palembang (PST & PI)';
    }
    if (el('btnOnlyBabel')) {
      el('btnOnlyBabel').textContent = state.match === 'Basis PI (Babel)'
        ? '✓ Babel (Basis PI 0%)'
        : 'Babel (Basis PI 0%)';
    }
    if (el('tbOvUninsp')) {
      el('tbOvUninsp').innerHTML = uninspList.map((a, i) => `
        <tr data-ouidx="${i}" style="cursor:pointer" title="Klik untuk melihat detail & hasil uji aset">
          <td>${i + 1}</td>
          <td><strong>${esc(a.jenis)}</strong></td>
          <td>${assetStatusPill(a)}</td>
          <td>${matchPill(a.matchStatus)}</td>
          <td>${esc(a.ultg)}</td>
          <td><strong>${esc(a.gi)}</strong></td>
          <td class="col-wrap">${esc(a.bay)}</td>
          <td>${esc(a.ph)}</td>
          <td style="font-family:monospace;font-size:11px">${esc(a.tid)}</td>
          <td>${esc(a.merk)} ${a.tipe !== '-' ? '/ ' + esc(a.tipe) : ''}</td>
        </tr>
      `).join('') || '<tr><td colspan="10" style="text-align:center;color:#15803d;font-weight:600;padding:20px">Seluruh MTU Utama pada filter ini sudah terinspeksi 100%!</td></tr>';
      el('tbOvUninsp').querySelectorAll('tr[data-ouidx]').forEach(tr => {
        tr.addEventListener('click', () => openAssetModal(uninspList[Number(tr.dataset.ouidx)]));
      });
    }
  }

  function renderBays(bays) {
    const shown = state.onlyUninspBay ? bays.filter(b => b.uninspected > 0) : bays;
    el('bayCountInfo').textContent = `Menampilkan ${fmt(shown.length)} bay`;
    el('tbBayList').innerHTML = shown.map((b, i) => {
      const col = b.pct >= 90 ? '#16a34a' : b.pct >= 60 ? '#eab308' : '#dc2626';
      return `
        <tr data-bidx="${i}">
          <td>${i + 1}</td>
          <td>${esc(b.ultg)}</td>
          <td><strong>${esc(b.gi)}</strong></td>
          <td><strong>${esc(b.bay)}</strong></td>
          <td>${fmt(b.total)}</td>
          <td>${fmt(b.inspected)}</td>
          <td>${b.uninspected ? `<span class="pill pill-vp">${fmt(b.uninspected)}</span>` : '<span class="pill pill-vg">0</span>'}</td>
          <td><span class="pct-bar-wrap"><span class="pct-bar-fill" style="width:${b.pct}%;background:${col}"></span></span><strong>${b.pct}%</strong></td>
          <td class="col-wrap">${esc(b.uninspList)}</td>
        </tr>
      `;
    }).join('') || '<tr><td colspan="9" style="text-align:center;color:#64748b;padding:24px">Tidak ada bay yang cocok dengan filter.</td></tr>';

    el('tbBayList').querySelectorAll('tr[data-bidx]').forEach(tr => {
      tr.addEventListener('click', () => openBayModal(shown[Number(tr.dataset.bidx)]));
    });
  }

  function openBayModal(b) {
    if (!b) return;
    el('mBayTitle').textContent = `${b.gi} — ${b.bay}`;
    el('mBaySub').textContent = `${b.ultg} • Total: ${fmt(b.total)} aset • Sudah Inspeksi: ${fmt(b.inspected)} • Belum Terinspeksi: ${fmt(b.uninspected)} (${b.pct}%)`;
    const items = sortBySeverity(b.items);
    el('tbModalBay').innerHTML = items.map((a, i) => `
      <tr data-mbidx="${i}" style="cursor:pointer" title="Klik untuk melihat detail & hasil uji aset">
        <td>${i + 1}</td>
        <td>${inspPill(a.inspStatus)}</td>
        <td>${matchPill(a.matchStatus)}</td>
        <td><strong>${esc(a.jenis)}</strong> <span style="font-size:10px;color:#0284c7;font-weight:600">&#9656;</span></td>
        <td style="font-family:monospace;font-size:11px">${esc(a.tid)}</td>
        <td>${esc(a.merk)} ${a.tipe !== '-' ? '/ ' + esc(a.tipe) : ''}</td>
        <td>${esc(a.sn)}</td>
        <td>${esc(a.ph)}</td>
        <td>${ahiPill(a.ahi)}</td>
        <td>${a.kdPct}%</td>
      </tr>
    `).join('');
    el('tbModalBay').querySelectorAll('tr[data-mbidx]').forEach(tr => {
      tr.addEventListener('click', () => {
        el('bayModal').classList.add('hidden');
        openAssetModal(items[Number(tr.dataset.mbidx)]);
      });
    });
    el('bayModal').classList.remove('hidden');
  }

  function parseTriggers(trigStr, fallbackAhi) {
    if (!trigStr || trigStr === '-') return [];
    // Split on "), " boundary between trigger items
    const rawParts = String(trigStr).split(/\)\s*,\s*/).map(s => s.trim()).filter(Boolean);
    return rawParts.map(part => {
      const clean = part.endsWith(')') ? part.slice(0, -1) : part;
      const idx = clean.lastIndexOf('(');
      if (idx === -1) return { param: clean, val: '-', ahi: fallbackAhi };
      const param = clean.slice(0, idx).trim();
      const inside = clean.slice(idx + 1).trim();
      const mAhi = inside.match(/(1 - Very Good|2 - Good|3 - Fair|4 - Poor|5 - Critical)/i);
      const ahi = mAhi ? mAhi[1] : fallbackAhi;
      const val = mAhi ? inside.replace(mAhi[0], '').replace(/,\s*$/, '').trim() || '-' : inside;
      return { param, val, ahi };
    });
  }

  function openAssetModal(a) {
    if (!a) return;
    el('mAssetTitle').textContent = `${a.gi} — ${a.bay}`;
    el('mAssetSub').textContent = `${a.ultg} • ${a.jenis} (${a.jenisRaw}) • Fasa: ${a.ph} • Tegangan: ${a.teg}`;
    const trigs = parseTriggers(a.trig, a.ahi);
    el('mAssetCards').innerHTML = `
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px">
        <div style="font-size:10.5px;font-weight:700;color:#64748b;text-transform:uppercase">Klasifikasi HI / AHI</div>
        <div style="margin-top:6px">${ahiPill(a.ahi)}</div>
      </div>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px">
        <div style="font-size:10.5px;font-weight:700;color:#64748b;text-transform:uppercase">Kualitas Data PI</div>
        <div style="font-size:18px;font-weight:800;color:var(--navy);margin-top:4px">${a.kdPct}%</div>
      </div>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px">
        <div style="font-size:10.5px;font-weight:700;color:#64748b;text-transform:uppercase">Basis Pencocokan</div>
        <div style="margin-top:6px">${matchPill(a.matchStatus)}</div>
      </div>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px">
        <div style="font-size:10.5px;font-weight:700;color:#64748b;text-transform:uppercase">Komponen Pemicu</div>
        <div style="font-size:18px;font-weight:800;color:${trigs.length ? '#dc2626' : '#16a34a'};margin-top:4px">${trigs.length} parameter</div>
      </div>
    `;
    if (trigs.length) {
      el('tbAssetTrig').innerHTML = trigs.map((t, i) => `
        <tr data-tidx="${i}" style="cursor:pointer" title="Klik untuk melihat detail hasil & riwayat parameter ini">
          <td>${i + 1}</td>
          <td><strong>${esc(t.param)}</strong> <span style="font-size:10.5px;color:#0284c7;font-weight:600;margin-left:4px">&#9656; detail</span></td>
          <td><strong>${esc(t.val)}</strong></td>
          <td>${ahiPill(t.ahi)}</td>
        </tr>
      `).join('');
    } else if (a.inspStatus === 'Belum Terinspeksi') {
      el('tbAssetTrig').innerHTML = '<tr><td colspan="4" style="text-align:center;color:#b91c1c;font-weight:600;padding:16px">Peralatan ini belum memiliki data inspeksi pada Power Inspect (Kualitas Data 0% / AHI Belum Dinilai).</td></tr>';
    } else {
      el('tbAssetTrig').innerHTML = '<tr><td colspan="4" style="text-align:center;color:#15803d;font-weight:600;padding:16px">Tidak ada parameter pemicu anomali — seluruh komponen uji berada dalam batas normal (' + esc(a.ahi) + ').</td></tr>';
    }
    const H = window.PI_HI_HISTORY;
    const histItems = (H && H.changes) ? H.changes.filter(c => String(c.tid) === String(a.tid)) : [];
    const sortedHist = [...histItems].sort((x, y) => String(x.date).localeCompare(String(y.date)));

    const renderTrigMiniTable = (trigStr, fallbackAhi) => {
      const list = parseTriggers(trigStr, fallbackAhi);
      if (!list.length) return '<div style="font-size:11.5px;color:#64748b;padding:6px 2px">Tidak ada parameter pemicu tercatat.</div>';
      const explainFactor = (param, val) => {
        const p = String(param || '').toLowerCase();
        const n = parseFloat(String(val || '').replace(',', '.'));
        if (p.includes('oltc') && p.includes('minyak')) {
          if (Number.isFinite(n) && n < 30) return 'BDV Minyak OLTC (kV) — di bawah ambang Critical (< 30 kV)';
          if (Number.isFinite(n) && n >= 30) return 'Kadar Air Minyak OLTC (ppm) — melebihi ambang (> 40 ppm)';
        }
        if (p.includes('dga')) return 'Gas DGA Maintank (ppm) — melampaui batas Norm AHI';
        if (p.includes('polarisasi') || p.includes('isolasi')) {
          if (Number.isFinite(n) && n > 0 && n < 5) return 'Index Polarisasi (PI) — di bawah batas normal (< 1,25 Poor / < 1,0 Critical)';
          return 'Tahanan Isolasi (MΩ) — di bawah ambang standar';
        }
        if (p.includes('tan delta')) return 'Tan Delta (%) — degradasi isolasi (> 1,0% Critical)';
        if (p.includes('keserempakan')) return 'Selisih waktu antar fasa (ms) — melebihi batas (> 4 ms Critical)';
        if (p.includes('kontak')) return 'Tahanan Kontak (µΩ) — melebihi batas (> 200 µΩ Critical)';
        if (p.includes('sf6') || p.includes('dew point') || p.includes('purity') || p.includes('moisture')) return 'Kualitas Gas SF6 — melampaui batas standar';
        if (p.includes('bocor') || p.includes('lcm')) return 'Arus Bocor LA (µA) — melampaui batas standar';
        if (p.includes('minyak') && p.includes('karakteristik')) return 'Karakteristik Minyak Maintank (BDV / Kadar Air / Asam / IFT)';
        return '';
      };
      return `<table style="width:100%;font-size:11px;border-collapse:collapse;margin-top:4px">
        <thead><tr style="background:#f1f5f9;color:#334155"><th style="padding:4px 6px;text-align:left">Parameter &amp; Faktor Pemicu</th><th style="padding:4px 6px;text-align:left">Nilai</th><th style="padding:4px 6px;text-align:left">AHI</th></tr></thead>
        <tbody>${list.map(x => {
          const isCrit = /5\s*-\s*crit/i.test(x.ahi || '');
          const isPoor = /4\s*-\s*poor/i.test(x.ahi || '');
          const rowBg = isCrit ? 'background:#fef2f2;' : (isPoor ? 'background:#fff7ed;' : '');
          const note = explainFactor(x.param, x.val);
          return `<tr style="border-top:1px solid #e2e8f0;${rowBg}"><td style="padding:5px 6px"><strong>${esc(x.param)}</strong>${note ? `<div style="font-size:10px;color:${isCrit ? '#b91c1c' : '#475569'};margin-top:2px">${esc(note)}</div>` : ''}</td><td style="padding:5px 6px;font-weight:700;color:${isCrit ? '#b91c1c' : '#0f172a'}">${esc(x.val)}</td><td style="padding:5px 6px">${ahiPill(x.ahi)}</td></tr>`;
        }).join('')}</tbody>
      </table>`;
    };

    const showAssetDetailPanel = (html) => {
      const box = el('mAssetClickDetail');
      if (!box) return;
      box.innerHTML = html;
      box.style.display = 'block';
      box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    };

    const openHistDetail = (c) => {
      if (!c) return;
      const oldT = c.oldTrig || '-';
      const newT = c.newTrig || c.trig || '-';
      const oldKdTxt = c.oldKd != null ? `${c.oldKd}%` : '-';
      const newKdTxt = c.newKd != null ? `${c.newKd}%` : '-';
      const newParsed = parseTriggers(newT, c.newAhi);
      const critItems = newParsed.filter(x => /5\s*-\s*crit/i.test(x.ahi || ''));
      const poorItems = newParsed.filter(x => /4\s*-\s*poor/i.test(x.ahi || ''));
      const mainItems = critItems.length ? critItems : poorItems;
      const mainBanner = mainItems.length ? `
        <div style="margin-bottom:8px;background:${critItems.length ? '#fef2f2' : '#fff7ed'};border:1px solid ${critItems.length ? '#fca5a5' : '#fdba74'};border-left:4px solid ${critItems.length ? '#dc2626' : '#ea580c'};border-radius:7px;padding:8px 11px;font-size:11.5px;color:${critItems.length ? '#991b1b' : '#9a3412'}">
          <div style="font-weight:800;margin-bottom:3px">&#9888;&#65039; Faktor Utama Penyebab ${esc(c.newAhi)}:</div>
          <div>${mainItems.map(x => `<strong>${esc(x.param)}</strong> = <strong>${esc(x.val)}</strong> (${esc(x.ahi)})`).join(' &bull; ')}</div>
          ${a.trTrig && a.trTrig !== '-' ? `<div style="margin-top:3px;font-size:11px;color:#7f1d1d">Detail Parameter Uji MTU: <strong>${esc(a.trTrig)}</strong></div>` : ''}
        </div>` : '';
      showAssetDetailPanel(`
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px">
          <div style="font-size:12.5px;font-weight:800;color:var(--navy)">Detail Perbandingan Hasil Snapshot: ${esc(c.prevDate || '-')} &rarr; ${esc(c.date)}</div>
          <button type="button" id="btnCloseClickDetail" style="border:1px solid #cbd5e1;background:#fff;border-radius:6px;padding:2px 8px;font-size:11px;cursor:pointer;color:#475569">Tutup &times;</button>
        </div>
        ${mainBanner}
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px">
          <div style="background:#fff;border:1px solid #e2e8f0;border-radius:8px;padding:9px 10px">
            <div style="font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;margin-bottom:4px">Sebelum (${esc(c.prevDate || '-')})</div>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:4px">
              ${ahiPill(c.oldAhi)} <span style="font-size:11px;color:#475569">Kualitas Data: <strong>${esc(oldKdTxt)}</strong></span>
            </div>
            ${renderTrigMiniTable(oldT, c.oldAhi)}
          </div>
          <div style="background:#fff;border:1px solid #bae6fd;border-radius:8px;padding:9px 10px">
            <div style="font-size:11px;font-weight:700;color:#0369a1;text-transform:uppercase;margin-bottom:4px">Sesudah (${esc(c.date)})</div>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:4px">
              ${ahiPill(c.newAhi)} <span style="font-size:11px;color:#475569">Kualitas Data: <strong>${esc(newKdTxt)}</strong></span>
            </div>
            ${renderTrigMiniTable(newT, c.newAhi)}
          </div>
        </div>
        ${c.rec ? `<div style="margin-top:8px;background:#fefce8;border:1px solid #fde68a;border-radius:7px;padding:7px 10px;font-size:11.5px;color:#854d0e"><strong>Rekomendasi Tindak Lanjut:</strong> ${esc(c.rec)}</div>` : ''}
      `);
      if (el('btnCloseClickDetail')) el('btnCloseClickDetail').onclick = () => { el('mAssetClickDetail').style.display = 'none'; };
    };

    const openParamDetail = (t) => {
      if (!t) return;
      const pKey = t.param.toLowerCase();
      const matchedHist = sortedHist.filter(c => `${c.oldTrig || ''} ${c.newTrig || ''} ${c.trig || ''}`.toLowerCase().includes(pKey));
      const latestRec = (histItems[0] && histItems[0].rec) || ((H && H.actionPlan) ? (H.actionPlan.find(x => String(x.tid) === String(a.tid))?.rec || '') : '');
      const histRows = matchedHist.map(c => {
        const prevP = parseTriggers(c.oldTrig || '-', c.oldAhi).find(x => x.param.toLowerCase() === pKey);
        const curP = parseTriggers(c.newTrig || c.trig || '-', c.newAhi).find(x => x.param.toLowerCase() === pKey);
        return `<tr style="border-top:1px solid #e2e8f0">
          <td style="padding:5px 7px;white-space:nowrap">${esc(c.prevDate || '-')} &rarr; <strong>${esc(c.date)}</strong></td>
          <td style="padding:5px 7px">${prevP ? `<strong>${esc(prevP.val)}</strong> (${ahiPill(prevP.ahi)})` : '<span style="color:#94a3b8">-</span>'}</td>
          <td style="padding:5px 7px">${curP ? `<strong>${esc(curP.val)}</strong> (${ahiPill(curP.ahi)})` : '<span style="color:#94a3b8">Normal / hilang</span>'}</td>
        </tr>`;
      }).join('');
      showAssetDetailPanel(`
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px">
          <div style="font-size:12.5px;font-weight:800;color:var(--navy)">Detail Hasil Parameter: ${esc(t.param)}</div>
          <button type="button" id="btnCloseClickDetail" style="border:1px solid #cbd5e1;background:#fff;border-radius:6px;padding:2px 8px;font-size:11px;cursor:pointer;color:#475569">Tutup &times;</button>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;background:#fff;border:1px solid #e2e8f0;border-radius:8px;padding:8px 10px;font-size:12px;margin-bottom:8px">
          <span><strong>Nilai / Temuan Terkini:</strong> <span style="color:#b91c1c;font-weight:800">${esc(t.val)}</span></span>
          <span><strong>Klasifikasi AHI:</strong> ${ahiPill(t.ahi)}</span>
          <span><strong>Kualitas Data PI:</strong> ${a.kdPct}%</span>
        </div>
        ${matchedHist.length ? `
          <div style="font-size:11.5px;font-weight:700;color:#334155;margin-bottom:4px">Riwayat Nilai Parameter Ini (${matchedHist.length} perubahan):</div>
          <div style="border:1px solid #e2e8f0;border-radius:7px;overflow:hidden;background:#fff;margin-bottom:8px">
            <table style="width:100%;font-size:11px;border-collapse:collapse">
              <thead><tr style="background:#f1f5f9;color:#334155"><th style="padding:5px 7px;text-align:left">Periode Snapshot</th><th style="padding:5px 7px;text-align:left">Nilai Sebelum</th><th style="padding:5px 7px;text-align:left">Nilai Sesudah</th></tr></thead>
              <tbody>${histRows}</tbody>
            </table>
          </div>
        ` : `<div style="font-size:11.5px;color:#64748b;margin-bottom:8px">Parameter ini belum tercatat mengalami perubahan nilai antar snapshot perubahan AHI 2026.</div>`}
        ${latestRec ? `<div style="background:#fefce8;border:1px solid #fde68a;border-radius:7px;padding:7px 10px;font-size:11.5px;color:#854d0e"><strong>Rekomendasi Tindak Lanjut:</strong> ${esc(latestRec)}</div>` : ''}
      `);
      if (el('btnCloseClickDetail')) el('btnCloseClickDetail').onclick = () => { el('mAssetClickDetail').style.display = 'none'; };
    };

    if (el('mAssetTrendBox')) {
      let extraHtml = `<div id="mAssetClickDetail" style="display:none;margin-bottom:12px;background:#f0f9ff;border:1.5px solid #38bdf8;border-radius:10px;padding:10px 12px"></div>`;
      // 1. Riwayat Perubahan Status HI Aset Ini (Status Sebelumnya -> Sesudah)
      const dirBadge = d => d === 'MEMBURUK' ? '<span class="pill pill-vp">MEMBURUK &#8595;</span>'
        : d === 'MEMBAIK' ? '<span class="pill pill-vg">MEMBAIK &#8593;</span>'
        : '<span class="pill pill-blue">' + esc(d) + '</span>';
      if (histItems.length) {
        extraHtml += `
          <div style="margin-bottom:12px">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;flex-wrap:wrap">
              <div style="font-size:13px;font-weight:700;color:var(--navy)">Grafik Tren Perubahan Status HI Aset Ini (${histItems.length} perubahan)</div>
              <div style="font-size:11px;color:#64748b">Klik titik grafik atau baris tabel untuk detail hasil &bull; Atas = Membaik (1-VG) &bull; Bawah = Memburuk (5-Crit)</div>
            </div>
            <div style="background:#fff;border:1px solid #e2e8f0;border-radius:8px;padding:10px 12px;margin-bottom:10px">
              <div style="height:195px;position:relative"><canvas id="chAssetHistTrend" style="cursor:pointer"></canvas></div>
            </div>
            <div style="font-size:13px;font-weight:700;color:var(--navy);margin-bottom:6px">Riwayat Perubahan Status HI Aset Ini (${histItems.length} perubahan — Klik baris untuk detail Sebelum &rarr; Sesudah)</div>
            <div style="border:1px solid #e2e8f0;border-radius:8px;overflow:hidden">
              <table style="width:100%;font-size:11.5px;border-collapse:collapse">
                <thead>
                  <tr style="background:#0f2942;color:#fff">
                    <th style="padding:6px 8px;text-align:left">Tgl Sebelum &rarr; Berubah</th>
                    <th style="padding:6px 8px;text-align:left">Arah</th>
                    <th style="padding:6px 8px;text-align:left">Status Sebelumnya</th>
                    <th style="padding:6px 8px;text-align:left">Status Sesudah</th>
                    <th style="padding:6px 8px;text-align:left">Pemicu</th>
                  </tr>
                </thead>
                <tbody id="tbAssetHist">
                  ${histItems.map((c, idx) => `
                    <tr data-hidx="${idx}" style="border-top:1px solid #e2e8f0;cursor:pointer" title="Klik untuk melihat perbandingan hasil Sebelum vs Sesudah">
                      <td style="padding:6px 8px;white-space:nowrap">${esc(c.prevDate || '-')} &rarr; <strong>${esc(c.date)}</strong> <span style="font-size:10px;color:#0284c7;font-weight:600">&#9656;</span></td>
                      <td style="padding:6px 8px;white-space:nowrap">${dirBadge(c.dir)}</td>
                      <td style="padding:6px 8px">${ahiPill(c.oldAhi)}</td>
                      <td style="padding:6px 8px">${ahiPill(c.newAhi)}</td>
                      <td style="padding:6px 8px;color:#c2410c;font-weight:600">${esc(c.trig || '-')}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>`;
      } else {
        extraHtml += `
          <div style="margin-bottom:12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:9px 12px;font-size:12px;color:#475569">
            <strong>Riwayat Status HI Sebelumnya:</strong> Stabil pada ${ahiPill(a.ahi)} (belum ada perubahan kelas AHI antar snapshot Power Inspect 2026).
          </div>`;
      }
      // 2. Hasil Uji 3 Periode (Trend Pengujian MTU — Norm AHI 2024)
      const mtuList = (window.MTU_DASHBOARD_DATA && Array.isArray(window.MTU_DASHBOARD_DATA.assets)) ? window.MTU_DASHBOARD_DATA.assets : [];
      const mtuRec = a.trId ? mtuList.find(x => x.id === a.trId) : null;
      const mtuMetrics = (mtuRec && Array.isArray(mtuRec.m))
        ? mtuRec.m.filter(m => [m.p3, m.p2, m.p1].some(v => v !== null && v !== undefined && String(v).trim() !== '' && String(v).trim() !== '-'))
        : [];
      if (mtuRec || (a.trAhi && a.trAhi !== 'Tidak di Trend')) {
        const d3Lbl = (mtuRec && mtuRec.d3 && mtuRec.d3 !== '-') ? mtuRec.d3 : '-';
        const d2Lbl = (mtuRec && mtuRec.d2 && mtuRec.d2 !== '-') ? mtuRec.d2 : '-';
        const d1Lbl = (mtuRec && mtuRec.d1 && mtuRec.d1 !== '-') ? mtuRec.d1 : (a.trDate || '-');
        extraHtml += `
          <div style="margin-top:12px">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;flex-wrap:wrap">
              <div style="font-size:13px;font-weight:700;color:var(--navy)">Hasil Uji 3 Periode — Trend Pengujian MTU (Norm AHI 2024)</div>
              <a href="https://sodikin150482-ui.github.io/dashboard-pln-upt-palembang/" target="_blank" rel="noopener" style="font-size:11.5px;font-weight:700;color:#0284c7;text-decoration:none;background:#e0f2fe;padding:3px 9px;border-radius:6px">Buka Dashboard Trend MTU &#8599;</a>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;background:#f0f9ff;border:1px solid #bae6fd;border-radius:8px;padding:10px 12px;font-size:12px;margin-bottom:8px">
              <span><strong>Status Compare:</strong> ${cmpPill(a.cmpStatus)}</span>
              <span><strong>HI Trend MTU:</strong> ${ahiPill(mtuRec ? mtuRec.ahi : a.trAhi)}</span>
              <span><strong>Tgl Uji P1:</strong> ${esc(d1Lbl)}</span>
              <span><strong>Tren 3 Periode:</strong> ${esc(mtuRec ? (mtuRec.tr || '-') : (a.trTrend || '-'))}</span>
              <div style="width:100%;margin-top:2px"><strong>Parameter Pemicu Trend MTU:</strong> ${(mtuRec ? mtuRec.trig : a.trTrig) && (mtuRec ? mtuRec.trig : a.trTrig) !== '-' ? '<span style="color:#b91c1c;font-weight:600">' + esc(mtuRec ? mtuRec.trig : a.trTrig) + '</span>' : '<span style="color:#15803d">Tidak ada anomali</span>'}</div>
              ${mtuRec && mtuRec.rec ? `<div style="width:100%;margin-top:2px;color:#854d0e;background:#fefce8;border:1px solid #fde68a;border-radius:6px;padding:5px 8px"><strong>Rekomendasi:</strong> ${esc(mtuRec.rec)}</div>` : ''}
            </div>
            ${mtuMetrics.length ? `
              <div id="mAssetMtuChartWrap" style="display:none;background:#fff;border:1.5px solid #38bdf8;border-radius:8px;padding:10px 12px;margin-bottom:8px">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px">
                  <div id="mAssetMtuChartTitle" style="font-size:12px;font-weight:700;color:var(--navy)">Grafik Tren Parameter</div>
                  <button type="button" id="btnCloseMtuChart" style="border:1px solid #cbd5e1;background:#fff;border-radius:6px;padding:2px 8px;font-size:11px;cursor:pointer;color:#475569">Tutup &times;</button>
                </div>
                <div style="height:175px;position:relative"><canvas id="chAssetMtuParam"></canvas></div>
              </div>
              <div style="font-size:11.5px;color:#475569;margin-bottom:4px">Klik salah satu baris parameter hasil uji di bawah untuk menampilkan <strong>grafik tren 3 periode (P3 &rarr; P2 &rarr; P1)</strong>:</div>
              <div style="border:1px solid #e2e8f0;border-radius:8px;overflow:hidden">
                <table style="width:100%;font-size:11.5px;border-collapse:collapse">
                  <thead>
                    <tr style="background:#0f2942;color:#fff">
                      <th style="padding:6px 8px;text-align:left">Parameter Hasil Uji</th>
                      <th style="padding:6px 8px;text-align:left">P3 (${esc(d3Lbl)})</th>
                      <th style="padding:6px 8px;text-align:left">P2 (${esc(d2Lbl)})</th>
                      <th style="padding:6px 8px;text-align:left">P1 (${esc(d1Lbl)})</th>
                    </tr>
                  </thead>
                  <tbody id="tbAssetMtuResults">
                    ${mtuMetrics.map((m, idx) => `
                      <tr data-midx="${idx}" style="border-top:1px solid #e2e8f0;cursor:pointer" title="Klik untuk melihat grafik tren 3 periode parameter ini">
                        <td style="padding:6px 8px"><strong>${esc(m.n)}</strong> <span style="font-size:10px;color:#0284c7;font-weight:600">&#9656; grafik</span></td>
                        <td style="padding:6px 8px">${esc(m.p3 ?? '-')}</td>
                        <td style="padding:6px 8px">${esc(m.p2 ?? '-')}</td>
                        <td style="padding:6px 8px;font-weight:700;color:var(--navy)">${esc(m.p1 ?? '-')}</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            ` : ''}
          </div>
        `;
      }
      el('mAssetTrendBox').innerHTML = extraHtml;

      // Wire click handlers on parameter rows, history rows, & MTU test result rows
      if (el('tbAssetMtuResults') && mtuMetrics.length) {
        const parseNum = v => {
          if (v === null || v === undefined) return null;
          const s = String(v).trim();
          if (!s || s === '-') return null;
          const norm = s.replace(/\s+/g, '').replace(',', '.').replace(/[^0-9.\-]/g, '');
          const n = parseFloat(norm);
          return Number.isFinite(n) ? n : null;
        };
        const d3Lbl = (mtuRec && mtuRec.d3 && mtuRec.d3 !== '-') ? `P3 (${mtuRec.d3})` : 'P3';
        const d2Lbl = (mtuRec && mtuRec.d2 && mtuRec.d2 !== '-') ? `P2 (${mtuRec.d2})` : 'P2';
        const d1Lbl = (mtuRec && mtuRec.d1 && mtuRec.d1 !== '-') ? `P1 (${mtuRec.d1})` : 'P1';
        el('tbAssetMtuResults').querySelectorAll('tr[data-midx]').forEach(tr => {
          tr.addEventListener('click', () => {
            el('tbAssetMtuResults').querySelectorAll('tr').forEach(r => r.style.background = '');
            tr.style.background = '#e0f2fe';
            const m = mtuMetrics[Number(tr.dataset.midx)];
            const wrap = el('mAssetMtuChartWrap');
            if (!wrap || !m) return;
            wrap.style.display = 'block';
            el('mAssetMtuChartTitle').textContent = `Grafik Tren 3 Periode: ${m.n}`;
            if (el('btnCloseMtuChart')) el('btnCloseMtuChart').onclick = () => { wrap.style.display = 'none'; };
            const vals = [parseNum(m.p3), parseNum(m.p2), parseNum(m.p1)];
            mkChart('chAssetMtuParam', {
              type: 'line',
              data: {
                labels: [d3Lbl, d2Lbl, d1Lbl],
                datasets: [{
                  label: m.n,
                  data: vals,
                  borderColor: '#0284c7',
                  backgroundColor: 'rgba(2,132,199,0.12)',
                  borderWidth: 2.5,
                  pointRadius: 6,
                  pointHoverRadius: 8,
                  pointBackgroundColor: '#0284c7',
                  pointBorderColor: '#fff',
                  pointBorderWidth: 1.5,
                  fill: true,
                  spanGaps: true,
                  tension: 0.2
                }]
              },
              options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: { y: { beginAtZero: false, grid: { color: 'rgba(148,163,184,0.2)' } } }
              }
            });
            wrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          });
        });
      }
      el('tbAssetTrig').querySelectorAll('tr[data-tidx]').forEach(tr => {
        tr.addEventListener('click', () => {
          el('tbAssetTrig').querySelectorAll('tr').forEach(r => r.style.background = '');
          tr.style.background = '#e0f2fe';
          openParamDetail(trigs[Number(tr.dataset.tidx)]);
        });
      });
      if (el('tbAssetHist')) {
        el('tbAssetHist').querySelectorAll('tr[data-hidx]').forEach(tr => {
          tr.addEventListener('click', () => {
            el('tbAssetHist').querySelectorAll('tr').forEach(r => r.style.background = '');
            tr.style.background = '#e0f2fe';
            openHistDetail(histItems[Number(tr.dataset.hidx)]);
          });
        });
      }
    }
    el('mAssetMeta').innerHTML = `<strong>Status Aset:</strong> ${esc(a.assetStatus || 'Operasi')}${a.pstKode && a.pstKode !== '-' ? ' (PST KD ' + esc(a.pstKode) + ')' : ''} &nbsp;&bull;&nbsp; <strong>Techidentno:</strong> <code>${esc(a.tid)}</code> &nbsp;&bull;&nbsp; <strong>Merk / Tipe:</strong> ${esc(a.merk)} / ${esc(a.tipe)} &nbsp;&bull;&nbsp; <strong>Serial ID:</strong> ${esc(a.sn)} &nbsp;&bull;&nbsp; <strong>Tahun:</strong> ${esc(a.thn)}`;
    el('assetModal').classList.remove('hidden');

    // Render asset HI trend chart after modal is visible so canvas dimensions are accurate
    if (el('chAssetHistTrend')) {
      const pts = [];
      if (sortedHist.length && sortedHist[0].prevDate) {
        pts.push({ date: sortedHist[0].prevDate, ahi: sortedHist[0].oldAhi, trig: sortedHist[0].oldTrig || 'Status awal sebelum perubahan', change: sortedHist[0] });
      }
      sortedHist.forEach(c => pts.push({ date: c.date, ahi: c.newAhi, trig: c.newTrig || c.trig || '-', change: c }));
      const hasZero = pts.some(p => !(p.ahi in HI_SCORE));
      mkChart('chAssetHistTrend', {
        type: 'line',
        data: {
          labels: pts.map(p => p.date),
          datasets: [{
            label: 'Status HI / AHI',
            data: pts.map(p => HI_SCORE[p.ahi] ?? 0),
            stepped: 'after',
            borderColor: '#0f2942',
            borderWidth: 2,
            backgroundColor: 'rgba(15,41,66,0.06)',
            fill: true,
            pointRadius: 6,
            pointHoverRadius: 8.5,
            pointBackgroundColor: pts.map(p => AHI_COLORS[p.ahi] || '#94a3b8'),
            pointBorderColor: '#ffffff',
            pointBorderWidth: 1.5
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          onClick: (evt, elems) => {
            if (!elems.length) return;
            const p = pts[elems[0].index];
            if (p && p.change) openHistDetail(p.change);
          },
          scales: {
            x: { ticks: { font: { size: 10 }, maxRotation: 45, autoSkip: true } },
            y: {
              min: hasZero ? 0 : 10,
              max: 110,
              ticks: {
                stepSize: 20,
                font: { size: 10.5, weight: '600' },
                callback: v => ({ 100: '1 - Very Good', 80: '2 - Good', 60: '3 - Fair', 40: '4 - Poor', 20: '5 - Critical', 0: 'Belum (0%)' })[v] || ''
              },
              grid: { color: 'rgba(148,163,184,0.2)' }
            }
          },
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: ctx => {
                  const p = pts[ctx.dataIndex];
                  return `Status: ${p.ahi} (klik untuk detail)`;
                },
                afterLabel: ctx => {
                  const p = pts[ctx.dataIndex];
                  return p.trig && p.trig !== '-' ? `Pemicu: ${p.trig}` : '';
                }
              }
            }
          }
        }
      });
    }
  }

  function renderAssets(list) {
    const sorted = sortBySeverity(list);
    const totalPages = Math.max(1, Math.ceil(sorted.length / state.pageSize));
    if (state.page > totalPages) state.page = totalPages;
    const start = (state.page - 1) * state.pageSize;
    const slice = sorted.slice(start, start + state.pageSize);
    el('assetCountInfo').textContent = `Menampilkan ${fmt(slice.length)} dari ${fmt(sorted.length)} peralatan • Urut: 5-Critical → 4-Poor → 3-Fair → 2-Good → 1-VG → Belum Dinilai (klik baris untuk detail)`;
    el('pageInfo').textContent = `Halaman ${state.page} / ${totalPages}`;
    el('btnPrev').disabled = state.page <= 1;
    el('btnNext').disabled = state.page >= totalPages;

    el('tbAssetList').innerHTML = slice.map((a, i) => `
      <tr data-aidx="${i}" title="Klik untuk melihat komponen pembentuk AHI">
        <td>${start + i + 1}</td>
        <td>${inspPill(a.inspStatus)}</td>
        <td>${assetStatusPill(a)}</td>
        <td>${matchPill(a.matchStatus)}</td>
        <td>${esc(a.ultg)}</td>
        <td><strong>${esc(a.gi)}</strong></td>
        <td class="col-wrap">${esc(a.bay)}</td>
        <td><strong>${esc(a.jenis)}</strong></td>
        <td style="font-family:monospace;font-size:11px">${esc(a.tid)}</td>
        <td>${esc(a.merk)} ${a.tipe !== '-' ? '/ ' + esc(a.tipe) : ''}</td>
        <td>${esc(a.sn)}</td>
        <td>${esc(a.ph)} / ${esc(a.teg)}</td>
        <td>${ahiPill(a.ahi)}</td>
        <td>${a.kdPct}%</td>
        <td class="col-wrap">${a.trig && a.trig !== '-' ? `<span style="color:#b91c1c;font-weight:600">${esc(a.trig)}</span>` : '<span style="color:#94a3b8">-</span>'}</td>
      </tr>
    `).join('') || '<tr><td colspan="15" style="text-align:center;color:#64748b;padding:24px">Tidak ada peralatan yang cocok.</td></tr>';

    el('tbAssetList').querySelectorAll('tr[data-aidx]').forEach(tr => {
      tr.addEventListener('click', () => openAssetModal(slice[Number(tr.dataset.aidx)]));
    });
  }

  function renderKepatuhan() {
    const q = state.search.trim().toLowerCase();
    const rows = KEP.filter(r => {
      if (state.ultg && r.ultg !== state.ultg) return false;
      if (state.gi && r.gi.toUpperCase() !== state.gi.toUpperCase()) return false;
      if (q && !`${r.ultg} ${r.gi} ${r.level} ${r.periode}`.toLowerCase().includes(q)) return false;
      return true;
    });

    const uMap = {};
    rows.forEach(r => {
      if (!uMap[r.ultg]) uMap[r.ultg] = { j: 0, s: 0, v1: 0, v2: 0 };
      uMap[r.ultg].j += r.jadwal; uMap[r.ultg].s += r.sudah; uMap[r.ultg].v1 += r.v1; uMap[r.ultg].v2 += r.v2;
    });
    const ultgs = Object.keys(uMap).sort();
    mkChart('chKepUltg', {
      type: 'bar',
      data: {
        labels: ultgs.map(u => u.replace(/^ULTG\s+/, '')),
        datasets: [
          { label: '% Sudah Inspeksi', data: ultgs.map(u => uMap[u].j ? +((uMap[u].s / uMap[u].j) * 100).toFixed(1) : 0), backgroundColor: '#10b981' },
          { label: '% Verif 1 (SPV GI)', data: ultgs.map(u => uMap[u].j ? +((uMap[u].v1 / uMap[u].j) * 100).toFixed(1) : 0), backgroundColor: '#0284c7' },
          { label: '% Verif 2 (MAN ULTG)', data: ultgs.map(u => uMap[u].j ? +((uMap[u].v2 / uMap[u].j) * 100).toFixed(1) : 0), backgroundColor: '#7c3aed' }
        ]
      },
      options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true, max: 110 } }, plugins: { legend: { position: 'bottom' } } }
    });

    const gGap = {};
    rows.forEach(r => {
      const belum = Math.max(0, r.jadwal - r.sudah) + r.exp;
      if (belum > 0) gGap[r.gi] = (gGap[r.gi] || 0) + belum;
    });
    const topG = Object.entries(gGap).sort((a, b) => b[1] - a[1]).slice(0, 12);
    mkChart('chKepGi', {
      type: 'bar',
      data: {
        labels: topG.map(x => x[0].replace(/^GI[ST]?(ET)?\s+/i, '')),
        datasets: [{ label: 'Belum Selesai / Kedaluwarsa', data: topG.map(x => x[1]), backgroundColor: '#ef4444', borderRadius: 4 }]
      },
      options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, scales: { x: { beginAtZero: true } }, plugins: { legend: { display: false } } }
    });

    el('tbKepList').innerHTML = rows.map((r, i) => `
      <tr>
        <td>${i + 1}</td>
        <td>${esc(r.ultg)}</td>
        <td><strong>${esc(r.gi)}</strong></td>
        <td>${esc(r.level)}</td>
        <td>${esc(r.periode)}</td>
        <td>${fmt(r.jadwal)}</td>
        <td>${fmt(r.sudah)}</td>
        <td><strong>${r.pctSudah}%</strong></td>
        <td>${fmt(r.v1)} (${r.pctV1}%)</td>
        <td>${fmt(r.v2)} (${r.pctV2}%)</td>
        <td>${r.exp ? `<span class="pill pill-vp">${fmt(r.exp)}</span>` : '0'}</td>
      </tr>
    `).join('') || '<tr><td colspan="11" style="text-align:center;color:#64748b;padding:20px">Tidak ada data kepatuhan untuk filter ini.</td></tr>';
  }

  function cmpPill(st) {
    if (st === 'Sama') return '<span class="pill pill-vg">Sama</span>';
    if (st === 'Trend Lebih Buruk') return '<span class="pill pill-vp">Trend Lebih Buruk</span>';
    if (st === 'PI Lebih Buruk') return '<span class="pill pill-p">PI Lebih Buruk</span>';
    if (st === 'Hanya di PI') return '<span class="pill pill-m">Hanya di PI</span>';
    if (st === 'Hanya di Trend') return '<span class="pill pill-blue">Hanya di Trend</span>';
    return `<span class="pill pill-u">${esc(st || '-')}</span>`;
  }

  function renderCompare(baseFull) {
    const matched = baseFull.filter(a => a.cmpStatus && a.cmpStatus !== 'Tidak di Trend');
    const cSame = matched.filter(a => a.cmpStatus === 'Sama').length;
    const cTrW  = matched.filter(a => a.cmpStatus === 'Trend Lebih Buruk').length;
    const cPiW  = matched.filter(a => a.cmpStatus === 'PI Lebih Buruk').length;
    const cPiO  = matched.filter(a => a.cmpStatus === 'Hanya di PI').length;
    const cTrO  = matched.filter(a => a.cmpStatus === 'Hanya di Trend').length;
    const pctS  = matched.length ? ((cSame / matched.length) * 100).toFixed(1) + '%' : '0%';

    if (el('cTotal')) el('cTotal').textContent = fmt(matched.length);
    if (el('cSame')) el('cSame').textContent = fmt(cSame);
    if (el('cSameSub')) el('cSameSub').textContent = `${pctS} konsisten`;
    if (el('cTrWorse')) el('cTrWorse').textContent = fmt(cTrW);
    if (el('cPiWorse')) el('cPiWorse').textContent = fmt(cPiW);
    if (el('cPiOnly')) el('cPiOnly').textContent = fmt(cPiO);
    if (el('cTrOnly')) el('cTrOnly').textContent = fmt(cTrO);

    // Chart 1: Grouped Bar Distribusi HI (Power Inspect vs Trend MTU)
    mkChart('chCmpDist', {
      type: 'bar',
      data: {
        labels: ['1-VG', '2-Good', '3-Fair', '4-Poor', '5-Critical', 'Belum Dinilai'],
        datasets: [
          { label: 'HI Power Inspect', data: AHI_ORDER.map(k => matched.filter(a => a.ahi === k).length), backgroundColor: '#0284c7', borderRadius: 4 },
          { label: 'HI Trend MTU (Uji)', data: AHI_ORDER.map(k => matched.filter(a => a.trAhi === k).length), backgroundColor: '#10b981', borderRadius: 4 }
        ]
      },
      options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } }, plugins: { legend: { position: 'bottom' } } }
    });

    // Chart 2: Stacked Bar Status Selisih per Jenis MTU
    const C_MTUS = ['TRAFO', 'PMT', 'CT', 'CVT-PT', 'PMS', 'LA'];
    mkChart('chCmpMtu', {
      type: 'bar',
      data: {
        labels: C_MTUS,
        datasets: [
          { label: 'Sama', data: C_MTUS.map(m => matched.filter(a => a.jenis === m && a.cmpStatus === 'Sama').length), backgroundColor: '#10b981' },
          { label: 'Trend Lebih Buruk', data: C_MTUS.map(m => matched.filter(a => a.jenis === m && a.cmpStatus === 'Trend Lebih Buruk').length), backgroundColor: '#ef4444' },
          { label: 'PI Lebih Buruk', data: C_MTUS.map(m => matched.filter(a => a.jenis === m && a.cmpStatus === 'PI Lebih Buruk').length), backgroundColor: '#f97316' },
          { label: 'Hanya di PI', data: C_MTUS.map(m => matched.filter(a => a.jenis === m && a.cmpStatus === 'Hanya di PI').length), backgroundColor: '#facc15' },
          { label: 'Hanya di Trend', data: C_MTUS.map(m => matched.filter(a => a.jenis === m && a.cmpStatus === 'Hanya di Trend').length), backgroundColor: '#0284c7' }
        ]
      },
      options: { responsive: true, maintainAspectRatio: false, scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true } }, plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10.5 } } } } }
    });

    // Rekap Table per Jenis MTU
    let sumPiS = 0, sumPiN = 0, sumTrS = 0, sumTrN = 0;
    const recRows = C_MTUS.map(m => {
      const sub = matched.filter(a => a.jenis === m);
      let piS = 0, piN = 0, trS = 0, trN = 0;
      sub.forEach(a => {
        if (HI_SCORE[a.ahi] != null) { piS += HI_SCORE[a.ahi]; piN++; }
        if (HI_SCORE[a.trAhi] != null) { trS += HI_SCORE[a.trAhi]; trN++; }
      });
      sumPiS += piS; sumPiN += piN; sumTrS += trS; sumTrN += trN;
      const avgPi = piN ? piS / piN : null;
      const avgTr = trN ? trS / trN : null;
      const diff = (avgPi != null && avgTr != null) ? (avgTr - avgPi) : null;
      return {
        m, tot: sub.length, avgPi, avgTr, diff,
        same: sub.filter(a => a.cmpStatus === 'Sama').length,
        trW: sub.filter(a => a.cmpStatus === 'Trend Lebih Buruk').length,
        piW: sub.filter(a => a.cmpStatus === 'PI Lebih Buruk').length,
        piO: sub.filter(a => a.cmpStatus === 'Hanya di PI').length,
        trO: sub.filter(a => a.cmpStatus === 'Hanya di Trend').length
      };
    });
    const fmtDiff = d => {
      if (d == null) return '-';
      const s = (d > 0 ? '+' : '') + d.toFixed(1) + '%';
      const col = d < -2 ? '#dc2626' : d > 2 ? '#16a34a' : '#475569';
      return `<strong style="color:${col}">${s}</strong>`;
    };
    if (el('tbCmpRekap')) {
      el('tbCmpRekap').innerHTML = recRows.map(r => `
        <tr>
          <td><strong>${esc(r.m)}</strong></td>
          <td><strong>${fmt(r.tot)}</strong></td>
          <td>${r.avgPi != null ? '<strong>' + r.avgPi.toFixed(1) + '%</strong>' : '-'}</td>
          <td>${r.avgTr != null ? '<strong>' + r.avgTr.toFixed(1) + '%</strong>' : '-'}</td>
          <td>${fmtDiff(r.diff)}</td>
          <td><span class="pill pill-vg">${fmt(r.same)}</span></td>
          <td>${r.trW ? `<span class="pill pill-vp">${fmt(r.trW)}</span>` : '0'}</td>
          <td>${r.piW ? `<span class="pill pill-p">${fmt(r.piW)}</span>` : '0'}</td>
          <td>${r.piO ? `<span class="pill pill-m">${fmt(r.piO)}</span>` : '0'}</td>
          <td>${r.trO ? `<span class="pill pill-blue">${fmt(r.trO)}</span>` : '0'}</td>
        </tr>
      `).join('');
    }
    if (el('tfCmpRekap')) {
      const totPi = sumPiN ? sumPiS / sumPiN : null;
      const totTr = sumTrN ? sumTrS / sumTrN : null;
      el('tfCmpRekap').innerHTML = `
        <tr style="background:#f1f5f9;font-weight:800;border-top:2px solid #cbd5e1">
          <td>TOTAL 6 MTU</td>
          <td>${fmt(matched.length)}</td>
          <td>${totPi != null ? totPi.toFixed(1) + '%' : '-'}</td>
          <td>${totTr != null ? totTr.toFixed(1) + '%' : '-'}</td>
          <td>${fmtDiff(totPi != null && totTr != null ? totTr - totPi : null)}</td>
          <td>${fmt(cSame)}</td>
          <td>${fmt(cTrW)}</td>
          <td>${fmt(cPiW)}</td>
          <td>${fmt(cPiO)}</td>
          <td>${fmt(cTrO)}</td>
        </tr>
      `;
    }

    // Detail Compare Table
    const cf = state.cmpFilter || 'DIFF';
    let cmpList = matched.filter(a => {
      if (cf === 'DIFF') return a.cmpStatus === 'Trend Lebih Buruk' || a.cmpStatus === 'PI Lebih Buruk';
      if (cf === 'ALL') return true;
      return a.cmpStatus === cf;
    });
    const orderMap = { 'Trend Lebih Buruk': 0, 'PI Lebih Buruk': 1, 'Hanya di Trend': 2, 'Hanya di PI': 3, 'Sama': 4 };
    cmpList.sort((a, b) => (orderMap[a.cmpStatus] ?? 9) - (orderMap[b.cmpStatus] ?? 9) || a.gi.localeCompare(b.gi));

    const totalPages = Math.max(1, Math.ceil(cmpList.length / state.pageSize));
    if (state.cmpPage > totalPages) state.cmpPage = totalPages;
    const start = (state.cmpPage - 1) * state.pageSize;
    const slice = cmpList.slice(start, start + state.pageSize);
    if (el('cmpCountInfo')) el('cmpCountInfo').textContent = `Menampilkan ${fmt(slice.length)} dari ${fmt(cmpList.length)} unit`;
    if (el('cmpPageInfo')) el('cmpPageInfo').textContent = `Halaman ${state.cmpPage} / ${totalPages}`;
    if (el('btnCmpPrev')) el('btnCmpPrev').disabled = state.cmpPage <= 1;
    if (el('btnCmpNext')) el('btnCmpNext').disabled = state.cmpPage >= totalPages;

    if (el('tbCmpList')) {
      el('tbCmpList').innerHTML = slice.map((a, i) => `
        <tr data-cidx="${i}" title="Klik untuk melihat perbandingan komponen PI vs Trend MTU">
          <td>${start + i + 1}</td>
          <td>${cmpPill(a.cmpStatus)}</td>
          <td>${esc(a.ultg)}</td>
          <td><strong>${esc(a.gi)}</strong></td>
          <td class="col-wrap">${esc(a.bay)}</td>
          <td><strong>${esc(a.jenis)}</strong></td>
          <td>${esc(a.ph)}</td>
          <td>${ahiPill(a.ahi)}</td>
          <td>${ahiPill(a.trAhi)}</td>
          <td style="white-space:nowrap">${esc(a.trDate || '-')}</td>
          <td class="col-wrap">${a.trig && a.trig !== '-' ? '<span style="color:#c2410c;font-weight:600">' + esc(a.trig) + '</span>' : '<span style="color:#94a3b8">-</span>'}</td>
          <td class="col-wrap">${a.trTrig && a.trTrig !== '-' ? '<span style="color:#b91c1c;font-weight:600">' + esc(a.trTrig) + '</span>' : '<span style="color:#94a3b8">-</span>'}</td>
        </tr>
      `).join('') || '<tr><td colspan="12" style="text-align:center;color:#64748b;padding:24px">Tidak ada data untuk filter ini.</td></tr>';
      el('tbCmpList').querySelectorAll('tr[data-cidx]').forEach(tr => {
        tr.addEventListener('click', () => openAssetModal(slice[Number(tr.dataset.cidx)]));
      });
    }
  }

  function renderHistory() {
    const H = window.PI_HI_HISTORY;
    if (!H) return;
    const q = state.search.trim().toLowerCase();
    const matchGlobal = r => {
      if (state.ultg && r.ultg !== state.ultg) return false;
      if (state.gi && r.gi !== state.gi) return false;
      if (state.jenis && r.jenis !== state.jenis) return false;
      if (q && ![r.tid, r.gi, r.bay, r.jenis, r.merk, r.trig, r.rec].join(' ').toLowerCase().includes(q)) return false;
      return true;
    };

    const chgAll = (H.changes || []).filter(matchGlobal);
    const actAll = (H.actionPlan || []).filter(matchGlobal);

    const nBuruk = chgAll.filter(c => c.dir === 'MEMBURUK').length;
    const nBaik  = chgAll.filter(c => c.dir === 'MEMBAIK').length;
    const nP0    = actAll.filter(a => a.prio.startsWith('P0')).length;
    const nP1    = actAll.filter(a => a.prio.startsWith('P1')).length;
    const nP2    = actAll.filter(a => a.prio.startsWith('P2')).length;

    if (el('hTotalChg')) el('hTotalChg').textContent = fmt(chgAll.length);
    if (el('hRangeSub')) el('hRangeSub').textContent = `PLM: ${H.dateRange?.plm || '-'} | Babel: ${H.dateRange?.babel || '-'}`;
    if (el('hMemburuk')) el('hMemburuk').textContent = fmt(nBuruk);
    if (el('hMembaik'))  el('hMembaik').textContent  = fmt(nBaik);
    if (el('hP0'))       el('hP0').textContent       = fmt(nP0);
    if (el('hP1'))       el('hP1').textContent       = fmt(nP1);
    if (el('hP2'))       el('hP2').textContent       = fmt(nP2);

    // Chart 1: Timeline of 5-Critical & 4-Poor
    const tl = H.timeline || [];
    mkChart('chHistTrend', {
      type: 'line',
      data: {
        labels: tl.map(t => t.date.slice(5)),
        datasets: [
          { label: '5 - Critical', data: tl.map(t => t.c), borderColor: '#dc2626', backgroundColor: 'rgba(220,38,38,.12)', fill: true, tension: 0.25, pointRadius: 3 },
          { label: '4 - Poor',     data: tl.map(t => t.p), borderColor: '#f97316', backgroundColor: 'rgba(249,115,22,.10)', fill: true, tension: 0.25, pointRadius: 3 }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        scales: { y: { beginAtZero: true } },
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 11, font: { size: 11 } } } }
      }
    });

    // Populate Daily Date dropdown (newest first)
    const allDates = [...new Set(chgAll.map(c => c.date))].sort((a, b) => b.localeCompare(a));
    if (el('fHistDate')) {
      const curD = state.histDate;
      el('fHistDate').innerHTML = '<option value="">Semua Tanggal (' + allDates.length + ' hari)</option>'
        + allDates.map(d => `<option value="${d}">${d} (${chgAll.filter(c => c.date === d).length} perubahan)</option>`).join('');
      if (allDates.includes(curD)) el('fHistDate').value = curD;
      else { state.histDate = ''; el('fHistDate').value = ''; }
    }

    // Chart 2: Daily (default, last 30 dates) or Monthly Memburuk vs Membaik
    const isDaily = (state.histMode !== 'monthly');
    if (el('histBarTitle')) el('histBarTitle').textContent = isDaily ? 'Perubahan Status HI Harian (30 Tanggal Terakhir — Klik Batang untuk Filter)' : 'Perubahan Status HI per Bulan (Apr–Des 2026)';
    if (el('btnHistDaily')) { el('btnHistDaily').style.background = isDaily ? '#0f2942' : ''; el('btnHistDaily').style.color = isDaily ? '#fff' : ''; }
    if (el('btnHistMonthly')) { el('btnHistMonthly').style.background = !isDaily ? '#0f2942' : ''; el('btnHistMonthly').style.color = !isDaily ? '#fff' : ''; }

    const grp = {};
    chgAll.forEach(c => {
      const k = isDaily ? c.date : c.date.slice(0, 7);
      if (!grp[k]) grp[k] = { b: 0, g: 0 };
      if (c.dir === 'MEMBURUK') grp[k].b++;
      else if (c.dir === 'MEMBAIK') grp[k].g++;
    });
    let keys = Object.keys(grp).sort();
    if (isDaily && keys.length > 30) keys = keys.slice(-30);
    mkChart('chHistMonthly', {
      type: 'bar',
      data: {
        labels: isDaily ? keys.map(k => k.slice(5)) : keys,
        datasets: [
          { label: 'Memburuk', data: keys.map(k => grp[k].b), backgroundColor: '#ef4444', borderRadius: 4 },
          { label: 'Membaik',  data: keys.map(k => grp[k].g), backgroundColor: '#10b981', borderRadius: 4 }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        onClick: (evt, elems) => {
          if (!isDaily || !elems || !elems.length) return;
          const picked = keys[elems[0].index];
          state.histDate = (state.histDate === picked) ? '' : picked;
          if (el('fHistDate')) el('fHistDate').value = state.histDate;
          state.histPage = 1;
          renderHistory();
        },
        scales: { y: { beginAtZero: true } },
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 11, font: { size: 11 } } } }
      }
    });

    // Table 1: Prioritized Action Plan
    const ap = state.actPrio || 'ALL';
    const actFiltered = actAll.filter(a => {
      if (ap === 'P0') return a.prio.startsWith('P0');
      if (ap === 'P1') return a.prio.startsWith('P1');
      if (ap === 'P2') return a.prio.startsWith('P2');
      if (ap === 'RECENT') return a.recentDeg;
      return true;
    });
    const prioPill = (p, rd) => {
      const base = p.startsWith('P0') ? '<span class="pill pill-vp">P0 - Kritis</span>'
        : p.startsWith('P1') ? '<span class="pill pill-p">P1 - Poor</span>'
        : '<span class="pill pill-m">P2 - Belum 0%</span>';
      return base + (rd ? ' <span class="pill pill-vp" style="font-size:10px">BARU MEMBURUK</span>' : '');
    };
    if (el('tbActionList')) {
      el('tbActionList').innerHTML = actFiltered.map((a, i) => `
        <tr data-act-tid="${esc(a.tid)}" style="cursor:pointer" title="Klik untuk melihat detail &amp; riwayat status HI sebelumnya">
          <td>${i + 1}</td>
          <td style="white-space:nowrap">${prioPill(a.prio, a.recentDeg)}</td>
          <td>${esc(a.ultg)}</td>
          <td><strong>${esc(a.gi)}</strong></td>
          <td class="col-wrap">${esc(a.bay)}</td>
          <td><strong>${esc(a.jenis)}</strong></td>
          <td>${esc(a.ph)}</td>
          <td>${ahiPill(a.ahi)}</td>
          <td class="col-wrap" style="font-size:11.5px;color:#475569">${esc(a.lastChange)}</td>
          <td class="col-wrap" style="color:#c2410c;font-weight:600">${esc(a.trig)}</td>
          <td class="col-wrap" style="font-size:12px;color:#0f2942">${esc(a.rec)}</td>
        </tr>
      `).join('') || '<tr><td colspan="11" style="text-align:center;color:#64748b;padding:24px">Tidak ada item tindak lanjut untuk filter ini.</td></tr>';
      el('tbActionList').querySelectorAll('tr[data-act-tid]').forEach(tr => {
        tr.addEventListener('click', () => {
          const found = ASSETS.find(x => String(x.tid) === tr.dataset.actTid);
          if (found) openAssetModal(found);
        });
      });
    }

    // Table 2: Change History Log (paginated, with Daily date filter)
    const hd = state.histDir || 'ALL';
    const chgFiltered = chgAll.filter(c => (hd === 'ALL' || c.dir === hd) && (!state.histDate || c.date === state.histDate));
    const totalPages = Math.max(1, Math.ceil(chgFiltered.length / state.pageSize));
    if (state.histPage > totalPages) state.histPage = totalPages;
    const start = (state.histPage - 1) * state.pageSize;
    const slice = chgFiltered.slice(start, start + state.pageSize);
    if (el('histCountInfo')) el('histCountInfo').textContent = `Menampilkan ${fmt(slice.length)} dari ${fmt(chgFiltered.length)} perubahan`;
    if (el('histPageInfo'))  el('histPageInfo').textContent  = `Halaman ${state.histPage} / ${totalPages}`;
    if (el('btnHistPrev'))   el('btnHistPrev').disabled      = state.histPage <= 1;
    if (el('btnHistNext'))   el('btnHistNext').disabled      = state.histPage >= totalPages;

    const dirPill = d => d === 'MEMBURUK' ? '<span class="pill pill-vp">MEMBURUK &#8595;</span>'
      : d === 'MEMBAIK' ? '<span class="pill pill-vg">MEMBAIK &#8593;</span>'
      : d === 'BARU TERINSPEKSI' ? '<span class="pill pill-blue">BARU INSPEKSI</span>'
      : `<span class="pill pill-u">${esc(d)}</span>`;

    if (el('tbHistList')) {
      el('tbHistList').innerHTML = slice.map((c, i) => `
        <tr data-hist-tid="${esc(c.tid)}" style="cursor:pointer" title="Klik untuk melihat detail &amp; seluruh riwayat status HI aset ini">
          <td>${start + i + 1}</td>
          <td style="white-space:nowrap"><strong>${esc(c.date)}</strong></td>
          <td style="white-space:nowrap">${dirPill(c.dir)}</td>
          <td>${esc(c.ultg)}</td>
          <td><strong>${esc(c.gi)}</strong></td>
          <td class="col-wrap">${esc(c.bay)}</td>
          <td><strong>${esc(c.jenis)}</strong></td>
          <td>${esc(c.ph)}</td>
          <td>${ahiPill(c.oldAhi)}</td>
          <td>${ahiPill(c.newAhi)}</td>
          <td class="col-wrap" style="color:#c2410c;font-weight:600">${esc(c.trig)}</td>
          <td class="col-wrap" style="font-size:12px">${esc(c.rec)}</td>
        </tr>
      `).join('') || '<tr><td colspan="12" style="text-align:center;color:#64748b;padding:24px">Tidak ada riwayat perubahan untuk filter ini.</td></tr>';
      el('tbHistList').querySelectorAll('tr[data-hist-tid]').forEach(tr => {
        tr.addEventListener('click', () => {
          const found = ASSETS.find(x => String(x.tid) === tr.dataset.histTid);
          if (found) openAssetModal(found);
        });
      });
    }
  }

  function switchView(v) {
    state.view = v;
    document.querySelectorAll('#mainNav .nav-btn').forEach(b => b.classList.toggle('active', b.dataset.view === v));
    el('viewOverview').classList.toggle('hidden', v !== 'overview');
    if (el('viewHistory')) el('viewHistory').classList.toggle('hidden', v !== 'history');
    if (el('viewCompare')) el('viewCompare').classList.toggle('hidden', v !== 'compare');
    el('viewBays').classList.toggle('hidden', v !== 'bays');
    el('viewAssets').classList.toggle('hidden', v !== 'assets');
    el('viewKepatuhan').classList.toggle('hidden', v !== 'kepatuhan');
    renderAll();
  }

  // Events
  document.querySelectorAll('#mainNav .nav-btn').forEach(b => b.addEventListener('click', () => switchView(b.dataset.view)));
  el('fUltg').addEventListener('change', e => { state.ultg = e.target.value; updateGiDropdown(); state.page = 1; renderAll(); });
  el('fGi').addEventListener('change', e => { state.gi = e.target.value; state.page = 1; renderAll(); });
  el('fJenis').addEventListener('change', e => { state.jenis = e.target.value; state.page = 1; renderAll(); });
  el('fInsp').addEventListener('change', e => { state.insp = e.target.value; state.page = 1; renderAll(); });
  el('fMatch').addEventListener('change', e => { state.match = e.target.value; state.page = 1; renderAll(); });
  if (el('fAhi')) el('fAhi').addEventListener('change', e => { state.ahi = e.target.value; state.page = 1; switchView('assets'); });
  el('fSearch').addEventListener('input', e => { state.search = e.target.value; state.page = 1; renderAll(); });
  el('chkOnlyUninspBay').addEventListener('change', e => { state.onlyUninspBay = e.target.checked; renderAll(); });
  el('pageSize').addEventListener('change', e => { state.pageSize = Number(e.target.value); state.page = 1; renderAll(); });
  el('btnPrev').addEventListener('click', () => { if (state.page > 1) { state.page--; renderAll(); } });
  el('btnNext').addEventListener('click', () => { state.page++; renderAll(); });
  if (el('fCmpFilter')) el('fCmpFilter').addEventListener('change', e => { state.cmpFilter = e.target.value; state.cmpPage = 1; renderAll(); });
  if (el('btnCmpPrev')) el('btnCmpPrev').addEventListener('click', () => { if (state.cmpPage > 1) { state.cmpPage--; renderAll(); } });
  if (el('btnCmpNext')) el('btnCmpNext').addEventListener('click', () => { state.cmpPage++; renderAll(); });
  if (el('fActPrio')) el('fActPrio').addEventListener('change', e => { state.actPrio = e.target.value; renderAll(); });
  if (el('fHistDate')) el('fHistDate').addEventListener('change', e => { state.histDate = e.target.value; state.histPage = 1; renderAll(); });
  if (el('fHistDir')) el('fHistDir').addEventListener('change', e => { state.histDir = e.target.value; state.histPage = 1; renderAll(); });
  if (el('btnHistDaily')) el('btnHistDaily').addEventListener('click', () => { state.histMode = 'daily'; renderHistory(); });
  if (el('btnHistMonthly')) el('btnHistMonthly').addEventListener('click', () => { state.histMode = 'monthly'; renderHistory(); });
  document.querySelectorAll('.piv-reg-btn').forEach(b => {
    b.addEventListener('click', () => { state.pivReg = b.dataset.pivreg; renderAll(); });
  });
  if (el('btnHistPrev')) el('btnHistPrev').addEventListener('click', () => { if (state.histPage > 1) { state.histPage--; renderAll(); } });
  if (el('btnHistNext')) el('btnHistNext').addEventListener('click', () => { state.histPage++; renderAll(); });
  document.querySelectorAll('.kpi-card[data-cmppick]').forEach(c => {
    c.addEventListener('click', () => {
      const k = c.dataset.cmppick;
      state.cmpFilter = (k === 'all') ? 'ALL' : k;
      if (el('fCmpFilter')) el('fCmpFilter').value = state.cmpFilter;
      state.cmpPage = 1;
      renderAll();
    });
  });
  el('btnReset').addEventListener('click', () => {
    state.ultg = state.gi = state.jenis = state.insp = state.match = state.ahi = state.search = '';
    ['fUltg', 'fGi', 'fJenis', 'fInsp', 'fMatch', 'fAhi', 'fSearch'].forEach(id => { if (el(id)) el(id).value = ''; });
    updateGiDropdown(); state.page = 1; renderAll();
  });
  if (el('btnOnlyPstMatch')) {
    el('btnOnlyPstMatch').addEventListener('click', () => {
      state.match = (state.match === 'Cocok PST & PI') ? '' : 'Cocok PST & PI';
      el('fMatch').value = state.match;
      state.page = 1;
      renderAll();
    });
  }
  if (el('btnOnlyBabel')) {
    el('btnOnlyBabel').addEventListener('click', () => {
      state.match = (state.match === 'Basis PI (Babel)') ? '' : 'Basis PI (Babel)';
      el('fMatch').value = state.match;
      state.page = 1;
      renderAll();
    });
  }
  if (el('btnToggleAllUltg')) {
    el('btnToggleAllUltg').addEventListener('click', () => {
      const allU = [...new Set(ASSETS.map(a => a.ultg))];
      if (expandedUltgs.size < allU.length) allU.forEach(u => expandedUltgs.add(u));
      else expandedUltgs.clear();
      renderAll();
    });
  }

  document.querySelectorAll('.kpi-card[data-kpick]').forEach(c => {
    c.addEventListener('click', () => {
      const k = c.dataset.kpick;
      if (k === 'bays') { switchView('bays'); return; }
      if (k === 'uninspected') { state.insp = 'Belum Terinspeksi'; el('fInsp').value = state.insp; switchView('assets'); return; }
      if (k === 'inspected') { state.insp = 'Sudah Terinspeksi'; el('fInsp').value = state.insp; switchView('assets'); return; }
      if (k === 'match') { state.match = (state.match === 'Cocok PST & PI') ? '' : 'Cocok PST & PI'; el('fMatch').value = state.match; renderAll(); return; }
      if (k === 'babel') { state.match = (state.match === 'Basis PI (Babel)') ? '' : 'Basis PI (Babel)'; el('fMatch').value = state.match; renderAll(); return; }
      state.insp = state.match = ''; el('fInsp').value = el('fMatch').value = ''; renderAll();
    });
  });

  document.querySelectorAll('.kpi-card[data-ahipick]').forEach(c => {
    c.addEventListener('click', () => {
      const a = c.dataset.ahipick;
      if (a === 'Belum Dinilai') {
        state.insp = 'Belum Terinspeksi';
        state.ahi = '';
      } else {
        state.ahi = a;
        state.insp = '';
      }
      if (el('fAhi')) el('fAhi').value = state.ahi;
      if (el('fInsp')) el('fInsp').value = state.insp;
      state.page = 1;
      switchView('assets');
    });
  });

  el('mBayClose').addEventListener('click', () => el('bayModal').classList.add('hidden'));
  el('bayModal').addEventListener('click', e => { if (e.target === el('bayModal')) el('bayModal').classList.add('hidden'); });
  if (el('mAssetClose')) el('mAssetClose').addEventListener('click', () => el('assetModal').classList.add('hidden'));
  if (el('assetModal')) el('assetModal').addEventListener('click', e => { if (e.target === el('assetModal')) el('assetModal').classList.add('hidden'); });

  el('btnExportCsv').addEventListener('click', () => {
    const list = sortBySeverity(getFilteredAssets());
    const hdr = ['Status Inspeksi', 'Status Aset', 'Kode PST', 'Pencocokan PST', 'ULTG', 'Gardu Induk', 'Bay', 'Jenis', 'Techidentno', 'Merk', 'Tipe', 'Serial ID', 'Fasa', 'Tegangan', 'AHI PI', 'Kualitas Data (%)', 'Komponen Pemicu AHI'];
    const lines = [hdr.join(',')].concat(list.map(a => [
      a.inspStatus, a.assetStatus || 'Operasi', a.pstKode || '-', a.matchStatus, a.ultg, a.gi, a.bay, a.jenis, a.tid, a.merk, a.tipe, a.sn, a.ph, a.teg, a.ahi, a.kdPct, a.trig || '-'
    ].map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')));
    const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'Rekonsiliasi_Aset_PST_vs_PowerInspect_UPT_Palembang.csv';
    a.click();
  });

  initDropdowns();
  renderAll();
})();
