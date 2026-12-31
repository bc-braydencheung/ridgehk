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

  // Projection for Hong Kong bounding box: lon [113.82, 114.43], lat [22.14, 22.57]
  const HK_BOX = { minLon: 113.82, maxLon: 114.43, minLat: 22.14, maxLat: 22.57 };
  function project(lon, lat, w, h, pad = 28) {
    const x = pad + ((lon - HK_BOX.minLon) / (HK_BOX.maxLon - HK_BOX.minLon)) * (w - pad * 2);
    const y = h - pad - ((lat - HK_BOX.minLat) / (HK_BOX.maxLat - HK_BOX.minLat)) * (h - pad * 2);
    return [x, y];
  }

  // Simplified Hong Kong landmass silhouettes (WGS84 lon, lat) for crisp coastal relief
  const HK_LANDMASSES = [
    // New Territories + Kowloon + Sai Kung Peninsula
    [
      [113.91, 22.38], [113.95, 22.43], [114.01, 22.49], [114.07, 22.52],
      [114.13, 22.55], [114.22, 22.55], [114.29, 22.53], [114.34, 22.48],
      [114.39, 22.43], [114.38, 22.36], [114.32, 22.32], [114.30, 22.27],
      [114.26, 22.29], [114.23, 22.30], [114.18, 22.29], [114.16, 22.31],
      [114.12, 22.36], [114.06, 22.36], [113.98, 22.36], [113.91, 22.38],
    ],
    // Hong Kong Island
    [
      [114.12, 22.28], [114.16, 22.29], [114.22, 22.29], [114.26, 22.26],
      [114.25, 22.21], [114.21, 22.20], [114.16, 22.24], [114.13, 22.26],
      [114.12, 22.28],
    ],
    // Lantau Island
    [
      [113.84, 22.23], [113.86, 22.27], [113.92, 22.29], [113.98, 22.32],
      [114.04, 22.34], [114.05, 22.30], [114.01, 22.26], [114.00, 22.22],
      [113.94, 22.22], [113.88, 22.20], [113.84, 22.23],
    ],
    // Chek Lap Kok
    [
      [113.89, 22.30], [113.93, 22.32], [113.95, 22.30], [113.91, 22.29],
    ],
    // Lamma Island
    [
      [114.10, 22.23], [114.13, 22.23], [114.14, 22.19], [114.11, 22.18],
    ],
    // Cheung Chau
    [
      [114.02, 22.22], [114.04, 22.22], [114.04, 22.20], [114.02, 22.20],
    ],
  ];

  const GROUP_COLORS = {
    '麥理浩徑': { dim: 'rgba(52, 211, 153, 0.42)', lit: '#34d399', glow: '#10b981', core: '#ecfdf5' },
    '衞奕信徑': { dim: 'rgba(56, 189, 248, 0.42)', lit: '#38bdf8', glow: '#0284c7', core: '#f0f9ff' },
    '港島徑': { dim: 'rgba(251, 191, 36, 0.46)', lit: '#fbbf24', glow: '#f59e0b', core: '#fffbeb' },
    '鳳凰徑': { dim: 'rgba(251, 113, 133, 0.44)', lit: '#fb7185', glow: '#f43f5e', core: '#fff1f2' },
    '精選郊遊徑': { dim: 'rgba(255, 148, 92, 0.40)', lit: '#ff7846', glow: '#ff5a1f', core: '#fff7ed' },
  };

  const HK_PEAKS = [
    ['大帽山 957m', 114.123, 22.408, 'right'],
    ['鳳凰山 934m', 113.919, 22.251, 'left'],
    ['大東山 869m', 113.953, 22.255, 'right'],
    ['馬鞍山 702m', 114.252, 22.409, 'right'],
    ['太平山 552m', 114.146, 22.276, 'right'],
    ['獅子山 495m', 114.187, 22.353, 'right'],
  ];

  let selectedMapTrailId = null;
  let previewProgress = null; // null when idle, 0..1 during full-HK light wave
  let previewRaf = null;

  function drawTrailMap(canvas, doneSet, isPoster = false, waveCutoffLon = null, animSec = 0) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const pad = isPoster ? 90 : 32;
    const sc = isPoster ? 3 : 1.35;
    ctx.clearRect(0, 0, w, h);

    // 1. Deep ocean radial gradient backdrop
    const seaGrad = ctx.createRadialGradient(w * 0.52, h * 0.48, w * 0.05, w * 0.52, h * 0.5, w * 0.72);
    seaGrad.addColorStop(0, '#0c242b');
    seaGrad.addColorStop(0.6, '#07181e');
    seaGrad.addColorStop(1, '#040e13');
    ctx.fillStyle = seaGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle lat/lon cartographic grid
    ctx.strokeStyle = 'rgba(130, 198, 178, 0.06)';
    ctx.lineWidth = isPoster ? 2 : 1;
    for (let lon = 113.9; lon <= 114.4; lon += 0.1) {
      const [gx] = project(lon, HK_BOX.minLat, w, h, pad);
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
      ctx.stroke();
    }
    for (let lat = 22.2; lat <= 22.5; lat += 0.1) {
      const [, gy] = project(HK_BOX.minLon, lat, w, h, pad);
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
      ctx.stroke();
    }

    // Subtle concentric topographic radar rings
    ctx.strokeStyle = 'rgba(157, 212, 188, 0.065)';
    ctx.lineWidth = isPoster ? 2.5 : 1;
    for (let r = 1; r <= 6; r++) {
      ctx.beginPath();
      ctx.ellipse(w * 0.52, h * 0.48, w * 0.095 * r, h * 0.08 * r, -0.22, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 2. Raised Hong Kong landmass silhouettes with emerald-pine gradient & luminous coastline
    const landGrad = ctx.createLinearGradient(0, 0, w, h);
    landGrad.addColorStop(0, '#1c4d3b');
    landGrad.addColorStop(0.55, '#13372a');
    landGrad.addColorStop(1, '#0e2a20');
    for (const poly of HK_LANDMASSES) {
      ctx.save();
      ctx.beginPath();
      poly.forEach(([lon, lat], i) => {
        const [x, y] = project(lon, lat, w, h, pad);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.shadowColor = 'rgba(52, 211, 153, 0.18)';
      ctx.shadowBlur = isPoster ? 24 : 12;
      ctx.fillStyle = landGrad;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(167, 226, 198, 0.34)';
      ctx.lineWidth = isPoster ? 3 : 1.35;
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.restore();
    }

    // Region labels (soft watermarked)
    ctx.fillStyle = 'rgba(196, 228, 212, 0.34)';
    ctx.font = `700 ${isPoster ? 38 : 13}px "Noto Sans TC", sans-serif`;
    ctx.textAlign = 'center';
    const labels = [
      ['大嶼山', 113.94, 22.27],
      ['香港島', 114.19, 22.22],
      ['九龍', 114.18, 22.33],
      ['西貢', 114.34, 22.38],
      ['新界北', 114.16, 22.52],
    ];
    for (const [txt, lon, lat] of labels) {
      const [lx, ly] = project(lon, lat, w, h, pad);
      ctx.fillText(txt, lx, ly);
    }

    // Helper: is trail lit (real completion OR inside full-HK preview light wave)
    const isLit = (t) => {
      if (doneSet.has(t.id)) return true;
      if (waveCutoffLon !== null && t.coords && t.coords.length) {
        const mid = t.coords[Math.floor(t.coords.length / 2)];
        return mid[0] <= waveCutoffLon;
      }
      return false;
    };

    // 3. Draw uncompleted trails first in colour-coded Four Great Trails silk threads + gentle flowing shimmer
    for (let idx = 0; idx < catalog.length; idx++) {
      const t = catalog[idx];
      if (isLit(t)) continue;
      const pal = GROUP_COLORS[t.group] || GROUP_COLORS['精選郊遊徑'];
      ctx.save();
      ctx.beginPath();
      t.coords.forEach(([lon, lat], i) => {
        const [x, y] = project(lon, lat, w, h, pad);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = pal.dim;
      ctx.lineWidth = isPoster ? 6 : 2.1;
      ctx.stroke();
      if (!isPoster) {
        ctx.setLineDash([10, 34]);
        ctx.lineDashOffset = -(animSec * 22 + idx * 13);
        ctx.shadowColor = pal.glow;
        ctx.shadowBlur = 7;
        ctx.strokeStyle = pal.lit;
        ctx.globalAlpha = 0.62;
        ctx.lineWidth = 2.3;
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4. Draw completed / preview-lit trails with breathing neon bloom + flowing energy stream + travelling comet bead
    for (let idx = 0; idx < catalog.length; idx++) {
      const t = catalog[idx];
      if (!isLit(t)) continue;
      const pal = GROUP_COLORS[t.group] || GROUP_COLORS['精選郊遊徑'];
      const pulse = isPoster ? 0.5 : 0.5 + 0.5 * Math.sin(animSec * 2.8 + idx * 0.7);
      ctx.save();
      ctx.beginPath();
      t.coords.forEach(([lon, lat], i) => {
        const [x, y] = project(lon, lat, w, h, pad);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // Pass 1: Breathing outer neon bloom
      ctx.shadowColor = pal.glow;
      ctx.shadowBlur = isPoster ? 32 : 13 + pulse * 9;
      ctx.strokeStyle = pal.lit;
      ctx.lineWidth = isPoster ? 13 : 4.1 + pulse * 0.9;
      ctx.stroke();
      // Pass 2: White-hot inner core
      ctx.shadowBlur = isPoster ? 8 : 5;
      ctx.strokeStyle = pal.core;
      ctx.lineWidth = isPoster ? 4.2 : 1.5;
      ctx.stroke();
      // Pass 3: Flowing energy light stream + gliding comet spark
      if (!isPoster && t.coords.length >= 2) {
        ctx.setLineDash([14, 24]);
        ctx.lineDashOffset = -(animSec * 46 + idx * 17);
        ctx.shadowColor = '#ffffff';
        ctx.shadowBlur = 10;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.setLineDash([]);
        const u = ((animSec * 0.28 + idx * 0.19) % 1);
        const fIdx = u * (t.coords.length - 1);
        const i0 = Math.floor(fIdx);
        const i1 = Math.min(t.coords.length - 1, i0 + 1);
        const frac = fIdx - i0;
        const lon = t.coords[i0][0] + (t.coords[i1][0] - t.coords[i0][0]) * frac;
        const lat = t.coords[i0][1] + (t.coords[i1][1] - t.coords[i0][1]) * frac;
        const [bx, by] = project(lon, lat, w, h, pad);
        ctx.beginPath();
        ctx.arc(bx, by, 3.6, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.shadowColor = pal.lit;
        ctx.shadowBlur = 12;
        ctx.fill();
      }
      ctx.restore();
    }

    // 5. Highlight currently tapped/selected trail on interactive map
    if (!isPoster && selectedMapTrailId) {
      const sel = catalog.find((x) => x.id === selectedMapTrailId);
      if (sel && sel.coords.length) {
        ctx.save();
        ctx.beginPath();
        sel.coords.forEach(([lon, lat], i) => {
          const [x, y] = project(lon, lat, w, h, pad);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.shadowColor = '#fde68a';
        ctx.shadowBlur = 16;
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 4.6;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();
        ctx.restore();
      }
    }

    // 6. Famous Hong Kong peak beacons with gentle breathing radar halo
    for (let pIdx = 0; pIdx < HK_PEAKS.length; pIdx++) {
      const [label, lon, lat, side] = HK_PEAKS[pIdx];
      const [px, py] = project(lon, lat, w, h, pad);
      const pPulse = isPoster ? 0 : Math.sin(animSec * 2.4 + pIdx * 1.1) * 2.6;
      ctx.save();
      // Soft beacon halo
      ctx.beginPath();
      ctx.arc(px, py, isPoster ? 14 : 8.5 + pPulse, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(253, 224, 71, 0.24)';
      ctx.fill();
      // Crisp mountain triangle marker
      const r = isPoster ? 8 : 5;
      ctx.beginPath();
      ctx.moveTo(px, py - r);
      ctx.lineTo(px + r, py + r * 0.85);
      ctx.lineTo(px - r, py + r * 0.85);
      ctx.closePath();
      ctx.fillStyle = '#fde047';
      ctx.fill();
      // Peak label pill (left/right offset to avoid overlap on Lantau)
      ctx.font = `700 ${isPoster ? 28 : 16}px "Noto Sans TC", sans-serif`;
      ctx.textAlign = side === 'left' ? 'right' : 'left';
      ctx.fillStyle = 'rgba(254, 249, 195, 0.92)';
      ctx.shadowColor = 'rgba(4, 14, 19, 0.95)';
      ctx.shadowBlur = 5;
      const dx = side === 'left' ? -(isPoster ? 16 : 9) : (isPoster ? 16 : 9);
      ctx.fillText(label, px + dx, py + (isPoster ? 9 : 5));
      ctx.restore();
    }

    // 7. Sweeping radar light beam during preview animation
    if (!isPoster && waveCutoffLon !== null) {
      const [bx] = project(waveCutoffLon, 22.3, w, h, pad);
      const beam = ctx.createLinearGradient(bx - 56, 0, bx + 6, 0);
      beam.addColorStop(0, 'rgba(253, 224, 71, 0)');
      beam.addColorStop(0.85, 'rgba(253, 224, 71, 0.24)');
      beam.addColorStop(1, 'rgba(255, 255, 255, 0.55)');
      ctx.fillStyle = beam;
      ctx.fillRect(Math.max(0, bx - 56), 0, 62, h);
    }

    // 8. Top-right conquest progress badge inside canvas
    if (!isPoster) {
      const litCount = waveCutoffLon !== null ? catalog.filter(isLit).length : doneSet.size;
      const pct = Math.round((litCount / Math.max(1, catalog.length)) * 100);
      ctx.save();
      ctx.font = '700 18px "JetBrains Mono", "Noto Sans TC", sans-serif';
      const txt = waveCutoffLon !== null ? `預覽全港制霸 ${litCount}/${catalog.length}` : `已點亮 ${litCount}/${catalog.length} (${pct}%)`;
      const tw = ctx.measureText(txt).width + 28;
      const bx = w - tw - 18;
      const by = 16;
      ctx.fillStyle = 'rgba(6, 20, 24, 0.84)';
      ctx.strokeStyle = 'rgba(154, 214, 182, 0.42)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(bx, by, tw, 36, 18) : ctx.rect(bx, by, tw, 36);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = waveCutoffLon !== null ? '#fde047' : '#a7f3d0';
      ctx.textAlign = 'center';
      ctx.fillText(txt, bx + tw / 2, by + 24);
      ctx.restore();
    }
    void sc;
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

    // Render Four Great Hong Kong Trails Progress Bars
    const fourEl = document.getElementById('four-trails-bars');
    if (fourEl) {
      const majors = ['麥理浩徑', '衞奕信徑', '港島徑', '鳳凰徑'];
      fourEl.innerHTML = majors
        .map((gName) => {
          const items = catalog.filter((t) => t.group === gName);
          const doneCnt = items.filter((t) => doneSet.has(t.id)).length;
          const pct = items.length ? Math.round((doneCnt / items.length) * 100) : 0;
          return `
            <div class="four-trail-row">
              <div class="four-trail-meta">
                <span>${gName}</span>
                <strong>${doneCnt}/${items.length} 段 · ${pct}%</strong>
              </div>
              <div class="four-trail-track"><div class="four-trail-fill ${pct >= 100 ? 'complete' : ''}" style="width:${pct}%;"></div></div>
            </div>`;
        })
        .join('');
    }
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
    const RF = window.RidgeFitness;
    const wkList = RF ? RF.getWorkouts() : [];
    const baseCalc = RF ? RF.calcMetrics({ distKm: totalKm, ascentM: totalAscent, mode: 'hike' }) : { kcal: 0, steps: 0 };
    const extraKcal = wkList.reduce((s, w) => s + (w.kcal || 0), 0);
    const totalKcalPoster = Math.max(baseCalc.kcal, extraKcal);
    const stats = [
      ['已征服路線', `${doneSet.size} / ${catalog.length}`],
      ['累計總里程', `${totalKm.toFixed(1)} km`],
      ['累計總爬升', `+${totalAscent.toLocaleString()} m`],
      ['累計燃燒能量', `${totalKcalPoster.toLocaleString()} kcal`],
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
      latestPosterBlob = blob;
      latestPosterName = `ridgehk-passport-${today}.png`;
      const url = URL.createObjectURL(blob);
      previewImg.src = url;
      downloadLink.href = url;
      downloadLink.download = latestPosterName;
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

  // Fitness Dashboard, Weekly Calorie Goal Ring, Badges, Quick Log & GPX/JSON Import-Export
  const RF = window.RidgeFitness;
  const goalInput = document.getElementById('goal-kcal-input');
  const weightInput = document.getElementById('pass-weight-input');
  const goalRingFg = document.getElementById('goal-ring-fg');
  const goalPctEl = document.getElementById('goal-ring-pct');
  const goalSubEl = document.getElementById('goal-ring-sub');
  const elTotKcal = document.getElementById('fit-tot-kcal');
  const elTotSteps = document.getElementById('fit-tot-steps');
  const elStreak = document.getElementById('fit-streak');
  const elFood = document.getElementById('fit-food-equiv');
  const elBadgeWall = document.getElementById('badge-wall');
  const elWorkoutList = document.getElementById('workout-log-list');
  const ioMsg = document.getElementById('io-status-msg');

  function getCombinedTotals(doneSet) {
    const workouts = RF ? RF.getWorkouts() : [];
    const loggedSlugs = new Set(workouts.map((w) => w.slug).filter(Boolean));
    let km = 0;
    let asc = 0;
    let kcal = 0;
    let steps = 0;
    for (const w of workouts) {
      km += Number(w.distKm) || 0;
      asc += Number(w.ascentM) || 0;
      kcal += Number(w.kcal) || 0;
      steps += Number(w.steps) || 0;
    }
    for (const t of catalog) {
      if (doneSet.has(t.id) && !loggedSlugs.has(t.slug)) {
        km += Number(t.lenKm) || 0;
        asc += Number(t.ascentM) || 0;
        if (RF) {
          const m = RF.calcMetrics({ distKm: t.lenKm, ascentM: t.ascentM, mode: 'hike' });
          kcal += m.kcal;
          steps += m.steps;
        }
      }
    }
    return { km, ascentM: Math.round(asc), kcal: Math.round(kcal), steps: Math.round(steps), workouts };
  }

  function renderFitnessDash() {
    if (!RF) return;
    const doneSet = window.RidgeStore.getDone();
    const totals = getCombinedTotals(doneSet);
    const goal = RF.getKcalGoal();
    const wkKcal = RF.getWeeklyKcal(totals.workouts);
    const pct = Math.min(100, Math.round((wkKcal / Math.max(1, goal)) * 100));
    const C = 2 * Math.PI * 54;
    if (goalRingFg) {
      goalRingFg.setAttribute('stroke-dasharray', String(C.toFixed(1)));
      goalRingFg.setAttribute('stroke-dashoffset', String((C * (1 - pct / 100)).toFixed(1)));
      goalRingFg.classList.toggle('done', pct >= 100);
    }
    if (goalPctEl) goalPctEl.textContent = `${pct}%`;
    if (goalSubEl) {
      goalSubEl.textContent =
        pct >= 100
          ? `🎉 本週已燃燒 ${wkKcal.toLocaleString()} / ${goal.toLocaleString()} kcal（已達標！）`
          : `本週已燃燒 ${wkKcal.toLocaleString()} / ${goal.toLocaleString()} kcal（尚差 ${(goal - wkKcal).toLocaleString()} kcal）`;
    }
    if (elTotKcal) elTotKcal.textContent = `${totals.kcal.toLocaleString()} kcal`;
    if (elTotSteps) elTotSteps.textContent = `${totals.steps.toLocaleString()} 步`;
    if (elStreak) elStreak.textContent = `${RF.computeStreakWeeks(totals.workouts)} 週`;
    if (elFood) elFood.textContent = `🍽 累計能量 ${RF.foodEquiv(totals.kcal)}`;

    // Render 12-Week Activity Calendar Heatmap (84 days)
    const hmEl = document.getElementById('workout-heatmap');
    const hmSum = document.getElementById('heatmap-summary');
    if (hmEl) {
      const byDay = new Map();
      for (const w of totals.workouts) {
        const day = (w.date || '').slice(0, 10);
        if (!day) continue;
        const cur = byDay.get(day) || { kcal: 0, count: 0 };
        cur.kcal += Number(w.kcal) || 0;
        cur.count += 1;
        byDay.set(day, cur);
      }
      const today = new Date();
      today.setHours(12, 0, 0, 0);
      const cells = [];
      let activeDays = 0;
      let total12wKcal = 0;
      for (let i = 83; i >= 0; i--) {
        const d = new Date(today.getTime() - i * 86400000);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const info = byDay.get(key) || { kcal: 0, count: 0 };
        if (info.kcal > 0) {
          activeDays++;
          total12wKcal += info.kcal;
        }
        const lv = info.kcal === 0 ? 0 : info.kcal < 250 ? 1 : info.kcal < 500 ? 2 : info.kcal < 900 ? 3 : 4;
        const tip = info.count ? `${key}：${Math.round(info.kcal).toLocaleString()} kcal（${info.count} 次運動）` : `${key}：無運動紀錄`;
        cells.push(`<span class="hm-cell hm-lv${lv}" title="${tip}" aria-label="${tip}"></span>`);
      }
      hmEl.innerHTML = cells.join('');
      if (hmSum) {
        hmSum.textContent =
          activeDays > 0
            ? `近 12 週活躍 ${activeDays} 日 · 累計 ${Math.round(total12wKcal).toLocaleString()} kcal`
            : '近 12 週活躍 0 日（完成或記錄運動即時亮燈）';
      }
    }

    const badges = RF.evaluateBadges(totals, [...doneSet], totals.workouts);
    if (elBadgeWall) {
      elBadgeWall.innerHTML = badges
        .map(
          (b) => `
          <div class="badge-item ${b.unlocked ? 'unlocked' : ''}">
            <div class="badge-icon">${b.icon}</div>
            <div class="badge-name">${b.name}</div>
            <div class="badge-desc">${b.desc}</div>
          </div>`
        )
        .join('');
    }

    if (elWorkoutList) {
      const clearBtn = document.getElementById('btn-clear-workouts');
      if (clearBtn) clearBtn.hidden = !totals.workouts.length;
      if (!totals.workouts.length) {
        elWorkoutList.innerHTML = '<div style="font-size:0.84rem;color:var(--ink-muted);">暫未有詳細運動紀錄——你可以喺下方新增步行／跑步／行山紀錄，或直接匯入 GPX 檔！</div>';
      } else {
        elWorkoutList.innerHTML = totals.workouts
          .slice(0, 25)
          .map((w) => {
            const m = RF.MODES[w.mode] || RF.MODES.hike;
            return `
            <div class="workout-row">
              <div>
                <strong>${m.icon} ${w.title}</strong>
                <div style="font-size:0.74rem;color:var(--ink-muted);">${w.date} · ${m.label} · ${w.distKm} km · +${w.ascentM} m · ${w.steps.toLocaleString()} 步 · <strong style="color:var(--orange);">${w.kcal} kcal</strong></div>
              </div>
              <button type="button" class="btn btn-ghost" data-del-workout="${w.id}" style="padding:5px 10px;font-size:0.75rem;white-space:nowrap;flex-shrink:0;">刪除</button>
            </div>`;
          })
          .join('');
        elWorkoutList.querySelectorAll('[data-del-workout]').forEach((btn) => {
          btn.addEventListener('click', () => {
            RF.deleteWorkout(btn.dataset.delWorkout);
            renderFitnessDash();
          });
        });
      }
    }
  }

  if (goalInput && RF) {
    goalInput.value = String(RF.getKcalGoal());
    goalInput.addEventListener('change', () => {
      RF.setKcalGoal(goalInput.value);
      renderFitnessDash();
    });
  }
  if (weightInput && RF) {
    weightInput.value = String(RF.getWeight());
    weightInput.addEventListener('change', () => {
      RF.setWeight(weightInput.value);
      renderFitnessDash();
    });
  }

  // Play Motivational Celebration Animation on demand
  const playCelBtn = document.getElementById('btn-play-celebrate');
  if (playCelBtn && RF) {
    playCelBtn.addEventListener('click', () => {
      const doneSet = window.RidgeStore.getDone();
      const totals = getCombinedTotals(doneSet);
      const unlocked = RF.evaluateBadges(totals, [...doneSet], totals.workouts).filter((b) => b.unlocked);
      RF.playCelebration({
        title: '你的香港山野運動總戰績',
        mode: totals.workouts[0]?.mode || 'hike',
        distKm: totals.km,
        ascentM: totals.ascentM,
        kcal: totals.kcal,
        steps: totals.steps,
        badges: unlocked.slice(0, 5),
        cheer: unlocked.length
          ? `已解鎖 ${unlocked.length} / 10 款香港成就勳章，繼續燃燒每一公里！`
          : '踏出第一步就已經贏咗，今日就去行山、步行或慢跑打卡！',
      });
    });
  }

  // Quick Manual Logger (Hike / Walk / Run)
  const quickForm = document.getElementById('quick-log-form');
  if (quickForm && RF) {
    quickForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const mode = document.getElementById('ql-mode').value;
      const title = document.getElementById('ql-title').value.trim() || `${RF.MODES[mode]?.label || '運動'}紀錄`;
      const distKm = Number(document.getElementById('ql-km').value) || 0;
      const ascentM = Number(document.getElementById('ql-asc').value) || 0;
      if (distKm <= 0) return;
      const calc = RF.calcMetrics({ distKm, ascentM, mode });
      const item = RF.addWorkout({ mode, title, distKm, ascentM, kcal: calc.kcal, steps: calc.steps, source: 'manual' });
      document.getElementById('ql-title').value = '';
      renderFitnessDash();
      const wkKcal = RF.getWeeklyKcal(RF.getWorkouts());
      const goal = RF.getKcalGoal();
      RF.playCelebration({
        title: `已紀錄：${item.title}`,
        mode,
        distKm: item.distKm,
        ascentM: item.ascentM,
        kcal: item.kcal,
        steps: item.steps,
        cheer:
          wkKcal >= goal
            ? `🎉 本週已達標 ${wkKcal.toLocaleString()} / ${goal.toLocaleString()} kcal！太強啦！`
            : `本週進度：${wkKcal.toLocaleString()} / ${goal.toLocaleString()} kcal，保持呢股節奏！`,
      });
    });
  }

  // GPX File Import with Auto Trail Matching
  const gpxInput = document.getElementById('gpx-import-input');
  if (gpxInput && RF) {
    gpxInput.addEventListener('change', async () => {
      const file = gpxInput.files?.[0];
      if (!file) return;
      const text = await file.text();
      const parsed = RF.parseGpx(text);
      if (!parsed) {
        if (ioMsg) ioMsg.textContent = '未能解析此 GPX 檔（請確認包含 <trkpt> 座標）。';
        return;
      }
      const mode = document.getElementById('gpx-import-mode')?.value || 'hike';
      const calc = RF.calcMetrics({ distKm: parsed.distKm, ascentM: parsed.ascentM, mode });
      const item = RF.addWorkout({
        title: parsed.title,
        date: parsed.date,
        mode,
        distKm: parsed.distKm,
        ascentM: parsed.ascentM,
        durationMin: parsed.durationMin,
        kcal: calc.kcal,
        steps: calc.steps,
        source: 'gpx',
      });

      // Auto-match official trails within ~800m of trackpoints
      const doneSet = window.RidgeStore.getDone();
      const matchedNames = [];
      const samplePts = parsed.points.filter((_, i) => i % Math.max(1, Math.floor(parsed.points.length / 40)) === 0);
      for (const t of catalog) {
        if (doneSet.has(t.id) || !t.coords?.length) continue;
        const mid = t.coords[Math.floor(t.coords.length / 2)];
        const hit = samplePts.some((p) => RF.haversineM(p.lon, p.lat, mid[0], mid[1]) < 850);
        if (hit) {
          doneSet.add(t.id);
          matchedNames.push(t.name);
        }
      }
      if (matchedNames.length) window.RidgeStore.saveDone(doneSet);
      renderAll();
      renderFitnessDash();
      gpxInput.value = '';

      if (ioMsg) {
        ioMsg.textContent = `✓ 已匯入「${item.title}」（${item.distKm} km · ${item.kcal} kcal）` + (matchedNames.length ? `，並自動亮燈配對：${matchedNames.join('、')}` : '');
      }
      RF.playCelebration({
        title: `GPX 匯入成功：${item.title}`,
        mode,
        distKm: item.distKm,
        ascentM: item.ascentM,
        kcal: item.kcal,
        steps: item.steps,
        cheer: matchedNames.length ? `自動幫你點亮官方山徑：${matchedNames.join('、')}！` : '軌跡已加入你的運動總戰績！',
      });
    });
  }

  // Full JSON Backup Export & Import
  const exportJsonBtn = document.getElementById('btn-export-json');
  const jsonImportInput = document.getElementById('json-import-input');
  if (exportJsonBtn && RF) {
    exportJsonBtn.addEventListener('click', () => {
      const data = RF.exportBackupJson();
      const blob = new Blob([data], { type: 'application/json' });
      const u = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = u;
      a.download = `ridgehk-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 2000);
      if (ioMsg) ioMsg.textContent = '✓ 已匯出完整山脊誌 JSON 備份檔。';
    });
  }
  if (jsonImportInput && RF) {
    jsonImportInput.addEventListener('change', async () => {
      const file = jsonImportInput.files?.[0];
      if (!file) return;
      try {
        const res = RF.importBackupJson(await file.text());
        renderAll();
        renderFitnessDash();
        if (ioMsg) ioMsg.textContent = `✓ 已還原備份：${res.passportCount} 條山徑打卡、${res.workoutCount} 筆運動紀錄。`;
      } catch {
        if (ioMsg) ioMsg.textContent = 'JSON 備份檔格式不正確，請確認檔案。';
      }
      jsonImportInput.value = '';
    });
  }

  // Download Transparent Passport Sticker PNG (for IG Story / WhatsApp overlay)
  const stickerBtn = document.getElementById('btn-make-sticker');
  if (stickerBtn && RF && RF.downloadTransparentSticker) {
    stickerBtn.addEventListener('click', () => {
      const done = window.RidgeStore.getDone();
      const doneTrails = catalog.filter((t) => done.has(t.id));
      const km = doneTrails.reduce((s, t) => s + t.km, 0);
      const asc = doneTrails.reduce((s, t) => s + t.ascentM, 0);
      const totals = getCombinedTotals(done);
      const polylines = catalog.map((t) => ({
        coords: t.coords || [],
        highlight: done.has(t.id),
      }));
      RF.downloadTransparentSticker({
        eyebrow: `HONG KONG TRAIL PASSPORT · ${getRank(doneTrails.length)}`,
        title: `已征服 ${doneTrails.length} / ${catalog.length} 條山徑`,
        subtitle: `累計爬升相當於 ${(asc / IFC_M).toFixed(1)} 座 IFC`,
        stats: [
          ['累計里程', `${km.toFixed(1)} km`],
          ['累計爬升', `+${asc.toLocaleString()} m`],
          ['消耗能量', `${totals.kcal.toLocaleString()} kcal`],
          ['估算步數', `${totals.steps.toLocaleString()} 步`],
        ],
        polylines,
        filename: `ridgehk-passport-sticker-${new Date().toISOString().slice(0, 10)}.png`,
      });
    });
  }

  // Share Passport Summary to WhatsApp
  const shareWaBtn = document.getElementById('btn-share-wa');
  if (shareWaBtn) {
    shareWaBtn.addEventListener('click', () => {
      const done = window.RidgeStore.getDone();
      const doneTrails = catalog.filter((t) => done.has(t.id));
      const km = doneTrails.reduce((s, t) => s + t.km, 0);
      const asc = doneTrails.reduce((s, t) => s + t.ascentM, 0);
      const ifc = (asc / IFC_M).toFixed(1);
      const tms = (asc / TMS_M).toFixed(1);
      const rank = getRank(doneTrails.length);
      const workouts = RF ? RF.getWorkouts() : [];
      const totKcal = workouts.reduce((s, w) => s + (Number(w.kcal) || 0), 0);
      const totSteps = workouts.reduce((s, w) => s + (Number(w.steps) || 0), 0);
      const lines = [
        `【山脊誌 RidgeHK · 我的香港山野戰績】`,
        `稱號：${rank}`,
        `已征服山徑：${doneTrails.length} / ${catalog.length} 條（累計 ${km.toFixed(1)} km）`,
        `累計總爬升：+${asc.toLocaleString()} m（約 ${ifc} 座 IFC / ${tms} 座大帽山）`,
      ];
      if (totKcal > 0) {
        lines.push(`累計運動消耗：${totKcal.toLocaleString()} kcal · 約 ${totSteps.toLocaleString()} 步`);
      }
      lines.push(`免費記錄你的香港山野護照：https://ridgehk.org/passport/`);
      window.open(`https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`, '_blank', 'noopener');
    });
  }
  let latestPosterBlob = null;
  let latestPosterName = 'ridgehk-passport.png';
  const posterWaBtn = document.getElementById('poster-whatsapp-btn');
  const mainWaBtn = document.getElementById('btn-share-wa');
  if (posterWaBtn) {
    posterWaBtn.addEventListener('click', async () => {
      if (latestPosterBlob && typeof File !== 'undefined' && navigator.share) {
        const file = new File([latestPosterBlob], latestPosterName, { type: 'image/png' });
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({
              files: [file],
              title: '山脊誌 RidgeHK · 香港山徑征服護照',
              text: '我的香港山野征服戰績海報（https://ridgehk.org/passport/）',
            });
            return;
          } catch (err) {
            if (err && err.name === 'AbortError') return;
          }
        }
      }
      if (downloadLink && downloadLink.href) downloadLink.click();
      if (mainWaBtn) mainWaBtn.click();
    });
  }

  // Reset All Passport & Workout Records (with confirmation)
  const resetBtn = document.getElementById('btn-reset-passport');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      if (!window.confirm('確定要重置全部山徑打卡、運動紀錄與每週卡路里數據嗎？（建議先匯出 JSON 備份，此操作無法復原）')) {
        return;
      }
      window.RidgeStore.saveDone(new Set());
      localStorage.removeItem('ridgehk_workouts_v1');
      prevKm = 0;
      prevAscent = 0;
      renderAll();
      renderFitnessDash();
      if (ioMsg) ioMsg.textContent = '✓ 已重置全部本地山徑打卡及運動紀錄。';
    });
  }

  // One-tap Clear All Recent Workouts (keeps 53-trail checkmarks intact)
  const clearWorkoutsBtn = document.getElementById('btn-clear-workouts');
  if (clearWorkoutsBtn && RF) {
    clearWorkoutsBtn.addEventListener('click', () => {
      const n = RF.getWorkouts().length;
      if (!n) return;
      if (!window.confirm(`確定要一次過清除全部 ${n} 條最近運動紀錄嗎？（不會影響已打卡的 ${catalog.length} 條山徑）`)) {
        return;
      }
      RF.clearWorkouts();
      renderFitnessDash();
    });
  }

  // Interactive Hong Kong 53-Trail Map: direct tap to preview / toggle + Full-HK Light Wave Preview
  const mapCanvasEl = document.getElementById('passport-map-canvas');
  const pmapHud = document.getElementById('pmap-hud');
  const pmapHudTitle = document.getElementById('pmap-hud-title');
  const pmapHudMeta = document.getElementById('pmap-hud-meta');
  const pmapHudToggle = document.getElementById('pmap-hud-toggle');
  const previewBtn = document.getElementById('btn-pmap-preview');

  function syncMapHud() {
    if (!pmapHud || !selectedMapTrailId) return;
    const t = catalog.find((x) => x.id === selectedMapTrailId);
    if (!t) {
      pmapHud.hidden = true;
      return;
    }
    const done = window.RidgeStore.getDone().has(t.id);
    pmapHud.hidden = false;
    if (pmapHudTitle) pmapHudTitle.textContent = `${t.group} · ${t.name}`;
    if (pmapHudMeta) pmapHudMeta.textContent = `${t.km.toFixed(1)} km · +${t.ascentM} m · ${done ? '已征服' : '未打卡'}`;
    if (pmapHudToggle) {
      pmapHudToggle.textContent = done ? '取消打卡' : '一鍵打卡';
      pmapHudToggle.classList.toggle('is-done', done);
    }
  }

  if (mapCanvasEl) {
    mapCanvasEl.addEventListener('click', (ev) => {
      const rect = mapCanvasEl.getBoundingClientRect();
      const cx = ((ev.clientX - rect.left) / rect.width) * mapCanvasEl.width;
      const cy = ((ev.clientY - rect.top) / rect.height) * mapCanvasEl.height;
      let best = null;
      let bestDist = 34;
      for (const t of catalog) {
        const pts = t.coords || [];
        for (let i = 0; i < pts.length; i++) {
          const [px, py] = project(pts[i][0], pts[i][1], mapCanvasEl.width, mapCanvasEl.height, 32);
          const d = Math.hypot(cx - px, cy - py);
          if (d < bestDist) {
            bestDist = d;
            best = t;
          }
        }
      }
      if (best) {
        selectedMapTrailId = best.id;
        syncMapHud();
        drawTrailMap(mapCanvasEl, window.RidgeStore.getDone(), false, null);
      }
    });
  }

  if (pmapHudToggle) {
    pmapHudToggle.addEventListener('click', () => {
      if (!selectedMapTrailId) return;
      const done = window.RidgeStore.getDone();
      const adding = !done.has(selectedMapTrailId);
      if (adding) done.add(selectedMapTrailId);
      else done.delete(selectedMapTrailId);
      window.RidgeStore.saveDone(done);
      lastToggledId = adding ? selectedMapTrailId : null;
      renderAll();
      renderFitnessDash();
      syncMapHud();
    });
  }

  if (previewBtn && mapCanvasEl) {
    const stopPreview = () => {
      if (previewRaf) cancelAnimationFrame(previewRaf);
      previewRaf = null;
      previewProgress = null;
      previewBtn.setAttribute('aria-pressed', 'false');
      previewBtn.textContent = '預覽全港亮燈';
      drawTrailMap(mapCanvasEl, window.RidgeStore.getDone(), false, null);
    };

    previewBtn.addEventListener('click', () => {
      if (previewRaf || previewProgress !== null) {
        stopPreview();
        return;
      }
      previewBtn.setAttribute('aria-pressed', 'true');
      previewBtn.textContent = '停止預覽';
      const doneSet = window.RidgeStore.getDone();
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        previewProgress = 1;
        drawTrailMap(mapCanvasEl, doneSet, false, HK_BOX.maxLon + 0.05);
        setTimeout(stopPreview, 2400);
        return;
      }
      const start = performance.now();
      const sweepMs = 1900;
      const holdMs = 1700;
      const totalMs = sweepMs + holdMs;
      const tick = (now) => {
        const elapsed = now - start;
        if (elapsed >= totalMs) {
          stopPreview();
          return;
        }
        const p = Math.min(1, elapsed / sweepMs);
        const eased = 1 - Math.pow(1 - p, 2.2);
        const cutoffLon = HK_BOX.minLon + (HK_BOX.maxLon - HK_BOX.minLon + 0.04) * eased;
        previewProgress = p;
        drawTrailMap(mapCanvasEl, doneSet, false, cutoffLon, now / 1000);
        previewRaf = requestAnimationFrame(tick);
      };
      previewRaf = requestAnimationFrame(tick);
    });
  }

  // Continuous ambient flowing-glow animation for the Hong Kong 53-trail map (auto-pauses offscreen)
  if (mapCanvasEl && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    let mapInView = true;
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries) => {
        mapInView = entries.some((e) => e.isIntersecting);
      }, { threshold: 0.05 });
      io.observe(mapCanvasEl);
    }
    let lastDraw = 0;
    const ambientTick = (now) => {
      if (mapInView && !document.hidden && !previewRaf && now - lastDraw >= 36) {
        lastDraw = now;
        drawTrailMap(mapCanvasEl, window.RidgeStore.getDone(), false, null, now / 1000);
      }
      requestAnimationFrame(ambientTick);
    };
    requestAnimationFrame(ambientTick);
  }

  renderAll();
  renderFitnessDash();
})();
