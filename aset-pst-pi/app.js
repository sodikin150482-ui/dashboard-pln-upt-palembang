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
  const ASSETS = DATA.assets || [];
  const KEP = DATA.kepatuhan || [];
  const el = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const fmt = n => Number(n || 0).toLocaleString('id-ID');

  const state = {
    view: 'overview',
    ultg: '', gi: '', jenis: '', insp: '', match: '', ahi: '', search: '',
    onlyUninspBay: true,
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
  const collapsedPivotUltgs = new Set();
  const charts = {};
  const mkChart = (id, cfg) => {
    if (charts[id]) charts[id].destroy();
    const ctx = el(id);
    if (ctx) charts[id] = new Chart(ctx, cfg);
  };

  el('genTime').textContent = DATA.meta.generatedAt;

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
    el('kTotalSub').textContent = `Primary Operasi • 9 MTU Utama`;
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

    if (state.view === 'overview') renderOverview(baseFull);
    else if (state.view === 'bays') renderBays(bays);
    else if (state.view === 'assets') renderAssets(list);
    else if (state.view === 'kepatuhan') renderKepatuhan();
  }

  function renderOverview(list) {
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
    const MTU_ORDER = ['TRAFO', 'REAKTOR', 'CAPACITOR', 'LA', 'PMT', 'CT', 'CVT-PT', 'PMS', 'NGR'];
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

    // Rekap per ULTG Table (termasuk HI 5-Tier & Skor HI %)
    const uRekap = new Map();
    for (const a of list) {
      if (!uRekap.has(a.ultg)) uRekap.set(a.ultg, { ultg: a.ultg, basis: a.matchStatus, ...initHiObj() });
      addHi(uRekap.get(a.ultg), a);
    }
    const uRows = [...uRekap.values()].sort((a, b) => (b.un - a.un) || a.ultg.localeCompare(b.ultg));
    if (el('tbUltgRekap')) {
      el('tbUltgRekap').innerHTML = uRows.map(r => {
        const pNum = r.tot ? ((r.insp / r.tot) * 100) : 0;
        const p = pNum.toFixed(1);
        const col = pNum >= 95 ? '#16a34a' : pNum >= 80 ? '#eab308' : '#dc2626';
        return `
          <tr data-pick-ultg="${esc(r.ultg)}">
            <td><strong>${esc(r.ultg)}</strong></td>
            <td>${matchPill(r.basis)}</td>
            <td><strong>${fmt(r.tot)}</strong></td>
            <td><span class="pill pill-vg">${fmt(r.insp)}</span></td>
            <td>${r.un ? `<span class="pill pill-vp">${fmt(r.un)}</span>` : '<span class="pill pill-g">0</span>'}</td>
            <td><span class="pct-bar-wrap"><span class="pct-bar-fill" style="width:${p}%;background:${col}"></span></span><strong>${p}%</strong></td>
            <td>${r.vg ? `<span class="pill pill-vg">${fmt(r.vg)}</span>` : '0'}</td>
            <td>${r.g ? `<span class="pill pill-g">${fmt(r.g)}</span>` : '0'}</td>
            <td>${r.f ? `<span class="pill pill-m">${fmt(r.f)}</span>` : '0'}</td>
            <td>${r.p ? `<span class="pill pill-p">${fmt(r.p)}</span>` : '0'}</td>
            <td>${r.c ? `<span class="pill pill-vp">${fmt(r.c)}</span>` : '0'}</td>
            <td>${hiBadge(r.hiSum, r.hiN)}</td>
          </tr>
        `;
      }).join('');
      el('tbUltgRekap').querySelectorAll('tr[data-pick-ultg]').forEach(tr => {
        tr.addEventListener('click', e => {
          const u = tr.dataset.pickUltg;
          const tierEl = e.target.closest('[data-tier]');
          if (tierEl) {
            state.ultg = u;
            state.ahi = tierEl.dataset.tier;
            el('fUltg').value = u;
            updateGiDropdown();
            if (el('fAhi')) el('fAhi').value = state.ahi;
            state.page = 1;
            switchView('assets');
            return;
          }
          state.ultg = (state.ultg === u) ? '' : u;
          el('fUltg').value = state.ultg;
          updateGiDropdown();
          renderAll();
        });
      });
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

    // Pivot Matriks AHI per ULTG x Jenis MTU Utama (persis format Pivot Excel + klik sel drill-down)
    const tbPivot = el('tbPivotUltgMtu');
    const tfPivot = el('tfPivotUltgMtu');
    if (tbPivot) {
      const pUltgs = [...new Set(list.map(a => a.ultg))].sort();
      const mkCell = (val, u, j, tier, cls) => {
        if (!val) return '<td style="color:#cbd5e1">-</td>';
        return `<td><span class="pill ${cls}" data-pu="${esc(u)}" data-pj="${esc(j)}" data-pt="${esc(tier)}" style="cursor:pointer" title="Klik lihat ${val} unit (${esc(u)}${j ? ' • ' + esc(j) : ''} • ${esc(tier || 'Semua AHI')})">${fmt(val)}</span></td>`;
      };
      let html = '';
      pUltgs.forEach(u => {
        const uItems = list.filter(a => a.ultg === u);
        const isCol = collapsedPivotUltgs.has(u);
        const uSum = initHiObj();
        const byM = new Map();
        MTU_ORDER.forEach(m => byM.set(m, initHiObj()));
        uItems.forEach(a => {
          addHi(uSum, a);
          if (!byM.has(a.jenis)) byM.set(a.jenis, initHiObj());
          addHi(byM.get(a.jenis), a);
        });
        const mRows = [...byM.entries()].filter(([, r]) => r.tot > 0);
        mRows.forEach(([m, r], idx) => {
          const pNum = r.tot ? ((r.insp / r.tot) * 100) : 0;
          const ultgCell = idx === 0
            ? `<td style="font-weight:800;color:var(--navy);white-space:nowrap"><button type="button" data-pcol="${esc(u)}" style="border:1px solid #94a3b8;background:#fff;width:18px;height:18px;border-radius:4px;font-weight:800;line-height:14px;cursor:pointer;margin-right:6px">${isCol ? '+' : '−'}</button>${esc(u)}</td>`
            : '<td></td>';
          html += `
            <tr class="${isCol ? 'hidden' : ''}" data-prow="${esc(u)}">
              ${ultgCell}
              <td><strong>${esc(m)}</strong></td>
              ${mkCell(r.un, u, m, 'Belum Dinilai', 'pill-u')}
              ${mkCell(r.vg, u, m, '1 - Very Good', 'pill-vg')}
              ${mkCell(r.g,  u, m, '2 - Good',      'pill-g')}
              ${mkCell(r.f,  u, m, '3 - Fair',      'pill-m')}
              ${mkCell(r.p,  u, m, '4 - Poor',      'pill-p')}
              ${mkCell(r.c,  u, m, '5 - Critical',  'pill-vp')}
              ${mkCell(r.tot, u, m, '', 'pill-blue')}
              <td><strong>${pNum.toFixed(1)}%</strong></td>
            </tr>
          `;
        });
        const uPct = uSum.tot ? ((uSum.insp / uSum.tot) * 100).toFixed(1) : '0.0';
        html += `
          <tr style="background:#e2e8f0;font-weight:800;border-bottom:2px solid #94a3b8">
            <td colspan="2" style="color:var(--navy)">
              ${isCol ? `<button type="button" data-pcol="${esc(u)}" style="border:1px solid #64748b;background:#fff;width:18px;height:18px;border-radius:4px;font-weight:800;line-height:14px;cursor:pointer;margin-right:6px">+</button>` : ''}
              ${esc(u)} Total
            </td>
            ${mkCell(uSum.un,  u, '', 'Belum Dinilai', 'pill-u')}
            ${mkCell(uSum.vg,  u, '', '1 - Very Good', 'pill-vg')}
            ${mkCell(uSum.g,   u, '', '2 - Good',      'pill-g')}
            ${mkCell(uSum.f,   u, '', '3 - Fair',      'pill-m')}
            ${mkCell(uSum.p,   u, '', '4 - Poor',      'pill-p')}
            ${mkCell(uSum.c,   u, '', '5 - Critical',  'pill-vp')}
            ${mkCell(uSum.tot, u, '', '', 'pill-blue')}
            <td><strong>${uPct}%</strong></td>
          </tr>
        `;
      });
      tbPivot.innerHTML = html || '<tr><td colspan="10" style="text-align:center;color:#64748b;padding:20px">Tidak ada data.</td></tr>';
      tbPivot.querySelectorAll('[data-pcol]').forEach(btn => {
        btn.addEventListener('click', e => {
          e.stopPropagation();
          const u = btn.dataset.pcol;
          if (collapsedPivotUltgs.has(u)) collapsedPivotUltgs.delete(u);
          else collapsedPivotUltgs.add(u);
          renderAll();
        });
      });
      tbPivot.querySelectorAll('[data-pu]').forEach(cell => {
        cell.addEventListener('click', () => {
          state.ultg = cell.dataset.pu;
          state.jenis = cell.dataset.pj;
          state.ahi = cell.dataset.pt;
          el('fUltg').value = state.ultg;
          updateGiDropdown();
          el('fJenis').value = state.jenis;
          if (el('fAhi')) el('fAhi').value = state.ahi;
          state.page = 1;
          switchView('assets');
        });
      });
      if (tfPivot) {
        const gPct = sumJ.tot ? ((sumJ.insp / sumJ.tot) * 100).toFixed(1) : '0.0';
        tfPivot.innerHTML = `
          <tr style="background:#0f2942;color:#fff;font-weight:800">
            <td colspan="2">GRAND TOTAL UPT PALEMBANG</td>
            <td>${fmt(sumJ.un)}</td>
            <td>${fmt(sumJ.vg)}</td>
            <td>${fmt(sumJ.g)}</td>
            <td>${fmt(sumJ.f)}</td>
            <td>${fmt(sumJ.p)}</td>
            <td>${fmt(sumJ.c)}</td>
            <td>${fmt(sumJ.tot)}</td>
            <td>${gPct}%</td>
          </tr>
        `;
      }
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
        <tr>
          <td>${i + 1}</td>
          <td><strong>${esc(a.jenis)}</strong></td>
          <td>${matchPill(a.matchStatus)}</td>
          <td>${esc(a.ultg)}</td>
          <td><strong>${esc(a.gi)}</strong></td>
          <td class="col-wrap">${esc(a.bay)}</td>
          <td>${esc(a.ph)}</td>
          <td style="font-family:monospace;font-size:11px">${esc(a.tid)}</td>
          <td>${esc(a.merk)} ${a.tipe !== '-' ? '/ ' + esc(a.tipe) : ''}</td>
        </tr>
      `).join('') || '<tr><td colspan="9" style="text-align:center;color:#15803d;font-weight:600;padding:20px">Seluruh MTU Utama pada filter ini sudah terinspeksi 100%!</td></tr>';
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
    const items = [...b.items].sort((a, x) => (a.inspStatus === 'Belum Terinspeksi' ? 0 : 1) - (x.inspStatus === 'Belum Terinspeksi' ? 0 : 1));
    el('tbModalBay').innerHTML = items.map((a, i) => `
      <tr>
        <td>${i + 1}</td>
        <td>${inspPill(a.inspStatus)}</td>
        <td>${matchPill(a.matchStatus)}</td>
        <td><strong>${esc(a.jenis)}</strong></td>
        <td style="font-family:monospace;font-size:11px">${esc(a.tid)}</td>
        <td>${esc(a.merk)} ${a.tipe !== '-' ? '/ ' + esc(a.tipe) : ''}</td>
        <td>${esc(a.sn)}</td>
        <td>${esc(a.ph)}</td>
        <td>${ahiPill(a.ahi)}</td>
        <td>${a.kdPct}%</td>
      </tr>
    `).join('');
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
        <tr>
          <td>${i + 1}</td>
          <td><strong>${esc(t.param)}</strong></td>
          <td><strong>${esc(t.val)}</strong></td>
          <td>${ahiPill(t.ahi)}</td>
        </tr>
      `).join('');
    } else if (a.inspStatus === 'Belum Terinspeksi') {
      el('tbAssetTrig').innerHTML = '<tr><td colspan="4" style="text-align:center;color:#b91c1c;font-weight:600;padding:16px">Peralatan ini belum memiliki data inspeksi pada Power Inspect (Kualitas Data 0% / AHI Belum Dinilai).</td></tr>';
    } else {
      el('tbAssetTrig').innerHTML = '<tr><td colspan="4" style="text-align:center;color:#15803d;font-weight:600;padding:16px">Tidak ada parameter pemicu anomali — seluruh komponen uji berada dalam batas normal (' + esc(a.ahi) + ').</td></tr>';
    }
    el('mAssetMeta').innerHTML = `<strong>Techidentno:</strong> <code>${esc(a.tid)}</code> &nbsp;&bull;&nbsp; <strong>Merk / Tipe:</strong> ${esc(a.merk)} / ${esc(a.tipe)} &nbsp;&bull;&nbsp; <strong>Serial ID:</strong> ${esc(a.sn)} &nbsp;&bull;&nbsp; <strong>Tahun:</strong> ${esc(a.thn)}`;
    el('assetModal').classList.remove('hidden');
  }

  function renderAssets(list) {
    const totalPages = Math.max(1, Math.ceil(list.length / state.pageSize));
    if (state.page > totalPages) state.page = totalPages;
    const start = (state.page - 1) * state.pageSize;
    const slice = list.slice(start, start + state.pageSize);
    el('assetCountInfo').textContent = `Menampilkan ${fmt(slice.length)} dari ${fmt(list.length)} peralatan (klik baris untuk detail komponen AHI)`;
    el('pageInfo').textContent = `Halaman ${state.page} / ${totalPages}`;
    el('btnPrev').disabled = state.page <= 1;
    el('btnNext').disabled = state.page >= totalPages;

    el('tbAssetList').innerHTML = slice.map((a, i) => `
      <tr data-aidx="${i}" title="Klik untuk melihat komponen pembentuk AHI">
        <td>${start + i + 1}</td>
        <td>${inspPill(a.inspStatus)}</td>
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
    `).join('') || '<tr><td colspan="14" style="text-align:center;color:#64748b;padding:24px">Tidak ada peralatan yang cocok.</td></tr>';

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

  function switchView(v) {
    state.view = v;
    document.querySelectorAll('#mainNav .nav-btn').forEach(b => b.classList.toggle('active', b.dataset.view === v));
    el('viewOverview').classList.toggle('hidden', v !== 'overview');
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
  if (el('btnToggleAllPivot')) {
    el('btnToggleAllPivot').addEventListener('click', () => {
      const allU = [...new Set(ASSETS.map(a => a.ultg))];
      if (collapsedPivotUltgs.size < allU.length) allU.forEach(u => collapsedPivotUltgs.add(u));
      else collapsedPivotUltgs.clear();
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

  el('mBayClose').addEventListener('click', () => el('bayModal').classList.add('hidden'));
  el('bayModal').addEventListener('click', e => { if (e.target === el('bayModal')) el('bayModal').classList.add('hidden'); });
  if (el('mAssetClose')) el('mAssetClose').addEventListener('click', () => el('assetModal').classList.add('hidden'));
  if (el('assetModal')) el('assetModal').addEventListener('click', e => { if (e.target === el('assetModal')) el('assetModal').classList.add('hidden'); });

  el('btnExportCsv').addEventListener('click', () => {
    const list = getFilteredAssets();
    const hdr = ['Status Inspeksi', 'Pencocokan PST', 'ULTG', 'Gardu Induk', 'Bay', 'Jenis', 'Techidentno', 'Merk', 'Tipe', 'Serial ID', 'Fasa', 'Tegangan', 'AHI PI', 'Kualitas Data (%)'];
    const lines = [hdr.join(',')].concat(list.map(a => [
      a.inspStatus, a.matchStatus, a.ultg, a.gi, a.bay, a.jenis, a.tid, a.merk, a.tipe, a.sn, a.ph, a.teg, a.ahi, a.kdPct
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
