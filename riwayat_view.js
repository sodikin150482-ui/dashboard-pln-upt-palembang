(function () {
  const esc = s => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const el = id => document.getElementById(id);

  function ahiBadge(ahi) {
    if (!ahi || ahi === '-') return '<span style="color:#64748b">-</span>';
    const map = {
      '5 - Critical':  'background:#fee2e2;color:#b91c1c;border:1px solid #fecaca',
      '4 - Poor':      'background:#ffedd5;color:#c2410c;border:1px solid #fed7aa',
      '3 - Fair':      'background:#fef9c3;color:#a16207;border:1px solid #fef08a',
      '2 - Good':      'background:#dcfce7;color:#15803d;border:1px solid #bbf7d0',
      '1 - Very Good': 'background:#e0f2fe;color:#0369a1;border:1px solid #bae6fd'
    };
    const st = map[ahi] || 'background:#f1f5f9;color:#475569';
    return `<span style="display:inline-block;padding:2px 7px;border-radius:999px;font-size:10.5px;font-weight:700;white-space:nowrap;${st}">${esc(ahi)}</span>`;
  }

  function fmtN(v) {
    if (v === null || v === undefined || v === '' || v === '-') return '-';
    const n = Number(v);
    if (!Number.isFinite(n)) return esc(v);
    return Math.abs(n) >= 1000 ? n.toLocaleString('id-ID') : String(n).replace('.', ',');
  }

  let inited = false;
  let curMtu = '', curUltg = '', curGi = '', curBay = '', curStatus = '', curSearch = '', curCritOnly = false;

  function populateDropdowns() {
    const all = (window.MTU_RIWAYAT_PENGGANTIAN && window.MTU_RIWAYAT_PENGGANTIAN.items) || [];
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

  function render() {
    const all = (window.MTU_RIWAYAT_PENGGANTIAN && window.MTU_RIWAYAT_PENGGANTIAN.items) || [];
    const list = getFiltered();
    const selesai = all.filter(x => /SELESAI/i.test(x.status)).length;
    const siap = all.length - selesai;
    const fromCrit = all.filter(x => x.ahiAwal === '5 - Critical').length;

    if (el('rwKpiTotal')) el('rwKpiTotal').textContent = all.length;
    if (el('rwKpiSelesai')) el('rwKpiSelesai').textContent = selesai;
    if (el('rwKpiSiap')) el('rwKpiSiap').textContent = siap;
    if (el('rwKpiCrit')) el('rwKpiCrit').textContent = fromCrit;
    if (el('rwRowCount')) el('rwRowCount').textContent = `Menampilkan ${list.length} dari ${all.length} unit`;
    highlightActiveKpi();

    const tbody = el('rwTbody');
    if (!tbody) return;
    tbody.innerHTML = list.map((x, idx) => {
      const stStyle = /SELESAI/i.test(x.status)
        ? 'background:#dcfce7;color:#15803d;border:1px solid #bbf7d0'
        : 'background:#e0f2fe;color:#0369a1;border:1px solid #bae6fd';
      return `
        <tr style="cursor:default">
          <td>${idx + 1}</td>
          <td style="white-space:nowrap"><strong>${esc(x.tanggal)}</strong></td>
          <td style="white-space:nowrap;font-size:12px">${esc(x.waktu)}</td>
          <td><span class="pill pill-u">${esc(x.mtu)}</span></td>
          <td><div style="font-size:10.5px;color:#0284c7;font-weight:700">${esc(x.ultg)}</div><strong>${esc(x.gi)}</strong><div style="font-size:11.5px;color:#475569">${esc(x.bay)}</div></td>
          <td><strong>${esc(x.ph)}</strong></td>
          <td style="font-size:11.5px"><div>${esc(x.asetLama)}</div><div style="margin-top:3px">${ahiBadge(x.ahiAwal)}</div></td>
          <td style="font-size:12px"><strong>${esc(x.asetBaru)}</strong></td>
          <td style="text-align:right;white-space:nowrap">${fmtN(x.err1)} / ${fmtN(x.err2)}</td>
          <td style="text-align:right;white-space:nowrap">${fmtN(x.isoPG)}</td>
          <td style="text-align:right;white-space:nowrap">${fmtN(x.isoPS)}</td>
          <td style="text-align:right;white-space:nowrap">${fmtN(x.cap)}</td>
          <td style="text-align:right;white-space:nowrap"><strong>${fmtN(x.td)}%</strong></td>
          <td style="text-align:right;white-space:nowrap">${fmtN(x.grd)}</td>
          <td>${ahiBadge(x.ahiBaru)}</td>
          <td style="font-size:11.5px">
            <span style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:10.5px;font-weight:700;${stStyle}">${esc(x.status)}</span>
            <div style="margin-top:4px;color:#475569">${esc(x.pelaksana)}</div>
            <div style="font-size:10.5px;color:#64748b">${esc(x.sumber)}</div>
          </td>
        </tr>
      `;
    }).join('') || '<tr><td colspan="16" style="text-align:center;padding:24px;color:#64748b">Tidak ada data riwayat penggantian sesuai filter.</td></tr>';
  }

  function exportCsv() {
    const list = getFiltered();
    const hdr = ['No','Tanggal','Waktu Pelaksanaan','Jenis MTU','ULTG','GI','Bay','Fasa','Teg (kV)','Aset Lama','Kondisi Awal','Aset Baru','Err Rasio 1 (%)','Err Rasio 2 (%)','Isolasi P-G (MOhm)','Isolasi P-S (MOhm)','Kapasitansi (pF)','Tan Delta (%)','Pentanahan (Ohm)','Kondisi Baru','Status','Pelaksana','Sumber'];
    const ce = v => `"${String(v ?? '').replace(/"/g,'""')}"`;
    const lines = [hdr.map(ce).join(',')];
    list.forEach((x, i) => {
      lines.push([i+1,x.tanggal,x.waktu,x.mtu,x.ultg,x.gi,x.bay,x.ph,x.kv,x.asetLama,x.ahiAwal,x.asetBaru,x.err1,x.err2,x.isoPG,x.isoPS,x.cap,x.td,x.grd,x.ahiBaru,x.status,x.pelaksana,x.sumber].map(ce).join(','));
    });
    const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'RIWAYAT_PENGGANTIAN_MTU_UPT_PALEMBANG.csv';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function resetAllFilters() {
    curMtu = ''; curUltg = ''; curGi = ''; curBay = ''; curStatus = ''; curSearch = ''; curCritOnly = false;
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
