(function () {
  const SS_ID = '185d3NWqWmHNnjIv9GFPtrL2L6MqE6h8XZnVzOGK_nCI';
  const LIVE_TABS = [
    { sheet: 'NOV 2026', label: 'Nov 2026' },
    { sheet: 'DES 2026', label: 'Des 2026' },
  ];

  function parseCsv(text) {
    const rows = [];
    let row = [], val = '', inQ = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQ) {
        if (ch === '"') {
          if (text[i + 1] === '"') { val += '"'; i++; }
          else inQ = false;
        } else val += ch;
      } else {
        if (ch === '"') inQ = true;
        else if (ch === ',') { row.push(val); val = ''; }
        else if (ch === '\r') { /* skip */ }
        else if (ch === '\n') { row.push(val); rows.push(row); row = []; val = ''; }
        else val += ch;
      }
    }
    if (val.length || row.length) { row.push(val); rows.push(row); }
    return rows;
  }

  const normDate = (raw, tabLabel) => {
    const s = String(raw || '').trim();
    if (!s || s === '-') return s;
    if (/^282026-07-28$/.test(s)) return '2026-07-28';
    if (/^20\d{2}-\d{2}-\d{2}$/.test(s)) return s;
    const m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](20\d{2})$/);
    if (m) {
      const a = Number(m[1]), b = Number(m[2]), y = m[3];
      const tabM = /Des/i.test(tabLabel) ? 12 : /Nov/i.test(tabLabel) ? 11 : 0;
      let mo, dy;
      if (a > 12) { dy = a; mo = b; }
      else if (b > 12) { mo = a; dy = b; }
      else if (tabM && a === tabM && b !== tabM) { mo = a; dy = b; }
      else if (tabM && b === tabM && a !== tabM) { dy = a; mo = b; }
      else { dy = a; mo = b; }
      return `${y}-${String(mo).padStart(2, '0')}-${String(dy).padStart(2, '0')}`;
    }
    return s;
  };
  const cell = (r, i) => (r && i < r.length && r[i] != null ? String(r[i]).trim() : '');
  const parseNum = (s) => {
    if (!s) return null;
    const m = String(s).trim().replace(',', '.').match(/-?\d+(\.\d+)?/);
    return m ? Number(m[0]) : null;
  };
  const normUltg = (u) => {
    const s = (u || '').toUpperCase().replace(/\s+/g, ' ').trim();
    if (!s) return '';
    if (/BOOM\s*BARU/.test(s)) return 'ULTG BOOMBARU';
    return s.startsWith('ULTG ') ? s : `ULTG ${s}`;
  };
  const normKey = (gi, bay, kub) =>
    `${(gi || '').toUpperCase().replace(/\s+/g, ' ').trim()}|${(bay || '').toUpperCase().replace(/\s+/g, ' ').trim()}|${(kub || '').toUpperCase().replace(/\s+/g, ' ').trim()}`;

  const calcTevSeverity = (db, ppc) => (db == null || ppc == null || ppc <= 0) ? 0 : Math.round(Math.pow(10, db / 20) * ppc * 10) / 10;
  const isPhasePlotFormed = (s) => {
    const u = (s || '').toUpperCase().trim();
    if (!u || u === '-' || /TIDAK\s*TERBENTUK|NOISE|NORMAL|KOSONG/.test(u)) return false;
    return /TERBENTUK|\bPD\b|VOID|GAP|CORONA|SURFACE|THREE\s*PHASE/.test(u);
  };

  function evalTevOfficial(db, ppc, interp, phasePlot, kes) {
    const uInt = (interp || '').toUpperCase(), uKes = (kes || '').toUpperCase();
    const ppFormed = isPhasePlotFormed(phasePlot);
    const hasAny = db != null || ppc != null || (uInt && uInt !== '-') || (uKes && uKes !== '-' && uKes !== 'DATA KOSONG');
    if (!hasAny) return { lvl: -1, tag: '', isNoise: false };
    if (ppFormed) {
      if ((db != null && db >= 20) || /TINGGI|MENENGAH|LOGAM|KONEKSI|PERBAIKAN/.test(uInt + ' ' + uKes))
        return { lvl: 4, tag: `PRPD Terbentuk (TEV ${db ?? '-'} dB, PPC ${ppc ?? '-'})`, isNoise: false };
      return { lvl: 3, tag: `PRPD Terbentuk (TEV ${db ?? '-'} dB, PPC ${ppc ?? '-'})`, isNoise: false };
    }
    if (/PENGECEKAN\s*&\s*PERBAIKAN|SEGERA\s*TINDAKLANJUTI/.test(uKes))
      return { lvl: 4, tag: `Kesimpulan: ${kes} (TEV ${db ?? '-'} dB, PPC ${ppc ?? '-'})`, isNoise: false };
    if (db != null && ppc != null) {
      if (db < 10 || ppc < 0.5) return { lvl: 0, tag: 'No TEV Detected (EA Tech Matrix)', isNoise: false };
      if (ppc > 30) {
        if (db >= 20) return { lvl: 2, tag: `High PPC (${ppc}) - Dugaan Interference/Noise Eksternal (TEV ${db} dB)`, isNoise: true };
        return { lvl: 0, tag: `Interference / Noise Rendah (TEV ${db} dB, PPC ${ppc})`, isNoise: true };
      }
      if (db >= 30) return { lvl: 4, tag: `${ppc <= 6 ? 'High Risk Internal PD (Void)' : 'Likely Floating Metalwork / Poor Contact'} (TEV ${db} dB, PPC ${ppc})`, isNoise: false };
      if (db >= 20) return { lvl: 3, tag: `${ppc <= 6 ? 'Likely Internal PD Menengah (Void)' : 'Likely Surface PD - Cek Ultrasonic'} (TEV ${db} dB, PPC ${ppc})`, isNoise: false };
      return { lvl: 2, tag: `${ppc <= 6 ? 'Possible Low Internal PD' : 'Possible Low Surface PD'} (TEV ${db} dB, PPC ${ppc})`, isNoise: false };
    }
    if (/UJI\s*1\s*MINGGU|ULTRASOUND\s*SEGERA/.test(uKes)) return { lvl: 3, tag: `${kes} (${interp || 'TEV ' + db + ' dB'})`, isNoise: false };
    if (/TINGGI|LOGAM MENGAMBANG|KONEKSI JELEK|KENDOR/.test(uInt)) return { lvl: 4, tag: `${interp} (TEV ${db ?? '-'} dB)`, isNoise: false };
    if (/MENENGAH/.test(uInt)) return { lvl: 3, tag: `${interp} (TEV ${db ?? '-'} dB)`, isNoise: false };
    if (/DISCHARGE\s*(DI\s*)?PERMUKAAN|SURFACE|RENDAH/.test(uInt)) return { lvl: 2, tag: `${interp} (TEV ${db ?? '-'} dB)`, isNoise: false };
    if (/TIDAK MEMERLUKAN|NOISE|NORMAL/.test(uInt)) return { lvl: 0, tag: 'Normal / Noise', isNoise: true };
    if (db != null) {
      if (db >= 30) return { lvl: 4, tag: `TEV ${db} dB (Zona Merah)`, isNoise: false };
      if (db >= 20) return { lvl: 3, tag: `TEV ${db} dB (Zona Amber)`, isNoise: false };
      if (db >= 10) return { lvl: 2, tag: `TEV ${db} dB (Zona Hijau)`, isNoise: false };
      return { lvl: 0, tag: 'Normal', isNoise: false };
    }
    return { lvl: -1, tag: '', isNoise: false };
  }

  function evalUsOfficial(dbuv, klas, phasePlot, suara, kes) {
    const uK = (klas || '').toUpperCase().trim(), uS = (suara || '').toUpperCase().trim(), uKes = (kes || '').toUpperCase().trim();
    const ppFormed = isPhasePlotFormed(phasePlot);
    const hasAny = dbuv != null || (uK && uK !== '-') || (uS && uS !== '-') || (uKes && uKes !== '-' && uKes !== 'DATA KOSONG');
    if (!hasAny) return { lvl: -1, tag: '' };
    const isPdKlas = /\bPD\b|CORONA|TRACKING|ARCING|DISCHARGE/.test(uK);
    const isPdSuara = (uS === 'ADA' || /\bPD\b|CRACKL|CORONA|DESIS|TRACKING/.test(uS));
    const isPdKes = /SEGERA\s*TINDAKLANJUTI|PERBAIKAN/.test(uKes);
    const isCheckInput = /CEK\s*KEMBALI\s*KLASIFIKASI/.test(uKes) && !isPdKlas && dbuv == null;
    if (isCheckInput) return { lvl: 3, tag: 'Verifikasi Ulang Input Ultrasonic (dBuV kosong, Klas=Noise namun PRPD/Suara terisi)' };
    if (isPdKlas || ppFormed || isPdSuara || isPdKes) {
      const cues = [];
      if (isPdKlas) cues.push('Klas=PD');
      if (ppFormed) cues.push('PRPD Terbentuk');
      if (isPdSuara) cues.push(`Suara=${suara}`);
      return { lvl: 4, tag: `Ultrasonic Surface PD (${dbuv ?? '-'} dBuV; ${cues.join(', ')})` };
    }
    return { lvl: 0, tag: 'Ultrasonic Noise' };
  }

  function evalRfctOfficial(pc0, pc800, pc1500, phasePlot, analisa, kes) {
    const uA = (analisa || '').toUpperCase(), uK = (kes || '').toUpperCase();
    const ppFormed = isPhasePlotFormed(phasePlot);
    const hasAny = pc0 != null || pc800 != null || pc1500 != null || (uA && uA !== '-') || (uK && uK !== '-' && uK !== 'DATA KOSONG');
    if (!hasAny) return { lvl: -1, tag: '' };
    if (ppFormed && !/NOISE|NORMAL/.test(uA)) return { lvl: 4, tag: `RFCT Kabel PRPD Terbentuk (${pc0 ?? '-'} pC)` };
    if (/TINGGI|KRITIS|BURUK|SEGERA|PERBAIKAN/.test(uA + ' ' + uK)) return { lvl: 4, tag: `RFCT Kabel PD Tinggi (${pc0 ?? '-'} pC)` };
    if (/MENENGAH|WASPADA|\bPD\b/.test(uA) && !/TIDAK|NOISE|NORMAL/.test(uA)) return { lvl: 3, tag: `RFCT Kabel Indikasi PD (${pc0 ?? '-'} pC)` };
    return { lvl: 0, tag: 'RFCT Noise/Normal' };
  }

  function parseRow(row) {
    const comps = [
      { name: 'Komp. Bawah', tevDb: parseNum(cell(row, 11)), tevPpc: parseNum(cell(row, 12)), tevInt: cell(row, 13), tevPp: cell(row, 14), tevKes: cell(row, 15), usVal: parseNum(cell(row, 16)), usKlas: cell(row, 17), usPp: cell(row, 18), usSuara: cell(row, 19), usKes: cell(row, 20), rfct: null, rfct800: null, rfct1500: null, rfctPp: '', rfctAn: '', rfctKes: '' },
      { name: 'Komp. PMT',   tevDb: parseNum(cell(row, 21)), tevPpc: parseNum(cell(row, 22)), tevInt: cell(row, 23), tevPp: cell(row, 24), tevKes: cell(row, 25), usVal: parseNum(cell(row, 26)), usKlas: cell(row, 27), usPp: cell(row, 28), usSuara: cell(row, 29), usKes: cell(row, 30), rfct: null, rfct800: null, rfct1500: null, rfctPp: '', rfctAn: '', rfctKes: '' },
      { name: 'Busbar',      tevDb: parseNum(cell(row, 31)), tevPpc: parseNum(cell(row, 32)), tevInt: cell(row, 33), tevPp: cell(row, 34), tevKes: cell(row, 35), usVal: parseNum(cell(row, 36)), usKlas: cell(row, 37), usPp: cell(row, 38), usSuara: cell(row, 39), usKes: cell(row, 40), rfct: null, rfct800: null, rfct1500: null, rfctPp: '', rfctAn: '', rfctKes: '' },
      { name: 'Kabel Power', tevDb: parseNum(cell(row, 47)), tevPpc: parseNum(cell(row, 48)), tevInt: cell(row, 49), tevPp: cell(row, 50), tevKes: cell(row, 51), usVal: parseNum(cell(row, 52)), usKlas: cell(row, 53), usPp: cell(row, 54), usSuara: cell(row, 55), usKes: cell(row, 56), rfct: parseNum(cell(row, 41)), rfct800: parseNum(cell(row, 42)), rfct1500: parseNum(cell(row, 43)), rfctPp: cell(row, 44), rfctAn: cell(row, 45), rfctKes: cell(row, 46) },
    ];
    let maxTev = null, maxUs = null, maxRfct = null, maxSev = 0, hasAny = false;
    let lvl4 = 0, lvl3 = 0, lvl2 = 0, usPd = 0, noiseChk = 0;
    const activeComps = new Set(), triggers = [];
    for (const c of comps) {
      const tRes = evalTevOfficial(c.tevDb, c.tevPpc, c.tevInt, c.tevPp, c.tevKes);
      const uRes = evalUsOfficial(c.usVal, c.usKlas, c.usPp, c.usSuara, c.usKes);
      const rRes = c.name === 'Kabel Power' ? evalRfctOfficial(c.rfct, c.rfct800, c.rfct1500, c.rfctPp, c.rfctAn, c.rfctKes) : { lvl: -1, tag: '' };
      const sev = calcTevSeverity(c.tevDb, c.tevPpc);
      c.sev = sev;
      if (sev > maxSev) maxSev = sev;
      if (c.tevDb != null) { hasAny = true; if (maxTev == null || c.tevDb > maxTev) maxTev = c.tevDb; }
      if (c.usVal != null) { hasAny = true; if (maxUs == null || c.usVal > maxUs) maxUs = c.usVal; }
      if (c.rfct != null)  { hasAny = true; if (maxRfct == null || c.rfct > maxRfct) maxRfct = c.rfct; }
      if (tRes.lvl >= 0 || uRes.lvl >= 0 || rRes.lvl >= 0) hasAny = true;
      if (uRes.lvl >= 4) { usPd++; lvl4++; triggers.push(`${c.name}: ${uRes.tag}`); }
      else if (uRes.lvl === 3) { lvl3++; triggers.push(`${c.name}: ${uRes.tag}`); }
      if (tRes.lvl >= 4) { lvl4++; triggers.push(`${c.name}: ${tRes.tag}`); }
      else if (tRes.lvl === 3) { lvl3++; triggers.push(`${c.name}: ${tRes.tag}`); }
      else if (tRes.lvl === 2) { lvl2++; if (tRes.isNoise) noiseChk++; triggers.push(`${c.name}: ${tRes.tag}`); }
      if (rRes.lvl >= 4) { lvl4++; triggers.push(`${c.name}: ${rRes.tag}`); }
      else if (rRes.lvl === 3) { lvl3++; triggers.push(`${c.name}: ${rRes.tag}`); }
      const cMax = Math.max(tRes.lvl, uRes.lvl, rRes.lvl);
      if (cMax >= 3 || (cMax === 2 && !tRes.isNoise)) activeComps.add(c.name);
    }
    let prio = 'Belum Diukur', score = 0, status = 'Belum Diukur';
    if (hasAny) {
      if (usPd > 0 || lvl4 > 0) {
        prio = 'P0 - Kritis'; score = 100;
        status = usPd > 0 ? 'Kritis (Ultrasonic Surface PD Aktif)' : 'Kritis (TEV Merah ≥30 dB / PRPD Terbentuk)';
      } else if (lvl3 >= 1) { prio = 'P1 - Urgent'; score = 30; status = lvl3 >= 2 ? 'Urgent (TEV Amber 20–29 dB di ≥2 Kompartemen — Cek Ultrasonic)' : 'Urgent (TEV Amber 20–29 dB & PPC 0.5–30)'; }
      else if (lvl2 >= 1) { prio = 'P2 - Waspada'; score = 10; status = (noiseChk === lvl2) ? 'Waspada (Cek Noise Eksternal PPC>30)' : 'Waspada (TEV Hijau 10-19 dB / Low PD)'; }
      else { prio = 'P4 - Normal'; score = 1; status = 'Normal (No TEV / Noise)'; }
    }
    return { hasAny, tgl: cell(row, 10), maxTev, maxUs, maxRfct, maxSev, prio, score, status, usPd, activeComps: [...activeComps], triggers, comps };
  }

  function setStatus(txt, ok) {
    const el = document.getElementById('genTime');
    if (el) {
      el.innerHTML = `<span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:${ok ? '#22c55e' : '#f59e0b'};margin-right:5px;vertical-align:middle"></span>${txt}`;
    }
  }

  let syncing = false;
  async function runLiveSync(manual) {
    const DATA = window.PD_DASHBOARD_DATA;
    if (!DATA || syncing) return;
    syncing = true;
    const btn = document.getElementById('btnLiveSync');
    if (btn) { btn.disabled = true; btn.textContent = 'Menarik...'; }
    setStatus('Menarik data live dari Google Sheets...', false);

    try {
      const assetMap = new Map(DATA.assets.map(a => [normKey(a.gi, a.bay, a.kub), a]));
      const mLabels = DATA.monthLabels || [];
      let updatedCount = 0;

      for (const tab of LIVE_TABS) {
        const url = `https://docs.google.com/spreadsheets/d/${SS_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(tab.sheet)}&_ts=${Date.now()}`;
        const resp = await fetch(url, { cache: 'no-store' });
        if (!resp.ok) continue;
        const rows = parseCsv(await resp.text());
        const mIdx = mLabels.indexOf(tab.label);

        let mMeas = 0, mUn = 0, mp0 = 0, mp1 = 0, mp2 = 0, mp4 = 0;
        for (let r = 0; r < rows.length; r++) {
          const row = rows[r];
          const gi = cell(row, 3), bay = cell(row, 4), kub = cell(row, 5);
          if (!gi || !kub || cell(row, 0) === 'Contoh' || /^GI\/GITET$/i.test(gi) || /^Nama/i.test(kub)) continue;
          const p = parseRow(row);
          if (p.hasAny) {
            mMeas++;
            if (p.prio === 'P0 - Kritis') mp0++;
            else if (p.prio === 'P1 - Urgent') mp1++;
            else if (p.prio === 'P2 - Waspada') mp2++;
            else if (p.prio === 'P4 - Normal') mp4++;
          } else mUn++;

          const key = normKey(gi, bay, kub);
          let a = assetMap.get(key);
          if (!a) {
            a = {
              ultg: normUltg(cell(row, 2)), gi, bay, kub,
              merk: cell(row, 6), type: cell(row, 7), thn: cell(row, 9),
              lastMonth: '-', tgl: '-', prio: 'Belum Diukur', score: 0, status: 'Belum Diukur', trend: '-',
              maxTev: null, maxUs: null, maxRfct: null, maxSev: 0, comps: [], analisa: '', rekom: '',
              tevHist: mLabels.map(() => null), usHist: mLabels.map(() => null), sevHist: mLabels.map(() => null), rfctHist: mLabels.map(() => null),
              monthly: [], detail: []
            };
            DATA.assets.push(a);
            assetMap.set(key, a);
          }

          if (p.hasAny) {
            if (mIdx >= 0) {
              a.tevHist[mIdx] = p.maxTev;
              a.usHist[mIdx] = p.maxUs;
              a.sevHist[mIdx] = p.maxSev || 0;
              a.rfctHist[mIdx] = p.maxRfct;
            }
            const cleanTgl = normDate(p.tgl, tab.label) || '-';
            const mRec = {
              m: tab.label, tgl: cleanTgl, p: p.prio, t: p.maxTev, u: p.maxUs, s: p.maxSev || 0, r: p.maxRfct, st: p.status,
              d: p.comps.filter(c => c.tevDb != null || c.tevPpc != null || c.usVal != null || c.rfct != null)
                .map(c => ({ n: c.name, tev: c.tevDb, ppc: c.tevPpc, sev: c.sev, tpp: c.tevPp, us: c.usVal, uk: c.usKlas, uss: c.usSuara, rf: c.rfct }))
            };
            const existIdx = (a.monthly || []).findIndex(x => x.m === tab.label);
            if (existIdx >= 0) a.monthly[existIdx] = mRec; else a.monthly.push(mRec);

            // Update latest fields when this tab is latest
            a.lastMonth = tab.label;
            a.tgl = p.tgl || a.tgl || '-';
            a.prio = p.prio; a.score = p.score; a.status = p.status;
            a.maxTev = p.maxTev; a.maxUs = p.maxUs; a.maxRfct = p.maxRfct; a.maxSev = p.maxSev;
            a.comps = p.activeComps;
            a.analisa = p.triggers.length ? p.triggers.join('; ') : `Normal sesuai Matriks EA Tech (TEV maks ${p.maxTev ?? '-'} dB, PPC <0.5 / Noise, Ultrasonic Noise).`;
            a.detail = p.comps.map(c => ({ n: c.name, tev: c.tevDb, ppc: c.tevPpc, sev: c.sev, ti: c.tevInt, tpp: c.tevPp, tkes: c.tevKes, us: c.usVal, uk: c.usKlas, upp: c.usPp, uss: c.usSuara, rf: c.rfct, rpp: c.rfctPp, ra: c.rfctAn }));
            const nonNull = a.tevHist.filter(v => v != null);
            if (nonNull.length >= 2) {
              const delta = nonNull[nonNull.length - 1] - nonNull[nonNull.length - 2];
              a.trend = delta >= 3 ? 'NAIK' : delta <= -3 ? 'TURUN' : 'STABIL';
            }
            updatedCount++;
          }
        }
        const msEntry = (DATA.monthlySummary || []).find(x => x.label === tab.label);
        if (msEntry) { msEntry.measured = mMeas; msEntry.unmeasured = mUn; msEntry.p0 = mp0; msEntry.p1 = mp1; msEntry.p2 = mp2; msEntry.p4 = mp4; }
      }

      DATA.assets.sort((a, b) => (b.score - a.score) || ((b.maxSev ?? 0) - (a.maxSev ?? 0)) || ((b.maxTev ?? -999) - (a.maxTev ?? -999)) || a.gi.localeCompare(b.gi) || a.kub.localeCompare(b.kub));
      const mt = document.getElementById('metaTotal');
      if (mt) mt.textContent = DATA.assets.length;
      if (typeof window.__pdRenderAll === 'function') window.__pdRenderAll();

      const tStr = new Date().toTimeString().slice(0, 5);
      setStatus(`Live Google Sheets • ${tStr} WIB`, true);
    } catch (e) {
      setStatus(`Mode Offline (data.js: ${DATA.generatedAt})`, false);
    } finally {
      syncing = false;
      if (btn) { btn.disabled = false; btn.textContent = 'Live Sync ⚡'; }
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('btnLiveSync');
    if (btn) btn.addEventListener('click', () => runLiveSync(true));
    setTimeout(() => runLiveSync(false), 400);
    setInterval(() => runLiveSync(false), 5 * 60 * 1000);
  });
})();
