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
              <button type="button" class="btn btn-ghost" data-del-workout="${w.id}" style="padding:4px 9px;font-size:0.74rem;">刪除</button>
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

  renderAll();
  renderFitnessDash();
})();
