/* Hong Kong Trail Conquest Passport: Illuminated HK Map + Restore Code + 3000px HD Poster Share Card */
(function () {
  const catalog = window.RIDGE_PASSPORT;
  if (!Array.isArray(catalog)) return;

  const IFC_M = 415;
  const TMS_M = 957;

  function getRank(count) {
    if (count >= 35) return '香港百岳傳奇';
    if (count >= 20) return '四徑挑戰者';
    if (count >= 10) return '山脊旅人';
    if (count >= 3) return '郊遊行者';
    return '山野初哥';
  }

  // Projection for Hong Kong bounding box: lon [113.83, 114.42], lat [22.15, 22.56]
  const HK_BOX = { minLon: 113.82, maxLon: 114.43, minLat: 22.14, maxLat: 22.57 };
  function project(lon, lat, w, h, pad = 28) {
    const x = pad + ((lon - HK_BOX.minLon) / (HK_BOX.maxLon - HK_BOX.minLon)) * (w - pad * 2);
    const y = h - pad - ((lat - HK_BOX.minLat) / (HK_BOX.maxLat - HK_BOX.minLat)) * (h - pad * 2);
    return [x, y];
  }

  function drawTrailMap(canvas, doneSet, isPoster = false) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle topo rings background
    ctx.fillStyle = isPoster ? '#0f271e' : '#0d2019';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(157, 197, 176, 0.09)';
    ctx.lineWidth = isPoster ? 3 : 1;
    for (let r = 1; r <= 7; r++) {
      ctx.beginPath();
      ctx.ellipse(w * 0.52, h * 0.52, w * 0.09 * r, h * 0.07 * r, -0.25, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Region labels
    ctx.fillStyle = 'rgba(183, 211, 196, 0.35)';
    ctx.font = `600 ${isPoster ? 42 : 11}px "Noto Sans TC", sans-serif`;
    const labels = [
      ['大嶼山', 113.94, 22.25],
      ['港島', 114.19, 22.23],
      ['九龍', 114.17, 22.34],
      ['西貢', 114.33, 22.40],
      ['新界北', 114.16, 22.50],
    ];
    for (const [txt, lon, lat] of labels) {
      const [lx, ly] = project(lon, lat, w, h, isPoster ? 90 : 24);
      ctx.fillText(txt, lx, ly);
    }

    // Draw uncompleted trails first
    for (const t of catalog) {
      if (doneSet.has(t.id)) continue;
      ctx.beginPath();
      t.coords.forEach(([lon, lat], i) => {
        const [x, y] = project(lon, lat, w, h, isPoster ? 90 : 24);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = 'rgba(183, 211, 196, 0.25)';
      ctx.lineWidth = isPoster ? 6 : 1.7;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
    }

    // Draw completed trails glowing in Distance Post Orange
    for (const t of catalog) {
      if (!doneSet.has(t.id)) continue;
      ctx.save();
      ctx.beginPath();
      t.coords.forEach(([lon, lat], i) => {
        const [x, y] = project(lon, lat, w, h, isPoster ? 90 : 24);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.shadowColor = '#ff6b35';
      ctx.shadowBlur = isPoster ? 28 : 10;
      ctx.strokeStyle = '#ff6b35';
      ctx.lineWidth = isPoster ? 13 : 3.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.restore();
    }
  }

  let prevKm = 0;
  let prevAscent = 0;
  let lastToggledId = null;

  function animateValue(el, from, to, fmt, ms = 360) {
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || Math.abs(to - from) < 0.01) {
      el.textContent = fmt(to);
      return;
    }
    const start = performance.now();
    function step(now) {
      const p = Math.min(1, (now - start) / ms);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = fmt(from + (to - from) * eased);
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function renderAll() {
    const doneSet = window.RidgeStore.getDone();
    let totalKm = 0;
    let totalAscent = 0;
    for (const t of catalog) {
      if (doneSet.has(t.id)) {
        totalKm += t.km;
        totalAscent += t.ascentM;
      }
    }

    document.getElementById('p-rank').textContent = getRank(doneSet.size);
    document.getElementById('p-count').textContent = `${doneSet.size} / ${catalog.length}`;
    animateValue(document.getElementById('p-km'), prevKm, totalKm, (v) => `${v.toFixed(1)} km`);
    animateValue(document.getElementById('p-ascent'), prevAscent, totalAscent, (v) => `+${Math.round(v).toLocaleString()} m`);
    prevKm = totalKm;
    prevAscent = totalAscent;
    document.getElementById('p-equiv').textContent = `≈ ${(totalAscent / IFC_M).toFixed(1)} 座 IFC`;
    document.getElementById('p-equiv-sub').textContent = `相當於 ${(totalAscent / TMS_M).toFixed(1)} 座大帽山`;

    const mapCanvas = document.getElementById('passport-map-canvas');
    if (mapCanvas) {
      drawTrailMap(mapCanvas, doneSet, false);
      if (lastToggledId && doneSet.has(lastToggledId)) {
        const hit = catalog.find((x) => x.id === lastToggledId);
        if (hit && hit.coords.length) {
          const mid = hit.coords[Math.floor(hit.coords.length / 2)];
          const [px, py] = project(mid[0], mid[1], mapCanvas.width, mapCanvas.height, 24);
          const ctx = mapCanvas.getContext('2d');
          ctx.save();
          ctx.beginPath();
          ctx.arc(px, py, 14, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(255, 185, 158, 0.9)';
          ctx.lineWidth = 2.5;
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // Render grouped checklists
    const groupsEl = document.getElementById('passport-groups');
    const groupOrder = ['麥理浩徑', '衞奕信徑', '港島徑', '鳳凰徑', '精選郊遊徑'];
    groupsEl.innerHTML = groupOrder
      .map((gName) => {
        const items = catalog.filter((t) => t.group === gName);
        const doneCount = items.filter((t) => doneSet.has(t.id)).length;
        const pct = Math.round((doneCount / items.length) * 100);
        return `
        <div class="group-card">
          <div class="group-head">
            <h3>${gName}</h3>
            <span class="badge badge-region">${doneCount} / ${items.length}（${pct}%）</span>
          </div>
          <div class="group-bar"><i style="width:${pct}%"></i></div>
          <div class="check-grid">
            ${items
              .map((t) => {
                const isDone = doneSet.has(t.id);
                return `
              <label class="check-item ${isDone ? 'done' : ''}">
                <input type="checkbox" data-id="${t.id}" ${isDone ? 'checked' : ''}/>
                <div class="check-meta">
                  <strong>${t.name}</strong>
                  <span>${t.start} → ${t.finish} · ${t.km}km · +${t.ascentM}m</span>
                </div>
              </label>`;
              })
              .join('')}
          </div>
        </div>`;
      })
      .join('');

    groupsEl.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
      cb.addEventListener('change', () => {
        lastToggledId = cb.dataset.id;
        window.RidgeStore.toggle(cb.dataset.id);
        renderAll();
      });
    });

    const codeOut = document.getElementById('restore-code-out');
    if (codeOut) codeOut.value = window.RidgeStore.encode(doneSet);
  }

  // Restore code buttons
  const copyBtn = document.getElementById('btn-copy-code');
  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      const code = document.getElementById('restore-code-out').value;
      try {
        await navigator.clipboard.writeText(code);
        copyBtn.textContent = '✓ 已複製還原碼';
        setTimeout(() => (copyBtn.textContent = '複製還原碼'), 1800);
      } catch {
        alert('請手動複製欄位內的還原碼');
      }
    });
  }

  const importBtn = document.getElementById('btn-import-code');
  if (importBtn) {
    importBtn.addEventListener('click', () => {
      const val = document.getElementById('restore-code-in').value;
      const decoded = window.RidgeStore.decode(val);
      if (!decoded) {
        alert('還原碼格式不正確（應以 RIDGE- 開頭）');
        return;
      }
      window.RidgeStore.saveDone(decoded);
      document.getElementById('restore-code-in').value = '';
      renderAll();
    });
  }

  // 3000 x 3750 px Ultra-HD Poster Share Card Generator
  const posterBtn = document.getElementById('btn-make-poster');
  const modal = document.getElementById('poster-modal');
  const previewImg = document.getElementById('poster-preview-img');
  const downloadLink = document.getElementById('poster-download-link');
  const closeModalBtn = document.getElementById('poster-close-btn');

  function generatePoster() {
    const doneSet = window.RidgeStore.getDone();
    let totalKm = 0;
    let totalAscent = 0;
    for (const t of catalog) {
      if (doneSet.has(t.id)) {
        totalKm += t.km;
        totalAscent += t.ascentM;
      }
    }

    const W = 3000;
    const H = 3750;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');

    // Background deep pine gradient
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, '#16382b');
    bgGrad.addColorStop(1, '#0b1e16');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Outer Swiss border frame
    ctx.strokeStyle = 'rgba(246, 245, 240, 0.25)';
    ctx.lineWidth = 6;
    ctx.strokeRect(96, 96, W - 192, H - 192);

    // Header masthead
    ctx.fillStyle = '#e06338';
    ctx.font = '700 46px "JetBrains Mono", monospace';
    ctx.fillText('RIDGE HK · HONG KONG TRAIL PASSPORT', 170, 230);

    ctx.fillStyle = '#f6f5f0';
    ctx.font = '900 132px "Noto Serif TC", serif';
    ctx.fillText('香港山徑征服護照', 170, 395);

    // Rank pill
    const rank = getRank(doneSet.size);
    ctx.fillStyle = 'rgba(217, 83, 38, 0.28)';
    ctx.fillRect(170, 455, 580, 96);
    ctx.strokeStyle = '#e06338';
    ctx.lineWidth = 4;
    ctx.strokeRect(170, 455, 580, 96);
    ctx.fillStyle = '#ffd1bf';
    ctx.font = '700 50px "Noto Sans TC", sans-serif';
    ctx.fillText(`稱號：${rank}`, 215, 520);

    // Illuminated Map Panel
    const mapC = document.createElement('canvas');
    mapC.width = 2660;
    mapC.height = 1750;
    drawTrailMap(mapC, doneSet, true);
    ctx.drawImage(mapC, 170, 620);
    ctx.strokeStyle = 'rgba(246, 245, 240, 0.22)';
    ctx.lineWidth = 4;
    ctx.strokeRect(170, 620, 2660, 1750);

    // Stats Grid (4 cards)
    const stats = [
      ['已征服路線', `${doneSet.size} / ${catalog.length}`],
      ['累計總里程', `${totalKm.toFixed(1)} km`],
      ['累計總爬升', `+${totalAscent.toLocaleString()} m`],
      ['高度換算', `${(totalAscent / IFC_M).toFixed(1)} 座 IFC`],
    ];
    stats.forEach(([label, val], idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 170 + col * 1360;
      const y = 2470 + row * 410;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.fillRect(x, y, 1300, 350);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 4;
      ctx.strokeRect(x, y, 1300, 350);

      ctx.fillStyle = '#a6c7b6';
      ctx.font = '600 48px "Noto Sans TC", sans-serif';
      ctx.fillText(label, x + 70, y + 115);

      ctx.fillStyle = idx === 2 ? '#ff8b5e' : '#ffffff';
      ctx.font = '700 112px "JetBrains Mono", "Noto Sans TC", sans-serif';
      ctx.fillText(val, x + 70, y + 265);
    });

    // Footer
    const today = new Date().toISOString().slice(0, 10);
    ctx.fillStyle = '#8eb09f';
    ctx.font = '500 42px "Noto Sans TC", sans-serif';
    ctx.fillText(`山脊誌 RidgeHK · 資料來源：香港特區政府漁護署及 CSDI 空間數據共享平台 · ${today}`, 170, 3540);

    c.toBlob((blob) => {
      const url = URL.createObjectURL(blob);
      previewImg.src = url;
      downloadLink.href = url;
      downloadLink.download = `ridgehk-passport-${today}.png`;
      modal.classList.add('open');
    }, 'image/png');
  }

  if (posterBtn) posterBtn.addEventListener('click', generatePoster);
  if (closeModalBtn) closeModalBtn.addEventListener('click', () => modal.classList.remove('open'));
  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.classList.remove('open');
    });
  }

  renderAll();
})();
