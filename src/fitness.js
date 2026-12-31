(() => {
  const WORKOUTS_KEY = 'ridgehk_workouts_v1';
  const WEIGHT_KEY = 'ridgehk_weight_kg';
  const GOAL_KCAL_KEY = 'ridgehk_goal_kcal_v1';
  const PASSPORT_KEY = 'ridgehk_passport_v1';

  const MODES = {
    hike: { label: '行山', en: 'Hiking', icon: '⛰', stepsPerKm: 1380, stepAsc: 4.2, kcalKm: 0.92, kcalAsc: 0.0085 },
    walk: { label: '步行', en: 'Walking', icon: '🚶', stepsPerKm: 1320, stepAsc: 2.8, kcalKm: 0.72, kcalAsc: 0.006 },
    run: { label: '跑步', en: 'Running', icon: '🏃', stepsPerKm: 1050, stepAsc: 2.2, kcalKm: 1.12, kcalAsc: 0.0095 },
  };

  function getWeight() {
    const v = Number(localStorage.getItem(WEIGHT_KEY));
    return v >= 35 && v <= 160 ? v : 65;
  }

  function setWeight(kg) {
    const v = Math.min(160, Math.max(35, Math.round(Number(kg) || 65)));
    localStorage.setItem(WEIGHT_KEY, String(v));
    return v;
  }

  function getKcalGoal() {
    const v = Number(localStorage.getItem(GOAL_KCAL_KEY));
    return v >= 300 && v <= 20000 ? v : 2000;
  }

  function setKcalGoal(kcal) {
    const v = Math.min(20000, Math.max(300, Math.round(Number(kcal) || 2000)));
    localStorage.setItem(GOAL_KCAL_KEY, String(v));
    return v;
  }

  function getWeeklyKcal(workouts) {
    const now = new Date();
    const day = (now.getDay() + 6) % 7;
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - day);
    const monIso = monday.toISOString().slice(0, 10);
    return (workouts || []).reduce((sum, w) => (w.date >= monIso ? sum + (Number(w.kcal) || 0) : sum), 0);
  }

  function calcMetrics({ distKm = 0, ascentM = 0, mode = 'hike', weightKg = getWeight() }) {
    const m = MODES[mode] || MODES.hike;
    const d = Math.max(0, Number(distKm) || 0);
    const a = Math.max(0, Number(ascentM) || 0);
    const w = Math.max(35, Number(weightKg) || 65);
    const kcal = Math.round(w * (d * m.kcalKm + a * m.kcalAsc));
    const steps = Math.round(d * m.stepsPerKm + a * m.stepAsc);
    return { kcal, steps, mode: MODES[mode] ? mode : 'hike', label: m.label, icon: m.icon };
  }

  function foodEquiv(kcal) {
    const k = Math.max(0, Number(kcal) || 0);
    if (k < 120) return `約 ${(k / 220).toFixed(1)} 杯絲襪奶茶`;
    const bolo = (k / 360).toFixed(1);
    const wonton = (k / 300).toFixed(1);
    return `≈ ${bolo} 個菠蘿油 ／ ${wonton} 碗雲吞麵`;
  }

  function getWorkouts() {
    try {
      const arr = JSON.parse(localStorage.getItem(WORKOUTS_KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  function saveWorkouts(arr) {
    localStorage.setItem(WORKOUTS_KEY, JSON.stringify(arr.slice(0, 300)));
  }

  function addWorkout(entry) {
    const list = getWorkouts();
    const item = {
      id: entry.id || `w_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      date: entry.date || new Date().toISOString().slice(0, 10),
      mode: MODES[entry.mode] ? entry.mode : 'hike',
      title: String(entry.title || '香港戶外運動').slice(0, 60),
      slug: entry.slug || '',
      distKm: Number((Number(entry.distKm) || 0).toFixed(2)),
      ascentM: Math.round(Number(entry.ascentM) || 0),
      durationMin: Math.round(Number(entry.durationMin) || 0),
      kcal: Math.round(Number(entry.kcal) || 0),
      steps: Math.round(Number(entry.steps) || 0),
      source: entry.source || 'manual',
    };
    if (!item.kcal || !item.steps) {
      const calc = calcMetrics({ distKm: item.distKm, ascentM: item.ascentM, mode: item.mode });
      if (!item.kcal) item.kcal = calc.kcal;
      if (!item.steps) item.steps = calc.steps;
    }
    list.unshift(item);
    saveWorkouts(list);
    return item;
  }

  function deleteWorkout(id) {
    saveWorkouts(getWorkouts().filter((w) => w.id !== id));
  }

  function computeStreakWeeks(workouts) {
    if (!workouts.length) return 0;
    const weekKey = (iso) => {
      const d = new Date(iso + 'T00:00:00');
      if (isNaN(d)) return '';
      const day = (d.getDay() + 6) % 7;
      d.setDate(d.getDate() - day);
      return d.toISOString().slice(0, 10);
    };
    const weeks = new Set(workouts.map((w) => weekKey(w.date)).filter(Boolean));
    let streak = 0;
    const cur = new Date();
    const day = (cur.getDay() + 6) % 7;
    cur.setDate(cur.getDate() - day);
    for (let i = 0; i < 52; i++) {
      const k = cur.toISOString().slice(0, 10);
      if (weeks.has(k)) {
        streak++;
      } else if (i > 0) {
        break;
      }
      cur.setDate(cur.getDate() - 7);
    }
    return streak;
  }

  function evaluateBadges(totals, checkedIds, workouts) {
    const idSet = new Set(checkedIds || []);
    const hkCount = [...idSet].filter((id) => id.startsWith('hk_')).length;
    const modesUsed = new Set((workouts || []).map((w) => w.mode));
    if (idSet.size > 0) modesUsed.add('hike');
    return [
      { id: 'first', name: '起步山行', desc: '完成首次打卡或運動紀錄', icon: '🥾', unlocked: idSet.size >= 1 || workouts.length >= 1 },
      { id: 'step10k', name: '萬步達人', desc: '累計達 10,000 步', icon: '👟', unlocked: totals.steps >= 10000 },
      { id: 'step100k', name: '十萬步征途', desc: '累計達 100,000 步', icon: '🔥', unlocked: totals.steps >= 100000 },
      { id: 'kcal1k', name: '千卡燃脂王', desc: '累計消耗 ≥ 1,000 kcal', icon: '⚡', unlocked: totals.kcal >= 1000 },
      { id: 'kcal5k', name: '五千卡能量爐', desc: '累計消耗 ≥ 5,000 kcal', icon: '💥', unlocked: totals.kcal >= 5000 },
      { id: 'tms', name: '大帽山高度', desc: '累計爬升 ≥ 957 m', icon: '⛰', unlocked: totals.ascentM >= 957 },
      { id: 'fuji', name: '富士山挑戰', desc: '累計爬升 ≥ 3,776 m', icon: '🗻', unlocked: totals.ascentM >= 3776 },
      { id: 'tri', name: '三棲運動員', desc: '齊集行山＋步行＋跑步紀錄', icon: '🏅', unlocked: modesUsed.has('hike') && modesUsed.has('walk') && modesUsed.has('run') },
      { id: 'hk3', name: '港島山脊控', desc: '完成 ≥ 3 條港島徑路段', icon: '🌊', unlocked: hkCount >= 3 },
      { id: 'ten', name: '全港遠征者', desc: '征服 ≥ 10 條官方山徑', icon: '🧭', unlocked: idSet.size >= 10 },
    ];
  }

  function haversineM(lon1, lat1, lon2, lat2) {
    const R = 6371000;
    const toRad = (d) => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
  }

  function parseGpx(xmlText) {
    const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
    const nameEl = doc.querySelector('trk > name, metadata > name');
    const name = nameEl?.textContent?.trim() || '匯入 GPX 運動軌跡';
    const pts = Array.from(doc.querySelectorAll('trkpt, rtept')).map((el) => ({
      lat: Number(el.getAttribute('lat')),
      lon: Number(el.getAttribute('lon')),
      ele: el.querySelector('ele') ? Number(el.querySelector('ele').textContent) : null,
      time: el.querySelector('time') ? Date.parse(el.querySelector('time').textContent) : null,
    })).filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon));

    if (pts.length < 2) return null;
    let distM = 0;
    let ascentM = 0;
    let lastEle = pts[0].ele;
    for (let i = 1; i < pts.length; i++) {
      distM += haversineM(pts[i - 1].lon, pts[i - 1].lat, pts[i].lon, pts[i].lat);
      if (pts[i].ele != null && lastEle != null) {
        const diff = pts[i].ele - lastEle;
        if (diff > 3) {
          ascentM += diff;
          lastEle = pts[i].ele;
        } else if (diff < -3) {
          lastEle = pts[i].ele;
        }
      } else if (pts[i].ele != null) {
        lastEle = pts[i].ele;
      }
    }
    const firstT = pts.find((p) => Number.isFinite(p.time))?.time;
    const lastT = [...pts].reverse().find((p) => Number.isFinite(p.time))?.time;
    const durationMin = firstT && lastT && lastT > firstT ? Math.round((lastT - firstT) / 60000) : Math.round((distM / 1000) * 18);
    const date = firstT ? new Date(firstT).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10);

    return {
      title: name,
      date,
      distKm: Number((distM / 1000).toFixed(2)),
      ascentM: Math.round(ascentM),
      durationMin,
      points: pts,
    };
  }

  function exportBackupJson() {
    let passport = [];
    try {
      passport = JSON.parse(localStorage.getItem(PASSPORT_KEY) || '[]');
    } catch {}
    return JSON.stringify(
      {
        app: 'RidgeHK',
        version: 1,
        exportedAt: new Date().toISOString(),
        weightKg: getWeight(),
        kcalGoal: getKcalGoal(),
        passport,
        workouts: getWorkouts(),
      },
      null,
      2
    );
  }

  function importBackupJson(rawText) {
    const obj = JSON.parse(rawText);
    if (!obj || typeof obj !== 'object') throw new Error('格式不正確');
    if (Array.isArray(obj.passport)) {
      const existing = JSON.parse(localStorage.getItem(PASSPORT_KEY) || '[]');
      const merged = [...new Set([...existing, ...obj.passport])];
      localStorage.setItem(PASSPORT_KEY, JSON.stringify(merged));
    }
    if (Array.isArray(obj.workouts)) {
      const existing = getWorkouts();
      const ids = new Set(existing.map((w) => w.id));
      const merged = [...existing, ...obj.workouts.filter((w) => w && !ids.has(w.id))];
      saveWorkouts(merged);
    }
    if (obj.weightKg) setWeight(obj.weightKg);
    if (obj.kcalGoal) setKcalGoal(obj.kcalGoal);
    return {
      passportCount: JSON.parse(localStorage.getItem(PASSPORT_KEY) || '[]').length,
      workoutCount: getWorkouts().length,
    };
  }

  // Playable Motivational Celebration Animation Modal
  function playCelebration({
    title = '山野運動完成！',
    mode = 'hike',
    distKm = 0,
    ascentM = 0,
    kcal = 0,
    steps = 0,
    badges = [],
    cheer = '每一步都算數，你已經比尋日嘅自己更強！',
  } = {}) {
    const existing = document.getElementById('ridge-celebrate-modal');
    if (existing) existing.remove();

    const m = MODES[mode] || MODES.hike;
    const modal = document.createElement('div');
    modal.id = 'ridge-celebrate-modal';
    modal.className = 'celebrate-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.innerHTML = `
      <canvas id="celebrate-canvas" class="celebrate-canvas" aria-hidden="true"></canvas>
      <div class="celebrate-card">
        <div class="celebrate-badge-top">${m.icon} ${m.label}戰績達成</div>
        <h2 class="celebrate-title">${title}</h2>
        <p class="celebrate-cheer">${cheer}</p>
        <div class="celebrate-grid">
          <div class="celebrate-stat"><strong id="cel-kcal">0</strong><span>消耗卡路里 (kcal)</span></div>
          <div class="celebrate-stat"><strong id="cel-steps">0</strong><span>估算步數</span></div>
          <div class="celebrate-stat"><strong id="cel-km">0.0</strong><span>距離 (km)</span></div>
          <div class="celebrate-stat"><strong id="cel-asc">+0</strong><span>總爬升 (m)</span></div>
        </div>
        <div class="celebrate-food">🍽 ${foodEquiv(kcal)}</div>
        ${
          badges.length
            ? `<div class="celebrate-unlocked">${badges.map((b) => `<span class="cel-chip">${b.icon} ${b.name}</span>`).join('')}</div>`
            : ''
        }
        <div class="celebrate-actions">
          <button type="button" class="btn btn-primary" id="cel-replay">▶ 再播一次激勵動畫</button>
          <button type="button" class="btn btn-ghost" id="cel-sticker">✨ 下載透明貼紙 PNG</button>
          <button type="button" class="btn btn-wa" id="cel-wa">分享至 WhatsApp</button>
          <button type="button" class="btn btn-ghost" id="cel-close">收起</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const canvas = modal.querySelector('#celebrate-canvas');
    const ctx = canvas.getContext('2d');
    let rafId = 0;

    function animateNumbers() {
      const dur = reduced ? 0 : 950;
      const t0 = performance.now();
      const elK = modal.querySelector('#cel-kcal');
      const elS = modal.querySelector('#cel-steps');
      const elD = modal.querySelector('#cel-km');
      const elA = modal.querySelector('#cel-asc');
      function step(now) {
        const p = dur === 0 ? 1 : Math.min(1, (now - t0) / dur);
        const e = 1 - Math.pow(1 - p, 3);
        elK.textContent = Math.round(kcal * e).toLocaleString();
        elS.textContent = Math.round(steps * e).toLocaleString();
        elD.textContent = (distKm * e).toFixed(2);
        elA.textContent = `+${Math.round(ascentM * e)}`;
        if (p < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    }

    function runParticles() {
      cancelAnimationFrame(rafId);
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      if (reduced) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        return;
      }
      const colors = ['#d95326', '#f2a65a', '#52d18c', '#f6f5f0', '#ffd166'];
      const parts = Array.from({ length: 85 }, () => {
        const angle = Math.random() * Math.PI * 2;
        const speed = 2.5 + Math.random() * 7.5;
        return {
          x: canvas.width / 2,
          y: canvas.height * 0.42,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 3.2,
          size: 4 + Math.random() * 6,
          rot: Math.random() * 6.28,
          vrot: (Math.random() - 0.5) * 0.25,
          color: colors[Math.floor(Math.random() * colors.length)],
          alpha: 1,
        };
      });
      let frame = 0;
      function draw() {
        frame++;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        let alive = 0;
        for (const p of parts) {
          p.x += p.vx;
          p.y += p.vy;
          p.vy += 0.16;
          p.vx *= 0.99;
          p.rot += p.vrot;
          if (frame > 55) p.alpha = Math.max(0, p.alpha - 0.018);
          if (p.alpha > 0) {
            alive++;
            ctx.save();
            ctx.globalAlpha = p.alpha;
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            ctx.fillStyle = p.color;
            ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
            ctx.restore();
          }
        }
        if (alive > 0 && document.body.contains(modal)) {
          rafId = requestAnimationFrame(draw);
        }
      }
      rafId = requestAnimationFrame(draw);
    }

    animateNumbers();
    runParticles();

    modal.querySelector('#cel-replay').addEventListener('click', () => {
      animateNumbers();
      runParticles();
    });
    modal.querySelector('#cel-sticker').addEventListener('click', () => {
      downloadTransparentSticker({
        eyebrow: `RIDGEHK · ${m.en.toUpperCase()} ACHIEVEMENT`,
        title,
        stats: [
          ['距離', `${Number(distKm).toFixed(2)} km`],
          ['總爬升', `+${Math.round(ascentM)} m`],
          ['消耗能量', `${Math.round(kcal).toLocaleString()} kcal`],
          ['估算步數', `${Math.round(steps).toLocaleString()} 步`],
        ],
        filename: `ridgehk-sticker-${new Date().toISOString().slice(0, 10)}.png`,
      });
    });
    function renderCelebrationCardBlob() {
      return new Promise((resolve) => {
        const W = 1080;
        const H = 1350;
        const c = document.createElement('canvas');
        c.width = W;
        c.height = H;
        const ctx = c.getContext('2d');

        // Deep pine background gradient
        const bg = ctx.createLinearGradient(0, 0, W, H);
        bg.addColorStop(0, '#173b2d');
        bg.addColorStop(1, '#0c231a');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);

        // Subtle topographic rings
        ctx.strokeStyle = 'rgba(157, 212, 188, 0.08)';
        ctx.lineWidth = 2;
        for (let r = 1; r <= 6; r++) {
          ctx.beginPath();
          ctx.ellipse(W * 0.5, H * 0.34, r * 125, r * 95, -0.2, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Gold hairline outer frame
        ctx.strokeStyle = 'rgba(242, 166, 90, 0.38)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(48, 48, W - 96, H - 96, 44) : ctx.rect(48, 48, W - 96, H - 96);
        ctx.stroke();

        // Top badge pill
        const badgeTxt = `▲ ${m.label}戰績達成`;
        ctx.font = '700 32px "Noto Sans TC", sans-serif';
        const bw = ctx.measureText(badgeTxt).width + 64;
        ctx.fillStyle = 'rgba(242, 166, 90, 0.18)';
        ctx.strokeStyle = 'rgba(242, 166, 90, 0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect((W - bw) / 2, 128, bw, 64, 32) : ctx.rect((W - bw) / 2, 128, bw, 64);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffd166';
        ctx.textAlign = 'center';
        ctx.fillText(badgeTxt, W / 2, 171);

        // Title & quote
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 66px "Noto Serif TC", "Noto Sans TC", sans-serif';
        ctx.fillText(title, W / 2, 286);
        ctx.fillStyle = 'rgba(218, 238, 228, 0.88)';
        ctx.font = '500 32px "Noto Sans TC", sans-serif';
        ctx.fillText('每一步都算數，你已經比尋日嘅自己更強！', W / 2, 356);

        // 2x2 KPI cards
        const kpis = [
          [Math.round(kcal).toLocaleString(), '消耗卡路里 (kcal)'],
          [Math.round(steps).toLocaleString(), '估算步數'],
          [Number(distKm).toFixed(2), '距離 (km)'],
          [`+${Math.round(ascentM)}`, '總爬升 (m)'],
        ];
        const cardW = 430;
        const cardH = 230;
        const gap = 36;
        const startX = (W - (cardW * 2 + gap)) / 2;
        const startY = 430;
        kpis.forEach(([val, lbl], idx) => {
          const col = idx % 2;
          const row = Math.floor(idx / 2);
          const x = startX + col * (cardW + gap);
          const y = startY + row * (cardH + gap);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
          ctx.strokeStyle = 'rgba(183, 211, 196, 0.2)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect ? ctx.roundRect(x, y, cardW, cardH, 28) : ctx.rect(x, y, cardW, cardH);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#ffd166';
          ctx.font = '700 76px "JetBrains Mono", "Noto Sans TC", sans-serif';
          ctx.fillText(val, x + cardW / 2, y + 118);
          ctx.fillStyle = 'rgba(205, 230, 218, 0.85)';
          ctx.font = '500 28px "Noto Sans TC", sans-serif';
          ctx.fillText(lbl, x + cardW / 2, y + 180);
        });

        // Food equivalent pill
        const foodTxt = `🍽 ${foodEquiv(kcal)}`;
        ctx.fillStyle = 'rgba(217, 83, 38, 0.18)';
        ctx.strokeStyle = 'rgba(242, 166, 90, 0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(startX, 970, cardW * 2 + gap, 92, 24) : ctx.rect(startX, 970, cardW * 2 + gap, 92);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fff5eb';
        ctx.font = '700 34px "Noto Sans TC", sans-serif';
        ctx.fillText(foodTxt, W / 2, 1029);

        // Footer branding
        const today = new Date().toISOString().slice(0, 10);
        ctx.fillStyle = 'rgba(183, 211, 196, 0.8)';
        ctx.font = '700 30px "JetBrains Mono", "Noto Sans TC", sans-serif';
        ctx.fillText(`▲ 山脊誌 RIDGEHK.ORG · ${today}`, W / 2, 1210);

        c.toBlob((blob) => resolve(blob), 'image/png');
      });
    }

    modal.querySelector('#cel-wa').addEventListener('click', async () => {
      const txt = [
        `【山脊誌 RidgeHK · ${m.label}戰績達成】`,
        `${title}`,
        `距離：${Number(distKm).toFixed(2)} km · 爬升：+${Math.round(ascentM)} m`,
        `消耗：${Math.round(kcal).toLocaleString()} kcal（${foodEquiv(kcal)}）· 約 ${Math.round(steps).toLocaleString()} 步`,
        `免費追蹤行山／步行／跑步：https://ridgehk.org/`,
      ].join('\n');
      if (typeof File !== 'undefined' && navigator.share) {
        const blob = await renderCelebrationCardBlob();
        if (blob) {
          const file = new File([blob], `ridgehk-workout-${new Date().toISOString().slice(0, 10)}.png`, { type: 'image/png' });
          if (!navigator.canShare || navigator.canShare({ files: [file] })) {
            try {
              await navigator.share({
                files: [file],
                title: `山脊誌 RidgeHK · ${m.label}戰績達成`,
                text: txt,
              });
              return;
            } catch (err) {
              if (err && err.name === 'AbortError') return;
            }
          }
        }
      }
      window.open(`https://wa.me/?text=${encodeURIComponent(txt)}`, '_blank', 'noopener');
    });
    const close = () => {
      cancelAnimationFrame(rafId);
      modal.remove();
    };
    modal.querySelector('#cel-close').addEventListener('click', close);
    modal.addEventListener('click', (e) => {
      if (e.target === modal || e.target === canvas) close();
    });
  }

  function downloadTransparentSticker({
    eyebrow = '山脊誌 RIDGEHK.ORG',
    title = '香港山野戰績',
    subtitle = '',
    stats = [],
    polylines = [],
    filename = 'ridgehk-sticker.png',
  }) {
    const W = 1200;
    const H = 1200;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, W, H);

    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 4;

    // Optional real GPS polylines (array of { coords: [[lon, lat], ...], highlight: bool })
    let yCursor = 160;
    if (polylines.length) {
      let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity;
      for (const pl of polylines) {
        for (const pt of pl.coords || []) {
          if (pt[0] < minLon) minLon = pt[0];
          if (pt[0] > maxLon) maxLon = pt[0];
          if (pt[1] < minLat) minLat = pt[1];
          if (pt[1] > maxLat) maxLat = pt[1];
        }
      }
      if (Number.isFinite(minLon)) {
        const boxX = 120;
        const boxY = 120;
        const boxW = W - 240;
        const boxH = 470;
        const spanLon = Math.max(0.002, maxLon - minLon);
        const spanLat = Math.max(0.002, maxLat - minLat);
        const scale = Math.min(boxW / spanLon, boxH / spanLat);
        const offX = boxX + (boxW - spanLon * scale) / 2;
        const offY = boxY + (boxH - spanLat * scale) / 2;
        const proj = ([lon, lat]) => [offX + (lon - minLon) * scale, offY + (maxLat - lat) * scale];

        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (const pl of polylines) {
          const pts = pl.coords || [];
          if (pts.length < 2) continue;
          ctx.beginPath();
          pts.forEach((p, idx) => {
            const [x, y] = proj(p);
            if (idx === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          });
          if (pl.highlight) {
            ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
            ctx.shadowBlur = 10;
            ctx.strokeStyle = 'rgba(13, 35, 27, 0.82)';
            ctx.lineWidth = polylines.length === 1 ? 15 : 10;
            ctx.stroke();
            ctx.strokeStyle = '#ff6b35';
            ctx.lineWidth = polylines.length === 1 ? 10 : 6.5;
            ctx.shadowColor = 'rgba(255, 106, 48, 0.72)';
            ctx.shadowBlur = 18;
            ctx.stroke();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = polylines.length === 1 ? 4.2 : 2.6;
            ctx.shadowBlur = 4;
            ctx.stroke();
            if (polylines.length === 1) {
              const [sx, sy] = proj(pts[0]);
              const [ex, ey] = proj(pts[pts.length - 1]);
              ctx.fillStyle = '#34d399';
              ctx.strokeStyle = '#0d231b';
              ctx.lineWidth = 4;
              ctx.beginPath();
              ctx.arc(sx, sy, 13, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
              ctx.fillStyle = '#ff6b35';
              ctx.beginPath();
              ctx.arc(ex, ey, 13, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
            }
          } else {
            ctx.shadowColor = 'rgba(0,0,0,0.3)';
            ctx.shadowBlur = 4;
            ctx.strokeStyle = 'rgba(13, 35, 27, 0.62)';
            ctx.lineWidth = 5;
            ctx.stroke();
            ctx.shadowBlur = 0;
            ctx.strokeStyle = 'rgba(220, 244, 232, 0.88)';
            ctx.lineWidth = 2.4;
            ctx.stroke();
          }
        }
        yCursor = 665;
      }
    } else {
      yCursor = 340;
    }

    // Frosted dark-pine glass pill behind text so sticker stays 100% legible on both bright sky and dark night photos
    const cardX = 76;
    const cardY = yCursor - 58;
    const cardW = W - 152;
    const cardH = H - cardY - 26;
    const rad = 42;
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.32)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    ctx.beginPath();
    ctx.moveTo(cardX + rad, cardY);
    ctx.lineTo(cardX + cardW - rad, cardY);
    ctx.quadraticCurveTo(cardX + cardW, cardY, cardX + cardW, cardY + rad);
    ctx.lineTo(cardX + cardW, cardY + cardH - rad);
    ctx.quadraticCurveTo(cardX + cardW, cardY + cardH, cardX + cardW - rad, cardY + cardH);
    ctx.lineTo(cardX + rad, cardY + cardH);
    ctx.quadraticCurveTo(cardX, cardY + cardH, cardX, cardY + cardH - rad);
    ctx.lineTo(cardX, cardY + rad);
    ctx.quadraticCurveTo(cardX, cardY, cardX + rad, cardY);
    ctx.closePath();
    ctx.fillStyle = 'rgba(13, 35, 27, 0.76)';
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.26)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();

    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 2;

    // Eyebrow
    ctx.fillStyle = '#ffb596';
    ctx.font = '700 28px "JetBrains Mono", "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(eyebrow, W / 2, yCursor);

    // Title
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 60px "Noto Serif TC", "Noto Sans TC", sans-serif';
    ctx.fillText(title, W / 2, yCursor + 76);

    if (subtitle) {
      ctx.fillStyle = 'rgba(226, 243, 234, 0.92)';
      ctx.font = '600 29px "Noto Sans TC", sans-serif';
      ctx.fillText(subtitle, W / 2, yCursor + 124);
    }

    // Stats row (2x2 or 1xN)
    const rowY = yCursor + (subtitle ? 205 : 168);
    const cols = stats.length <= 3 ? stats.length : 2;
    const colW = (W - 200) / Math.max(1, cols);
    stats.forEach(([lbl, val], idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cx = 100 + col * colW + colW / 2;
      const cy = rowY + row * 138;
      ctx.fillStyle = 'rgba(205, 230, 218, 0.88)';
      ctx.font = '600 25px "Noto Sans TC", sans-serif';
      ctx.fillText(lbl, cx, cy);
      ctx.fillStyle = idx === 1 ? '#ff9b70' : '#ffffff';
      ctx.font = '700 54px "JetBrains Mono", "Noto Sans TC", sans-serif';
      ctx.fillText(val, cx, cy + 58);
    });

    // Subtle editorial watermark
    ctx.fillStyle = 'rgba(218, 238, 228, 0.85)';
    ctx.font = '700 23px "JetBrains Mono", "Noto Sans TC", sans-serif';
    ctx.fillText('▲ 山脊誌 RIDGEHK.ORG', W / 2, H - 52);

    c.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2500);
    }, 'image/png');
  }

  window.RidgeFitness = {
    MODES,
    getWeight,
    setWeight,
    getKcalGoal,
    setKcalGoal,
    getWeeklyKcal,
    calcMetrics,
    foodEquiv,
    getWorkouts,
    addWorkout,
    deleteWorkout,
    clearWorkouts: () => saveWorkouts([]),
    computeStreakWeeks,
    evaluateBadges,
    parseGpx,
    haversineM,
    exportBackupJson,
    importBackupJson,
    playCelebration,
    downloadTransparentSticker,
  };
})();
