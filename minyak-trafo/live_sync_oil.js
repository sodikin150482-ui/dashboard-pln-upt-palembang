(function () {
  const SS_ID = '1CD1tOqPBVJGrQRZMQNQUsMVtnN5QFGTe';
  const OLTC_TAB = 'OLTC 2026 (UJI ULANG)';

  function parseCsv(text) {
    const rows = [];
    let row = [], val = '', inQ = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQ) {
        if (ch === '"') { if (text[i + 1] === '"') { val += '"'; i++; } else inQ = false; }
        else val += ch;
      } else {
        if (ch === '"') inQ = true;
        else if (ch === ',') { row.push(val); val = ''; }
        else if (ch === '\r') {}
        else if (ch === '\n') { row.push(val); rows.push(row); row = []; val = ''; }
        else val += ch;
      }
    }
    if (val.length || row.length) { row.push(val); rows.push(row); }
    return rows;
  }

  const parseNum = (s) => {
    if (s == null || s === '' || s === '-') return null;
    const m = String(s).trim().replace(',', '.').match(/-?\d+(\.\d+)?/);
    return m ? Number(m[0]) : null;
  };
  const normGi = (s) => String(s || '').toUpperCase().replace(/^GI(?:TET|S)?\s+\d*\s*KV\s+/i, '').replace(/^GI(?:TET|S)?\s+/i, '').replace(/\s+/g, ' ').trim();
  const normBay = (s) => String(s || '').toUpperCase().replace(/\s+/g, '').replace(/#/g, '');

  function setStatus(txt, ok) {
    const el = document.getElementById('genTime');
    if (el) {
      el.innerHTML = `<span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:${ok ? '#22c55e' : '#f59e0b'};margin-right:5px;vertical-align:middle"></span>${txt}`;
    }
  }

  let syncing = false;
  async function runOilLiveSync() {
    const DATA = window.OIL_DASHBOARD_DATA;
    if (!DATA || !DATA.trafos || syncing) return;
    syncing = true;
    const btn = document.getElementById('btnLiveSync');
    if (btn) { btn.disabled = true; btn.textContent = 'Menarik...'; }
    setStatus('Menarik data live OLTC dari Google Drive...', false);

    try {
      const url = `https://docs.google.com/spreadsheets/d/${SS_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(OLTC_TAB)}&_ts=${Date.now()}`;
      const resp = await fetch(url, { cache: 'no-store' });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      const rows = parseCsv(await resp.text());

      let matched = 0;
      for (const r of rows) {
        if (!r || r.length < 15) continue;
        const no = parseNum(r[0]);
        if (no == null) continue;
        const gi = normGi(r[2]);
        const bay = normBay(r[3]);
        const tgl = (r[9] || '').trim();
        const bdvUlang = parseNum(r[11]);
        const airUlang = parseNum(r[13]);
        const prioBaru = (r[16] || '').trim();
        const ket = (r[18] || '').trim();
        if (bdvUlang == null) continue;

        const trafo = DATA.trafos.find(t => normGi(t.gi) === gi && normBay(t.bay) === bay);
        if (!trafo || !trafo.oltc) continue;

        trafo.oltc.bdvUlang = bdvUlang;
        if (airUlang != null) trafo.oltc.airUlang = airUlang;
        if (tgl) trafo.oltc.tglUlang = tgl;
        const newOltcPrio = prioBaru || (bdvUlang >= 40 ? 'P4' : bdvUlang >= 30 ? 'P2' : bdvUlang >= 25 ? 'P1' : 'P0');
        trafo.oltc.prio = newOltcPrio;
        trafo.oltcPrio = newOltcPrio;

        // Recompute combined maxRank & combPrio
        const ahiRank = a => a === 'Critical' ? 5 : a === 'Poor' ? 4 : a === 'Fair' ? 3 : a === 'Good' ? 2 : a === 'Very Good' ? 1 : 0;
        const oltcRank = p => /^P0/i.test(p) ? 5 : /^P1/i.test(p) ? 4 : /^P2/i.test(p) ? 3 : /^P4/i.test(p) ? 1 : 0;
        const rDga = ahiRank(trafo.dgaAhi), rOil = ahiRank(trafo.oilAhi), rOltc = oltcRank(newOltcPrio);
        trafo.maxRank = Math.max(rDga, rOil, rOltc);
        trafo.combPrio = trafo.maxRank >= 5 ? 'P0 - Emergency' : trafo.maxRank === 4 ? 'P1 - Urgent' : trafo.maxRank === 3 ? 'P2 - Waspada' : trafo.maxRank >= 1 ? 'P4 - Normal' : 'Belum Dinilai';
        if (ket) trafo.oltc.rec = `${ket} (${tgl || '2026'}): BDV ${bdvUlang} kV${airUlang != null ? ', Air ' + airUlang + ' ppm' : ''} (${newOltcPrio}).`;
        matched++;
      }

      if (typeof window.__oilRenderAll === 'function') window.__oilRenderAll();
      const tStr = new Date().toTimeString().slice(0, 5);
      setStatus(`Live Google Sheets • ${tStr} WIB (${matched} OLTC)`, true);
    } catch (e) {
      setStatus(`Mode Offline (${DATA.meta?.generatedAt || ''})`, false);
    } finally {
      syncing = false;
      if (btn) { btn.disabled = false; btn.textContent = 'Live Sync ⚡'; }
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('btnLiveSync');
    if (btn) btn.addEventListener('click', () => runOilLiveSync());
    setTimeout(() => runOilLiveSync(), 400);
    setInterval(() => runOilLiveSync(), 5 * 60 * 1000);
  });
})();
