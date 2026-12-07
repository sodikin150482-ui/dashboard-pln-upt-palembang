(function () {
  const cfg = window.SYNC_CFG || { localBase: 'http://localhost:8089', title: 'Dashboard Minyak Trafo' };
  let pollTimer = null;
  let localReady = false;

  const modalHtml = `
    <div id="syncModal" style="display:none;position:fixed;inset:0;z-index:2000;background:rgba(15,23,42,.55);align-items:center;justify-content:center;padding:16px">
      <div style="background:#fff;color:#0f2942;border-radius:14px;max-width:520px;width:100%;box-shadow:0 20px 50px rgba(15,23,42,.35);overflow:hidden;font-family:inherit">
        <div style="background:#0f2942;color:#fff;padding:16px 20px;display:flex;justify-content:space-between;align-items:center">
          <div>
            <div style="font-size:15px;font-weight:700">Sinkronisasi Data Spreadsheet</div>
            <div style="font-size:12px;opacity:.85">${cfg.title}</div>
          </div>
          <button id="btnCloseSync" style="background:none;border:none;color:#fff;font-size:22px;cursor:pointer;line-height:1">&times;</button>
        </div>
        <div style="padding:18px 20px;display:grid;gap:14px">
          <div id="syncConnBox" style="padding:10px 12px;border-radius:9px;background:#f8fafc;border:1px solid #e2e8f0;font-size:12.5px">
            Mengecek koneksi Sync Engine lokal...
          </div>
          <div id="syncProgressBox" style="display:none;padding:12px;border-radius:9px;background:#eff6ff;border:1px solid #bfdbfe;font-size:12.5px">
            <div id="syncStep" style="font-weight:700;color:#1d4ed8">Memproses...</div>
            <div id="syncMsg" style="color:#334155;margin-top:4px"></div>
            <div id="syncTime" style="color:#64748b;font-size:11px;margin-top:6px"></div>
          </div>
          <div style="display:grid;gap:8px">
            <button id="btnRunFullSync" class="btn btn-primary" style="width:100%;justify-content:center;padding:10px 14px;font-weight:700" disabled>
              Sinkron Penuh dari Google Drive &amp; Publish Online
            </button>
            <button id="btnReloadFresh" class="btn btn-outline" style="width:100%;justify-content:center;padding:9px 14px;color:#0f2942;border-color:#cbd5e1">
              Muat Ulang Data Terbaru (Bypass Cache Browser)
            </button>
          </div>
          <div style="font-size:11.5px;color:#64748b;line-height:1.5;border-top:1px solid #e2e8f0;padding-top:10px">
            <strong>Cara kerja:</strong> Saat dibuka dari PC server (<code>${cfg.localBase}</code> aktif), tombol <em>Sinkron Penuh</em> langsung mengunduh Excel terbaru dari Google Drive, menghitung ulang AHI Edisi 02 &amp; OLTC, lalu mem-publish otomatis ke Netlify. Dari HP/PC lain, gunakan <em>Muat Ulang Data Terbaru</em>.
          </div>
        </div>
      </div>
    </div>
  `;

  function init() {
    document.body.insertAdjacentHTML('beforeend', modalHtml);
    const modal = document.getElementById('syncModal');
    const btnOpen = document.getElementById('btnOpenSync');
    const btnClose = document.getElementById('btnCloseSync');
    const btnFull = document.getElementById('btnRunFullSync');
    const btnReload = document.getElementById('btnReloadFresh');
    if (!btnOpen) return;

    const close = () => { modal.style.display = 'none'; if (pollTimer) { clearInterval(pollTimer); pollTimer = null; } };
    btnClose.addEventListener('click', close);
    modal.addEventListener('click', e => { if (e.target === modal) close(); });

    btnOpen.addEventListener('click', () => {
      modal.style.display = 'flex';
      checkLocalEngine();
    });

    btnReload.addEventListener('click', () => {
      const url = new URL(window.location.href);
      url.searchParams.set('sync', Date.now());
      window.location.replace(url.toString());
    });

    btnFull.addEventListener('click', async () => {
      if (!localReady) return;
      btnFull.disabled = true;
      btnFull.textContent = 'Sedang menyinkronkan dari Google Drive...';
      showProgress('Memulai sinkronisasi...', 'Mengunduh Excel terbaru dari Google Drive...', '');
      try {
        const res = await fetch(`${cfg.localBase}/api/sync`, { method: 'POST' });
        const st = await res.json();
        showProgress(st.step, st.message, st.updatedAt);
        startPolling();
      } catch (err) {
        showProgress('Gagal memulai sinkronisasi', String(err), '');
        btnFull.disabled = false;
        btnFull.textContent = 'Sinkron Penuh dari Google Drive & Publish Online';
      }
    });
  }

  function showProgress(step, msg, time) {
    const box = document.getElementById('syncProgressBox');
    box.style.display = 'block';
    document.getElementById('syncStep').textContent = step || '';
    document.getElementById('syncMsg').textContent = msg || '';
    document.getElementById('syncTime').textContent = time ? `Update: ${time}` : '';
  }

  async function checkLocalEngine() {
    const box = document.getElementById('syncConnBox');
    const btnFull = document.getElementById('btnRunFullSync');
    try {
      const ctrl = new AbortController();
      setTimeout(() => ctrl.abort(), 2500);
      const res = await fetch(`${cfg.localBase}/api/sync-status`, { signal: ctrl.signal });
      const st = await res.json();
      localReady = true;
      box.style.background = '#f0fdf4';
      box.style.borderColor = '#bbf7d0';
      box.innerHTML = `<strong style="color:#15803d">Sync Engine Lokal Aktif</strong> (${cfg.localBase})<br><span style="color:#334155">Status terakhir: ${st.step || 'Siap'}${st.updatedAt ? ' (' + st.updatedAt + ')' : ''}</span>`;
      if (st.state === 'running') {
        btnFull.disabled = true;
        btnFull.textContent = 'Sinkronisasi sedang berjalan...';
        showProgress(st.step, st.message, st.updatedAt);
        startPolling();
      } else {
        btnFull.disabled = false;
        btnFull.textContent = 'Sinkron Penuh dari Google Drive & Publish Online';
      }
    } catch {
      localReady = false;
      box.style.background = '#fffbeb';
      box.style.borderColor = '#fde68a';
      box.innerHTML = `<strong style="color:#b45309">Mode Online (Browser / HP)</strong><br><span style="color:#475569">Sync Engine lokal tidak terdeteksi di perangkat ini. Klik <strong>Muat Ulang Data Terbaru</strong> di bawah untuk mengambil versi terbaru dari Netlify.</span>`;
      btnFull.disabled = true;
    }
  }

  function startPolling() {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(async () => {
      try {
        const res = await fetch(`${cfg.localBase}/api/sync-status`);
        const st = await res.json();
        showProgress(st.step, st.message, st.updatedAt);
        if (st.state === 'done') {
          clearInterval(pollTimer); pollTimer = null;
          document.getElementById('syncStep').style.color = '#15803d';
          setTimeout(() => {
            const url = new URL(window.location.href);
            url.searchParams.set('sync', Date.now());
            window.location.replace(url.toString());
          }, 1500);
        } else if (st.state === 'error') {
          clearInterval(pollTimer); pollTimer = null;
          document.getElementById('syncStep').style.color = '#b91c1c';
          const btnFull = document.getElementById('btnRunFullSync');
          btnFull.disabled = false;
          btnFull.textContent = 'Coba Sinkron Ulang';
        }
      } catch { /* retry next tick */ }
    }, 2500);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

