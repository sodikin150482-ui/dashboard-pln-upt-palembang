(function () {
  const DATA = window.KUBIKEL_DASHBOARD_DATA || { records: [], latest: [] };
  const ALL = DATA.records || [];
  const LATEST = DATA.latest || [];

  const el = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const fmtNum = n => (n === null || n === undefined || n === '' || n === '-') ? '-' : (typeof n === 'number' ? n.toLocaleString('id-ID') : esc(n));

  // Register global numeric data labels plugin for all Chart.js charts
  const plnDataLabels = {
    id: 'plnDataLabels',
    afterDatasetsDraw(chart) {
      const { ctx, data, config } = chart;
      const type = config.type;
      ctx.save();
      ctx.font = '700 10.5px system-ui, -apple-system, Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      data.datasets.forEach((ds, di) => {
        const meta = chart.getDatasetMeta(di);
        if (!meta || meta.hidden) return;
        meta.data.forEach((pt, idx) => {
          const val = ds.data[idx];
          if (val === null || val === undefined || val === 0 || Number.isNaN(Number(val))) return;
          const txt = Number(val) >= 1000 ? Math.round(Number(val)).toLocaleString('id-ID')
            : (Number.isInteger(Number(val)) ? String(val) : Number(val).toFixed(1));
          if (type === 'doughnut' || type === 'pie') {
            const p = pt.tooltipPosition();
            ctx.fillStyle = '#ffffff';
            ctx.fillText(txt, p.x, p.y);
          } else if (type === 'bar') {
            const horiz = config.options && config.options.indexAxis === 'y';
            const stacked = config.options && config.options.scales && ((config.options.scales.x && config.options.scales.x.stacked) || (config.options.scales.y && config.options.scales.y.stacked));
            if (stacked) {
              const b = pt.getProps(['x', 'y', 'base'], true);
              const size = horiz ? Math.abs(b.x - b.base) : Math.abs(b.base - b.y);
              if (size < 16) return;
              ctx.fillStyle = '#ffffff';
              ctx.fillText(txt, horiz ? (b.x + b.base) / 2 : b.x, horiz ? b.y : (b.y + b.base) / 2);
            } else {
              ctx.fillStyle = '#0f172a';
              if (horiz) { ctx.textAlign = 'left'; ctx.fillText(txt, pt.x + 5, pt.y); ctx.textAlign = 'center'; }
              else ctx.fillText(txt, pt.x, pt.y - 8);
            }
          } else if (type === 'line') {
            ctx.fillStyle = '#0f2942';
            ctx.fillText(txt, pt.x, pt.y - 10);
          }
        });
      });
      ctx.restore();
    }
  };
  if (window.Chart) Chart.register(plnDataLabels);

  const state = { tab: 'overview', ultg: '', gi: '', jenis: '', hi: '', year: '', search: '', page: 1, pageSize: 50 };
  const charts = {};

  function hiBadge(hi) {
    if (!hi || hi === '-') return '<span style="color:#94a3b8">-</span>';
    const styles = {
      '5 - Critical':  'background:#fee2e2;color:#b91c1c;border:1px solid #fecaca',
      '4 - Poor':      'background:#ffedd5;color:#c2410c;border:1px solid #fed7aa',
      '3 - Fair':      'background:#fef9c3;color:#a16207;border:1px solid #fef08a',
      '2 - Good':      'background:#dcfce7;color:#15803d;border:1px solid #bbf7d0',
      '1 - Very Good': 'background:#e0f2fe;color:#0369a1;border:1px solid #bae6fd',
      'Belum Dinilai': 'background:#f1f5f9;color:#475569;border:1px solid #e2e8f0'
    };
    return `<span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;white-space:nowrap;${styles[hi] || styles['Belum Dinilai']}">${esc(hi)}</span>`;
  }

  function siklusBadge(s) {
    if (/SESUAI/i.test(s)) return `<span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;background:#dcfce7;color:#15803d;border:1px solid #bbf7d0">${esc(s)}</span>`;
    return `<span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;background:#ffedd5;color:#c2410c;border:1px solid #fed7aa">${esc(s)}</span>`;
  }

  function initHeaderAndDropdowns() {
    el('lastUpdate').textContent = `Update: ${DATA.generatedAt || '-'} WIB`;
    el('bOverview').textContent = ALL.length.toLocaleString('id-ID');
    el('bPmt').textContent = ALL.filter(r => r.jenis === 'PMT 20 KV').length.toLocaleString('id-ID');
    el('bCt').textContent = ALL.filter(r => r.jenis === 'CT 20 KV').length.toLocaleString('id-ID');
    if (el('bPt')) el('bPt').textContent = ALL.filter(r => r.jenis === 'PT / VT 20 KV').length.toLocaleString('id-ID');
    if (el('bKub')) el('bKub').textContent = ALL.filter(r => r.jenis === 'KUBIKEL 20 KV').length.toLocaleString('id-ID');
    el('bSiklus').textContent = LATEST.length.toLocaleString('id-ID');

    const ultgs = [...new Set(ALL.map(r => r.ultg).filter(Boolean))].sort();
    el('fUltg').innerHTML = '<option value="">Semua ULTG (4 Wilayah)</option>' + ultgs.map(u => `<option value="${esc(u)}">${esc(u)}</option>`).join('');
    updateGiDropdown();
  }

  function updateGiDropdown() {
    const gis = [...new Set(ALL.filter(r => !state.ultg || r.ultg === state.ultg).map(r => r.gi).filter(Boolean))].sort();
    if (state.gi && !gis.includes(state.gi)) state.gi = '';
    el('fGi').innerHTML = '<option value="">Semua GI</option>' + gis.map(g => `<option value="${esc(g)}">${esc(g)}</option>`).join('');
    el('fGi').value = state.gi;
  }

  function getFilteredRecords() {
    const q = state.search.trim().toLowerCase();
    return ALL.filter(r => {
      if (state.tab === 'pmt' && r.jenis !== 'PMT 20 KV') return false;
      if (state.tab === 'ct' && r.jenis !== 'CT 20 KV') return false;
      if (state.tab === 'pt' && r.jenis !== 'PT / VT 20 KV') return false;
      if (state.tab === 'kubikel' && r.jenis !== 'KUBIKEL 20 KV') return false;
      if (state.ultg && r.ultg !== state.ultg) return false;
      if (state.gi && r.gi !== state.gi) return false;
      if (state.jenis && r.jenis !== state.jenis) return false;
      if (state.year && r.tahun !== state.year) return false;
      if (state.hi === 'good') { if (r.hi !== '1 - Very Good' && r.hi !== '2 - Good') return false; }
      else if (state.hi && r.hi !== state.hi) return false;
      if (q) {
        const hay = `${r.ultg} ${r.gi} ${r.bay} ${r.peny} ${r.merk} ${r.sn} ${r.hi} ${r.trig} ${r.tgl}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function getFilteredLatest() {
    const q = state.search.trim().toLowerCase();
    return LATEST.filter(r => {
      if (state.ultg && r.ultg !== state.ultg) return false;
      if (state.gi && r.gi !== state.gi) return false;
      if (state.year && !String(r.maxTgl || '').startsWith(state.year)) return false;
      if (q) {
        const hay = `${r.ultg} ${r.gi} ${r.bay} ${r.peny} ${r.siklus} ${r.maxTgl}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderYearStrip() {
    const strip = el('yearStrip');
    const base = ALL.filter(r => {
      if (state.tab === 'pmt' && r.jenis !== 'PMT 20 KV') return false;
      if (state.tab === 'ct' && r.jenis !== 'CT 20 KV') return false;
      if (state.tab === 'pt' && r.jenis !== 'PT / VT 20 KV') return false;
      if (state.tab === 'kubikel' && r.jenis !== 'KUBIKEL 20 KV') return false;
      if (state.ultg && r.ultg !== state.ultg) return false;
      if (state.gi && r.gi !== state.gi) return false;
      if (state.jenis && r.jenis !== state.jenis) return false;
      return true;
    });
    const years = ['2026', '2025', '2024', '2023', '2022', '2021'];
    const mkBtn = (val, lbl, cnt) => {
      const act = state.year === val;
      return `<button type="button" class="yr-chip" data-yr="${val}" style="cursor:pointer;display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:999px;font-size:11.5px;font-weight:700;background:${act ? '#0f2942' : '#f8fafc'};color:${act ? '#fff' : '#1e293b'};border:1px solid ${act ? '#0f2942' : '#cbd5e1'}">${lbl} <span style="background:${act ? 'rgba(255,255,255,0.22)' : '#e2e8f0'};color:${act ? '#fff' : '#334155'};padding:1px 6px;border-radius:999px;font-size:10.5px">${cnt.toLocaleString('id-ID')}</span></button>`;
    };
    strip.innerHTML = '<span style="font-size:12px;font-weight:700;color:#334155;margin-right:2px">Tahun Pengujian:</span>' +
      mkBtn('', 'Semua Tahun', base.length) +
      years.map(y => mkBtn(y, y, base.filter(r => r.tahun === y).length)).join('');
    strip.querySelectorAll('.yr-chip').forEach(btn => {
      btn.addEventListener('click', () => { state.year = btn.dataset.yr; state.page = 1; renderAll(); });
    });
  }

  function renderKpis(list) {
    const tot = list.length;
    const vg = list.filter(r => r.hi === '1 - Very Good').length;
    const gd = list.filter(r => r.hi === '2 - Good').length;
    const fr = list.filter(r => r.hi === '3 - Fair').length;
    const pr = list.filter(r => r.hi === '4 - Poor').length;
    const cr = list.filter(r => r.hi === '5 - Critical').length;
    const scored = list.filter(r => typeof r.score === 'number');
    const avg = scored.length ? (scored.reduce((s, r) => s + r.score, 0) / scored.length) : 0;
    const pct = n => tot ? ((n / tot) * 100).toFixed(1) + '%' : '0%';

    el('kTotal').textContent = tot.toLocaleString('id-ID');
    el('kTotalSub').textContent = `${scored.length.toLocaleString('id-ID')} dinilai (${pct(scored.length)})`;
    el('kAvgHi').textContent = avg.toFixed(1) + '%';
    el('kAvgSub').textContent = avg >= 85 ? 'Status Armada: SANGAT BAIK' : avg >= 70 ? 'Status Armada: BAIK' : 'Status Armada: PERHATIAN';
    el('kGood').textContent = (vg + gd).toLocaleString('id-ID');
    el('kGoodSub').textContent = `${pct(vg + gd)} (VG: ${vg}, Good: ${gd})`;
    el('kFair').textContent = fr.toLocaleString('id-ID');
    el('kFairSub').textContent = `${pct(fr)} perlu pantauan`;
    el('kPoor').textContent = pr.toLocaleString('id-ID');
    el('kPoorSub').textContent = `${pct(pr)} prioritas korektif`;
    el('kCrit').textContent = cr.toLocaleString('id-ID');
    el('kCritSub').textContent = `${pct(cr)} tindak lanjut segera`;
  }

  function renderHiPerEquip() {
    const sec = el('hiPerEquipSection');
    const grid = el('hiPerEquipGrid');
    if (!sec || !grid) return;
    const show = state.tab === 'overview';
    sec.style.display = show ? '' : 'none';
    if (!show) return;

    const q = state.search.trim().toLowerCase();
    const base = ALL.filter(r => {
      if (state.ultg && r.ultg !== state.ultg) return false;
      if (state.gi && r.gi !== state.gi) return false;
      if (state.year && r.tahun !== state.year) return false;
      if (q) {
        const hay = `${r.ultg} ${r.gi} ${r.bay} ${r.peny} ${r.merk} ${r.sn} ${r.hi} ${r.trig} ${r.tgl}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const equipDefs = [
      { key: 'PMT 20 KV',     label: 'PMT 20 kV',     accent: '#d97706', bg: '#fffbeb', canvasId: 'chartEquipPmt' },
      { key: 'CT 20 KV',      label: 'CT 20 kV',      accent: '#2563eb', bg: '#eff6ff', canvasId: 'chartEquipCt' },
      { key: 'PT / VT 20 KV', label: 'PT / VT 20 kV', accent: '#7c3aed', bg: '#f5f3ff', canvasId: 'chartEquipPt' },
      { key: 'KUBIKEL 20 KV', label: 'Kubikel 20 kV', accent: '#0d9488', bg: '#f0fdfa', canvasId: 'chartEquipKub' }
    ];
    const tiers = [
      { k: '1 - Very Good', short: '1-VG',   c: '#0284c7', pillBg: '#e0f2fe', pillFg: '#0369a1' },
      { k: '2 - Good',      short: '2-Good', c: '#16a34a', pillBg: '#dcfce7', pillFg: '#15803d' },
      { k: '3 - Fair',      short: '3-Fair', c: '#eab308', pillBg: '#fef9c3', pillFg: '#a16207' },
      { k: '4 - Poor',      short: '4-Poor', c: '#f97316', pillBg: '#ffedd5', pillFg: '#c2410c' },
      { k: '5 - Critical',  short: '5-Crit', c: '#dc2626', pillBg: '#fee2e2', pillFg: '#b91c1c' },
      { k: 'Belum Dinilai', short: 'Belum',  c: '#94a3b8', pillBg: '#f1f5f9', pillFg: '#475569' }
    ];

    if (el('hiEquipActiveTag')) {
      el('hiEquipActiveTag').textContent = state.jenis ? `Filter aktif: ${state.jenis}${state.hi ? ' • ' + state.hi : ''}` : '';
    }

    grid.innerHTML = equipDefs.map(ed => {
      const sub = base.filter(r => r.jenis === ed.key);
      const scored = sub.filter(r => typeof r.score === 'number');
      const avg = scored.length ? (scored.reduce((s, r) => s + r.score, 0) / scored.length) : 0;
      const isActive = state.jenis === ed.key;
      const pills = tiers.map(t => {
        const cnt = sub.filter(r => r.hi === t.k).length;
        const pAct = isActive && state.hi === t.k;
        return `<button type="button" class="eq-hi-pill" data-jenis="${esc(ed.key)}" data-hi="${esc(t.k)}" style="cursor:pointer;display:flex;justify-content:space-between;align-items:center;padding:3px 7px;border-radius:6px;font-size:10.5px;font-weight:700;background:${pAct ? t.c : t.pillBg};color:${pAct ? '#fff' : t.pillFg};border:1px solid ${pAct ? t.c : 'transparent'}"><span>${t.short}</span><span>${cnt.toLocaleString('id-ID')}</span></button>`;
      }).join('');
      return `
        <div class="eq-hi-card" style="background:#fff;border:1.5px solid ${isActive ? ed.accent : '#e2e8f0'};border-top:4px solid ${ed.accent};border-radius:12px;padding:11px 12px;box-shadow:0 2px 8px rgba(15,41,66,0.05)">
          <div class="eq-hi-head" data-jenis="${esc(ed.key)}" style="cursor:pointer;display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;gap:6px">
            <div>
              <div style="font-size:13px;font-weight:800;color:#0f2942">${ed.label}</div>
              <div style="font-size:11px;color:#64748b">${sub.length.toLocaleString('id-ID')} unit • ${scored.length.toLocaleString('id-ID')} dinilai</div>
            </div>
            <div style="text-align:right;background:${ed.bg};border:1px solid ${ed.accent}33;border-radius:8px;padding:4px 8px">
              <div style="font-size:16px;font-weight:800;color:${ed.accent};line-height:1.1">${avg.toFixed(1)}%</div>
              <div style="font-size:9.5px;font-weight:700;color:#475569">HI Rata²</div>
            </div>
          </div>
          <div style="display:grid;grid-template-columns:108px 1fr;gap:8px;align-items:center">
            <div style="height:108px;position:relative"><canvas id="${ed.canvasId}"></canvas></div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px">${pills}</div>
          </div>
        </div>`;
    }).join('');

    equipDefs.forEach(ed => {
      const sub = base.filter(r => r.jenis === ed.key);
      if (charts[ed.canvasId]) charts[ed.canvasId].destroy();
      const cv = el(ed.canvasId);
      if (!cv) return;
      charts[ed.canvasId] = new Chart(cv, {
        type: 'doughnut',
        data: {
          labels: tiers.map(t => t.short),
          datasets: [{ data: tiers.map(t => sub.filter(r => r.hi === t.k).length), backgroundColor: tiers.map(t => t.c), borderWidth: 1 }]
        },
        options: {
          responsive: true, maintainAspectRatio: false, cutout: '48%',
          plugins: { legend: { display: false } }
        }
      });
    });

    grid.querySelectorAll('.eq-hi-head').forEach(hd => {
      hd.addEventListener('click', () => {
        const j = hd.dataset.jenis;
        state.jenis = (state.jenis === j && !state.hi) ? '' : j;
        state.hi = '';
        el('fJenis').value = state.jenis;
        el('fHi').value = '';
        state.page = 1;
        renderAll();
      });
    });
    grid.querySelectorAll('.eq-hi-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        const j = btn.dataset.jenis;
        const h = btn.dataset.hi;
        if (state.jenis === j && state.hi === h) {
          state.jenis = ''; state.hi = '';
        } else {
          state.jenis = j; state.hi = h;
        }
        el('fJenis').value = state.jenis;
        el('fHi').value = state.hi;
        state.page = 1;
        renderAll();
      });
    });
  }

  function renderCharts(list) {
    const showCharts = state.tab === 'overview';
    if (el('chartsWrapper')) el('chartsWrapper').style.display = showCharts ? '' : 'none';
    if (!showCharts) return;

    // 1. HI Distribution Doughnut
    const hiKeys = ['1 - Very Good', '2 - Good', '3 - Fair', '4 - Poor', '5 - Critical', 'Belum Dinilai'];
    const hiCols = ['#0284c7', '#16a34a', '#eab308', '#f97316', '#dc2626', '#94a3b8'];
    if (charts.hi) charts.hi.destroy();
    charts.hi = new Chart(el('chartHiDist'), {
      type: 'doughnut',
      data: { labels: hiKeys, datasets: [{ data: hiKeys.map(k => list.filter(r => r.hi === k).length), backgroundColor: hiCols, borderWidth: 1 }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'right', labels: { boxWidth: 11, font: { size: 10.5 } } } } }
    });

    // 2. Yearly AHI (%) Trend Multi-Line (2021-2026)
    const yrs = ['2021', '2022', '2023', '2024', '2025', '2026'];
    const avgScore = arr => {
      const sc = arr.filter(r => typeof r.score === 'number');
      return sc.length ? Number((sc.reduce((s, r) => s + r.score, 0) / sc.length).toFixed(1)) : null;
    };
    const lineDefs = [
      { label: 'Rata-rata Semua 20 kV', fn: y => avgScore(list.filter(r => r.tahun === y)), c: '#0f2942', w: 3, dash: [] },
      { label: 'PMT 20 KV', fn: y => avgScore(list.filter(r => r.tahun === y && r.jenis === 'PMT 20 KV')), c: '#d97706', w: 2, dash: [] },
      { label: 'CT 20 KV', fn: y => avgScore(list.filter(r => r.tahun === y && r.jenis === 'CT 20 KV')), c: '#2563eb', w: 2, dash: [] },
      { label: 'PT / VT 20 KV', fn: y => avgScore(list.filter(r => r.tahun === y && r.jenis === 'PT / VT 20 KV')), c: '#7c3aed', w: 2, dash: [4, 3] },
      { label: 'KUBIKEL 20 KV', fn: y => avgScore(list.filter(r => r.tahun === y && r.jenis === 'KUBIKEL 20 KV')), c: '#0d9488', w: 2, dash: [2, 2] }
    ];
    if (charts.yr) charts.yr.destroy();
    charts.yr = new Chart(el('chartYearTrend'), {
      type: 'line',
      data: {
        labels: yrs,
        datasets: lineDefs.map(d => ({
          label: d.label, data: yrs.map(d.fn), borderColor: d.c, backgroundColor: d.c,
          borderWidth: d.w, borderDash: d.dash, tension: 0.25, pointRadius: 4, spanGaps: true, fill: false
        }))
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        scales: { y: { min: 60, max: 105, title: { display: true, text: 'Skor AHI (%)' } } },
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } } }
      }
    });

    // 3. Rata-rata HI (%) per ULTG (6 ULTG: Sumsel & Bangka Belitung)
    const ultgs = ['ULTG BOOMBARU', 'ULTG KERAMASAN', 'ULTG BORANG', 'ULTG BETUNG', 'ULTG BANGKA', 'ULTG BELITUNG'];
    const uAvg = ultgs.map(u => {
      const sub = list.filter(r => r.ultg === u && typeof r.score === 'number');
      return sub.length ? Number((sub.reduce((s, r) => s + r.score, 0) / sub.length).toFixed(1)) : 0;
    });
    const uBad = ultgs.map(u => list.filter(r => r.ultg === u && (r.hi === '5 - Critical' || r.hi === '4 - Poor')).length);
    if (charts.ultg) charts.ultg.destroy();
    charts.ultg = new Chart(el('chartUltgHi'), {
      type: 'bar',
      data: {
        labels: ultgs.map(u => u.replace('ULTG ', '')),
        datasets: [
          { label: 'Rata-rata HI (%)', data: uAvg, backgroundColor: '#0284c7', borderRadius: 6 },
          { label: 'Unit Critical + Poor', data: uBad, backgroundColor: '#ef4444', borderRadius: 6 }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        scales: { y: { beginAtZero: true, max: 110 } },
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10.5 } } } }
      }
    });

    // 4. Top 10 GI with Critical + Poor
    const giMap = {};
    list.forEach(r => {
      if (r.hi === '5 - Critical' || r.hi === '4 - Poor') {
        if (!giMap[r.gi]) giMap[r.gi] = { cr: 0, pr: 0 };
        if (r.hi === '5 - Critical') giMap[r.gi].cr++; else giMap[r.gi].pr++;
      }
    });
    const topGi = Object.entries(giMap).sort((a, b) => (b[1].cr + b[1].pr) - (a[1].cr + a[1].pr)).slice(0, 10);
    if (charts.gi) charts.gi.destroy();
    charts.gi = new Chart(el('chartTopGi'), {
      type: 'bar',
      data: {
        labels: topGi.map(x => x[0].replace(/^GIS?\s+\d+\s*KV\s+/i, '')),
        datasets: [
          { label: '5 - Critical', data: topGi.map(x => x[1].cr), backgroundColor: '#dc2626' },
          { label: '4 - Poor', data: topGi.map(x => x[1].pr), backgroundColor: '#f97316' }
        ]
      },
      options: {
        indexAxis: 'y', responsive: true, maintainAspectRatio: false,
        scales: { x: { stacked: true, beginAtZero: true }, y: { stacked: true, ticks: { font: { size: 10 } } } },
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10.5 } } } }
      }
    });
  }

  function renderTrendAhiView(list) {
    const sec = el('trendAhiSection');
    if (!sec) return;
    const isTrend = state.tab === 'trend';
    sec.style.display = isTrend ? '' : 'none';
    if (!isTrend) return;

    const yrs = ['2021', '2022', '2023', '2024', '2025', '2026'];
    const avgScore = arr => {
      const sc = arr.filter(r => typeof r.score === 'number');
      return sc.length ? Number((sc.reduce((s, r) => s + r.score, 0) / sc.length).toFixed(1)) : null;
    };

    // Chart A: Multi-line per Jenis Peralatan
    if (charts.trMtu) charts.trMtu.destroy();
    charts.trMtu = new Chart(el('chartTrMtu'), {
      type: 'line',
      data: {
        labels: yrs,
        datasets: [
          { label: 'Semua 20 kV', data: yrs.map(y => avgScore(list.filter(r => r.tahun === y))), borderColor: '#0f2942', borderWidth: 3, tension: 0.25, pointRadius: 4, spanGaps: true },
          { label: 'PMT 20 KV', data: yrs.map(y => avgScore(list.filter(r => r.tahun === y && r.jenis === 'PMT 20 KV'))), borderColor: '#d97706', borderWidth: 2, tension: 0.25, pointRadius: 4, spanGaps: true },
          { label: 'CT 20 KV', data: yrs.map(y => avgScore(list.filter(r => r.tahun === y && r.jenis === 'CT 20 KV'))), borderColor: '#2563eb', borderWidth: 2, tension: 0.25, pointRadius: 4, spanGaps: true },
          { label: 'PT / VT 20 KV', data: yrs.map(y => avgScore(list.filter(r => r.tahun === y && r.jenis === 'PT / VT 20 KV'))), borderColor: '#7c3aed', borderWidth: 2, borderDash: [4, 3], tension: 0.25, pointRadius: 4, spanGaps: true },
          { label: 'KUBIKEL 20 KV', data: yrs.map(y => avgScore(list.filter(r => r.tahun === y && r.jenis === 'KUBIKEL 20 KV'))), borderColor: '#0d9488', borderWidth: 2, borderDash: [2, 2], tension: 0.25, pointRadius: 4, spanGaps: true }
        ]
      },
      options: { responsive: true, maintainAspectRatio: false, scales: { y: { min: 60, max: 105 } }, plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } } } }
    });

    // Chart B: Stacked Bar Distribusi Kelas AHI per Tahun
    const hiDefs = [
      { k: '1 - Very Good', c: '#0284c7' },
      { k: '2 - Good', c: '#16a34a' },
      { k: '3 - Fair', c: '#eab308' },
      { k: '4 - Poor', c: '#f97316' },
      { k: '5 - Critical', c: '#dc2626' }
    ];
    if (charts.trDist) charts.trDist.destroy();
    charts.trDist = new Chart(el('chartTrDist'), {
      type: 'bar',
      data: {
        labels: yrs,
        datasets: hiDefs.map(d => ({ label: d.k, backgroundColor: d.c, data: yrs.map(y => list.filter(r => r.tahun === y && r.hi === d.k).length) }))
      },
      options: { responsive: true, maintainAspectRatio: false, scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true } }, plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } } } }
    });

    // Chart C: Multi-line per ULTG
    const ultgDefs = [
      { u: 'ULTG BOOMBARU', c: '#0284c7' },
      { u: 'ULTG KERAMASAN', c: '#16a34a' },
      { u: 'ULTG BORANG', c: '#d97706' },
      { u: 'ULTG BETUNG', c: '#dc2626' }
    ];
    if (charts.trUltg) charts.trUltg.destroy();
    charts.trUltg = new Chart(el('chartTrUltg'), {
      type: 'line',
      data: {
        labels: yrs,
        datasets: ultgDefs.map(d => ({ label: d.u.replace('ULTG ', ''), data: yrs.map(y => avgScore(list.filter(r => r.tahun === y && r.ultg === d.u))), borderColor: d.c, borderWidth: 2.2, tension: 0.25, pointRadius: 4, spanGaps: true }))
      },
      options: { responsive: true, maintainAspectRatio: false, scales: { y: { min: 60, max: 105 } }, plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } } } }
    });

    // Chart D: Bar Critical + Poor per Tahun
    if (charts.trBad) charts.trBad.destroy();
    charts.trBad = new Chart(el('chartTrBad'), {
      type: 'bar',
      data: {
        labels: yrs,
        datasets: [
          { label: '5 - Critical', backgroundColor: '#dc2626', data: yrs.map(y => list.filter(r => r.tahun === y && r.hi === '5 - Critical').length) },
          { label: '4 - Poor', backgroundColor: '#f97316', data: yrs.map(y => list.filter(r => r.tahun === y && r.hi === '4 - Poor').length) }
        ]
      },
      options: { responsive: true, maintainAspectRatio: false, scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true } }, plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } } } }
    });

    // Matriks Tabel Trend AHI Tahunan
    const matrixRows = [
      { lbl: 'TOTAL ARMADA 20 KV', fn: y => list.filter(r => r.tahun === y), bold: true },
      { lbl: '• PMT 20 KV', fn: y => list.filter(r => r.tahun === y && r.jenis === 'PMT 20 KV') },
      { lbl: '• CT 20 KV', fn: y => list.filter(r => r.tahun === y && r.jenis === 'CT 20 KV') },
      { lbl: '• PT / VT 20 KV', fn: y => list.filter(r => r.tahun === y && r.jenis === 'PT / VT 20 KV') },
      { lbl: '• KUBIKEL 20 KV', fn: y => list.filter(r => r.tahun === y && r.jenis === 'KUBIKEL 20 KV') },
      ...ultgDefs.map(d => ({ lbl: d.u, fn: y => list.filter(r => r.tahun === y && r.ultg === d.u) }))
    ];
    el('trMatrixTbody').innerHTML = matrixRows.map(mr => {
      const vals = yrs.map(y => {
        const sub = mr.fn(y);
        const av = avgScore(sub);
        return { av, n: sub.length };
      });
      const valid = vals.filter(v => v.av !== null);
      let deltaHtml = '<span style="color:#94a3b8">-</span>';
      if (valid.length >= 2) {
        const diff = Number((valid[valid.length - 1].av - valid[0].av).toFixed(1));
        const clr = diff > 0.5 ? '#15803d' : diff < -0.5 ? '#b91c1c' : '#0369a1';
        const arrow = diff > 0.5 ? '&#9650; MEMBAIK' : diff < -0.5 ? '&#9660; MENURUN' : '&#9679; STABIL';
        deltaHtml = `<span style="font-weight:700;color:${clr}">${arrow} (${diff >= 0 ? '+' : ''}${diff}%)</span>`;
      }
      const trStyle = mr.bold ? ' style="background:#f0f9ff;font-weight:700"' : '';
      return `<tr${trStyle}><td>${mr.lbl}</td>${vals.map(v => `<td style="text-align:center">${v.av !== null ? `<strong>${v.av}%</strong> <span style="font-size:10.5px;color:#64748b">(${v.n})</span>` : '-'}</td>`).join('')}<td>${deltaHtml}</td></tr>`;
    }).join('');
  }

  function renderTable(list) {
    if (state.tab === 'trend') {
      // Build multi-year feeder trend comparison (Penyulang with >=2 test periods across years)
      const grp = new Map();
      list.forEach(r => {
        const k = `${r.gi}|${r.peny}|${r.jenis}`;
        if (!grp.has(k)) grp.set(k, []);
        grp.get(k).push(r);
      });
      const trendItems = [];
      grp.forEach(arr => {
        if (arr.length < 2) return;
        const sorted = arr.slice().sort((a, b) => a.tgl.localeCompare(b.tgl));
        const first = sorted[0], last = sorted[sorted.length - 1];
        const s1 = first.score, s2 = last.score;
        let arah = 'STABIL';
        if (typeof s1 === 'number' && typeof s2 === 'number') {
          if (s2 < s1) arah = 'MEMBURUK';
          else if (s2 > s1) arah = 'MEMBAIK';
        }
        trendItems.push({ first, last, cnt: sorted.length, arah, id: last.id });
      });
      const ordArah = { 'MEMBURUK': 0, 'MEMBAIK': 1, 'STABIL': 2 };
      trendItems.sort((a, b) => (ordArah[a.arah] ?? 9) - (ordArah[b.arah] ?? 9) || b.last.tgl.localeCompare(a.last.tgl));

      const totalPages = Math.max(1, Math.ceil(trendItems.length / state.pageSize));
      if (state.page > totalPages) state.page = totalPages;
      const start = (state.page - 1) * state.pageSize;
      const slice = trendItems.slice(start, start + state.pageSize);
      el('tblTitle').textContent = 'Perbandingan Trend AHI Multi-Tahun per Penyulang (≥ 2 Periode Uji)';
      el('tblSub').textContent = 'Menampilkan pergeseran kondisi AHI dari pengujian awal ke pengujian terakhir — klik baris untuk grafik tren lengkap.';
      el('rowCountInfo').textContent = `Menampilkan ${slice.length} dari ${trendItems.length} penyulang multi-periode`;
      el('pageInfo').textContent = `Hal ${state.page} / ${totalPages}`;
      el('btnPrev').disabled = state.page <= 1;
      el('btnNext').disabled = state.page >= totalPages;

      el('mainThead').innerHTML = `<tr>
        <th style="width:36px">#</th><th>Jenis</th><th>ULTG</th><th>Gardu Induk</th><th>Penyulang</th><th>Jml Uji</th>
        <th>Uji Awal</th><th>AHI Awal</th><th>Uji Terakhir</th><th>AHI Terakhir</th><th>Arah Trend AHI</th><th>Pemicu Terakhir</th>
      </tr>`;
      el('mainTbody').innerHTML = slice.map((t, i) => {
        const aStyle = t.arah === 'MEMBURUK' ? 'background:#fee2e2;color:#b91c1c;border:1px solid #fecaca'
          : t.arah === 'MEMBAIK' ? 'background:#dcfce7;color:#15803d;border:1px solid #bbf7d0'
          : 'background:#e0f2fe;color:#0369a1;border:1px solid #bae6fd';
        return `<tr data-rid="${t.id}" style="cursor:pointer">
          <td>${start + i + 1}</td>
          <td><span class="pill pill-mtu">${esc(t.last.jenis.replace(' 20 KV', ''))}</span></td>
          <td>${esc(t.last.ultg)}</td><td><strong>${esc(t.last.gi)}</strong></td><td><strong>${esc(t.last.peny)}</strong></td>
          <td style="text-align:center">${t.cnt}x</td>
          <td style="white-space:nowrap">${esc(t.first.tgl)}</td><td>${hiBadge(t.first.hi)}</td>
          <td style="white-space:nowrap"><strong>${esc(t.last.tgl)}</strong></td><td>${hiBadge(t.last.hi)}</td>
          <td><span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;${aStyle}">${t.arah}</span></td>
          <td class="col-wrap">${esc(t.last.trig)}</td>
        </tr>`;
      }).join('') || '<tr><td colspan="12" style="text-align:center;padding:24px;color:#64748b">Belum ada penyulang dengan ≥ 2 periode uji pada filter ini.</td></tr>';

      el('mainTbody').querySelectorAll('tr[data-rid]').forEach(tr => {
        tr.addEventListener('click', () => {
          const rec = ALL.find(x => x.id === Number(tr.dataset.rid));
          if (rec) openDetailModal(rec);
        });
      });
      return;
    }

    if (state.tab === 'siklus') {
      const lList = getFilteredLatest();
      const totalPages = Math.max(1, Math.ceil(lList.length / state.pageSize));
      if (state.page > totalPages) state.page = totalPages;
      const start = (state.page - 1) * state.pageSize;
      const slice = lList.slice(start, start + state.pageSize);
      el('tblTitle').textContent = 'Rekap Tanggal Pengujian Terakhir & Siklus Har 2 Tahunan (Per Penyulang)';
      el('tblSub').textContent = '1 baris per Penyulang unik — memantau kepatuhan siklus pemeliharaan 2 tahunan (≤ 730 hari).';
      el('rowCountInfo').textContent = `Menampilkan ${slice.length} dari ${lList.length} penyulang`;
      el('pageInfo').textContent = `Hal ${state.page} / ${totalPages}`;
      el('btnPrev').disabled = state.page <= 1;
      el('btnNext').disabled = state.page >= totalPages;

      el('mainThead').innerHTML = `<tr>
        <th style="width:36px">#</th><th>ULTG</th><th>Gardu Induk (GI)</th><th>Bay Kubikel</th><th>Penyulang</th>
        <th>Riwayat</th><th>Tgl Terakhir PMT</th><th>HI PMT</th><th>Tgl Terakhir CT</th><th>HI CT</th>
        <th>Tgl Terakhir Kubikel</th><th>Tanggal Terakhir</th><th>Umur (Hari)</th><th>Status Siklus Har 2 Thn</th>
      </tr>`;
      el('mainTbody').innerHTML = slice.map((x, i) => `
        <tr>
          <td>${start + i + 1}</td><td>${esc(x.ultg)}</td><td><strong>${esc(x.gi)}</strong></td>
          <td style="font-size:11.5px">${esc(x.bay)}</td><td><strong>${esc(x.peny)}</strong></td>
          <td style="text-align:center">${x.cnt}</td>
          <td style="white-space:nowrap">${esc(x.tglPmt)}</td><td>${hiBadge(x.hiPmt)}</td>
          <td style="white-space:nowrap">${esc(x.tglCt)}</td><td>${hiBadge(x.hiCt)}</td>
          <td style="white-space:nowrap">${esc(x.tglKub)}</td>
          <td style="white-space:nowrap"><strong>${esc(x.maxTgl)}</strong></td>
          <td style="text-align:right">${fmtNum(x.days)}</td>
          <td>${siklusBadge(x.siklus)}</td>
        </tr>
      `).join('') || '<tr><td colspan="14" style="text-align:center;padding:24px;color:#64748b">Tidak ada data penyulang sesuai filter.</td></tr>';
      return;
    }

    const totalPages = Math.max(1, Math.ceil(list.length / state.pageSize));
    if (state.page > totalPages) state.page = totalPages;
    const start = (state.page - 1) * state.pageSize;
    const slice = list.slice(start, start + state.pageSize);
    el('tblTitle').textContent = state.tab === 'pmt' ? 'Daftar Hasil Pengujian PMT 20 kV (SKDIR 0520-2)'
      : state.tab === 'ct' ? 'Daftar Hasil Pengujian CT 20 kV (SKDIR 0520-2)'
      : state.tab === 'pt' ? 'Daftar Hasil Pengujian PT / VT 20 kV (SKDIR 0520-2)'
      : 'Daftar Hasil Pengujian & Health Index Kubikel 20 kV';
    el('tblSub').textContent = 'Klik baris mana saja untuk melihat grafik trend multi-tahun & rincian hasil uji R / S / T.';
    el('rowCountInfo').textContent = `Menampilkan ${slice.length} dari ${list.length.toLocaleString('id-ID')} unit`;
    el('pageInfo').textContent = `Hal ${state.page} / ${totalPages}`;
    el('btnPrev').disabled = state.page <= 1;
    el('btnNext').disabled = state.page >= totalPages;

    if (state.tab === 'pmt') {
      el('mainThead').innerHTML = `<tr>
        <th style="width:36px">#</th><th>Tanggal</th><th>ULTG</th><th>Gardu Induk</th><th>Penyulang</th><th>Merk / S/N</th>
        <th>Iso Atas R/S/T (MΩ)</th><th>Iso Bawah R/S/T (MΩ)</th><th>Kontak R/S/T (μΩ)</th><th>Open R/S/T (ms)</th><th>Δt (ms)</th>
        <th>Health Index (HI)</th><th>Skor</th><th>Parameter Pemicu</th>
      </tr>`;
      el('mainTbody').innerHTML = slice.map((r, i) => `
        <tr data-rid="${r.id}" style="cursor:pointer">
          <td>${start + i + 1}</td><td style="white-space:nowrap"><strong>${esc(r.tgl)}</strong></td>
          <td>${esc(r.ultg)}</td><td><strong>${esc(r.gi)}</strong></td><td>${esc(r.peny)}</td>
          <td style="font-size:11.5px">${esc(r.merk)}<div style="color:#64748b">${esc(r.sn)}</div></td>
          <td style="white-space:nowrap">${fmtNum(r.iso1R)} / ${fmtNum(r.iso1S)} / ${fmtNum(r.iso1T)}</td>
          <td style="white-space:nowrap">${fmtNum(r.iso2R)} / ${fmtNum(r.iso2S)} / ${fmtNum(r.iso2T)}</td>
          <td style="white-space:nowrap">${fmtNum(r.ktkR)} / ${fmtNum(r.ktkS)} / ${fmtNum(r.ktkT)}</td>
          <td style="white-space:nowrap">${fmtNum(r.openR)} / ${fmtNum(r.openS)} / ${fmtNum(r.openT)}</td>
          <td style="text-align:right">${fmtNum(r.dt)}</td>
          <td>${hiBadge(r.hi)}</td><td style="font-weight:700">${r.score !== null ? r.score + '%' : '-'}</td>
          <td class="col-wrap">${esc(r.trig)}</td>
        </tr>
      `).join('');
    } else if (state.tab === 'ct' || state.tab === 'pt') {
      el('mainThead').innerHTML = `<tr>
        <th style="width:36px">#</th><th>Tanggal</th><th>ULTG</th><th>Gardu Induk</th><th>Penyulang</th><th>Merk / S/N</th>
        <th>Iso P-G R/S/T (MΩ)</th><th>Iso P-S R/S/T (MΩ)</th><th>Err Rasio R (%)</th><th>Err S/T (%)</th>
        <th>Health Index (HI)</th><th>Skor</th><th>Parameter Pemicu</th>
      </tr>`;
      el('mainTbody').innerHTML = slice.map((r, i) => `
        <tr data-rid="${r.id}" style="cursor:pointer">
          <td>${start + i + 1}</td><td style="white-space:nowrap"><strong>${esc(r.tgl)}</strong></td>
          <td>${esc(r.ultg)}</td><td><strong>${esc(r.gi)}</strong></td><td>${esc(r.peny)}</td>
          <td style="font-size:11.5px">${esc(r.merk)}<div style="color:#64748b">${esc(r.sn)}</div></td>
          <td style="white-space:nowrap">${fmtNum(r.iso1R)} / ${fmtNum(r.iso1S)} / ${fmtNum(r.iso1T)}</td>
          <td style="white-space:nowrap">${fmtNum(r.iso2R)} / ${fmtNum(r.iso2S)} / ${fmtNum(r.iso2T)}</td>
          <td style="text-align:right">${fmtNum(r.errR)}</td><td>${esc(r.errST)}</td>
          <td>${hiBadge(r.hi)}</td><td style="font-weight:700">${r.score !== null ? r.score + '%' : '-'}</td>
          <td class="col-wrap">${esc(r.trig)}</td>
        </tr>
      `).join('');
    } else {
      el('mainThead').innerHTML = `<tr>
        <th style="width:36px">#</th><th>Tanggal</th><th>Jenis</th><th>ULTG</th><th>Gardu Induk</th><th>Penyulang / Bay</th>
        <th>Iso Min (MΩ)</th><th>Kontak / Err</th><th>Open / Δt</th><th>Health Index (HI)</th><th>Skor</th><th>Parameter Pemicu</th>
      </tr>`;
      el('mainTbody').innerHTML = slice.map((r, i) => `
        <tr data-rid="${r.id}" style="cursor:pointer">
          <td>${start + i + 1}</td><td style="white-space:nowrap"><strong>${esc(r.tgl)}</strong></td>
          <td><span class="pill pill-mtu">${esc(r.jenis.replace(' 20 KV', ''))}</span></td>
          <td>${esc(r.ultg)}</td><td><strong>${esc(r.gi)}</strong></td>
          <td><strong>${esc(r.peny)}</strong><div style="font-size:11px;color:#64748b">${esc(r.bay)}</div></td>
          <td style="text-align:right;white-space:nowrap">${fmtNum(r.minIso)}</td>
          <td style="white-space:nowrap">${r.maxKtk !== '-' ? fmtNum(r.maxKtk) + ' μΩ' : (r.errR !== '-' ? r.errR + '%' : '-')}</td>
          <td style="white-space:nowrap">${r.maxOpen !== '-' ? r.maxOpen + ' ms' : '-'}${r.dt !== '-' ? ' / Δt ' + r.dt : ''}</td>
          <td>${hiBadge(r.hi)}</td><td style="font-weight:700">${r.score !== null ? r.score + '%' : '-'}</td>
          <td class="col-wrap">${esc(r.trig)}</td>
        </tr>
      `).join('');
    }

    el('mainTbody').querySelectorAll('tr[data-rid]').forEach(tr => {
      tr.addEventListener('click', () => {
        const rec = ALL.find(x => x.id === Number(tr.dataset.rid));
        if (rec) openDetailModal(rec);
      });
    });
  }

  function openDetailModal(r) {
    el('mBadges').innerHTML = `<span class="pill pill-mtu">${esc(r.jenis)}</span> ${hiBadge(r.hi)}`;
    el('mTitle').textContent = `${r.gi} — ${r.peny}`;
    el('mSub').textContent = `${r.ultg} • Bay: ${r.bay} • Merk: ${r.merk} • S/N: ${r.sn}`;
    el('mInfoGrid').innerHTML = `
      <div class="info-item"><div class="lbl">Tanggal Pengujian</div><div class="val">${esc(r.tgl)}</div></div>
      <div class="info-item"><div class="lbl">Health Index (SKDIR 520)</div><div class="val">${esc(r.hi)}</div></div>
      <div class="info-item"><div class="lbl">Skor HI</div><div class="val">${r.score !== null ? r.score + '%' : '-'}</div></div>
      <div class="info-item"><div class="lbl">Isolasi Minimum</div><div class="val">${r.minIso !== '-' ? fmtNum(r.minIso) + ' MΩ' : '-'}</div></div>
    `;

    const rows = [];
    if (r.jenis === 'PMT 20 KV') {
      rows.push(['Tahanan Isolasi Atas - Tanah (MΩ)', r.iso1R, r.iso1S, r.iso1T, '≥ 20 MΩ (>1 MΩ/kV)']);
      rows.push(['Tahanan Isolasi Bawah - Tanah (MΩ)', r.iso2R, r.iso2S, r.iso2T, '≥ 20 MΩ (>1 MΩ/kV)']);
      rows.push(['Tahanan Kontak (μΩ)', r.ktkR, r.ktkS, r.ktkT, '≤ 100 μΩ (≤ 50 μΩ VG)']);
      rows.push(['Waktu Buka / Open (ms)', r.openR, r.openS, r.openT, '≤ 70 ms (≤ 55 ms Good)']);
      rows.push(['Waktu Tutup / Close & Δt (ms)', r.closeStr, '-', r.dt !== '-' ? `Δt ${r.dt} ms` : '-', 'Δt ≤ 10 ms (≤ 2 ms VG)']);
    } else if (r.jenis === 'CT 20 KV' || r.jenis === 'PT / VT 20 KV') {
      rows.push(['Tahanan Isolasi Primer - Ground (MΩ)', r.iso1R, r.iso1S, r.iso1T, '≥ 20 MΩ (>1 MΩ/kV)']);
      rows.push(['Tahanan Isolasi Primer - Sekunder (MΩ)', r.iso2R, r.iso2S, r.iso2T, '≥ 20 MΩ (>1 MΩ/kV)']);
      rows.push(['Error Rasio (%)', r.errR, r.errST, '-', '< 1,2% (≤ 0,5% VG)']);
    } else {
      rows.push(['Tasol Busbar R/S/T - Ground (MΩ)', r.iso1R, r.iso1S, r.iso1T, '≥ 20 MΩ (>1.000 MΩ VG)']);
      rows.push(['Tasol Busbar R-S / S-T / R-T (MΩ)', r.iso2R, r.iso2S, r.iso2T, '≥ 20 MΩ (>1 MΩ/kV)']);
      rows.push(['Takon Busbar (μΩ)', r.ktkR, r.ktkS, r.ktkT, '≤ 100 μΩ (≤ 50 μΩ VG)']);
      rows.push(['Tahanan Pentanahan Panel (Ω)', r.gnd ?? '-', '-', '-', '< 1 Ω (SKDIR 0520-2)']);
      rows.push(['Pemeriksaan Fisik Kubikel 20 kV', 'Lulus / Bersih', '-', '-', 'FR-TRS-BOT-115']);
    }
    el('mParamTbody').innerHTML = rows.map(rw => `<tr><td><strong>${rw[0]}</strong></td><td>${fmtNum(rw[1])}</td><td>${fmtNum(rw[2])}</td><td>${fmtNum(rw[3])}</td><td style="color:#64748b">${rw[4]}</td></tr>`).join('');
    el('mRecBox').innerHTML = `
      <div><strong>Parameter Pemicu HI:</strong> ${esc(r.trig)}</div>
      <div style="margin-top:6px"><strong>Rekomendasi (SKDIR 0520-2):</strong> ${esc(r.rec)}</div>
      <div style="margin-top:6px;font-size:11.5px;color:#64748b"><strong>Sumber PDF:</strong> ${esc(r.src)}</div>
    `;

    // Build interactive 1-chart combined + 1-click per-parameter trend chart
    const hist = ALL.filter(x => x.gi === r.gi && x.peny === r.peny && x.jenis === r.jenis)
      .sort((a, b) => a.tgl.localeCompare(b.tgl));
    el('mChartTitle').textContent = `Trend Multi-Tahun: ${r.peny} (${hist.length} periode uji)`;

    const toN = v => (typeof v === 'number' && !isNaN(v)) ? v : (v !== null && v !== undefined && v !== '' && v !== '-' && !isNaN(Number(v)) ? Number(v) : null);
    const maxOf = (...vals) => { const ns = vals.map(toN).filter(v => v !== null); return ns.length ? Math.max(...ns) : null; };
    const candidates = [
      { key: 'score', label: 'Skor HI (%)', color: '#0284c7', fn: h => toN(h.score) },
      { key: 'iso',   label: 'Isolasi Min (MΩ)', color: '#16a34a', fn: h => toN(h.minIso) },
      { key: 'ktk',   label: 'Tahanan Kontak Max (μΩ)', color: '#ea580c', fn: h => maxOf(h.ktkR, h.ktkS, h.ktkT) },
      { key: 'open',  label: 'Waktu Buka Max (ms)', color: '#7c3aed', fn: h => maxOf(h.openR, h.openS, h.openT) },
      { key: 'dt',    label: 'Keserempakan Δt (ms)', color: '#dc2626', fn: h => toN(h.dt) },
      { key: 'err',   label: 'Error Rasio Max (%)', color: '#d97706', fn: h => maxOf(h.errR, h.errST) },
      { key: 'gnd',   label: 'Pentanahan Panel (Ω)', color: '#0d9488', fn: h => toN(h.gnd) }
    ];
    const metrics = candidates
      .map(c => ({ ...c, pts: hist.map(c.fn) }))
      .filter(c => c.pts.some(v => v !== null));

    const pillsWrap = el('mMetricPills');
    const hint = el('mChartHint');
    const pillStyle = act => `padding:4px 10px;border-radius:999px;font-size:11px;font-weight:600;cursor:pointer;border:1px solid ${act ? '#0f2942' : '#cbd5e1'};background:${act ? '#0f2942' : '#f8fafc'};color:${act ? '#fff' : '#334155'}`;

    const renderKubModalChart = pickKey => {
      if (pillsWrap) {
        pillsWrap.innerHTML = `<button type="button" data-mk="ALL" style="${pillStyle(pickKey === 'ALL')}">Semua Gabungan (${metrics.length})</button>`
          + metrics.map(m => `<button type="button" data-mk="${m.key}" style="${pillStyle(pickKey === m.key)}">${esc(m.label)}</button>`).join('');
        pillsWrap.querySelectorAll('button[data-mk]').forEach(b => {
          b.addEventListener('click', () => renderKubModalChart(b.dataset.mk));
        });
      }
      if (charts.modal) charts.modal.destroy();
      const labels = hist.map(h => h.tgl);

      if (pickKey === 'ALL') {
        if (hint) hint.innerHTML = 'Menampilkan <strong>semua parameter dalam 1 grafik gabungan</strong> (skala relatif 0–100%; arahkan kursor untuk nilai asli). <strong>Klik tombol parameter atau garis grafik</strong> untuk membuka grafik per bagian.';
        const datasets = metrics.map(m => {
          const maxAbs = Math.max(...m.pts.filter(v => v !== null).map(v => Math.abs(v)), 0);
          return {
            label: m.label,
            data: m.pts.map(v => v === null ? null : (maxAbs > 0 ? +((v / maxAbs) * 100).toFixed(1) : 0)),
            _raw: m.pts,
            _key: m.key,
            borderColor: m.color,
            backgroundColor: m.color,
            borderWidth: 2,
            pointRadius: 4,
            fill: false,
            tension: 0.25,
            spanGaps: true
          };
        });
        charts.modal = new Chart(el('chartModalTrend'), {
          type: 'line',
          data: { labels, datasets },
          options: {
            responsive: true, maintainAspectRatio: false,
            interaction: { mode: 'nearest', intersect: false },
            onClick: (evt, elems) => {
              if (!elems || !elems.length) return;
              const ds = datasets[elems[0].datasetIndex];
              if (ds && ds._key) renderKubModalChart(ds._key);
            },
            scales: { y: { min: 0, max: 110, ticks: { callback: v => (v <= 100 ? v + '%' : '') }, title: { display: true, text: 'Skala Relatif (% thd Maks)' } } },
            plugins: {
              legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10.5 } } },
              tooltip: { callbacks: { label: ctx => `${ctx.dataset.label}: ${ctx.dataset._raw?.[ctx.dataIndex] != null ? fmtNum(ctx.dataset._raw[ctx.dataIndex]) : '-'}` } }
            }
          }
        });
      } else {
        const m = metrics.find(x => x.key === pickKey) || metrics[0];
        if (!m) return;
        if (hint) hint.innerHTML = `Menampilkan nilai asli parameter <strong>${esc(m.label)}</strong>. Klik <strong>Semua Gabungan</strong> untuk kembali ke grafik gabungan.`;
        charts.modal = new Chart(el('chartModalTrend'), {
          type: 'line',
          data: {
            labels,
            datasets: [{
              label: m.label,
              data: m.pts,
              borderColor: m.color,
              backgroundColor: 'rgba(2,132,199,0.14)',
              borderWidth: 2.8,
              pointRadius: 5.5,
              pointBackgroundColor: '#0f2942',
              fill: true,
              tension: 0.25,
              spanGaps: true
            }]
          },
          options: {
            responsive: true, maintainAspectRatio: false,
            scales: { y: { beginAtZero: false } },
            plugins: { legend: { position: 'top' } }
          }
        });
      }
    };

    el('detailModal').classList.remove('hidden');
    renderKubModalChart('ALL');
  }

  function exportCsv() {
    const ce = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    let lines = [];
    if (state.tab === 'siklus') {
      const l = getFilteredLatest();
      lines.push(['No','ULTG','GI','Bay','Penyulang','Riwayat','Tgl PMT','HI PMT','Tgl CT','HI CT','Tgl Kubikel','Tgl Terakhir','Umur Hari','Status Siklus'].map(ce).join(','));
      l.forEach((x, i) => lines.push([i+1,x.ultg,x.gi,x.bay,x.peny,x.cnt,x.tglPmt,x.hiPmt,x.tglCt,x.hiCt,x.tglKub,x.maxTgl,x.days,x.siklus].map(ce).join(',')));
    } else {
      const l = getFilteredRecords();
      lines.push(['No','Tahun','Tanggal','Jenis','ULTG','GI','Bay','Penyulang','Merk','SN','Iso1 R','Iso1 S','Iso1 T','Iso2 R','Iso2 S','Iso2 T','Kontak R','Kontak S','Kontak T','Open R','Open S','Open T','DeltaT','Err Rasio','HI','Skor %','Pemicu','Rekomendasi','Sumber'].map(ce).join(','));
      l.forEach((r, i) => lines.push([i+1,r.tahun,r.tgl,r.jenis,r.ultg,r.gi,r.bay,r.peny,r.merk,r.sn,r.iso1R,r.iso1S,r.iso1T,r.iso2R,r.iso2S,r.iso2T,r.ktkR,r.ktkS,r.ktkT,r.openR,r.openS,r.openT,r.dt,r.errR,r.hi,r.score,r.trig,r.rec,r.src].map(ce).join(',')));
    }
    const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `TREND_KUBIKEL_20KV_UPT_PALEMBANG_${state.tab}.csv`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
  }

  function renderAll() {
    renderYearStrip();
    const list = getFilteredRecords();
    renderKpis(list);
    renderHiPerEquip();
    renderCharts(list);
    renderTrendAhiView(list);
    renderTable(list);
  }

  // Event bindings
  document.querySelectorAll('.nav-btn[data-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.tab = btn.dataset.tab;
      state.page = 1;
      el('fJenis').disabled = (state.tab === 'pmt' || state.tab === 'ct' || state.tab === 'pt' || state.tab === 'kubikel' || state.tab === 'siklus');
      renderAll();
    });
  });
  el('fUltg').addEventListener('change', e => { state.ultg = e.target.value; updateGiDropdown(); state.page = 1; renderAll(); });
  el('fGi').addEventListener('change', e => { state.gi = e.target.value; state.page = 1; renderAll(); });
  el('fJenis').addEventListener('change', e => { state.jenis = e.target.value; state.page = 1; renderAll(); });
  el('fHi').addEventListener('change', e => { state.hi = e.target.value; state.page = 1; renderAll(); });
  el('fSearch').addEventListener('input', e => { state.search = e.target.value; state.page = 1; renderAll(); });
  el('btnReset').addEventListener('click', () => {
    state.ultg = ''; state.gi = ''; state.jenis = ''; state.hi = ''; state.year = ''; state.search = ''; state.page = 1;
    el('fUltg').value = ''; updateGiDropdown(); el('fJenis').value = ''; el('fHi').value = ''; el('fSearch').value = '';
    renderAll();
  });
  el('btnPrev').addEventListener('click', () => { if (state.page > 1) { state.page--; renderAll(); } });
  el('btnNext').addEventListener('click', () => { state.page++; renderAll(); });
  el('btnExportCsv').addEventListener('click', exportCsv);
  el('btnCloseModal').addEventListener('click', () => el('detailModal').classList.add('hidden'));
  el('detailModal').addEventListener('click', e => { if (e.target === el('detailModal')) el('detailModal').classList.add('hidden'); });
  document.querySelectorAll('.kpi-card[data-kpi]').forEach(card => {
    card.addEventListener('click', () => {
      const k = card.dataset.kpi;
      state.hi = (k === 'all' || state.hi === k) ? '' : k;
      el('fHi').value = (state.hi === 'good') ? '' : state.hi;
      state.page = 1;
      renderAll();
    });
  });

  initHeaderAndDropdowns();
  renderAll();
})();
