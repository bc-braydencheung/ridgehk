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

  // Dark / Light Theme Toggle (日間紙本雜誌 / 夜間山野深綠)
  const themeBtn = document.getElementById('theme-toggle');
  const themeIc = document.getElementById('theme-toggle-ic');
  const themeLbl = document.getElementById('theme-toggle-lbl');
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  function syncThemeUI() {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    if (themeBtn) themeBtn.setAttribute('aria-pressed', String(isDark));
    if (themeIc) themeIc.textContent = isDark ? '☀' : '☾';
    if (themeLbl) themeLbl.textContent = isDark ? '日間' : '夜間';
    if (metaTheme) metaTheme.setAttribute('content', isDark ? '#0c1713' : '#173b2d');
  }
  syncThemeUI();
  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const nextDark = document.documentElement.getAttribute('data-theme') !== 'dark';
      if (nextDark) {
        document.documentElement.setAttribute('data-theme', 'dark');
        try { localStorage.setItem('ridgehk_theme', 'dark'); } catch {}
      } else {
        document.documentElement.removeAttribute('data-theme');
        try { localStorage.setItem('ridgehk_theme', 'light'); } catch {}
      }
      syncThemeUI();
    });
  }

  // Floating Back-to-Top Button
  const backTopBtn = document.getElementById('back-to-top');
  if (backTopBtn) {
    const onScroll = () => {
      backTopBtn.classList.toggle('visible', window.scrollY > 320);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    backTopBtn.addEventListener('click', () => {
      backTopBtn.blur();
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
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

    // Live Real-Time Workout Tracker + Milestone Celebrations
    const startLiveBtn = document.getElementById('home-start-live');
    const livePanel = document.getElementById('home-live-panel');
    const livePulse = document.getElementById('live-pulse-dot');
    const liveModeStatus = document.getElementById('live-mode-status');
    const liveGpsStatus = document.getElementById('live-gps-status');
    const liveTimerEl = document.getElementById('live-timer');
    const liveDistEl = document.getElementById('live-dist');
    const liveKcalEl = document.getElementById('live-kcal');
    const liveStepsEl = document.getElementById('live-steps');
    const livePaceEl = document.getElementById('live-pace');
    const liveGoalText = document.getElementById('live-goal-text');
    const liveGoalBar = document.getElementById('live-goal-bar');
    const liveNextMs = document.getElementById('live-next-milestone');
    const liveMsBanner = document.getElementById('live-milestone-banner');
    const liveMsTitle = document.getElementById('live-milestone-title');
    const liveMsSub = document.getElementById('live-milestone-sub');
    const pauseLiveBtn = document.getElementById('live-btn-pause');
    const finishLiveBtn = document.getElementById('live-btn-finish');

    const live = {
      active: false,
      paused: false,
      mode: 'hike',
      elapsedSec: 0,
      distM: 0,
      ascentM: 0,
      lastPos: null,
      watchId: null,
      tickId: null,
      wakeLock: null,
      hitMs: new Set(),
      msTimer: null,
    };

    const DIST_MS = [1, 3, 5, 10, 15, 20];
    const KCAL_MS = [100, 250, 500, 750, 1000];
    const PCT_MS = [25, 50, 75, 100];

    function fmtHMS(sec) {
      const h = String(Math.floor(sec / 3600)).padStart(2, '0');
      const m = String(Math.floor((sec % 3600) / 60)).padStart(2, '0');
      const s = String(sec % 60).padStart(2, '0');
      return `${h}:${m}:${s}`;
    }

    function showMilestone(title, sub) {
      if (!liveMsBanner) return;
      if (liveMsTitle) liveMsTitle.textContent = title;
      if (liveMsSub) liveMsSub.textContent = sub;
      liveMsBanner.classList.add('show');
      livePanel?.classList.add('celebrating');
      if (navigator.vibrate) {
        try { navigator.vibrate([60, 40, 90]); } catch {}
      }
      clearTimeout(live.msTimer);
      live.msTimer = setTimeout(() => {
        liveMsBanner.classList.remove('show');
        livePanel?.classList.remove('celebrating');
      }, 5500);
    }

    function updateLiveUI() {
      const distKm = live.distM / 1000;
      const weightKg = F.getWeight();
      const metrics = F.calcMetrics({ distKm, ascentM: live.ascentM, mode: live.mode, weightKg });
      if (liveTimerEl) liveTimerEl.textContent = fmtHMS(live.elapsedSec);
      if (liveDistEl) liveDistEl.textContent = `${distKm.toFixed(2)} km`;
      if (liveKcalEl) liveKcalEl.textContent = `${metrics.kcal.toLocaleString()} kcal`;
      if (liveStepsEl) liveStepsEl.textContent = `${metrics.steps.toLocaleString()} 步`;
      if (livePaceEl) {
        if (distKm >= 0.05 && live.elapsedSec >= 10) {
          const secPerKm = live.elapsedSec / distKm;
          const pm = Math.floor(secPerKm / 60);
          const ps = String(Math.floor(secPerKm % 60)).padStart(2, '0');
          livePaceEl.textContent = `${pm}:${ps} /km`;
        } else {
          livePaceEl.textContent = '--:-- /km';
        }
      }

      const baseWk = F.getWeeklyKcal(F.getWorkouts());
      const goal = F.getKcalGoal();
      const combined = baseWk + metrics.kcal;
      const pct = Math.min(100, Math.round((combined / Math.max(1, goal)) * 100));
      if (liveGoalText) liveGoalText.textContent = `${combined.toLocaleString()} / ${goal.toLocaleString()} kcal（${pct}%）`;
      if (liveGoalBar) liveGoalBar.style.width = `${pct}%`;

      const nextD = DIST_MS.find((d) => distKm < d);
      const nextK = KCAL_MS.find((k) => metrics.kcal < k);
      if (liveNextMs) {
        liveNextMs.textContent =
          nextD || nextK
            ? `下一個階段慶祝：${nextD ? `${nextD.toFixed(1)} km` : ''}${nextD && nextK ? ' 或 ' : ''}${nextK ? `${nextK} kcal` : ''}`
            : '已突破所有預設階段里程碑，超強表現！';
      }

      // Check milestone triggers
      for (const d of DIST_MS) {
        const key = `d-${d}`;
        if (distKm >= d && !live.hitMs.has(key)) {
          live.hitMs.add(key);
          showMilestone(`🎉 突破 ${d} 公里里程碑！`, `已消耗 ${metrics.kcal} kcal · ${F.foodEquiv(metrics.kcal)}`);
        }
      }
      for (const k of KCAL_MS) {
        const key = `k-${k}`;
        if (metrics.kcal >= k && !live.hitMs.has(key)) {
          live.hitMs.add(key);
          showMilestone(`🔥 燃燒突破 ${k} kcal！`, `狀態大勇，${F.foodEquiv(metrics.kcal)}`);
        }
      }
      for (const p of PCT_MS) {
        const key = `p-${p}`;
        if (pct >= p && Math.round((baseWk / Math.max(1, goal)) * 100) < p && !live.hitMs.has(key)) {
          live.hitMs.add(key);
          showMilestone(
            p === 100 ? '🏆 本週卡路里目標 100% 達標！' : `⚡ 本週卡路里目標已達 ${p}%！`,
            `累計 ${combined.toLocaleString()} / ${goal.toLocaleString()} kcal，繼續保持！`
          );
        }
      }
      return { distKm, ascentM: Math.round(live.ascentM), ...metrics };
    }

    async function acquireWake() {
      if ('wakeLock' in navigator) {
        try { live.wakeLock = await navigator.wakeLock.request('screen'); } catch {}
      }
    }
    function releaseWake() {
      if (live.wakeLock) {
        live.wakeLock.release().catch(() => {});
        live.wakeLock = null;
      }
    }

    function stopGps() {
      if (live.watchId != null && navigator.geolocation) {
        navigator.geolocation.clearWatch(live.watchId);
        live.watchId = null;
      }
    }

    function startGps() {
      if (!navigator.geolocation) {
        if (liveGpsStatus) liveGpsStatus.textContent = '此瀏覽器不支援 GPS（僅計時）';
        return;
      }
      if (liveGpsStatus) liveGpsStatus.textContent = '正在連線 GPS 衛星…';
      live.watchId = navigator.geolocation.watchPosition(
        (pos) => {
          if (!live.active || live.paused) return;
          const { latitude, longitude, altitude, accuracy } = pos.coords;
          if (liveGpsStatus) liveGpsStatus.textContent = `GPS 鎖定（±${Math.round(accuracy || 0)}m）`;
          if (accuracy && accuracy > 65) return;
          if (live.lastPos) {
            const step = F.haversineM(live.lastPos.lat, live.lastPos.lon, latitude, longitude);
            if (step >= 3 && step <= 150) {
              live.distM += step;
              if (altitude != null && live.lastPos.alt != null) {
                const dAlt = altitude - live.lastPos.alt;
                if (dAlt > 1.5 && dAlt < 30) live.ascentM += dAlt;
              }
              live.lastPos = { lat: latitude, lon: longitude, alt: altitude };
              updateLiveUI();
            }
          } else {
            live.lastPos = { lat: latitude, lon: longitude, alt: altitude };
          }
        },
        () => {
          if (liveGpsStatus) liveGpsStatus.textContent = '未開啟定位權限（計時運作中）';
        },
        { enableHighAccuracy: true, maximumAge: 3000, timeout: 15000 }
      );
    }

    const liveFab = document.getElementById('live-return-fab');
    const liveFabTime = document.getElementById('live-fab-time');

    const syncLiveFab = () => {
      if (!liveFab || !livePanel) return;
      if (!live.active) {
        liveFab.classList.remove('visible', 'paused');
        return;
      }
      liveFab.classList.toggle('paused', live.paused);
      if (liveFabTime) liveFabTime.textContent = fmtHMS(live.elapsedSec);
      const r = livePanel.getBoundingClientRect();
      const outOfView = r.bottom < 90 || r.top > window.innerHeight - 80;
      liveFab.classList.toggle('visible', outOfView);
    };

    if (liveFab && livePanel) {
      window.addEventListener('scroll', syncLiveFab, { passive: true });
      window.addEventListener('resize', syncLiveFab, { passive: true });
      liveFab.addEventListener('click', () => {
        liveFab.blur();
        livePanel.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    }

    if (startLiveBtn && livePanel) {
      startLiveBtn.addEventListener('click', () => {
        if (live.active) {
          livePanel.scrollIntoView({ behavior: 'smooth', block: 'center' });
          return;
        }
        live.active = true;
        live.paused = false;
        live.mode = mode;
        live.elapsedSec = 0;
        live.distM = 0;
        live.ascentM = 0;
        live.lastPos = null;
        live.hitMs = new Set();
        const modeLbl = F.MODES[live.mode]?.label || '行山';
        if (liveModeStatus) liveModeStatus.textContent = `進行中：${modeLbl}`;
        livePulse?.classList.remove('paused');
        if (pauseLiveBtn) pauseLiveBtn.textContent = '暫停';
        livePanel.classList.add('active');
        startLiveBtn.textContent = '● 運動進行中…';
        const headerLiveBtn = document.getElementById('header-live-btn');
        if (headerLiveBtn) headerLiveBtn.classList.add('is-live');
        updateLiveUI();
        syncLiveFab();
        startGps();
        acquireWake();
        clearInterval(live.tickId);
        live.tickId = setInterval(() => {
          if (live.active && !live.paused) {
            live.elapsedSec += 1;
            updateLiveUI();
            syncLiveFab();
          }
        }, 1000);
        livePanel.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });

      const focusFitnessPicker = (e) => {
        if (e) e.preventDefault();
        if (live.active) {
          livePanel.scrollIntoView({ behavior: 'smooth', block: 'center' });
          return;
        }
        const pickerPanel = document.getElementById('fitness-start') || startLiveBtn;
        pickerPanel.scrollIntoView({ behavior: 'smooth', block: 'center' });
        pickerPanel.classList.remove('fitness-focus-pulse');
        void pickerPanel.offsetWidth;
        pickerPanel.classList.add('fitness-focus-pulse');
      };
      const heroStartBtn = document.getElementById('hero-start-live');
      if (heroStartBtn) heroStartBtn.addEventListener('click', focusFitnessPicker);
      const headerLiveBtn = document.getElementById('header-live-btn');
      if (headerLiveBtn) headerLiveBtn.addEventListener('click', focusFitnessPicker);

      if (window.location.hash === '#fitness-start' || window.location.hash === '#start-workout') {
        try { history.replaceState(null, '', window.location.pathname); } catch {}
        setTimeout(() => focusFitnessPicker(), 180);
      }
    }

    if (pauseLiveBtn) {
      pauseLiveBtn.addEventListener('click', () => {
        if (!live.active) return;
        live.paused = !live.paused;
        const modeLbl = F.MODES[live.mode]?.label || '行山';
        if (live.paused) {
          livePulse?.classList.add('paused');
          if (liveModeStatus) liveModeStatus.textContent = `已暫停：${modeLbl}`;
          pauseLiveBtn.textContent = '繼續運動';
          live.lastPos = null;
          releaseWake();
        } else {
          livePulse?.classList.remove('paused');
          if (liveModeStatus) liveModeStatus.textContent = `進行中：${modeLbl}`;
          pauseLiveBtn.textContent = '暫停';
          acquireWake();
        }
        syncLiveFab();
      });
    }

    if (finishLiveBtn) {
      finishLiveBtn.addEventListener('click', () => {
        if (!live.active) return;
        const finalStats = updateLiveUI();
        live.active = false;
        live.paused = false;
        clearInterval(live.tickId);
        stopGps();
        releaseWake();
        livePanel?.classList.remove('active');
        syncLiveFab();
        if (startLiveBtn) startLiveBtn.textContent = '▶ 開始即時運動（GPS 實時進度）';
        document.getElementById('header-live-btn')?.classList.remove('is-live');

        const modeLbl = F.MODES[live.mode]?.label || '行山';
        const saveDist = Number(Math.max(0.1, finalStats.distKm).toFixed(2));
        const saveMetrics = finalStats.distKm >= 0.05
          ? finalStats
          : F.calcMetrics({ distKm: saveDist, ascentM: finalStats.ascentM, mode: live.mode, weightKg: F.getWeight() });
        F.addWorkout({
          title: `即時${modeLbl}（${fmtHMS(live.elapsedSec)}）`,
          mode: live.mode,
          distKm: saveDist,
          ascentM: finalStats.ascentM,
          kcal: saveMetrics.kcal,
          steps: saveMetrics.steps,
          source: 'home-live',
        });
        renderHomeGoal();
        F.playCelebration({
          title: `即時${modeLbl}完成！`,
          mode: live.mode,
          distKm: saveDist,
          ascentM: finalStats.ascentM,
          kcal: saveMetrics.kcal,
          steps: saveMetrics.steps,
        });
      });
    }

    // Expose safe test hook for automated milestone verification
    window._ridgeLiveDemoMilestone = (distKm = 1.05) => {
      if (!live.active) startLiveBtn?.click();
      live.distM = distKm * 1000;
      live.elapsedSec = Math.max(live.elapsedSec, 420);
      return updateLiveUI();
    };

    renderHomeGoal();
    renderHomeCalc();
  }

  // Global Hong Kong Mountain SOS / Distance Post Locator (100% Offline-Capable)
  const sosOpenBtn = document.getElementById('header-sos-btn');
  const sosModal = document.getElementById('sos-modal');
  const sosCloseBtn = document.getElementById('sos-close-btn');
  const sosLocateBtn = document.getElementById('sos-locate-btn');
  const sosStatusEl = document.getElementById('sos-status-line');
  const sosResultBox = document.getElementById('sos-result-box');
  const sosPostIdEl = document.getElementById('sos-post-id');
  const sosPostDistEl = document.getElementById('sos-post-dist');
  const sosPostMetaEl = document.getElementById('sos-post-meta');
  const sosWgs84El = document.getElementById('sos-wgs84');
  const sosHk80El = document.getElementById('sos-hk80');
  const sosAltAccEl = document.getElementById('sos-alt-acc');
  const sosScriptEl = document.getElementById('sos-script-text');
  const sosCopyBtn = document.getElementById('sos-copy-btn');
  const sosWaBtn = document.getElementById('sos-wa-btn');

  if (sosOpenBtn && sosModal) {
    let postsCache = null;

    async function loadDistancePosts() {
      if (postsCache) return postsCache;
      const res = await fetch('/assets/distance-posts.json');
      if (!res.ok) throw new Error('distance-posts load failed');
      postsCache = await res.json();
      return postsCache;
    }

    // WGS84 -> HK1980 Grid (LandsD official Transverse Mercator parameters)
    function wgs84ToHk1980(latDeg, lngDeg) {
      const lat = (latDeg + 5.5 / 3600) * (Math.PI / 180);
      const lng = (lngDeg - 8.8 / 3600) * (Math.PI / 180);
      const a = 6378388.0;
      const e2 = 0.006722670022;
      const phi0 = 22.312133333333333 * (Math.PI / 180);
      const lam0 = 114.17855555555556 * (Math.PI / 180);
      const E0 = 836694.05;
      const N0 = 819069.80;
      const A0 = 1 - e2 / 4 - (3 * e2 * e2) / 64;
      const A2 = (3 / 8) * (e2 + (e2 * e2) / 4);
      const A4 = (15 / 256) * e2 * e2;
      const M = (phi) => a * (A0 * phi - A2 * Math.sin(2 * phi) + A4 * Math.sin(4 * phi));
      const sinP = Math.sin(lat);
      const cosP = Math.cos(lat);
      const tanP = Math.tan(lat);
      const v = a / Math.sqrt(1 - e2 * sinP * sinP);
      const rho = (a * (1 - e2)) / Math.pow(1 - e2 * sinP * sinP, 1.5);
      const psi = v / rho;
      const dL = lng - lam0;
      const N = N0 + (M(lat) - M(phi0)) + (v * sinP * cosP * dL * dL) / 2;
      const E = E0 + v * cosP * dL + (v * Math.pow(cosP, 3) * (psi - tanP * tanP) * Math.pow(dL, 3)) / 6;
      return { E: Math.round(E), N: Math.round(N) };
    }

    function haversineMeters(lat1, lng1, lat2, lng2) {
      const R = 6371000;
      const toRad = (d) => (d * Math.PI) / 180;
      const dLat = toRad(lat2 - lat1);
      const dLng = toRad(lng2 - lng1);
      const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
      return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }

    function compassDir(lat1, lng1, lat2, lng2) {
      const toRad = (d) => (d * Math.PI) / 180;
      const dL = toRad(lng2 - lng1);
      const y = Math.sin(dL) * Math.cos(toRad(lat2));
      const x = Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) - Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dL);
      const brg = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
      const dirs = ['正北', '東北', '正東', '東南', '正南', '西南', '正西', '西北'];
      return dirs[Math.round(brg / 45) % 8];
    }

    function renderSosCoords(lat, lng, acc, alt, data) {
      let best = null;
      let bestDist = Infinity;
      if (data && Array.isArray(data.posts)) {
        for (const p of data.posts) {
          const d = haversineMeters(lat, lng, p[1], p[2]);
          if (d < bestDist) {
            bestDist = d;
            best = p;
          }
        }
      }
      const hk80 = wgs84ToHk1980(lat, lng);
      const wgsText = `${lat.toFixed(5)}°N, ${lng.toFixed(5)}°E`;
      const hk80Text = `E ${hk80.E}, N ${hk80.N}`;
      const accText = Number.isFinite(acc) ? `±${Math.round(acc)} m` : '未知';
      const altText = Number.isFinite(alt) ? `${Math.round(alt)} m` : '未取得';

      if (sosWgs84El) sosWgs84El.textContent = wgsText;
      if (sosHk80El) sosHk80El.textContent = hk80Text;
      if (sosAltAccEl) sosAltAccEl.textContent = `海拔 ${altText} · 誤差 ${accText}`;

      let postSentence = '';
      if (best) {
        const postId = best[0];
        const trailName = data.trails[best[3]] || '郊野公園遠足徑';
        const parkName = data.parks[best[4]] || '';
        const utm = best[5] || '';
        const distStr = bestDist < 1000 ? `約 ${Math.round(bestDist)} 米` : `約 ${(bestDist / 1000).toFixed(2)} 公里`;
        const dir = compassDir(best[1], best[2], lat, lng);
        if (sosPostIdEl) sosPostIdEl.textContent = postId;
        if (sosPostDistEl) sosPostDistEl.textContent = `距標距柱${dir} ${distStr}`;
        if (sosPostMetaEl) {
          sosPostMetaEl.textContent = [trailName, parkName, utm ? `UTM ${utm}` : ''].filter(Boolean).join(' · ');
        }
        postSentence = `近【${trailName}】漁護署標距柱【${postId}】${dir}${distStr}${utm ? `（UTM ${utm}）` : ''}，`;
      } else {
        if (sosPostIdEl) sosPostIdEl.textContent = '未配對';
        if (sosPostDistEl) sosPostDistEl.textContent = '';
        if (sosPostMetaEl) sosPostMetaEl.textContent = '請直接報讀下方 WGS84 或 HK1980 座標';
      }

      const script = `你好，我喺香港郊野需要求助。我目前位置${postSentence}GPS 座標係北緯 ${lat.toFixed(5)}、東經 ${lng.toFixed(5)}（香港方格網 E ${hk80.E}, N ${hk80.N}）${Number.isFinite(alt) ? `，海拔約 ${Math.round(alt)} 米` : ''}，定位誤差約 ${accText}。`;
      if (sosScriptEl) sosScriptEl.textContent = script;
      if (sosWaBtn) {
        const waMsg = `${script}\n地圖位置：https://maps.google.com/?q=${lat.toFixed(6)},${lng.toFixed(6)}`;
        sosWaBtn.href = `https://wa.me/?text=${encodeURIComponent(waMsg)}`;
      }
      if (sosResultBox) sosResultBox.hidden = false;
      if (sosStatusEl) sosStatusEl.textContent = '已於本機完成 GPS 定位與最近漁護署標距柱配對。';
    }

    const openSos = () => {
      sosModal.hidden = false;
      document.body.style.overflow = 'hidden';
      loadDistancePosts().catch(() => {});
    };
    const closeSos = () => {
      sosModal.hidden = true;
      document.body.style.overflow = '';
    };

    sosOpenBtn.addEventListener('click', openSos);
    sosCloseBtn?.addEventListener('click', closeSos);
    sosModal.addEventListener('click', (e) => {
      if (e.target === sosModal) closeSos();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !sosModal.hidden) closeSos();
    });

    sosLocateBtn?.addEventListener('click', async () => {
      if (!navigator.geolocation) {
        if (sosStatusEl) sosStatusEl.textContent = '此裝置瀏覽器不支援 GPS 定位，請直接撥打 999 並報讀附近標距柱編號。';
        return;
      }
      if (sosStatusEl) sosStatusEl.textContent = '正在讀取裝置 GPS 衛星位置及本機 1,078 支漁護署標距柱…';
      let data = null;
      try { data = await loadDistancePosts(); } catch {}
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const { latitude, longitude, accuracy, altitude } = pos.coords;
          renderSosCoords(latitude, longitude, accuracy, altitude, data);
        },
        (err) => {
          const msg = err.code === 1
            ? '請允許瀏覽器存取位置權限，或直接撥打 999 並報讀最近見到的標距柱編號。'
            : '暫時未能取得 GPS 訊號（請移至較開揚位置重試，或直接撥打 999）。';
          if (sosStatusEl) sosStatusEl.textContent = msg;
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
      );
    });

    sosCopyBtn?.addEventListener('click', async () => {
      const text = sosScriptEl?.textContent || '';
      if (!text) return;
      try {
        await navigator.clipboard.writeText(text);
        sosCopyBtn.textContent = '已複製報位用語 ✓';
        setTimeout(() => { sosCopyBtn.textContent = '複製報位用語'; }, 2000);
      } catch {
        sosCopyBtn.textContent = '請長按上方文字複製';
      }
    });

    // Safe test hook to verify offline distance-post matching & HK1980 math
    window._ridgeSosTestCoord = async (lat, lng) => {
      const data = await loadDistancePosts();
      renderSosCoords(lat, lng, 10, 266, data);
      return {
        post: sosPostIdEl?.textContent,
        meta: sosPostMetaEl?.textContent,
        hk80: sosHk80El?.textContent,
        script: sosScriptEl?.textContent,
      };
    };
  }
})();
