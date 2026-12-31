/* Trail Detail Interactive Engine: MapLibre 3D Terrain Fly-Through + Scrubbable Elevation Profile + Departure Simulator */
(function () {
  const trail = window.RIDGE_TRAIL;
  if (!trail) return;

  const profile = trail.profile;
  const coords = profile.map((p) => [p.lon, p.lat]);

  // Passport Check-in Button
  const checkinBtn = document.getElementById('passport-checkin-btn');
  function syncCheckinBtn() {
    if (!checkinBtn) return;
    const done = window.RidgeStore.getDone().has(trail.id);
    checkinBtn.textContent = done ? '✓ 已收錄於山徑護照（再按取消）' : '+ 打卡加入香港山徑護照';
    checkinBtn.classList.toggle('btn-pine', done);
    checkinBtn.classList.toggle('btn-primary', !done);
  }
  if (checkinBtn) {
    syncCheckinBtn();
    checkinBtn.addEventListener('click', () => {
      window.RidgeStore.toggle(trail.id);
      syncCheckinBtn();
    });
  }

  // Compute local gradient % for each point
  const grads = profile.map((p, i) => {
    if (i === 0) return 0;
    const prev = profile[i - 1];
    const distM = Math.max(10, (p.d - prev.d) * 1000);
    return Math.round(((p.e - prev.e) / distM) * 100);
  });

  // HUD updater
  const hudDist = document.getElementById('hud-dist');
  const hudElev = document.getElementById('hud-elev');
  const hudGrad = document.getElementById('hud-grad');

  function updateHud(idx) {
    const pt = profile[idx] || profile[0];
    const g = grads[idx] || 0;
    if (hudDist) hudDist.textContent = `${pt.d.toFixed(2)} km`;
    if (hudElev) hudElev.textContent = `${pt.e} m`;
    if (hudGrad) hudGrad.textContent = `${g > 0 ? '+' : ''}${g}%`;
  }

  // MapLibre GL 3D Map
  let map = null;
  let activeMarker = null;
  let mapReady = false;
  let flying = false;
  let flyRaf = null;
  let flyStartTs = 0;

  function makeLandsDStyle(mode = 'topo') {
    const baseUrl =
      mode === 'imagery'
        ? 'https://mapapi.hkmapservice.gov.hk/gs/api/v1.0.0/xyz/imagery/WGS84/{z}/{x}/{y}.png'
        : 'https://mapapi.hkmapservice.gov.hk/gs/api/v1.0.0/xyz/basemap/WGS84/{z}/{x}/{y}.png';

    return {
      version: 8,
      sources: {
        landsd_base: {
          type: 'raster',
          tiles: [baseUrl],
          tileSize: 256,
          maxzoom: 19,
        },
        landsd_label: {
          type: 'raster',
          tiles: ['https://mapapi.hkmapservice.gov.hk/gs/api/v1.0.0/xyz/label/hk/tc/WGS84/{z}/{x}/{y}.png'],
          tileSize: 256,
          maxzoom: 19,
        },
        terrarium: {
          type: 'raster-dem',
          tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
          tileSize: 256,
          encoding: 'terrarium',
          maxzoom: 14,
        },
      },
      layers: [
        { id: 'landsd-base', type: 'raster', source: 'landsd_base' },
        { id: 'landsd-label', type: 'raster', source: 'landsd_label' },
      ],
      terrain: { source: 'terrarium', exaggeration: 1.55 },
      sky: {
        'sky-color': '#cfe0ea',
        'horizon-color': '#f6f5f0',
        'fog-color': '#f6f5f0',
        'fog-ground-blend': 0.5,
      },
    };
  }

  function addTrailLayers() {
    if (!map) return;
    if (map.getSource('trail-line')) return;

    map.addSource('trail-line', {
      type: 'geojson',
      data: {
        type: 'Feature',
        geometry: { type: 'LineString', coordinates: coords },
      },
    });

    map.addLayer({
      id: 'trail-casing',
      type: 'line',
      source: 'trail-line',
      paint: {
        'line-color': '#ffffff',
        'line-width': 7,
        'line-opacity': 0.9,
      },
      layout: { 'line-cap': 'round', 'line-join': 'round' },
    });

    map.addLayer({
      id: 'trail-stroke',
      type: 'line',
      source: 'trail-line',
      paint: {
        'line-color': '#d95326',
        'line-width': 4,
      },
      layout: { 'line-cap': 'round', 'line-join': 'round' },
    });

    // Start & finish pins
    const startEl = document.createElement('div');
    startEl.style.cssText =
      'background:#173b2d;color:#fff;font-size:11px;font-weight:700;padding:3px 7px;border-radius:999px;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.3);';
    startEl.textContent = '起點';
    new maplibregl.Marker({ element: startEl }).setLngLat(coords[0]).addTo(map);

    const endEl = document.createElement('div');
    endEl.style.cssText =
      'background:#d95326;color:#fff;font-size:11px;font-weight:700;padding:3px 7px;border-radius:999px;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.3);';
    endEl.textContent = '終點';
    new maplibregl.Marker({ element: endEl }).setLngLat(coords[coords.length - 1]).addTo(map);

    // Active scrub/fly cursor marker
    const curEl = document.createElement('div');
    curEl.style.cssText =
      'width:16px;height:16px;border-radius:50%;background:#d95326;border:3px solid #fff;box-shadow:0 0 0 5px rgba(217,83,38,.35);';
    activeMarker = new maplibregl.Marker({ element: curEl }).setLngLat(coords[0]).addTo(map);
  }

  function initMap() {
    if (typeof maplibregl === 'undefined') return;
    map = new maplibregl.Map({
      container: 'trail-map',
      style: makeLandsDStyle('topo'),
      center: trail.center,
      zoom: 13.4,
      pitch: 58,
      bearing: -18,
      maxPitch: 75,
      attributionControl: false,
    });
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');

    map.on('style.load', () => {
      addTrailLayers();
      mapReady = true;
    });

    map.on('load', () => {
      map.fitBounds(
        [
          [trail.bbox[0], trail.bbox[1]],
          [trail.bbox[2], trail.bbox[3]],
        ],
        { padding: 55, pitch: 58, bearing: -18, duration: 800 }
      );
    });
  }

  initMap();

  // Bearing helper for 3D fly-through
  function bearingDeg(a, b) {
    const lon1 = (a[0] * Math.PI) / 180;
    const lat1 = (a[1] * Math.PI) / 180;
    const lon2 = (b[0] * Math.PI) / 180;
    const lat2 = (b[1] * Math.PI) / 180;
    const y = Math.sin(lon2 - lon1) * Math.cos(lat2);
    const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(lon2 - lon1);
    return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  }

  // Interactive SVG Elevation Profile
  const profileWrap = document.getElementById('elevation-profile');
  let cursorLine = null;
  let cursorDot = null;
  const W = 720;
  const H = 156;
  const PAD_L = 40;
  const PAD_R = 16;
  const PAD_T = 18;
  const PAD_B = 26;
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;
  const maxE = Math.max(...profile.map((p) => p.e), 100);
  const minE = Math.min(...profile.map((p) => p.e), 0);
  const spanE = Math.max(60, maxE - minE);

  function ptXY(i) {
    const x = PAD_L + (i / (profile.length - 1)) * plotW;
    const y = PAD_T + plotH - ((profile[i].e - minE) / spanE) * plotH;
    return { x, y };
  }

  function renderProfile() {
    if (!profileWrap) return;
    const pts = profile.map((_, i) => ptXY(i));
    const polyStr = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const areaStr = `${PAD_L},${PAD_T + plotH} ${polyStr} ${PAD_L + plotW},${PAD_T + plotH}`;

    // Peak point
    let peakIdx = 0;
    for (let i = 1; i < profile.length; i++) {
      if (profile[i].e > profile[peakIdx].e) peakIdx = i;
    }
    const peakXY = pts[peakIdx];

    // Grid lines
    const gridSteps = [0, 0.5, 1];
    const gridSvg = gridSteps
      .map((s) => {
        const y = PAD_T + plotH - s * plotH;
        const val = Math.round(minE + s * spanE);
        return `<line x1="${PAD_L}" y1="${y}" x2="${W - PAD_R}" y2="${y}" stroke="#e2ded3" stroke-dasharray="3 3"/>
                <text x="${PAD_L - 6}" y="${y + 4}" text-anchor="end" font-size="10" fill="#768079" font-family="JetBrains Mono,monospace">${val}m</text>`;
      })
      .join('');

    // X axis distance ticks
    const totalD = profile[profile.length - 1].d;
    const xTicks = [0, 0.25, 0.5, 0.75, 1]
      .map((s) => {
        const x = PAD_L + s * plotW;
        return `<text x="${x}" y="${H - 6}" text-anchor="middle" font-size="10" fill="#768079" font-family="JetBrains Mono,monospace">${(totalD * s).toFixed(1)}km</text>`;
      })
      .join('');

    // Steep segments highlight (>20%)
    const steepLines = [];
    for (let i = 1; i < profile.length; i++) {
      if (Math.abs(grads[i]) >= 20) {
        steepLines.push(
          `<line x1="${pts[i - 1].x.toFixed(1)}" y1="${pts[i - 1].y.toFixed(1)}" x2="${pts[i].x.toFixed(1)}" y2="${pts[i].y.toFixed(1)}" stroke="#b92c2c" stroke-width="3.2" stroke-linecap="round"/>`
        );
      }
    }

    profileWrap.innerHTML = `
      <svg id="elev-svg" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="路線海拔剖面圖">
        <defs>
          <linearGradient id="elevFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#173b2d" stop-opacity="0.28"/>
            <stop offset="100%" stop-color="#173b2d" stop-opacity="0.03"/>
          </linearGradient>
        </defs>
        ${gridSvg}
        <polygon points="${areaStr}" fill="url(#elevFill)"/>
        <polyline id="elev-main-line" points="${polyStr}" fill="none" stroke="#173b2d" stroke-width="2.4" stroke-linejoin="round"/>
        ${steepLines.join('')}
        <circle cx="${peakXY.x.toFixed(1)}" cy="${peakXY.y.toFixed(1)}" r="4" fill="#173b2d"/>
        <text x="${Math.min(W - 60, Math.max(60, peakXY.x))}" y="${Math.max(12, peakXY.y - 7)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#173b2d">最高 ${profile[peakIdx].e}m</text>
        ${xTicks}
        <line id="elev-cursor-line" x1="${pts[0].x}" y1="${PAD_T}" x2="${pts[0].x}" y2="${PAD_T + plotH}" stroke="#d95326" stroke-width="1.6" stroke-dasharray="3 2"/>
        <circle id="elev-cursor-dot" cx="${pts[0].x}" cy="${pts[0].y}" r="5.5" fill="#d95326" stroke="#fff" stroke-width="2"/>
      </svg>
    `;

    cursorLine = document.getElementById('elev-cursor-line');
    cursorDot = document.getElementById('elev-cursor-dot');

    // Subtle left-to-right ridge stroke draw micro-interaction
    const mainLine = document.getElementById('elev-main-line');
    if (mainLine && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      try {
        const len = mainLine.getTotalLength();
        mainLine.style.strokeDasharray = `${len}`;
        mainLine.style.strokeDashoffset = `${len}`;
        requestAnimationFrame(() => {
          mainLine.style.transition = 'stroke-dashoffset 0.9s cubic-bezier(0.22, 1, 0.36, 1)';
          mainLine.style.strokeDashoffset = '0';
        });
      } catch {}
    }

    const svg = document.getElementById('elev-svg');
    let dragging = false;

    function scrubFromClientX(clientX) {
      const rect = svg.getBoundingClientRect();
      const relX = ((clientX - rect.left) / rect.width) * W;
      const t = Math.min(1, Math.max(0, (relX - PAD_L) / plotW));
      const idx = Math.round(t * (profile.length - 1));
      setCursor(idx, true);
    }

    svg.addEventListener('pointerdown', (e) => {
      stopFly();
      dragging = true;
      svg.setPointerCapture(e.pointerId);
      scrubFromClientX(e.clientX);
    });
    svg.addEventListener('pointermove', (e) => {
      if (dragging || e.pointerType === 'mouse') {
        if (dragging) scrubFromClientX(e.clientX);
      }
    });
    svg.addEventListener('pointerup', () => (dragging = false));
    svg.addEventListener('pointercancel', () => (dragging = false));
  }

  function setCursor(idx, panMap = false) {
    const { x, y } = ptXY(idx);
    if (cursorLine) {
      cursorLine.setAttribute('x1', x.toFixed(1));
      cursorLine.setAttribute('x2', x.toFixed(1));
    }
    if (cursorDot) {
      cursorDot.setAttribute('cx', x.toFixed(1));
      cursorDot.setAttribute('cy', y.toFixed(1));
    }
    updateHud(idx);
    if (activeMarker) activeMarker.setLngLat(coords[idx]);
    if (panMap && map && mapReady) {
      map.easeTo({ center: coords[idx], duration: 120 });
    }
  }

  renderProfile();
  updateHud(0);

  // 3D Fly-Through Controller
  const flyBtn = document.getElementById('btn-fly');
  function stopFly() {
    flying = false;
    if (flyRaf) cancelAnimationFrame(flyRaf);
    flyRaf = null;
    if (flyBtn) flyBtn.textContent = '▶ 3D 飛越路線';
  }

  function startFly() {
    if (!map) return;
    if (flying) {
      stopFly();
      return;
    }
    flying = true;
    flyStartTs = 0;
    let smoothBrg = null;
    if (flyBtn) flyBtn.textContent = '■ 停止飛越';
    const DURATION_MS = 22000;

    function lerpAngle(a, b, alpha) {
      let diff = ((b - a + 540) % 360) - 180;
      return (a + diff * alpha + 360) % 360;
    }

    function tick(now) {
      if (!flying) return;
      if (!flyStartTs) flyStartTs = now;
      const t = Math.max(0, Math.min(1, (now - flyStartTs) / DURATION_MS));
      const exactIdx = t * (profile.length - 1);
      const i0 = Math.max(0, Math.min(profile.length - 1, Math.floor(exactIdx)));
      const i1 = Math.min(profile.length - 1, i0 + 1);
      const frac = exactIdx - i0;
      const lon = coords[i0][0] + (coords[i1][0] - coords[i0][0]) * frac;
      const lat = coords[i0][1] + (coords[i1][1] - coords[i0][1]) * frac;
      const lookIdx = Math.min(profile.length - 1, i0 + 6);
      const targetBrg = lookIdx > i0 ? bearingDeg([lon, lat], coords[lookIdx]) : (smoothBrg ?? 0);
      smoothBrg = smoothBrg == null ? targetBrg : lerpAngle(smoothBrg, targetBrg, 0.08);

      setCursor(i0, false);
      if (activeMarker) activeMarker.setLngLat([lon, lat]);
      map.jumpTo({
        center: [lon, lat],
        zoom: 14.6,
        pitch: 66,
        bearing: smoothBrg,
      });

      if (t < 1) {
        flyRaf = requestAnimationFrame(tick);
      } else {
        stopFly();
      }
    }
    flyRaf = requestAnimationFrame(tick);
  }

  if (flyBtn) flyBtn.addEventListener('click', startFly);

  // Map View Switchers (3D / 2D / Imagery)
  const btn3d = document.getElementById('btn-view-3d');
  const btn2d = document.getElementById('btn-view-2d');
  const btnSat = document.getElementById('btn-view-sat');
  let currentBase = 'topo';

  function setActiveViewBtn(active) {
    [btn3d, btn2d, btnSat].forEach((b) => b && b.classList.toggle('active', b === active));
  }

  if (btn3d) {
    btn3d.addEventListener('click', () => {
      stopFly();
      setActiveViewBtn(btn3d);
      if (!map) return;
      if (currentBase !== 'topo') {
        currentBase = 'topo';
        map.setStyle(makeLandsDStyle('topo'));
      }
      map.easeTo({ pitch: 60, bearing: -18, duration: 500 });
    });
  }
  if (btn2d) {
    btn2d.addEventListener('click', () => {
      stopFly();
      setActiveViewBtn(btn2d);
      if (!map) return;
      if (currentBase !== 'topo') {
        currentBase = 'topo';
        map.setStyle(makeLandsDStyle('topo'));
      }
      map.easeTo({ pitch: 0, bearing: 0, duration: 500 });
    });
  }
  if (btnSat) {
    btnSat.addEventListener('click', () => {
      stopFly();
      setActiveViewBtn(btnSat);
      if (!map) return;
      if (currentBase !== 'imagery') {
        currentBase = 'imagery';
        map.setStyle(makeLandsDStyle('imagery'));
      }
      map.easeTo({ pitch: 55, duration: 500 });
    });
  }

  // Departure Time Simulator ("幾點出發最啱")
  const startSlider = document.getElementById('sim-start');
  const restSlider = document.getElementById('sim-rest');
  const tempSlider = document.getElementById('sim-temp');
  const paceBtns = document.querySelectorAll('.pace-btn');
  let paceMult = 1.0;

  function parseHHMM(str) {
    const [h, m] = (str || '17:50').split(':').map(Number);
    return h * 60 + m;
  }

  function fmtMin(total) {
    const clamped = ((Math.round(total) % 1440) + 1440) % 1440;
    const h = String(Math.floor(clamped / 60)).padStart(2, '0');
    const m = String(clamped % 60).padStart(2, '0');
    return `${h}:${m}`;
  }

  function updateSim() {
    if (!startSlider) return;
    const startMin = Number(startSlider.value); // minutes from 00:00
    const restMin = Number(restSlider.value);
    const tempC = Number(tempSlider.value);
    const sunsetStr = window.RidgeWeather?.sunset || '17:50';
    const sunsetMin = parseHHMM(sunsetStr);

    const walkMin = Math.round(trail.baseHours * 60 * paceMult);
    const totalMin = walkMin + restMin;
    const finishMin = startMin + totalMin;
    const marginMin = sunsetMin - finishMin;

    document.getElementById('out-start').textContent = fmtMin(startMin);
    document.getElementById('out-rest').textContent = `${restMin} 分鐘`;
    document.getElementById('out-temp').textContent = `${tempC}°C`;
    document.getElementById('sim-finish').textContent = fmtMin(finishMin);
    document.getElementById('sim-duration').textContent = `${(totalMin / 60).toFixed(1)} 小時`;

    // Water formula: base 0.45 L/h + heat + ascent + exposure
    const heatAdd = tempC >= 30 ? 0.35 : tempC >= 25 ? 0.18 : 0;
    const expAdd = trail.exposure === 'high' ? 0.1 : 0;
    const ascentAdd = trail.ascentM / 1200;
    const waterL = Math.max(1.0, Math.round(((totalMin / 60) * (0.45 + heatAdd + expAdd) + ascentAdd) * 4) / 4);
    document.getElementById('sim-water').textContent = `${waterL.toFixed(2)} 公升`;
    document.getElementById('sim-sunset-label').textContent = `今日日落 ${sunsetStr}`;

    // Timeline bar (06:00 = 360 to 21:00 = 1260)
    const minT = 360;
    const spanT = 900;
    const leftPct = Math.max(0, Math.min(100, ((startMin - minT) / spanT) * 100));
    const widthPct = Math.max(2, Math.min(100 - leftPct, (totalMin / spanT) * 100));
    const sunPct = Math.max(0, Math.min(100, ((sunsetMin - minT) / spanT) * 100));
    document.getElementById('tl-hike').style.left = `${leftPct}%`;
    document.getElementById('tl-hike').style.width = `${widthPct}%`;
    document.getElementById('tl-sunset').style.left = `${sunPct}%`;

    const statusBox = document.getElementById('sim-status');
    const recommendedStart = fmtMin(sunsetMin - totalMin - 45);
    if (marginMin >= 45) {
      statusBox.className = 'sim-status ok';
      statusBox.innerHTML = `<strong>綠燈：日光充裕（日落前 ${marginMin} 分鐘完成）</strong><p>預計 ${fmtMin(finishMin)} 抵達終點，時間從容，仍建議帶備輕便頭燈作後備。</p>`;
    } else if (marginMin >= 0) {
      statusBox.className = 'sim-status warn';
      statusBox.innerHTML = `<strong>黃燈：臨近日落（只餘 ${marginMin} 分鐘緩衝）</strong><p>林徑同山谷會早 20 分鐘變暗，必帶頭燈，或提早至 ${recommendedStart} 前起步。</p>`;
    } else {
      statusBox.className = 'sim-status danger';
      statusBox.innerHTML = `<strong>紅燈：天黑前落唔切山（超時 ${Math.abs(marginMin)} 分鐘）</strong><p>預計日落後仍在山上，建議改早至 <strong>${recommendedStart}</strong> 或之前起步，切勿摸黑倉促落山。</p>`;
    }

    // Dynamic gear checklist
    const gear = [
      { label: `飲用水最少 ${waterL.toFixed(2)} 公升` + (tempC >= 26 ? '（含電解質）' : ''), prio: tempC >= 28 },
      { label: '高亮度頭燈＋備用電（切勿只靠手機電筒）', prio: marginMin < 45 },
      { label: '防曬用品、太陽帽與太陽眼鏡', prio: trail.exposure === 'high' || tempC >= 25 },
      { label: '輕便防風／防雨風褸', prio: trail.maxElevM >= 450 || tempC <= 18 },
      { label: '行山杖（長距離下坡護膝）', prio: trail.descentM >= 300 },
      { label: '充電寶、個人急救包與離線地圖', prio: false },
    ];
    const ul = document.getElementById('sim-gear');
    if (ul) {
      ul.innerHTML = gear
        .map(
          (g) => `<li class="${g.prio ? 'priority' : ''}"><input type="checkbox"/><span>${g.label}</span></li>`
        )
        .join('');
    }
  }

  [startSlider, restSlider, tempSlider].forEach((el) => el && el.addEventListener('input', updateSim));
  paceBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      paceMult = Number(btn.dataset.mult);
      paceBtns.forEach((b) => b.classList.toggle('active', b === btn));
      updateSim();
    });
  });

  window.addEventListener('ridge:weather-ready', (e) => {
    if (tempSlider && e.detail?.tempC != null) {
      tempSlider.value = Math.min(36, Math.max(8, Math.round(e.detail.tempC)));
    }
    updateSim();
  });

  updateSim();
})();
