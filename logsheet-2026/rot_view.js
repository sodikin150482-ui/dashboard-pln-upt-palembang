(function () {
  const RDATA = window.ROT_2026_2027_DATA;
  if (!RDATA) return;
  const ROWS = RDATA.rows || [];
  const M_NAMES = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const el = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const st = { gi: '', bay: '', status26: '', bln26: '', bln27: '', q: '' };

  function renderRotView() {
    const sec = el('view-rot');
    if (!sec) return;
    if (!sec.dataset.init) {
      sec.dataset.init = '1';
      const gis = [...new Set(ROWS.map(r => r.gi).filter(Boolean))].sort();
      const bays = [...new Set(ROWS.map(r => r.bay).filter(Boolean))].sort();
      const mOpts = M_NAMES.slice(1).map((m, idx) => `<option value="${idx + 1}">${m}</option>`).join('');
      sec.innerHTML = `
        <div class="sub-filter-bar" style="display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;margin-bottom:10px;background:#fff;padding:10px 14px;border-radius:10px;border:1px solid #dce3ec">
          <div class="filter-group"><label for="rGi">Gardu Induk</label><select id="rGi" style="min-width:165px"><option value="">Semua GI (${gis.length})</option>${gis.map(g => `<option value="${esc(g)}">${esc(g)}</option>`).join('')}</select></div>
          <div class="filter-group"><label for="rBay">Jenis Bay</label><select id="rBay" style="min-width:110px"><option value="">Semua Bay</option>${bays.map(b => `<option value="${esc(b)}">${esc(b)}</option>`).join('')}</select></div>
          <div class="filter-group"><label for="rSt26">Realisasi 2026</label><select id="rSt26" style="min-width:140px"><option value="">Semua</option><option value="Y">Sudah Realisasi (Y)</option><option value="T">Belum Realisasi (T)</option></select></div>
          <div class="filter-group"><label for="rBln26">Jadwal 2026</label><select id="rBln26" style="min-width:110px"><option value="">Semua Bln</option>${mOpts}</select></div>
          <div class="filter-group"><label for="rBln27">Jadwal 2027</label><select id="rBln27" style="min-width:110px"><option value="">Semua Bln</option>${mOpts}</select></div>
          <div class="filter-group" style="flex:1;min-width:180px"><label for="rQ">Cari Bay / Peralatan</label><input id="rQ" type="text" placeholder="Ketik nama GI, PHT, Trafo, Kopel..." style="width:100%" /></div>
          <a href="${esc(RDATA.sheetUrl)}" target="_blank" class="btn btn-outline" style="height:34px;display:inline-flex;align-items:center;text-decoration:none;color:#0b3b5c">Buka Sheet ROT ↗</a>
        </div>
        <div class="kpi-grid" style="margin-bottom:10px">
          <div class="kpi-card kpi-teal"><div class="kpi-label">Total Bay ROT</div><div class="kpi-val" id="rkTotal">-</div><div class="kpi-sub">Master ROT 2026–2027</div></div>
          <div class="kpi-card kpi-green"><div class="kpi-label">Realisasi 2026 (Y)</div><div class="kpi-val" id="rkReal26">-</div><div class="kpi-sub">Sudah HAR 2026</div></div>
          <div class="kpi-card kpi-orange"><div class="kpi-label">Terjadwal 2026 (Belum)</div><div class="kpi-val" id="rkPlan26">-</div><div class="kpi-sub">Ada jadwal di 2026</div></div>
          <div class="kpi-card kpi-blue"><div class="kpi-label">Terjadwal 2027</div><div class="kpi-val" id="rkPlan27">-</div><div class="kpi-sub">Rencana HAR 2027</div></div>
        </div>
        <div class="card">
          <div class="card-hdr">
            <h3>Matriks Ringkas Jadwal &amp; Realisasi ROT HAR 2 Tahunan (2024–2027)</h3>
            <span class="hint" id="rCountInfo">-</span>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>No</th><th>Gardu Induk</th><th>Bay / Peralatan</th><th>Jenis</th><th>Program</th>
                  <th>Real 2024</th><th>Real 2025</th><th>Status 2026</th><th>Real 2026</th><th>Jadwal 2026</th><th>Jadwal 2027</th>
                </tr>
              </thead>
              <tbody id="tbRot"></tbody>
            </table>
          </div>
        </div>`;

      el('rGi').addEventListener('change', e => { st.gi = e.target.value; updateRotTable(); });
      el('rBay').addEventListener('change', e => { st.bay = e.target.value; updateRotTable(); });
      el('rSt26').addEventListener('change', e => { st.status26 = e.target.value; updateRotTable(); });
      el('rBln26').addEventListener('change', e => { st.bln26 = e.target.value; updateRotTable(); });
      el('rBln27').addEventListener('change', e => { st.bln27 = e.target.value; updateRotTable(); });
      el('rQ').addEventListener('input', e => { st.q = e.target.value.trim().toLowerCase(); updateRotTable(); });
    }
    updateRotTable();
  }

  function updateRotTable() {
    const gSearch = el('fSearch') ? el('fSearch').value.trim().toLowerCase() : '';
    const q = st.q || gSearch;
    const list = ROWS.filter(r => {
      if (st.gi && r.gi !== st.gi) return false;
      if (st.bay && r.bay !== st.bay) return false;
      if (st.status26 && r.y26 !== st.status26) return false;
      if (st.bln26 && !(r.m26 || []).includes(Number(st.bln26))) return false;
      if (st.bln27 && !(r.m27 || []).includes(Number(st.bln27))) return false;
      if (q) {
        const hay = `${r.gi} ${r.kode} ${r.per} ${r.bay} ${r.r24} ${r.r25} ${r.r26} ${r.s26} ${r.s27}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const real26 = list.filter(r => r.y26 === 'Y').length;
    const plan26 = list.filter(r => r.y26 === 'T').length;
    const plan27 = list.filter(r => r.s27 && r.s27 !== '-').length;
    if (el('rkTotal')) el('rkTotal').textContent = list.length.toLocaleString('id-ID');
    if (el('rkReal26')) el('rkReal26').textContent = real26.toLocaleString('id-ID');
    if (el('rkPlan26')) el('rkPlan26').textContent = plan26.toLocaleString('id-ID');
    if (el('rkPlan27')) el('rkPlan27').textContent = plan27.toLocaleString('id-ID');
    if (el('rCountInfo')) el('rCountInfo').textContent = `Menampilkan ${list.length.toLocaleString('id-ID')} dari ${ROWS.length.toLocaleString('id-ID')} bay`;

    const tb = el('tbRot');
    if (!tb) return;
    tb.innerHTML = list.map((r, i) => {
      const stPill = r.y26 === 'Y'
        ? '<span class="pill p-good">Realisasi (Y)</span>'
        : (r.y26 === 'T' ? '<span class="pill p-fair">Terjadwal</span>' : '<span class="pill p-na">-</span>');
      return `<tr>
        <td>${i + 1}</td>
        <td><strong>${esc(r.gi)}</strong></td>
        <td>${esc(r.per)}</td>
        <td>${esc(r.bay)}</td>
        <td>${esc(r.prog)}</td>
        <td>${esc(r.r24)}</td>
        <td>${esc(r.r25)}</td>
        <td>${stPill}</td>
        <td>${esc(r.r26)}</td>
        <td>${r.s26 !== '-' ? `<span class="pill p-blue">${esc(r.s26)}</span>` : '-'}</td>
        <td>${r.s27 !== '-' ? `<span class="pill p-good">${esc(r.s27)}</span>` : '-'}</td>
      </tr>`;
    }).join('');
  }

  if (el('bRot')) el('bRot').textContent = ROWS.length.toLocaleString('id-ID');
  document.addEventListener('DOMContentLoaded', () => {
    renderRotView();
    if (el('fSearch')) el('fSearch').addEventListener('input', updateRotTable);
  });
})();
