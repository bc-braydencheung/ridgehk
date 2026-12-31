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
  let staticMarkers = [];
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

    // Start, summit & finish pins
    staticMarkers.forEach((m) => m.remove());
    staticMarkers = [];
    if (activeMarker) activeMarker.remove();

    const startEl = document.createElement('div');
    startEl.style.cssText =
      'background:#173b2d;color:#fff;font-size:11px;font-weight:700;padding:3px 8px;border-radius:999px;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.3);white-space:nowrap;';
    startEl.textContent = '起點';
    staticMarkers.push(new maplibregl.Marker({ element: startEl }).setLngLat(coords[0]).addTo(map));

    let peakIdx = 0;
    for (let i = 1; i < profile.length; i++) {
      if (profile[i].e > profile[peakIdx].e) peakIdx = i;
    }
    if (peakIdx > 1 && peakIdx < profile.length - 2) {
      const peakEl = document.createElement('div');
      peakEl.style.cssText =
        'background:rgba(15,34,26,0.92);color:#ffd166;font-family:var(--font-mono);font-size:11px;font-weight:700;padding:3px 8px;border-radius:999px;border:1.5px solid #ffd166;box-shadow:0 2px 8px rgba(0,0,0,.35);white-space:nowrap;';
      peakEl.textContent = `▲ ${profile[peakIdx].e}m`;
      staticMarkers.push(new maplibregl.Marker({ element: peakEl }).setLngLat(coords[peakIdx]).addTo(map));
    }

    const endEl = document.createElement('div');
    endEl.style.cssText =
      'background:#d95326;color:#fff;font-size:11px;font-weight:700;padding:3px 8px;border-radius:999px;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.3);white-space:nowrap;';
    endEl.textContent = '終點';
    staticMarkers.push(new maplibregl.Marker({ element: endEl }).setLngLat(coords[coords.length - 1]).addTo(map));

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
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true, showCompass: true }), 'top-right');
    map.addControl(new maplibregl.FullscreenControl(), 'top-right');
    map.addControl(new maplibregl.ScaleControl({ maxWidth: 110, unit: 'metric' }), 'bottom-right');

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

  function syncStationWeather(wx) {
    if (!wx) return;
    const stName = trail.hkoStation || '香港天文台';
    const stTemp = wx.stations && typeof wx.stations[stName] === 'number' ? wx.stations[stName] : wx.tempC;
    if (tempSlider && stTemp != null) {
      tempSlider.value = Math.min(36, Math.max(8, Math.round(stTemp)));
    }
    const badge = document.getElementById('trail-station-wx');
    if (badge && stTemp != null) {
      const summitNote =
        trail.maxElevM >= 350
          ? ` · 山頂推算約 ${Math.round(stTemp - (trail.maxElevM / 100) * 0.65)}°C`
          : '';
      const dotClass = (wx.warnings || []).length ? 'warn' : '';
      badge.innerHTML = `<i class="weather-dot ${dotClass}"></i><span>${stName}測站 <strong>${stTemp}°C</strong>${summitNote} · 濕度 ${wx.humidity}%</span>`;
    }
    updateSim();
  }

  window.addEventListener('ridge:weather-ready', (e) => syncStationWeather(e.detail));
  if (window.RidgeWeather?.loaded) syncStationWeather(window.RidgeWeather);

  // Print / Save PDF Leader Brief
  const printBtn = document.getElementById('btn-print-brief');
  if (printBtn) {
    printBtn.addEventListener('click', () => window.print());
  }

  const trailStickerBtn = document.getElementById('btn-trail-sticker');
  if (trailStickerBtn && window.RidgeFitness && window.RidgeFitness.downloadTransparentSticker) {
    trailStickerBtn.addEventListener('click', () => {
      window.RidgeFitness.downloadTransparentSticker({
        eyebrow: 'HONG KONG OFFICIAL TRAIL · RIDGEHK',
        title: trail.displayTitle,
        subtitle: `最高點 ▲ ${trail.maxElevM} m · 預計 ${trail.baseHours} 小時`,
        stats: [
          ['官方長度', `${trail.officialLenKm} km`],
          ['累計爬升', `+${trail.ascentM} m`],
          ['最高海拔', `${trail.maxElevM} m`],
        ],
        polylines: [{ coords: trail.coords || [], highlight: true }],
        filename: `ridgehk-${trail.slug}-sticker.png`,
      });
    });
  }

  // Sticky Editorial TOC Active Highlight
  const tocLinks = [...document.querySelectorAll('#editorial-toc a[href^="#sec-"]')];
  if (tocLinks.length && 'IntersectionObserver' in window) {
    const headings = tocLinks
      .map((a) => document.querySelector(a.getAttribute('href')))
      .filter(Boolean);
    const setActiveToc = (id) => {
      tocLinks.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === `#${id}`));
    };
    const obs = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length) setActiveToc(visible[0].target.id);
      },
      { rootMargin: '-88px 0px -65% 0px', threshold: 0.05 }
    );
    headings.forEach((h) => obs.observe(h));
    if (headings[0]) setActiveToc(headings[0].id);
  }

  updateSim();

  // 1. One-click GPX 1.1 Download (works offline)
  const gpxBtn = document.getElementById('btn-gpx-dl');
  if (gpxBtn) {
    gpxBtn.addEventListener('click', () => {
      const escXml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const trkpts = profile
        .map((p) => `      <trkpt lat="${p.lat.toFixed(6)}" lon="${p.lon.toFixed(6)}"><ele>${p.e}</ele></trkpt>`)
        .join('\n');
      const gpx = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="山脊誌 RidgeHK (https://ridgehk.org)" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>${escXml(trail.displayTitle)}</name>
    <desc>漁農自然護理署官方遠足徑座標＋DEM 高程（山脊誌 RidgeHK）</desc>
  </metadata>
  <trk>
    <name>${escXml(trail.displayTitle)}</name>
    <trkseg>
${trkpts}
    </trkseg>
  </trk>
</gpx>`;
      const blob = new Blob([gpx], { type: 'application/gpx+xml' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ridgehk-${trail.slug}.gpx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    });
  }

  // 2. WhatsApp Check-In Card
  const waCheckinBtn = document.getElementById('btn-copy-checkin');
  if (waCheckinBtn) {
    waCheckinBtn.addEventListener('click', async () => {
      const startTxt = document.getElementById('out-start')?.textContent || '09:30';
      const finishTxt = document.getElementById('sim-finish')?.textContent || '--:--';
      const durTxt = document.getElementById('sim-duration')?.textContent || '--';
      const waterTxt = document.getElementById('sim-water')?.textContent || '--';
      const msg = [
        `【山脊誌 行山報平安卡】`,
        `路線：${trail.displayTitle}`,
        `數據：總爬升 +${trail.ascentM}m · 最高 ${trail.maxElevM}m`,
        `預計起步：${startTxt} ｜ 預計落山：${finishTxt}（約 ${durTxt}）`,
        `建議帶水：${waterTxt}`,
        `路線連結：https://ridgehk.org/trail/${trail.slug}/`,
        `如逾時未報平安，請留意沿途漁護署標距柱編號及致電 999。`,
      ].join('\n');
      try {
        if (navigator.share && /Mobi|Android|iPhone/i.test(navigator.userAgent)) {
          await navigator.share({ title: `${trail.displayTitle} 報平安行程卡`, text: msg });
        } else {
          await navigator.clipboard.writeText(msg);
          waCheckinBtn.textContent = '✓ 已複製報平安文字（可直接貼上 WhatsApp）';
          setTimeout(() => (waCheckinBtn.textContent = '複製 WhatsApp 報平安行程卡'), 2400);
        }
      } catch {
        try {
          await navigator.clipboard.writeText(msg);
          waCheckinBtn.textContent = '✓ 已複製報平安文字';
          setTimeout(() => (waCheckinBtn.textContent = '複製 WhatsApp 報平安行程卡'), 2400);
        } catch {}
      }
    });
  }

  // 3. Pro Offline GPS Navigation Suite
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

  // Pre-download LandsD offline map tiles for this trail's bbox (zooms 13-15)
  const offlineBtn = document.getElementById('btn-offline-pack');
  const offlineProg = document.getElementById('offline-progress');
  const OFFLINE_KEY = `ridgehk_offline_${trail.slug}`;

  function lonLatToTile(lon, lat, z) {
    const n = 2 ** z;
    const x = Math.floor(((lon + 180) / 360) * n);
    const latRad = (lat * Math.PI) / 180;
    const y = Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n);
    return [x, y];
  }

  if (offlineBtn && localStorage.getItem(OFFLINE_KEY)) {
    offlineBtn.classList.add('ready');
    offlineBtn.textContent = '✓ 已備妥離線地形包（可重載）';
  }

  if (offlineBtn) {
    offlineBtn.addEventListener('click', async () => {
      if (!('caches' in window)) {
        if (offlineProg) offlineProg.textContent = '此瀏覽器不支援離線快取，建議用 Chrome／Safari 開啟。';
        return;
      }
      offlineBtn.disabled = true;
      const [minLon, minLat, maxLon, maxLat] = trail.bbox;
      const pad = 0.004;
      const tileUrls = [];
      for (const z of [13, 14, 15]) {
        const [x0, y0] = lonLatToTile(minLon - pad, maxLat + pad, z);
        const [x1, y1] = lonLatToTile(maxLon + pad, minLat - pad, z);
        for (let x = x0; x <= x1; x++) {
          for (let y = y0; y <= y1; y++) {
            tileUrls.push(`https://mapapi.hkmapservice.gov.hk/gs/api/v1.0.0/xyz/basemap/WGS84/${z}/${x}/${y}.png`);
            tileUrls.push(`https://mapapi.hkmapservice.gov.hk/gs/api/v1.0.0/xyz/label/hk/tc/WGS84/${z}/${x}/${y}.png`);
          }
        }
      }
      const capped = tileUrls.slice(0, 140);
      const cache = await caches.open('ridgehk-offline-tiles-v1');
      const pageCache = await caches.open('ridgehk-pages-v1');
      await pageCache.add(window.location.href).catch(() => {});

      let done = 0;
      const CONC = 6;
      async function worker(queue) {
        while (queue.length) {
          const u = queue.shift();
          try {
            const hit = await cache.match(u);
            if (!hit) {
              const res = await fetch(u);
              if (res.ok) await cache.put(u, res);
            }
          } catch {}
          done++;
          if (offlineProg) {
            offlineProg.textContent = `正在預載離線地形圖磚：${done} / ${capped.length} 張…`;
          }
        }
      }
      const q = [...capped];
      await Promise.all(Array.from({ length: CONC }, () => worker(q)));

      localStorage.setItem(OFFLINE_KEY, String(Date.now()));
      offlineBtn.disabled = false;
      offlineBtn.classList.add('ready');
      offlineBtn.textContent = '✓ 已備妥離線地形包';
      if (offlineProg) {
        offlineProg.textContent = `✓ 已儲存 ${capped.length} 張地政總署離線圖磚＋本頁攻略，無訊號仍可配合 GPS 導航。`;
      }
    });
  }

  // Live GPS Tracking + Off-Route Alert (>60m) + Live Workout Recording (Kcal/Steps/Track GPX)
  const gpsBtn = document.getElementById('btn-gps-nav');
  const finishWorkoutBtn = document.getElementById('btn-finish-workout');
  const exportRecGpxBtn = document.getElementById('btn-export-rec-gpx');
  const telOff = document.getElementById('tel-offtrail');
  const telRem = document.getElementById('tel-remaining');
  const telAlt = document.getElementById('tel-alt');
  const telAcc = document.getElementById('tel-acc');
  const telKcal = document.getElementById('tel-kcal');
  const telSteps = document.getElementById('tel-steps');
  const offAlert = document.getElementById('off-route-alert');
  let gpsWatchId = null;
  let gpsMarker = null;
  let lastVibTs = 0;

  let activeMode = 'hike';
  let recStartTs = 0;
  let recPoints = [];
  let recDistM = 0;
  let recAscentM = 0;

  // Activity mode switcher (Hike / Walk / Run) + Weight + Calorie/Step Preview
  const modeBtns = document.querySelectorAll('.trail-mode-btn');
  const weightInput = document.getElementById('sim-weight');
  const prevKcal = document.getElementById('prev-kcal');
  const prevSteps = document.getElementById('prev-steps');
  const prevFood = document.getElementById('prev-food');
  const previewCelBtn = document.getElementById('btn-preview-celebrate');

  function refreshFitnessPreview() {
    if (!window.RidgeFitness) return;
    const w = weightInput ? window.RidgeFitness.setWeight(weightInput.value) : window.RidgeFitness.getWeight();
    const res = window.RidgeFitness.calcMetrics({
      distKm: trail.officialLenKm,
      ascentM: trail.ascentM,
      mode: activeMode,
      weightKg: w,
    });
    if (prevKcal) prevKcal.textContent = `${res.kcal.toLocaleString()} kcal`;
    if (prevSteps) prevSteps.textContent = `${res.steps.toLocaleString()} 步`;
    if (prevFood) prevFood.textContent = `🍽 ${window.RidgeFitness.foodEquiv(res.kcal)}`;
  }

  if (weightInput && window.RidgeFitness) {
    weightInput.value = String(window.RidgeFitness.getWeight());
    weightInput.addEventListener('input', refreshFitnessPreview);
  }
  modeBtns.forEach((b) => {
    b.addEventListener('click', () => {
      activeMode = b.dataset.mode || 'hike';
      modeBtns.forEach((x) => x.classList.toggle('active', x === b));
      refreshFitnessPreview();
    });
  });
  refreshFitnessPreview();

  if (previewCelBtn && window.RidgeFitness) {
    previewCelBtn.addEventListener('click', () => {
      const res = window.RidgeFitness.calcMetrics({
        distKm: trail.officialLenKm,
        ascentM: trail.ascentM,
        mode: activeMode,
      });
      window.RidgeFitness.playCelebration({
        title: trail.displayTitle,
        mode: activeMode,
        distKm: Number(trail.officialLenKm),
        ascentM: trail.ascentM,
        kcal: res.kcal,
        steps: res.steps,
        cheer: '完成呢條路線就係你嘅戰績！出發前先感受登頂嗰刻嘅爽感！',
      });
    });
  }

  function stopGps() {
    if (gpsWatchId != null) {
      navigator.geolocation.clearWatch(gpsWatchId);
      gpsWatchId = null;
    }
    if (gpsBtn) {
      gpsBtn.classList.remove('active');
      gpsBtn.textContent = '▶ 啟動離線 GPS 導航';
    }
    if (offAlert) offAlert.classList.remove('show');
  }

  if (gpsBtn) {
    gpsBtn.addEventListener('click', () => {
      if (gpsWatchId != null) {
        stopGps();
        return;
      }
      if (!('geolocation' in navigator)) {
        if (offlineProg) offlineProg.textContent = '此裝置不支援 GPS 定位。';
        return;
      }
      gpsBtn.classList.add('active');
      gpsBtn.textContent = '■ 停止 GPS 導航';
      if (!recStartTs) recStartTs = Date.now();
      if (offlineProg) offlineProg.textContent = '正在鎖定衛星 GPS 訊號並紀錄運動步數與卡路里…';

      gpsWatchId = navigator.geolocation.watchPosition(
        (pos) => {
          const { longitude: lon, latitude: lat, altitude, accuracy } = pos.coords;
          // Track recorded GPS path for live kcal/steps & personal GPX export
          if (recPoints.length) {
            const prev = recPoints[recPoints.length - 1];
            const stepM = haversineM(prev.lon, prev.lat, lon, lat);
            if (stepM >= 3 && stepM < 500) {
              recDistM += stepM;
              if (altitude != null && prev.ele != null && altitude - prev.ele > 2) {
                recAscentM += altitude - prev.ele;
              }
              recPoints.push({ lon, lat, ele: altitude ?? prev.ele ?? 0, t: new Date().toISOString() });
            }
          } else {
            recPoints.push({ lon, lat, ele: altitude ?? 0, t: new Date().toISOString() });
          }

          if (window.RidgeFitness) {
            const live = window.RidgeFitness.calcMetrics({
              distKm: recDistM / 1000,
              ascentM: recAscentM,
              mode: activeMode,
            });
            if (telKcal) telKcal.textContent = `${live.kcal} kcal`;
            if (telSteps) telSteps.textContent = `${live.steps.toLocaleString()} 步`;
          }

          // Find nearest profile point
          let bestIdx = 0;
          let bestDistM = Infinity;
          for (let i = 0; i < profile.length; i++) {
            const d = haversineM(lon, lat, profile[i].lon, profile[i].lat);
            if (d < bestDistM) {
              bestDistM = d;
              bestIdx = i;
            }
          }
          const totalDistKm = profile[profile.length - 1]?.d || Number(trail.officialLenKm) || 0;
          const remKm = Math.max(0, totalDistKm - profile[bestIdx].d);

          if (telOff) telOff.textContent = bestDistM >= 1000 ? `${(bestDistM / 1000).toFixed(2)} km` : `${Math.round(bestDistM)} m`;
          if (telRem) telRem.textContent = `${remKm.toFixed(2)} km`;
          if (telAlt) telAlt.textContent = altitude != null ? `${Math.round(altitude)} m` : `${profile[bestIdx].e} m*`;
          if (telAcc) telAcc.textContent = `±${Math.round(accuracy)} m`;

          // Off-route warning (>60m)
          if (bestDistM > 60) {
            if (offAlert) {
              offAlert.textContent = `⚠ 已偏離官方路線約 ${Math.round(bestDistM)} 米！請按地圖橘線返回主徑。`;
              offAlert.classList.add('show');
            }
            if (navigator.vibrate && Date.now() - lastVibTs > 15000) {
              navigator.vibrate([220, 100, 220]);
              lastVibTs = Date.now();
            }
          } else if (offAlert) {
            offAlert.classList.remove('show');
          }

          setCursor(bestIdx, false);
          if (map && typeof maplibregl !== 'undefined') {
            if (!gpsMarker) {
              const el = document.createElement('div');
              el.style.cssText =
                'width:16px;height:16px;border-radius:50%;background:#2563eb;border:3px solid #fff;box-shadow:0 0 0 6px rgba(37,99,235,0.28);';
              gpsMarker = new maplibregl.Marker({ element: el }).setLngLat([lon, lat]).addTo(map);
            } else {
              gpsMarker.setLngLat([lon, lat]);
            }
            if (!flying) map.easeTo({ center: [lon, lat], duration: 400 });
          }
          if (offlineProg) offlineProg.textContent = `GPS 衛星定位及運動錄製中（已錄 ${recPoints.length} 點，無流動數據亦可運作）。`;
        },
        (err) => {
          if (offlineProg) offlineProg.textContent = `GPS 定位未能啟動（${err.message || '請允許位置權限'}）。`;
          stopGps();
        },
        { enableHighAccuracy: true, maximumAge: 3000, timeout: 15000 }
      );
    });
  }

  // Finish Workout -> Save to Passport + Play Motivational Celebration Animation!
  if (finishWorkoutBtn && window.RidgeFitness) {
    finishWorkoutBtn.addEventListener('click', () => {
      stopGps();
      const usedGps = recDistM >= 150;
      const distKm = usedGps ? recDistM / 1000 : Number(trail.officialLenKm);
      const ascentM = usedGps ? Math.round(recAscentM) : trail.ascentM;
      const durMin = recStartTs ? Math.max(1, Math.round((Date.now() - recStartTs) / 60000)) : Math.round(distKm * 22);
      const calc = window.RidgeFitness.calcMetrics({ distKm, ascentM, mode: activeMode });
      window.RidgeFitness.addWorkout({
        title: trail.displayTitle,
        slug: trail.slug,
        mode: activeMode,
        distKm,
        ascentM,
        durationMin: durMin,
        kcal: calc.kcal,
        steps: calc.steps,
        source: usedGps ? 'gps' : 'manual',
      });
      // Also check into passport
      try {
        const cur = new Set(JSON.parse(localStorage.getItem('ridgehk_passport_v1') || '[]'));
        cur.add(trail.id);
        localStorage.setItem('ridgehk_passport_v1', JSON.stringify([...cur]));
        if (checkinBtn) {
          checkinBtn.textContent = '✓ 已存入護照戰績';
          checkinBtn.classList.add('done');
        }
      } catch {}
      const wkKcal = window.RidgeFitness.getWeeklyKcal(window.RidgeFitness.getWorkouts());
      const goalKcal = window.RidgeFitness.getKcalGoal();
      const goalMsg =
        wkKcal >= goalKcal
          ? `🎉 恭喜！本週已燃燒 ${wkKcal.toLocaleString()} kcal，超越你嘅 ${goalKcal.toLocaleString()} kcal 目標！`
          : `本週累計 ${wkKcal.toLocaleString()} / ${goalKcal.toLocaleString()} kcal（距離每週目標尚差 ${(goalKcal - wkKcal).toLocaleString()} kcal）`;
      window.RidgeFitness.playCelebration({
        title: `完成「${trail.displayTitle}」！`,
        mode: activeMode,
        distKm,
        ascentM,
        kcal: calc.kcal,
        steps: calc.steps,
        cheer: goalMsg,
      });
    });
  }

  // Export Personal Recorded GPS Track as GPX
  if (exportRecGpxBtn) {
    exportRecGpxBtn.addEventListener('click', () => {
      const pts = recPoints.length >= 2 ? recPoints : profile.map((p) => ({ lat: p.lat, lon: p.lon, ele: p.e, t: new Date().toISOString() }));
      const trkpts = pts
        .map((p) => `      <trkpt lat="${p.lat.toFixed(6)}" lon="${p.lon.toFixed(6)}"><ele>${Math.round(p.ele || 0)}</ele><time>${p.t}</time></trkpt>`)
        .join('\n');
      const gpx = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="山脊誌 RidgeHK 運動紀錄" xmlns="http://www.topografix.com/GPX/1/1">
  <trk><name>${trail.displayTitle} (${activeMode})</name><trkseg>\n${trkpts}\n    </trkseg></trk>
</gpx>`;
      const blob = new Blob([gpx], { type: 'application/gpx+xml' });
      const u = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = u;
      a.download = `ridgehk-record-${trail.slug}.gpx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 2000);
    });
  }

  // Screen Wake Lock Toggle
  const wakeBtn = document.getElementById('btn-wakelock');
  let wakeLock = null;
  if (wakeBtn) {
    wakeBtn.addEventListener('click', async () => {
      if (!('wakeLock' in navigator)) {
        if (offlineProg) offlineProg.textContent = '此瀏覽器不支援螢幕常亮 API。';
        return;
      }
      if (wakeLock) {
        await wakeLock.release().catch(() => {});
        wakeLock = null;
        wakeBtn.classList.remove('active');
        wakeBtn.textContent = '☀ 螢幕常亮';
      } else {
        try {
          wakeLock = await navigator.wakeLock.request('screen');
          wakeBtn.classList.add('active');
          wakeBtn.textContent = '☀ 螢幕常亮中';
          wakeLock.addEventListener('release', () => {
            wakeLock = null;
            wakeBtn.classList.remove('active');
            wakeBtn.textContent = '☀ 螢幕常亮';
          });
        } catch {}
      }
    });
  }

  // AFCD Official Closures + Country Park Facility Map Layers (Water / Toilets / Shelters)
  const closureBar = document.getElementById('trail-closure-bar');
  const facBtns = {
    water: document.getElementById('btn-fac-water'),
    toilets: document.getElementById('btn-fac-toilets'),
    shelters: document.getElementById('btn-fac-shelters'),
  };
  const facCnts = {
    water: document.getElementById('cnt-fac-water'),
    toilets: document.getElementById('cnt-fac-toilets'),
    shelters: document.getElementById('cnt-fac-shelters'),
  };

  if (closureBar || facBtns.water) {
    const samplePts = coords.filter((_, idx) => idx % 2 === 0 || idx === coords.length - 1);
    const minDistToTrailM = (lat, lng) => {
      let best = Infinity;
      const toRad = (d) => (d * Math.PI) / 180;
      const latR = toRad(lat);
      const cosLat = Math.cos(latR);
      for (let i = 0; i < samplePts.length; i++) {
        const dLat = (lat - samplePts[i][1]) * 111320;
        const dLng = (lng - samplePts[i][0]) * 111320 * cosLat;
        const d = Math.hypot(dLat, dLng);
        if (d < best) best = d;
      }
      return best;
    };

    const facMarkers = { water: [], toilets: [], shelters: [] };
    const nearbyFacs = { water: [], toilets: [], shelters: [] };
    const facActive = { water: false, toilets: false, shelters: false };

    function renderClosures(closedTrails, closedFacilities, isLive) {
      if (!closureBar) return;
      const hits = [];
      const trailName = trail.displayTitle || '';
      for (const ct of closedTrails || []) {
        const d = minDistToTrailM(ct.lat, ct.lng);
        const nameMatch = ct.name && (trailName.includes(ct.name) || ct.name.includes(trailName));
        if (d <= 1200 || nameMatch) {
          hits.push(`【封閉山徑】${ct.name}（${ct.status}${ct.expiry ? ` · ${ct.expiry}` : ''}）`);
        }
      }
      for (const cf of closedFacilities || []) {
        const d = minDistToTrailM(cf.lat, cf.lng);
        if (d <= 900) {
          hits.push(`【封閉設施】${cf.loc}${cf.type}（距路線約 ${Math.round(d)}m · ${cf.status}）`);
        }
      }
      if (hits.length) {
        closureBar.className = 'trail-closure-bar warn';
        closureBar.innerHTML = `<span class="closure-dot"></span><div><strong>漁護署官方封閉提示${isLive ? '（即時）' : '（本機快取）'}：</strong>${hits.join('；')}。出發前請留意現場封路指示並預留改道時間。</div>`;
      } else {
        closureBar.className = 'trail-closure-bar ok';
        const totalCt = (closedTrails || []).length;
        const totalCf = (closedFacilities || []).length;
        closureBar.innerHTML = `<span class="closure-dot"></span><div><strong>漁護署官方公告${isLive ? '（即時核對）' : '（離線快取）'}：</strong>本路線及鄰近範圍目前無封閉紀錄（全港現有 ${totalCt} 條臨時封閉山徑、${totalCf} 項封閉設施）。</div>`;
      }
    }

    function toggleFacilityLayer(kind) {
      if (!map || typeof maplibregl === 'undefined') return;
      facActive[kind] = !facActive[kind];
      const btn = facBtns[kind];
      if (btn) {
        btn.classList.toggle('active', facActive[kind]);
        btn.setAttribute('aria-pressed', String(facActive[kind]));
      }
      // Clear existing markers for this kind
      for (const m of facMarkers[kind]) m.remove();
      facMarkers[kind] = [];
      if (!facActive[kind]) return;

      const badgeText = kind === 'water' ? '水' : kind === 'toilets' ? '廁' : '亭';
      const cls = kind === 'water' ? 'water' : kind === 'toilets' ? 'toilet' : 'shelter';
      for (const item of nearbyFacs[kind]) {
        const el = document.createElement('div');
        el.className = `fac-marker ${cls}`;
        el.textContent = badgeText;
        el.title = item.title;
        const popup = new maplibregl.Popup({ offset: 14, closeButton: false }).setHTML(
          `<div style="font-size:12px;line-height:1.45;color:#173b2d;"><strong>${item.title}</strong><br/><span style="color:#5c6660;">${item.sub} · 距路線約 ${Math.round(item.dist)}m</span></div>`
        );
        const mk = new maplibregl.Marker({ element: el })
          .setLngLat([item.lng, item.lat])
          .setPopup(popup)
          .addTo(map);
        facMarkers[kind].push(mk);
      }
    }

    Object.keys(facBtns).forEach((k) => {
      facBtns[k]?.addEventListener('click', () => toggleFacilityLayer(k));
    });

    (async () => {
      try {
        const res = await fetch('/assets/facilities.json');
        if (!res.ok) return;
        const data = await res.json();
        const MAX_M = 1500;
        for (const w of data.water || []) {
          const d = minDistToTrailM(w[0], w[1]);
          if (d <= MAX_M) nearbyFacs.water.push({ lat: w[0], lng: w[1], title: w[2], sub: w[3] ? `開放：${w[3]}` : '漁護署官方加水站', dist: d });
        }
        for (const t of data.toilets || []) {
          const d = minDistToTrailM(t[0], t[1]);
          if (d <= MAX_M) nearbyFacs.toilets.push({ lat: t[0], lng: t[1], title: t[2], sub: t[3] || '郊野公園洗手間', dist: d });
        }
        for (const s of data.shelters || []) {
          const d = minDistToTrailM(s[0], s[1]);
          if (d <= MAX_M) nearbyFacs.shelters.push({ lat: s[0], lng: s[1], title: `${s[2]} 避雨亭`, sub: '漁護署官方涼亭／避雨亭', dist: d });
        }
        if (facCnts.water) facCnts.water.textContent = String(nearbyFacs.water.length);
        if (facCnts.toilets) facCnts.toilets.textContent = String(nearbyFacs.toilets.length);
        if (facCnts.shelters) facCnts.shelters.textContent = String(nearbyFacs.shelters.length);

        // Render offline snapshot immediately
        renderClosures(data.closedTrails, data.closedFacilities, false);

        // Live refresh official AFCD closures from CSDI when online
        try {
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 6000);
          const [r1, r2] = await Promise.all([
            fetch('https://portal.csdi.gov.hk/server/rest/services/common/afcd_rcd_1742550096880_1424/FeatureServer/0/query?f=geojson&outFields=TRAIL_ID,TRAIL_NAME_TC,LOCATION_TC,STATUS_TC,EXPECTED_EXPIRY_DATE&returnGeometry=true&where=1%3D1', { signal: ctrl.signal }),
            fetch('https://portal.csdi.gov.hk/server/rest/services/common/afcd_rcd_1728897009646_22480/FeatureServer/0/query?f=geojson&outFields=FAC_ID,FACILITY_TYPE_TC,LOCATION_TC,STATUS_TC,EXPECTED_EXPIRY_DATE&returnGeometry=true&where=1%3D1', { signal: ctrl.signal }),
          ]);
          clearTimeout(timer);
          if (r1.ok && r2.ok) {
            const [j1, j2] = await Promise.all([r1.json(), r2.json()]);
            const midPt = (g) => {
              if (!g || !g.coordinates) return null;
              if (g.type === 'Point') return [g.coordinates[1], g.coordinates[0]];
              if (g.type === 'LineString') {
                const m = g.coordinates[Math.floor(g.coordinates.length / 2)];
                return [m[1], m[0]];
              }
              if (g.type === 'MultiLineString' && g.coordinates[0]) {
                const m = g.coordinates[0][Math.floor(g.coordinates[0].length / 2)];
                return [m[1], m[0]];
              }
              return null;
            };
            const liveCT = (j1.features || []).map((f) => {
              const p = f.properties || {};
              const ll = midPt(f.geometry);
              return ll ? { id: p.TRAIL_ID || '', name: p.TRAIL_NAME_TC || '', loc: p.LOCATION_TC || '', status: p.STATUS_TC || '暫時封閉', expiry: p.EXPECTED_EXPIRY_DATE || '', lat: ll[0], lng: ll[1] } : null;
            }).filter(Boolean);
            const liveCF = (j2.features || []).map((f) => {
              const p = f.properties || {};
              const ll = midPt(f.geometry);
              return ll ? { id: p.FAC_ID || '', type: p.FACILITY_TYPE_TC || '設施', loc: p.LOCATION_TC || '', status: p.STATUS_TC || '暫時封閉', expiry: p.EXPECTED_EXPIRY_DATE || '', lat: ll[0], lng: ll[1] } : null;
            }).filter(Boolean);
            renderClosures(liveCT, liveCF, true);
          }
        } catch {}
      } catch {}
    })();
  }
})();
