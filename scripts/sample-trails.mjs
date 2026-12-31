import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const DATA_DIR = path.join(ROOT, 'data');
const DEM_CACHE = path.join(DATA_DIR, 'dem-cache');
fs.mkdirSync(DEM_CACHE, { recursive: true });

const FEATURED_IDS = [
  'hk_8', 'hk_1', 'hk_4', 'hk_5', 'cty_1', 'ws_1',
  'mc_5', 'mc_6', 'mc_7', 'mc_8', 'cty_14', 'ws_3', 'ws_4',
  'cty_13', 'mc_1', 'mc_2', 'cty_8', 'cty_7', 'cty_34',
  'lt_2', 'lt_3', 'cty_30', 'cty_20', 'lt_1',
  'cty_5', 'cty_37', 'cty_23', 'ws_9',
  'cty_25', 'cty_28',
];
const PASSPORT_EXTRA_IDS = [
  'cty_13', 'cty_5', 'cty_25', 'cty_1', 'cty_37',
  'cty_14', 'cty_8', 'cty_7', 'cty_34', 'cty_30', 'cty_20', 'cty_23', 'cty_28',
];

const Z = 13;
const tileMem = new Map();

function lonLatToTilePixel(lon, lat, z = Z) {
  const n = 2 ** z;
  const xFloat = ((lon + 180) / 360) * n;
  const latRad = (lat * Math.PI) / 180;
  const yFloat = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  const tx = Math.floor(xFloat);
  const ty = Math.floor(yFloat);
  const px = Math.min(255, Math.max(0, Math.floor((xFloat - tx) * 256)));
  const py = Math.min(255, Math.max(0, Math.floor((yFloat - ty) * 256)));
  return { tx, ty, px, py };
}

async function getTile(tx, ty) {
  const key = `${Z}_${tx}_${ty}`;
  if (tileMem.has(key)) return tileMem.get(key);
  const file = path.join(DEM_CACHE, `${key}.png`);
  let buf;
  if (fs.existsSync(file)) {
    buf = fs.readFileSync(file);
  } else {
    const url = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${Z}/${tx}/${ty}.png`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`DEM tile ${url} HTTP ${res.status}`);
    buf = Buffer.from(await res.arrayBuffer());
    fs.writeFileSync(file, buf);
  }
  const png = PNG.sync.read(buf);
  tileMem.set(key, png);
  return png;
}

async function sampleElevation(lon, lat) {
  const { tx, ty, px, py } = lonLatToTilePixel(lon, lat, Z);
  const png = await getTile(tx, ty);
  const idx = (py * png.width + px) * 4;
  const r = png.data[idx];
  const g = png.data[idx + 1];
  const b = png.data[idx + 2];
  const elev = r * 256 + g + b / 256 - 32768;
  return Math.max(0, Math.round(elev * 10) / 10);
}

function haversineM(lon1, lat1, lon2, lat2) {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function extractLineCoords(geom) {
  if (!geom) return [];
  if (geom.type === 'LineString') return geom.coordinates;
  if (geom.type === 'MultiLineString') {
    // Flatten multi-line segments in order
    return geom.coordinates.flat();
  }
  return [];
}

function resampleCoords(coords, targetCount) {
  if (coords.length <= targetCount) return coords;
  const cum = [0];
  for (let i = 1; i < coords.length; i++) {
    cum.push(cum[i - 1] + haversineM(coords[i - 1][0], coords[i - 1][1], coords[i][0], coords[i][1]));
  }
  const total = cum[cum.length - 1];
  const out = [];
  for (let k = 0; k < targetCount; k++) {
    const target = (total * k) / (targetCount - 1);
    let idx = 0;
    while (idx < cum.length - 2 && cum[idx + 1] < target) idx++;
    const seg = cum[idx + 1] - cum[idx] || 1;
    const t = Math.min(1, Math.max(0, (target - cum[idx]) / seg));
    const lon = coords[idx][0] + (coords[idx + 1][0] - coords[idx][0]) * t;
    const lat = coords[idx][1] + (coords[idx + 1][1] - coords[idx][1]) * t;
    out.push([Number(lon.toFixed(6)), Number(lat.toFixed(6))]);
  }
  return out;
}

function smoothElevations(arr, radius = 2) {
  return arr.map((_, i) => {
    let sum = 0;
    let count = 0;
    for (let j = Math.max(0, i - radius); j <= Math.min(arr.length - 1, i + radius); j++) {
      sum += arr[j];
      count++;
    }
    return Math.round(sum / count);
  });
}

async function computeTrail(feature, profilePoints = 90) {
  const p = feature.properties;
  const raw = extractLineCoords(feature.geometry);
  const sampled = resampleCoords(raw, profilePoints);
  const rawElevs = [];
  for (const [lon, lat] of sampled) {
    rawElevs.push(await sampleElevation(lon, lat));
  }
  const elevs = smoothElevations(rawElevs, 2);
  let distM = 0;
  let ascentM = 0;
  let descentM = 0;
  let steepestPct = 0;
  let steepestAtKm = 0;
  const profile = [];

  for (let i = 0; i < sampled.length; i++) {
    if (i > 0) {
      const seg = haversineM(sampled[i - 1][0], sampled[i - 1][1], sampled[i][0], sampled[i][1]);
      distM += seg;
      const diff = elevs[i] - elevs[i - 1];
      if (diff > 0) ascentM += diff;
      else descentM += Math.abs(diff);
      if (seg > 15) {
        const pct = Math.abs(diff / seg) * 100;
        if (pct > steepestPct) {
          steepestPct = pct;
          steepestAtKm = distM / 1000;
        }
      }
    }
    profile.push({
      d: Number((distM / 1000).toFixed(2)),
      e: elevs[i],
      lon: sampled[i][0],
      lat: sampled[i][1],
    });
  }

  const maxElev = Math.max(...elevs);
  const minElev = Math.min(...elevs);
  const lons = sampled.map((c) => c[0]);
  const lats = sampled.map((c) => c[1]);

  return {
    id: p.TRAIL_ID,
    nameTc: p.TRAIL_NAME_TC,
    nameEn: p.TRAIL_NAME_EN,
    sectionNo: p.SECTION_NO || 0,
    startTc: p.STARTpt_TC,
    finishTc: p.FINISHpt_TC,
    regionTc: p.REGION_TC,
    typeTc: p.TYPE_TC,
    difficultyTc: p.DIFFICULTY_TC || '普通',
    officialLenKm: Number(((p.MEASURE_LEN || distM) / 1000).toFixed(1)),
    computedLenKm: Number((distM / 1000).toFixed(2)),
    ascentM: Math.round(ascentM),
    descentM: Math.round(descentM),
    maxElevM: Math.round(maxElev),
    minElevM: Math.round(minElev),
    steepestPct: Math.round(steepestPct),
    steepestAtKm: Number(steepestAtKm.toFixed(1)),
    bbox: [
      Number(Math.min(...lons).toFixed(5)),
      Number(Math.min(...lats).toFixed(5)),
      Number(Math.max(...lons).toFixed(5)),
      Number(Math.max(...lats).toFixed(5)),
    ],
    center: [
      Number(((Math.min(...lons) + Math.max(...lons)) / 2).toFixed(5)),
      Number(((Math.min(...lats) + Math.max(...lats)) / 2).toFixed(5)),
    ],
    profile,
  };
}

async function main() {
  const geo = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'afcd_trails.geojson'), 'utf8'));
  const byId = new Map(geo.features.map((f) => [f.properties.TRAIL_ID, f]));

  const featured = {};
  for (const id of FEATURED_IDS) {
    const f = byId.get(id);
    if (!f) throw new Error(`Missing trail ${id}`);
    featured[id] = await computeTrail(f, 96);
    const t = featured[id];
    console.log(
      `[featured] ${t.id} ${t.nameTc}${t.sectionNo ? ' 第' + t.sectionNo + '段' : ''}: ${t.officialLenKm}km, +${t.ascentM}m / -${t.descentM}m, max ${t.maxElevM}m, steepest ${t.steepestPct}% @ ${t.steepestAtKm}km`
    );
  }
  fs.writeFileSync(path.join(DATA_DIR, 'trails-computed.json'), JSON.stringify(featured, null, 2));

  // Build passport catalog: all 4 major trails + 5 classic country trails
  const majorPrefixes = ['mc_', 'ws_', 'hk_', 'lt_'];
  const passportFeatures = geo.features
    .filter((f) => {
      const id = f.properties.TRAIL_ID;
      return majorPrefixes.some((pre) => id.startsWith(pre)) || PASSPORT_EXTRA_IDS.includes(id);
    })
    .sort((a, b) => {
      const order = { mc: 1, ws: 2, hk: 3, lt: 4, cty: 5 };
      const [pa, na] = a.properties.TRAIL_ID.split('_');
      const [pb, nb] = b.properties.TRAIL_ID.split('_');
      if (order[pa] !== order[pb]) return order[pa] - order[pb];
      return Number(na) - Number(nb);
    });

  const passport = [];
  for (const f of passportFeatures) {
    const c = await computeTrail(f, 24);
    const groupMap = {
      mc: '麥理浩徑',
      ws: '衞奕信徑',
      hk: '港島徑',
      lt: '鳳凰徑',
      cty: '精選郊遊徑',
    };
    const prefix = c.id.split('_')[0];
    const secNum = Number(c.sectionNo) || 0;
    passport.push({
      id: c.id,
      group: groupMap[prefix] || '郊遊徑',
      name: secNum > 0 ? `${c.nameTc} 第${secNum}段` : c.nameTc,
      start: c.startTc,
      finish: c.finishTc,
      region: c.regionTc,
      km: c.officialLenKm,
      ascentM: c.ascentM,
      maxElevM: c.maxElevM,
      hasPage: FEATURED_IDS.includes(c.id),
      coords: c.profile.map((pt) => [pt.lon, pt.lat]),
    });
  }
  fs.writeFileSync(path.join(DATA_DIR, 'passport-catalog.json'), JSON.stringify(passport, null, 2));
  console.log(`Saved ${passport.length} passport trails to data/passport-catalog.json`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
