import fs from 'node:fs';
import path from 'node:path';
import { TRAILS_EDITORIAL, GUIDES_EDITORIAL } from '../data/editorial.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const PUB = path.join(ROOT, 'public');
const ASSETS = path.join(PUB, 'assets');
const SITE_ORIGIN = 'https://ridgehk.org';
const ASSET_V = '20270101f';

const ENROUTE_MAP = {
  '9': { label: '城巴 9 號', path: 'CTB/9/O/1/0' },
  '15': { label: '城巴 15 號', path: 'CTB/15/O/1/0' },
  '4': { label: '城巴 4 號', path: 'CTB/4/O/1/0' },
  '30X': { label: '城巴 30X', path: 'CTB/30X/O/1/0' },
  '970': { label: '城巴 970', path: 'CTB/970/O/1/0' },
  '6': { label: '城巴 6 號', path: 'CTB/6/O/1/0' },
  '6X': { label: '城巴 6X', path: 'CTB/6X/O/1/0' },
  '76': { label: '城巴 76 號', path: 'CTB/76/O/1/0' },
  '260': { label: '城巴 260', path: 'CTB/260/O/1/0' },
  '3M': { label: '嶼巴 3M', path: 'NLB/3M/6/1/0' },
  '11': { label: '嶼巴 11 號', path: 'NLB/11/13/1/0' },
  '23': { label: '嶼巴 23 號', path: 'NLB/23/21/1/0' },
  '1': { label: '嶼巴 1 號', path: 'NLB/1/1/1/0' },
  '2': { label: '嶼巴 2 號', path: 'NLB/2/4/1/0' },
  '91': { label: '九巴 91 號', path: 'KMB/91/I/1/0' },
  '91M': { label: '九巴 91M', path: 'KMB/91M/I/1/0' },
  '92': { label: '九巴 92 號', path: 'KMB/92/I/1/0' },
  '94': { label: '九巴 94 號', path: 'KMB/94/I/1/0' },
  '96R': { label: '九巴 96R', path: 'KMB/96R/O/1/0' },
  '299X': { label: '九巴 299X', path: 'KMB/299X/O/1/0' },
  '3B': { label: '九巴 3B', path: 'KMB/3B/O/1/0' },
  '3D': { label: '九巴 3D', path: 'KMB/3D/O/1/0' },
  '72': { label: '九巴 72 號', path: 'KMB/72/O/1/0' },
  '81': { label: '九巴 81 號', path: 'KMB/81/O/1/0' },
  '64K': { label: '九巴 64K', path: 'KMB/64K/O/1/0' },
  '87K': { label: '九巴 87K', path: 'KMB/87K/O/1/0' },
  '272A': { label: '九巴 272A', path: 'KMB/272A/O/1/0' },
  '75K': { label: '九巴 75K', path: 'KMB/75K/I/1/0' },
  '51': { label: '九巴 51 號', path: 'KMB/51/O/1/0' },
  '39M': { label: '九巴 39M', path: 'KMB/39M/O/1/0' },
  '39A': { label: '九巴 39A', path: 'KMB/39A/O/1/0' },
  'K66': { label: '港鐵巴士 K66', path: 'MTRB/K66/O/1/0' },
  '1A': { label: '小巴 1A', path: 'GMB/1A/2@2002355/1/0' },
  '16': { label: '小巴 16 號', path: 'GMB/16/1@2006641/1/0' },
  '103M': { label: '小巴 103M', path: 'GMB/103M/1@2007201/1/0' },
  '101M': { label: '小巴 101M', path: 'GMB/101M/1@2003240/1/0' },
  '52B': { label: '小巴 52B', path: 'GMB/52B/1@2006573/1/0' },
  '20C': { label: '小巴 20C', path: 'GMB/20C/1@2001470/1/0' },
  '82': { label: '小巴 82 號', path: 'GMB/82/1@2005583/1/0' },
  '23K': { label: '小巴 23K', path: 'GMB/23K/1@2001326/1/0' },
  '7': { label: '小巴 7 號', path: 'GMB/7/1@2002339/1/0' },
  '9A': { label: '小巴 9A', path: 'GMB/9A/1@2002549/1/0' },
};

fs.rmSync(PUB, { recursive: true, force: true });
fs.mkdirSync(ASSETS, { recursive: true });

// Copy CSS, JS & PWA assets
for (const f of ['styles.css', 'app.js', 'fitness.js', 'trail.js', 'passport.js', 'buddy.js', 'icon.svg', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'enroute-icon.png']) {
  fs.copyFileSync(path.join(ROOT, 'src', f), path.join(ASSETS, f));
}
fs.copyFileSync(path.join(ROOT, 'src', 'apple-touch-icon.png'), path.join(PUB, 'apple-touch-icon.png'));
fs.copyFileSync(path.join(ROOT, 'data', 'distance-posts.json'), path.join(ASSETS, 'distance-posts.json'));
fs.copyFileSync(path.join(ROOT, 'data', 'facilities.json'), path.join(ASSETS, 'facilities.json'));
fs.copyFileSync(path.join(ROOT, 'src', 'sw.js'), path.join(PUB, 'sw.js'));
fs.copyFileSync(path.join(ROOT, 'src', 'manifest.json'), path.join(PUB, 'manifest.json'));

const computed = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'trails-computed.json'), 'utf8'));
const passportCatalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'passport-catalog.json'), 'utf8'));
let verifyStatus = null;
try {
  verifyStatus = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'verify-status.json'), 'utf8'));
} catch {}

// Unified 1.75px Linear SVG Icon Set (Swiss/Japanese Editorial Style)
const IC = {
  mountain: `<svg class="ui-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 19l6-11 4 6 3-4 5 9H3z"/></svg>`,
  walk: `<svg class="ui-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="5" r="1.8"/><path d="M10 21l2-7 3 3v4M9 12l3-3 3 2 2-1"/></svg>`,
  run: `<svg class="ui-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="15" cy="5" r="1.8"/><path d="M6 19l4-4 2 2 4-5 3 1M9 11l3-2 2 2"/></svg>`,
  play: `<svg class="ui-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg>`,
  flag: `<svg class="ui-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V4m0 0h11l-2 4 2 4H5"/></svg>`,
  pause: `<svg class="ui-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>`,
  sticker: `<svg class="ui-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M7 16l4-5 3 3 3-4"/></svg>`,
  share: `<svg class="ui-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>`,
  reset: `<svg class="ui-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>`,
  upload: `<svg class="ui-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>`,
  download: `<svg class="ui-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`,
};

const trails = Object.entries(TRAILS_EDITORIAL).map(([id, ed]) => {
  const c = computed[id];
  if (!c) throw new Error(`Missing computed data for ${id}`);
  return { ...c, ...ed };
});

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function writePage(relPath, html) {
  const full = path.join(PUB, relPath);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, html, 'utf8');
}

function miniProfileSvg(profile) {
  const w = 260;
  const h = 54;
  const step = Math.max(1, Math.floor(profile.length / 26));
  const ptsArr = profile.filter((_, i) => i % step === 0 || i === profile.length - 1);
  const maxE = Math.max(...ptsArr.map((p) => p.e), 100);
  const minE = Math.min(...ptsArr.map((p) => p.e), 0);
  const span = Math.max(40, maxE - minE);
  const pts = ptsArr.map((p, i) => {
    const x = (i / (ptsArr.length - 1)) * w;
    const y = h - 6 - ((p.e - minE) / span) * (h - 14);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="54" aria-hidden="true">
    <polygon points="0,${h} ${pts.join(' ')} ${w},${h}" fill="rgba(217,83,38,0.16)"/>
    <polyline points="${pts.join(' ')}" fill="none" stroke="#d95326" stroke-width="2" stroke-linejoin="round"/>
  </svg>`;
}

function trailCoverHtml(t) {
  const tone =
    t.regionKey === 'sk'
      ? 'cover-sk'
      : t.regionKey === 'lantau'
        ? 'cover-lantau'
        : t.regionKey === 'hk'
          ? 'cover-hk'
          : t.climbLevel === 'hard'
            ? 'cover-peak'
            : 'cover-pine';
  return `
          <div class="trail-cover ${tone}">
            <svg class="trail-cover-topo" viewBox="0 0 320 90" preserveAspectRatio="none" aria-hidden="true">
              <path d="M-10 72 C 55 34, 125 84, 200 44 S 290 66, 330 28" fill="none" stroke="currentColor" stroke-opacity="0.22" stroke-width="1.2"/>
              <path d="M-10 54 C 60 18, 130 68, 208 26 S 292 48, 330 12" fill="none" stroke="currentColor" stroke-opacity="0.16" stroke-width="1.1"/>
              <path d="M-10 86 C 65 54, 138 96, 215 62 S 298 80, 330 50" fill="none" stroke="currentColor" stroke-opacity="0.14" stroke-width="1"/>
            </svg>
            <div class="trail-cover-top">
              <span class="badge badge-cover-region">${esc(t.regionTc)}</span>
              <span class="badge ${t.climbLevel === 'hard' ? 'badge-orange' : 'badge-amber'}">${esc(t.difficultyTc)}</span>
            </div>
            <div class="trail-cover-bottom">
              <span class="cover-elev-badge">▲ ${t.maxElevM}m</span>
              <span class="cover-meta-pill">${t.officialLenKm} km · +${t.ascentM} m</span>
            </div>
          </div>`;
}

function layout({ title, description, canonicalPath = '/', activeNav = '', depth = 0, extraHead = '', body, dataScripts = '', extraScripts = '' }) {
  const prefix = depth === 0 ? '.' : '../'.repeat(depth).slice(0, -1);
  const canonicalUrl = `${SITE_ORIGIN}${canonicalPath}`;
  return `<!doctype html>
<html lang="zh-HK">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1"/>
  <title>${esc(title)} | 山脊誌 RidgeHK</title>
  <meta name="description" content="${esc(description)}"/>
  <link rel="canonical" href="${canonicalUrl}"/>
  <meta property="og:type" content="website"/>
  <meta property="og:site_name" content="山脊誌 RidgeHK"/>
  <meta property="og:title" content="${esc(title)} | 山脊誌 RidgeHK"/>
  <meta property="og:description" content="${esc(description)}"/>
  <meta property="og:url" content="${canonicalUrl}"/>
  <meta name="google-adsense-account" content="ca-pub-5743994017161500"/>
  <meta name="theme-color" content="#173b2d"/>
  <link rel="manifest" href="/manifest.json"/>
  <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png?v=${ASSET_V}"/>
  <link rel="icon" type="image/png" sizes="192x192" href="/assets/icon-192.png?v=${ASSET_V}"/>
  <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-5743994017161500" crossorigin="anonymous"></script>
  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%23173b2d'/%3E%3Cpath d='M5 24l8-14 5 8 4-5 5 11H5z' fill='none' stroke='%23f6f5f0' stroke-width='2.4' stroke-linejoin='round'/%3E%3C/svg%3E"/>
  <link rel="preconnect" href="https://fonts.googleapis.com"/>
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin/>
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;700&family=Noto+Sans+TC:wght@400;500;700&family=Noto+Serif+TC:wght@700;900&display=swap" rel="stylesheet"/>
  <link rel="stylesheet" href="${prefix}/assets/styles.css?v=${ASSET_V}"/>
  <script>(function(){try{var t=localStorage.getItem('ridgehk_theme');if(t==='dark'){document.documentElement.setAttribute('data-theme','dark');}}catch(e){}})();</script>
  ${extraHead}
</head>
<body>
  <div class="weather-bar" role="region" aria-label="即時香港行山天氣">
    <div class="container weather-bar-inner">
      <div class="weather-pill-group" id="weather-status">
        <span><i class="weather-dot"></i>正在載入香港天文台即時天氣及今日日落時間…</span>
      </div>
      <span class="weather-src">即時數據：香港天文台開放數據</span>
    </div>
  </div>

  <header class="site-header">
    <div class="container header-inner">
      <a class="brand" href="${prefix}/">
        <span class="brand-mark" aria-hidden="true">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
            <path d="M3 19l6-11 4 6 3-4 5 9H3z"/>
            <path d="M3 19h18"/>
          </svg>
        </span>
        <span class="brand-text">
          <span class="brand-name">山脊誌</span>
          <span class="brand-sub">RIDGE HK</span>
        </span>
      </a>

      <div class="header-controls">
        <a class="header-live-btn" id="header-live-btn" href="${prefix}/#fitness-start" aria-label="前往即時運動" title="前往即時運動">${IC.play}<span>運動</span></a>
        <button class="theme-toggle-btn" id="theme-toggle" type="button" aria-label="切換深色／淺色模式" aria-pressed="false" title="切換日間／夜間深綠模式">
          <span class="theme-ic" id="theme-toggle-ic" aria-hidden="true">☾</span>
          <span class="theme-lbl" id="theme-toggle-lbl">夜間</span>
        </button>
        <button class="header-sos-btn" id="header-sos-btn" type="button" aria-label="香港山野求助報位" title="香港山野求助報位"><i class="sos-dot" aria-hidden="true"></i><span>求助</span></button>
        <button class="menu-btn" id="menu-btn" type="button" aria-label="開啟導覽選單" aria-expanded="false">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
        </button>
      </div>

      <nav class="nav-links" id="nav-links" aria-label="主導覽">
        <a href="${prefix}/" class="${activeNav === 'home' ? 'active' : ''}">首頁</a>
        <a href="${prefix}/trails/" class="${activeNav === 'trail' ? 'active' : ''}">30 條精選路線</a>
        <a href="${prefix}/guides/" class="${activeNav === 'guide' ? 'active' : ''}">行山專欄</a>
        <a href="${prefix}/buddy/" class="${activeNav === 'buddy' ? 'active' : ''}">山野旅伴</a>
        <a href="${prefix}/about/" class="${activeNav === 'about' ? 'active' : ''}">關於本站</a>
        <a href="${prefix}/passport/" class="nav-passport ${activeNav === 'passport' ? 'active' : ''}">運動護照</a>
      </nav>
    </div>
  </header>

  <main>${body}</main>

  <footer class="site-footer">
    <div class="container">
      <div class="footer-grid">
        <div>
          <h4>山脊誌 RidgeHK</h4>
          <p>香港獨立開發者維護的免費山野數據互動誌，結合官方郊野公園路線、地形高程模型與原創實戰文字攻略，協助行友更安全、有準備地探索香港山嶺。</p>
        </div>
        <div>
          <h4>探索內容</h4>
          <ul class="footer-links">
            <li><a href="${prefix}/#matcher">30 秒今日去邊行？</a></li>
            <li><a href="${prefix}/trails/">30 條香港遠足路線誌</a></li>
            <li><a href="${prefix}/passport/">香港山徑征服護照</a></li>
            <li><a href="${prefix}/guides/">10 篇行山安全與科學專欄</a></li>
          </ul>
        </div>
        <div>
          <h4>網站資訊</h4>
          <ul class="footer-links">
            <li><a href="${prefix}/about/">關於山脊誌</a></li>
            <li><a href="${prefix}/sources/">官方數據來源與鳴謝</a></li>
            <li><a href="${prefix}/disclaimer/">行山安全免責聲明</a></li>
            <li><a href="${prefix}/privacy/">私隱政策</a></li>
            <li><a href="${prefix}/contact/">聯絡我們</a></li>
          </ul>
        </div>
      </div>
      <div class="footer-bottom">
        <span>© ${new Date().getFullYear()} 山脊誌 RidgeHK · 免費開放使用 · WGS84 座標系 · 數據核對：${esc(verifyStatus?.checkedDateHkt || new Date().toISOString().slice(0, 10))}</span>
        <span>路線與地形底圖資料來源：香港特別行政區政府（漁農自然護理署、地政總署、香港天文台）及 CSDI 空間數據共享平台</span>
      </div>
    </div>
  </footer>

  <button type="button" class="live-return-fab" id="live-return-fab" aria-label="回到即時運動紀錄畫面" title="回到即時運動紀錄畫面">
    <i class="live-fab-dot" aria-hidden="true"></i>
    <span class="live-fab-time" id="live-fab-time">00:00:00</span>
    <span class="live-fab-lbl">回到紀錄</span>
  </button>

  <button type="button" class="back-to-top" id="back-to-top" aria-label="回到頁頂" title="回到頁頂">
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="18 15 12 9 6 15"/></svg>
  </button>

  <div class="sos-modal-backdrop" id="sos-modal" hidden role="dialog" aria-modal="true" aria-labelledby="sos-modal-title">
    <div class="sos-modal-card">
      <div class="sos-modal-head">
        <div class="sos-modal-title-wrap">
          <span class="sos-badge-ic" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/><path d="M12 3v5.5M12 15.5V21M3 12h5.5M15.5 12H21"/></svg>
          </span>
          <div>
            <h2 id="sos-modal-title">香港山野求助報位</h2>
            <p>一鍵取得 GPS 座標、最近漁護署標距柱及 999 報位用語</p>
          </div>
        </div>
        <button type="button" class="sos-close-btn" id="sos-close-btn" aria-label="關閉求助報位視窗">✕</button>
      </div>

      <div class="sos-actions-stack">
        <a href="tel:999" class="btn sos-call-btn">撥打 999</a>
        <button type="button" class="btn sos-locate-btn" id="sos-locate-btn">取得我的位置及最近漁護署標距柱</button>
      </div>

      <div class="sos-status-line" id="sos-status-line" aria-live="polite"></div>

      <div class="sos-result-box" id="sos-result-box" hidden>
        <div class="sos-post-card">
          <div class="sos-post-kicker">最近官方漁護署標距柱（離線配對）</div>
          <div class="sos-post-main">
            <strong id="sos-post-id">--</strong>
            <span id="sos-post-dist">--</span>
          </div>
          <div class="sos-post-meta" id="sos-post-meta">--</div>
        </div>

        <div class="sos-coords-grid">
          <div class="sos-coord-cell"><span>WGS84 經緯度</span><strong id="sos-wgs84">--</strong></div>
          <div class="sos-coord-cell"><span>HK1980 方格網</span><strong id="sos-hk80">--</strong></div>
          <div class="sos-coord-cell"><span>GPS 海拔 / 誤差</span><strong id="sos-alt-acc">--</strong></div>
        </div>

        <div class="sos-script-box">
          <div class="sos-script-label">999 報位用語（可直接照讀）</div>
          <p id="sos-script-text">--</p>
          <div class="sos-script-actions">
            <button type="button" class="btn btn-pine" id="sos-copy-btn">複製報位用語</button>
            <a class="btn btn-wa" id="sos-wa-btn" href="#" target="_blank" rel="noopener noreferrer">發送位置至 WhatsApp</a>
          </div>
        </div>
      </div>

      <p class="sos-disclaimer">
        無本地電訊商訊號時可嘗試撥打 <strong>112</strong>；聽障或有言語障礙人士如已預先向警方登記，可發短訊至 <strong>992</strong> 求助。全港 1,078 支漁護署官方標距柱座標已預載於本機，所有 GPS 座標與配對均僅於你的裝置內運算，不會上傳至任何伺服器，離線亦可運作。本功能僅供參考，請以 999 接線員的指示為準。
      </p>
    </div>
  </div>

  ${dataScripts}
  <script src="${prefix}/assets/app.js?v=${ASSET_V}"></script>
  ${extraScripts}
</body>
</html>`;
}

// 1. Homepage
const matcherPayload = trails.map((t) => ({
  id: t.id,
  slug: t.slug,
  displayTitle: t.displayTitle,
  startTc: t.startTc,
  finishTc: t.finishTc,
  regionTc: t.regionTc,
  regionKey: t.regionKey,
  officialLenKm: t.officialLenKm,
  ascentM: t.ascentM,
  maxElevM: t.maxElevM,
  baseHours: t.baseHours,
  timeBucket: t.timeBucket,
  climbLevel: t.climbLevel,
  scenery: t.scenery,
  highlights: t.highlights,
  tagline: t.tagline,
  miniProfile: t.profile.filter((_, i) => i % 4 === 0 || i === t.profile.length - 1).map((p) => ({ e: p.e })),
}));

function elevationSkylineHtml(trailsList, trailHrefPrefix) {
  const sorted = [...trailsList].sort((a, b) => a.maxElevM - b.maxElevM);
  const maxE = Math.max(...sorted.map((t) => t.maxElevM), 910);
  const topTrail = sorted[sorted.length - 1];
  return `
    <div class="skyline-box">
      <div class="skyline-head">
        <div>
          <div class="eyebrow" style="margin-bottom:4px;">HONG KONG ELEVATION SKYLINE</div>
          <h3 style="font-size:1.25rem;">香港 ${sorted.length} 條精選山徑海拔天際線圖解</h3>
        </div>
        <div class="skyline-readout" aria-live="polite">
          <span>${esc(topTrail.displayTitle)}</span>
          <strong>${topTrail.maxElevM}m</strong>
          <span>${topTrail.officialLenKm}km · 爬升 +${topTrail.ascentM}m · 滑過或點擊任何山峰進入 3D 預覽 →</span>
        </div>
      </div>
      <div class="skyline-scroll">
        <div class="skyline-bars">
          ${sorted
            .map((t, i) => {
              const pct = Math.max(10, Math.round((t.maxElevM / maxE) * 100));
              const isPeak = i === sorted.length - 1;
              return `<a class="skyline-bar ${isPeak ? 'active' : ''}" href="${trailHrefPrefix}${t.slug}/" data-climb="${esc(t.climbLevel)}" data-title="${esc(t.displayTitle)}" data-elev="${t.maxElevM}" data-len="${t.officialLenKm}" data-ascent="${t.ascentM}" title="${esc(t.displayTitle)}（最高 ${t.maxElevM}m）">
                <span class="skyline-elev-lbl">${t.maxElevM}</span>
                <span class="skyline-col" style="height:${pct}%;"></span>
              </a>`;
            })
            .join('')}
        </div>
      </div>
      <div class="skyline-legend">
        <span>由東平洲海岸（${sorted[0].maxElevM}m）一直排至全港之巔大帽山（${topTrail.maxElevM}m+），手機可左右滑動</span>
        <span class="skyline-legend-dots">
          <span><i style="background:#53846d;"></i>輕鬆平緩</span>
          <span><i style="background:#235743;"></i>適中上落</span>
          <span><i style="background:#d95326;"></i>高山挑戰</span>
        </span>
      </div>
    </div>`;
}

const heroSkylineSvg = `
  <svg class="hero-skyline-bg" viewBox="0 0 1440 160" preserveAspectRatio="none" aria-hidden="true">
    <g class="contour-drift" fill="none" stroke="#173b2d" stroke-opacity="0.09" stroke-width="1.2">
      <path d="M-40 132 Q 180 86, 360 112 T 760 88 T 1140 108 T 1480 96"/>
      <path d="M-40 148 Q 220 108, 420 128 T 820 106 T 1180 124 T 1480 118"/>
    </g>
    <path d="M0 160 L0 128 L120 110 L220 122 L345 78 L445 104 L575 68 L695 108 L845 52 L960 96 L1085 38 L1215 92 L1340 72 L1440 112 L1440 160 Z" fill="rgba(23, 59, 45, 0.055)"/>
    <path d="M0 160 L0 138 L155 124 L290 132 L410 98 L540 118 L660 88 L790 120 L920 76 L1045 112 L1175 62 L1305 108 L1440 94 L1440 160 Z" fill="rgba(23, 59, 45, 0.045)"/>
    <g font-family="JetBrains Mono, Noto Sans TC, sans-serif" font-size="10" fill="#173b2d" fill-opacity="0.46">
      <circle cx="345" cy="78" r="2.6" fill="#d95326" fill-opacity="0.65"/>
      <text x="345" y="70" text-anchor="middle">獅子山 495m</text>
      <circle cx="575" cy="68" r="2.6" fill="#d95326" fill-opacity="0.65"/>
      <text x="575" y="60" text-anchor="middle">太平山 552m</text>
      <circle cx="845" cy="52" r="2.6" fill="#d95326" fill-opacity="0.65"/>
      <text x="845" y="44" text-anchor="middle">大東山 869m</text>
      <circle cx="1085" cy="38" r="3" fill="#d95326" fill-opacity="0.8"/>
      <text x="1085" y="29" text-anchor="middle">大帽山 957m</text>
    </g>
  </svg>`;

const heroTrail = trails[0]; // 龍脊

const homeHtml = layout({
  title: '香港行山路線 3D 地形互動誌與深度攻略',
  description: '山脊誌 RidgeHK：結合漁護署官方路徑、地政總署 3D 地形預覽、天文台即時日落出發模擬器、香港山徑征服護照與原創深度行山攻略。',
  activeNav: 'home',
  depth: 0,
  body: `
  <section class="hero" data-sky="day">
    ${heroSkylineSvg}
    <div class="container hero-grid">
      <div>
        <div class="eyebrow">HONG KONG TOPOGRAPHIC TRAIL JOURNAL <span class="sky-mood-pill" id="hero-sky-badge">日間山野能見度</span></div>
        <h1 class="hero-title">用真 3D 地形同實時數據，<br/>規劃你的下一趟香港山行。</h1>
        <p class="hero-lead">山脊誌結合官方郊野公園路徑、地政總署地形圖與天文台即時日落時間，每條精選路線都提供互動 3D 飛越預覽、幾點出發最啱模擬器，以及過千字原創實戰攻略。</p>
        <div class="hero-actions">
          <button type="button" class="btn btn-primary" id="hero-start-live">${IC.play}<span>開始即時運動</span></button>
          <a class="btn btn-pine" href="#matcher">30 秒配對今日路線</a>
          <a class="btn btn-outline" href="./trail/${heroTrail.slug}/">試玩龍脊 3D 地形飛越</a>
        </div>
      </div>

      <a class="hero-card" href="./trail/${heroTrail.slug}/">
        <div>
          <span class="hero-card-label">FEATURED RIDGE · 互動示範路線</span>
          <h2 class="hero-card-title">${esc(heroTrail.displayTitle)}</h2>
          <p style="margin:0;color:#cfe2d8;font-size:0.9rem;">${esc(heroTrail.subtitle)}</p>
        </div>
        <div class="hero-metrics">
          <div class="hero-metric"><strong>${heroTrail.officialLenKm} km</strong><span>官方長度</span></div>
          <div class="hero-metric"><strong>+${heroTrail.ascentM} m</strong><span>累計爬升</span></div>
          <div class="hero-metric"><strong>${heroTrail.maxElevM} m</strong><span>最高海拔</span></div>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;font-size:0.88rem;color:#ffb99e;font-weight:700;">
          <span>▶ 進入 3D 山勢飛越與出發模擬器</span>
          <span>→</span>
        </div>
      </a>
    </div>
  </section>

  <nav class="quick-jump-wrap" aria-label="首頁快速跳轉">
    <div class="container quick-jump-bar">
      <a class="qj-pill" href="#forecast">九天預報</a>
      <a class="qj-pill" href="#fitness-hub">即時運動</a>
      <a class="qj-pill" href="#matcher">30 秒路線配對</a>
      <a class="qj-pill" href="#skyline">海拔天際線</a>
      <a class="qj-pill" href="#featured-trails">精選 30 路線</a>
      <a class="qj-pill qj-accent" href="./passport/">運動護照 →</a>
    </div>
  </nav>

  <section class="section" id="forecast">
    <div class="container">
      <div class="forecast-box">
        <div class="skyline-head">
          <div>
            <div class="eyebrow" style="margin-bottom:4px;">HKO 9-DAY HIKING FORECAST</div>
            <h2 style="font-size:1.25rem;">今個週末啱唔啱行？香港天文台九天天氣預報</h2>
          </div>
          <span style="font-size:0.78rem;color:var(--ink-muted);">橘框標示週末 · 數據來源：香港天文台</span>
        </div>
        <div class="forecast-strip" id="hko-9day-strip">
          <div style="font-size:0.86rem;color:var(--ink-muted);">正在載入香港天文台九天天氣預報…</div>
        </div>
      </div>
    </div>
  </section>

  <section class="section" id="fitness-hub">
    <div class="container">
      <div class="home-fitness-box">
        <div class="home-fitness-head">
          <div>
            <div class="eyebrow" style="margin-bottom:4px;">HIKE · WALK · RUN FITNESS HUB</div>
            <h2 style="font-size:1.35rem;">行山 · 步行 · 跑步｜每週卡路里目標與激勵儀表板</h2>
          </div>
          <a class="btn btn-outline" href="./passport/" style="padding:8px 14px;font-size:0.84rem;">完整運動護照・10 款勳章・GPX 匯入 →</a>
        </div>

        <div class="home-fitness-grid">
          <div class="home-fitness-panel">
            <div class="goal-ring-wrap">
              <svg class="goal-ring-svg" viewBox="0 0 120 120" aria-hidden="true">
                <circle class="goal-ring-bg" cx="60" cy="60" r="50"/>
                <circle class="goal-ring-fg" id="home-goal-ring" cx="60" cy="60" r="50" stroke-dasharray="314.16" stroke-dashoffset="314.16"/>
                <text x="60" y="56" text-anchor="middle" font-family="JetBrains Mono, sans-serif" font-weight="700" font-size="20" fill="#173b2d" id="home-goal-pct">0%</text>
                <text x="60" y="74" text-anchor="middle" font-size="10" fill="#768079">本週達標</text>
              </svg>
              <div style="flex:1;min-width:170px;">
                <div style="font-size:0.82rem;color:var(--ink-muted);margin-bottom:4px;">每週目標消耗卡路里</div>
                <div style="font-family:var(--font-mono);font-size:1.3rem;font-weight:700;color:var(--pine);margin-bottom:8px;">
                  <span id="home-wk-kcal">0</span> <span style="font-size:0.86rem;color:var(--ink-muted);">/ <span id="home-goal-lbl">2,000</span> kcal</span>
                </div>
                <div class="weight-row" style="margin-bottom:10px;">
                  <label for="home-goal-input">自訂每週目標 (kcal)</label>
                  <input id="home-goal-input" type="number" min="300" max="20000" step="100" value="2000"/>
                </div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                  <button type="button" class="btn btn-pine" id="home-play-cel" style="padding:7px 12px;font-size:0.8rem;">${IC.play}<span>播放激勵動畫</span></button>
                  <span style="font-size:0.78rem;color:var(--ink-muted);" id="home-wk-summary">本週 0 步 · 連續 0 週</span>
                </div>
              </div>
            </div>
          </div>

          <div class="home-fitness-panel" id="fitness-start">
            <div class="mode-pills" role="group" aria-label="首頁運動模式切換">
              <button type="button" class="mode-pill home-mode-btn active" data-mode="hike">${IC.mountain}<span>行山</span></button>
              <button type="button" class="mode-pill home-mode-btn" data-mode="walk">${IC.walk}<span>步行</span></button>
              <button type="button" class="mode-pill home-mode-btn" data-mode="run">${IC.run}<span>跑步</span></button>
            </div>
            <button type="button" class="btn btn-primary" id="home-start-live" style="width:100%;margin:12px 0 14px;padding:11px 14px;font-size:0.9rem;">${IC.play}<span>開始即時運動（GPS 實時進度）</span></button>
            <div class="home-fit-inputs">
              <label>
                <span>距離 (km)</span>
                <input id="home-fit-dist" type="number" min="0.5" max="100" step="0.5" value="5"/>
              </label>
              <label>
                <span>爬升 (m)</span>
                <input id="home-fit-asc" type="number" min="0" max="3000" step="10" value="150"/>
              </label>
              <label>
                <span>體重 (kg)</span>
                <input id="home-fit-weight" type="number" min="35" max="160" step="1" value="65"/>
              </label>
            </div>
            <div class="fitness-preview-row" style="margin:10px 0 8px;">
              <div class="fitness-metric"><span>預計消耗卡路里</span><strong id="home-calc-kcal">-- kcal</strong></div>
              <div class="fitness-metric"><span>估算步數</span><strong id="home-calc-steps">-- 步</strong></div>
            </div>
            <div class="fitness-food-line" id="home-calc-food" style="margin-bottom:10px;">🍽 正在計算港式美食換算…</div>
            <button type="button" class="btn btn-pine" id="home-quick-log" style="width:100%;padding:10px 12px;font-size:0.85rem;">${IC.flag}<span>手動記錄並播動畫</span></button>
          </div>
        </div>

        <div class="live-workout-panel" id="home-live-panel" aria-live="polite">
          <div class="live-top-row">
            <span class="live-status-badge"><i class="live-pulse-dot" id="live-pulse-dot"></i><span id="live-mode-status">進行中：行山</span></span>
            <span class="live-gps-pill" id="live-gps-status">正在連線 GPS 衛星…</span>
          </div>
          <div class="live-milestone-banner" id="live-milestone-banner" role="status">
            <div>
              <strong id="live-milestone-title">🎉 達成階段性里程碑！</strong>
              <span id="live-milestone-sub">繼續保持節奏，你做得非常好！</span>
            </div>
            <span style="font-size:1.35rem;" aria-hidden="true">🏆</span>
          </div>
          <div class="live-timer" id="live-timer">00:00:00</div>
          <div class="live-metrics-grid">
            <div class="live-metric-cell"><span>已走距離</span><strong id="live-dist">0.00 km</strong></div>
            <div class="live-metric-cell"><span>已消耗卡路里</span><strong id="live-kcal">0 kcal</strong></div>
            <div class="live-metric-cell"><span>實時估算步數</span><strong id="live-steps">0 步</strong></div>
            <div class="live-metric-cell"><span>即時平均配速</span><strong id="live-pace">--:-- /km</strong></div>
          </div>
          <div class="live-progress-wrap">
            <div class="live-progress-head">
              <span>本週卡路里目標即時進度</span>
              <strong id="live-goal-text">0 / 2,000 kcal（0%）</strong>
            </div>
            <div class="live-progress-track">
              <div class="live-progress-fill" id="live-goal-bar"></div>
            </div>
            <div class="live-next-milestone" id="live-next-milestone">下一個階段慶祝：1.0 km 或 100 kcal</div>
          </div>
          <div class="live-controls">
            <button type="button" class="btn live-btn-pause" id="live-btn-pause">${IC.pause}<span>暫停</span></button>
            <button type="button" class="btn btn-primary" id="live-btn-finish">${IC.flag}<span>結束並播放激勵動畫</span></button>
          </div>
        </div>
      </div>
    </div>
  </section>

  <section class="section" id="matcher">
    <div class="container">
      <div class="section-head">
        <div>
          <div class="eyebrow">30-SECOND TRAIL MATCHER</div>
          <h2 class="section-title">30 秒「今日去邊行？」體能配對器</h2>
          <p class="section-desc">按一下你今日嘅時間、爬升接受度同想睇嘅風景，即時篩出最啱你嘅精選香港路線。</p>
        </div>
      </div>

      <div class="matcher-box" id="matcher-app">
        <div class="matcher-controls">
          <div class="matcher-group">
            <label>1. 預計行程時間</label>
            <div class="pill-row">
              <button type="button" class="pill-btn active" data-key="time" data-val="any">不限</button>
              <button type="button" class="pill-btn" data-key="time" data-val="short">≤ 2.5 小時</button>
              <button type="button" class="pill-btn" data-key="time" data-val="mid">2.5–4 小時</button>
              <button type="button" class="pill-btn" data-key="time" data-val="long">4 小時以上</button>
            </div>
          </div>

          <div class="matcher-group">
            <label>2. 爬升與梯級接受度</label>
            <div class="pill-row">
              <button type="button" class="pill-btn active" data-key="climb" data-val="any">不限</button>
              <button type="button" class="pill-btn" data-key="climb" data-val="easy">輕鬆平緩</button>
              <button type="button" class="pill-btn" data-key="climb" data-val="moderate">適中上落</button>
              <button type="button" class="pill-btn" data-key="climb" data-val="hard">挑戰高山大斜</button>
            </div>
          </div>

          <div class="matcher-group">
            <label>3. 最想睇咩風景</label>
            <div class="pill-row">
              <button type="button" class="pill-btn active" data-key="scenery" data-val="any">全部</button>
              <button type="button" class="pill-btn" data-key="scenery" data-val="sea">無敵海景</button>
              <button type="button" class="pill-btn" data-key="scenery" data-val="city">城市天際線</button>
              <button type="button" class="pill-btn" data-key="scenery" data-val="mountain">高山芒草</button>
              <button type="button" class="pill-btn" data-key="scenery" data-val="forest">水塘樹林</button>
            </div>
          </div>

          <div class="matcher-group">
            <label>4. 地區偏好</label>
            <div class="pill-row">
              <button type="button" class="pill-btn active" data-key="region" data-val="any">全港</button>
              <button type="button" class="pill-btn" data-key="region" data-val="hk">港島</button>
              <button type="button" class="pill-btn" data-key="region" data-val="kln">九龍新界中</button>
              <button type="button" class="pill-btn" data-key="region" data-val="sk">西貢</button>
              <button type="button" class="pill-btn" data-key="region" data-val="lantau">大嶼山</button>
              <button type="button" class="pill-btn" data-key="region" data-val="ntn">新界北</button>
              <button type="button" class="pill-btn" data-key="region" data-val="ntw">新界西</button>
            </div>
          </div>
        </div>

        <div class="matcher-results" id="matcher-results"></div>
      </div>
    </div>
  </section>

  <section class="section" id="skyline">
    <div class="container">
      ${elevationSkylineHtml(trails, './trail/')}
    </div>
  </section>

  <section class="section" id="trails">
    <div class="container">
      <div class="section-head">
        <div>
          <div class="eyebrow">CURATED HONG KONG TRAILS</div>
          <h2 class="section-title">精選香港遠足路線誌（共 ${trails.length} 條）</h2>
          <p class="section-desc">每條路線均附真實官方座標 3D 地形飛越、可拖動海拔剖面、實時出發模擬器與深度原創攻略。</p>
        </div>
        <a class="btn btn-outline" href="./trails/">瀏覽全部 ${trails.length} 條路線 →</a>
      </div>

      <div class="trail-grid">
        ${trails
          .slice(0, 9)
          .map(
            (t) => `
        <a class="trail-card" href="./trail/${t.slug}/">
          ${trailCoverHtml(t)}
          <div>
            <h3>${esc(t.displayTitle)}</h3>
            <p class="trail-route-sub">${esc(t.startTc)} → ${esc(t.finishTc)}</p>
          </div>
          <div class="mini-elev">${miniProfileSvg(t.profile)}</div>
          <p style="margin:0;font-size:0.87rem;color:var(--ink-soft);">${esc(t.tagline)}</p>
          <div class="card-stats">
            <div class="stat-cell"><strong>${t.officialLenKm}km</strong><span>長度</span></div>
            <div class="stat-cell"><strong>+${t.ascentM}m</strong><span>總爬升</span></div>
            <div class="stat-cell"><strong>${t.maxElevM}m</strong><span>最高點</span></div>
            <div class="stat-cell"><strong>${t.steepestPct}%</strong><span>最斜段</span></div>
          </div>
        </a>`
          )
          .join('')}
      </div>
    </div>
  </section>

  <section class="section">
    <div class="container">
      <div class="passport-banner">
        <div>
          <div class="eyebrow" style="color:#ffb99e;">INTERACTIVE TRAIL PASSPORT</div>
          <h2>香港山徑征服護照 · 點亮你的專屬山野版圖</h2>
          <p id="home-passport-count" data-total="${passportCatalog.length}">免登入・本機即時記錄 ${passportCatalog.length} 條官方山徑</p>
          <p style="margin-top:6px;font-size:0.9rem;">打卡麥理浩徑、衞奕信徑、港島徑、鳳凰徑及精選郊遊徑，自動換算累計爬升等同幾座 IFC，一鍵輸出 3000px 海報級 WhatsApp 戰績圖。</p>
        </div>
        <a class="btn btn-primary" href="./passport/">打開我的山徑護照 →</a>
      </div>
    </div>
  </section>

  <section class="section" id="guides">
    <div class="container">
      <div class="section-head">
        <div>
          <div class="eyebrow">FIELD NOTES & SAFETY</div>
          <h2 class="section-title">香港行山安全與科學專欄（共 ${GUIDES_EDITORIAL.length} 篇）</h2>
          <p class="section-desc">結合香港亞熱帶氣候、標距柱求救、四季穿搭與無痕山林的原創實用教學。</p>
        </div>
        <a class="btn btn-outline" href="./guides/">閱讀全部 ${GUIDES_EDITORIAL.length} 篇專欄 →</a>
      </div>

      <div class="guide-grid">
        ${GUIDES_EDITORIAL.slice(0, 4).map(
          (g) => `
        <a class="guide-card" href="./guide/${g.slug}/">
          <div class="card-top">
            <span class="badge badge-region">${esc(g.category)}</span>
            <span style="font-size:0.8rem;color:var(--ink-muted);">閱讀約 ${g.readMinutes} 分鐘</span>
          </div>
          <h3>${esc(g.title)}</h3>
          <p>${esc(g.summary)}</p>
          <span style="font-size:0.88rem;font-weight:700;color:var(--orange);margin-top:4px;">閱讀全文 →</span>
        </a>`
        ).join('')}
      </div>
    </div>
  </section>
  `,
  dataScripts: `<script>window.RIDGE_TRAILS = ${JSON.stringify(matcherPayload)};</script><script src="./assets/fitness.js?v=${ASSET_V}"></script>`,
});
writePage('index.html', homeHtml);

// 1b. Trails Directory Page (/trails/)
const trailsIndexHtml = layout({
  title: `香港 ${trails.length} 條精選行山路線總覽`,
  description: `按港島、九龍、西貢、大嶼山及新界篩選全港 ${trails.length} 條官方遠足路線，附真實海拔剖面、3D 飛越預覽與在途 EnRoute 即時交通連結。`,
  canonicalPath: '/trails/',
  activeNav: 'trail',
  depth: 1,
  body: `
  <div class="container">
    <nav class="breadcrumb"><a href="../">首頁</a><span>/</span><span>精選行山路線總覽</span></nav>
    <div class="section-head" style="margin-bottom:14px;">
      <div>
        <div class="eyebrow">COMPLETE TRAIL DIRECTORY</div>
        <h1 class="section-title" style="font-size:clamp(1.75rem,3.4vw,2.45rem);">香港 ${trails.length} 條精選行山路線誌</h1>
        <p class="section-desc">全部採用漁護署公開路徑與真實數碼高程模型採樣。按地區或難度即時篩選你的下一段山野行程。</p>
      </div>
    </div>

    <div style="margin-bottom:22px;">
      ${elevationSkylineHtml(trails, '../trail/')}
    </div>

    <div class="filter-bar" id="trails-filter">
      <div class="pill-row" role="group" aria-label="按地區篩選">
        <button type="button" class="pill-btn active" data-f="region" data-v="any">全港</button>
        <button type="button" class="pill-btn" data-f="region" data-v="hk">港島</button>
        <button type="button" class="pill-btn" data-f="region" data-v="kln">九龍新界中</button>
        <button type="button" class="pill-btn" data-f="region" data-v="sk">西貢</button>
        <button type="button" class="pill-btn" data-f="region" data-v="lantau">大嶼山</button>
        <button type="button" class="pill-btn" data-f="region" data-v="ntn">新界北</button>
        <button type="button" class="pill-btn" data-f="region" data-v="ntw">新界西</button>
      </div>
      <div class="pill-row" role="group" aria-label="按難度篩選">
        <button type="button" class="pill-btn active" data-f="climb" data-v="any">全部難度</button>
        <button type="button" class="pill-btn" data-f="climb" data-v="easy">輕鬆平緩</button>
        <button type="button" class="pill-btn" data-f="climb" data-v="moderate">適中上落</button>
        <button type="button" class="pill-btn" data-f="climb" data-v="hard">高山挑戰</button>
      </div>
      <span class="filter-count" id="trails-filter-count">顯示 ${trails.length} / ${trails.length} 條路線</span>
    </div>

    <div class="trail-grid" id="trails-directory-grid" style="margin-bottom:36px;">
      ${trails
        .map(
          (t) => `
      <a class="trail-card" href="../trail/${t.slug}/" data-region="${esc(t.regionKey)}" data-climb="${esc(t.climbLevel)}">
        ${trailCoverHtml(t)}
        <div>
          <h3>${esc(t.displayTitle)}</h3>
          <p class="trail-route-sub">${esc(t.startTc)} → ${esc(t.finishTc)}</p>
        </div>
        <div class="mini-elev">${miniProfileSvg(t.profile)}</div>
        <p style="margin:0;font-size:0.87rem;color:var(--ink-soft);">${esc(t.tagline)}</p>
        <div class="card-stats">
          <div class="stat-cell"><strong>${t.officialLenKm}km</strong><span>長度</span></div>
          <div class="stat-cell"><strong>+${t.ascentM}m</strong><span>總爬升</span></div>
          <div class="stat-cell"><strong>${t.maxElevM}m</strong><span>最高點</span></div>
          <div class="stat-cell"><strong>${t.steepestPct}%</strong><span>最斜段</span></div>
        </div>
      </a>`
        )
        .join('')}
    </div>
  </div>`,
  extraScripts: `<script>
  (function(){
    var root = document.getElementById('trails-filter');
    var grid = document.getElementById('trails-directory-grid');
    var counter = document.getElementById('trails-filter-count');
    if (!root || !grid) return;
    var st = { region: 'any', climb: 'any' };
    var cards = Array.prototype.slice.call(grid.querySelectorAll('.trail-card'));
    root.addEventListener('click', function(e){
      var btn = e.target.closest('.pill-btn');
      if (!btn) return;
      var f = btn.dataset.f;
      st[f] = btn.dataset.v;
      root.querySelectorAll('.pill-btn[data-f="'+f+'"]').forEach(function(b){ b.classList.toggle('active', b === btn); });
      var shown = 0;
      cards.forEach(function(c){
        var ok = (st.region === 'any' || c.dataset.region === st.region) && (st.climb === 'any' || c.dataset.climb === st.climb);
        c.style.display = ok ? '' : 'none';
        if (ok) shown++;
      });
      if (counter) counter.textContent = '顯示 ' + shown + ' / ' + cards.length + ' 條路線';
    });
  })();
  </script>`,
});
writePage('trails/index.html', trailsIndexHtml);

// 1c. Guides Directory Page (/guides/)
const guidesIndexHtml = layout({
  title: '香港行山安全、裝備與科學專欄總覽',
  description: `精選 ${GUIDES_EDITORIAL.length} 篇香港本地原創行山知識文章：帶水防中暑、四季穿搭、標距柱求救、雷暴應對、行山杖護膝、賞芒草紅葉月曆與無痕山林。`,
  canonicalPath: '/guides/',
  activeNav: 'guide',
  depth: 1,
  body: `
  <div class="container">
    <nav class="breadcrumb"><a href="../">首頁</a><span>/</span><span>行山安全與科學專欄</span></nav>
    <div class="section-head" style="margin-bottom:14px;">
      <div>
        <div class="eyebrow">HONG KONG HIKING KNOWLEDGE BASE</div>
        <h1 class="section-title" style="font-size:clamp(1.75rem,3.4vw,2.45rem);">香港行山安全與科學專欄（${GUIDES_EDITORIAL.length} 篇）</h1>
        <p class="section-desc">專為香港亞熱帶氣候與郊野公園實況撰寫的實用攻略，涵蓋新手裝備、天文台警告解讀、野生動物應對與四季賞景規劃。</p>
      </div>
    </div>

    <div class="guide-grid" style="margin-bottom:40px;">
      ${GUIDES_EDITORIAL.map(
        (g) => `
      <a class="guide-card" href="../guide/${g.slug}/">
        <div class="card-top">
          <span class="badge badge-region">${esc(g.category)}</span>
          <span style="font-size:0.8rem;color:var(--ink-muted);">閱讀約 ${g.readMinutes} 分鐘</span>
        </div>
        <h3>${esc(g.title)}</h3>
        <p>${esc(g.summary)}</p>
        <span style="font-size:0.88rem;font-weight:700;color:var(--orange);margin-top:4px;">閱讀全文 →</span>
      </a>`
      ).join('')}
    </div>
  </div>`,
});
writePage('guides/index.html', guidesIndexHtml);

// 2. Trail Detail Pages
function nearestHkoStation(t) {
  const s = `${t.slug} ${t.displayTitle} ${t.startTc}`;
  if (/龍脊|石澳|大浪灣|港島徑第八/.test(s)) return '筲箕灣';
  if (/孖崗|紫羅蘭|赤柱|大潭/.test(s)) return '赤柱';
  if (/柏架|鰂魚涌/.test(s)) return '筲箕灣';
  if (/太平山|盧吉|薄扶林|香港仔/.test(s)) return '香港公園';
  if (/獅子山|飛鵝山|慈雲山/.test(s)) return '黃大仙';
  if (/城門|針山|草山|金山/.test(s)) return '荃灣城門谷';
  if (/大帽山|荃錦/.test(s)) return '荃灣可觀';
  if (/馬鞍山|昂平/.test(s)) return '沙田';
  if (/八仙嶺|大美督|流水響|鶴藪|鹿頸|南涌|烏蛟騰|印洲塘/.test(s)) return '大美督';
  if (/大埔|松仔園/.test(s)) return '大埔';
  if (/千島湖|大欖|屯門|青山|菠蘿山/.test(s)) return '屯門';
  if (/元荃|元朗|大棠/.test(s)) return '元朗公園';
  if (/釣魚翁|清水灣/.test(s)) return '將軍澳';
  if (/西貢|東壩|萬宜|大浪|蚺蛇|麥理浩徑第[一二三]|橋咀|東平洲/.test(s)) return '西貢';
  if (/大嶼山|鳳凰|大東山|大澳|梅窩|東涌|昂坪|芝麻灣|愉景灣/.test(s)) return '赤鱲角';
  const byRegion = { hk: '黃竹坑', kln: '沙田', sk: '西貢', lantau: '赤鱲角', ntn: '大美督', ntw: '屯門' };
  return byRegion[t.regionKey] || '香港天文台';
}

function computeTrailRatings(t) {
  const effortScore = Math.min(5, Math.max(1, Math.round(t.officialLenKm / 3.2 + t.ascentM / 220)));
  const effortLbl = effortScore >= 5 ? '極高挑戰' : effortScore === 4 ? '中高強度' : effortScore === 3 ? '中等體能' : effortScore === 2 ? '輕鬆健行' : '入門休閒';

  const expScore = t.exposure === 'high' ? 5 : t.exposure === 'medium' ? 3 : 2;
  const expLbl = t.exposure === 'high' ? '高（全程多曝曬）' : t.exposure === 'medium' ? '中（樹蔭參半）' : '低（林蔭充足）';

  const gradeRaw = (t.steepestPct || 15) / 8 + (t.ascentM + t.descentM) / 500;
  const stepScore = Math.min(5, Math.max(1, Math.round(gradeRaw)));
  const stepLbl = stepScore >= 5 ? '陡峭長梯級' : stepScore === 4 ? '明顯上落坡' : stepScore === 3 ? '起伏適中' : stepScore === 2 ? '緩坡為主' : '平緩易走';

  const remote = /船|渡輪|無車路|偏遠|少撤退|無中途/.test(t.retreat || '') || t.regionKey === 'sk' || t.regionKey === 'lantau';
  const easyExit = /巴士|小巴|港鐵|公路|馬路|涼亭/.test(t.retreat || '');
  const exitScore = remote && !easyExit ? 2 : remote ? 3 : easyExit ? 5 : 4;
  const exitLbl = exitScore >= 5 ? '極佳（多處接駁）' : exitScore === 4 ? '良好（有中途出口）' : exitScore === 3 ? '一般（需預留腳程）' : '有限（偏遠需備足）';

  return [
    { key: 'effort', name: '體能負荷', score: effortScore, label: effortLbl, tone: effortScore >= 4 ? 'high' : 'mid' },
    { key: 'exposure', name: '曝曬風險', score: expScore, label: expLbl, tone: expScore >= 4 ? 'high' : 'mid' },
    { key: 'grade', name: '坡度與梯級', score: stepScore, label: stepLbl, tone: stepScore >= 4 ? 'high' : 'mid' },
    { key: 'exit', name: '撤退便利度', score: exitScore, label: exitLbl, tone: exitScore >= 4 ? 'good' : 'warn' },
  ];
}

const maplibreHead = `
  <link href="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css" rel="stylesheet"/>
  <script src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js"></script>
`;

for (const t of trails) {
  const hkoStation = nearestHkoStation(t);
  const ratings = computeTrailRatings(t);
  const trailPayload = {
    id: t.id,
    slug: t.slug,
    displayTitle: t.displayTitle,
    officialLenKm: t.officialLenKm,
    baseHours: t.baseHours,
    ascentM: t.ascentM,
    descentM: t.descentM,
    maxElevM: t.maxElevM,
    exposure: t.exposure,
    hkoStation,
    bbox: t.bbox,
    center: t.center,
    profile: t.profile,
  };

  const tocHtml = t.sections
    .map((s, idx) => `<li><a href="#sec-${idx + 1}">${idx + 1}. ${esc(s.heading)}</a></li>`)
    .join('');

  const sectionsHtml = t.sections
    .map(
      (s, idx) => `
    <h2 id="sec-${idx + 1}">${esc(s.heading)}</h2>
    ${s.body.map((p) => `<p>${esc(p)}</p>`).join('')}`
    )
    .join('');

  const otherTrails = trails
    .filter((x) => x.id !== t.id)
    .slice(0, 3)
    .map((x) => `<li><a href="../${x.slug}/">${esc(x.displayTitle)}（${x.officialLenKm}km · +${x.ascentM}m）</a></li>`)
    .join('');

  const html = layout({
    title: `${t.displayTitle} 3D 地形預覽、出發時間模擬與深度攻略`,
    description: `${t.displayTitle}（${t.startTc}至${t.finishTc}）：全長 ${t.officialLenKm} 公里、總爬升 ${t.ascentM} 米。附 3D 地形飛越、互動海拔剖面、天文台日落出發模擬器與原創交通攻略。`,
    canonicalPath: `/trail/${t.slug}/`,
    activeNav: 'trail',
    depth: 2,
    extraHead: maplibreHead,
    body: `
    <div class="container">
      <nav class="breadcrumb" aria-label="麵包屑導覽">
        <a href="../../">首頁</a><span>/</span>
        <a href="../../trails/">精選路線</a><span>/</span>
        <span>${esc(t.displayTitle)}</span>
      </nav>

      <div class="trail-hero-bar">
        <div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <span class="badge badge-region">${esc(t.regionTc)}</span>
            <span class="badge badge-orange">${esc(t.difficultyTc)}</span>
            <span class="badge badge-amber">${esc(t.typeTc)}</span>
          </div>
          <h1>${esc(t.displayTitle)}</h1>
          <p style="margin:0;color:var(--ink-soft);">${esc(t.subtitle)}</p>
        </div>
        <div class="trail-hero-actions">
          <button id="passport-checkin-btn" type="button" class="btn btn-primary">+ 打卡加入香港山徑護照</button>
          <button id="btn-print-brief" type="button" class="btn btn-outline"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg><span>列印 / 存 PDF 行程單</span></button>
          <button id="btn-trail-sticker" type="button" class="btn btn-outline">${IC.sticker}<span>透明軌跡貼紙 PNG</span></button>
        </div>
      </div>

      <div class="kpi-strip">
        <div class="kpi-card"><strong>${t.officialLenKm} km</strong><span>漁護署官方長度</span></div>
        <div class="kpi-card"><strong>+${t.ascentM} m</strong><span>累計爬升（DEM）</span></div>
        <div class="kpi-card"><strong>-${t.descentM} m</strong><span>累計下降（DEM）</span></div>
        <div class="kpi-card"><strong>${t.maxElevM} m</strong><span>路線最高點</span></div>
        <div class="kpi-card"><strong>${t.steepestPct}%</strong><span>最斜局部坡度（約 ${t.steepestAtKm}km）</span></div>
      </div>

      <div class="pro-ratings-card" aria-label="路線四維專業評估與分區氣象站">
        <div class="pro-ratings-head">
          <div class="pro-ratings-title">
            <span class="eyebrow" style="margin:0;">TECHNICAL FIELD RATING</span>
            <strong>四維路線專業拆解</strong>
          </div>
          <div class="station-wx-pill" id="trail-station-wx" data-station="${esc(hkoStation)}">
            <i class="weather-dot"></i>
            <span>${esc(hkoStation)}氣象站：載入中…</span>
          </div>
        </div>
        <div class="pro-ratings-grid">
          ${ratings
            .map(
              (r) => `
          <div class="pro-rating-item">
            <div class="pro-rating-top">
              <span>${r.name}</span>
              <strong>${r.label}</strong>
            </div>
            <div class="pro-rating-bar" aria-label="${r.name} ${r.score} / 5">
              ${[1, 2, 3, 4, 5].map((n) => `<i class="${n <= r.score ? `on ${r.tone}` : ''}"></i>`).join('')}
            </div>
          </div>`
            )
            .join('')}
        </div>
      </div>

      <div class="trail-closure-bar" id="trail-closure-bar" aria-live="polite">
        <span class="closure-dot"></span>
        <span>正在核對漁護署官方封閉山徑及設施公告…</span>
      </div>

      <section class="interactive-stage" aria-label="互動 3D 地形與出發模擬器">
        <div class="map-panel">
          <div class="map-toolbar">
            <div class="map-controls-left">
              <button type="button" class="tool-btn fly-btn" id="btn-fly">▶ 3D 飛越路線</button>
            </div>
            <div class="map-controls-right">
              <button type="button" class="tool-btn active" id="btn-view-3d">3D 地形</button>
              <button type="button" class="tool-btn" id="btn-view-2d">2D 等高線</button>
              <button type="button" class="tool-btn" id="btn-view-sat">衛星航拍</button>
            </div>
          </div>

          <div class="map-facility-bar" aria-label="漁護署官方郊野設施地圖圖層">
            <span class="fac-bar-label">官方設施圖層</span>
            <button type="button" class="fac-pill fac-water" id="btn-fac-water" aria-pressed="false">加水站 <b id="cnt-fac-water">--</b></button>
            <button type="button" class="fac-pill fac-toilet" id="btn-fac-toilets" aria-pressed="false">洗手間 <b id="cnt-fac-toilets">--</b></button>
            <button type="button" class="fac-pill fac-shelter" id="btn-fac-shelters" aria-pressed="false">避雨亭 <b id="cnt-fac-shelters">--</b></button>
          </div>

          <div class="map-wrap">
            <div id="trail-map"></div>
            <div class="map-hud" aria-live="polite">
              <div><span>目前位置</span><strong id="hud-dist">0.00 km</strong></div>
              <div><span>即時海拔</span><strong id="hud-elev">-- m</strong></div>
              <div><span>局部坡度</span><strong id="hud-grad">0%</strong></div>
            </div>
            <div class="landsd-credit">© 香港特別行政區政府地政總署版權所有 · 路徑：漁護署／CSDI</div>
          </div>

          <div class="profile-box">
            <div class="profile-head">
              <strong>互動海拔剖面圖（紅段為 ≥20% 陡坡）</strong>
              <span class="profile-hint">手指／滑鼠左右拖動，地圖標記即時連動</span>
            </div>
            <div class="profile-svg-wrap" id="elevation-profile"></div>
          </div>

          <div class="nav-pro-bar" aria-label="專業級離線 GPS 導航工具列">
            <div class="nav-pro-actions">
              <button type="button" class="nav-pro-btn primary" id="btn-gps-nav">▶ 啟動離線 GPS 導航</button>
              <button type="button" class="nav-pro-btn ready" id="btn-finish-workout">🏁 完成並播放激勵結算</button>
              <button type="button" class="nav-pro-btn" id="btn-offline-pack">⬇ 預載離線地形圖磚</button>
              <button type="button" class="nav-pro-btn" id="btn-wakelock">☀ 螢幕常亮</button>
              <button type="button" class="nav-pro-btn" id="btn-gpx-dl">⬇ 官方 GPX</button>
              <button type="button" class="nav-pro-btn" id="btn-export-rec-gpx">⬇ 匯出個人軌跡</button>
            </div>
            <div class="off-route-alert" id="off-route-alert" role="alert"></div>
            <div class="nav-telemetry">
              <div class="nav-tel-cell"><span>距離官方路線</span><strong id="tel-offtrail">-- m</strong></div>
              <div class="nav-tel-cell"><span>剩餘距離</span><strong id="tel-remaining">${t.officialLenKm} km</strong></div>
              <div class="nav-tel-cell"><span>已消耗卡路里</span><strong id="tel-kcal">0 kcal</strong></div>
              <div class="nav-tel-cell"><span>實時步數</span><strong id="tel-steps">0 步</strong></div>
            </div>
            <div class="offline-progress" id="offline-progress">出發前按「預載離線地形圖磚」即可將地政總署地圖及攻略存入裝置，山區無訊號仍可配合 GPS 定位、運動錄製及偏離路線警示（&gt;60m）。</div>
          </div>
        </div>

        <aside class="sim-panel" aria-label="幾點出發最啱實時模擬器">
          <h2>幾點出發最啱？</h2>
          <p class="sim-sub">自動對照今日香港天文台日落時間與氣溫，評估天黑風險與帶水量。</p>

          <div class="sim-field">
            <div class="sim-field-head"><label for="sim-start">預計起步時間</label><output id="out-start">09:30</output></div>
            <input id="sim-start" type="range" min="360" max="960" step="15" value="570"/>
          </div>

          <div class="sim-field">
            <div class="sim-field-head"><label>個人步速</label></div>
            <div class="pill-row">
              <button type="button" class="pill-btn pace-btn" data-mult="1.25">新手慢行</button>
              <button type="button" class="pill-btn pace-btn active" data-mult="1.0">一般行友</button>
              <button type="button" class="pill-btn pace-btn" data-mult="0.8">快腳操山</button>
            </div>
          </div>

          <div class="sim-field">
            <div class="sim-field-head"><label for="sim-rest">影相與休息總時間</label><output id="out-rest">30 分鐘</output></div>
            <input id="sim-rest" type="range" min="0" max="120" step="10" value="30"/>
          </div>

          <div class="sim-field">
            <div class="sim-field-head"><label for="sim-temp">氣溫（自動載入天文台）</label><output id="out-temp">22°C</output></div>
            <input id="sim-temp" type="range" min="8" max="36" step="1" value="22"/>
          </div>

          <div class="timeline-bar" aria-hidden="true">
            <div class="timeline-hike" id="tl-hike"></div>
            <div class="timeline-sunset" id="tl-sunset" title="今日日落"></div>
          </div>
          <div class="timeline-labels">
            <span>06:00</span>
            <span id="sim-sunset-label">今日日落 17:50</span>
            <span>21:00</span>
          </div>

          <div class="sim-status ok" id="sim-status" role="status"></div>

          <div class="sim-metrics">
            <div class="sim-metric"><strong id="sim-finish">--:--</strong><span>預計抵達終點</span></div>
            <div class="sim-metric"><strong id="sim-duration">--</strong><span>預計總需時</span></div>
            <div class="sim-metric"><strong id="sim-water">--</strong><span>建議最少飲水量</span></div>
            <div class="sim-metric"><strong>${t.exposure === 'high' ? '高（多無遮擋）' : t.exposure === 'medium' ? '中（樹蔭參半）' : '低（多樹蔭）'}</strong><span>路線暴曬程度</span></div>
          </div>

          <strong style="font-size:0.86rem;color:var(--pine);">動態裝備核對清單（紅底為重點建議）</strong>
          <ul class="gear-list" id="sim-gear"></ul>

          <div class="fitness-preview">
            <div class="mode-pills" role="group" aria-label="運動模式切換">
              <button type="button" class="mode-pill trail-mode-btn active" data-mode="hike">⛰ 行山</button>
              <button type="button" class="mode-pill trail-mode-btn" data-mode="walk">🚶 步行</button>
              <button type="button" class="mode-pill trail-mode-btn" data-mode="run">🏃 跑步</button>
            </div>
            <div class="fitness-preview-row">
              <div class="fitness-metric"><span>預計消耗卡路里</span><strong id="prev-kcal">-- kcal</strong></div>
              <div class="fitness-metric"><span>預計步數</span><strong id="prev-steps">-- 步</strong></div>
            </div>
            <div class="fitness-food-line" id="prev-food">🍽 正在計算港式美食換算…</div>
            <div class="weight-row">
              <label for="sim-weight">參考體重 (kg)</label>
              <input id="sim-weight" type="number" min="35" max="160" value="65"/>
            </div>
            <button type="button" class="btn btn-primary" id="btn-preview-celebrate" style="width:100%;padding:9px 14px;font-size:0.84rem;">▶ 預覽完賽激勵動畫</button>
          </div>

          <div class="checkin-box">
            <button type="button" class="btn btn-pine" id="btn-copy-checkin" style="width:100%;">複製 WhatsApp 報平安行程卡</button>
          </div>
        </aside>
      </section>

      <section class="editorial-layout">
        <article class="article-body">
          <h2>路線速查表與交通接駁</h2>
          <table class="info-table">
            <tbody>
              <tr><th style="width:120px;">起點交通</th><td>${esc(t.transport.start)}</td></tr>
              <tr><th>終點交通</th><td>${esc(t.transport.finish)}</td></tr>
              ${
                t.transport.enrouteRoutes?.some((r) => ENROUTE_MAP[r])
                  ? `<tr><th>即時到站預報</th><td><div class="enroute-links">${t.transport.enrouteRoutes
                      .filter((r) => ENROUTE_MAP[r])
                      .map((r) => {
                        const info = ENROUTE_MAP[r];
                        return `<a class="enroute-link" href="https://enroutehk.com/#/r/${info.path}" target="_blank" rel="noopener"><img class="enroute-ico" src="../../assets/enroute-icon.png" alt="在途 EnRoute" width="26" height="26"/><span class="enroute-txt"><strong>查 ${esc(info.label)} 即時到站</strong><span class="enroute-tag">在途 EnRoute ↗</span></span></a>`;
                      })
                      .join('')}</div></td></tr>`
                  : ''
              }
              <tr><th>補給與公廁</th><td>${esc(t.supply)}</td></tr>
              <tr><th>中途撤退點</th><td>${esc(t.retreat)}</td></tr>
            </tbody>
          </table>

          ${sectionsHtml}

          <h2>資料來源與更新說明</h2>
          <p>本頁路線幾何座標、起終點與官方長度資料取自香港特別行政區政府漁農自然護理署經 CSDI 空間數據共享平台發布之公開數據；地形底圖與衛星圖層由香港特別行政區政府地政總署開放地圖 API 提供；海拔剖面按公開數碼高程模型採樣計算，實際山徑或因工程、天氣或山泥傾瀉有所改動，出發前請留意漁護署及天文台最新公布。</p>
        </article>

        <aside class="editorial-sidebar">
          <div class="sidebar-card sidebar-toc-card">
            <h3>本文目錄</h3>
            <ul class="toc-list" id="editorial-toc">${tocHtml}</ul>
          </div>

          <div class="sidebar-card">
            <h3>路線三大亮點</h3>
            <ul class="toc-list">
              ${t.highlights.map((h) => `<li>• ${esc(h)}</li>`).join('')}
            </ul>
          </div>

          <div class="sidebar-card">
            <h3>其他精選路線</h3>
            <ul class="toc-list">${otherTrails}</ul>
          </div>
        </aside>
      </section>
    </div>
    `,
    extraScripts: `<script>window.RIDGE_TRAIL = ${JSON.stringify(trailPayload)};</script><script src="../../assets/fitness.js?v=${ASSET_V}"></script><script src="../../assets/trail.js?v=${ASSET_V}"></script>`,
  });

  writePage(`trail/${t.slug}/index.html`, html);
}

// 3. Knowledge Column Pages
for (const g of GUIDES_EDITORIAL) {
  const html = layout({
    title: g.title,
    description: g.summary,
    canonicalPath: `/guide/${g.slug}/`,
    activeNav: 'guide',
    depth: 2,
    body: `
    <div class="container">
      <nav class="breadcrumb"><a href="../../">首頁</a><span>/</span><a href="../../guides/">行山專欄</a><span>/</span><span>${esc(g.category)}</span></nav>
      <div class="editorial-layout" style="margin-top:10px;">
        <article class="article-body">
          <div style="display:flex;gap:8px;margin-bottom:10px;">
            <span class="badge badge-region">${esc(g.category)}</span>
            <span class="badge badge-amber">閱讀約 ${g.readMinutes} 分鐘</span>
          </div>
          <h1 style="font-size:clamp(1.6rem,3.2vw,2.2rem);margin-bottom:12px;">${esc(g.title)}</h1>
          <p style="color:var(--ink-soft);font-size:1.03rem;">${esc(g.summary)}</p>
          ${g.sections
            .map((s) => `<h2>${esc(s.heading)}</h2>${s.body.map((p) => `<p>${esc(p)}</p>`).join('')}`)
            .join('')}
        </article>
        <aside>
          <div class="sidebar-card">
            <h3>相關互動路線</h3>
            <ul class="toc-list">
              ${trails.slice(0, 6).map((t) => `<li><a href="../../trail/${t.slug}/">${esc(t.displayTitle)}（${t.officialLenKm}km）</a></li>`).join('')}
            </ul>
          </div>
          <div class="sidebar-card">
            <h3>安全免責提示</h3>
            <p style="margin:0;font-size:0.86rem;color:var(--ink-soft);">本專欄內容為一般戶外知識分享，並非醫療建議；郊遊前請評估個人健康狀況及當日天文台警告。</p>
          </div>
        </aside>
      </div>
    </div>`,
  });
  writePage(`guide/${g.slug}/index.html`, html);
}

// 4. Passport Page
const passportHtml = layout({
  title: '香港山徑征服護照',
  description: '免登入記錄你行過的麥理浩徑、衞奕信徑、港島徑、鳳凰徑及精選郊遊徑，點亮香港山野版圖並生成 3000px 高清海報級戰績分享圖。',
  canonicalPath: '/passport/',
  activeNav: 'passport',
  depth: 1,
  body: `
  <div class="container">
    <nav class="breadcrumb"><a href="../">首頁</a><span>/</span><span>香港山徑征服護照</span></nav>
    <div class="section-head" style="margin-bottom:10px;">
      <div>
        <div class="eyebrow">HONG KONG TRAIL CONQUEST PASSPORT</div>
        <h1 class="section-title" style="font-size:clamp(1.75rem,3.4vw,2.45rem);">香港山徑征服護照</h1>
        <p class="section-desc">勾選你已完成的香港四大長徑（40 段）及精選郊遊徑，即時點亮山野版圖並輸出高清海報戰績卡。所有紀錄僅存於你的裝置，免註冊、零私隱風險。</p>
      </div>
      <div class="passport-hero-actions">
        <button type="button" class="btn btn-primary" id="btn-make-poster">${IC.download}<span>生成 3000px 高清戰績海報</span></button>
        <button type="button" class="btn btn-outline" id="btn-make-sticker">${IC.sticker}<span>下載透明貼紙 PNG</span></button>
        <button type="button" class="btn btn-wa" id="btn-share-wa">${IC.share}<span>分享至 WhatsApp</span></button>
        <button type="button" class="btn btn-danger-outline" id="btn-reset-passport">${IC.reset}<span>重置紀錄</span></button>
      </div>
    </div>

    <div class="passport-hero">
      <div class="passport-stats-card">
        <span class="passport-rank" id="p-rank">山野初哥</span>
        <h2 style="color:#fff;font-size:1.55rem;">我的香港山野累計戰績</h2>
        <div class="passport-kpi-grid">
          <div class="passport-kpi"><strong id="p-count">0 / ${passportCatalog.length}</strong><span>已征服官方路段</span></div>
          <div class="passport-kpi"><strong id="p-km">0.0 km</strong><span>累計總里程</span></div>
          <div class="passport-kpi"><strong id="p-ascent">+0 m</strong><span>累計總爬升</span></div>
          <div class="passport-kpi"><strong id="p-equiv">≈ 0.0 座 IFC</strong><span id="p-equiv-sub">相當於 0.0 座大帽山</span></div>
        </div>
        <div class="four-trails-wrap" id="four-trails-bars" aria-label="香港四大遠足徑進度"></div>
        <p style="margin:0;font-size:0.84rem;color:#b2cfc0;">提示：點擊下方任何路段即可即時點亮右側香港版圖。</p>
      </div>

      <div class="passport-map-card">
        <div class="pmap-head">
          <div>
            <strong style="font-size:0.95rem;color:#fff;display:block;">香港 ${passportCatalog.length} 條山徑亮燈版圖</strong>
            <span class="pmap-sub" id="pmap-sub">點按地圖上的路徑即可預覽或打卡</span>
          </div>
          <button type="button" class="pmap-preview-btn" id="btn-pmap-preview" aria-pressed="false">預覽全港亮燈</button>
        </div>
        <canvas id="passport-map-canvas" width="960" height="660" aria-label="香港山徑征服亮燈地圖"></canvas>
        <div class="pmap-hud" id="pmap-hud" hidden>
          <div class="pmap-hud-info">
            <strong id="pmap-hud-title"></strong>
            <span id="pmap-hud-meta"></span>
          </div>
          <button type="button" class="pmap-hud-btn" id="pmap-hud-toggle">一鍵打卡</button>
        </div>
        <div class="pmap-legend" aria-label="山徑色彩圖例">
          <span><i style="background:#34d399"></i>麥理浩</span>
          <span><i style="background:#38bdf8"></i>衞奕信</span>
          <span><i style="background:#fbbf24"></i>港島</span>
          <span><i style="background:#fb7185"></i>鳳凰</span>
          <span><i style="background:#ff7846"></i>精選</span>
        </div>
      </div>
    </div>

    <div class="passport-groups" id="passport-groups"></div>

    <div class="fitness-dash-grid" style="margin-top:26px;">
      <div class="fitness-card">
        <div class="eyebrow" style="margin-bottom:6px;">WEEKLY CALORIE GOAL</div>
        <h2 style="font-size:1.25rem;margin-bottom:12px;">每週目標消耗卡路里與運動總戰績</h2>
        <div class="goal-ring-wrap">
          <svg class="goal-ring-svg" viewBox="0 0 132 132" aria-label="每週卡路里達標環">
            <circle class="goal-ring-bg" cx="66" cy="66" r="54"/>
            <circle class="goal-ring-fg" id="goal-ring-fg" cx="66" cy="66" r="54" stroke-dasharray="339.3" stroke-dashoffset="339.3"/>
            <text x="66" y="72" text-anchor="middle" font-family="JetBrains Mono, monospace" font-weight="700" font-size="24" fill="#173b2d" id="goal-ring-pct">0%</text>
          </svg>
          <div style="flex:1;min-width:200px;display:flex;flex-direction:column;gap:8px;">
            <div id="goal-ring-sub" style="font-size:0.9rem;font-weight:700;color:var(--pine);">本週尚未開始燃燒卡路里</div>
            <div class="fitness-food-line" id="fit-food-equiv">🍽 累計能量</div>
            <div style="display:flex;flex-wrap:wrap;gap:10px;font-size:0.82rem;color:var(--ink-muted);">
              <label>每週目標 (kcal)：<input id="goal-kcal-input" type="number" min="300" max="20000" step="100" value="2000" style="width:76px;padding:4px 6px;border-radius:8px;border:1px solid var(--border-strong);font-family:var(--font-mono);"/></label>
              <label>體重 (kg)：<input id="pass-weight-input" type="number" min="35" max="160" value="65" style="width:58px;padding:4px 6px;border-radius:8px;border:1px solid var(--border-strong);font-family:var(--font-mono);"/></label>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:4px;">
              <button type="button" class="btn btn-primary" id="btn-play-celebrate" style="padding:8px 14px;font-size:0.84rem;">▶ 播放激勵戰績動畫</button>
            </div>
          </div>
        </div>
        <div class="passport-stats" style="margin-top:16px;">
          <div class="pstat"><span>累計消耗卡路里</span><strong id="fit-tot-kcal">0 kcal</strong></div>
          <div class="pstat"><span>累計估算步數</span><strong id="fit-tot-steps">0 步</strong></div>
          <div class="pstat"><span>連續運動週數</span><strong id="fit-streak">0 週</strong></div>
        </div>
      </div>

      <div class="fitness-card">
        <div class="eyebrow" style="margin-bottom:6px;">QUICK LOG · HIKE / WALK / RUN</div>
        <h2 style="font-size:1.18rem;margin-bottom:6px;">快速記錄行山、步行或跑步</h2>
        <p style="font-size:0.82rem;color:var(--ink-muted);margin:0;">唔止行山——日常海濱步行、晨跑或郊野越野跑都可一鍵計步數與卡路里並觸發慶祝動畫。</p>
        <form id="quick-log-form" class="quick-log-form">
          <select id="ql-mode" aria-label="運動類型">
            <option value="hike">⛰ 行山（Hiking）</option>
            <option value="walk">🚶 步行（Walking）</option>
            <option value="run">🏃 跑步（Running）</option>
          </select>
          <input id="ql-title" type="text" placeholder="活動名稱（例：海濱晨跑）"/>
          <input id="ql-km" type="number" step="0.1" min="0.1" max="200" placeholder="距離 (km)" required/>
          <input id="ql-asc" type="number" step="10" min="0" max="5000" placeholder="爬升 (m，平路填 0)" value="0"/>
          <button type="submit" class="btn btn-pine" style="grid-column:1/-1;padding:9px 14px;font-size:0.86rem;">✓ 存入運動紀錄並播放慶祝動畫</button>
        </form>
      </div>
    </div>

    <div class="fitness-card" style="margin-bottom:24px;">
      <div class="heatmap-head">
        <div>
          <div class="eyebrow" style="margin-bottom:4px;">12-WEEK ACTIVITY HEATMAP</div>
          <h2 style="font-size:1.2rem;margin:0;">近 12 週運動日曆熱力圖</h2>
        </div>
        <span class="heatmap-summary" id="heatmap-summary">近 12 週活躍 0 日</span>
      </div>
      <div class="heatmap-scroll">
        <div class="heatmap-grid" id="workout-heatmap" aria-label="近 12 週運動日曆熱力圖"></div>
      </div>
      <div class="heatmap-legend">
        <span>每格代表一日（按消耗卡路里深淺著色）</span>
        <span class="heatmap-scale">少 <i class="hm-lv0"></i><i class="hm-lv1"></i><i class="hm-lv2"></i><i class="hm-lv3"></i><i class="hm-lv4"></i> 多</span>
      </div>
    </div>

    <div class="fitness-card" style="margin-bottom:24px;">
      <div class="eyebrow" style="margin-bottom:4px;">HONG KONG ACHIEVEMENTS</div>
      <h2 style="font-size:1.2rem;">香港山野成就勳章牆（10 款）</h2>
      <div class="badge-wall" id="badge-wall"></div>
    </div>

    <div class="io-grid" style="margin-bottom:26px;">
      <div class="fitness-card">
        <div class="eyebrow" style="margin-bottom:4px;">GPX &amp; BACKUP IMPORT / EXPORT</div>
        <h2 style="font-size:1.15rem;margin-bottom:8px;">專業匯入 / 匯出中心</h2>
        <p style="font-size:0.82rem;color:var(--ink-muted);margin-bottom:10px;">支援匯入 Garmin、Apple Watch、Strava 或 Hikingbook 嘅 <code>.gpx</code> 檔（自動分析步數／卡路里並比對官方山徑亮燈），亦可一鍵 JSON 備份換機。</p>
        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:10px;">
          <select id="gpx-import-mode" style="padding:7px 10px;border-radius:10px;border:1px solid var(--border-strong);font-size:0.82rem;">
            <option value="hike">GPX 類型：⛰ 行山</option>
            <option value="walk">GPX 類型：🚶 步行</option>
            <option value="run">GPX 類型：🏃 跑步</option>
          </select>
          <label class="btn btn-primary" style="padding:8px 13px;font-size:0.82rem;cursor:pointer;">
            ⬆ 匯入 GPX 軌跡檔
            <input id="gpx-import-input" type="file" accept=".gpx,application/gpx+xml,text/xml" hidden/>
          </label>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          <button type="button" class="btn btn-ghost" id="btn-export-json" style="padding:8px 13px;font-size:0.82rem;">⬇ 匯出完整 JSON 備份</button>
          <label class="btn btn-ghost" style="padding:8px 13px;font-size:0.82rem;cursor:pointer;">
            ⬆ 匯入 JSON 備份
            <input id="json-import-input" type="file" accept=".json,application/json" hidden/>
          </label>
        </div>
        <div id="io-status-msg" style="font-size:0.8rem;color:var(--pine);margin-top:8px;"></div>
      </div>

      <div class="fitness-card">
        <div class="eyebrow" style="margin-bottom:4px;">RECENT WORKOUTS</div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
          <h2 style="font-size:1.15rem;margin:0;">最近運動紀錄（行山 / 步行 / 跑步）</h2>
          <button type="button" class="btn btn-danger-outline" id="btn-clear-workouts" hidden style="padding:5px 11px;font-size:0.76rem;white-space:nowrap;">一鍵清除全部</button>
        </div>
        <div class="workout-log-list" id="workout-log-list"></div>
      </div>
    </div>

    <div class="restore-box">
      <div style="flex:1;min-width:240px;">
        <h3 style="font-size:1.05rem;margin-bottom:4px;">換機免登入還原碼</h3>
        <p style="margin:0;font-size:0.84rem;color:var(--ink-soft);">把以下還原碼複製備份，喺新手機貼上即可還原全部打卡紀錄。</p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;flex:1.4;min-width:260px;">
        <input class="restore-input" id="restore-code-out" type="text" readonly aria-label="目前還原碼"/>
        <button type="button" class="btn btn-outline" id="btn-copy-code">複製還原碼</button>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;flex:1.4;min-width:260px;">
        <input class="restore-input" id="restore-code-in" type="text" placeholder="貼上 RIDGE-... 還原碼" aria-label="輸入還原碼"/>
        <button type="button" class="btn btn-pine" id="btn-import-code">還原紀錄</button>
      </div>
    </div>
  </div>

  <div class="modal-backdrop" id="poster-modal" role="dialog" aria-modal="true" aria-label="高清戰績海報預覽">
    <div class="modal-card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
        <h3 style="font-size:1.15rem;margin:0;">你的 3000×3750px 高清戰績海報</h3>
        <button type="button" class="tool-btn" id="poster-close-btn" style="white-space:nowrap;flex-shrink:0;">關閉</button>
      </div>
      <img id="poster-preview-img" class="poster-preview" alt="香港山徑征服護照高清戰績海報"/>
      <div style="display:flex;flex-direction:column;gap:10px;">
        <a id="poster-download-link" class="btn btn-primary" style="width:100%;justify-content:center;" download="ridgehk-passport.png">下載高清 PNG</a>
        <button type="button" class="btn btn-wa" id="poster-whatsapp-btn" style="width:100%;justify-content:center;">分享高清圖至 WhatsApp</button>
      </div>
    </div>
  </div>
  `,
  extraScripts: `<script>window.RIDGE_PASSPORT = ${JSON.stringify(passportCatalog)};</script><script src="../assets/fitness.js?v=${ASSET_V}"></script><script src="../assets/passport.js?v=${ASSET_V}"></script>`,
});
writePage('passport/index.html', passportHtml);

// 4b. AI Mountain Companion Page (/buddy/)
const buddyTrailsData = trails.map((t) => {
  const prof = t.profile || [];
  const step = Math.max(1, Math.floor(prof.length / 40));
  const compactProf = [];
  for (let i = 0; i < prof.length; i += step) compactProf.push([Number(prof[i].d.toFixed(2)), Math.round(prof[i].e)]);
  if (prof.length && compactProf[compactProf.length - 1][0] !== Number(prof[prof.length - 1].d.toFixed(2))) {
    compactProf.push([Number(prof[prof.length - 1].d.toFixed(2)), Math.round(prof[prof.length - 1].e)]);
  }
  const firstRouteKey = (t.transport?.enrouteRoutes || [])[0];
  const transit = firstRouteKey && ENROUTE_MAP[firstRouteKey] ? ENROUTE_MAP[firstRouteKey] : null;
  const lat = Number((t.center ? t.center[1] : (prof[0]?.lat ?? 22.32)).toFixed(4));
  const lon = Number((t.center ? t.center[0] : (prof[0]?.lon ?? 114.17)).toFixed(4));
  return {
    slug: t.slug,
    title: t.displayTitle,
    region: t.regionTc,
    startTc: t.startTc,
    finishTc: t.finishTc,
    km: Number((t.officialLenKm || t.computedLenKm || 0).toFixed(1)),
    ascentM: Math.round(t.ascentM || 0),
    maxElevM: Math.round(t.maxElevM || 0),
    lat,
    lon,
    profile: compactProf,
    transit,
  };
});

const buddyHtml = layout({
  title: '極簡山野旅人 · AI 行山育成夥伴',
  description: '山脊誌 RidgeHK 獨立本機育成頁面：觀察你的極簡山野旅人實時查詢香港天文台天氣、漁護署封路公告及香港政府／在途實時交通班次，沿真實海拔剖面行遍全港 30 條官方山徑，並只由你真實消耗的卡路里回復能量。',
  pathUrl: '/buddy/',
  depth: 1,
  activeNav: 'buddy',
  body: `
  <div class="container section">
    <div class="eyebrow">AI MOUNTAIN COMPANION · LOCAL-FIRST</div>
    <h1 class="section-title" style="margin-bottom:8px;">極簡山野旅人 · 實時香港行山育成</h1>
    <p style="color:var(--ink-muted);max-width:68ch;margin-bottom:20px;">
      旅人每次出發前都會<strong>真實連線查詢香港天文台即時天氣、漁護署封閉山徑公告及香港交通實時班次（在途 EnRoute）</strong>，按真實地形海拔剖面行進並紀錄於本機（與你的 53 條個人打卡完全分隔）。每次行程會消耗旅人體力，<strong>只能透過你真實行山／步行／跑步消耗嘅卡路里（1 kcal＝1 能量）</strong>幫旅人回復能量及升級裝備。
    </p>

    <div class="buddy-profile-bar">
      <div class="buddy-id-wrap">
        <span class="buddy-lv" id="buddy-level-badge">Lv.1 · 山野見習旅人</span>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <h2 id="buddy-name-display" style="margin:0;font-size:1.35rem;color:#fff;">阿動</h2>
          <button type="button" class="buddy-mini-btn" id="btn-buddy-rename">改名</button>
          <button type="button" class="buddy-mini-btn danger" id="btn-buddy-reset">重置旅人</button>
        </div>
        <div class="buddy-home-row">
          <label for="buddy-home-select" style="font-size:0.75rem;color:#b7d3c4;">家的位置：</label>
          <select id="buddy-home-select" class="buddy-home-select" aria-label="選擇阿動家的位置"></select>
        </div>
        <span class="buddy-state-pill" id="buddy-state-pill">準備中…</span>
      </div>
      <div class="buddy-stats-row">
        <div class="buddy-stat buddy-stat-energy">
          <span>可用能量（1 kcal＝1 能量）</span>
          <strong id="buddy-energy-val">100 能量</strong>
          <button type="button" class="buddy-kcal-btn" id="btn-buddy-convert-kcal">⚡ 以卡路里換能量</button>
        </div>
        <div class="buddy-stat">
          <span>阿動體重</span>
          <strong id="buddy-weight-val">65.0 kg</strong>
          <small id="buddy-weight-tag" class="buddy-weight-tag">精實山野體格</small>
        </div>
        <div class="buddy-stat"><span>旅人已完成</span><strong id="buddy-done-count">0 次</strong></div>
        <div class="buddy-stat"><span>旅人累計里程</span><strong id="buddy-total-km">0.0 km</strong></div>
      </div>
    </div>

    <div class="buddy-stage-card">
      <div class="buddy-stage-head">
        <div class="buddy-controls-left">
          <select id="buddy-trail-select" class="buddy-select" aria-label="選擇旅人目標山徑"></select>
          <button type="button" class="btn btn-primary" id="btn-buddy-depart" style="padding:8px 15px;font-size:0.84rem;white-space:nowrap;">▶ 自動揀山並出發</button>
        </div>
        <div class="buddy-speed-group" role="group" aria-label="播放速度">
          <button type="button" class="buddy-spd-btn active" data-buddy-speed="1">1× 實時</button>
          <button type="button" class="buddy-spd-btn" data-buddy-speed="8">8× 快播</button>
          <button type="button" class="buddy-spd-btn" data-buddy-speed="30">30× 縮時</button>
        </div>
      </div>

      <canvas id="buddy-stage-canvas" width="960" height="480" aria-label="極簡山野旅人實時海拔剖面行山動畫"></canvas>

      <div class="buddy-progress-track"><i id="buddy-progress-fill" style="width:0%"></i></div>

      <div class="buddy-hud-grid">
        <div class="bhud-cell"><span>目前山徑</span><strong id="buddy-hud-trail">待機中</strong></div>
        <div class="bhud-cell"><span>已行距離</span><strong id="buddy-hud-dist">0.00 km</strong></div>
        <div class="bhud-cell"><span>實時海拔</span><strong id="buddy-hud-elev">0 m</strong></div>
        <div class="bhud-cell"><span>即時坡度</span><strong id="buddy-hud-slope">0.0%</strong></div>
        <div class="bhud-cell"><span>完成進度</span><strong id="buddy-hud-pct">0%</strong></div>
      </div>
    </div>

    <div class="buddy-monitor-card" id="buddy-monitor" aria-live="polite">
      <div class="mon-topbar">
        <div class="mon-dots"><i></i><i></i><i></i></div>
        <div class="mon-url" id="buddy-monitor-url">https://data.weather.gov.hk/</div>
        <span class="mon-badge" id="buddy-monitor-badge">旅人實時查詢終端</span>
      </div>
      <div class="mon-body" id="buddy-monitor-body">
        <div class="mon-scan-row"><span class="mon-pulse"></span><span>按上方「自動揀山並出發」，即可實時觀察旅人連線天文台查天氣、核對漁護署封路、上在途查實時班次！</span></div>
      </div>
    </div>

    <div class="buddy-lower-grid">
      <div class="fitness-card">
        <div class="eyebrow" style="margin-bottom:4px;">LIVE TIMELINE</div>
        <h2 style="font-size:1.18rem;margin-bottom:10px;">旅人一舉一動時間軸（本機紀錄）</h2>
        <div class="buddy-logs" id="buddy-logs"></div>
      </div>

      <div style="display:flex;flex-direction:column;gap:18px;">
        <div class="fitness-card">
          <div class="eyebrow" style="margin-bottom:4px;">CALORIE-POWERED GEAR</div>
          <h2 style="font-size:1.18rem;margin-bottom:4px;">裝備育成室（由你燃燒卡路里解鎖）</h2>
          <p style="font-size:0.8rem;color:var(--ink-muted);margin:0 0 12px;">你喺首頁或路線頁進行真實行山／步行／跑步消耗嘅卡路里（1 kcal＝1 能量），可直接幫旅人補能同升級裝備並即時顯示喺畫面角色身上。<a href="../#fitness-start" style="font-weight:700;text-decoration:underline;">立即去運動補能 →</a></p>
          <div class="buddy-gear-grid" id="buddy-gear-grid"></div>
        </div>

        <div class="fitness-card">
          <div class="eyebrow" style="margin-bottom:4px;">POSTCARDS</div>
          <h2 style="font-size:1.18rem;margin-bottom:10px;">旅人帶返嘅香港山野明信片</h2>
          <div class="buddy-postcards" id="buddy-postcards"></div>
        </div>
      </div>
    </div>
  </div>
  `,
  extraScripts: `<script>window.RIDGE_BUDDY_TRAILS = ${JSON.stringify(buddyTrailsData)};</script><script src="../assets/fitness.js?v=${ASSET_V}"></script><script src="../assets/buddy.js?v=${ASSET_V}"></script>`,
});
writePage('buddy/index.html', buddyHtml);

// 5. Essential AdSense Trust Pages (About / Sources / Disclaimer / Privacy)
const staticPages = [
  {
    dir: 'about',
    title: '關於山脊誌 RidgeHK',
    nav: 'about',
    body: `
      <h1>關於山脊誌 RidgeHK</h1>
      <p><strong>山脊誌（RidgeHK）</strong>是一個由香港獨立開發者設計及維護的免費香港遠足數據互動誌。建立本站的初衷很簡單：不少行山資訊分散在不同平台，新手往往只見到風景照片，卻未必清楚實際爬升坡度、暴曬程度，或者幾點起步才不會摸黑落山。</p>
      <h2>我們的內容原則</h2>
      <ul>
        <li><strong>以公開官方數據為本</strong>：路線座標、長度與官方分類取自漁農自然護理署經 CSDI 空間數據共享平台發布之公開數據；底圖取自地政總署開放地圖 API；即時天氣與日出日落時間取自香港天文台開放數據。</li>
        <li><strong>原創編寫與人工審校</strong>：每條精選路線的文字攻略均圍繞交通接駁、分段坡度、補給與撤退策略獨立撰寫，不抄襲其他網站或媒體文章。</li>
        <li><strong>完全免費、無須登入</strong>：所有互動工具（3D 地形預覽、出發時間模擬器、香港山徑征服護照）均免費開放使用，個人打卡紀錄僅儲存在用戶自己的瀏覽器內。</li>
      </ul>
      <h2>聯絡與勘誤</h2>
      <p>香港郊野山徑路況、巴士班次或設施可能隨季節與工程變更。如發現路線資料、交通連結或海拔資訊需要更新，歡迎電郵至 <a href="mailto:bc.braydencheung@gmail.com">bc.braydencheung@gmail.com</a> 或前往<a href="../contact/">聯絡我們</a>頁面反映，我們會盡快核實修訂。</p>
    `,
  },
  {
    dir: 'sources',
    title: '官方數據來源與知識產權鳴謝',
    nav: '',
    body: `
      <h1>官方數據來源與鳴謝</h1>
      <p>山脊誌 RidgeHK 嚴格遵守各公開數據提供機構的授權條款。本站使用的免費公開資料來源如下：</p>
      <ul>
        <li><strong>郊野公園遠足徑、標距柱、封路公告及設施數據</strong>：資料由香港特別行政區政府漁農自然護理署提供，並透過空間數據共享平台入門網站（CSDI Portal）取得（包括 168 條官方遠足徑、1,078 支標距柱、即時封閉山徑／設施公告，以及全港 37 個加水站、167 個公廁與 293 個避雨亭座標）。相關知識產權屬香港特別行政區政府所有。</li>
        <li><strong>香港地形圖、航拍衛星圖及中文地名圖層</strong>：採用香港特別行政區政府地政總署開放地圖 API（<code>mapapi.hkmapservice.gov.hk</code>）。地圖底圖版權屬香港特別行政區政府地政總署所有。</li>
        <li><strong>即時天氣、警告及日出日落時間</strong>：採用香港特別行政區政府香港天文台開放數據 API（<code>data.weather.gov.hk</code>），相關知識產權屬香港特別行政區政府所有。</li>
        <li><strong>3D 地形與海拔高程採樣</strong>：採用 AWS Open Data Terrain Tiles（Terrarium 格式開放高程瓦片）進行路線海拔剖面及三維地形渲染。</li>
      </ul>
      ${
        verifyStatus
          ? `
      <h2>每日自動數據核對狀態</h2>
      <p>本站透過自動化排程每日核對所有官方開放接口的連線與漁護署路線指紋（最近一次核對：<strong>${esc(verifyStatus.checkedDateHkt)}</strong> · 狀態：<strong>${verifyStatus.allOk ? '全部官方來源正常' : '部分來源待覆核'}</strong>）。</p>
      <div class="verify-table-wrap">
        <table class="info-table">
          <thead><tr><th>官方數據來源</th><th>狀態</th><th>核對詳情</th></tr></thead>
          <tbody>
            ${verifyStatus.sources
              .map(
                (s) => `<tr>
              <td><strong>${esc(s.name)}</strong></td>
              <td><span class="verify-pill ${s.ok ? 'ok' : 'fail'}">${s.ok ? '正常' : '異常'} · ${s.status || 'ERR'}</span></td>
              <td>${esc(s.detail)}</td>
            </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>`
          : ''
      }
    `,
  },
  {
    dir: 'disclaimer',
    title: '行山安全免責聲明',
    nav: '',
    body: `
      <h1>行山安全免責聲明</h1>
      <p>山脊誌 RidgeHK 提供的路線攻略、3D 地形預覽、海拔剖面、步程估算、飲水量建議及裝備清單均僅作一般郊遊規劃參考之用，不能取代專業領隊指導、官方現場指示或個人實地判斷。</p>
      <ul>
        <li>郊野環境瞬息萬變，出發前請務必查閱香港天文台最新天氣警告（包括雷暴、暴雨、山泥傾瀉、酷熱及熱帶氣旋警告）及漁護署郊野公園封路公告。</li>
        <li>海拔剖面與坡度數據按數碼高程模型估算，與實地局部石級或崖壁可能存在誤差；步程模擬器亦無法準確預測個別人士的體能與傷患風險。</li>
        <li>遠足者須自行承擔行程風險，量力而為、結伴同行，遇緊急情況請致電 999 並提供最近之漁護署標距柱編號。</li>
      </ul>
    `,
  },
  {
    dir: 'privacy',
    title: '私隱政策',
    nav: '',
    body: `
      <h1>私隱政策</h1>
      <p>山脊誌 RidgeHK（<code>https://ridgehk.org</code>，下稱「本站」）重視並尊重所有訪客的個人私隱。本站為完全免費的香港遠足數據與攻略網站，無須註冊帳戶或提供姓名、電話等個人身份資料即可使用全部功能。本政策說明本站如何處理資料、本地儲存及第三方服務。</p>
      <h2>1. 本機儲存（localStorage）與免登入設計</h2>
      <p>「香港山徑征服護照」的路線打卡、運動紀錄（行山／步行／跑步）、自訂體重、每週卡路里目標及深淺色主題偏好，均<strong>僅儲存於你本人裝置的瀏覽器 <code>localStorage</code> 內</strong>，不會上傳至本站伺服器。你可隨時於護照頁面按「重置紀錄」、透過瀏覽器設定清除網站資料，或使用 JSON 備份／還原碼自行轉移資料。</p>
      <h2>2. GPS 定位與離線快取</h2>
      <p>當你在路線頁或首頁主動啟動「即時 GPS 導航」或「即時運動追蹤」時，瀏覽器會向你請求裝置位置權限。所有經緯度與軌跡運算僅於你本機即時進行，用作計算距離、偏離路線警示與估算卡路里，絕不會傳送或儲存至任何外部伺服器。</p>
      <h2>3. Google AdSense 廣告與 Cookie 披露</h2>
      <p>為維持本站免費營運及域名與維護開支，本站使用 <strong>Google AdSense</strong> 廣告服務。包括 Google 在內的第三方廣告供應商會使用 Cookie（例如 Google 廣告 Cookie）根據你過往瀏覽本站或其他網站的紀錄放送相關廣告。</p>
      <ul>
        <li>Google 使用廣告 Cookie，讓 Google 及其合作夥伴可根據用戶瀏覽本站及互聯網上其他網站的情況放送個人化廣告。</li>
        <li>你可隨時前往 <a href="https://adssettings.google.com/" target="_blank" rel="noopener noreferrer">Google 廣告設定（adssettings.google.com）</a> 選擇停用個人化廣告，或前往 <a href="https://www.aboutads.info/choices/" target="_blank" rel="noopener noreferrer">aboutads.info</a> 管理第三方供應商的個人化廣告 Cookie。</li>
        <li>有關 Google 如何使用合作夥伴網站資訊的詳情，請參閱 <a href="https://policies.google.com/technologies/ads" target="_blank" rel="noopener noreferrer">Google 廣告技術與私隱政策</a>。</li>
      </ul>
      <h2>4. 第三方公開數據接口</h2>
      <p>為提供即時天氣、分區氣象站氣溫、日落時間與地形地圖，你的瀏覽器會直接向香港天文台開放數據 API（<code>data.weather.gov.hk</code>）、地政總署開放地圖 API（<code>mapapi.hkmapservice.gov.hk</code>）、AWS 公開高程瓦片及 Google Fonts 發出標準網頁請求。上述機構的資料處理方式受其各自私隱條款約束。</p>
      <h2>5. 政策更新與私隱查詢</h2>
      <p>本站可能因應法規或功能調整不時修訂本私隱政策，最新版本將即時公佈於本頁。如對本私隱政策有任何疑問，請電郵聯絡：<a href="mailto:bc.braydencheung@gmail.com">bc.braydencheung@gmail.com</a>。</p>
    `,
  },
  {
    dir: 'contact',
    title: '聯絡我們與路線勘誤',
    nav: '',
    body: `
      <h1>聯絡我們與路線勘誤</h1>
      <p>山脊誌 RidgeHK 由香港獨立開發者維護，致力為行友提供準確、免費且尊重知識產權的香港行山數據與攻略。香港郊野山徑路況、巴士或小巴班次、郊野公園封路維修及設施位置均可能隨時間變動，非常歡迎各位行友協助勘誤與提出改進建議。</p>
      <h2>主要聯絡方式</h2>
      <ul>
        <li><strong>電郵聯絡（路線勘誤、合作及一般查詢）</strong>：<a href="mailto:bc.braydencheung@gmail.com">bc.braydencheung@gmail.com</a></li>
        <li><strong>技術問題與開源意見反映</strong>：<a href="https://github.com/bc-braydencheung/ridgehk/issues" target="_blank" rel="noopener noreferrer">GitHub 專案 Issues 頁面 ↗</a></li>
      </ul>
      <h2>建議提供的勘誤資料</h2>
      <p>如果你發現某條路線的交通接駁、起終點位置、撤退點或安全提示需要更新，來信時歡迎註明：<strong>路線名稱</strong>（例如「龍脊（港島徑第八段）」）、<strong>具體變動內容</strong>（例如巴士路線改道、山徑臨時封閉），以及<strong>實地行經日期</strong>。核實漁護署或相關營辦商最新公布後，我們會盡快更新頁面內容。</p>
      <h2>緊急救援提醒</h2>
      <p><strong>請注意：本站並非緊急救援機構。</strong> 如在山野間遇上迷路、受傷、中暑或天氣突變等緊急情況，請立即致電 <strong>999</strong>（或無流動數據訊號時嘗試撥打 <strong>112</strong>），並向救援人員報出最近見到的漁護署標距柱編號或 GPS 座標。</p>
    `,
  },
];

for (const sp of staticPages) {
  const html = layout({
    title: sp.title,
    description: `${sp.title} — 山脊誌 RidgeHK`,
    canonicalPath: `/${sp.dir}/`,
    activeNav: sp.nav,
    depth: 1,
    body: `<div class="container"><nav class="breadcrumb"><a href="../">首頁</a><span>/</span><span>${esc(sp.title)}</span></nav><article class="article-body" style="max-width:860px;margin:10px 0 30px;">${sp.body}</article></div>`,
  });
  writePage(`${sp.dir}/index.html`, html);
}

// 6. robots.txt, ads.txt, _headers (Cloudflare Pages) & sitemap.xml
fs.writeFileSync(path.join(PUB, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${SITE_ORIGIN}/sitemap.xml\n`, 'utf8');
fs.writeFileSync(path.join(PUB, 'ads.txt'), 'google.com, pub-5743994017161500, DIRECT, f08c47fec0942fa0\n', 'utf8');
fs.writeFileSync(
  path.join(PUB, '_headers'),
  `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: SAMEORIGIN

/assets/*
  Cache-Control: public, max-age=86400
`,
  'utf8'
);
const urls = [
  '/',
  '/trails/',
  '/guides/',
  '/passport/',
  '/buddy/',
  '/about/',
  '/sources/',
  '/disclaimer/',
  '/privacy/',
  '/contact/',
  ...trails.map((t) => `/trail/${t.slug}/`),
  ...GUIDES_EDITORIAL.map((g) => `/guide/${g.slug}/`),
];
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
  .map((u) => `  <url><loc>${SITE_ORIGIN}${u}</loc></url>`)
  .join('\n')}\n</urlset>\n`;
fs.writeFileSync(path.join(PUB, 'sitemap.xml'), sitemap, 'utf8');

console.log(`Built RidgeHK static site (${urls.length} pages) into public/`);
