(function () {
  const esc = s => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const el = id => document.getElementById(id);

  function ahiBadge(ahi, clickable = false, side = '') {
    if (!ahi || ahi === '-') return '<span style="color:#64748b">-</span>';
    const map = {
      '5 - Critical':  'background:#fee2e2;color:#b91c1c;border:1px solid #fecaca',
      '4 - Poor':      'background:#ffedd5;color:#c2410c;border:1px solid #fed7aa',
      '3 - Fair':      'background:#fef9c3;color:#a16207;border:1px solid #fef08a',
      '2 - Good':      'background:#dcfce7;color:#15803d;border:1px solid #bbf7d0',
      '1 - Very Good': 'background:#e0f2fe;color:#0369a1;border:1px solid #bae6fd'
    };
    const st = map[ahi] || 'background:#f1f5f9;color:#475569';
    if (clickable) {
      return `<button type="button" class="rw-open-detail" data-side="${side}" title="Klik untuk melihat detail hasil uji" style="display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:999px;font-size:10.5px;font-weight:700;white-space:nowrap;cursor:pointer;${st}">${esc(ahi)} <span style="font-size:10px;opacity:0.8">&#128269;</span></button>`;
    }
    return `<span style="display:inline-block;padding:2px 7px;border-radius:999px;font-size:10.5px;font-weight:700;white-space:nowrap;${st}">${esc(ahi)}</span>`;
  }

  function ensureDetailModal() {
    if (el('rwDetailModal')) return;
    const div = document.createElement('div');
    div.id = 'rwDetailModal';
    div.className = 'modal-backdrop hidden';
    div.innerHTML = `
      <div class="modal-box" style="max-width:960px">
        <div class="modal-header">
          <div>
            <div id="rwMBadges" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px"></div>
            <h2 id="rwMTitle" style="font-size:18px;margin:0"></h2>
            <p id="rwMSub" style="font-size:12.5px;color:#cbd5e1;margin-top:3px"></p>
          </div>
          <button id="btnCloseRwModal" class="modal-close" aria-label="Tutup">&times;</button>
        </div>
        <div class="modal-body" id="rwMBody" style="max-height:76vh;overflow-y:auto"></div>
      </div>
    `;
    document.body.appendChild(div);
    el('btnCloseRwModal').addEventListener('click', () => div.classList.add('hidden'));
    div.addEventListener('click', e => { if (e.target === div) div.classList.add('hidden'); });
  }

  function openRwDetail(x, focusSide) {
    ensureDetailModal();
    const stStyle = /SELESAI/i.test(x.status)
      ? 'background:#dcfce7;color:#15803d;border:1px solid #bbf7d0'
      : 'background:#e0f2fe;color:#0369a1;border:1px solid #bae6fd';
    el('rwMBadges').innerHTML = `
      <span class="pill pill-mtu">${esc(x.mtu)}</span>
      <span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;${stStyle}">${esc(x.status)}</span>
      ${x.ahiAwal && x.ahiAwal !== '-' ? ahiBadge(x.ahiAwal) + '<span style="color:#fff;font-weight:700">&rarr;</span>' : ''}
      ${ahiBadge(x.ahiBaru)}
    `;
    el('rwMTitle').textContent = `${x.gi} — ${x.bay} (Fasa ${x.ph})`;
    el('rwMSub').textContent = `${x.ultg} • Tanggal: ${x.tanggal} • Waktu: ${x.waktu} • Tegangan: ${x.kv} kV`;

    const oldRows = (x.ujiAwal && x.ujiAwal.length) ? x.ujiAwal : [
      { p: 'Status Unit Sebelumnya', v: x.asetLama, c: x.ahiAwal || '-' }
    ];
    const newRows = (x.ujiBaru && x.ujiBaru.length) ? x.ujiBaru : [
      { p: 'Error Rasio Core 1 / Core 2 (%)', v: `${fmtN(x.err1)}% / ${fmtN(x.err2)}%`, c: '1 - Very Good' },
      { p: 'Tahanan Isolasi Primer - Ground (MΩ)', v: x.isoPG !== '-' ? `${fmtN(x.isoPG)} MΩ` : '-', c: x.isoPG !== '-' ? '2 - Good' : '-' },
      { p: 'Tahanan Isolasi Primer - Sekunder (MΩ)', v: x.isoPS !== '-' ? `${fmtN(x.isoPS)} MΩ` : '-', c: x.isoPS !== '-' ? '2 - Good' : '-' },
      { p: 'Kapasitansi (pF)', v: `${fmtN(x.cap)} pF`, c: '2 - Good' },
      { p: 'Tan Delta (%)', v: `${fmtN(x.td)}%`, c: Number(x.td) <= 0.5 ? '1 - Very Good' : '2 - Good' },
      { p: 'Pentanahan (Ω)', v: x.grd !== '-' ? `${fmtN(x.grd)} Ω` : '-', c: x.grd !== '-' ? '1 - Very Good' : '-' }
    ];

    const renderMiniTbl = rows => `
      <table style="width:100%;border-collapse:collapse;font-size:12px;margin-top:8px">
        <thead><tr style="background:#f8fafc;border-bottom:1px solid #e2e8f0">
          <th style="text-align:left;padding:6px 8px">Parameter Uji</th>
          <th style="text-align:left;padding:6px 8px">Hasil Pengujian</th>
          <th style="text-align:left;padding:6px 8px">Kondisi</th>
        </tr></thead>
        <tbody>
          ${rows.map(r => `<tr style="border-bottom:1px solid #f1f5f9">
            <td style="padding:6px 8px;font-weight:600;color:#0f172a">${esc(r.p)}</td>
            <td style="padding:6px 8px">${esc(r.v)}</td>
            <td style="padding:6px 8px">${ahiBadge(r.c)}</td>
          </tr>`).join('')}
        </tbody>
      </table>
    `;

    const hlOld = focusSide === 'old' ? 'box-shadow:0 0 0 2.5px #dc2626;' : '';
    const hlNew = focusSide === 'new' ? 'box-shadow:0 0 0 2.5px #16a34a;' : '';

    el('rwMBody').innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(360px,1fr));gap:14px">
        <div style="border:1px solid #fecaca;background:#fffbfb;border-radius:10px;padding:14px;${hlOld}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px">
            <strong style="color:#991b1b;font-size:13px">SEBELUM PENGGANTIAN (ASET LAMA)</strong>
            ${ahiBadge(x.ahiAwal)}
          </div>
          <div style="font-size:12px;color:#475569;margin-bottom:6px">${esc(x.asetLama)}</div>
          ${renderMiniTbl(oldRows)}
        </div>
        <div style="border:1px solid #bbf7d0;background:#f7fef9;border-radius:10px;padding:14px;${hlNew}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px">
            <strong style="color:#166534;font-size:13px">SESUDAH PENGGANTIAN (HASIL UJI BARU)</strong>
            ${ahiBadge(x.ahiBaru)}
          </div>
          <div style="font-size:12px;color:#0f172a;font-weight:600;margin-bottom:6px">${esc(x.asetBaru)}</div>
          ${renderMiniTbl(newRows)}
        </div>
      </div>
      <div class="modal-rec" style="margin-top:14px">
        <div><strong>Pelaksana:</strong> ${esc(x.pelaksana)}</div>
        <div style="margin-top:4px"><strong>Sumber Laporan Pengujian:</strong> ${esc(x.sumber)}</div>
      </div>
    `;
    el('rwDetailModal').classList.remove('hidden');
  }
  window.openRwDetail = openRwDetail;

  function fmtN(v) {
    if (v === null || v === undefined || v === '' || v === '-') return '-';
    const n = Number(v);
    if (!Number.isFinite(n)) return esc(v);
    return Math.abs(n) >= 1000 ? n.toLocaleString('id-ID') : String(n).replace('.', ',');
  }

  let inited = false;
  let curYear = '', curMtu = '', curUltg = '', curGi = '', curBay = '', curStatus = '', curSearch = '', curCritOnly = false;

  function populateDropdowns() {
    const all = (window.MTU_RIWAYAT_PENGGANTIAN && window.MTU_RIWAYAT_PENGGANTIAN.items) || [];
    const years = [...new Set(all.map(x => String(x.tanggal || '').slice(0, 4)).filter(y => /^\d{4}$/.test(y)))].sort().reverse();
    if (el('rwYear')) {
      el('rwYear').innerHTML = '<option value="">Semua Tahun</option>' + years.map(y => `<option value="${y}">${y}</option>`).join('');
      el('rwYear').value = curYear;
    }
    const ultgs = [...new Set(all.map(x => x.ultg).filter(Boolean))].sort();
    if (el('rwUltg')) {
      el('rwUltg').innerHTML = '<option value="">Semua ULTG</option>' + ultgs.map(u => `<option value="${esc(u)}">${esc(u)}</option>`).join('');
      el('rwUltg').value = curUltg;
    }
    updateGiDropdown();
  }

  function updateGiDropdown() {
    const all = (window.MTU_RIWAYAT_PENGGANTIAN && window.MTU_RIWAYAT_PENGGANTIAN.items) || [];
    const gis = [...new Set(all.filter(x => !curUltg || x.ultg === curUltg).map(x => x.gi).filter(Boolean))].sort();
    if (curGi && !gis.includes(curGi)) curGi = '';
    if (el('rwGi')) {
      el('rwGi').innerHTML = '<option value="">Semua GI</option>' + gis.map(g => `<option value="${esc(g)}">${esc(g)}</option>`).join('');
      el('rwGi').value = curGi;
    }
    updateBayDropdown();
  }

  function updateBayDropdown() {
    const all = (window.MTU_RIWAYAT_PENGGANTIAN && window.MTU_RIWAYAT_PENGGANTIAN.items) || [];
    const bays = [...new Set(all.filter(x => (!curUltg || x.ultg === curUltg) && (!curGi || x.gi === curGi)).map(x => x.bay).filter(Boolean))].sort();
    if (curBay && !bays.includes(curBay)) curBay = '';
    if (el('rwBay')) {
      el('rwBay').innerHTML = '<option value="">Semua Bay</option>' + bays.map(b => `<option value="${esc(b)}">${esc(b)}</option>`).join('');
      el('rwBay').value = curBay;
    }
  }

  function getFiltered() {
    const items = (window.MTU_RIWAYAT_PENGGANTIAN && window.MTU_RIWAYAT_PENGGANTIAN.items) || [];
    return items.filter(x => {
      if (curYear && !String(x.tanggal || '').startsWith(curYear)) return false;
      if (curMtu && x.mtu !== curMtu) return false;
      if (curUltg && x.ultg !== curUltg) return false;
      if (curGi && x.gi !== curGi) return false;
      if (curBay && x.bay !== curBay) return false;
      if (curStatus && x.status !== curStatus) return false;
      if (curCritOnly && x.ahiAwal !== '5 - Critical') return false;
      if (curSearch) {
        const hay = `${x.tanggal} ${x.waktu} ${x.ultg} ${x.gi} ${x.bay} ${x.asetLama} ${x.asetBaru} ${x.pelaksana} ${x.sumber}`.toLowerCase();
        if (!hay.includes(curSearch)) return false;
      }
      return true;
    });
  }

  function highlightActiveKpi() {
    const grid = el('rwKpiGrid');
    if (!grid) return;
    grid.querySelectorAll('.rw-kpi').forEach(c => {
      const f = c.dataset.rwFilter;
      const active =
        (f === 'all' && !curStatus && !curCritOnly) ||
        (f === 'CRITICAL' && curCritOnly) ||
        (f !== 'all' && f !== 'CRITICAL' && curStatus === f && !curCritOnly);
      c.style.boxShadow = active ? '0 0 0 2.5px #00a2b9, 0 6px 16px rgba(15,41,66,0.12)' : '';
      c.style.transform = active ? 'translateY(-2px)' : '';
    });
  }

  const MTU_ORDER = ['TRAFO', 'PMT', 'CT', 'CVT-PT', 'PMS', 'LA'];
  const MTU_COLORS = {
    'TRAFO':  { bg: '#eef2ff', fg: '#3730a3', bd: '#c7d2fe', label: 'TRAFO / IBT / REAKTOR' },
    'PMT':    { bg: '#fff7ed', fg: '#9a3412', bd: '#fed7aa', label: 'PMT (Circuit Breaker)' },
    'CT':     { bg: '#eff6ff', fg: '#1e40af', bd: '#bfdbfe', label: 'CT (Current Transformer)' },
    'CVT-PT': { bg: '#ecfeff', fg: '#155e75', bd: '#a5f3fc', label: 'CVT / PT' },
    'PMS':    { bg: '#fefce8', fg: '#854d0e', bd: '#fef08a', label: 'PMS (Disconnecting Switch)' },
    'LA':     { bg: '#faf5ff', fg: '#6b21a8', bd: '#e9d5ff', label: 'LA (Lightning Arrester)' }
  };

  function renderMtuStrip(all) {
    const strip = el('rwMtuStrip');
    if (!strip) return;
    const base = all.filter(x => {
      if (curYear && !String(x.tanggal || '').startsWith(curYear)) return false;
      if (curUltg && x.ultg !== curUltg) return false;
      if (curGi && x.gi !== curGi) return false;
      if (curBay && x.bay !== curBay) return false;
      return true;
    });
    const mkBtn = (val, label, count) => {
      const act = curMtu === val;
      const bg = act ? '#00a2b9' : '#f8fafc';
      const fg = act ? '#ffffff' : '#1e293b';
      const bd = act ? '#00a2b9' : '#cbd5e1';
      const bBg = act ? 'rgba(255,255,255,0.25)' : '#e2e8f0';
      const bFg = act ? '#ffffff' : '#334155';
      return `<button type="button" class="rw-mtu-chip" data-mtu="${val}" style="cursor:pointer;display:inline-flex;align-items:center;gap:6px;padding:5px 11px;border-radius:999px;font-size:12px;font-weight:700;background:${bg};color:${fg};border:1px solid ${bd}">${label} <span style="background:${bBg};color:${bFg};padding:1px 7px;border-radius:999px;font-size:11px">${count}</span></button>`;
    };
    strip.innerHTML = '<span style="font-size:12px;font-weight:700;color:#334155;margin-right:2px">Kelompok Jenis MTU:</span>' +
      mkBtn('', 'Semua MTU (Terkelompok)', base.length) +
      MTU_ORDER.map(m => mkBtn(m, m, base.filter(x => x.mtu === m).length)).join('');
    strip.querySelectorAll('.rw-mtu-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        curMtu = btn.dataset.mtu;
        if (el('rwMtu')) el('rwMtu').value = curMtu;
        render();
      });
    });
  }

  function renderYearStrip(all) {
    const strip = el('rwYearStrip');
    if (!strip) return;
    const base = all.filter(x => {
      if (curMtu && x.mtu !== curMtu) return false;
      if (curUltg && x.ultg !== curUltg) return false;
      if (curGi && x.gi !== curGi) return false;
      if (curBay && x.bay !== curBay) return false;
      return true;
    });
    const yrMap = {};
    base.forEach(x => {
      const y = String(x.tanggal || '').slice(0, 4);
      if (/^\d{4}$/.test(y)) yrMap[y] = (yrMap[y] || 0) + 1;
    });
    const years = Object.keys(yrMap).sort().reverse();
    const mkBtn = (val, label, count) => {
      const act = curYear === val;
      const bg = act ? '#0f2942' : '#f8fafc';
      const fg = act ? '#ffffff' : '#1e293b';
      const bd = act ? '#0f2942' : '#cbd5e1';
      const badgeBg = act ? 'rgba(255,255,255,0.22)' : '#e2e8f0';
      const badgeFg = act ? '#ffffff' : '#334155';
      return `<button type="button" class="rw-yr-chip" data-yr="${val}" style="cursor:pointer;display:inline-flex;align-items:center;gap:6px;padding:5px 11px;border-radius:999px;font-size:12px;font-weight:700;background:${bg};color:${fg};border:1px solid ${bd}">${label} <span style="background:${badgeBg};color:${badgeFg};padding:1px 7px;border-radius:999px;font-size:11px">${count}</span></button>`;
    };
    strip.innerHTML = '<span style="font-size:12px;font-weight:700;color:#334155;margin-right:2px">Tahun Penggantian:</span>' +
      mkBtn('', 'Semua Tahun', base.length) +
      years.map(y => mkBtn(y, y, yrMap[y])).join('');
    strip.querySelectorAll('.rw-yr-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        curYear = btn.dataset.yr;
        if (el('rwYear')) el('rwYear').value = curYear;
        render();
      });
    });
  }

  function render() {
    const all = (window.MTU_RIWAYAT_PENGGANTIAN && window.MTU_RIWAYAT_PENGGANTIAN.items) || [];
    renderMtuStrip(all);
    renderYearStrip(all);
    const list = getFiltered();
    const kpiBase = all.filter(x => {
      if (curYear && !String(x.tanggal || '').startsWith(curYear)) return false;
      if (curMtu && x.mtu !== curMtu) return false;
      if (curUltg && x.ultg !== curUltg) return false;
      if (curGi && x.gi !== curGi) return false;
      if (curBay && x.bay !== curBay) return false;
      return true;
    });
    const selesai = kpiBase.filter(x => /SELESAI/i.test(x.status)).length;
    const siap = kpiBase.length - selesai;
    const fromCrit = kpiBase.filter(x => x.ahiAwal === '5 - Critical').length;

    if (el('rwKpiTotal')) el('rwKpiTotal').textContent = kpiBase.length;
    if (el('rwKpiSelesai')) el('rwKpiSelesai').textContent = selesai;
    if (el('rwKpiSiap')) el('rwKpiSiap').textContent = siap;
    if (el('rwKpiCrit')) el('rwKpiCrit').textContent = fromCrit;
    if (el('rwRowCount')) el('rwRowCount').textContent = `Menampilkan ${list.length} dari ${all.length} unit${curYear ? ' (Tahun ' + curYear + ')' : ''}`;
    highlightActiveKpi();

    const thead = el('rwThead');
    const mtuColDefs = {
      'TRAFO': [
        { h: 'Iso P-G (MΩ)', fn: x => fmtN(x.isoPG) },
        { h: 'PI Min', fn: x => fmtN(x.piTrafo) },
        { h: 'TD Belitan / Bush (%)', fn: x => `${fmtN(x.td)} / ${fmtN(x.tdBushing)}` },
        { h: 'BDV (kV)', fn: x => fmtN(x.bdv) },
        { h: 'Air (ppm)', fn: x => fmtN(x.moisture) },
        { h: 'RDC Dev (%)', fn: x => fmtN(x.rdcDev) }
      ],
      'PMT': [
        { h: 'Iso P-G (MΩ)', fn: x => fmtN(x.isoPG) },
        { h: 'Kontak (μΩ)', fn: x => fmtN(x.kontak) },
        { h: 'Open (ms)', fn: x => fmtN(x.openMs) },
        { h: 'Close (ms)', fn: x => fmtN(x.closeMs) },
        { h: 'Δt (ms)', fn: x => fmtN(x.deltaT) },
        { h: 'SF6 / Grd', fn: x => x.pmsMotor !== '-' ? esc(x.pmsMotor) : fmtN(x.grd) }
      ],
      'PMS': [
        { h: 'Iso P-G (MΩ)', fn: x => fmtN(x.isoPG) },
        { h: 'Kontak (μΩ)', fn: x => fmtN(x.kontak) },
        { h: 'Waktu / Motor', fn: x => esc(x.pmsMotor || '-') },
        { h: 'Grd (Ω)', fn: x => fmtN(x.grd) }
      ],
      'LA': [
        { h: 'Iso Atas-G (MΩ)', fn: x => fmtN(x.isoPG) },
        { h: 'Iso Atas-Bawah (MΩ)', fn: x => fmtN(x.isoPS) },
        { h: 'LCM / Counter LA', fn: x => esc(x.laLcm || '-') },
        { h: 'Grd (Ω)', fn: x => fmtN(x.grd) }
      ],
      'CT': [
        { h: 'Err Rasio 1/2 (%)', fn: x => `${fmtN(x.err1)} / ${fmtN(x.err2)}` },
        { h: 'Iso P-G (MΩ)', fn: x => fmtN(x.isoPG) },
        { h: 'Iso P-S (MΩ)', fn: x => fmtN(x.isoPS) },
        { h: 'Cap (pF)', fn: x => fmtN(x.cap) },
        { h: 'Tan Delta (%)', fn: x => x.td !== '-' ? `<strong>${fmtN(x.td)}%</strong>` : '-' },
        { h: 'Grd (Ω)', fn: x => fmtN(x.grd) }
      ],
      'CVT-PT': [
        { h: 'Err Rasio 1/2 (%)', fn: x => `${fmtN(x.err1)} / ${fmtN(x.err2)}` },
        { h: 'Iso P-G (MΩ)', fn: x => fmtN(x.isoPG) },
        { h: 'Iso P-S (MΩ)', fn: x => fmtN(x.isoPS) },
        { h: 'Cap (pF)', fn: x => fmtN(x.cap) },
        { h: 'Tan Delta (%)', fn: x => x.td !== '-' ? `<strong>${fmtN(x.td)}%</strong>` : '-' },
        { h: 'Grd (Ω)', fn: x => fmtN(x.grd) }
      ]
    };

    function renderAllMtuSummaryCell(x) {
      const chips = [];
      const add = (lbl, val) => {
        if (val !== undefined && val !== null && val !== '' && val !== '-') {
          chips.push(`<span style="display:inline-block;margin:1px 3px 1px 0;padding:1px 6px;border-radius:6px;font-size:11px;background:#f8fafc;color:#1e293b;border:1px solid #e2e8f0"><strong>${lbl}:</strong> ${val}</span>`);
        }
      };
      if (x.isoPG !== '-') add('Iso P-G', fmtN(x.isoPG) + ' MΩ');
      if (x.isoPS !== '-') add(x.mtu === 'LA' ? 'Atas-Bawah' : 'Iso P-S', fmtN(x.isoPS) + ' MΩ');
      if (x.mtu === 'TRAFO') {
        if (x.piTrafo !== '-') add('PI', fmtN(x.piTrafo));
        if (x.bdv !== '-') add('BDV', fmtN(x.bdv) + ' kV');
        if (x.td !== '-') add('TD Bel', fmtN(x.td) + '%');
        if (x.tdBushing !== '-') add('TD Bush', fmtN(x.tdBushing) + '%');
        if (x.moisture !== '-') add('Air', fmtN(x.moisture) + ' ppm');
        if (x.rdcDev !== '-') add('RDC', fmtN(x.rdcDev) + '%');
      } else if (x.mtu === 'PMT') {
        if (x.kontak !== '-') add('Kontak', fmtN(x.kontak) + ' μΩ');
        if (x.openMs !== '-') add('Open', fmtN(x.openMs) + ' ms');
        if (x.closeMs !== '-') add('Close', fmtN(x.closeMs) + ' ms');
        if (x.deltaT !== '-') add('Δt', fmtN(x.deltaT) + ' ms');
      } else if (x.mtu === 'PMS') {
        if (x.kontak !== '-') add('Kontak', fmtN(x.kontak) + ' μΩ');
        if (x.pmsMotor !== '-') add('Motor', esc(x.pmsMotor));
      } else if (x.mtu === 'LA') {
        if (x.laLcm !== '-') add('LA', esc(x.laLcm));
      } else {
        if (x.err1 !== '-' || x.err2 !== '-') add('Rasio', `${fmtN(x.err1)}/${fmtN(x.err2)}%`);
        if (x.cap !== '-') add('Cap', fmtN(x.cap) + ' pF');
        if (x.td !== '-') add('Tanδ', fmtN(x.td) + '%');
      }
      if (x.grd !== '-') add('Grd', fmtN(x.grd) + ' Ω');
      return chips.length ? chips.join('') : '<span style="color:#94a3b8;font-size:11px">Arsip PDF Scan</span>';
    }

    const dynCols = curMtu && mtuColDefs[curMtu] ? mtuColDefs[curMtu] : null;
    if (thead) {
      const dynHdrs = dynCols
        ? dynCols.map(c => `<th>${c.h}</th>`).join('')
        : '<th style="min-width:260px">Hasil Uji Komisioning (Sesuai Jenis MTU)</th>';
      thead.innerHTML = `<tr>
        <th style="width:36px">#</th>
        <th>Tanggal</th>
        <th>Waktu Pelaksanaan</th>
        <th>MTU</th>
        <th>Gardu Induk &amp; Bay</th>
        <th>Fasa</th>
        <th>Aset Lama &rarr; Kondisi Awal</th>
        <th>Aset Baru (Merk / Tipe / S/N)</th>
        ${dynHdrs}
        <th>Kondisi Baru</th>
        <th>Status, Pelaksana &amp; Sumber</th>
      </tr>`;
    }
    const totalColSpan = 10 + (dynCols ? dynCols.length : 1);

    const tbody = el('rwTbody');
    if (!tbody) return;

    const renderRow = (x, globalIdx, localNo) => {
      const stStyle = /SELESAI/i.test(x.status)
        ? 'background:#dcfce7;color:#15803d;border:1px solid #bbf7d0'
        : 'background:#e0f2fe;color:#0369a1;border:1px solid #bae6fd';
      const dynCells = dynCols
        ? dynCols.map(c => `<td style="text-align:right;white-space:nowrap">${c.fn(x)}</td>`).join('')
        : `<td style="white-space:normal">${renderAllMtuSummaryCell(x)}</td>`;
      return `
        <tr data-rw-idx="${globalIdx}" style="cursor:pointer" title="Klik baris atau badge kondisi untuk melihat perbandingan hasil uji">
          <td>${localNo}</td>
          <td style="white-space:nowrap"><strong>${esc(x.tanggal)}</strong></td>
          <td style="white-space:nowrap;font-size:12px">${esc(x.waktu)}</td>
          <td><span class="pill pill-u">${esc(x.mtu)}</span></td>
          <td><div style="font-size:10.5px;color:#0284c7;font-weight:700">${esc(x.ultg)}</div><strong>${esc(x.gi)}</strong><div style="font-size:11.5px;color:#475569">${esc(x.bay)}</div></td>
          <td><strong>${esc(x.ph)}</strong></td>
          <td style="font-size:11.5px"><div>${esc(x.asetLama)}</div><div style="margin-top:3px">${ahiBadge(x.ahiAwal, true, 'old')}</div></td>
          <td style="font-size:12px"><strong>${esc(x.asetBaru)}</strong></td>
          ${dynCells}
          <td>${ahiBadge(x.ahiBaru, true, 'new')}</td>
          <td style="font-size:11.5px">
            <span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:10.5px;font-weight:700;${stStyle}">${esc(x.status)}</span>
            <div style="margin-top:4px;color:#475569">${esc(x.pelaksana)}</div>
            <div style="font-size:10.5px;color:#64748b">${esc(x.sumber)}</div>
          </td>
        </tr>
      `;
    };

    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="${totalColSpan}" style="text-align:center;padding:24px;color:#64748b">Tidak ada data riwayat penggantian sesuai filter.</td></tr>`;
    } else if (!curMtu) {
      // Group rows by Jenis MTU with colored section headers!
      const parts = [];
      const order = [...MTU_ORDER, ...new Set(list.map(x => x.mtu).filter(m => !MTU_ORDER.includes(m)))];
      order.forEach(m => {
        const grp = [];
        list.forEach((x, gi) => { if (x.mtu === m) grp.push({ x, gi }); });
        if (!grp.length) return;
        const st = MTU_COLORS[m] || { bg: '#f1f5f9', fg: '#0f172a', bd: '#cbd5e1', label: m };
        parts.push(`
          <tr class="rw-group-hdr">
            <td colspan="${totalColSpan}" style="background:${st.bg};color:${st.fg};border-top:2px solid ${st.bd};border-bottom:1px solid ${st.bd};padding:8px 12px;font-weight:800;font-size:12.5px">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
                <span>&#9656; ${esc(st.label)} &mdash; <span style="background:#fff;padding:2px 8px;border-radius:999px;font-size:11.5px;border:1px solid ${st.bd}">${grp.length} unit</span></span>
                <button type="button" class="rw-focus-mtu" data-focus-mtu="${esc(m)}" style="cursor:pointer;background:#fff;color:${st.fg};border:1px solid ${st.bd};padding:3px 10px;border-radius:999px;font-size:11px;font-weight:700">Lihat Kolom Uji Khusus ${esc(m)} &rarr;</button>
              </div>
            </td>
          </tr>
        `);
        grp.forEach((item, localIdx) => parts.push(renderRow(item.x, item.gi, localIdx + 1)));
      });
      tbody.innerHTML = parts.join('');
    } else {
      tbody.innerHTML = list.map((x, idx) => renderRow(x, idx, idx + 1)).join('');
    }

    tbody.querySelectorAll('.rw-focus-mtu').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        curMtu = btn.dataset.focusMtu;
        if (el('rwMtu')) el('rwMtu').value = curMtu;
        render();
      });
    });

    tbody.querySelectorAll('tr[data-rw-idx]').forEach(tr => {
      const item = list[Number(tr.dataset.rwIdx)];
      if (!item) return;
      tr.addEventListener('click', e => {
        const btn = e.target.closest('.rw-open-detail');
        openRwDetail(item, btn ? btn.dataset.side : '');
      });
    });
  }

  function exportCsv() {
    const list = getFiltered();
    const hdr = [
      'No','Tanggal','Waktu Pelaksanaan','Jenis MTU','ULTG','GI','Bay','Fasa','Teg (kV)',
      'Aset Lama','Kondisi Awal','Aset Baru',
      'Isolasi P-G / Atas-G (MOhm)','Isolasi P-S / Atas-Bawah (MOhm)','Pentanahan (Ohm)',
      'Err Rasio 1 (%)','Err Rasio 2 (%)','Kapasitansi (pF)','Tan Delta (%)',
      'PI Min (Trafo)','Tan Delta Bushing (%)','BDV Minyak (kV)','Kadar Air (ppm)','RDC Max Dev (%)',
      'Tahanan Kontak (uOhm)','Waktu Buka / Open (ms)','Waktu Tutup / Close (ms)','Keserempakan dt (ms)','Waktu/Motor PMS / SF6',
      'Arus Bocor LCM / Counter LA',
      'Kondisi Baru','Status','Pelaksana','Sumber'
    ];
    const ce = v => `"${String(v ?? '').replace(/"/g,'""')}"`;
    const lines = [hdr.map(ce).join(',')];
    list.forEach((x, i) => {
      lines.push([
        i+1,x.tanggal,x.waktu,x.mtu,x.ultg,x.gi,x.bay,x.ph,x.kv,
        x.asetLama,x.ahiAwal,x.asetBaru,
        x.isoPG,x.isoPS,x.grd,
        x.err1,x.err2,x.cap,x.td,
        x.piTrafo,x.tdBushing,x.bdv,x.moisture,x.rdcDev,
        x.kontak,x.openMs,x.closeMs,x.deltaT,x.pmsMotor,
        x.laLcm,
        x.ahiBaru,x.status,x.pelaksana,x.sumber
      ].map(ce).join(','));
    });
    const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'RIWAYAT_PENGGANTIAN_MTU_UPT_PALEMBANG.csv';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function resetAllFilters() {
    curYear = ''; curMtu = ''; curUltg = ''; curGi = ''; curBay = ''; curStatus = ''; curSearch = ''; curCritOnly = false;
    if (el('rwYear')) el('rwYear').value = '';
    if (el('rwMtu')) el('rwMtu').value = '';
    if (el('rwUltg')) el('rwUltg').value = '';
    updateGiDropdown();
    if (el('rwStatus')) el('rwStatus').value = '';
    if (el('rwSearch')) el('rwSearch').value = '';
    render();
  }

  window.renderRiwayatView = function () {
    if (!inited) {
      inited = true;
      populateDropdowns();
      if (el('rwYear')) el('rwYear').addEventListener('change', e => { curYear = e.target.value; render(); });
      if (el('rwMtu')) el('rwMtu').addEventListener('change', e => { curMtu = e.target.value; render(); });
      if (el('rwUltg')) el('rwUltg').addEventListener('change', e => { curUltg = e.target.value; updateGiDropdown(); render(); });
      if (el('rwGi')) el('rwGi').addEventListener('change', e => { curGi = e.target.value; updateBayDropdown(); render(); });
      if (el('rwBay')) el('rwBay').addEventListener('change', e => { curBay = e.target.value; render(); });
      if (el('rwStatus')) el('rwStatus').addEventListener('change', e => { curStatus = e.target.value; curCritOnly = false; render(); });
      if (el('rwSearch')) el('rwSearch').addEventListener('input', e => { curSearch = e.target.value.trim().toLowerCase(); render(); });
      if (el('btnRwReset')) el('btnRwReset').addEventListener('click', resetAllFilters);
      if (el('btnRwExportCsv')) el('btnRwExportCsv').addEventListener('click', exportCsv);
      const grid = el('rwKpiGrid');
      if (grid) {
        grid.querySelectorAll('.rw-kpi').forEach(card => {
          card.addEventListener('click', () => {
            const f = card.dataset.rwFilter;
            if (f === 'all') {
              resetAllFilters();
              return;
            } else if (f === 'CRITICAL') {
              curCritOnly = !curCritOnly;
              curStatus = '';
              if (el('rwStatus')) el('rwStatus').value = '';
            } else {
              curCritOnly = false;
              curStatus = (curStatus === f) ? '' : f;
              if (el('rwStatus')) el('rwStatus').value = curStatus;
            }
            render();
            const tbl = el('rwTbody');
            if (tbl) tbl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          });
        });
      }
    } else {
      populateDropdowns();
    }
    render();
  };
})();
