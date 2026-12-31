/* Shared RidgeHK client helpers: mobile nav, live HKO weather + sunset, passport storage, homepage matcher */
(function () {
  const STORAGE_KEY = 'ridgehk_passport_v1';

  window.RidgeStore = {
    getDone() {
      try {
        const arr = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
        return new Set(Array.isArray(arr) ? arr : []);
      } catch {
        return new Set();
      }
    },
    saveDone(set) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...set]));
      window.dispatchEvent(new CustomEvent('ridge:passport-change', { detail: { count: set.size } }));
    },
    toggle(id) {
      const s = this.getDone();
      if (s.has(id)) s.delete(id);
      else s.add(id);
      this.saveDone(s);
      return s.has(id);
    },
    encode(set) {
      const raw = [...set].sort().join(',');
      if (!raw) return 'RIDGE-EMPTY';
      return 'RIDGE-' + btoa(unescape(encodeURIComponent(raw))).replace(/=+$/, '');
    },
    decode(code) {
      const clean = (code || '').trim();
      if (!clean.startsWith('RIDGE-')) return null;
      const body = clean.slice(6);
      if (body === 'EMPTY') return new Set();
      const pad = body + '='.repeat((4 - (body.length % 4)) % 4);
      const decoded = decodeURIComponent(escape(atob(pad)));
      return new Set(decoded.split(',').filter(Boolean));
    },
  };

  // Mobile nav toggle
  const menuBtn = document.getElementById('menu-btn');
  const navLinks = document.getElementById('nav-links');
  if (menuBtn && navLinks) {
    menuBtn.addEventListener('click', () => {
      const open = navLinks.classList.toggle('open');
      menuBtn.setAttribute('aria-expanded', String(open));
    });
  }

  // Live HKO weather + SRS sunset
  window.RidgeWeather = {
    tempC: 22,
    humidity: 70,
    uv: null,
    sunset: '17:50',
    sunrise: '07:02',
    warnings: [],
    stations: {},
    loaded: false,
  };

  async function loadHKO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth() + 1;
    const d = now.getDate();

    try {
      const [wxRes, srsRes, warnRes] = await Promise.allSettled([
        fetch('https://data.weather.gov.hk/weatherAPI/opendata/weather.php?dataType=rhrread&lang=tc').then((r) => r.json()),
        fetch(`https://data.weather.gov.hk/weatherAPI/opendata/opendata.php?dataType=SRS&rformat=json&year=${y}&month=${m}&day=${d}`).then((r) => r.json()),
        fetch('https://data.weather.gov.hk/weatherAPI/opendata/weather.php?dataType=warnsum&lang=tc').then((r) => r.json()),
      ]);

      if (wxRes.status === 'fulfilled' && wxRes.value) {
        const wx = wxRes.value;
        const tempList = wx.temperature?.data || [];
        const stations = {};
        for (const row of tempList) {
          if (row.place && typeof row.value === 'number') stations[row.place] = row.value;
        }
        window.RidgeWeather.stations = stations;
        const hkoTemp = tempList.find((x) => x.place === '香港天文台') || tempList[0];
        if (hkoTemp) window.RidgeWeather.tempC = hkoTemp.value;
        const hum = wx.humidity?.data?.[0];
        if (hum) window.RidgeWeather.humidity = hum.value;
        const uv = wx.uvindex?.data?.[0];
        if (uv) window.RidgeWeather.uv = uv.value;
      }

      if (srsRes.status === 'fulfilled' && srsRes.value?.data?.length) {
        const row = srsRes.value.data[0];
        if (row[1]) window.RidgeWeather.sunrise = row[1];
        if (row[3]) window.RidgeWeather.sunset = row[3];
      }

      if (warnRes.status === 'fulfilled' && warnRes.value && typeof warnRes.value === 'object') {
        window.RidgeWeather.warnings = Object.values(warnRes.value)
          .map((w) => w.name)
          .filter(Boolean);
      }

      window.RidgeWeather.loaded = true;
    } catch {
      // Keep fallback values silently
    }

    renderWeatherBar();
    applySkyAtmosphere();
    window.dispatchEvent(new CustomEvent('ridge:weather-ready', { detail: window.RidgeWeather }));
  }

  function applySkyAtmosphere() {
    const hero = document.querySelector('.hero');
    if (!hero) return;
    const now = new Date();
    const hktMin = ((now.getUTCHours() + 8) % 24) * 60 + now.getUTCMinutes();
    const [sh, sm] = (window.RidgeWeather.sunset || '17:50').split(':').map(Number);
    const sunsetMin = (sh || 17) * 60 + (sm || 50);
    let mood = 'day';
    let label = '日間山野能見度';
    if (hktMin >= 330 && hktMin < 570) {
      mood = 'morning';
      label = '清晨山霧時段';
    } else if (hktMin >= sunsetMin - 90 && hktMin <= sunsetMin + 25) {
      mood = 'golden';
      label = '黃昏日落金光';
    } else if (hktMin > sunsetMin + 25 || hktMin < 330) {
      mood = 'night';
      label = '入夜請攜頭燈';
    }
    hero.dataset.sky = mood;
    const badge = document.getElementById('hero-sky-badge');
    if (badge) badge.textContent = label;
  }

  applySkyAtmosphere();

  // Interactive 30-Trail Elevation Skyline Chart
  document.querySelectorAll('.skyline-box').forEach((box) => {
    const readout = box.querySelector('.skyline-readout');
    const bars = box.querySelectorAll('.skyline-bar');
    if (!readout || !bars.length) return;
    function showBar(bar) {
      bars.forEach((b) => b.classList.toggle('active', b === bar));
      readout.innerHTML = `<span>${bar.dataset.title}</span><strong>${bar.dataset.elev}m</strong><span>${bar.dataset.len}km · 爬升 +${bar.dataset.ascent}m · 點擊進入 3D 預覽 →</span>`;
    }
    bars.forEach((bar) => {
      bar.addEventListener('mouseenter', () => showBar(bar));
      bar.addEventListener('focus', () => showBar(bar));
    });
  });

  function renderWeatherBar() {
    const el = document.getElementById('weather-status');
    if (!el) return;
    const w = window.RidgeWeather;
    const badWarn = w.warnings.some((n) => /暴雨|雷暴|熱帶氣旋|山泥傾瀉|酷熱/.test(n));
    const dotClass = badWarn ? 'danger' : w.warnings.length ? 'warn' : '';
    const statusText = badWarn
      ? `注意：${w.warnings.join('、')}`
      : w.warnings.length
      ? `天氣提示：${w.warnings.join('、')}`
      : '今日適合遠足（出發前請再核對分區天氣）';

    const uvPart = w.uv != null ? `<span>紫外線 <strong>${w.uv}</strong></span>` : '';
    el.innerHTML = `
      <span><i class="weather-dot ${dotClass}"></i>${statusText}</span>
      <span class="weather-mono">天文台 ${w.tempC}°C · 濕度 ${w.humidity}% · 今日日落 ${w.sunset}</span>
      ${uvPart}
    `;
  }

  loadHKO();

  // Register PWA Service Worker for Offline Navigation
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }

  // 9-Day HKO Weekend Forecast Strip (Homepage)
  async function load9DayForecast() {
    const strip = document.getElementById('hko-9day-strip');
    if (!strip) return;
    try {
      const res = await fetch('https://data.weather.gov.hk/weatherAPI/opendata/weather.php?dataType=fnd&lang=tc');
      if (!res.ok) throw new Error('fnd');
      const data = await res.json();
      const days = (data.weatherForecast || []).slice(0, 9);
      if (!days.length) return;
      strip.innerHTML = days
        .map((d) => {
          const isWk = d.week === '星期六' || d.week === '星期日';
          const dt = d.forecastDate ? `${d.forecastDate.slice(4, 6)}/${d.forecastDate.slice(6, 8)}` : '';
          const psr = d.PSR || '低';
          const wet = /高|中高/.test(psr);
          const dotColor = wet ? '#d95326' : /中/.test(psr) ? '#e09a2b' : '#2d8a5e';
          const shortWx = (d.forecastWeather || '').split('。')[0].slice(0, 18);
          return `
          <div class="forecast-card ${isWk ? 'weekend' : ''}">
            <div class="forecast-day">
              <span>${dt} ${d.week.replace('星期', '週')}</span>
              ${isWk ? '<span class="forecast-wk-tag">週末</span>' : ''}
            </div>
            <div class="forecast-temp">${d.forecastMintemp?.value ?? '--'}–${d.forecastMaxtemp?.value ?? '--'}°C</div>
            <div class="forecast-meta"><span style="color:${dotColor};font-weight:700;">●</span> 降雨機率：${psr}</div>
            <div class="forecast-meta">${shortWx}</div>
          </div>`;
        })
        .join('');
    } catch {
      strip.innerHTML = '<div style="font-size:0.86rem;color:var(--ink-muted);">暫時無法載入天文台九天預報（離線模式可繼續瀏覽路線攻略）。</div>';
    }
  }
  load9DayForecast();

  // Homepage passport badge live count
  function updateBannerCount() {
    const el = document.getElementById('home-passport-count');
    if (!el) return;
    const total = Number(el.dataset.total) || 53;
    const done = window.RidgeStore.getDone();
    el.textContent = done.size ? `你已打卡 ${done.size} / ${total} 條山徑` : `免登入・本機即時記錄 ${total} 條官方山徑`;
  }
  updateBannerCount();
  window.addEventListener('ridge:passport-change', updateBannerCount);

  // Homepage 30-second Matcher
  const matcherRoot = document.getElementById('matcher-app');
  if (matcherRoot && Array.isArray(window.RIDGE_TRAILS)) {
    const state = {
      time: 'any',
      climb: 'any',
      scenery: 'any',
      region: 'any',
    };

    function miniProfileSvg(profile) {
      const w = 260;
      const h = 54;
      const maxE = Math.max(...profile.map((p) => p.e), 100);
      const minE = Math.min(...profile.map((p) => p.e), 0);
      const span = Math.max(40, maxE - minE);
      const pts = profile.map((p, i) => {
        const x = (i / (profile.length - 1)) * w;
        const y = h - 6 - ((p.e - minE) / span) * (h - 14);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      });
      const area = `0,${h} ${pts.join(' ')} ${w},${h}`;
      return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="54" aria-hidden="true">
        <defs><linearGradient id="mg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#d95326" stop-opacity="0.32"/><stop offset="100%" stop-color="#d95326" stop-opacity="0.03"/></linearGradient></defs>
        <polygon points="${area}" fill="url(#mg)"/>
        <polyline points="${pts.join(' ')}" fill="none" stroke="#d95326" stroke-width="2" stroke-linejoin="round"/>
      </svg>`;
    }

    function scoreTrail(t) {
      let score = 60;
      const reasons = [];
      if (state.time === 'any' || t.timeBucket === state.time) {
        score += 12;
        if (state.time !== 'any') reasons.push(`預計約 ${t.baseHours} 小時，符合你嘅時間預算`);
      } else {
        score -= 10;
      }

      if (state.climb === 'any' || t.climbLevel === state.climb) {
        score += 12;
        if (state.climb !== 'any') reasons.push(`累計爬升 +${t.ascentM}m，難度合拍`);
      } else if (state.climb === 'easy' && t.climbLevel === 'hard') {
        score -= 22;
      } else {
        score -= 8;
      }

      if (state.scenery === 'any' || t.scenery.includes(state.scenery)) {
        score += 10;
        if (state.scenery !== 'any') reasons.push(t.highlights[0]);
      } else {
        score -= 8;
      }

      if (state.region === 'any' || t.regionKey === state.region) {
        score += 6;
        if (state.region !== 'any') reasons.push(`位於${t.regionTc}`);
      } else {
        score -= 12;
      }

      score = Math.max(48, Math.min(99, score));
      const reason = reasons.length ? reasons.slice(0, 2).join('；') : t.tagline;
      return { trail: t, score, reason };
    }

    function renderMatches() {
      const box = document.getElementById('matcher-results');
      if (!box) return;
      const ranked = window.RIDGE_TRAILS.map(scoreTrail)
        .sort((a, b) => b.score - a.score)
        .slice(0, 3);

      box.innerHTML = ranked
        .map(
          ({ trail: t, score, reason }) => `
        <a class="trail-card" href="./trail/${t.slug}/">
          <div class="card-top">
            <span class="badge badge-region">${t.regionTc}</span>
            <span class="badge badge-match">${score}% 啱你</span>
          </div>
          <div>
            <h3>${t.displayTitle}</h3>
            <p class="trail-route-sub">${t.startTc} → ${t.finishTc}</p>
          </div>
          <div class="mini-elev">${miniProfileSvg(t.miniProfile)}</div>
          <p class="match-reason">${reason}</p>
          <div class="card-stats">
            <div class="stat-cell"><strong>${t.officialLenKm}km</strong><span>長度</span></div>
            <div class="stat-cell"><strong>+${t.ascentM}m</strong><span>總爬升</span></div>
            <div class="stat-cell"><strong>${t.maxElevM}m</strong><span>最高點</span></div>
            <div class="stat-cell"><strong>${t.baseHours}h</strong><span>約需時</span></div>
          </div>
        </a>`
        )
        .join('');
    }

    matcherRoot.querySelectorAll('.pill-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.key;
        const val = btn.dataset.val;
        state[key] = val;
        matcherRoot.querySelectorAll(`.pill-btn[data-key="${key}"]`).forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
        renderMatches();
      });
    });

    renderMatches();
  }

  // Homepage Interactive Fitness & Weekly Calorie Hub
  const fitHub = document.getElementById('fitness-hub');
  if (fitHub && window.RidgeFitness) {
    const F = window.RidgeFitness;
    let mode = 'hike';
    const ringEl = document.getElementById('home-goal-ring');
    const pctEl = document.getElementById('home-goal-pct');
    const wkKcalEl = document.getElementById('home-wk-kcal');
    const goalLblEl = document.getElementById('home-goal-lbl');
    const goalInput = document.getElementById('home-goal-input');
    const wkSummaryEl = document.getElementById('home-wk-summary');
    const distInput = document.getElementById('home-fit-dist');
    const ascInput = document.getElementById('home-fit-asc');
    const weightInput = document.getElementById('home-fit-weight');
    const kcalEl = document.getElementById('home-calc-kcal');
    const stepsEl = document.getElementById('home-calc-steps');
    const foodEl = document.getElementById('home-calc-food');

    if (weightInput) weightInput.value = F.getWeight();
    if (goalInput) goalInput.value = F.getKcalGoal();

    function renderHomeGoal() {
      const workouts = F.getWorkouts();
      const wkKcal = F.getWeeklyKcal(workouts);
      const goal = F.getKcalGoal();
      const pct = Math.min(100, Math.round((wkKcal / Math.max(1, goal)) * 100));
      const circ = 314.16;
      if (ringEl) {
        ringEl.style.strokeDashoffset = String(circ * (1 - pct / 100));
        ringEl.classList.toggle('done', pct >= 100);
      }
      if (pctEl) pctEl.textContent = `${pct}%`;
      if (wkKcalEl) wkKcalEl.textContent = wkKcal.toLocaleString();
      if (goalLblEl) goalLblEl.textContent = goal.toLocaleString();
      const totalSteps = workouts.reduce((s, w) => s + (Number(w.steps) || 0), 0);
      const streak = F.computeStreakWeeks(workouts);
      if (wkSummaryEl) wkSummaryEl.textContent = `累計 ${totalSteps.toLocaleString()} 步 · 連續 ${streak} 週`;
    }

    function renderHomeCalc() {
      const distKm = Math.max(0.1, Number(distInput?.value) || 5);
      const ascentM = Math.max(0, Number(ascInput?.value) || 0);
      const weightKg = F.setWeight(Number(weightInput?.value) || F.getWeight());
      const m = F.calcMetrics({ distKm, ascentM, mode, weightKg });
      if (kcalEl) kcalEl.textContent = `${m.kcal.toLocaleString()} kcal`;
      if (stepsEl) stepsEl.textContent = `${m.steps.toLocaleString()} 步`;
      if (foodEl) foodEl.textContent = `🍽 ${F.foodEquiv(m.kcal)}`;
      return { distKm, ascentM, weightKg, ...m };
    }

    fitHub.querySelectorAll('.home-mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        mode = btn.dataset.mode || 'hike';
        fitHub.querySelectorAll('.home-mode-btn').forEach((b) => b.classList.toggle('active', b === btn));
        if (ascInput) ascInput.value = mode === 'hike' ? '150' : mode === 'run' ? '30' : '20';
        renderHomeCalc();
      });
    });

    [distInput, ascInput, weightInput].forEach((el) => el && el.addEventListener('input', renderHomeCalc));
    if (goalInput) {
      goalInput.addEventListener('change', () => {
        F.setKcalGoal(Number(goalInput.value) || 2000);
        goalInput.value = F.getKcalGoal();
        renderHomeGoal();
      });
    }

    const playBtn = document.getElementById('home-play-cel');
    if (playBtn) {
      playBtn.addEventListener('click', () => {
        const cur = renderHomeCalc();
        F.playCelebration({
          title: `${F.MODES[mode]?.label || '行山'} 運動激勵預覽`,
          mode,
          distKm: cur.distKm,
          ascentM: cur.ascentM,
          kcal: cur.kcal,
          steps: cur.steps,
        });
      });
    }

    const logBtn = document.getElementById('home-quick-log');
    if (logBtn) {
      logBtn.addEventListener('click', () => {
        const cur = renderHomeCalc();
        const modeLabel = F.MODES[mode]?.label || '行山';
        F.addWorkout({
          title: `${modeLabel} ${cur.distKm}km`,
          mode,
          distKm: cur.distKm,
          ascentM: cur.ascentM,
          kcal: cur.kcal,
          steps: cur.steps,
          source: 'home-quick',
        });
        renderHomeGoal();
        F.playCelebration({
          title: `${modeLabel} ${cur.distKm}km 紀錄完成！`,
          mode,
          distKm: cur.distKm,
          ascentM: cur.ascentM,
          kcal: cur.kcal,
          steps: cur.steps,
        });
      });
    }

    renderHomeGoal();
    renderHomeCalc();
  }
})();
