(function () {
  const PDATA = window.PENYALURAN_2026_DATA;
  if (!PDATA) return;
  const JOBS = PDATA.jobs || [];
  const M_NAMES = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

  const pState = { thn: '', bln: '', tglStart: '', tglEnd: '', area: '', jenis: '', status: '', onlyDev: false, devPick: '', page: 1, devPage: 1, pageSize: 50 };
  const MON_MAP = { jan:1, feb:2, mar:3, apr:4, mei:5, may:5, jun:6, jul:7, agu:8, agt:8, aug:8, sep:9, okt:10, oct:10, nov:11, des:12, dec:12 };
  function parseIsoDate(s) {
    if (!s) return '';
    const str = String(s).trim();
    let m = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return `${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`;
    m = str.match(/^(\d{1,2})[-\/\s]+([A-Za-z]+)[-\/\s]+(\d{4})/);
    if (m) {
      const mo = MON_MAP[m[2].toLowerCase().slice(0,3)];
      if (mo) return `${m[3]}-${String(mo).padStart(2,'0')}-${m[1].padStart(2,'0')}`;
    }
    m = str.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})/);
    if (m) return `${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`;
    return '';
  }
  function fmtIsoDisp(iso) {
    if (!iso) return '-';
    const p = iso.split('-');
    return p.length === 3 ? `${p[2]}-${M_NAMES[Number(p[1])] || p[1]}-${p[0]}` : iso;
  }
  JOBS.forEach(j => {
    j._isoDate = parseIsoDate(j.realKel) || parseIsoDate(j.renKel) || parseIsoDate(j.realMas) || parseIsoDate(j.renMas);
    j._tglDisp = fmtIsoDisp(j._isoDate);
  });
  const pCharts = {};
  const el = id => document.getElementById(id);

  function esc(s) { return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
  function fmt(v, d = 1) { return (v === null || v === undefined || v === '') ? '-' : Number(v).toLocaleString('id-ID', { maximumFractionDigits: d }); }
  function mkChart(id, cfg) {
    if (pCharts[id]) pCharts[id].destroy();
    const ctx = el(id);
    if (!ctx) return;
    pCharts[id] = new Chart(ctx, cfg);
  }
  function statusPill(st) {
    let cls = 'p-na';
    if (st === 'Terealisasi Tepat Waktu') cls = 'p-good';
    else if (st === 'Terealisasi (Deviasi Jadwal)') cls = 'p-fair';
    else if (st === 'Durasi > Rencana') cls = 'p-poor';
    else if (st === 'Reschedule / Ditunda') cls = 'p-fair';
    else if (st === 'Belum Realisasi' || st === 'Batal') cls = 'p-crit';
    else if (st === 'Terjadwal (Mendatang)') cls = 'p-blue';
    return `<span class="pill ${cls}">${esc(st)}</span>`;
  }
  function jenisPill(j) {
    const cls = j === 'FO' ? 'p-crit' : j === 'PO' ? 'p-blue' : j === 'MO' ? 'p-good' : 'p-na';
    return `<span class="pill ${cls}">${esc(j)}</span>`;
  }

  function getGlobalFilters() {
    return {
      ultg: el('fUltg') ? el('fUltg').value : '',
      gi: el('fGi') ? el('fGi').value : '',
      bay: el('fBay') ? el('fBay').value.trim().toLowerCase() : '',
      q: el('fSearch') ? el('fSearch').value.trim().toLowerCase() : ''
    };
  }
  function giMatch(jobLok, filterGi) {
    if (!filterGi) return true;
    const a = String(jobLok || '').toUpperCase();
    const b = String(filterGi || '').toUpperCase().replace(/^GI[ST]?(ET)?\s+/, '').trim();
    if (a.includes(b)) return true;
    // Match 5-letter abbreviations
    const abbr = {
      'KERAMASAN': 'KRSAN', 'BUNGARAN': 'BGRAN', 'SUNGAI KEDUKAN': 'SKDKN', 'NEW JAKABARING': 'NRING',
      'KAYU AGUNG': 'KYAGN', 'BUKIT SIGUNTANG': 'BKSGT', 'SEDUDUK PUTIH': 'SDPTH', 'BOOMBARU': 'BMBRU',
      'TALANG RATU': 'TLRTU', 'SUNGAI JUARO': 'SJARO', 'MARIANA': 'MRNA', 'BORANG': 'BRANG',
      'TALANG KELAPA': 'TLKLP', 'GANDUS': 'GNDS', 'KENTEN': 'KNTN', 'TANJUNG API-API': 'TJAPI',
      'KOTA BARAT': 'KOBAR', 'KOTA TIMUR': 'KOTIM', 'BETUNG': 'BTUNG', 'SEKAYU': 'SKYU',
      'SUNGAI LILIN': 'SULIN', 'PANGKALPINANG': 'PKP', 'SUNGAILIAT': 'SLIAT', 'AIR ANYIR': 'AANYIR',
      'MENTOK': 'MNTOK'
    };
    return abbr[b] ? a.includes(abbr[b]) : false;
  }

  function filterJobs(onlyDeviasi = false) {
    const gf = getGlobalFilters();
    return JOBS.filter(j => {
      if ((onlyDeviasi || pState.onlyDev) && !j.isDeviasi) return false;
      if (gf.ultg && j.ultg.toUpperCase() !== gf.ultg.toUpperCase()) return false;
      if (gf.gi && !giMatch(j.lok, gf.gi)) return false;
      if (gf.bay && !String(j.bay || '').toLowerCase().includes(gf.bay)) return false;
      if (pState.thn && (!j._isoDate || !j._isoDate.startsWith(pState.thn))) return false;
      if (pState.bln && String(j.bln) !== pState.bln) return false;
      if (pState.tglStart && (!j._isoDate || j._isoDate < pState.tglStart)) return false;
      if (pState.tglEnd && (!j._isoDate || j._isoDate > pState.tglEnd)) return false;
      if (pState.area && j.area !== pState.area) return false;
      if (pState.jenis && j.jenis !== pState.jenis) return false;
      if (!onlyDeviasi && pState.status && j.status !== pState.status) return false;
      if (onlyDeviasi && pState.devPick) {
        if (pState.devPick === 'reschedule' && j.status !== 'Reschedule / Ditunda') return false;
        if (pState.devPick === 'belum' && j.status !== 'Belum Realisasi') return false;
        if (pState.devPick === 'overdur' && j.status !== 'Durasi > Rencana') return false;
        if (pState.devPick === 'batal' && j.status !== 'Batal') return false;
        if (pState.devPick === 'devjadwal' && j.status !== 'Terealisasi (Deviasi Jadwal)') return false;
      }
      if (gf.q) {
        const hay = `${j.ultg} ${j.area} ${j.lok} ${j.bay} ${j.uraian} ${j.detail} ${j.jenis} ${j.status} ${j.alasan} ${j.pelaksana} ${j.wo}`.toLowerCase();
        if (!hay.includes(gf.q)) return false;
      }
      return true;
    });
  }

  function initPenyaluranControls() {
    if (el('bPenyaluran')) el('bPenyaluran').textContent = JOBS.length.toLocaleString('id-ID');
    if (el('bDeviasi')) el('bDeviasi').textContent = JOBS.filter(j => j.isDeviasi).length.toLocaleString('id-ID');

    const areaSel = el('pArea');
    if (areaSel) {
      const areas = [...new Set(JOBS.map(j => j.area).filter(Boolean))].sort();
      areaSel.innerHTML = '<option value="">Semua Bidang</option>' + areas.map(a => `<option value="${esc(a)}">${esc(a)}</option>`).join('');
      areaSel.addEventListener('change', e => { pState.area = e.target.value; pState.page = 1; pState.devPage = 1; renderPenyaluran(); renderDeviasi(); });
    }
    if (el('pThn')) el('pThn').addEventListener('change', e => { pState.thn = e.target.value; pState.page = 1; pState.devPage = 1; renderPenyaluran(); renderDeviasi(); });
    if (el('pBln')) el('pBln').addEventListener('change', e => { pState.bln = e.target.value; pState.page = 1; pState.devPage = 1; renderPenyaluran(); renderDeviasi(); });
    if (el('pTglStart')) el('pTglStart').addEventListener('change', e => { pState.tglStart = e.target.value; pState.page = 1; pState.devPage = 1; renderPenyaluran(); renderDeviasi(); });
    if (el('pTglEnd')) el('pTglEnd').addEventListener('change', e => { pState.tglEnd = e.target.value; pState.page = 1; pState.devPage = 1; renderPenyaluran(); renderDeviasi(); });
    if (el('pJenis')) el('pJenis').addEventListener('change', e => { pState.jenis = e.target.value; pState.page = 1; pState.devPage = 1; renderPenyaluran(); renderDeviasi(); });
    if (el('pStatus')) el('pStatus').addEventListener('change', e => { pState.status = e.target.value; pState.page = 1; renderPenyaluran(); });

    document.querySelectorAll('#view-penyaluran .kpi-card[data-p-pick]').forEach(c => {
      c.addEventListener('click', () => {
        const k = c.dataset.pPick;
        if (k === 'ALL') { pState.jenis = ''; pState.status = ''; pState.onlyDev = false; }
        else if (k === 'PO' || k === 'MO' || k === 'FO') { pState.jenis = (pState.jenis === k) ? '' : k; }
        else if (k === 'REAL') { pState.onlyDev = false; pState.status = (pState.status === 'Terealisasi Tepat Waktu') ? '' : 'Terealisasi Tepat Waktu'; }
        else if (k === 'DEV') { pState.status = ''; pState.onlyDev = !pState.onlyDev; }
        if (el('pJenis')) el('pJenis').value = pState.jenis;
        if (el('pStatus')) el('pStatus').value = pState.status;
        pState.page = 1;
        renderPenyaluran();
      });
    });

    document.querySelectorAll('#view-deviasi .kpi-card[data-dev-pick]').forEach(c => {
      c.addEventListener('click', () => {
        const k = c.dataset.devPick;
        pState.devPick = (k && pState.devPick === k) ? '' : k;
        pState.devPage = 1;
        renderDeviasi();
      });
    });

    if (el('pPrev')) el('pPrev').addEventListener('click', () => { if (pState.page > 1) { pState.page--; renderPenyaluran(); } });
    if (el('pNext')) el('pNext').addEventListener('click', () => { pState.page++; renderPenyaluran(); });
    if (el('dPrev')) el('dPrev').addEventListener('click', () => { if (pState.devPage > 1) { pState.devPage--; renderDeviasi(); } });
    if (el('dNext')) el('dNext').addEventListener('click', () => { pState.devPage++; renderDeviasi(); });
  }

  function openJobModal(j) {
    const modal = el('trafoModal');
    if (!modal) return;
    modal.classList.remove('hidden');
    const mc = modal.querySelector('.modal-charts');
    if (mc) mc.style.display = 'none';
    el('mTitle').textContent = `${j.lok || '-'} — ${j.bay || 'Umum'} (${j.area})`;
    el('mSub').textContent = `${j.ultg} • Bulan ${M_NAMES[j.bln] || j.bln} 2026 • Pelaksana: ${j.pelaksana || '-'} • WO: ${j.wo || '-'}`;
    el('mBadges').innerHTML = [
      statusPill(j.status),
      jenisPill(j.jenis),
      `<span class="pill p-na">${esc(j.cf === 'F' ? 'F - Tidak Terencana' : 'K - Terencana')}</span>`,
      `<span class="pill p-blue">${esc(j.sifat)}</span>`,
      j.risk ? `<span class="pill p-poor">Risk: ${esc(j.risk)}</span>` : '',
      `<a href="${esc(PDATA.meta.sheetUrl)}" target="_blank" class="pill p-blue" style="text-decoration:none">Buka Sheet UPT PLM ↗</a>`
    ].filter(Boolean).join(' ');

    el('mTableWrap').innerHTML = `
      <table class="data-table">
        <thead><tr><th>Atribut Pekerjaan</th><th>Detail / Nilai</th></tr></thead>
        <tbody>
          <tr><td class="left"><strong>Uraian Pekerjaan</strong></td><td class="left" style="white-space:normal">${esc(j.uraian || '-')}</td></tr>
          <tr><td class="left"><strong>Detail Peralatan &amp; Komponen</strong></td><td class="left" style="white-space:normal">${esc(j.detail || '-')} ${j.komp ? '(' + esc(j.komp) + ')' : ''}</td></tr>
          <tr><td class="left"><strong>Jadwal Rencana (Keluar → Masuk)</strong></td><td class="left">${esc(j.renKel || '-')} → ${esc(j.renMas || '-')} (<strong>${j.renDur !== null ? fmt(j.renDur, 2) + ' jam' : '-'}</strong>)</td></tr>
          <tr><td class="left"><strong>Realisasi Aktual (Keluar → Masuk)</strong></td><td class="left">${esc(j.realKel || '-')} → ${esc(j.realMas || '-')} (<strong>${j.realDur !== null ? fmt(j.realDur, 2) + ' jam' : '-'}</strong>)</td></tr>
          <tr><td class="left"><strong>Selisih Durasi (Realisasi − Rencana)</strong></td><td class="left"><strong style="color:${(j.durDiff||0) > 0.5 ? '#dc2626' : '#16a34a'}">${j.durDiff !== null ? (j.durDiff > 0 ? '+' : '') + fmt(j.durDiff, 2) + ' jam' : '-'}</strong></td></tr>
          <tr><td class="left"><strong>Kategori &amp; Alasan Deviasi</strong></td><td class="left" style="white-space:normal"><strong>${esc(j.devCat)}</strong>${j.alasan ? ' — ' + esc(j.alasan) : ''}</td></tr>
          <tr><td class="left"><strong>Keterangan Tambahan</strong></td><td class="left" style="white-space:normal">${esc(j.ket || '-')}</td></tr>
        </tbody>
      </table>`;
  }

  // ==================== TAB: PEKERJAAN PENYALURAN 2026 ====================
  function renderPenyaluran() {
    if (!el('view-penyaluran') || !el('view-penyaluran').classList.contains('active')) return;
    const list = filterJobs(false);
    const realList = list.filter(j => j.status.startsWith('Terealisasi') || j.status === 'Durasi > Rencana');
    const realPct = list.length ? ((realList.length / list.length) * 100).toFixed(1) : '0';
    const poCnt = list.filter(j => j.jenis === 'PO').length;
    const moCnt = list.filter(j => j.jenis === 'MO').length;
    const foCnt = list.filter(j => j.jenis === 'FO').length;
    const devCnt = list.filter(j => j.isDeviasi).length;
    const padamJam = list.filter(j => j.sifatCode === '1' || j.sifatCode === '2' || j.sifatCode === '3' || j.sifatCode === '4')
      .reduce((s, j) => s + (j.realDur ?? j.renDur ?? 0), 0);

    const reschCnt = list.filter(j => j.status === 'Reschedule / Ditunda' || j.status === 'Belum Realisasi').length;
    const batalCnt = list.filter(j => j.status === 'Batal').length;
    el('kPenTotal').textContent = fmt(list.length, 0);
    el('kPenReal').textContent = `${fmt(realList.length, 0)} (${realPct}%)`;
    el('kPenPo').textContent = fmt(poCnt, 0);
    el('kPenMo').textContent = fmt(moCnt, 0);
    el('kPenFo').textContent = fmt(foCnt, 0);
    if (el('kPenDev')) el('kPenDev').textContent = fmt(devCnt, 0);
    el('kPenDevSub').textContent = `Tunda ${fmt(reschCnt, 0)} • Batal ${fmt(batalCnt, 0)} (klik filter)`;
    el('kPenPadam').textContent = fmt(padamJam, 0) + ' jam';

    document.querySelectorAll('#view-penyaluran .kpi-card[data-p-pick]').forEach(c => {
      const k = c.dataset.pPick;
      const act = (k === 'PO' || k === 'MO' || k === 'FO') ? (pState.jenis === k)
        : (k === 'REAL' && pState.status === 'Terealisasi Tepat Waktu')
        || (k === 'DEV' && pState.onlyDev);
      c.classList.toggle('active', act);
    });

    // Chart 1: Rencana vs Realisasi per Bulan
    const mIds = [1,2,3,4,5,6,7,8,9,10,11,12];
    mkChart('chPenMonth', {
      type: 'bar',
      data: {
        labels: mIds.map(m => M_NAMES[m]),
        datasets: [
          { label: 'Terealisasi', data: mIds.map(m => list.filter(j => j.bln === m && (j.status.startsWith('Terealisasi') || j.status === 'Durasi > Rencana')).length), backgroundColor: '#16a34a' },
          { label: 'Reschedule / Belum / Batal', data: mIds.map(m => list.filter(j => j.bln === m && (j.status === 'Reschedule / Ditunda' || j.status === 'Belum Realisasi' || j.status === 'Batal')).length), backgroundColor: '#f97316' },
          { label: 'Terjadwal Mendatang', data: mIds.map(m => list.filter(j => j.bln === m && j.status === 'Terjadwal (Mendatang)').length), backgroundColor: '#3b82f6' }
        ]
      },
      options: { responsive: true, maintainAspectRatio: false, scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true } } }
    });

    // Chart 2: Per Bidang / Area
    const areaMap = {};
    list.forEach(j => { areaMap[j.area] = (areaMap[j.area] || 0) + 1; });
    const topAreas = Object.entries(areaMap).sort((a, b) => b[1] - a[1]).slice(0, 8);
    mkChart('chPenArea', {
      type: 'bar',
      data: {
        labels: topAreas.map(x => x[0]),
        datasets: [{ label: 'Jumlah Pekerjaan', data: topAreas.map(x => x[1]), backgroundColor: '#00a2b9', borderRadius: 6 }]
      },
      options: { responsive: true, maintainAspectRatio: false, indexAxis: 'y', scales: { x: { beginAtZero: true } }, plugins: { legend: { display: false } } }
    });

    // Chart 3: Rasio PO / MO / FO
    mkChart('chPenJenis', {
      type: 'doughnut',
      data: {
        labels: ['MO (ROB/ROM/ROH)', 'PO (ROT)', 'FO (Emergency)', 'Lainnya'],
        datasets: [{ data: [moCnt, poCnt, foCnt, list.length - moCnt - poCnt - foCnt], backgroundColor: ['#16a34a', '#2563eb', '#dc2626', '#cbd5e1'] }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'right' } } }
    });

    // Chart 4: Top 10 Lokasi GI/SUTT
    const lokMap = {};
    list.forEach(j => { const k = j.lok || 'Lainnya'; lokMap[k] = (lokMap[k] || 0) + 1; });
    const topLok = Object.entries(lokMap).sort((a, b) => b[1] - a[1]).slice(0, 10);
    mkChart('chPenLok', {
      type: 'bar',
      data: {
        labels: topLok.map(x => x[0].slice(0, 24)),
        datasets: [{ label: 'Jumlah Pekerjaan', data: topLok.map(x => x[1]), backgroundColor: '#1e3a5f', borderRadius: 5 }]
      },
      options: { responsive: true, maintainAspectRatio: false, indexAxis: 'y', scales: { x: { beginAtZero: true } }, plugins: { legend: { display: false } } }
    });

    // Paginated Table
    const totPages = Math.max(1, Math.ceil(list.length / pState.pageSize));
    if (pState.page > totPages) pState.page = totPages;
    const start = (pState.page - 1) * pState.pageSize;
    const slice = list.slice(start, start + pState.pageSize);
    el('pPageInfo').textContent = `Menampilkan ${slice.length} dari ${fmt(list.length, 0)} pekerjaan • Hal ${pState.page}/${totPages}`;
    el('pPrev').disabled = pState.page <= 1;
    el('pNext').disabled = pState.page >= totPages;

    el('tbPenyaluran').innerHTML = slice.map((j, i) => `<tr class="clickable" data-jid="${j.id}">
      <td>${start + i + 1}</td>
      <td>${M_NAMES[j.bln] || j.bln}</td>
      <td style="white-space:nowrap">${esc(j._tglDisp)}</td>
      <td class="left">${esc(j.ultg)}</td>
      <td class="left"><span class="pill p-na">${esc(j.area)}</span></td>
      <td class="left"><strong>${esc(j.lok)}</strong></td>
      <td class="left">${esc(j.bay || '-')}</td>
      <td class="left" style="white-space:normal;min-width:210px">${esc(j.uraian)}</td>
      <td>${jenisPill(j.jenis)}</td>
      <td>${j.sifatCode === '5' ? '<span class="pill p-good">Bertegangan</span>' : '<span class="pill p-poor">Padam (' + esc(j.sifatCode || '-') + ')</span>'}</td>
      <td>${j.renDur !== null ? fmt(j.renDur, 1) + 'j' : '-'}</td>
      <td><strong>${j.realDur !== null ? fmt(j.realDur, 1) + 'j' : '-'}</strong></td>
      <td>${statusPill(j.status)}</td>
    </tr>`).join('');
    el('tbPenyaluran').querySelectorAll('tr[data-jid]').forEach(tr => {
      tr.addEventListener('click', () => {
        const j = JOBS.find(x => x.id === Number(tr.dataset.jid));
        if (j) openJobModal(j);
      });
    });
  }

  // ==================== TAB: AUDIT DEVIASI & TERTUNDA ====================
  function renderDeviasi() {
    if (!el('view-deviasi') || !el('view-deviasi').classList.contains('active')) return;
    const baseAllDev = filterJobs(true);
    const allDevNoPick = (() => {
      const saved = pState.devPick; pState.devPick = '';
      const res = filterJobs(true); pState.devPick = saved;
      return res;
    })();

    el('kDevTotal').textContent = fmt(allDevNoPick.length, 0);
    el('kDevResch').textContent = fmt(allDevNoPick.filter(j => j.status === 'Reschedule / Ditunda').length, 0);
    el('kDevBelum').textContent = fmt(allDevNoPick.filter(j => j.status === 'Belum Realisasi').length, 0);
    el('kDevOver').textContent  = fmt(allDevNoPick.filter(j => j.status === 'Durasi > Rencana').length, 0);
    el('kDevBatal').textContent = fmt(allDevNoPick.filter(j => j.status === 'Batal').length, 0);

    document.querySelectorAll('#view-deviasi .kpi-card[data-dev-pick]').forEach(c => {
      c.classList.toggle('active', c.dataset.devPick && c.dataset.devPick === pState.devPick);
    });

    // Chart 1: Breakdown Kategori Alasan Deviasi
    const catMap = {};
    allDevNoPick.forEach(j => { catMap[j.devCat] = (catMap[j.devCat] || 0) + 1; });
    const topCats = Object.entries(catMap).sort((a, b) => b[1] - a[1]);
    mkChart('chDevCat', {
      type: 'bar',
      data: {
        labels: topCats.map(x => x[0]),
        datasets: [{ label: 'Jumlah Deviasi', data: topCats.map(x => x[1]), backgroundColor: '#ea580c', borderRadius: 5 }]
      },
      options: { responsive: true, maintainAspectRatio: false, indexAxis: 'y', scales: { x: { beginAtZero: true } }, plugins: { legend: { display: false } } }
    });

    // Chart 2: Tren Deviasi per Bulan
    const mIds = [1,2,3,4,5,6,7,8,9,10,11,12];
    mkChart('chDevMonth', {
      type: 'bar',
      data: {
        labels: mIds.map(m => M_NAMES[m]),
        datasets: [
          { label: 'Reschedule / Ditunda', data: mIds.map(m => allDevNoPick.filter(j => j.bln === m && j.status === 'Reschedule / Ditunda').length), backgroundColor: '#facc15' },
          { label: 'Belum Realisasi', data: mIds.map(m => allDevNoPick.filter(j => j.bln === m && j.status === 'Belum Realisasi').length), backgroundColor: '#dc2626' },
          { label: 'Durasi > Rencana', data: mIds.map(m => allDevNoPick.filter(j => j.bln === m && j.status === 'Durasi > Rencana').length), backgroundColor: '#ea580c' },
          { label: 'Batal', data: mIds.map(m => allDevNoPick.filter(j => j.bln === m && j.status === 'Batal').length), backgroundColor: '#64748b' },
          { label: 'Realisasi (Deviasi Jadwal)', data: mIds.map(m => allDevNoPick.filter(j => j.bln === m && j.status === 'Terealisasi (Deviasi Jadwal)').length), backgroundColor: '#00a2b9' }
        ]
      },
      options: { responsive: true, maintainAspectRatio: false, scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true } } }
    });

    const sevRank = s => s === 'Batal' ? 0 : s === 'Belum Realisasi' ? 1 : s === 'Reschedule / Ditunda' ? 2 : s === 'Durasi > Rencana' ? 3 : 4;
    const sorted = baseAllDev.slice().sort((a, b) => (sevRank(a.status) - sevRank(b.status)) || (b.bln - a.bln));

    const totPages = Math.max(1, Math.ceil(sorted.length / pState.pageSize));
    if (pState.devPage > totPages) pState.devPage = totPages;
    const start = (pState.devPage - 1) * pState.pageSize;
    const slice = sorted.slice(start, start + pState.pageSize);
    el('dPageInfo').textContent = `Menampilkan ${slice.length} dari ${fmt(sorted.length, 0)} deviasi • Hal ${pState.devPage}/${totPages}`;
    el('dPrev').disabled = pState.devPage <= 1;
    el('dNext').disabled = pState.devPage >= totPages;

    el('tbDeviasi').innerHTML = slice.map((j, i) => `<tr class="clickable" data-jid="${j.id}">
      <td>${start + i + 1}</td>
      <td>${M_NAMES[j.bln] || j.bln}</td>
      <td style="white-space:nowrap">${esc(j._tglDisp)}</td>
      <td class="left">${esc(j.ultg)}</td>
      <td class="left">${esc(j.area)}</td>
      <td class="left"><strong>${esc(j.lok)}</strong></td>
      <td class="left" style="white-space:normal;min-width:190px">${esc(j.uraian)}</td>
      <td>${jenisPill(j.jenis)}</td>
      <td>${statusPill(j.status)}</td>
      <td>${j.durDiff !== null && j.durDiff > 0.5 ? `<strong style="color:#dc2626">+${fmt(j.durDiff,1)}j</strong>` : (j.durDiff !== null ? fmt(j.durDiff,1)+'j' : '-')}</td>
      <td class="left"><span class="pill p-na">${esc(j.devCat)}</span></td>
      <td class="left" style="white-space:normal;min-width:220px">${esc(j.alasan || '-')}</td>
    </tr>`).join('');
    el('tbDeviasi').querySelectorAll('tr[data-jid]').forEach(tr => {
      tr.addEventListener('click', () => {
        const j = JOBS.find(x => x.id === Number(tr.dataset.jid));
        if (j) openJobModal(j);
      });
    });
  }

  window.renderPenyaluranView = renderPenyaluran;
  window.renderDeviasiView = renderDeviasi;
  window.exportPenyaluranCsv = function (onlyDeviasi) {
    const list = filterJobs(onlyDeviasi);
    const hdr = ['BLN','TANGGAL','ULTG','BIDANG','LOKASI','BAY','URAIAN','JENIS','SIFAT','DURASI_RENCANA','DURASI_REALISASI','SELISIH_JAM','STATUS','KATEGORI_DEVIASI','ALASAN_DEVIASI'];
    const lines = [hdr.join(',')].concat(list.map(j => [
      M_NAMES[j.bln]||j.bln, j._tglDisp||'-', j.ultg, j.area, j.lok, j.bay, j.uraian, j.jenis, j.sifat,
      j.renDur??'', j.realDur??'', j.durDiff??'', j.status, j.devCat, j.alasan
    ].map(v => `"${String(v??'').replace(/"/g,'""')}"`).join(',')));
    const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = onlyDeviasi ? 'audit_deviasi_penyaluran_2026_upt_palembang.csv' : 'pekerjaan_penyaluran_2026_upt_palembang.csv';
    a.click();
  };
  window.resetPenyaluranFilters = function () {
    pState.bln = pState.tglStart = pState.tglEnd = pState.area = pState.jenis = pState.status = pState.devPick = '';
    pState.page = pState.devPage = 1;
    ['pBln','pTglStart','pTglEnd','pArea','pJenis','pStatus'].forEach(id => { if (el(id)) el(id).value = ''; });
  };

  initPenyaluranControls();
})();
