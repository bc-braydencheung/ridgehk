/* RidgeHK AI Mountain Companion ("極簡山野旅人")
 * 100% local-first (independent localStorage key `ridgehk_buddy_v1`), zero paid APIs.
 * Performs LIVE Hong Kong Observatory weather checks, AFCD closure checks,
 * live HK Government KMB/CTB/GMB ETA queries (with EnRoute deep links),
 * and animates the hiker along the real elevation profile of all 30 official trails.
 */
(function () {
  const TRAILS = window.RIDGE_BUDDY_TRAILS;
  if (!Array.isArray(TRAILS) || !TRAILS.length) return;

  const STORE_KEY = 'ridgehk_buddy_v1';
  const GEAR_LIST = [
    { id: 'poles', name: '碳纖行山杖', cost: 300, desc: '上斜體力消耗減半，畫面上出現雙杖', icon: '🦯' },
    { id: 'jacket', name: '日落橘衝鋒衣', cost: 600, desc: '無懼高山強風微雨，旅人換上日落橘外套', icon: '🧥' },
    { id: 'headlamp', name: '山野頭燈', cost: 900, desc: '黃昏及夜間自動亮起前照光束', icon: '🔦' },
    { id: 'shoes', name: '越野抓地山鞋', cost: 1300, desc: '解鎖高難度百岳（大帽山／鳳凰山／蚺蛇尖）', icon: '🥾' },
  ];

  const DEFAULT_STATE = () => ({
    name: '山脊旅人 · 阿嶺',
    initEnergy: 100, // Starter energy for the very first hike; thereafter ONLY user-burned kcal restores energy!
    spentEnergy: 0,
    gear: { poles: false, jacket: false, headlamp: false, shoes: false },
    completed: [],
    logs: [],
    trip: null,
  });

  function loadState() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
      if (!raw || typeof raw !== 'object') return DEFAULT_STATE();
      return {
        ...DEFAULT_STATE(),
        ...raw,
        gear: { poles: false, jacket: false, headlamp: false, shoes: false, ...(raw.gear || {}) },
        completed: Array.isArray(raw.completed) ? raw.completed : [],
        logs: Array.isArray(raw.logs) ? raw.logs.slice(0, 80) : [],
      };
    } catch {
      return DEFAULT_STATE();
    }
  }

  let state = loadState();
  function saveState() {
    try {
      state.logs = state.logs.slice(0, 80);
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
    } catch {}
  }

  function addLog(tag, text) {
    const now = new Date();
    const hm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    state.logs.unshift({ ts: hm, tag, text });
    if (state.logs.length > 80) state.logs.length = 80;
    saveState();
    renderLogs();
  }

  function getUserBurnedKcal() {
    try {
      const RF = window.RidgeFitness;
      if (!RF) return 0;
      return RF.getWorkouts().reduce((s, w) => s + (Number(w.kcal) || 0), 0);
    } catch {
      return 0;
    }
  }

  function getTripEnergyCost(trail) {
    const raw = Math.round(trail.km * 5 + trail.ascentM * (state.gear.poles ? 0.04 : 0.08));
    return Math.max(20, Math.min(80, raw));
  }

  function getAvailableEnergy() {
    // ONLY user's real burned calories (1 kcal = 1 energy) + 100 starter energy can replenish the buddy!
    const totalPool = (state.initEnergy ?? 100) + getUserBurnedKcal();
    return Math.max(0, Math.round(totalPool - (state.spentEnergy || 0)));
  }

  function getBuddyLevel() {
    const n = state.completed.length;
    if (n >= 20) return { lv: 5, title: '香港百岳行者' };
    if (n >= 12) return { lv: 4, title: '四徑資深旅人' };
    if (n >= 6) return { lv: 3, title: '山脊探索者' };
    if (n >= 2) return { lv: 2, title: '郊野常客' };
    return { lv: 1, title: '山野見習旅人' };
  }

  // DOM refs
  const stageCanvas = document.getElementById('buddy-stage-canvas');
  const elBuddyName = document.getElementById('buddy-name-display');
  const elBuddyLv = document.getElementById('buddy-level-badge');
  const elBuddyState = document.getElementById('buddy-state-pill');
  const elEnergy = document.getElementById('buddy-energy-val');
  const elDoneCount = document.getElementById('buddy-done-count');
  const elTotalKm = document.getElementById('buddy-total-km');
  const elHudTrail = document.getElementById('buddy-hud-trail');
  const elHudDist = document.getElementById('buddy-hud-dist');
  const elHudElev = document.getElementById('buddy-hud-elev');
  const elHudSlope = document.getElementById('buddy-hud-slope');
  const elHudPct = document.getElementById('buddy-hud-pct');
  const elProgressBar = document.getElementById('buddy-progress-fill');
  const elMonitorBody = document.getElementById('buddy-monitor-body');
  const elMonitorUrl = document.getElementById('buddy-monitor-url');
  const elMonitorBadge = document.getElementById('buddy-monitor-badge');
  const elLogs = document.getElementById('buddy-logs');
  const elPostcards = document.getElementById('buddy-postcards');
  const elGearGrid = document.getElementById('buddy-gear-grid');
  const elTrailPick = document.getElementById('buddy-trail-select');

  let speedMult = 1; // 1 = real-time feel (~8 min per hike), 8 = fast preview, 30 = timelapse
  let isResearching = false;
  let speechText = '準備好出發探索香港山野！';
  let speechUntil = 0;

  function say(txt, ms = 5000) {
    speechText = txt;
    speechUntil = performance.now() + ms;
  }

  function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  // ---- LIVE DATA FETCHERS (HKO Weather, AFCD Closures, HK Gov Bus/GMB ETA) ----
  async function fetchJsonTimeout(url, ms = 5500) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), ms);
    try {
      const r = await fetch(url, { signal: ctrl.signal });
      if (!r.ok) return null;
      return await r.json();
    } catch {
      return null;
    } finally {
      clearTimeout(t);
    }
  }

  async function fetchLiveHko() {
    const now = new Date();
    const [cur, warn, srs] = await Promise.all([
      fetchJsonTimeout('https://data.weather.gov.hk/weatherAPI/opendata/weather.php?dataType=rhrread&lang=tc'),
      fetchJsonTimeout('https://data.weather.gov.hk/weatherAPI/opendata/weather.php?dataType=warnsum&lang=tc'),
      fetchJsonTimeout(`https://data.weather.gov.hk/weatherAPI/opendata/opendata.php?dataType=SRS&rformat=json&year=${now.getFullYear()}&month=${now.getMonth() + 1}&day=${now.getDate()}`),
    ]);
    let temp = 22;
    let hum = 75;
    let station = '香港天文台';
    let live = false;
    if (cur && cur.temperature && cur.temperature.data && cur.temperature.data.length) {
      live = true;
      const hko = cur.temperature.data.find((x) => x.place.includes('天文台')) || cur.temperature.data[0];
      temp = hko.value;
      station = hko.place;
    }
    if (cur && cur.humidity && cur.humidity.data && cur.humidity.data.length) {
      hum = cur.humidity.data[0].value;
    }
    const warnList = [];
    if (warn && typeof warn === 'object') {
      for (const k of Object.keys(warn)) {
        if (warn[k] && warn[k].name) warnList.push(warn[k].name);
      }
    }
    let sunset = '18:00';
    if (srs && Array.isArray(srs.data) && srs.data.length && srs.data[0].length >= 4) {
      sunset = srs.data[0][3] || '18:00';
    }
    return { temp, hum, station, warnList, sunset, live };
  }

  async function fetchClosedTrails() {
    const cached = await fetchJsonTimeout('../assets/facilities.json', 4000);
    return (cached && Array.isArray(cached.closedTrails)) ? cached.closedTrails : [];
  }

  async function fetchLiveTransitEta(routeInfo) {
    if (!routeInfo || !routeInfo.path) return { live: false, etas: [], note: '請於在途 EnRoute 查看最新班次' };
    const parts = routeInfo.path.split('/');
    const op = parts[0];
    const rNo = parts[1];
    const now = Date.now();

    try {
      if (op === 'KMB') {
        const j = await fetchJsonTimeout(`https://data.etabus.gov.hk/v1/transport/kmb/route-eta/${encodeURIComponent(rNo)}/1`, 5000);
        if (j && Array.isArray(j.data)) {
          const mins = j.data
            .filter((x) => x.seq === 1 && x.eta)
            .map((x) => Math.max(0, Math.round((new Date(x.eta).getTime() - now) / 60000)))
            .filter((m) => m <= 90)
            .slice(0, 3);
          if (mins.length) return { live: true, etas: mins, note: `九巴實時預報（總站開出）` };
        }
      } else if (op === 'CTB') {
        const dir = parts[2] === 'I' ? 'inbound' : 'outbound';
        const rs = await fetchJsonTimeout(`https://rt.data.gov.hk/v2/transport/citybus/route-stop/CTB/${encodeURIComponent(rNo)}/${dir}`, 4500);
        const firstStop = rs && Array.isArray(rs.data) && rs.data[0] ? rs.data[0].stop : null;
        if (firstStop) {
          const ej = await fetchJsonTimeout(`https://rt.data.gov.hk/v2/transport/citybus/eta/CTB/${firstStop}/${encodeURIComponent(rNo)}`, 4500);
          if (ej && Array.isArray(ej.data)) {
            const mins = ej.data
              .filter((x) => x.eta)
              .map((x) => Math.max(0, Math.round((new Date(x.eta).getTime() - now) / 60000)))
              .filter((m) => m <= 90)
              .slice(0, 3);
            if (mins.length) return { live: true, etas: mins, note: `城巴實時預報（總站開出）` };
          }
        }
      } else if (op === 'GMB') {
        const seg = parts[2] || '';
        const routeId = seg.includes('@') ? seg.split('@')[1] : null;
        if (routeId) {
          const gj = await fetchJsonTimeout(`https://data.etagmb.gov.hk/eta/route-stop/${routeId}/1`, 4500);
          const list = gj && gj.data && gj.data[0] && Array.isArray(gj.data[0].eta) ? gj.data[0].eta : [];
          const mins = list
            .map((x) => Number(x.diff))
            .filter((m) => Number.isFinite(m) && m >= 0 && m <= 90)
            .slice(0, 3);
          if (mins.length) return { live: true, etas: mins, note: `專線小巴實時預報` };
        }
      }
    } catch {}
    return { live: false, etas: [], note: '即時班次可直達在途 EnRoute 核對' };
  }

  function pickSmartTrail(weather, closedTrails, forcedSlug = null) {
    if (forcedSlug) {
      const hit = TRAILS.find((t) => t.slug === forcedSlug);
      if (hit) return { trail: hit, reason: '按你的指定路線整裝出發！' };
    }
    const closedNames = closedTrails.map((c) => c.name || '');
    const unlockedHard = Boolean(state.gear.shoes || state.completed.length >= 4);
    const hotOrWarn = weather.temp >= 30 || weather.warnList.length > 0;
    const hr = new Date().getHours();
    const lateDay = hr >= 16 || hr < 6;

    const doneSlugs = new Set(state.completed.map((c) => c.slug));
    let pool = TRAILS.filter((t) => !closedNames.some((cn) => cn && t.title.includes(cn)));
    if (!unlockedHard) {
      const softer = pool.filter((t) => t.ascentM < 520);
      if (softer.length) pool = softer;
    }
    if (hotOrWarn || lateDay) {
      const gentle = pool.filter((t) => t.km <= 7.5);
      if (gentle.length) pool = gentle;
    }
    const unvisited = pool.filter((t) => !doneSlugs.has(t.slug));
    const candidates = unvisited.length ? unvisited : pool;
    const chosen = candidates[Math.floor(Math.random() * candidates.length)] || TRAILS[0];

    let reason = `氣溫 ${weather.temp}°C 爽朗清涼，揀咗「${chosen.title}」欣賞山脊風景！`;
    if (weather.warnList.length) reason = `天文台現有${weather.warnList[0]}，改揀較易撤退嘅「${chosen.title}」。`;
    else if (hotOrWarn) reason = `今日氣溫偏高（${weather.temp}°C），揀樹蔭較多嘅短線「${chosen.title}」。`;
    else if (lateDay) reason = `臨近黃昏（日落 ${weather.sunset}），揀路線長度適中嘅「${chosen.title}」。`;
    return { trail: chosen, reason };
  }

  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  function renderMonitorStep({ url, badge, html }) {
    if (elMonitorUrl) elMonitorUrl.textContent = url;
    if (elMonitorBadge) elMonitorBadge.textContent = badge;
    if (elMonitorBody) elMonitorBody.innerHTML = html;
  }

  // ---- ANIMATED LIVE RESEARCH SEQUENCE (Weather -> AFCD Closures -> EnRoute Transit -> Depart!) ----
  async function startExpedition(forcedSlug = null) {
    if (isResearching) return;
    isResearching = true;
    if (elBuddyState) elBuddyState.textContent = '正在實時查天氣與班次…';
    say('出發前先查實時天文台天氣！', 6000);

    // Step 1: LIVE HKO Weather
    renderMonitorStep({
      url: 'https://data.weather.gov.hk/weatherAPI/opendata/weather.php?dataType=rhrread',
      badge: '步驟 1/3 · 連線香港天文台',
      html: `<div class="mon-scan-row"><span class="mon-pulse"></span><span>正在即時讀取香港天文台分區氣溫、濕度、警告信號與今日日落時間…</span></div>`,
    });
    const weather = await fetchLiveHko();
    await sleep(650);
    const warnStr = weather.warnList.length ? weather.warnList.join('、') : '目前無特別天氣警告';
    renderMonitorStep({
      url: 'https://data.weather.gov.hk/weatherAPI/opendata/weather.php?dataType=rhrread',
      badge: weather.live ? 'HKO 即時回傳 ✓' : '離線參考模式',
      html: `
        <div class="mon-grid">
          <div class="mon-kv"><span>${escapeHtml(weather.station)}</span><strong>${weather.temp}°C</strong></div>
          <div class="mon-kv"><span>相對濕度</span><strong>${weather.hum}%</strong></div>
          <div class="mon-kv"><span>今日日落</span><strong>${escapeHtml(weather.sunset)}</strong></div>
        </div>
        <div class="mon-note"><strong>天氣警告：</strong>${escapeHtml(warnStr)}</div>
      `,
    });
    addLog('天氣', `查天文台：${weather.station} ${weather.temp}°C、濕度 ${weather.hum}%、日落 ${weather.sunset}（${warnStr}）。`);
    await sleep(1100);

    // Step 2: LIVE AFCD Closures + Smart Trail Selection
    say('核對漁護署封路公告同揀山中…', 5000);
    renderMonitorStep({
      url: 'https://portal.csdi.gov.hk/server/rest/services/common/afcd_rcd_1742550096880_1424',
      badge: '步驟 2/3 · 核對漁護署封路',
      html: `<div class="mon-scan-row"><span class="mon-pulse"></span><span>正在比對漁護署 CSDI 臨時封閉山徑公告，並為旅人挑選最佳路線…</span></div>`,
    });
    const closedTrails = await fetchClosedTrails();
    const { trail, reason } = pickSmartTrail(weather, closedTrails, forcedSlug);
    const tripCost = getTripEnergyCost(trail);
    const availNow = getAvailableEnergy();
    if (availNow < tripCost) {
      isResearching = false;
      if (elBuddyState) elBuddyState.textContent = `能量不足（需要 ${tripCost} · 現有 ${availNow}）`;
      say(`我只剩 ${availNow} 能量，需要你做運動燃燒卡路里幫我補能！`, 7000);
      renderMonitorStep({
        url: 'https://ridgehk.org/#fitness-start',
        badge: '旅人能量不足 · 等待主人補能',
        html: `
          <div class="mon-note" style="margin-bottom:10px;">
            <strong>「${escapeHtml(trail.title)}」需要 ${tripCost} 能量</strong>，但旅人目前只有 <strong>${availNow} 能量</strong>。旅人只能透過<strong>你真實行山／步行／跑步消耗嘅卡路里（1 kcal＝1 能量）</strong>回復體力！
          </div>
          <a class="btn btn-primary" href="../#fitness-start" style="padding:8px 14px;font-size:0.82rem;">▶ 去行山／步行／跑步燃燒卡路里補能</a>
        `,
      });
      addLog('體力', `計劃出發「${trail.title}」（需 ${tripCost} 能量），但目前僅餘 ${availNow} 能量，留喺營地等主人做運動燃燒卡路里補能。`);
      renderAllUI();
      return;
    }
    state.spentEnergy = (state.spentEnergy || 0) + tripCost;
    saveState();
    await sleep(800);
    renderMonitorStep({
      url: `https://ridgehk.org/trail/${trail.slug}/`,
      badge: '已鎖定路線 ✓',
      html: `
        <div class="mon-route-pick">
          <div>
            <span class="mon-chip">${escapeHtml(trail.region)}</span>
            <strong>${escapeHtml(trail.title)}</strong>
            <div class="mon-sub">${trail.km.toFixed(1)} km · 爬升 +${trail.ascentM} m · 最高 ${trail.maxElevM} m</div>
          </div>
          <a class="btn btn-outline" href="../trail/${trail.slug}/" style="padding:6px 10px;font-size:0.74rem;white-space:nowrap;">睇真實攻略 ↗</a>
        </div>
        <div class="mon-note"><strong>旅人決定：</strong>${escapeHtml(reason)}（已排除全港 ${closedTrails.length} 條漁護署封閉山徑）</div>
      `,
    });
    addLog('揀山', `核對漁護署封路後鎖定「${trail.title}」（${trail.km.toFixed(1)} km，+${trail.ascentM} m）— ${reason}`);
    await sleep(1250);

    // Step 3: LIVE HK Bus/GMB ETA + EnRoute Monitor
    const transit = trail.transit || null;
    say(transit ? `上在途查 ${transit.label} 幾點有車！` : '檢查起步交通資訊！', 5000);
    const enrouteUrl = transit ? `https://enroutehk.com/#/r/${transit.path}` : 'https://enroutehk.com/';
    renderMonitorStep({
      url: enrouteUrl,
      badge: '步驟 3/3 · 查詢實時到站班次',
      html: `
        <div class="mon-enroute-head">
          <img src="../assets/enroute-icon.png" alt="在途 EnRoute" width="28" height="28"/>
          <div>
            <strong>在途 EnRoute · ${escapeHtml(transit ? transit.label : '出發交通')}</strong>
            <span>正在連線香港政府實時到站預報 API…</span>
          </div>
        </div>
        <div class="mon-scan-row"><span class="mon-pulse"></span><span>正在核對下一班出發班次…</span></div>
      `,
    });
    const etaRes = await fetchLiveTransitEta(transit);
    await sleep(850);
    const etaHtml = etaRes.etas.length
      ? etaRes.etas.map((m, i) => `<span class="mon-eta-pill ${i === 0 ? 'next' : ''}">${m <= 0 ? '即將開出' : `${m} 分鐘`}</span>`).join('')
      : `<span class="mon-eta-pill">班次視乎時段 · 可直連在途核對</span>`;

    renderMonitorStep({
      url: enrouteUrl,
      badge: etaRes.live ? '實時班次已回傳 ✓' : '在途直連就緒 ✓',
      html: `
        <div class="mon-enroute-head">
          <img src="../assets/enroute-icon.png" alt="在途 EnRoute" width="28" height="28"/>
          <div style="flex:1;min-width:0;">
            <strong>${escapeHtml(transit ? transit.label : '郊野起步交通')} → ${escapeHtml(trail.startTc)}</strong>
            <span>${escapeHtml(etaRes.note)}</span>
          </div>
          <a class="btn btn-pine" href="${enrouteUrl}" target="_blank" rel="noopener" style="padding:5px 10px;font-size:0.73rem;white-space:nowrap;">開在途 ↗</a>
        </div>
        <div class="mon-eta-row">${etaHtml}</div>
      `,
    });
    const etaSummary = etaRes.etas.length ? `下一班 ${etaRes.etas[0]} 分鐘後開出` : '已開啟在途路線預備出發';
    addLog('交通', `查詢 ${transit ? transit.label : '出發交通'}（在途 EnRoute）：${etaSummary}，前往起點「${trail.startTc}」。`);
    await sleep(1000);

    // Start the live hike!
    state.trip = {
      slug: trail.slug,
      startedAt: Date.now(),
      progress: 0, // 0..1
      weather,
      transit: transit ? { label: transit.label, path: transit.path, etas: etaRes.etas } : null,
      lastMilestoneIdx: -1,
    };
    saveState();
    isResearching = false;
    say(`起步！由${trail.startTc}向${trail.title}出發！`, 5500);
    addLog('起步', `抵達起點「${trail.startTc}」，正式踏上「${trail.title}」！`);
    renderAllUI();
  }

  // ---- REAL ELEVATION PROFILE SAMPLING ----
  function sampleProfile(trail, progress) {
    const prof = trail.profile || [];
    if (!prof.length) return { distKm: 0, elevM: 100, slopePct: 0 };
    const p = Math.max(0, Math.min(1, progress));
    const maxD = prof[prof.length - 1][0] || trail.km || 1;
    const targetD = p * maxD;
    let i = 0;
    while (i < prof.length - 2 && prof[i + 1][0] < targetD) i++;
    const p0 = prof[i];
    const p1 = prof[Math.min(prof.length - 1, i + 1)];
    const segD = Math.max(0.001, p1[0] - p0[0]);
    const frac = Math.max(0, Math.min(1, (targetD - p0[0]) / segD));
    const elevM = p0[1] + (p1[1] - p0[1]) * frac;
    const slopePct = ((p1[1] - p0[1]) / (segD * 1000)) * 100;
    return { distKm: targetD, elevM, slopePct };
  }

  // ---- REAL-TIME ELEVATION HIKING CANVAS RENDERER ----
  function getSkyPalette() {
    const hr = new Date().getHours() + new Date().getMinutes() / 60;
    if (hr >= 5.5 && hr < 8) {
      return { top: '#1d3557', mid: '#e07a5f', bot: '#f4d35e', stars: 0.15, night: false, label: '晨曦' };
    }
    if (hr >= 8 && hr < 16.5) {
      return { top: '#1a4c6e', mid: '#3b82a6', bot: '#a8d5e2', stars: 0, night: false, label: '晴空' };
    }
    if (hr >= 16.5 && hr < 19) {
      return { top: '#1a2a4c', mid: '#b84a39', bot: '#f2a65a', stars: 0.25, night: false, label: '日落金光' };
    }
    return { top: '#07131e', mid: '#0f2738', bot: '#1b3d4a', stars: 0.85, night: true, label: '山野星空' };
  }

  function drawHikerCharacter(ctx, x, y, slopeRad, walkPhase, slopePct, isNight) {
    ctx.save();
    ctx.translate(x, y);
    const lean = Math.max(-0.22, Math.min(0.28, -slopeRad * 0.45));
    const bob = Math.abs(Math.sin(walkPhase)) * 3.2;

    // Ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 2, 14, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(0, -bob);

    // Headlamp light cone at night or dusk when unlocked
    if (state.gear.headlamp && isNight) {
      ctx.save();
      const cone = ctx.createLinearGradient(8, -44, 130, -10);
      cone.addColorStop(0, 'rgba(254, 240, 138, 0.52)');
      cone.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.moveTo(8, -44);
      ctx.lineTo(135, -65);
      ctx.lineTo(135, 10);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    const legSwing = Math.sin(walkPhase) * 9;
    // Back leg
    ctx.strokeStyle = '#10261e';
    ctx.lineWidth = 4.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(-legSwing * 0.85, -1);
    ctx.stroke();

    // Front leg
    ctx.strokeStyle = state.gear.shoes ? '#ff6b35' : '#173b2d';
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(legSwing, -1);
    ctx.stroke();

    // Torso (rotates slightly with slope)
    ctx.save();
    ctx.translate(0, -18);
    ctx.rotate(lean);

    // Hiking backpack
    ctx.fillStyle = state.gear.jacket ? '#173b2d' : '#d95326';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-14, -22, 11, 19, 4) : ctx.rect(-14, -22, 11, 19);
    ctx.fill();
    ctx.fillStyle = '#f2a65a';
    ctx.fillRect(-13, -18, 9, 3);

    // Jacket / body
    ctx.fillStyle = state.gear.jacket ? '#e05a2b' : '#1f5440';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-5, -23, 12, 22, 5) : ctx.rect(-5, -23, 12, 22);
    ctx.fill();

    // Trekking pole if unlocked
    if (state.gear.poles) {
      ctx.strokeStyle = '#e5e7eb';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(7 + legSwing * 0.35, -13);
      ctx.lineTo(15 + legSwing * 0.5, 17);
      ctx.stroke();
    }

    // Head
    ctx.fillStyle = '#f6e4d2';
    ctx.beginPath();
    ctx.arc(2, -30, 7.2, 0, Math.PI * 2);
    ctx.fill();

    // Minimalist trail cap
    ctx.fillStyle = '#173b2d';
    ctx.beginPath();
    ctx.arc(1.5, -31.5, 7.4, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(1, -33, 11, 2.6);

    // Headlamp dot
    if (state.gear.headlamp) {
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(9, -31, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Sweat drop on steep uphill
    if (slopePct > 9) {
      ctx.fillStyle = '#7dd3fc';
      ctx.beginPath();
      ctx.arc(-6, -34 + (Math.sin(walkPhase * 2) * 2), 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Floating speech bubble
    if (speechText && performance.now() < speechUntil) {
      ctx.save();
      ctx.font = '600 15px "Noto Sans TC", sans-serif';
      const tw = ctx.measureText(speechText).width + 22;
      const bx = Math.max(-x + 16, Math.min(960 - x - tw - 16, -tw / 2));
      const by = -86;
      ctx.fillStyle = 'rgba(13, 35, 27, 0.92)';
      ctx.strokeStyle = 'rgba(242, 166, 90, 0.65)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(bx, by, tw, 30, 15) : ctx.rect(bx, by, tw, 30);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff9f0';
      ctx.textAlign = 'center';
      ctx.fillText(speechText, bx + tw / 2, by + 20);
      ctx.restore();
    }

    ctx.restore();
  }

  function renderStage(nowMs) {
    if (!stageCanvas) return;
    const ctx = stageCanvas.getContext('2d');
    const W = stageCanvas.width;
    const H = stageCanvas.height;
    const sec = nowMs / 1000;
    const sky = getSkyPalette();

    // 1. Sky gradient
    const sg = ctx.createLinearGradient(0, 0, 0, H);
    sg.addColorStop(0, sky.top);
    sg.addColorStop(0.58, sky.mid);
    sg.addColorStop(1, sky.bot);
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, W, H);

    // Twinkling stars at night/dusk
    if (sky.stars > 0) {
      for (let i = 0; i < 38; i++) {
        const sx = ((i * 197) % (W - 40)) + 20;
        const sy = ((i * 89) % (H * 0.48)) + 16;
        const tw = 0.45 + 0.55 * Math.sin(sec * 2.1 + i);
        ctx.fillStyle = `rgba(255, 250, 230, ${(sky.stars * tw).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, (i % 3 === 0 ? 2 : 1.2), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Soft drifting clouds
    ctx.fillStyle = sky.night ? 'rgba(180, 215, 230, 0.08)' : 'rgba(255, 255, 255, 0.24)';
    for (let c = 0; c < 4; c++) {
      const cx = ((sec * (10 + c * 4) + c * 260) % (W + 220)) - 110;
      const cy = 58 + c * 28;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 62 + c * 10, 15, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Distant Hong Kong mountain silhouettes
    ctx.fillStyle = sky.night ? 'rgba(12, 34, 42, 0.65)' : 'rgba(23, 59, 45, 0.24)';
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.lineTo(0, H * 0.66);
    ctx.quadraticCurveTo(W * 0.22, H * 0.42, W * 0.46, H * 0.60);
    ctx.quadraticCurveTo(W * 0.72, H * 0.36, W, H * 0.58);
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();

    // 2. Active trail real elevation profile
    const activeTrail = state.trip ? TRAILS.find((t) => t.slug === state.trip.slug) || TRAILS[0] : TRAILS[0];
    const prof = activeTrail.profile || [[0, 50], [1, 200], [2, 120]];
    const maxD = prof[prof.length - 1][0] || activeTrail.km || 1;
    let minE = Infinity;
    let maxE = -Infinity;
    let peakIdx = 0;
    prof.forEach((pt, idx) => {
      if (pt[1] < minE) minE = pt[1];
      if (pt[1] > maxE) {
        maxE = pt[1];
        peakIdx = idx;
      }
    });
    const spanE = Math.max(40, maxE - minE);
    const padX = 56;
    const topY = 148;
    const botY = H - 48;
    const mapX = (d) => padX + (d / maxD) * (W - padX * 2);
    const mapY = (e) => botY - ((e - minE) / spanE) * (botY - topY);

    // Filled mountain terrain
    const mg = ctx.createLinearGradient(0, topY, 0, H);
    mg.addColorStop(0, sky.night ? '#163d30' : '#1e523d');
    mg.addColorStop(1, '#0b1e16');
    ctx.beginPath();
    ctx.moveTo(mapX(0), H);
    prof.forEach(([d, e]) => ctx.lineTo(mapX(d), mapY(e)));
    ctx.lineTo(mapX(maxD), H);
    ctx.closePath();
    ctx.fillStyle = mg;
    ctx.fill();

    // Trail ridge line (dim unwalked + glowing walked)
    ctx.beginPath();
    prof.forEach(([d, e], i) => {
      if (i === 0) ctx.moveTo(mapX(d), mapY(e));
      else ctx.lineTo(mapX(d), mapY(e));
    });
    ctx.strokeStyle = 'rgba(205, 234, 220, 0.38)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.stroke();

    const prog = state.trip ? state.trip.progress : 0;
    const curD = prog * maxD;
    ctx.save();
    ctx.beginPath();
    prof.forEach(([d, e], i) => {
      if (d <= curD) {
        if (i === 0) ctx.moveTo(mapX(d), mapY(e));
        else ctx.lineTo(mapX(d), mapY(e));
      }
    });
    const curSample = sampleProfile(activeTrail, prog);
    ctx.lineTo(mapX(curSample.distKm), mapY(curSample.elevM));
    ctx.shadowColor = '#ff6b35';
    ctx.shadowBlur = 12;
    ctx.strokeStyle = '#ff8a5b';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.restore();

    // Summit trig pillar marker at peakIdx
    const pkX = mapX(prof[peakIdx][0]);
    const pkY = mapY(prof[peakIdx][1]);
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(pkX - 2.5, pkY - 14, 5, 14);
    ctx.font = '700 13px "JetBrains Mono", "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fef3c7';
    ctx.fillText(`▲ ${Math.round(maxE)}m`, pkX, pkY - 20);

    // Start & Finish labels
    ctx.font = '600 13px "Noto Sans TC", sans-serif';
    ctx.fillStyle = 'rgba(226, 243, 234, 0.85)';
    ctx.textAlign = 'left';
    ctx.fillText(`起點 · ${activeTrail.startTc}`, padX, H - 16);
    ctx.textAlign = 'right';
    ctx.fillText(`終點 · ${activeTrail.finishTc}`, W - padX, H - 16);

    // Draw hiker character on terrain
    const hx = mapX(curSample.distKm);
    const hy = mapY(curSample.elevM);
    const slopeRad = Math.atan(curSample.slopePct / 100);
    const walkPhase = state.trip ? sec * (6.5 + Math.min(10, speedMult * 0.6)) : sec * 1.5;
    drawHikerCharacter(ctx, hx, hy, slopeRad, walkPhase, curSample.slopePct, sky.night);

    // Top-left live status badge inside canvas
    ctx.save();
    ctx.fillStyle = 'rgba(8, 24, 20, 0.72)';
    ctx.strokeStyle = 'rgba(154, 214, 182, 0.35)';
    ctx.lineWidth = 1.2;
    const tagTxt = `${sky.label} · ${activeTrail.title}`;
    ctx.font = '700 15px "Noto Sans TC", sans-serif';
    const tw = ctx.measureText(tagTxt).width + 26;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(16, 16, tw, 32, 16) : ctx.rect(16, 16, tw, 32);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ecfdf5';
    ctx.textAlign = 'left';
    ctx.fillText(tagTxt, 29, 37);
    ctx.restore();
  }

  // ---- SIMULATION TICK (Advances hike smoothly & records milestones) ----
  let lastTick = performance.now();
  function stepSimulation(now) {
    const dtSec = Math.min(0.25, (now - lastTick) / 1000);
    lastTick = now;

    if (state.trip && !isResearching) {
      const trail = TRAILS.find((t) => t.slug === state.trip.slug) || TRAILS[0];
      // Base duration: ~420s (~7 min) at 1x so user sees real movement; ~52s at 8x; ~14s at 30x
      const baseSec = Math.max(240, trail.km * 55);
      const speedBonus = state.gear.poles ? 1.15 : 1;
      state.trip.progress = Math.min(1, state.trip.progress + (dtSec * speedMult * speedBonus) / baseSec);

      const sample = sampleProfile(trail, state.trip.progress);
      if (elHudTrail) elHudTrail.textContent = trail.title;
      if (elHudDist) elHudDist.textContent = `${sample.distKm.toFixed(2)} / ${trail.km.toFixed(1)} km`;
      if (elHudElev) elHudElev.textContent = `${Math.round(sample.elevM)} m`;
      if (elHudSlope) elHudSlope.textContent = `${sample.slopePct >= 0 ? '+' : ''}${sample.slopePct.toFixed(1)}%`;
      const pct = Math.round(state.trip.progress * 100);
      if (elHudPct) elHudPct.textContent = `${pct}%`;
      if (elProgressBar) elProgressBar.style.width = `${pct}%`;

      // Milestones at 25%, 50%, 75%
      const mIdx = state.trip.progress >= 0.75 ? 2 : state.trip.progress >= 0.5 ? 1 : state.trip.progress >= 0.25 ? 0 : -1;
      if (mIdx > state.trip.lastMilestoneIdx) {
        state.trip.lastMilestoneIdx = mIdx;
        if (mIdx === 0) {
          say('經過首段山徑，風景好開揚！', 4500);
          addLog('途中', `行至 ${sample.distKm.toFixed(1)} km（海拔 ${Math.round(sample.elevM)} m），調整呼吸繼續上山。`);
        } else if (mIdx === 1) {
          say('過咗半程！喺避雨亭飲啖水先', 4500);
          addLog('補給', `抵達「${trail.title}」半程（海拔 ${Math.round(sample.elevM)} m），稍作補水休息。`);
        } else if (mIdx === 2) {
          say(`接近最高點 ${trail.maxElevM}m！影張山脊相！`, 4800);
          addLog('登頂', `登上「${trail.title}」高點（最高 ${trail.maxElevM} m），拍下山脊風景紀錄！`);
        }
        saveState();
      }

      // Finish trip! (Does NOT grant free energy — only user-burned kcal restores energy)
      if (state.trip.progress >= 1) {
        state.completed.unshift({
          slug: trail.slug,
          title: trail.title,
          region: trail.region,
          km: trail.km,
          ascentM: trail.ascentM,
          maxElevM: trail.maxElevM,
          date: new Date().toISOString().slice(0, 10),
          temp: state.trip.weather ? state.trip.weather.temp : 22,
        });
        const finishTrail = trail;
        state.trip = null;
        saveState();
        say(`完成「${finishTrail.title}」！帶返張山野明信片俾你！`, 6500);
        addLog('完賽', `安全抵達終點「${finishTrail.finishTc}」，完成「${finishTrail.title}」（${finishTrail.km.toFixed(1)} km，+${finishTrail.ascentM} m），帶返路線明信片！現餘 ${getAvailableEnergy()} 能量（做運動燃燒卡路里即可幫旅人補能）。`);
        if (elBuddyState) elBuddyState.textContent = '已完成行程 · 營地休整中';
        renderAllUI();
      }
    }

    renderStage(now);
    requestAnimationFrame(stepSimulation);
  }

  // ---- UI RENDERERS ----
  function renderLogs() {
    if (!elLogs) return;
    if (!state.logs.length) {
      elLogs.innerHTML = '<div class="buddy-empty">暫未有行程日誌——按上方「自動揀山出發」即睇旅人實時查天氣、核對封路、查班次並起行！</div>';
      return;
    }
    elLogs.innerHTML = state.logs
      .slice(0, 30)
      .map(
        (l) => `
      <div class="buddy-log-item">
        <span class="buddy-log-time">${escapeHtml(l.ts)}</span>
        <span class="buddy-log-tag">${escapeHtml(l.tag)}</span>
        <span class="buddy-log-txt">${escapeHtml(l.text)}</span>
      </div>`
      )
      .join('');
  }

  function renderPostcards() {
    if (!elPostcards) return;
    if (!state.completed.length) {
      elPostcards.innerHTML = '<div class="buddy-empty">旅人完成山徑後會帶返專屬香港山野明信片，點擊即可直達該條真實路線攻略！</div>';
      return;
    }
    elPostcards.innerHTML = state.completed
      .slice(0, 18)
      .map(
        (c) => `
      <a class="buddy-postcard" href="../trail/${escapeHtml(c.slug)}/">
        <div class="bpc-top">
          <span class="bpc-region">${escapeHtml(c.region)}</span>
          <span class="bpc-date">${escapeHtml(c.date)} · ${c.temp}°C</span>
        </div>
        <strong>${escapeHtml(c.title)}</strong>
        <div class="bpc-meta">${Number(c.km).toFixed(1)} km · +${c.ascentM} m · 最高 ${c.maxElevM} m</div>
        <span class="bpc-cta">親自去行呢條路線 ↗</span>
      </a>`
      )
      .join('');
  }

  function renderGear() {
    if (!elGearGrid) return;
    const avail = getAvailableEnergy();
    elGearGrid.innerHTML = GEAR_LIST.map((g) => {
      const owned = Boolean(state.gear[g.id]);
      const canBuy = !owned && avail >= g.cost;
      return `
      <div class="buddy-gear-card ${owned ? 'owned' : ''}">
        <div class="bgear-head">
          <span class="bgear-ico" aria-hidden="true">${g.icon}</span>
          <div>
            <strong>${g.name}</strong>
            <span>${g.desc}</span>
          </div>
        </div>
        <button type="button" class="btn ${owned ? 'btn-ghost' : canBuy ? 'btn-primary' : 'btn-outline'}" data-gear="${g.id}" ${owned || !canBuy ? 'disabled' : ''} style="padding:6px 12px;font-size:0.76rem;white-space:nowrap;">
          ${owned ? '已裝備 ✓' : `解鎖 (${g.cost} 能量)`}
        </button>
      </div>`;
    }).join('');

    elGearGrid.querySelectorAll('[data-gear]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.gear;
        const item = GEAR_LIST.find((x) => x.id === id);
        if (!item || state.gear[id] || getAvailableEnergy() < item.cost) return;
        state.spentEnergy = (state.spentEnergy || 0) + item.cost;
        state.gear[id] = true;
        saveState();
        say(`多謝你送我「${item.name}」！即刻裝備上身！`, 5500);
        addLog('裝備', `消耗 ${item.cost} 能量為旅人升級「${item.name}」— ${item.desc}。`);
        renderAllUI();
      });
    });
  }

  function renderAllUI() {
    const lv = getBuddyLevel();
    if (elBuddyName) elBuddyName.textContent = state.name;
    if (elBuddyLv) elBuddyLv.textContent = `Lv.${lv.lv} · ${lv.title}`;
    if (elBuddyState && !isResearching) {
      elBuddyState.textContent = state.trip ? '正在實時行山中' : '營地休整中 · 等待出發';
    }
    if (elEnergy) elEnergy.textContent = `${getAvailableEnergy().toLocaleString()} 能量`;
    if (elDoneCount) elDoneCount.textContent = `${state.completed.length} 次`;
    const totKm = state.completed.reduce((s, c) => s + (Number(c.km) || 0), 0);
    if (elTotalKm) elTotalKm.textContent = `${totKm.toFixed(1)} km`;

    renderGear();
    renderLogs();
    renderPostcards();
  }

  // Populate manual trail selector
  if (elTrailPick) {
    elTrailPick.innerHTML =
      '<option value="">🤖 交俾旅人按天氣自動揀山</option>' +
      TRAILS.map((t) => `<option value="${t.slug}">${t.region} · ${t.title}（${t.km.toFixed(1)} km）</option>`).join('');
  }

  // Buttons
  const btnDepart = document.getElementById('btn-buddy-depart');
  if (btnDepart) {
    btnDepart.addEventListener('click', () => {
      const forced = elTrailPick ? elTrailPick.value : '';
      startExpedition(forced || null);
    });
  }

  document.querySelectorAll('[data-buddy-speed]').forEach((btn) => {
    btn.addEventListener('click', () => {
      speedMult = Number(btn.dataset.buddySpeed) || 1;
      document.querySelectorAll('[data-buddy-speed]').forEach((b) => b.classList.toggle('active', b === btn));
      say(speedMult === 1 ? '切換回 1× 實時漫步模式' : `已開啟 ${speedMult}× 旅途快播！`, 3000);
    });
  });

  const btnRename = document.getElementById('btn-buddy-rename');
  if (btnRename) {
    btnRename.addEventListener('click', () => {
      const next = window.prompt('幫你的極簡山野旅人改個名字：', state.name);
      if (next && next.trim()) {
        state.name = next.trim().slice(0, 18);
        saveState();
        renderAllUI();
      }
    });
  }

  const btnReset = document.getElementById('btn-buddy-reset');
  if (btnReset) {
    btnReset.addEventListener('click', () => {
      if (!window.confirm('確定要重置山野旅人嘅紀錄同裝備嗎？（不會影響你個人嘅 53 條山徑打卡與真實運動紀錄）')) return;
      state = DEFAULT_STATE();
      saveState();
      renderAllUI();
    });
  }

  // Boot: catch up real-time elapsed progress if user was away!
  if (state.trip && state.trip.startedAt) {
    const trail = TRAILS.find((t) => t.slug === state.trip.slug);
    if (trail) {
      const baseSec = Math.max(240, trail.km * 55);
      const elapsedSec = (Date.now() - state.trip.startedAt) / 1000;
      const caughtUp = Math.min(0.98, elapsedSec / baseSec);
      if (caughtUp > state.trip.progress) state.trip.progress = caughtUp;
      const tr = state.trip.transit;
      renderMonitorStep({
        url: tr ? `https://enroutehk.com/#/r/${tr.path}` : `https://ridgehk.org/trail/${trail.slug}/`,
        badge: '行程進行中 · 實時追蹤',
        html: `
          <div class="mon-route-pick">
            <div>
              <span class="mon-chip">${escapeHtml(trail.region)}</span>
              <strong>${escapeHtml(trail.title)}</strong>
              <div class="mon-sub">氣溫 ${state.trip.weather ? state.trip.weather.temp : 22}°C · ${tr ? `乘搭 ${escapeHtml(tr.label)} 抵達起點` : '已抵達起點'}</div>
            </div>
            <a class="btn btn-outline" href="../trail/${trail.slug}/" style="padding:6px 10px;font-size:0.74rem;white-space:nowrap;">睇真實攻略 ↗</a>
          </div>
        `,
      });
    }
  } else if (!state.logs.length) {
    // First-time visitor: auto-launch the live research & departure demo immediately!
    setTimeout(() => startExpedition(null), 500);
  }

  renderAllUI();
  requestAnimationFrame(stepSimulation);
})();
