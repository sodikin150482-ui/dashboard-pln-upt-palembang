(function () {
  const RM = window.MTU_ROADMAP_DATA;
  if (!RM) return;

  const ITEMS = RM.items || [];
  const FLEET = RM.fleet || [];
  const MTUS  = ['TRAFO', 'CVT/PT', 'CT', 'PMT', 'PMS', 'LA'];
  const RKAPS = ['P0', 'P1', 'P2', 'P3', 'P4'];
  const RKAP_LABELS = {
    'P0': 'P0 - Diganti Segera',
    'P1': 'P1 - Maks 1 Tahun',
    'P2': 'P2 - Obsolete Eksisting',
    'P3': 'P3 - Proyeksi Obs 27-28',
    'P4': 'P4 - Proyeksi Obs 29-30'
  };
  const RKAP_COLORS = {
    'P0': '#dc2626',
    'P1': '#ea580c',
    'P2': '#eab308',
    'P3': '#2563eb',
    'P4': '#16a34a'
  };

  let rmState = { mtu: '', gi: '', rkap: '', risk: '', search: '', page: 1, pageSize: 25 };
  let rmFiltered = [];
  let chartMtu = null;
  let chartGi  = null;
  let initialized = false;

  const el = id => document.getElementById(id);
  const fmt = n => Number(n || 0).toLocaleString('id-ID');
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  function rkapPill(r) {
    const cls = r === 'P0' ? 'pill-vp'
      : r === 'P1' ? 'pill-p'
      : r === 'P2' ? 'pill-m'
      : r === 'P3' ? 'pill-stb' : 'pill-ok';
    return `<span class="pill ${cls}">${esc(r)}</span>`;
  }

  function ahiPill(a) {
    if (!a) return `<span class="pill pill-u">Belum Uji</span>`;
    const cls = a.includes('Critical') ? 'pill-vp'
      : a.includes('Poor') ? 'pill-p'
      : a.includes('Fair') ? 'pill-m'
      : a.includes('Very Good') ? 'pill-vg'
      : a.includes('Good') ? 'pill-g' : 'pill-u';
    return `<span class="pill ${cls}">${esc(a)}</span>`;
  }

  function riskPill(rk) {
    return rk === 'Sangat Tinggi'
      ? `<span class="pill pill-bad">Sangat Tinggi</span>`
      : `<span class="pill pill-stb">Tinggi</span>`;
  }

  function initRoadmap() {
    if (initialized) return;
    initialized = true;

    const link = el('rmSheetLink');
    if (link && RM.meta && RM.meta.sheetUrl) link.href = RM.meta.sheetUrl;

    const gis = [...new Set(ITEMS.map(x => x.gi).filter(Boolean))].sort();
    el('rmGi').innerHTML = '<option value="">Semua GI</option>' + gis.map(g => `<option value="${esc(g)}">${esc(g)}</option>`).join('');

    el('rmMtu').addEventListener('change', e => { rmState.mtu = e.target.value; rmState.page = 1; applyRmFilters(); });
    el('rmGi').addEventListener('change', e => { rmState.gi = e.target.value; rmState.page = 1; applyRmFilters(); });
    el('rmRkap').addEventListener('change', e => { rmState.rkap = e.target.value; rmState.page = 1; applyRmFilters(); });
    el('rmRisk').addEventListener('change', e => { rmState.risk = e.target.value; rmState.page = 1; applyRmFilters(); });
    el('rmSearch').addEventListener('input', e => { rmState.search = e.target.value; rmState.page = 1; applyRmFilters(); });
    el('rmPageSize').addEventListener('change', e => { rmState.pageSize = Number(e.target.value); rmState.page = 1; renderRmTable(); });
    el('btnRmPrev').addEventListener('click', () => { if (rmState.page > 1) { rmState.page--; renderRmTable(); } });
    el('btnRmNext').addEventListener('click', () => {
      const maxP = Math.max(1, Math.ceil(rmFiltered.length / rmState.pageSize));
      if (rmState.page < maxP) { rmState.page++; renderRmTable(); }
    });
    el('btnRmReset').addEventListener('click', () => {
      rmState = { mtu: '', gi: '', rkap: '', risk: '', search: '', page: 1, pageSize: rmState.pageSize };
      el('rmMtu').value = ''; el('rmGi').value = ''; el('rmRkap').value = '';
      el('rmRisk').value = ''; el('rmSearch').value = '';
      applyRmFilters();
    });

    document.querySelectorAll('#viewRoadmap [data-rm-rkap]').forEach(card => {
      card.addEventListener('click', () => {
        rmState.rkap = card.dataset.rmRkap;
        el('rmRkap').value = rmState.rkap;
        rmState.page = 1;
        applyRmFilters();
      });
    });

    el('btnRmExportCsv').addEventListener('click', exportRmCsv);
  }

  function applyRmFilters() {
    const q = rmState.search.trim().toLowerCase();
    rmFiltered = ITEMS.filter(x => {
      if (rmState.mtu && x.mtu !== rmState.mtu) return false;
      if (rmState.gi && x.gi !== rmState.gi) return false;
      if (rmState.rkap && x.rkap !== rmState.rkap) return false;
      if (rmState.risk && x.risk !== rmState.risk) return false;
      if (q) {
        const hay = `${x.rkap} ${x.prio} ${x.mtu} ${x.gi} ${x.bay} ${x.merk} ${x.type} ${x.sn} ${x.ahi} ${x.trig} ${x.tindak}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    renderRmKpis();
    renderRmCharts();
    renderRmSummary();
    renderRmTable();
  }

  function renderRmKpis() {
    const cnt = {};
    RKAPS.forEach(r => cnt[r] = 0);
    rmFiltered.forEach(x => { if (cnt[x.rkap] !== undefined) cnt[x.rkap]++; });
    const totFleet = FLEET.reduce((s, f) => s + (f.total || 0), 0);
    el('rmKTotal').textContent = fmt(rmFiltered.length);
    el('rmKTotalSub').textContent = totFleet ? `${((rmFiltered.length / totFleet) * 100).toFixed(1)}% dari ${fmt(totFleet)} aset` : `${fmt(rmFiltered.length)} aset`;
    el('rmK26').textContent = fmt(cnt['P0']);
    el('rmK27').textContent = fmt(cnt['P1']);
    el('rmK28').textContent = fmt(cnt['P2']);
    el('rmK29').textContent = fmt(cnt['P3']);
    el('rmK30').textContent = fmt(cnt['P4']);
  }

  function renderRmCharts() {
    // Chart 1: Stacked by MTU x RKAP
    const datasetsMtu = RKAPS.map(r => ({
      label: RKAP_LABELS[r],
      data: MTUS.map(m => rmFiltered.filter(x => x.mtu === m && x.rkap === r).length),
      backgroundColor: RKAP_COLORS[r],
      borderRadius: 3
    }));
    if (chartMtu) chartMtu.destroy();
    chartMtu = new Chart(el('chartRmMtu'), {
      type: 'bar',
      data: { labels: MTUS, datasets: datasetsMtu },
      options: {
        responsive: true, maintainAspectRatio: false,
        scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true } },
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } } }
      }
    });

    // Chart 2: Top 12 GI Stacked Horizontal Bar
    const giMap = {};
    rmFiltered.forEach(x => { giMap[x.gi] = (giMap[x.gi] || 0) + 1; });
    const topGis = Object.entries(giMap).sort((a, b) => b[1] - a[1]).slice(0, 12).map(e => e[0]);
    const datasetsGi = RKAPS.map(r => ({
      label: RKAP_LABELS[r],
      data: topGis.map(g => rmFiltered.filter(x => x.gi === g && x.rkap === r).length),
      backgroundColor: RKAP_COLORS[r],
      borderRadius: 3
    }));
    if (chartGi) chartGi.destroy();
    chartGi = new Chart(el('chartRmGi'), {
      type: 'bar',
      data: { labels: topGis, datasets: datasetsGi },
      options: {
        indexAxis: 'y',
        responsive: true, maintainAspectRatio: false,
        scales: { x: { stacked: true, beginAtZero: true }, y: { stacked: true, ticks: { font: { size: 11 } } } },
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } } }
      }
    });
  }

  function renderRmSummary() {
    const tbody = el('rmSummaryTbody');
    const fleetMap = {};
    FLEET.forEach(f => fleetMap[f.mtu] = f.total);
    const grand = { pop: 0, r26: 0, r27: 0, r28: 0, r29: 0, r30: 0, tot: 0 };
    const totalAll = rmFiltered.length;

    const rowsHtml = MTUS.map(m => {
      const sub = rmFiltered.filter(x => x.mtu === m);
      const pop = fleetMap[m] || 0;
      const r26 = sub.filter(x => x.rkap === 'P0').length;
      const r27 = sub.filter(x => x.rkap === 'P1').length;
      const r28 = sub.filter(x => x.rkap === 'P2').length;
      const r29 = sub.filter(x => x.rkap === 'P3').length;
      const r30 = sub.filter(x => x.rkap === 'P4').length;
      const tot = sub.length;
      grand.pop += pop; grand.r26 += r26; grand.r27 += r27; grand.r28 += r28; grand.r29 += r29; grand.r30 += r30; grand.tot += tot;
      const pct = totalAll ? ((tot / totalAll) * 100).toFixed(1) + '%' : '0%';
      return `<tr data-rm-pick-mtu="${esc(m)}" style="cursor:pointer">
        <td><strong>${esc(m)}</strong></td>
        <td>${fmt(pop)}</td>
        <td style="color:#dc2626;font-weight:700">${fmt(r26)}</td>
        <td style="color:#ea580c;font-weight:700">${fmt(r27)}</td>
        <td style="color:#a16207;font-weight:600">${fmt(r28)}</td>
        <td style="color:#1d4ed8">${fmt(r29)}</td>
        <td style="color:#15803d">${fmt(r30)}</td>
        <td><strong>${fmt(tot)}</strong></td>
        <td>${pct}</td>
      </tr>`;
    });

    rowsHtml.push(`<tr style="background:#f1f5f9;font-weight:700;cursor:default">
      <td>TOTAL 6 MTU</td>
      <td>${fmt(grand.pop)}</td>
      <td style="color:#dc2626">${fmt(grand.r26)}</td>
      <td style="color:#ea580c">${fmt(grand.r27)}</td>
      <td style="color:#a16207">${fmt(grand.r28)}</td>
      <td style="color:#1d4ed8">${fmt(grand.r29)}</td>
      <td style="color:#15803d">${fmt(grand.r30)}</td>
      <td>${fmt(grand.tot)}</td>
      <td>100%</td>
    </tr>`);

    tbody.innerHTML = rowsHtml.join('');
    tbody.querySelectorAll('tr[data-rm-pick-mtu]').forEach(tr => {
      tr.addEventListener('click', () => {
        rmState.mtu = tr.dataset.rmPickMtu;
        el('rmMtu').value = rmState.mtu;
        rmState.page = 1;
        applyRmFilters();
      });
    });
  }

  function renderRmTable() {
    const tot = rmFiltered.length;
    const maxP = Math.max(1, Math.ceil(tot / rmState.pageSize));
    if (rmState.page > maxP) rmState.page = maxP;
    const start = (rmState.page - 1) * rmState.pageSize;
    const slice = rmFiltered.slice(start, start + rmState.pageSize);

    el('rmRowCount').textContent = `Menampilkan ${fmt(tot)} aset roadmap`;
    el('rmPageInfo').textContent = `Halaman ${rmState.page} / ${maxP}`;
    el('btnRmPrev').disabled = rmState.page <= 1;
    el('btnRmNext').disabled = rmState.page >= maxP;

    el('rmTbody').innerHTML = slice.map((x, idx) => `
      <tr data-rm-idx="${idx}" style="cursor:pointer" title="Klik untuk melihat detail hasil pengujian &amp; tren 3 periode">
        <td>${start + idx + 1}</td>
        <td>${rkapPill(x.rkap)}</td>
        <td><strong>${esc(x.prio)}</strong></td>
        <td><span class="pill pill-u">${esc(x.mtu)}</span></td>
        <td><strong>${esc(x.gi)}</strong></td>
        <td>${esc(x.bay)}</td>
        <td>${esc(x.ph)}</td>
        <td>${esc(x.merk)}${x.type ? ' / ' + esc(x.type) : ''}</td>
        <td>${esc(x.opYr || '-')}</td>
        <td><strong>${x.age26 !== null ? x.age26 + ' thn' : '-'}</strong></td>
        <td>${esc(x.ageCat)}</td>
        <td>${riskPill(x.risk)}</td>
        <td>${ahiPill(x.ahi)}</td>
        <td style="max-width:240px;font-size:12px">${esc(x.trig || '-')}</td>
        <td style="max-width:220px;font-size:12px">${esc(x.tindak)}</td>
      </tr>
    `).join('') || '<tr><td colspan="15" style="text-align:center;padding:24px;color:#64748b">Tidak ada aset sesuai filter.</td></tr>';

    el('rmTbody').querySelectorAll('tr[data-rm-idx]').forEach(tr => {
      const rmItem = slice[Number(tr.dataset.rmIdx)];
      if (!rmItem) return;
      tr.addEventListener('click', () => openRoadmapAssetDetail(rmItem));
    });
  }

  function normTxt(s) {
    return String(s || '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
  }

  function openRoadmapAssetDetail(rmItem) {
    const assets = (window.MTU_DASHBOARD_DATA && window.MTU_DASHBOARD_DATA.assets) || [];
    const mKey = rmItem.mtu === 'CVT/PT' ? 'CVT-PT' : rmItem.mtu;
    const giN = normTxt(rmItem.gi);
    const bayN = normTxt(rmItem.bay);
    const phN = normTxt(rmItem.ph);

    // Find best matching asset in MTU_DASHBOARD_DATA
    let best = null, bestScore = 0;
    for (const a of assets) {
      if (a.mtu !== mKey) continue;
      const aGi = normTxt(a.gi);
      if (!aGi.includes(giN) && !giN.includes(aGi.replace(/^GI\s+\d+\s*KV\s+/, ''))) continue;
      let sc = 10;
      const aBay = normTxt(a.bay + ' ' + a.pen);
      const bayTokens = bayN.split(' ').filter(t => t.length > 0 && t !== 'BAY' && t !== 'KV');
      let hit = 0;
      for (const tok of bayTokens) if (aBay.includes(tok)) hit++;
      if (bayTokens.length) sc += (hit / bayTokens.length) * 30;
      if (phN && normTxt(a.ph) === phN) sc += 15;
      if (sc > bestScore) { bestScore = sc; best = a; }
    }
    if (best && bestScore >= 25 && window.openMtuAssetModal) {
      window.openMtuAssetModal(best);
      return;
    }
    // Fallback: show clean popup with Roadmap AHI & Pemicu info
    if (window.openRwDetail) {
      window.openRwDetail({
        mtu: mKey, status: rmItem.rkap || 'ROADMAP', ultg: 'UPT PALEMBANG',
        gi: rmItem.gi, bay: rmItem.bay, ph: rmItem.ph || 'RST', kv: '-',
        tanggal: '2026', waktu: rmItem.prio || '-',
        asetLama: `${rmItem.merk || '-'} ${rmItem.type || ''} | S/N ${rmItem.sn || '-'} | Thn Ops ${rmItem.opYr || '-'} (${rmItem.age26 ?? '-'} thn)`,
        ahiAwal: rmItem.ahi || '-',
        ujiAwal: [
          { p: 'Status AHI (Edisi 02)', v: rmItem.ahi || '-', c: rmItem.ahi || '-' },
          { p: 'Parameter Pemicu AHI', v: rmItem.trig || 'Umur Operasi / Obsolete', c: rmItem.ahi || '-' },
          { p: 'Umur Operasi (SKDIR 149)', v: `${rmItem.age26 ?? '-'} tahun (${rmItem.ageCat || '-'})`, c: rmItem.ageCat === 'Sangat Tua' ? '5 - Critical' : '3 - Fair' }
        ],
        asetBaru: 'Usulan Penggantian (' + (rmItem.rkap || '-') + ')',
        ujiBaru: [{ p: 'Rekomendasi Tindak Lanjut', v: rmItem.tindak || '-', c: rmItem.ahi || '-' }],
        ahiBaru: rmItem.ahi || '-', pelaksana: 'UPT Palembang', sumber: 'ROADMAP MTU OBSOLETE (SKDIR 149/2013)'
      }, 'old');
    }
  }

  function exportRmCsv() {
    const hdr = ['No','Prioritas','Kategori SKDIR 149','MTU','GI','Bay','Fasa','Merk','Type','No Seri','Tahun Operasi','Usia 2026','Umur Operasi','Kondisi Teknis','Tingkat Resiko','AHI Edisi 02','Parameter Pemicu AHI','Tindak Lanjut'];
    const csvEsc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [hdr.map(csvEsc).join(',')];
    rmFiltered.forEach((x, i) => {
      lines.push([i+1, x.rkap, x.prio, x.mtu, x.gi, x.bay, x.ph, x.merk, x.type, x.sn, x.opYr, x.age26, x.ageCat, x.kond, x.risk, x.ahi, x.trig, x.tindak].map(csvEsc).join(','));
    });
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'ROADMAP_MTU_OBSOLETE_PRIORITAS_P0_P4_SKDIR149.csv';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function renderRealisasiTable() {
    const list = (window.MTU_ROADMAP_DATA && window.MTU_ROADMAP_DATA.realisasi) || [];
    const badge = el('rmRealisasiBadge');
    const tbody = el('rmRealisasiTbody');
    if (!tbody) return;
    const selesai = list.filter(x => /SELESAI/i.test(x.status)).length;
    if (badge) badge.textContent = `${list.length} Unit (${selesai} Selesai Diganti, ${list.length - selesai} Siap Pasang)`;
    tbody.innerHTML = list.map((x, idx) => {
      const stStyle = /SELESAI/i.test(x.status)
        ? 'background:#dcfce7;color:#15803d;border:1px solid #bbf7d0'
        : 'background:#e0f2fe;color:#0369a1;border:1px solid #bae6fd';
      return `
        <tr data-real-idx="${idx}" style="cursor:pointer" title="Klik untuk melihat detail hasil uji sebelum &amp; sesudah penggantian">
          <td>${idx + 1}</td>
          <td style="white-space:nowrap"><strong>${esc(x.tanggal)}</strong></td>
          <td style="white-space:nowrap;font-size:12px">${esc(x.waktu)}</td>
          <td><span class="pill pill-u">${esc(x.mtu)}</span></td>
          <td><strong>${esc(x.gi)}</strong><div style="font-size:11.5px;color:#475569">${esc(x.bay)}</div></td>
          <td><strong>${esc(x.ph)}</strong></td>
          <td style="font-size:12px"><div>${esc(x.asetLama)}</div><div style="margin-top:3px">${x.ahiAwal && x.ahiAwal !== '-' ? ahiPill(x.ahiAwal) : '<span style="color:#64748b">-</span>'}</div></td>
          <td style="font-size:12px"><strong>${esc(x.asetBaru)}</strong></td>
          <td style="max-width:260px;font-size:11.5px">${esc(x.hasilUji)}</td>
          <td>${ahiPill(x.ahiBaru)}</td>
          <td style="font-size:11.5px">
            <span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:10.5px;font-weight:700;${stStyle}">${esc(x.status)}</span>
            <div style="margin-top:4px;color:#475569">${esc(x.pelaksana)}</div>
          </td>
        </tr>
      `;
    }).join('') || '<tr><td colspan="11" style="text-align:center;padding:20px;color:#64748b">Belum ada data realisasi penggantian MTU.</td></tr>';

    tbody.querySelectorAll('tr[data-real-idx]').forEach(tr => {
      const idx = Number(tr.dataset.realIdx);
      const rwAll = (window.MTU_RIWAYAT_PENGGANTIAN && window.MTU_RIWAYAT_PENGGANTIAN.items) || [];
      const item = rwAll[idx] || list[idx];
      if (!item) return;
      tr.addEventListener('click', () => { if (window.openRwDetail) window.openRwDetail(item, ''); });
    });
  }

  window.renderRoadmapView = function () {
    initRoadmap();
    renderRealisasiTable();
    applyRmFilters();
  };
})();
