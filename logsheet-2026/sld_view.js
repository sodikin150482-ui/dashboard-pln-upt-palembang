(function () {
  let rendered = false;
  const sldState = { status: '', mode: 'cards' };

  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));

  function badgeHtml(r) {
    if (r.statusCode === 'ttd')  return '<span class="pill" style="background:#d1fae5;color:#065f46">TTD &amp; CAP 2026</span>';
    if (r.statusCode === 'ok')   return '<span class="pill" style="background:#dcfce7;color:#166534">Lengkap PDF 2026</span>';
    if (r.statusCode === 'warn') return '<span class="pill" style="background:#fef9c3;color:#854d0e">PDF 2026 (Revisi 2025)</span>';
    if (r.statusCode === 'vsd')  return '<span class="pill" style="background:#ffedd5;color:#9a3412">Hanya VSD (Belum PDF)</span>';
    return '<span class="pill" style="background:#fee2e2;color:#991b1b">Belum Update 2026</span>';
  }

  function openPreview(title, fileId, fileName) {
    if (!fileId) return;
    let modal = $('sldPreviewModal');
    if (!modal) {
      document.body.insertAdjacentHTML('beforeend', `
        <div id="sldPreviewModal" class="modal hidden" style="z-index:2100">
          <div class="modal-backdrop" id="sldModBg"></div>
          <div class="modal-content" style="max-width:1180px;width:96%;height:90vh;display:flex;flex-direction:column;padding:0;overflow:hidden">
            <div style="background:#0f2942;color:#fff;padding:12px 18px;display:flex;justify-content:space-between;align-items:center;gap:10px">
              <div>
                <div id="sldModTitle" style="font-size:15px;font-weight:700">-</div>
                <div id="sldModFile" style="font-size:11.5px;opacity:.85">-</div>
              </div>
              <div style="display:flex;gap:8px;align-items:center">
                <a id="sldModDrive" href="#" target="_blank" rel="noopener" class="btn btn-teal">Buka di Google Drive &#8599;</a>
                <button id="sldModClose" class="btn btn-outline">&times; Tutup</button>
              </div>
            </div>
            <iframe id="sldModFrame" src="about:blank" style="flex:1;width:100%;border:none;background:#e2e8f0" allow="autoplay"></iframe>
          </div>
        </div>
      `);
      modal = $('sldPreviewModal');
      const close = () => { modal.classList.add('hidden'); $('sldModFrame').src = 'about:blank'; };
      $('sldModClose').addEventListener('click', close);
      $('sldModBg').addEventListener('click', close);
    }
    $('sldModTitle').textContent = title;
    $('sldModFile').textContent = fileName || '';
    $('sldModDrive').href = `https://drive.google.com/file/d/${fileId}/view`;
    $('sldModFrame').src = `https://drive.google.com/file/d/${fileId}/preview`;
    modal.classList.remove('hidden');
  }

  function renderSldContent() {
    const D = window.SLD_DASHBOARD_DATA;
    if (!D) return;
    const all = D.items || [];
    const fUltg = ($('fUltg')?.value || '').trim().toUpperCase();
    const fGi   = ($('fGi')?.value || '').trim().toUpperCase();
    const q     = ($('fSearch')?.value || '').trim().toLowerCase();

    const list = all.filter(r => {
      if (fUltg && r.ultg.toUpperCase() !== fUltg) return false;
      if (fGi && !r.gi.toUpperCase().includes(fGi) && !fGi.includes(r.gi.toUpperCase())) return false;
      if (sldState.status && r.statusCode !== sldState.status) return false;
      if (q && !`${r.ultg} ${r.gi} ${r.kv} ${r.pdfName} ${r.vsdName} ${r.status}`.toLowerCase().includes(q)) return false;
      return true;
    });

    const nPdf26 = all.filter(r => r.statusCode === 'ok' || r.statusCode === 'ttd').length;
    const nWarn  = all.filter(r => r.statusCode === 'warn').length;
    const nVsd   = all.filter(r => r.statusCode === 'vsd').length;
    const nMiss  = all.filter(r => r.statusCode === 'miss').length;

    $('sldKTotal').textContent = all.length;
    $('sldKOk').textContent    = nPdf26;
    $('sldKOkSub').textContent = `${Math.round((nPdf26 + nWarn) * 100 / all.length)}% punya PDF di folder 2026`;
    $('sldKWarn').textContent  = nWarn;
    $('sldKVsd').textContent   = nVsd;
    $('sldKMiss').textContent  = nMiss;
    $('sldCount').textContent  = list.length;

    const wrap = $('sldBodyWrap');
    if (sldState.mode === 'cards') {
      wrap.innerHTML = `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(275px,1fr));gap:12px">` +
        list.map((r, i) => `
          <div class="card" style="margin-bottom:0;display:flex;flex-direction:column;gap:8px;padding:13px 14px">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px">
              <div>
                <div style="font-size:10.5px;font-weight:700;color:#64748b">${esc(r.ultg)} &bull; ${esc(r.kv)}</div>
                <div style="font-size:14px;font-weight:800;color:#0f2942;margin-top:1px">${esc(r.gi)}</div>
              </div>
              ${badgeHtml(r)}
            </div>
            <div style="font-size:11.5px;color:#475569;min-height:32px">${esc(r.note)}</div>
            <div style="font-size:11px;color:#64748b;border-top:1px solid #f1f5f9;padding-top:6px">
              File: <strong>${esc(r.pdfName || r.vsdName || '-')}</strong>${r.pdfDate && r.pdfDate !== '-' ? ' (' + esc(r.pdfDate) + ')' : ''}
            </div>
            <div style="display:flex;gap:6px;margin-top:auto">
              ${r.pdfId ? `<button class="btn btn-teal" style="flex:1;justify-content:center;padding:6px 10px" data-sld-prev="${i}">Preview PDF</button>` : ''}
              ${r.bestId ? `<a class="btn btn-outline" style="color:#0f2942;border-color:#cbd5e1;flex:1;justify-content:center;padding:6px 10px" href="https://drive.google.com/file/d/${r.bestId}/view" target="_blank" rel="noopener">${r.pdfId ? 'Drive &#8599;' : 'Buka VSD &#8599;'}</a>` : ''}
            </div>
          </div>
        `).join('') + `</div>`;
      wrap.querySelectorAll('[data-sld-prev]').forEach(btn => {
        btn.addEventListener('click', () => {
          const r = list[Number(btn.dataset.sldPrev)];
          openPreview(`SLD ${r.gi} (${r.ultg})`, r.pdfId, r.pdfName);
        });
      });
    } else {
      wrap.innerHTML = `
        <div class="card" style="padding:12px">
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>No</th><th>ULTG</th><th>Gardu Induk</th><th>Tegangan</th>
                  <th>PDF 2026</th><th>VSD 2026</th><th>TTD &amp; CAP</th><th>Status Audit</th><th>File Terbaru</th><th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                ${list.map((r, i) => `
                  <tr>
                    <td>${i + 1}</td>
                    <td class="left">${esc(r.ultg)}</td>
                    <td class="left"><strong>${esc(r.gi)}</strong></td>
                    <td>${esc(r.kv)}</td>
                    <td>${r.hasPdf26 ? '&#9989;' : '&#10060;'}</td>
                    <td>${r.hasVsd26 ? '&#9989;' : '&#10060;'}</td>
                    <td>${r.hasTtd26 ? '&#9989; Individual' : (r.hasPdf26 && !/BANGKA|BELITUNG/i.test(r.ultg) ? 'Gabungan' : '-')}</td>
                    <td>${badgeHtml(r)}</td>
                    <td class="left" style="font-size:11.5px">${esc(r.pdfName || r.vsdName || '-')}</td>
                    <td>
                      ${r.pdfId ? `<button class="btn btn-teal" style="padding:4px 10px" data-sld-prev="${i}">Preview</button>` : (r.bestId ? `<a class="btn btn-outline" style="color:#0f2942;border-color:#cbd5e1;padding:4px 10px" href="https://drive.google.com/file/d/${r.bestId}/view" target="_blank">VSD &#8599;</a>` : '-')}
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
      wrap.querySelectorAll('[data-sld-prev]').forEach(btn => {
        btn.addEventListener('click', () => {
          const r = list[Number(btn.dataset.sldPrev)];
          openPreview(`SLD ${r.gi} (${r.ultg})`, r.pdfId, r.pdfName);
        });
      });
    }
  }

  window.renderSldView = function () {
    const D = window.SLD_DASHBOARD_DATA;
    const root = $('view-sld');
    if (!D || !root) return;
    if (!rendered) {
      rendered = true;
      root.innerHTML = `
        <div class="kpi-grid" style="grid-template-columns:repeat(auto-fit,minmax(175px,1fr))">
          <div class="kpi-card kpi-blue" data-sld-st=""><div class="kpi-label">Total GI / Lokasi</div><div class="kpi-val" id="sldKTotal">0</div><div class="kpi-sub">6 ULTG (Sumsel &amp; Babel)</div></div>
          <div class="kpi-card kpi-green" data-sld-st="ok"><div class="kpi-label">Lengkap PDF 2026</div><div class="kpi-val" id="sldKOk">0</div><div class="kpi-sub" id="sldKOkSub">-</div></div>
          <div class="kpi-card kpi-yellow" data-sld-st="warn"><div class="kpi-label">PDF 2026 (Tgl 2025)</div><div class="kpi-val" id="sldKWarn">0</div><div class="kpi-sub">ULTG Belitung (3 GI)</div></div>
          <div class="kpi-card kpi-orange" data-sld-st="vsd"><div class="kpi-label">Hanya VSD (Belum PDF)</div><div class="kpi-val" id="sldKVsd">0</div><div class="kpi-sub">ULTG Bangka (5 GI)</div></div>
          <div class="kpi-card kpi-red" data-sld-st="miss"><div class="kpi-label">Belum Update 2026</div><div class="kpi-val" id="sldKMiss">0</div><div class="kpi-sub">Perlu pengkinian SLD</div></div>
        </div>

        <div class="card">
          <div class="card-hdr">
            <h3>Dokumen SLD Sistem &amp; Kompilasi TTD &amp; CAP 2026</h3>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <a href="${D.update2026Url}" target="_blank" rel="noopener" class="btn btn-outline" style="color:#0f2942;border-color:#cbd5e1;padding:5px 10px">Folder SLD Update 2026 &#8599;</a>
              <a href="${D.ttd2026Url}" target="_blank" rel="noopener" class="btn btn-outline" style="color:#0f2942;border-color:#cbd5e1;padding:5px 10px">Folder TTD &amp; CAP 2026 &#8599;</a>
            </div>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:8px">
            ${(D.systemDocs || []).map((s, idx) => `
              <button type="button" data-sys-idx="${idx}" style="text-align:left;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:9px 12px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;gap:8px">
                <div>
                  <div style="font-size:12px;font-weight:700;color:#0f2942">${esc(s.title)}</div>
                  <div style="font-size:11px;color:#64748b">${esc(s.name)} (${esc(s.date)})</div>
                </div>
                <span class="pill" style="background:#e0f2fe;color:#0369a1">${esc(s.tag)}</span>
              </button>
            `).join('')}
          </div>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px">
          <div style="font-size:12.5px;font-weight:700;color:#0f2942">Galeri &amp; Audit Kelengkapan SLD GI (<span id="sldCount">0</span>)</div>
          <div style="display:flex;gap:8px;align-items:center">
            <select id="sldStatusSel" style="height:32px;padding:0 9px;border:1px solid #cbd5e1;border-radius:7px;font-size:12px">
              <option value="">Semua Status Audit</option>
              <option value="ttd">TTD &amp; CAP 2026</option>
              <option value="ok">Lengkap PDF 2026</option>
              <option value="warn">PDF 2026 (Revisi 2025)</option>
              <option value="vsd">Hanya VSD (Belum PDF)</option>
              <option value="miss">Belum Update 2026</option>
            </select>
            <button type="button" id="sldToggleMode" class="btn btn-outline" style="color:#0f2942;border-color:#cbd5e1;padding:6px 12px">Tampilan Tabel Audit</button>
          </div>
        </div>
        <div id="sldBodyWrap"></div>
      `;

      root.querySelectorAll('[data-sys-idx]').forEach(btn => {
        btn.addEventListener('click', () => {
          const s = D.systemDocs[Number(btn.dataset.sysIdx)];
          openPreview(s.title, s.id, s.name);
        });
      });
      root.querySelectorAll('.kpi-card[data-sld-st]').forEach(c => {
        c.addEventListener('click', () => {
          const st = c.dataset.sldSt;
          sldState.status = (sldState.status === st) ? '' : st;
          $('sldStatusSel').value = sldState.status;
          renderSldContent();
        });
      });
      $('sldStatusSel').addEventListener('change', e => { sldState.status = e.target.value; renderSldContent(); });
      $('sldToggleMode').addEventListener('click', e => {
        sldState.mode = sldState.mode === 'cards' ? 'table' : 'cards';
        e.target.textContent = sldState.mode === 'cards' ? 'Tampilan Tabel Audit' : 'Tampilan Galeri Kartu';
        renderSldContent();
      });
    }
    renderSldContent();
  };
})();
