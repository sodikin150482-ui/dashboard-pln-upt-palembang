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
  const DATA = window.PD_DASHBOARD_DATA;
  if (!DATA) return;

  const state = {
    view: 'overview',
    ultg: '', gi: '', jenis: '', bay: '', pdClass: '', prio: '', comp: '', trend: '', month: '', search: '',
    activeEqGroup: '',
    page: 1, pageSize: 50
  };

  function getPdCategory(a) {
    if (!a || a.prio === 'Belum Diukur') return 'UNMEASURED';
    if (a.prio === 'P4 - Normal') return 'NORMAL_NOISE';
    if (a.prio === 'P2 - Waspada' && /Noise Eksternal/i.test(a.status || '')) return 'NOISE_EXT';
    return 'SUSPECT_PD';
  }

  function matchesPdClass(a, cls) {
    if (!cls) return true;
    const cat = getPdCategory(a);
    if (cls === 'SUSPECT_PD') return cat === 'SUSPECT_PD';
    if (cls === 'SUSPECT_HIGH') return a.prio === 'P0 - Kritis' || a.prio === 'P1 - Urgent';
    if (cls === 'NOISE_EXT') return cat === 'NOISE_EXT';
    if (cls === 'NORMAL_NOISE') return cat === 'NORMAL_NOISE';
    if (cls === 'ALL_NOISE') return cat === 'NOISE_EXT' || cat === 'NORMAL_NOISE';
    if (cls === 'UNMEASURED') return cat === 'UNMEASURED';
    return true;
  }

  const EQ_GROUPS = [
    { key: 'INCOMING_KUB',   label: 'Kubikel Incoming' },
    { key: 'INCOMING_KABEL', label: 'Kabel Incoming' },
    { key: 'PENYULANG',      label: 'Outgoing / Penyulang' },
    { key: 'KOPEL',          label: 'Kopel / Bus Section' },
    { key: 'BBVT',           label: 'Busbar VT / Metering' },
    { key: 'BUSRISER',       label: 'Bus Riser' },
    { key: 'PSGI',           label: 'PS GI / Trafo PS / Aux' },
    { key: 'SPARE',          label: 'Spare / Lainnya' },
  ];

  function matchesJenis(a, jenis) {
    if (!jenis) return true;
    const k = String(a.kub || '').toUpperCase().trim();
    const b = String(a.bay || '').toUpperCase().trim();
    const isKabel = /^KABEL\b|KABEL\s*(INCOMING|POWER|OUTGOING|PHASA|TD)/i.test(k) || /^KABEL\b/i.test(b);
    const isIncText = /\bINCOMING\b|^INC\b|\bINC\s*(TRAFO|TRF|TF|SL|SEWA|TD|#)/i.test(k);
    const isIncKabel = isKabel && (/INCOMING|\bINC\b|KABEL\s*TD/i.test(k + ' ' + b));
    const isIncKub = !isKabel && isIncText;

    if (jenis === 'INCOMING_ALL') return isIncKub || isIncKabel;
    if (jenis === 'INCOMING_KUB') return isIncKub;
    if (jenis === 'INCOMING_KABEL') return isIncKabel;
    if (jenis === 'KABEL') return isKabel;
    if (isKabel) return false;
    if (/\bKOPEL\b|\bKOPLING\b|\bCOUPLER\b|\bBUS\s*SECTION\b|\bDISCONNECTING\b/i.test(k) || /^KOPEL\b/i.test(b)) return jenis === 'KOPEL';
    if (/\bBBVT\b|\bBUSBAR\s*VT\b|\bBUS\s*VT\b|\bMETERING\b|^BUSBAR$/i.test(k)) return jenis === 'BBVT';
    if (/\bBUS\s*RISER\b|\bBUSRISER\b/i.test(k)) return jenis === 'BUSRISER';
    if (/\bPS\s*GI\b|\bTRAFO\s*PS\b|\bTRF\s*PS\b|\bAUX\b|\bUAT\b|\bPS\s*SCADA\b|\bPS\s*TD\b/i.test(k)) return jenis === 'PSGI';
    if (/\bSPARE\b|\bEKS\b|\bEXS\b|\bINTERFACE\b/i.test(k)) return jenis === 'SPARE';
    if (isIncKub) return false;
    return jenis === 'PENYULANG';
  }
  const charts = {};

  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));

  function prioPill(p, st) {
    if (p === 'P0 - Kritis') return '<span class="pill p-crit">P0 - Kritis (5-Crit)</span>';
    if (p === 'P1 - Urgent') return '<span class="pill p-poor">P1 - Urgent (4-Poor)</span>';
    if (p === 'P2 - Waspada') {
      if (st && /Noise Eksternal/i.test(st)) return '<span class="pill" style="background:#e0e7ff;color:#3730a3">Noise Eksternal (PPC&gt;30)</span>';
      return '<span class="pill p-fair">P2 - Suspect Low PD (3-Fair)</span>';
    }
    if (p === 'P4 - Normal') return '<span class="pill p-good">P4 - Normal / Noise (2-Good)</span>';
    return '<span class="pill p-na">Belum Diukur</span>';
  }
  function trendPill(t) {
    if (t === 'NAIK') return '<span class="pill t-up">&#9650; NAIK</span>';
    if (t === 'TURUN') return '<span class="pill t-dn">&#9660; TURUN</span>';
    if (t === 'STABIL') return '<span class="pill t-stb">&#8594; STABIL</span>';
    return '<span class="pill p-na">-</span>';
  }

  function initMeta() {
    $('genTime').textContent = 'Update: ' + DATA.generatedAt;
    $('metaTotal').textContent = DATA.assets.length;
    if (DATA.sourceUrl) $('sourceLink').href = DATA.sourceUrl;

    const ultgs = [...new Set(DATA.assets.map(a => a.ultg).filter(Boolean))].sort();
    ultgs.forEach(u => $('fUltg').insertAdjacentHTML('beforeend', `<option value="${esc(u)}">${esc(u)}</option>`));

    populateGiDropdown('');
    populateBayDropdown();
    (DATA.monthLabels || []).slice().reverse().forEach(m => {
      $('fMonth').insertAdjacentHTML('beforeend', `<option value="${esc(m)}">${esc(m)}</option>`);
    });
  }

  function populateGiDropdown(ultg) {
    const sel = $('fGi');
    const cur = sel.value;
    sel.innerHTML = '<option value="">Semua GI</option>';
    const gis = [...new Set(DATA.assets.filter(a => !ultg || a.ultg === ultg).map(a => a.gi).filter(Boolean))].sort();
    gis.forEach(g => sel.insertAdjacentHTML('beforeend', `<option value="${esc(g)}">${esc(g)}</option>`));
    if (gis.includes(cur)) sel.value = cur;
    else state.gi = '';
  }

  function populateBayDropdown() {
    const dl = $('bayList');
    if (!dl) return;
    dl.innerHTML = '';
    const subset = DATA.assets.filter(a => {
      if (state.ultg && a.ultg !== state.ultg) return false;
      if (state.gi && a.gi !== state.gi) return false;
      if (state.jenis && !matchesJenis(a, state.jenis)) return false;
      return true;
    });
    const kubs = [...new Set(subset.map(a => a.kub).filter(Boolean))].sort((x, y) => x.localeCompare(y));
    kubs.forEach(k => dl.insertAdjacentHTML('beforeend', `<option value="${esc(k)}"></option>`));
  }

  function getFiltered(ignorePrio = false, ignorePdClass = false) {
    const q = state.search.toLowerCase().trim();
    const bq = state.bay.toLowerCase().trim();
    return DATA.assets.filter(a => {
      if (state.ultg && a.ultg !== state.ultg) return false;
      if (state.gi && a.gi !== state.gi) return false;
      if (state.jenis && !matchesJenis(a, state.jenis)) return false;
      if (bq) {
        const bHay = `${a.bay || ''} ${a.kub || ''}`.toLowerCase();
        if (!bHay.includes(bq)) return false;
      }
      if (!ignorePdClass && state.pdClass && !matchesPdClass(a, state.pdClass)) return false;
      if (!ignorePrio && state.prio && a.prio !== state.prio) return false;
      if (state.comp && !(a.comps || []).includes(state.comp)) return false;
      if (state.trend && a.trend !== state.trend) return false;
      if (state.month && a.lastMonth !== state.month) return false;
      if (q) {
        const hay = `${a.ultg} ${a.gi} ${a.bay} ${a.kub} ${a.merk} ${a.type} ${a.analisa}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function destroyChart(id) {
    if (charts[id]) { charts[id].destroy(); delete charts[id]; }
  }

  function renderAll() {
    const stripBase = getFiltered(true, true);
    const kpiBase = getFiltered(true, false);
    const rows = getFiltered(false, false);

    // Update Suspect PD vs Noise strip
    const nSusp = stripBase.filter(r => getPdCategory(r) === 'SUSPECT_PD').length;
    const nNoiseE = stripBase.filter(r => getPdCategory(r) === 'NOISE_EXT').length;
    const nNorm = stripBase.filter(r => getPdCategory(r) === 'NORMAL_NOISE').length;
    const nUn = stripBase.filter(r => getPdCategory(r) === 'UNMEASURED').length;
    const pctS = x => stripBase.length ? Math.round(x * 100 / stripBase.length) + '%' : '0%';
    if ($('kSuspectPd')) {
      $('kSuspectPd').textContent = nSusp;
      $('kSuspectPdSub').textContent = `${pctS(nSusp)} • P0 + P1 + Low PD (bukan noise)`;
      $('kNoiseExt').textContent = nNoiseE;
      $('kNoiseExtSub').textContent = `${pctS(nNoiseE)} • High PPC >30 tanpa PRPD`;
      $('kNormalNoise').textContent = nNorm;
      $('kNormalNoiseSub').textContent = `${pctS(nNorm)} • No TEV / Noise rendah`;
      $('kUnmeas').textContent = nUn;
      $('kUnmeasSub').textContent = `${pctS(nUn)} • Belum ada data uji`;
      document.querySelectorAll('#pdNoiseStrip .kpi-card[data-pd-class]').forEach(c => {
        const act = state.pdClass && c.dataset.pdClass === state.pdClass;
        c.style.outline = act ? '2.5px solid #0f2942' : '';
      });
    }

    const p0 = kpiBase.filter(r => r.prio === 'P0 - Kritis').length;
    const p1 = kpiBase.filter(r => r.prio === 'P1 - Urgent').length;
    const p2 = kpiBase.filter(r => r.prio === 'P2 - Waspada').length;
    const p4 = kpiBase.filter(r => r.prio === 'P4 - Normal').length;
    const meas = kpiBase.filter(r => r.prio !== 'Belum Diukur').length;

    $('kTotal').textContent = kpiBase.length;
    $('kTotalSub').textContent = `${meas} terukur (${kpiBase.length ? Math.round(meas * 100 / kpiBase.length) : 0}%)`;
    $('kP0').textContent = p0;
    $('kP1').textContent = p1;
    $('kP2').textContent = p2;
    $('kP4').textContent = p4;
    $('kP4Sub').textContent = `${meas ? Math.round(p4 * 100 / meas) : 0}% dari terukur`;
    $('actBadge').textContent = p0 + p1;
    $('rowCountTag').textContent = rows.length;

    document.querySelectorAll('.kpi-card[data-quick-prio]').forEach(c => {
      c.classList.toggle('active', c.dataset.quickPrio === state.prio && state.prio !== '');
    });

    renderEqGroupSummary();
    renderMainTable(rows);
    renderOverviewCharts(rows);
    renderAnalysisView(rows);
    renderRealisasiView();
  }

  function getBaseForGroups() {
    return DATA.assets.filter(a => {
      if (state.ultg && a.ultg !== state.ultg) return false;
      if (state.gi && a.gi !== state.gi) return false;
      return true;
    });
  }

  function renderEqGroupSummary() {
    const tb = $('tbEqGroup');
    if (!tb) return;
    const base = getBaseForGroups();
    const summaryRows = EQ_GROUPS.map(g => {
      const items = base.filter(a => matchesJenis(a, g.key));
      const p0 = items.filter(a => a.prio === 'P0 - Kritis').length;
      const p1 = items.filter(a => a.prio === 'P1 - Urgent').length;
      const p2Pd = items.filter(a => a.prio === 'P2 - Waspada' && getPdCategory(a) === 'SUSPECT_PD').length;
      const noiseExt = items.filter(a => getPdCategory(a) === 'NOISE_EXT').length;
      const p4 = items.filter(a => a.prio === 'P4 - Normal').length;
      const meas = items.filter(a => a.prio !== 'Belum Diukur').length;
      const naik = items.filter(a => a.trend === 'NAIK').length;
      return { ...g, items, total: items.length, meas, p0, p1, p2Pd, noiseExt, p4, suspectPd: p0 + p1 + p2Pd, naik };
    }).filter(g => g.total > 0);

    tb.innerHTML = summaryRows.map(g => {
      const active = state.activeEqGroup === g.key;
      const rowStyle = active ? 'background:#e0f2fe;outline:2px solid #0284c7;' : '';
      return `
        <tr data-eq-key="${esc(g.key)}" style="cursor:pointer;${rowStyle}">
          <td class="left"><strong>${esc(g.label)}</strong></td>
          <td><strong>${g.total}</strong></td>
          <td>${g.meas} (${g.total ? Math.round(g.meas * 100 / g.total) : 0}%)</td>
          <td>${g.p4 ? '<span class="pill p-good">' + g.p4 + '</span>' : '0'}</td>
          <td>${g.noiseExt ? '<span class="pill" style="background:#e0e7ff;color:#3730a3">' + g.noiseExt + '</span>' : '0'}</td>
          <td>${g.p2Pd ? '<span class="pill p-fair">' + g.p2Pd + '</span>' : '0'}</td>
          <td>${g.p1 ? '<span class="pill p-poor">' + g.p1 + '</span>' : '0'}</td>
          <td>${g.p0 ? '<span class="pill p-crit">' + g.p0 + '</span>' : '0'}</td>
          <td><strong style="color:#b91c1c">${g.suspectPd}</strong></td>
          <td>${g.naik ? '<span class="pill t-up">&#9650; ' + g.naik + '</span>' : '0'}</td>
        </tr>
      `;
    }).join('');

    tb.querySelectorAll('tr[data-eq-key]').forEach(tr => {
      tr.addEventListener('click', () => {
        const k = tr.dataset.eqKey;
        state.activeEqGroup = (state.activeEqGroup === k) ? '' : k;
        renderEqGroupSummary();
      });
    });

    if (state.activeEqGroup) {
      const picked = summaryRows.find(g => g.key === state.activeEqGroup);
      if (picked) renderEqDetailPanel(picked);
      else $('eqDetailPanel').style.display = 'none';
    } else {
      $('eqDetailPanel').style.display = 'none';
    }
  }

  function renderEqDetailPanel(group) {
    const panel = $('eqDetailPanel');
    panel.style.display = 'block';
    $('eqDetailTitle').textContent = `${group.label} — ${group.total} Aset (${group.suspectPd} Suspect PD • ${group.noiseExt} Noise Eksternal)`;
    $('eqDetailSub').textContent = `Suspect PD → P0: ${group.p0} • P1: ${group.p1} • Low PD: ${group.p2Pd} | Bukan PD → Noise Eksternal (PPC>30): ${group.noiseExt} • Normal: ${group.p4}`;

    // 1. Monthly trend chart for this equipment group
    const labels = DATA.monthLabels || [];
    const perM = labels.map(ml => {
      let p0 = 0, p1 = 0, p2 = 0, p4 = 0;
      group.items.forEach(a => {
        const rec = (a.monthly || []).find(x => x.m === ml);
        if (!rec) return;
        if (rec.p === 'P0 - Kritis') p0++;
        else if (rec.p === 'P1 - Urgent') p1++;
        else if (rec.p === 'P2 - Waspada') p2++;
        else if (rec.p === 'P4 - Normal') p4++;
      });
      return { p0, p1, p2, p4 };
    });

    destroyChart('chEqTrend');
    charts.chEqTrend = new Chart($('chEqTrend'), {
      type: 'bar',
      data: {
        labels,
        datasets: [
          { label: 'P4 - Normal (Good)', data: perM.map(x => x.p4), backgroundColor: '#16a34a' },
          { label: 'P2 - Waspada (Fair)', data: perM.map(x => x.p2), backgroundColor: '#eab308' },
          { label: 'P1 - Urgent (Poor)', data: perM.map(x => x.p1), backgroundColor: '#ea580c' },
          { label: 'P0 - Kritis (Critical)', data: perM.map(x => x.p0), backgroundColor: '#dc2626' },
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 11 } } } },
        scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true } }
      }
    });

    // 2. All Suspect PD assets (P0, P1, P2 Low PD — excluding External Noise!) in this group
    const anoms = group.items
      .filter(a => getPdCategory(a) === 'SUSPECT_PD')
      .sort((a, b) => (b.score - a.score) || ((b.maxTev ?? -999) - (a.maxTev ?? -999)) || a.gi.localeCompare(b.gi));

    $('eqAnomCount').textContent = anoms.length;
    const tbA = $('tbEqAnom');
    if (!anoms.length) {
      tbA.innerHTML = '<tr><td colspan="10" style="padding:18px;color:#16a34a;font-weight:600">Tidak ada anomali (P0/P1/P2) pada kelompok peralatan ini.</td></tr>';
    } else {
      tbA.innerHTML = anoms.map((a, i) => `
        <tr data-eq-ai="${i}" style="cursor:pointer;">
          <td>${i + 1}</td>
          <td class="left"><strong>${esc(a.gi)}</strong></td>
          <td class="left" style="font-weight:600;color:#0f2942">${esc(a.bay || '-')}</td>
          <td class="left">${esc(a.kub)}</td>
          <td>${prioPill(a.prio, a.status)}</td>
          <td><strong>${a.maxTev != null ? a.maxTev : '-'}</strong></td>
          <td>${a.maxUs != null ? a.maxUs : '-'}</td>
          <td>${trendPill(a.trend)}</td>
          <td>${esc(a.lastMonth)}</td>
          <td class="wrap">${esc(a.analisa)}</td>
        </tr>
      `).join('');
      tbA.querySelectorAll('tr[data-eq-ai]').forEach(tr => {
        tr.addEventListener('click', () => openModal(anoms[Number(tr.dataset.eqAi)]));
      });
    }

    $('btnEqFilterMain').onclick = () => {
      state.jenis = group.key;
      $('fJenis').value = group.key;
      populateBayDropdown();
      state.page = 1;
      renderAll();
      $('tblMain').scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    $('btnEqClose').onclick = () => {
      state.activeEqGroup = '';
      renderEqGroupSummary();
    };
  }

  function renderMainTable(rows) {
    const totalPages = Math.max(1, Math.ceil(rows.length / state.pageSize));
    if (state.page > totalPages) state.page = totalPages;
    const start = (state.page - 1) * state.pageSize;
    const slice = rows.slice(start, start + state.pageSize);

    const tb = $('tbMain');
    if (!slice.length) {
      tb.innerHTML = '<tr><td colspan="13" style="padding:24px;color:#64748b">Tidak ada kubikel yang sesuai filter.</td></tr>';
    } else {
      tb.innerHTML = slice.map((a, i) => `
        <tr data-idx="${start + i}">
          <td>${start + i + 1}</td>
          <td class="left">${esc(a.ultg)}</td>
          <td class="left"><strong>${esc(a.gi)}</strong></td>
          <td class="left" style="font-weight:600;color:#0f2942">${esc(a.bay)}</td>
          <td class="left">${esc(a.kub)}</td>
          <td>${esc(a.merk || '-')}${a.thn ? ' (' + esc(a.thn) + ')' : ''}</td>
          <td>${esc(a.lastMonth)}</td>
          <td><strong>${a.maxTev != null ? a.maxTev : '-'}</strong></td>
          <td>${a.maxUs != null ? a.maxUs : '-'}</td>
          <td>${trendPill(a.trend)}</td>
          <td>${(a.comps || []).length ? esc(a.comps.join(', ')) : '-'}</td>
          <td>${prioPill(a.prio, a.status)}</td>
          <td class="wrap">${esc(a.analisa)}</td>
        </tr>
      `).join('');
      tb.querySelectorAll('tr').forEach(tr => {
        tr.addEventListener('click', () => openModal(rows[Number(tr.dataset.idx)]));
      });
    }
    $('pageInfo').textContent = `Menampilkan ${rows.length ? start + 1 : 0}–${Math.min(start + state.pageSize, rows.length)} dari ${rows.length} kubikel (Hal ${state.page}/${totalPages})`;
    $('btnPrev').disabled = state.page <= 1;
    $('btnNext').disabled = state.page >= totalPages;
  }

  function renderOverviewCharts(rows) {
    // 1. Monthly Trend
    destroyChart('chMonthly');
    const ms = DATA.monthlySummary || [];
    charts.chMonthly = new Chart($('chMonthly'), {
      type: 'bar',
      data: {
        labels: ms.map(m => m.label),
        datasets: [
          { label: 'P4 - Normal (Good)', data: ms.map(m => m.p4), backgroundColor: '#16a34a' },
          { label: 'P2 - Waspada (Fair)', data: ms.map(m => m.p2), backgroundColor: '#eab308' },
          { label: 'P1 - Urgent (Poor)', data: ms.map(m => m.p1), backgroundColor: '#ea580c' },
          { label: 'P0 - Kritis (Critical)', data: ms.map(m => m.p0), backgroundColor: '#dc2626' }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 11 } } } },
        scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true } }
      }
    });

    // 2. Top 10 GI by P0+P1
    const giMap = {};
    rows.forEach(a => {
      if (!giMap[a.gi]) giMap[a.gi] = { gi: a.gi, p0: 0, p1: 0 };
      if (a.prio === 'P0 - Kritis') giMap[a.gi].p0++;
      if (a.prio === 'P1 - Urgent') giMap[a.gi].p1++;
    });
    const topGi = Object.values(giMap).filter(g => g.p0 + g.p1 > 0)
      .sort((a, b) => (b.p0 * 10 + b.p1) - (a.p0 * 10 + a.p1)).slice(0, 10);

    destroyChart('chTopGi');
    charts.chTopGi = new Chart($('chTopGi'), {
      type: 'bar',
      data: {
        labels: topGi.map(g => g.gi),
        datasets: [
          { label: 'P0 - Kritis', data: topGi.map(g => g.p0), backgroundColor: '#dc2626' },
          { label: 'P1 - Urgent', data: topGi.map(g => g.p1), backgroundColor: '#ea580c' }
        ]
      },
      options: {
        indexAxis: 'y', responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 11 } } } },
        scales: { x: { stacked: true, beginAtZero: true }, y: { stacked: true } }
      }
    });
  }

  function renderAnalysisView(rows) {
    const acts = rows.filter(r => r.prio === 'P0 - Kritis' || r.prio === 'P1 - Urgent');
    const tb = $('tbAction');
    if (!acts.length) {
      tb.innerHTML = '<tr><td colspan="11" style="padding:24px;color:#16a34a;font-weight:600">Tidak ada kubikel P0/P1 pada filter saat ini.</td></tr>';
    } else {
      tb.innerHTML = acts.map((a, i) => `
        <tr data-ai="${i}">
          <td>${i + 1}</td>
          <td class="left"><strong>${esc(a.gi)}</strong></td>
          <td class="left" style="font-weight:600;color:#0f2942">${esc(a.bay || '-')}</td>
          <td class="left">${esc(a.kub)}</td>
          <td>${prioPill(a.prio, a.status)}</td>
          <td><strong>${a.maxTev != null ? a.maxTev + ' dB' : '-'}</strong></td>
          <td>${a.maxUs != null ? a.maxUs + ' dBµV' : '-'}</td>
          <td>${trendPill(a.trend)}</td>
          <td>${(a.comps || []).length ? esc(a.comps.join(', ')) : '-'}</td>
          <td class="wrap">${esc(a.analisa)}</td>
          <td class="wrap">${esc(a.rekom)}</td>
        </tr>
      `).join('');
      tb.querySelectorAll('tr').forEach(tr => {
        tr.addEventListener('click', () => openModal(acts[Number(tr.dataset.ai)]));
      });
    }

    // Compartment & Method charts
    const cc = { 'Komp. Bawah': 0, 'Komp. PMT': 0, 'Busbar': 0, 'Kabel Power': 0 };
    const mc = { 'TEV': 0, 'Ultrasonic': 0, 'RFCT/HFCT': 0 };
    acts.forEach(a => {
      (a.comps || []).forEach(c => { if (cc[c] != null) cc[c]++; });
      if (/TEV/i.test(a.analisa)) mc['TEV']++;
      if (/Ultrasonic/i.test(a.analisa)) mc['Ultrasonic']++;
      if (/RFCT/i.test(a.analisa)) mc['RFCT/HFCT']++;
    });

    destroyChart('chComp');
    charts.chComp = new Chart($('chComp'), {
      type: 'bar',
      data: {
        labels: Object.keys(cc),
        datasets: [{ label: 'Jumlah Kubikel P0/P1', data: Object.values(cc), backgroundColor: ['#0f2942','#0d9488','#ea580c','#7c3aed'] }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } }
    });

    destroyChart('chMethod');
    charts.chMethod = new Chart($('chMethod'), {
      type: 'doughnut',
      data: {
        labels: Object.keys(mc),
        datasets: [{ data: Object.values(mc), backgroundColor: ['#2563eb','#dc2626','#14b8a6'] }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } }
    });
  }

  function renderRealisasiView() {
    const list = (DATA.giSummary || []).filter(g => (!state.ultg || g.ultg === state.ultg) && (!state.gi || g.gi === state.gi));
    const tb = $('tbGi');
    tb.innerHTML = list.map((g, i) => {
      const pct = g.total ? Math.round(g.measured * 100 / g.total) : 0;
      return `
        <tr data-gi="${esc(g.gi)}">
          <td>${i + 1}</td>
          <td class="left">${esc(g.ultg)}</td>
          <td class="left"><strong>${esc(g.gi)}</strong></td>
          <td>${g.total}</td>
          <td>${g.measured}</td>
          <td>${g.novMeasured}</td>
          <td><strong>${pct}%</strong></td>
          <td>${g.p0 ? `<span class="pill p-crit">${g.p0}</span>` : '0'}</td>
          <td>${g.p1 ? `<span class="pill p-poor">${g.p1}</span>` : '0'}</td>
          <td>${g.p2}</td>
          <td>${g.p4}</td>
          <td>${g.un}</td>
        </tr>
      `;
    }).join('');
    tb.querySelectorAll('tr').forEach(tr => {
      tr.addEventListener('click', () => {
        state.gi = tr.dataset.gi;
        $('fGi').value = state.gi;
        switchView('overview');
        renderAll();
      });
    });
  }

  const COMP_NAMES = ['Komp. Bawah', 'Komp. PMT', 'Busbar', 'Kabel Power'];
  let activeModalAsset = null;
  let activeModalMode = 'tev_us';

  function renderModalCompTable(detailList, monthLabel) {
    const lblEl = $('mCompMonth');
    if (lblEl) lblEl.textContent = monthLabel || 'Terbaru';
    const byName = new Map((detailList || []).map(c => [c.n, c]));
    $('tbModalComp').innerHTML = COMP_NAMES.map(name => {
      const c = byName.get(name) || { n: name };
      return `
        <tr>
          <td class="left"><strong>${esc(name)}</strong></td>
          <td>${c.tev != null ? c.tev : '-'}</td>
          <td>${c.ppc != null ? c.ppc : '-'}</td>
          <td>${esc(c.tpp || '-')}</td>
          <td>${c.sev ? c.sev : '-'}</td>
          <td>${c.us != null ? c.us : '-'}</td>
          <td class="left">${esc((c.uk || '-') + (c.uss && c.uss !== 'Tidak ada' ? ' / ' + c.uss : ''))}</td>
          <td>${c.rf != null ? c.rf : '-'}</td>
        </tr>
      `;
    }).join('');
  }

  function renderModalTrendChart(a, mode) {
    activeModalMode = mode || 'tev_us';
    document.querySelectorAll('#mMetricTabs .m-tab').forEach(b => {
      b.classList.toggle('active', b.dataset.mode === activeModalMode);
    });
    const labels = DATA.monthLabels || [];
    let datasets = [];
    if (activeModalMode === 'sev') {
      datasets = [
        { label: 'Severity Maks (EA Tech)', data: a.sevHist || [], borderColor: '#d97706', backgroundColor: 'rgba(217,119,6,.14)', tension: .25, spanGaps: true, fill: true }
      ];
    } else if (activeModalMode === 'rfct') {
      datasets = [
        { label: 'RFCT Maks (pC)', data: a.rfctHist || [], borderColor: '#0d9488', backgroundColor: 'rgba(13,148,136,.14)', tension: .25, spanGaps: true, fill: true }
      ];
    } else {
      datasets = [
        { label: 'TEV Maks (dB)', data: a.tevHist || [], borderColor: '#dc2626', backgroundColor: 'rgba(220,38,38,.12)', tension: .25, spanGaps: true, fill: true },
        { label: 'Ultrasonic Maks (dBµV)', data: a.usHist || [], borderColor: '#2563eb', backgroundColor: 'rgba(37,99,235,.08)', tension: .25, spanGaps: true }
      ];
    }
    destroyChart('chModalTrend');
    charts.chModalTrend = new Chart($('chModalTrend'), {
      type: 'line',
      data: { labels, datasets },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } }, scales: { y: { beginAtZero: true } } }
    });
  }

  function openModal(a) {
    if (!a) return;
    activeModalAsset = a;
    $('mTitle').textContent = `${a.gi} — ${a.kub}`;
    $('mSub').textContent = `${a.ultg} • Bay: ${a.bay || '-'} • Merk: ${a.merk || '-'} ${a.type || ''} (${a.thn || '-'}) • Uji Terakhir: ${a.lastMonth} (${a.tgl})`;
    $('mBadges').innerHTML = `
      ${prioPill(a.prio)}
      ${trendPill(a.trend)}
      <span class="pill p-na">TEV Maks: ${a.maxTev != null ? a.maxTev + ' dB' : '-'}</span>
      <span class="pill p-na">Severity: ${a.maxSev ? a.maxSev : 0}</span>
      <span class="pill p-na">Ultrasonic Maks: ${a.maxUs != null ? a.maxUs + ' dBµV' : '-'}</span>
      ${a.maxRfct != null ? `<span class="pill p-na">RFCT: ${a.maxRfct} pC</span>` : ''}
    `;
    $('mAnalysis').innerHTML = `
      <div><strong>Analisa Teknis:</strong> ${esc(a.analisa)}</div>
      <div style="margin-top:5px"><strong>Rekomendasi:</strong> ${esc(a.rekom)}</div>
    `;

    renderModalCompTable(a.detail || [], a.lastMonth || 'Terbaru');
    renderModalTrendChart(a, 'tev_us');

    // Render Riwayat & Hasil Pengukuran Per Bulan (Jan-Des 2026)
    const mMap = new Map((a.monthly || []).map(x => [x.m, x]));
    const tbM = $('tbModalMonthly');
    if (tbM) {
      const labels = DATA.monthLabels || [];
      tbM.innerHTML = labels.map(lbl => {
        const m = mMap.get(lbl);
        if (!m) {
          return `<tr class="month-row-empty"><td>${esc(lbl)}</td><td>-</td><td><span class="pill p-na">Belum Diukur</span></td><td>-</td><td>-</td><td>-</td><td>-</td><td class="left">-</td></tr>`;
        }
        const isActive = lbl === a.lastMonth;
        return `
          <tr data-month="${esc(lbl)}" class="${isActive ? 'month-row-active' : ''}">
            <td><strong>${esc(lbl)}</strong></td>
            <td>${esc(m.tgl || '-')}</td>
            <td>${prioPill(m.p)}</td>
            <td><strong>${m.t != null ? m.t : '-'}</strong></td>
            <td>${m.s ? m.s : '-'}</td>
            <td>${m.u != null ? m.u : '-'}</td>
            <td>${m.r != null ? m.r : '-'}</td>
            <td class="left">${esc(m.st || '-')}</td>
          </tr>
        `;
      }).join('');
      tbM.querySelectorAll('tr[data-month]').forEach(tr => {
        tr.addEventListener('click', () => {
          const picked = tr.dataset.month;
          const m = mMap.get(picked);
          if (!m) return;
          tbM.querySelectorAll('tr').forEach(r => r.classList.remove('month-row-active'));
          tr.classList.add('month-row-active');
          renderModalCompTable(m.d || [], picked);
        });
      });
    }

    document.querySelectorAll('#mMetricTabs .m-tab').forEach(b => {
      b.onclick = () => renderModalTrendChart(activeModalAsset, b.dataset.mode);
    });

    $('detailModal').classList.remove('hidden');
  }

  function switchView(v) {
    state.view = v;
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.view === v));
    document.querySelectorAll('.view').forEach(s => s.classList.toggle('active', s.id === 'view-' + v));
  }

  function exportCsv() {
    const rows = getFiltered();
    const hdr = ['ULTG','GI','Bay','Kubikel','Merk','Tahun','Bulan Terakhir','TEV Maks (dB)','Ultrasonic (dBuV)','Tren','Kompartemen','Prioritas','Analisa','Rekomendasi'];
    const lines = [hdr.join(',')].concat(rows.map(a => [
      a.ultg, a.gi, a.bay, a.kub, a.merk, a.thn, a.lastMonth,
      a.maxTev ?? '', a.maxUs ?? '', a.trend, (a.comps || []).join('; '), a.prio, a.analisa, a.rekom
    ].map(v => '"' + String(v ?? '').replace(/"/g, '""') + '"').join(',')));
    const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'PD_Online_Prioritas_UPT_Palembang.csv';
    a.click();
  }

  // Bindings
  document.querySelectorAll('.nav-btn').forEach(b => b.addEventListener('click', () => switchView(b.dataset.view)));
  $('fUltg').addEventListener('change', e => { state.ultg = e.target.value; populateGiDropdown(state.ultg); populateBayDropdown(); state.page = 1; renderAll(); });
  $('fGi').addEventListener('change', e => { state.gi = e.target.value; populateBayDropdown(); state.page = 1; renderAll(); });
  $('fJenis').addEventListener('change', e => { state.jenis = e.target.value; populateBayDropdown(); state.page = 1; renderAll(); });
  $('fBay').addEventListener('input', e => { state.bay = e.target.value; state.page = 1; renderAll(); });
  $('fBay').addEventListener('change', e => { state.bay = e.target.value; state.page = 1; renderAll(); });
  $('fPdClass').addEventListener('change', e => { state.pdClass = e.target.value; state.page = 1; renderAll(); });
  document.querySelectorAll('#pdNoiseStrip .kpi-card[data-pd-class]').forEach(c => {
    c.addEventListener('click', () => {
      const pick = c.dataset.pdClass;
      state.pdClass = (state.pdClass === pick) ? '' : pick;
      $('fPdClass').value = state.pdClass;
      state.page = 1; renderAll();
    });
  });
  $('fPrio').addEventListener('change', e => { state.prio = e.target.value; state.page = 1; renderAll(); });
  $('fComp').addEventListener('change', e => { state.comp = e.target.value; state.page = 1; renderAll(); });
  $('fTrend').addEventListener('change', e => { state.trend = e.target.value; state.page = 1; renderAll(); });
  $('fMonth').addEventListener('change', e => { state.month = e.target.value; state.page = 1; renderAll(); });
  $('fSearch').addEventListener('input', e => { state.search = e.target.value; state.page = 1; renderAll(); });
  $('btnReset').addEventListener('click', () => {
    state.ultg = state.gi = state.jenis = state.bay = state.pdClass = state.prio = state.comp = state.trend = state.month = state.search = state.activeEqGroup = '';
    ['fUltg','fGi','fJenis','fBay','fPdClass','fPrio','fComp','fTrend','fMonth','fSearch'].forEach(id => $(id).value = '');
    populateGiDropdown('');
    populateBayDropdown();
    state.page = 1; renderAll();
  });
  document.querySelectorAll('.kpi-card[data-quick-prio]').forEach(c => {
    c.addEventListener('click', () => {
      const p = c.dataset.quickPrio;
      state.prio = (state.prio === p) ? '' : p;
      $('fPrio').value = state.prio;
      state.page = 1; renderAll();
    });
  });
  $('btnPrev').addEventListener('click', () => { if (state.page > 1) { state.page--; renderAll(); } });
  $('btnNext').addEventListener('click', () => { state.page++; renderAll(); });
  $('btnExportCsv').addEventListener('click', exportCsv);
  $('btnCloseModal').addEventListener('click', () => $('detailModal').classList.add('hidden'));
  $('modalBackdrop').addEventListener('click', () => $('detailModal').classList.add('hidden'));

  window.__pdRenderAll = () => { populateGiDropdown(state.ultg); populateBayDropdown(); renderAll(); };
  initMeta();
  renderAll();
})();
