import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT_FILE = path.join(ROOT, 'data', 'verify-status.json');
const TIMEOUT_MS = 18000;

async function checkEndpoint({ id, name, url, type = 'json', validate }) {
  const t0 = Date.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'RidgeHK-DailyVerify/1.0 (+https://ridgehk.org)' },
    });
    const latencyMs = Date.now() - t0;
    if (!res.ok) {
      return { id, name, url, ok: false, status: res.status, latencyMs, detail: `HTTP ${res.status}` };
    }
    let detail = 'HTTP 200 OK';
    let extra = {};
    if (type === 'json') {
      const json = await res.json();
      const v = validate ? validate(json) : { ok: true, detail: 'JSON 結構正常' };
      if (!v.ok) {
        return { id, name, url, ok: false, status: res.status, latencyMs, detail: v.detail || 'JSON 驗證失敗' };
      }
      detail = v.detail || detail;
      extra = v.extra || {};
    } else if (type === 'binary') {
      const buf = await res.arrayBuffer();
      if (buf.byteLength < 100) {
        return { id, name, url, ok: false, status: res.status, latencyMs, detail: '回傳圖磚大小異常' };
      }
      detail = `圖磚正常（${(buf.byteLength / 1024).toFixed(1)} KB）`;
    } else {
      const txt = await res.text();
      if (txt.length < 100) {
        return { id, name, url, ok: false, status: res.status, latencyMs, detail: '頁面內容過短' };
      }
      detail = '站點回應正常';
    }
    return { id, name, url, ok: true, status: res.status, latencyMs, detail, ...extra };
  } catch (err) {
    return {
      id,
      name,
      url,
      ok: false,
      status: 0,
      latencyMs: Date.now() - t0,
      detail: err?.name === 'AbortError' ? `逾時（>${TIMEOUT_MS / 1000}s）` : String(err?.message || err),
    };
  } finally {
    clearTimeout(timer);
  }
}

const now = new Date();
const y = now.getUTCFullYear();
const m = now.getUTCMonth() + 1;
const d = now.getUTCDate();

const checks = [
  {
    id: 'afcd_csdi',
    name: '漁農自然護理署／CSDI 官方遠足徑 GeoJSON',
    url: 'https://portal.csdi.gov.hk/server/rest/services/common/afcd_rcd_1665568199103_4360/FeatureServer/0/query?f=geojson&outFields=*&returnGeometry=false&where=1%3D1',
    type: 'json',
    validate(j) {
      const feats = Array.isArray(j?.features) ? j.features : [];
      if (feats.length < 30) return { ok: false, detail: `路線數量異常（僅 ${feats.length} 條）` };
      const sig = feats
        .map((f) => `${f.properties?.TRAIL_ID || f.properties?.OBJECTID}:${f.properties?.Trail_name_Ch || f.properties?.TRAIL_NAME_TC || ''}:${Math.round(f.properties?.Shape_Length || f.properties?.SHAPE_Length || 0)}`)
        .sort()
        .join('|');
      const hash = crypto.createHash('sha256').update(sig).digest('hex').slice(0, 16);
      return {
        ok: true,
        detail: `共 ${feats.length} 條官方路線（指紋 ${hash}）`,
        extra: { featureCount: feats.length, hash },
      };
    },
  },
  {
    id: 'hko_rhrread',
    name: '香港天文台即時天氣（rhrread）',
    url: 'https://data.weather.gov.hk/weatherAPI/opendata/weather.php?dataType=rhrread&lang=tc',
    type: 'json',
    validate(j) {
      const stations = j?.temperature?.data?.length || 0;
      if (stations < 5) return { ok: false, detail: '測站氣溫資料不完整' };
      return { ok: true, detail: `正常（${stations} 個氣象站即時氣溫）` };
    },
  },
  {
    id: 'hko_fnd',
    name: '香港天文台九天天氣預報（fnd）',
    url: 'https://data.weather.gov.hk/weatherAPI/opendata/weather.php?dataType=fnd&lang=tc',
    type: 'json',
    validate(j) {
      const days = j?.weatherForecast?.length || 0;
      if (days < 7) return { ok: false, detail: `預報日數不足（${days} 日）` };
      return { ok: true, detail: `正常（未來 ${days} 天預報）` };
    },
  },
  {
    id: 'hko_srs',
    name: '香港天文台日出日落時間（SRS）',
    url: `https://data.weather.gov.hk/weatherAPI/opendata/opendata.php?dataType=SRS&rformat=json&year=${y}&month=${m}&day=${d}`,
    type: 'json',
    validate(j) {
      const rows = Array.isArray(j?.data) ? j.data : [];
      if (!rows.length) return { ok: false, detail: '未能讀取今日日落資料' };
      return { ok: true, detail: `正常（今日日出 ${rows[0][1]} / 日落 ${rows[0][3]}）` };
    },
  },
  {
    id: 'landsd_tile',
    name: '地政總署開放地形底圖 API（LandsD）',
    url: 'https://mapapi.hkmapservice.gov.hk/gs/api/v1.0.0/xyz/basemap/WGS84/13/6692/3579.png',
    type: 'binary',
  },
  {
    id: 'terrarium_dem',
    name: 'AWS Terrarium 高程瓦片（DEM）',
    url: 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/12/3346/1789.png',
    type: 'binary',
  },
  {
    id: 'enroute',
    name: '在途 EnRoute 即時巴士到站連結',
    url: 'https://enroutehk.com/',
    type: 'text',
  },
];

let prev = null;
try {
  prev = JSON.parse(fs.readFileSync(OUT_FILE, 'utf8'));
} catch {}

const results = await Promise.all(checks.map(checkEndpoint));
const afcd = results.find((r) => r.id === 'afcd_csdi');
const allOk = results.every((r) => r.ok);
const afcdChanged = Boolean(afcd?.hash && prev?.afcdHash && afcd.hash !== prev.afcdHash);

const report = {
  checkedAt: now.toISOString(),
  checkedDateHkt: new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Hong_Kong' }).format(now),
  allOk,
  afcdFeatureCount: afcd?.featureCount ?? prev?.afcdFeatureCount ?? null,
  afcdHash: afcd?.hash ?? prev?.afcdHash ?? null,
  afcdChanged,
  sources: results.map(({ id, name, ok, status, latencyMs, detail }) => ({
    id,
    name,
    ok,
    status,
    latencyMs,
    detail,
  })),
};

fs.writeFileSync(OUT_FILE, JSON.stringify(report, null, 2) + '\n', 'utf8');

for (const r of results) {
  console.log(`${r.ok ? 'PASS' : 'FAIL'} [${r.status}] ${r.name} (${r.latencyMs}ms) — ${r.detail}`);
}
console.log(`\nSummary: allOk=${allOk}, afcdChanged=${afcdChanged}, saved=${OUT_FILE}`);

if (process.env.GITHUB_OUTPUT) {
  fs.appendFileSync(
    process.env.GITHUB_OUTPUT,
    `all_ok=${allOk}\nafcd_changed=${afcdChanged}\nafcd_hash=${report.afcdHash || ''}\n`
  );
}

if (!allOk) {
  process.exitCode = 1;
}
