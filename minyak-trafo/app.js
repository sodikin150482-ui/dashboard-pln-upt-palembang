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
  const DATA = window.OIL_DASHBOARD_DATA;
  const ALL = DATA.trafos;
  const SPECIAL = DATA.special || [];
  const AHI_CLASSES = ['Very Good', 'Good', 'Fair', 'Poor', 'Critical'];
  const AHI_COLORS = {
    'Very Good': '#10b981', 'Good': '#84cc16', 'Fair': '#facc15', 'Poor': '#f97316', 'Critical': '#ef4444', 'Belum Dinilai': '#cbd5e1'
  };

  const state = { view: 'overview', ultg: '', gi: '', bay: '', prio: '', dga: '', oil: '', search: '', onlyMulti: false, hiOv: '', spFilter: '', hiBasis: 'comb', hiPick: '', oltcPick: '' };
  let filtered = [];
  const charts = {};

  const el = id => document.getElementById(id);
  el('genTime').textContent = DATA.meta.generatedAt;
  el('metaTotal').textContent = ALL.length;
  el('sourceLink').href = DATA.meta.sourceUrl;
  if (el('spBadge')) el('spBadge').textContent = SPECIAL.length;
  if (el('hiBadge')) el('hiBadge').textContent = ALL.length;
  const rtTotal = ALL.filter(t => t.dga['2026_r2'] || t.oil['2026_r2'] || (t.oltc && (t.oltc.bdvUlang !== null || t.oltc.airUlang !== null))).length;
  if (el('rtBadge')) el('rtBadge').textContent = rtTotal;

  function esc(s) { return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
  function fmt(v, d = 1) { return (v === null || v === undefined || v === '') ? '-' : Number(v).toLocaleString('id-ID', { maximumFractionDigits: d }); }
  function pill(val) {
    const s = String(val || '-');
    let cls = 'p-na';
    if (/Critical|^P0|SANGAT KRITIS|Kombinasi/i.test(s)) cls = 'p-crit';
    else if (/Poor|^P1|KRITIS/i.test(s)) cls = 'p-poor';
    else if (/Fair|^P2|WASPADA/i.test(s)) cls = 'p-fair';
    else if (/Very Good/i.test(s)) cls = 'p-vg';
    else if (/Good|^P4|Normal/i.test(s)) cls = 'p-good';
    return `<span class="pill ${cls}">${esc(s)}</span>`;
  }
  function oltcHi(p, t) {
    const s = String(p || (t && (t.oltcPrio || t.oltc?.prio)) || '').trim();
    if (/^P0/i.test(s)) return 'Critical';
    if (/^P1/i.test(s)) return 'Poor';
    if (/^P2/i.test(s)) return 'Fair';
    if (/^P3/i.test(s)) return 'Good';
    if (/^P4/i.test(s)) {
      const o = t && t.oltc;
      const bdv = o ? (o.bdvUlang ?? o.bdv26 ?? o.bdv25 ?? o.bdv24) : null;
      const air = o ? (o.airUlang ?? o.air26 ?? o.air25 ?? null) : null;
      if (bdv != null && bdv >= 50 && (air == null || air <= 30)) return 'Very Good';
      return 'Good';
    }
    if (/Non-OLTC/i.test(s)) return 'Non-OLTC';
    return s || '-';
  }
  function renderTrigHtml(str) {
    if (!str) return '<span class="pill p-na">-</span>';
    return String(str).split(';').map(s => s.trim()).filter(Boolean).map(item => {
      let cls = 'p-na';
      if (/\[Critical\]|OLTC: (P0|Critical)/i.test(item)) cls = 'p-crit';
      else if (/\[Poor\]|OLTC: (P1|Poor)/i.test(item)) cls = 'p-poor';
      else if (/\[Fair\]|OLTC: (P2|Fair)/i.test(item)) cls = 'p-fair';
      else if (/\[Good\]|OLTC: Good/i.test(item)) cls = 'p-good';
      else if (/Very Good/i.test(item)) cls = 'p-vg';
      return `<span class="pill ${cls}" style="margin:1px 2px;font-weight:600">${esc(item)}</span>`;
    }).join(' ');
  }
  function buildAllTriggers(t, basis) {
    const dL = latestOf(t.dga), oL = latestOf(t.oil);
    const oBdv = t.oltc ? (t.oltc.bdvUlang ?? t.oltc.bdv26 ?? t.oltc.bdv25 ?? t.oltc.bdv24) : null;
    const oAir = t.oltc ? (t.oltc.air26 ?? t.oltc.air25 ?? null) : null;
    if (basis === 'dga') return dL?.trig || 'Belum ada data DGA';
    if (basis === 'oil') return oL?.trig || 'Belum ada data Karakteristik';
    const parts = [];
    if (dL && dL.trig && !/Semua parameter Very Good/i.test(dL.trig)) parts.push(dL.trig);
    if (oL && oL.trig && !/Semua parameter Very Good/i.test(oL.trig)) parts.push(oL.trig);
    if (/^P0|^P1|^P2/i.test(t.oltcPrio)) {
      const det = [oBdv !== null ? `BDV=${oBdv} kV` : '', oAir !== null && oAir > 40 ? `Air=${oAir} ppm` : ''].filter(Boolean).join(', ');
      parts.push(`OLTC: ${oltcHi(t.oltcPrio, t)}${det ? ' (' + det + ')' : ''}`);
    }
    return parts.length ? parts.join('; ') : 'Semua parameter Very Good (as new)';
  }
  function latestOf(obj) {
    if (!obj) return null;
    return obj['2026_r2'] || obj['2026'] || obj['2025'] || obj['2024'] || null;
  }
  function mkChart(id, cfg) {
    if (charts[id]) charts[id].destroy();
    const ctx = el(id);
    if (!ctx) return;
    charts[id] = new Chart(ctx, cfg);
  }

  // Dropdowns
  function initDropdowns() {
    const ultgs = [...new Set(ALL.map(t => t.ultg).filter(Boolean))].sort();
    el('fUltg').innerHTML = '<option value="">Semua ULTG</option>' + ultgs.map(u => `<option value="${esc(u)}">${esc(u)}</option>`).join('');
    updateGi();
  }
  function updateGi() {
    const gis = [...new Set(ALL.filter(t => !state.ultg || t.ultg === state.ultg).map(t => t.gi).filter(Boolean))].sort();
    const cur = state.gi;
    el('fGi').innerHTML = '<option value="">Semua GI</option>' + gis.map(g => `<option value="${esc(g)}">${esc(g)}</option>`).join('');
    if (gis.includes(cur)) el('fGi').value = cur; else { state.gi = ''; el('fGi').value = ''; }
    updateBay();
  }
  function updateBay() {
    const baySel = el('fBay');
    if (!baySel) return;
    const bays = [...new Set(ALL.filter(t => (!state.ultg || t.ultg === state.ultg) && (!state.gi || t.gi === state.gi)).map(t => t.bay).filter(Boolean))].sort();
    const cur = state.bay;
    baySel.innerHTML = '<option value="">Semua Bay</option>' + bays.map(b => `<option value="${esc(b)}">${esc(b)}</option>`).join('');
    if (bays.includes(cur)) baySel.value = cur; else { state.bay = ''; baySel.value = ''; }
  }

  function applyFilters() {
    const q = state.search.trim().toLowerCase();
    filtered = ALL.filter(t => {
      if (state.ultg && t.ultg !== state.ultg) return false;
      if (state.gi && t.gi !== state.gi) return false;
      if (state.bay && t.bay !== state.bay) return false;
      if (state.prio && t.combPrio !== state.prio) return false;
      if (state.dga && t.dgaAhi !== state.dga) return false;
      if (state.oil && t.oilAhi !== state.oil) return false;
      if (state.onlyMulti && !t.multiDom) return false;
      if (state.hiOv && getTrafoHi(t, 'comb') !== state.hiOv) return false;
      if (q) {
        const dL = latestOf(t.dga);
        const hay = `${t.ultg} ${t.gi} ${t.bay} ${t.pab} ${t.sn} ${t.combPrio} ${dL ? dL.keyGas + ' ' + dL.duval : ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    renderCurrentView();
  }

  function renderCurrentView() {
    if (state.view === 'overview') renderOverview();
    else if (state.view === 'byhi') renderByHi();
    else if (state.view === 'retest') renderRetest();
    else if (state.view === 'special') renderSpecial();
    else if (state.view === 'dga') renderDga();
    else if (state.view === 'oil') renderOil();
    else if (state.view === 'oltc') renderOltc();
  }

  function renderRetest() {
    const rtDga  = filtered.filter(t => t.dga && t.dga['2026_r2']);
    const rtOil  = filtered.filter(t => t.oil && t.oil['2026_r2']);
    const rtOltc = filtered.filter(t => t.oltc && (t.oltc.bdvUlang !== null || t.oltc.airUlang !== null));
    el('rtDgaCnt').textContent  = rtDga.length;
    el('rtOilCnt').textContent  = rtOil.length;
    el('rtOltcCnt').textContent = rtOltc.length;

    el('tbRtDga').innerHTML = rtDga.map((t, i) => {
      const r1 = t.dga['2026'], r2 = t.dga['2026_r2'];
      return `<tr data-id="${t.id}">
        <td>${i + 1}</td><td class="left">${esc(t.ultg)}</td><td class="left"><strong>${esc(t.gi)}</strong></td><td class="left">${esc(t.bay)}</td>
        <td>${esc(r2.tgl || '2026')}</td>
        <td>${r1 ? fmt(r1.tdcg, 1) : '-'}</td><td><strong>${fmt(r2.tdcg, 1)}</strong></td>
        <td>${r1 ? fmt(r1.c2h2, 2) : '-'}</td><td><strong>${fmt(r2.c2h2, 2)}</strong></td>
        <td>${pill(r1 ? r1.ahi : '-')}</td><td>${pill(r2.ahi)}</td>
        <td class="left" style="white-space:normal;min-width:220px">${renderTrigHtml(r2.trig)}</td>
      </tr>`;
    }).join('');
    bindRowClicks('tbRtDga');

    el('tbRtOil').innerHTML = rtOil.map((t, i) => {
      const r1 = t.oil['2026'], r2 = t.oil['2026_r2'];
      return `<tr data-id="${t.id}">
        <td>${i + 1}</td><td class="left">${esc(t.ultg)}</td><td class="left"><strong>${esc(t.gi)}</strong></td><td class="left">${esc(t.bay)}</td>
        <td>${esc(r2.tgl || '2026')}</td>
        <td>${r1 ? fmt(r1.bdv, 1) : '-'}</td><td><strong>${fmt(r2.bdv, 1)}</strong></td>
        <td>${r1 ? fmt(r1.air, 1) : '-'}</td><td><strong>${fmt(r2.air, 1)}</strong></td>
        <td>${pill(r1 ? r1.ahi : '-')}</td><td>${pill(r2.ahi)}</td>
        <td class="left" style="white-space:normal;min-width:220px">${renderTrigHtml(r2.trig)}</td>
      </tr>`;
    }).join('');
    bindRowClicks('tbRtOil');

    el('tbRtOltc').innerHTML = rtOltc.map((t, i) => {
      const o = t.oltc;
      return `<tr data-id="${t.id}">
        <td>${i + 1}</td><td class="left">${esc(t.ultg)}</td><td class="left"><strong>${esc(t.gi)}</strong></td><td class="left">${esc(t.bay)}</td>
        <td>${fmt(o.bdv26, 1)}</td><td><strong>${fmt(o.bdvUlang, 1)}</strong></td>
        <td>${fmt(o.air26, 1)}</td><td><strong>${fmt(o.airUlang, 1)}</strong></td>
        <td>${pill(oltcHi(t.oltcPrio, t))}</td>
        <td class="left" style="white-space:normal;min-width:200px">${esc(o.rec || '-')}</td>
      </tr>`;
    }).join('');
    bindRowClicks('tbRtOltc');
  }

  function getTrafoHi(t, basis) {
    if (basis === 'dga') return t.dgaAhi || 'Belum Dinilai';
    if (basis === 'oil') return t.oilAhi || 'Belum Dinilai';
    // Combined HI from maxRank (5=Critical, 4=Poor, 3=Fair, 2=Good, 1=Very Good, 0=Belum Dinilai)
    if (t.maxRank >= 5) return 'Critical';
    if (t.maxRank === 4) return 'Poor';
    if (t.maxRank === 3) return 'Fair';
    if (t.maxRank === 2) return 'Good';
    if (t.maxRank === 1) return 'Very Good';
    return 'Belum Dinilai';
  }

  function renderByHi() {
    const basis = state.hiBasis;
    const order = [
      { key: 'Very Good',     title: '1 - VERY GOOD (Skor 1) — Kondisi Prima (As New)', cls: 'hi-sec-vg' },
      { key: 'Good',          title: '2 - GOOD (Skor 3) — Normal Operasi (Pengawasan Rutin)', cls: 'hi-sec-good' },
      { key: 'Fair',          title: '3 - FAIR (Skor 10) — Deteriorasi Awal (Monitoring Berkala)', cls: 'hi-sec-fair' },
      { key: 'Poor',          title: '4 - POOR (Skor 30) — Deteriorasi Progresif (Prioritas Outage)', cls: 'hi-sec-poor' },
      { key: 'Critical',      title: '5 - CRITICAL (Skor 100) — Tindakan Segera (< 1–3 Bulan)', cls: 'hi-sec-crit' },
      { key: 'Belum Dinilai', title: 'BELUM DINILAI — Belum Ada Data Uji Lengkap', cls: 'hi-sec-na' }
    ];
    const groups = {};
    order.forEach(o => groups[o.key] = []);
    filtered.forEach(t => {
      const h = getTrafoHi(t, basis);
      (groups[h] || groups['Belum Dinilai']).push(t);
    });

    const n = filtered.length || 1;
    const pct = k => ((groups[k].length / n) * 100).toFixed(1) + '%';
    el('hiCrit').textContent = groups['Critical'].length; el('hiCritSub').textContent = `${pct('Critical')} dari ${filtered.length} trafo`;
    el('hiPoor').textContent = groups['Poor'].length;     el('hiPoorSub').textContent = `${pct('Poor')} dari ${filtered.length} trafo`;
    el('hiFair').textContent = groups['Fair'].length;     el('hiFairSub').textContent = `${pct('Fair')} dari ${filtered.length} trafo`;
    el('hiGood').textContent = groups['Good'].length;     el('hiGoodSub').textContent = `${pct('Good')} dari ${filtered.length} trafo`;
    el('hiVg').textContent   = groups['Very Good'].length; el('hiVgSub').textContent  = `${pct('Very Good')} dari ${filtered.length} trafo`;
    el('hiAll').textContent  = filtered.length;
    el('hiUnSub').textContent = `Belum Dinilai: ${groups['Belum Dinilai'].length} unit`;

    const wrap = el('hiGroupsContainer');
    const shown = order.filter(o => (!state.hiPick || o.key === state.hiPick) && groups[o.key].length > 0);
    wrap.innerHTML = shown.map(o => {
      const rows = groups[o.key];
      return `<div class="hi-section">
        <div class="hi-sec-hdr ${o.cls}">
          <span>${o.title}</span>
          <span>${rows.length} Unit (${pct(o.key)})</span>
        </div>
        <div class="table-wrap" style="max-height:none;border:none;border-radius:0">
          <table class="data-table">
            <thead>
              <tr>
                <th>No</th><th>ULTG</th><th>GI</th><th>BAY</th><th>Teg</th>
                <th>H2</th><th>CH4</th><th>CO</th><th>C2H2</th><th>TDCG</th><th>HI DGA</th>
                <th>BDV</th><th>Air</th><th>Warna</th><th>Asam</th><th>IFT</th><th>HI Minyak</th>
                <th>BDV OLTC</th><th>OLTC</th><th>Skor HI</th><th>Parameter Pemicu</th>
              </tr>
            </thead>
            <tbody>
              ${rows.map((t, i) => {
                const dL = latestOf(t.dga), oL = latestOf(t.oil);
                const oBdv = t.oltc ? (t.oltc.bdvUlang ?? t.oltc.bdv26 ?? t.oltc.bdv25 ?? t.oltc.bdv24) : null;
                const sc = basis === 'dga' ? t.dgaAdd : basis === 'oil' ? t.oilAdd : t.maxAdd;
                const trigHtml = renderTrigHtml(buildAllTriggers(t, basis));
                return `<tr data-id="${t.id}">
                  <td>${i + 1}</td>
                  <td class="left">${esc(t.ultg.replace(/^ULTG\s+/,''))}</td>
                  <td class="left"><strong>${esc(t.gi)}</strong></td>
                  <td class="left">${esc(t.bay)}</td>
                  <td>${esc(t.teg || '-')}</td>
                  <td>${dL ? fmt(dL.h2, 0) : '-'}</td>
                  <td>${dL ? fmt(dL.ch4, 0) : '-'}</td>
                  <td>${dL ? fmt(dL.co, 0) : '-'}</td>
                  <td>${dL ? fmt(dL.c2h2, 1) : '-'}</td>
                  <td><strong>${dL ? fmt(dL.tdcg, 0) : '-'}</strong></td>
                  <td>${pill(t.dgaAhi)}</td>
                  <td><strong>${oL ? fmt(oL.bdv, 1) : '-'}</strong></td>
                  <td>${oL ? fmt(oL.air, 1) : '-'}</td>
                  <td>${oL ? fmt(oL.clr, 1) : '-'}</td>
                  <td>${oL ? fmt(oL.asam, 3) : '-'}</td>
                  <td>${oL ? fmt(oL.ift, 1) : '-'}</td>
                  <td>${pill(t.oilAhi)}</td>
                  <td>${fmt(oBdv, 1)}</td>
                  <td>${pill(oltcHi(t.oltcPrio, t))}</td>
                  <td><strong>${sc ? sc.toFixed(2) : '-'}</strong></td>
                  <td class="left" style="white-space:normal;min-width:240px">${trigHtml}</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>`;
    }).join('');
    wrap.querySelectorAll('tr[data-id]').forEach(tr => {
      tr.addEventListener('click', () => {
        const t = ALL.find(x => x.id === Number(tr.dataset.id));
        if (t) openModal(t);
      });
    });
  }

  function getYrRec(obj, y) {
    if (!obj) return null;
    if (y === '2026') return obj['2026_r2'] || obj['2026'] || null;
    return obj[y] || null;
  }

  function renderSpecial() {
    const q = state.search.trim().toLowerCase();
    const enriched = SPECIAL.map(s => {
      const t = ALL.find(x => x.id === s.trafoId);
      const liveUrg = t ? t.combPrio : s.urgensi;
      const improved = t && t.combPrio === 'P4 - Normal';
      const dgaR2 = t && t.dga && t.dga['2026_r2'];
      const oilR2 = t && t.oil && t.oil['2026_r2'];
      const oltcR2 = t && t.oltc && (t.oltc.bdvUlang !== null && t.oltc.bdvUlang !== undefined);
      return { ...s, t, liveUrg, improved, dgaR2, oilR2, oltcR2 };
    });
    const list = enriched.filter(s => {
      if (state.gi && s.gi !== state.gi) return false;
      if (state.spFilter === 'P0' && !/^P0/i.test(s.liveUrg)) return false;
      else if (state.spFilter && state.spFilter !== 'P0' && !s.domain.toLowerCase().includes(state.spFilter.toLowerCase())) return false;
      if (q) {
        const hay = `${s.gi} ${s.bay} ${s.domain} ${s.liveUrg} ${s.urgensi} ${s.penyebab} ${s.rekom}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    el('spTotal').textContent = enriched.length;
    el('spMulti').textContent = enriched.filter(s => /Kombinasi|Multi/i.test(s.domain)).length;
    el('spP0').textContent = enriched.filter(s => /^P0/i.test(s.liveUrg)).length;
    el('spDga').textContent = enriched.filter(s => /DGA/i.test(s.domain)).length;
    el('spOil').textContent = enriched.filter(s => /Karakteristik/i.test(s.domain)).length;
    el('spOltc').textContent = enriched.filter(s => /OLTC/i.test(s.domain)).length;

    el('tbSpecial').innerHTML = list.map(s => {
      const dgaExtra = s.dgaR2 ? `<div style="margin-top:3px;font-size:11px;color:#15803d;font-weight:600">Uji Ulang: ${esc(s.dgaR2.ahi)} (TDCG ${fmt(s.dgaR2.tdcg,0)})</div>` : '';
      const oilExtra = s.oilR2 ? `<div style="margin-top:3px;font-size:11px;color:#15803d;font-weight:600">Uji Ulang: ${esc(s.oilR2.ahi)} (BDV ${fmt(s.oilR2.bdv,1)} kV)</div>` : '';
      const oltcExtra = s.oltcR2 ? `<div style="margin-top:3px;font-size:11px;color:#0369a1;font-weight:600">Uji Ulang: BDV ${fmt(s.t.oltc.bdvUlang,1)} kV (${esc(oltcHi(s.t.oltcPrio, s.t))})</div>` : '';
      const urgNote = s.improved ? `<div style="margin-top:3px;font-size:10.5px;color:#15803d;font-weight:700">Membaik (Uji Terakhir)</div>` : '';
      return `<tr data-id="${s.trafoId || ''}">
      <td>${s.no}</td>
      <td class="left"><strong>${esc(s.gi)}</strong></td>
      <td class="left">${esc(s.bay)}</td>
      <td>${esc(s.teg)}</td>
      <td>${pill(s.domain)}</td>
      <td>${pill(s.liveUrg)}${urgNote}</td>
      <td class="left" style="white-space:normal;min-width:150px">${esc(s.dgaSum)}${dgaExtra}</td>
      <td class="left" style="white-space:normal;min-width:150px">${esc(s.oilSum)}${oilExtra}</td>
      <td class="left" style="white-space:normal;min-width:140px">${esc(s.oltcSum)}${oltcExtra}</td>
      <td class="left" style="white-space:normal;min-width:190px">${esc(s.penyebab)}</td>
      <td class="left" style="white-space:normal;min-width:140px">${esc(s.tren)}</td>
      <td class="left" style="white-space:normal;min-width:220px">${esc(s.rekom)}</td>
    </tr>`;
    }).join('');
    bindRowClicks('tbSpecial');
  }

  // ==================== VIEW 1: OVERVIEW ====================
  function renderOverview() {
    // Compute KPI counts BEFORE state.hiOv so switching/clicking HI cards never zeroes out other cards
    const q = state.search.trim().toLowerCase();
    const kpiBase = ALL.filter(t => {
      if (state.ultg && t.ultg !== state.ultg) return false;
      if (state.gi && t.gi !== state.gi) return false;
      if (state.bay && t.bay !== state.bay) return false;
      if (state.prio && t.combPrio !== state.prio) return false;
      if (state.dga && t.dgaAhi !== state.dga) return false;
      if (state.oil && t.oilAhi !== state.oil) return false;
      if (state.onlyMulti && !t.multiDom) return false;
      if (q) {
        const dL = latestOf(t.dga);
        const hay = `${t.ultg} ${t.gi} ${t.bay} ${t.pab} ${t.sn} ${t.combPrio} ${dL ? dL.keyGas + ' ' + dL.duval : ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    const n = kpiBase.length;
    const cVg   = kpiBase.filter(t => getTrafoHi(t, 'comb') === 'Very Good').length;
    const cGood = kpiBase.filter(t => getTrafoHi(t, 'comb') === 'Good').length;
    const cFair = kpiBase.filter(t => getTrafoHi(t, 'comb') === 'Fair').length;
    const cPoor = kpiBase.filter(t => getTrafoHi(t, 'comb') === 'Poor').length;
    const cCrit = kpiBase.filter(t => getTrafoHi(t, 'comb') === 'Critical').length;
    const pct = x => n ? ((x / n) * 100).toFixed(1) + '%' : '0%';

    el('kTotal').textContent = n;
    el('kTotalSub').textContent = `${kpiBase.filter(t => latestOf(t.dga)).length} ada data DGA`;
    el('kVg').textContent   = cVg;   el('kVgSub').textContent   = `${pct(cVg)} • Kondisi prima (as new)`;
    el('kGood').textContent = cGood; el('kGoodSub').textContent = `${pct(cGood)} • Normal operasi`;
    el('kFair').textContent = cFair; el('kFairSub').textContent = `${pct(cFair)} • Monitoring 3–6 bln`;
    el('kPoor').textContent = cPoor; el('kPoorSub').textContent = `${pct(cPoor)} • Jadwal outage < 3 bln`;
    el('kCrit').textContent = cCrit; el('kCritSub').textContent = `${pct(cCrit)} • Tindakan < 1 bln`;

    document.querySelectorAll('.kpi-card[data-quick-hi]').forEach(c => {
      const isAct = state.hiOv && c.dataset.quickHi === state.hiOv;
      c.style.outline = isAct ? '2.5px solid #0f2942' : '';
      c.style.transform = isAct ? 'translateY(-2px)' : '';
    });

    // Chart 1: DGA AHI Evolution 2024->2026 (2026 uses latest test including Uji Ulang!)
    const yrs = ['2024', '2025', '2026'];
    const yrLabels = ['2024', '2025', '2026 (Terakhir)'];
    mkChart('chDgaEvo', {
      type: 'bar',
      data: {
        labels: yrLabels,
        datasets: AHI_CLASSES.map(cls => ({
          label: cls, backgroundColor: AHI_COLORS[cls],
          data: yrs.map(y => filtered.filter(t => { const r = getYrRec(t.dga, y); return r && r.ahi === cls; }).length)
        }))
      },
      options: { responsive: true, maintainAspectRatio: false, scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true } } }
    });

    // Chart 2: Oil AHI Evolution 2024->2026 (2026 uses latest test including Uji Ulang!)
    mkChart('chOilEvo', {
      type: 'bar',
      data: {
        labels: yrLabels,
        datasets: AHI_CLASSES.map(cls => ({
          label: cls, backgroundColor: AHI_COLORS[cls],
          data: yrs.map(y => filtered.filter(t => { const r = getYrRec(t.oil, y); return r && r.ahi === cls; }).length)
        }))
      },
      options: { responsive: true, maintainAspectRatio: false, scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true } } }
    });

    // Chart 3: Combined HI per ULTG (Very Good -> Critical)
    const ultgs = [...new Set(filtered.map(t => t.ultg || 'LAINNYA'))].sort();
    mkChart('chUltgPrio', {
      type: 'bar',
      data: {
        labels: ultgs.map(u => u.replace(/^ULTG\s+/,'')),
        datasets: AHI_CLASSES.map(cls => ({
          label: cls, backgroundColor: AHI_COLORS[cls],
          data: ultgs.map(u => filtered.filter(t => (t.ultg || 'LAINNYA') === u && getTrafoHi(t, 'comb') === cls).length)
        }))
      },
      options: { responsive: true, maintainAspectRatio: false, scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true } } }
    });

    // Chart 4: Critical / Poor per Domain
    const dgaCrit = filtered.filter(t => t.dgaAhi === 'Critical').length;
    const dgaPoor = filtered.filter(t => t.dgaAhi === 'Poor').length;
    const oilCrit = filtered.filter(t => t.oilAhi === 'Critical').length;
    const oilPoor = filtered.filter(t => t.oilAhi === 'Poor').length;
    const oltcP0  = filtered.filter(t => /^P0/i.test(t.oltcPrio)).length;
    const oltcP1  = filtered.filter(t => /^P1/i.test(t.oltcPrio)).length;
    mkChart('chDomainBar', {
      type: 'bar',
      data: {
        labels: ['DGA (Gas Terlarut)', 'Karakteristik Minyak', 'Minyak OLTC'],
        datasets: [
          { label: 'Critical / P0', backgroundColor: '#ef4444', data: [dgaCrit, oilCrit, oltcP0] },
          { label: 'Poor / P1',     backgroundColor: '#f97316', data: [dgaPoor, oilPoor, oltcP1] }
        ]
      },
      options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } } }
    });

    // Table
    el('tbOverview').innerHTML = filtered.map((t, i) => {
      const dL = latestOf(t.dga), oL = latestOf(t.oil);
      const oBdv = t.oltc ? (t.oltc.bdvUlang ?? t.oltc.bdv26 ?? t.oltc.bdv25 ?? t.oltc.bdv24) : null;
      return `<tr data-id="${t.id}">
        <td>${i + 1}</td>
        <td class="left">${esc(t.ultg)}</td>
        <td class="left"><strong>${esc(t.gi)}</strong></td>
        <td class="left">${esc(t.bay)}</td>
        <td>${esc(t.teg || '-')}</td>
        <td class="left">${esc(t.pab || '-')}</td>
        <td>${dL ? fmt(dL.tdcg, 1) : '-'}</td>
        <td>${dL ? fmt(dL.c2h2, 2) : '-'}</td>
        <td>${pill(t.dgaAhi)} <small style="color:#64748b">${t.dgaAdd ? t.dgaAdd.toFixed(2) : ''}</small></td>
        <td>${oL ? fmt(oL.bdv, 1) : '-'}</td>
        <td>${oL ? fmt(oL.air, 1) : '-'}</td>
        <td>${pill(t.oilAhi)} <small style="color:#64748b">${t.oilAdd ? t.oilAdd.toFixed(2) : ''}</small></td>
        <td>${oBdv != null ? `<strong>${fmt(oBdv, 1)}</strong>` : '-'}</td>
        <td>${pill(oltcHi(t.oltcPrio, t))}</td>
        <td>${pill(getTrafoHi(t, 'comb'))} <small style="color:#64748b">${t.maxAdd ? t.maxAdd.toFixed(2) : ''}</small></td>
        <td>${pill(t.combPrio)}</td>
        <td class="left" style="white-space:normal;min-width:220px">${renderTrigHtml(buildAllTriggers(t, 'comb'))}</td>
      </tr>`;
    }).join('');
    bindRowClicks('tbOverview');
  }

  // ==================== VIEW 2: TREN DGA ====================
  function renderDga() {
    const yrs = ['2024', '2025', '2026'];
    const gases = ['h2', 'ch4', 'co', 'c2h4', 'c2h6', 'c2h2'];
    const gasLabels = ['H2', 'CH4', 'CO', 'C2H4', 'C2H6', 'C2H2'];
    const yrCols = { '2024': '#94a3b8', '2025': '#3b82f6', '2026': '#0d9488' };

    mkChart('chGasAvg', {
      type: 'bar',
      data: {
        labels: gasLabels,
        datasets: yrs.map(y => ({
          label: y === '2026' ? '2026 (Terakhir)' : y, backgroundColor: yrCols[y],
          data: gases.map(g => {
            const vals = filtered.map(t => { const r = getYrRec(t.dga, y); return r ? r[g] : null; }).filter(v => v !== null && v !== undefined);
            return vals.length ? +(vals.reduce((a,b) => a+b, 0) / vals.length).toFixed(1) : 0;
          })
        }))
      },
      options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } } }
    });

    const topTdcg = [...filtered]
      .map(t => ({ t, v: latestOf(t.dga)?.tdcg ?? -1 }))
      .filter(x => x.v > 0).sort((a,b) => b.v - a.v).slice(0, 12);
    mkChart('chTopTdcg', {
      type: 'bar',
      data: {
        labels: topTdcg.map(x => `${x.t.gi} ${x.t.bay}`),
        datasets: yrs.map(y => ({
          label: y === '2026' ? '2026 (Terakhir)' : y, backgroundColor: yrCols[y],
          data: topTdcg.map(x => { const r = getYrRec(x.t.dga, y); return r ? (r.tdcg || 0) : 0; })
        }))
      },
      options: { responsive: true, maintainAspectRatio: false, indexAxis: 'y', scales: { x: { beginAtZero: true } } }
    });

    const kgMap = {}, tcMap = {};
    filtered.forEach(t => {
      const d = latestOf(t.dga);
      if (!d) return;
      const kg = d.keyGas || 'Lainnya'; kgMap[kg] = (kgMap[kg] || 0) + 1;
      const tc = d.tdcgK || 'Lainnya'; tcMap[tc] = (tcMap[tc] || 0) + 1;
    });
    mkChart('chKeyGas', {
      type: 'doughnut',
      data: { labels: Object.keys(kgMap), datasets: [{ data: Object.values(kgMap), backgroundColor: ['#0d9488','#3b82f6','#f59e0b','#ef4444','#8b5cf6','#ec4899','#64748b'] }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'right' } } }
    });
    mkChart('chTdcgCond', {
      type: 'doughnut',
      data: { labels: Object.keys(tcMap), datasets: [{ data: Object.values(tcMap), backgroundColor: ['#10b981','#facc15','#f97316','#ef4444','#94a3b8'] }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'right' } } }
    });

    el('tbDga').innerHTML = filtered.map((t, i) => {
      const dL = latestOf(t.dga);
      return `<tr data-id="${t.id}">
        <td>${i + 1}</td>
        <td class="left">${esc(t.ultg)}</td>
        <td class="left"><strong>${esc(t.gi)}</strong></td>
        <td class="left">${esc(t.bay)}</td>
        <td>${dL ? esc(dL.tgl || '-') : '-'}</td>
        <td>${dL ? fmt(dL.h2, 1) : '-'}</td>
        <td>${dL ? fmt(dL.ch4, 1) : '-'}</td>
        <td>${dL ? fmt(dL.co, 1) : '-'}</td>
        <td>${dL ? fmt(dL.co2, 0) : '-'}</td>
        <td>${dL ? fmt(dL.c2h4, 1) : '-'}</td>
        <td>${dL ? fmt(dL.c2h6, 1) : '-'}</td>
        <td>${dL ? fmt(dL.c2h2, 2) : '-'}</td>
        <td>${t.dga['2024'] ? fmt(t.dga['2024'].tdcg, 0) : '-'}</td>
        <td>${t.dga['2025'] ? fmt(t.dga['2025'].tdcg, 0) : '-'}</td>
        <td><strong>${getYrRec(t.dga, '2026') ? fmt(getYrRec(t.dga, '2026').tdcg, 0) : '-'}</strong>${t.dga['2026_r2'] && t.dga['2026'] ? `<div style="font-size:10px;color:#64748b">T1: ${fmt(t.dga['2026'].tdcg, 0)}</div>` : ''}</td>
        <td>${dL ? esc(dL.keyGas || '-') : '-'}</td>
        <td>${pill(t.dgaAhi)}</td>
        <td class="left" style="white-space:normal;min-width:210px">${renderTrigHtml(dL?.trig || 'Belum ada data DGA')}</td>
      </tr>`;
    }).join('');
    bindRowClicks('tbDga');
  }

  // ==================== VIEW 3: KARAKTERISTIK MINYAK ====================
  function renderOil() {
    const yrs = ['2024', '2025', '2026'];
    const avgOf = (y, f) => {
      const arr = filtered.map(t => { const r = getYrRec(t.oil, y); return r ? r[f] : null; }).filter(v => v !== null && v !== undefined);
      return arr.length ? +(arr.reduce((a,b) => a+b, 0) / arr.length).toFixed(2) : 0;
    };
    mkChart('chOilParams', {
      type: 'bar',
      data: {
        labels: ['2024', '2025', '2026 (Terakhir)'],
        datasets: [
          { label: 'BDV Rata-rata (kV)', backgroundColor: '#2563eb', data: yrs.map(y => avgOf(y, 'bdv')) },
          { label: 'IFT Rata-rata (mN/m)', backgroundColor: '#0d9488', data: yrs.map(y => avgOf(y, 'ift')) },
          { label: 'Kadar Air Rata-rata (ppm)', backgroundColor: '#f97316', data: yrs.map(y => avgOf(y, 'air')) }
        ]
      },
      options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } } }
    });

    const lowBdv = [...filtered]
      .map(t => ({ t, v: latestOf(t.oil)?.bdv ?? 999 }))
      .filter(x => x.v < 999).sort((a,b) => a.v - b.v).slice(0, 12);
    mkChart('chLowBdv', {
      type: 'bar',
      data: {
        labels: lowBdv.map(x => `${x.t.gi} ${x.t.bay}`),
        datasets: [{ label: 'BDV Terbaru (kV)', data: lowBdv.map(x => x.v), backgroundColor: lowBdv.map(x => x.v < 40 ? '#ef4444' : x.v < 50 ? '#f97316' : '#3b82f6') }]
      },
      options: { responsive: true, maintainAspectRatio: false, indexAxis: 'y', scales: { x: { beginAtZero: true } } }
    });

    el('tbOil').innerHTML = filtered.map((t, i) => {
      const oL = latestOf(t.oil);
      return `<tr data-id="${t.id}">
        <td>${i + 1}</td>
        <td class="left">${esc(t.ultg)}</td>
        <td class="left"><strong>${esc(t.gi)}</strong></td>
        <td class="left">${esc(t.bay)}</td>
        <td>${t.oil['2024'] ? fmt(t.oil['2024'].bdv, 1) : '-'}</td>
        <td>${t.oil['2025'] ? fmt(t.oil['2025'].bdv, 1) : '-'}</td>
        <td><strong>${getYrRec(t.oil, '2026') ? fmt(getYrRec(t.oil, '2026').bdv, 1) : '-'}</strong>${t.oil['2026_r2'] && t.oil['2026'] ? `<div style="font-size:10px;color:#64748b">T1: ${fmt(t.oil['2026'].bdv, 1)}</div>` : ''}</td>
        <td>${t.oil['2024'] ? fmt(t.oil['2024'].air, 1) : '-'}</td>
        <td>${t.oil['2025'] ? fmt(t.oil['2025'].air, 1) : '-'}</td>
        <td><strong>${getYrRec(t.oil, '2026') ? fmt(getYrRec(t.oil, '2026').air, 1) : '-'}</strong>${t.oil['2026_r2'] && t.oil['2026'] ? `<div style="font-size:10px;color:#64748b">T1: ${fmt(t.oil['2026'].air, 1)}</div>` : ''}</td>
        <td>${oL ? fmt(oL.clr, 1) : '-'}</td>
        <td>${oL ? fmt(oL.asam, 3) : '-'}</td>
        <td>${oL ? fmt(oL.ift, 1) : '-'}</td>
        <td>${oL ? fmt(oL.flp, 0) : '-'}</td>
        <td>${pill(t.oilAhi)} <small style="color:#64748b">${t.oilAdd ? t.oilAdd.toFixed(2) : ''} (${t.oilDq || 0}%)</small></td>
        <td class="left" style="white-space:normal;min-width:220px">${renderTrigHtml(oL?.trig || 'Belum ada data Karakteristik')}</td>
      </tr>`;
    }).join('');
    bindRowClicks('tbOil');

    // Render Furan (HPLC - IEC 61198) table
    const tbF = el('tbFuran');
    if (tbF) {
      const fList = (DATA.furan || []).filter(f => {
        if (state.ultg && f.ultg !== state.ultg) return false;
        if (state.gi && !f.gi.toUpperCase().includes(state.gi.toUpperCase())) return false;
        if (state.bay && f.bay.toUpperCase() !== state.bay.toUpperCase()) return false;
        return true;
      });
      tbF.innerHTML = fList.length ? fList.map((f, i) => `<tr>
        <td>${i + 1}</td>
        <td class="left">${esc(f.ultg)}</td>
        <td class="left"><strong>${esc(f.gi)}</strong></td>
        <td class="left"><strong>${esc(f.bay)}</strong></td>
        <td>${esc(f.tgl)}</td>
        <td class="left">${esc(f.alat)}</td>
        <td>${fmt(f.h5f, 3)}</td>
        <td>${fmt(f.fol, 3)}</td>
        <td><strong>${fmt(f.fal2, 3)}</strong></td>
        <td>${fmt(f.acf2, 3)}</td>
        <td>${fmt(f.m5f, 3)}</td>
        <td><strong>${fmt(f.total, 3)}</strong></td>
        <td><span class="pill p-vg">${esc(f.estPaper)}</span></td>
        <td>${pill(f.ahi)} <small style="color:#64748b">${esc(f.kesimpulan)}</small></td>
        <td><a href="${esc(f.pdfUrl)}" target="_blank" class="pill p-good" style="text-decoration:none">PDF Lab ↗</a></td>
      </tr>`).join('') : `<tr><td colspan="15" style="padding:14px;color:#64748b">Belum ada data uji Furan (HPLC) untuk filter ini.</td></tr>`;
    }
  }

  // ==================== VIEW 4: OLTC ====================
  function renderOltc() {
    const withOltc = filtered.filter(t => t.oltc);
    const mtBad = filtered.filter(t => t.oilAhi === 'Critical' || t.oilAhi === 'Poor');
    const isMtBdvLow = t => { const o = latestOf(t.oil); return o && o.bdv !== null && o.bdv < 30; };
    const mtBdvLow = mtBad.filter(isMtBdvLow);
    const mtOther  = mtBad.filter(t => !isMtBdvLow(t));
    const oltcP0List = withOltc.filter(t => /^P0/i.test(t.oltcPrio || t.oltc.prio));
    const oltcP1List = withOltc.filter(t => /^P1/i.test(t.oltcPrio || t.oltc.prio));

    el('evOltcP0').textContent = oltcP0List.length;
    el('evOltcP1').textContent = oltcP1List.length;
    el('evMtCrit').textContent = mtBdvLow.length;
    el('evMtOther').textContent = mtOther.length;

    // Highlight active KPI card
    document.querySelectorAll('#view-oltc .kpi-card[data-oltc-pick]').forEach(c => {
      c.classList.toggle('active', c.dataset.oltcPick === state.oltcPick);
    });

    // Helper ranking untuk pengurutan tabel Main Tank & OLTC
    const oltcRank = p => {
      const s = String(p || '');
      if (/^P0/i.test(s)) return 0;
      if (/^P1/i.test(s)) return 1;
      if (/^P2/i.test(s)) return 2;
      if (/^P3/i.test(s)) return 3;
      if (/^P4/i.test(s)) return 4;
      return 5; // Non-OLTC / belum dinilai
    };
    const oltcLatestBdv = t => t.oltc ? (t.oltc.bdvUlang ?? t.oltc.bdv26 ?? t.oltc.bdv25 ?? t.oltc.bdv24 ?? 999) : 999;
    const mtAhiRank = a => a === 'Critical' ? 0 : a === 'Poor' ? 1 : 2;
    const mtLatestBdv = t => { const o = latestOf(t.oil); return (o && o.bdv !== null && o.bdv !== undefined) ? o.bdv : 999; };

    // Apply KPI card filter & sort to Main Tank Eval & OLTC table
    const mtRows = (state.oltcPick === 'mt_crit' ? mtBdvLow
      : state.oltcPick === 'mt_other' ? mtOther
      : mtBad).slice().sort((a, b) =>
        (mtAhiRank(a.oilAhi) - mtAhiRank(b.oilAhi)) ||
        (mtLatestBdv(a) - mtLatestBdv(b)) ||
        String(a.gi || '').localeCompare(String(b.gi || '')) ||
        String(a.bay || '').localeCompare(String(b.bay || ''))
      );
    const oltcRows = (state.oltcPick === 'oltc_p0' ? oltcP0List
      : state.oltcPick === 'oltc_p1' ? oltcP1List
      : withOltc).slice().sort((a, b) =>
        (oltcRank(a.oltcPrio || a.oltc.prio) - oltcRank(b.oltcPrio || b.oltc.prio)) ||
        (oltcLatestBdv(a) - oltcLatestBdv(b)) ||
        String(a.gi || '').localeCompare(String(b.gi || '')) ||
        String(a.bay || '').localeCompare(String(b.bay || ''))
      );

    const mtBadge = el('mtEvalFilterBadge');
    if (mtBadge) {
      if (state.oltcPick === 'mt_crit') {
        mtBadge.innerHTML = `<button type="button" class="filter-chip-reset" data-clear-oltc="1">Filter: Purifikasi Segera (${mtRows.length}) &times;</button>`;
      } else if (state.oltcPick === 'mt_other') {
        mtBadge.innerHTML = `<button type="button" class="filter-chip-reset" data-clear-oltc="1">Filter: Treatment / Reklamasi (${mtRows.length}) &times;</button>`;
      } else {
        mtBadge.innerHTML = '';
      }
    }
    const oltcBadge = el('oltcFilterBadge');
    if (oltcBadge) {
      if (state.oltcPick === 'oltc_p0') {
        oltcBadge.innerHTML = `<button type="button" class="filter-chip-reset" data-clear-oltc="1">Filter: Ganti OLTC P0 (${oltcRows.length}) &times;</button>`;
      } else if (state.oltcPick === 'oltc_p1') {
        oltcBadge.innerHTML = `<button type="button" class="filter-chip-reset" data-clear-oltc="1">Filter: Ganti / Uji OLTC P1 (${oltcRows.length}) &times;</button>`;
      } else {
        oltcBadge.innerHTML = '';
      }
    }
    document.querySelectorAll('[data-clear-oltc]').forEach(btn => {
      btn.addEventListener('click', () => { state.oltcPick = ''; renderOltc(); });
    });

    el('tbMtEval').innerHTML = mtRows.length ? mtRows.map((t, i) => {
      const o = latestOf(t.oil) || {};
      const recMt = (o.bdv !== null && o.bdv < 30)
        ? 'SEGERA (<1 bln): Purifikasi vakum / degassing Main Tank' + (/^P0|^P1/i.test(t.oltcPrio) ? ' (gabung outage OLTC)' : '')
        : (o.clr !== null && o.clr > 4)
        ? 'Reklamasi minyak (Fuller Earth) / uji ulang warna & asam (<3 bln)'
        : 'Purifikasi / monitoring kadar air & oksidasi' + (/^P0|^P1/i.test(t.oltcPrio) ? ' (gabung outage OLTC)' : '');
      return `<tr data-id="${t.id}">
        <td>${i + 1}</td>
        <td class="left"><strong>${esc(t.gi)}</strong></td>
        <td class="left">${esc(t.bay)}</td>
        <td>${esc(t.teg || '-')}</td>
        <td>${pill(t.oilAhi)}</td>
        <td><strong>${fmt(o.bdv, 1)}</strong></td>
        <td>${fmt(o.air, 1)}</td>
        <td>${fmt(o.clr, 1)}</td>
        <td>${fmt(o.asam, 3)}</td>
        <td>${fmt(o.ift, 1)}</td>
        <td>${pill(oltcHi(t.oltcPrio, t))}</td>
        <td class="left" style="white-space:normal;min-width:220px">${esc(recMt)}</td>
      </tr>`;
    }).join('') : `<tr><td colspan="12" style="padding:18px;color:#64748b">Tidak ada trafo pada kategori ini untuk filter aktif.</td></tr>`;
    bindRowClicks('tbMtEval');

    const pMap = {};
    withOltc.forEach(t => { const p = oltcHi(t.oltcPrio || t.oltc.prio, t); pMap[p] = (pMap[p] || 0) + 1; });
    const oltcOrder = ['Very Good', 'Good', 'Fair', 'Poor', 'Critical', 'Non-OLTC'].filter(k => pMap[k] > 0);
    const oltcColors = { 'Very Good': '#10b981', 'Good': '#84cc16', 'Fair': '#facc15', 'Poor': '#f97316', 'Critical': '#ef4444', 'Non-OLTC': '#94a3b8' };
    mkChart('chOltcPrio', {
      type: 'doughnut',
      data: {
        labels: oltcOrder,
        datasets: [{ data: oltcOrder.map(k => pMap[k]), backgroundColor: oltcOrder.map(k => oltcColors[k] || '#94a3b8') }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'right' } } }
    });

    const lowO = [...withOltc]
      .map(t => ({ t, v: t.oltc.bdvUlang ?? t.oltc.bdv26 ?? 999 }))
      .filter(x => x.v < 999).sort((a,b) => a.v - b.v).slice(0, 12);
    mkChart('chOltcLowBdv', {
      type: 'bar',
      data: {
        labels: lowO.map(x => `${x.t.gi} ${x.t.bay}`),
        datasets: [{ label: 'BDV OLTC Terbaru (kV)', data: lowO.map(x => x.v), backgroundColor: lowO.map(x => x.v < 25 ? '#ef4444' : x.v < 30 ? '#f97316' : '#0d9488') }]
      },
      options: { responsive: true, maintainAspectRatio: false, indexAxis: 'y', scales: { x: { beginAtZero: true } } }
    });

    el('tbOltc').innerHTML = oltcRows.length ? oltcRows.map((t, i) => {
      const o = t.oltc;
      return `<tr data-id="${t.id}">
        <td>${i + 1}</td>
        <td class="left">${esc(t.ultg)}</td>
        <td class="left"><strong>${esc(t.gi)}</strong></td>
        <td class="left">${esc(t.bay)}</td>
        <td>${fmt(o.mva, 0)}</td>
        <td class="left">${esc((o.merk + ' ' + o.tipe).trim() || '-')}</td>
        <td>${fmt(o.counter, 0)}</td>
        <td>${fmt(o.bdv24, 1)}</td>
        <td>${fmt(o.bdv25, 1)}</td>
        <td><strong>${fmt(o.bdv26, 1)}</strong></td>
        <td>${fmt(o.bdvUlang, 1)}</td>
        <td>${fmt(o.air26, 1)}</td>
        <td>${pill(oltcHi(t.oltcPrio || o.prio, t))}</td>
        <td class="left">${esc(o.rec || '-')}</td>
      </tr>`;
    }).join('') : `<tr><td colspan="14" style="padding:18px;color:#64748b">Tidak ada trafo OLTC pada kategori ini untuk filter aktif.</td></tr>`;
    bindRowClicks('tbOltc');
  }

  // ==================== MODAL DETAIL ====================
  function bindRowClicks(tbId) {
    el(tbId).querySelectorAll('tr[data-id]').forEach(tr => {
      tr.addEventListener('click', () => {
        const t = ALL.find(x => x.id === Number(tr.dataset.id));
        if (t) openModal(t);
      });
    });
  }

  function openModal(t) {
    el('mTitle').textContent = `${t.gi} — ${t.bay}`;
    el('mSub').textContent = `${t.ultg} • Tegangan: ${t.teg || '-'} kV • Pabrikan: ${t.pab || '-'} • Tahun: ${t.thn || '-'} • S/N: ${t.sn || '-'}`;
    el('mBadges').innerHTML = `
      <span>Prioritas: ${pill(t.combPrio)}</span>
      <span>Skor Max (Edisi 02): <strong>${t.maxAdd ? t.maxAdd.toFixed(3) : '-'}</strong></span>
      <span>DGA: ${pill(t.dgaAhi)} (${t.dgaAdd ? t.dgaAdd.toFixed(2) : '-'} • DQ ${t.dgaDq || 0}%)</span>
      <span>Minyak: ${pill(t.oilAhi)} (${t.oilAdd ? t.oilAdd.toFixed(2) : '-'} • DQ ${t.oilDq || 0}%)</span>
      <span>OLTC: ${pill(oltcHi(t.oltcPrio, t))}</span>
    `;
    const dL = latestOf(t.dga), oL = latestOf(t.oil);
    el('mTriggers').innerHTML = `
      <div style="font-weight:700;color:#0f2942;margin-bottom:6px">Faktor Pemicu HI (Norm AHI Transmisi Edisi 02 - 2024)</div>
      <div style="display:grid;gap:6px;font-size:12px">
        <div><strong>DGA:</strong> ${renderTrigHtml(dL?.trig || 'Belum ada data DGA')}</div>
        <div><strong>Karakteristik Minyak:</strong> ${renderTrigHtml(oL?.trig || 'Belum ada data Karakteristik')}</div>
        <div><strong>OLTC / Rekomendasi:</strong> ${pill(oltcHi(t.oltcPrio, t))} <span style="color:#334155">${esc(t.oltc?.rec || t.rekom?.tindakan || 'Monitoring rutin')}</span></div>
      </div>
    `;
    el('detailModal').classList.remove('hidden');

    const hasR2 = Boolean(t.dga['2026_r2'] || t.oil['2026_r2']);
    const yrs   = hasR2 ? ['2024', '2025', '2026', '2026_r2'] : ['2024', '2025', '2026'];
    const yrLbl = hasR2 ? ['2024', '2025', '2026 (T1)', '2026 (Uji Ulang)'] : ['2024', '2025', '2026'];
    mkChart('mChDga', {
      type: 'line',
      data: {
        labels: yrLbl,
        datasets: [
          { label: 'TDCG', data: yrs.map(y => t.dga[y]?.tdcg ?? null), borderColor: '#ef4444', backgroundColor: '#ef4444', tension: .25 },
          { label: 'CO',   data: yrs.map(y => t.dga[y]?.co ?? null),   borderColor: '#f59e0b', backgroundColor: '#f59e0b', tension: .25 },
          { label: 'H2',   data: yrs.map(y => t.dga[y]?.h2 ?? null),   borderColor: '#3b82f6', backgroundColor: '#3b82f6', tension: .25 },
          { label: 'CH4',  data: yrs.map(y => t.dga[y]?.ch4 ?? null),  borderColor: '#10b981', backgroundColor: '#10b981', tension: .25 },
          { label: 'C2H2', data: yrs.map(y => t.dga[y]?.c2h2 ?? null), borderColor: '#7c3aed', backgroundColor: '#7c3aed', tension: .25 }
        ]
      },
      options: { responsive: true, maintainAspectRatio: false, spanGaps: true }
    });

    mkChart('mChOil', {
      type: 'line',
      data: {
        labels: yrLbl,
        datasets: [
          { label: 'BDV (kV)', data: yrs.map(y => t.oil[y]?.bdv ?? null), borderColor: '#2563eb', backgroundColor: '#2563eb', tension: .25 },
          { label: 'Kadar Air (ppm)', data: yrs.map(y => t.oil[y]?.air ?? null), borderColor: '#f97316', backgroundColor: '#f97316', tension: .25 },
          { label: 'IFT (mN/m)', data: yrs.map(y => t.oil[y]?.ift ?? null), borderColor: '#0d9488', backgroundColor: '#0d9488', tension: .25 }
        ]
      },
      options: { responsive: true, maintainAspectRatio: false, spanGaps: true }
    });

    const o = t.oltc || {};
    mkChart('mChOltc', {
      type: 'bar',
      data: {
        labels: ['2024', '2025', '2026 (T1)', '2026 (Uji Ulang)'],
        datasets: [{
          label: 'BDV OLTC (kV)',
          data: [o.bdv24 ?? null, o.bdv25 ?? null, o.bdv26 ?? null, o.bdvUlang ?? null],
          backgroundColor: ['#94a3b8', '#3b82f6', '#0d9488', '#8b5cf6']
        }]
      },
      options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } } }
    });

    const parseUm = tegStr => {
      const m = String(tegStr || '').match(/(\d+(?:[.,]\d+)?)/);
      return m ? parseFloat(m[1].replace(',', '.')) : 150;
    };
    const umVal = parseUm(t.teg);
    const evalParamCond = (key, v) => {
      if (v === null || v === undefined || Number.isNaN(Number(v))) return '';
      const n = Number(v);
      let lvl = 0;
      switch (key) {
        case 'h2':   lvl = n > 1800 ? 5 : n >= 700 ? 4 : n >= 100 ? 3 : n >= 30 ? 2 : 1; break;
        case 'ch4':  lvl = n > 1500 ? 5 : n > 1200 ? 4 : n > 400 ? 3 : n > 120 ? 2 : 1; break;
        case 'co':   lvl = n > 5000 ? 5 : n > 2500 ? 4 : n > 570 ? 3 : n > 350 ? 2 : 1; break;
        case 'co2':  lvl = n > 17500 ? 5 : n > 10000 ? 4 : n > 4000 ? 3 : n >= 2500 ? 2 : 1; break;
        case 'c2h4': lvl = n > 250 ? 5 : n > 200 ? 4 : n > 100 ? 3 : n > 50 ? 2 : 1; break;
        case 'c2h6': lvl = n > 500 ? 5 : n > 200 ? 4 : n > 100 ? 3 : n >= 65 ? 2 : 1; break;
        case 'c2h2': lvl = n > 35 ? 5 : n >= 11 ? 4 : n >= 1 ? 3 : n > 0 ? 2 : 1; break;
        case 'tdcg': lvl = n > 4630 ? 5 : n > 1920 ? 4 : n > 720 ? 3 : 1; break;
        case 'bdv':
          if (n <= 0) return '';
          if (umVal < 72.5) lvl = n < 30 ? 5 : n <= 40 ? 3 : n <= 55 ? 2 : 1;
          else if (umVal <= 170) lvl = n < 40 ? 5 : n <= 50 ? 3 : n <= 60 ? 2 : 1;
          else lvl = n < 50 ? 5 : n <= 60 ? 3 : 1;
          break;
        case 'air':
          if (umVal < 72.5) lvl = n > 40 ? 5 : n >= 30 ? 3 : n >= 20 ? 2 : 1;
          else if (umVal <= 170) lvl = n > 30 ? 5 : n >= 20 ? 3 : n >= 10 ? 2 : 1;
          else lvl = n > 20 ? 5 : n >= 15 ? 3 : n >= 10 ? 2 : 1;
          break;
        case 'asam':
          if (umVal < 72.5) lvl = n > 0.30 ? 5 : n >= 0.15 ? 3 : n > 0.03 ? 2 : 1;
          else if (umVal <= 170) lvl = n > 0.20 ? 5 : n >= 0.10 ? 3 : n > 0.03 ? 2 : 1;
          else lvl = n > 0.15 ? 5 : n >= 0.10 ? 3 : n > 0.03 ? 2 : 1;
          break;
        case 'ift':
          if (n <= 0) return '';
          lvl = n < 22 ? 5 : n <= 28 ? 3 : n <= 35 ? 2 : 1;
          break;
        case 'clr':
          lvl = n > 4.0 ? 5 : n > 2.5 ? 4 : n > 1.0 ? 3 : n > 0.5 ? 2 : 1;
          break;
        case 'bdv_oltc':
          if (n <= 0) return '';
          lvl = n < 25 ? 5 : n < 30 ? 4 : n < 40 ? 3 : 2;
          break;
      }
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
    };
    const cellPair = (key, v, dec = 2, bold = false) => {
      if (v === null || v === undefined) return `<td>-</td><td>-</td>`;
      const txt = fmt(v, dec);
      return `<td>${bold ? `<strong>${txt}</strong>` : txt}</td><td>${evalParamCond(key, v)}</td>`;
    };

    const rows = [
      ['h2',       'H2 (ppm)',                  t.dga['2024']?.h2,   t.dga['2025']?.h2,   t.dga['2026']?.h2,   t.dga['2026_r2']?.h2,   2],
      ['ch4',      'CH4 (ppm)',                 t.dga['2024']?.ch4,  t.dga['2025']?.ch4,  t.dga['2026']?.ch4,  t.dga['2026_r2']?.ch4,  2],
      ['co',       'CO (ppm)',                  t.dga['2024']?.co,   t.dga['2025']?.co,   t.dga['2026']?.co,   t.dga['2026_r2']?.co,   2],
      ['co2',      'CO2 (ppm)',                 t.dga['2024']?.co2,  t.dga['2025']?.co2,  t.dga['2026']?.co2,  t.dga['2026_r2']?.co2,  2],
      ['c2h4',     'C2H4 (ppm)',                t.dga['2024']?.c2h4, t.dga['2025']?.c2h4, t.dga['2026']?.c2h4, t.dga['2026_r2']?.c2h4, 2],
      ['c2h6',     'C2H6 (ppm)',                t.dga['2024']?.c2h6, t.dga['2025']?.c2h6, t.dga['2026']?.c2h6, t.dga['2026_r2']?.c2h6, 2],
      ['c2h2',     'C2H2 (ppm)',                t.dga['2024']?.c2h2, t.dga['2025']?.c2h2, t.dga['2026']?.c2h2, t.dga['2026_r2']?.c2h2, 2],
      ['tdcg',     'TDCG (ppm)',                t.dga['2024']?.tdcg, t.dga['2025']?.tdcg, t.dga['2026']?.tdcg, t.dga['2026_r2']?.tdcg, 2],
      ['bdv',      'BDV Main Tank (kV)',        t.oil['2024']?.bdv,  t.oil['2025']?.bdv,  t.oil['2026']?.bdv,  t.oil['2026_r2']?.bdv,  1],
      ['air',      'Kadar Air Main Tank (ppm)', t.oil['2024']?.air,  t.oil['2025']?.air,  t.oil['2026']?.air,  t.oil['2026_r2']?.air,  2],
      ['asam',     'Acidity (mg KOH/g)',        t.oil['2024']?.asam, t.oil['2025']?.asam, t.oil['2026']?.asam, t.oil['2026_r2']?.asam, 3],
      ['ift',      'IFT (mN/m)',                t.oil['2024']?.ift,  t.oil['2025']?.ift,  t.oil['2026']?.ift,  t.oil['2026_r2']?.ift,  1],
      ['clr',      'Warna (ASTM)',              t.oil['2024']?.clr,  t.oil['2025']?.clr,  t.oil['2026']?.clr,  t.oil['2026_r2']?.clr,  1],
      ['bdv_oltc', 'BDV OLTC (kV)',             o.bdv24,             o.bdv25,             o.bdv26,             o.bdvUlang,             1]
    ];
    el('mTableWrap').innerHTML = `<table class="data-table"><thead><tr><th>Parameter</th><th>2024</th><th>Kondisi</th><th>2025</th><th>Kondisi</th><th>2026 (T1)</th><th>Kondisi</th>${hasR2 ? '<th>2026 (Uji Ulang)</th><th>Kondisi</th>' : ''}</tr></thead><tbody>` +
      rows.map(r => `<tr><td class="left"><strong>${r[1]}</strong></td>${cellPair(r[0], r[2], r[6])}${cellPair(r[0], r[3], r[6])}${cellPair(r[0], r[4], r[6], !hasR2)}${hasR2 ? cellPair(r[0], r[5], r[6], true) : ''}</tr>`).join('') +
      `</tbody></table>` +
      (t.furan ? `<div style="margin-top:12px;padding:10px 14px;background:#ecfdf5;border:1px solid #86efac;border-radius:8px;font-size:12px">
        <strong>Hasil Uji Furan (HPLC — ${esc(t.furan.tgl)}):</strong>
        2-FAL = <strong>${fmt(t.furan.fal2, 3)} ppb</strong> • FOL = ${fmt(t.furan.fol, 3)} ppb • 2ACF = ${fmt(t.furan.acf2, 3)} ppb • 5M2F = ${fmt(t.furan.m5f, 3)} ppb • 5H2F = ${fmt(t.furan.h5f, 3)} ppb • Total = <strong>${fmt(t.furan.total, 3)} ppb</strong> • Kekuatan Kertas = <strong>${esc(t.furan.estPaper)}</strong> (${esc(t.furan.kesimpulan)})
        &nbsp;<a href="${esc(t.furan.pdfUrl)}" target="_blank" class="pill p-good" style="text-decoration:none">Buka PDF Lab ↗</a>
      </div>` : '');
  }

  // ==================== EVENTS ====================
  document.querySelectorAll('.nav-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.nav-tab').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
      btn.classList.add('active');
      state.view = btn.dataset.view;
      el(`view-${state.view}`).classList.add('active');
      renderCurrentView();
    });
  });

  el('fUltg').addEventListener('change', e => { state.ultg = e.target.value; state.hiOv = ''; updateGi(); applyFilters(); });
  el('fGi').addEventListener('change', e => { state.gi = e.target.value; state.hiOv = ''; updateBay(); applyFilters(); });
  if (el('fBay')) el('fBay').addEventListener('change', e => { state.bay = e.target.value; state.hiOv = ''; applyFilters(); });
  el('fPrio').addEventListener('change', e => { state.prio = e.target.value; state.hiOv = ''; state.onlyMulti = false; applyFilters(); });
  el('fDga').addEventListener('change', e => { state.dga = e.target.value; applyFilters(); });
  el('fOil').addEventListener('change', e => { state.oil = e.target.value; applyFilters(); });
  el('fSearch').addEventListener('input', e => { state.search = e.target.value; applyFilters(); });
  el('btnReset').addEventListener('click', () => {
    state.ultg = state.gi = state.bay = state.prio = state.dga = state.oil = state.search = state.hiOv = state.oltcPick = ''; state.onlyMulti = false;
    el('fUltg').value = el('fPrio').value = el('fDga').value = el('fOil').value = el('fSearch').value = '';
    if (el('fBay')) el('fBay').value = '';
    updateGi(); applyFilters();
  });

  document.querySelectorAll('.kpi-card[data-oltc-pick]').forEach(c => {
    c.addEventListener('click', () => {
      const pick = c.dataset.oltcPick;
      state.oltcPick = (state.oltcPick === pick) ? '' : pick;
      renderOltc();
      if (state.oltcPick) {
        const targetId = state.oltcPick.startsWith('mt_') ? 'cardMtEval' : 'cardOltcTable';
        const targetEl = el(targetId);
        if (targetEl) targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  });

  document.querySelectorAll('.kpi-card[data-rt-target]').forEach(c => {
    c.addEventListener('click', () => {
      const targetEl = el(c.dataset.rtTarget);
      if (targetEl) targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  document.querySelectorAll('.hi-mode-btn').forEach(b => {
    b.addEventListener('click', () => {
      document.querySelectorAll('.hi-mode-btn').forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      state.hiBasis = b.dataset.hiBasis;
      state.hiPick = '';
      renderByHi();
    });
  });
  document.querySelectorAll('.kpi-card[data-hi-pick]').forEach(c => {
    c.addEventListener('click', () => { state.hiPick = c.dataset.hiPick; renderByHi(); });
  });
  document.querySelectorAll('.kpi-card[data-sp-dom]').forEach(c => {
    c.addEventListener('click', () => { state.spFilter = c.dataset.spDom; renderSpecial(); });
  });
  document.querySelectorAll('.kpi-card[data-quick-hi]').forEach(c => {
    c.addEventListener('click', () => {
      const pick = c.dataset.quickHi;
      state.hiOv = (state.hiOv === pick) ? '' : pick;
      state.onlyMulti = false;
      applyFilters();
    });
  });

  el('mClose').addEventListener('click', () => el('detailModal').classList.add('hidden'));
  document.querySelector('.modal-backdrop').addEventListener('click', () => el('detailModal').classList.add('hidden'));

  el('btnExportCsv').addEventListener('click', () => {
    const hdr = ['ULTG','GI','BAY','TEG','PABRIKAN','TDCG_2026','C2H2_2026','AHI_DGA','BDV_2026','AIR_2026','AHI_MINYAK','BDV_OLTC','PRIORITAS_OLTC','PRIORITAS_GABUNGAN'];
    const lines = [hdr.join(',')].concat(filtered.map(t => {
      const d = latestOf(t.dga), o = latestOf(t.oil);
      const ob = t.oltc ? (t.oltc.bdvUlang ?? t.oltc.bdv26 ?? '') : '';
      return [t.ultg,t.gi,t.bay,t.teg,t.pab,d?.tdcg??'',d?.c2h2??'',t.dgaAhi,o?.bdv??'',o?.air??'',t.oilAhi,ob,t.oltcPrio,t.combPrio]
        .map(v => `"${String(v ?? '').replace(/"/g,'""')}"`).join(',');
    }));
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'trend_uji_minyak_trafo_upt_palembang.csv'; a.click();
  });

  window.__oilRenderAll = applyFilters;
  initDropdowns();
  applyFilters();
})();
