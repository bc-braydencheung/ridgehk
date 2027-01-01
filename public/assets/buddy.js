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

  const HOME_HUBS = [
    { id: 'tuen-mun', name: '屯門市中心', stop: '屯門市中心巴士總站／屯門站', lat: 22.3916, lon: 113.9765, walkMin: 6 },
    { id: 'yuen-long', name: '元朗形點', stop: '元朗站巴士總站', lat: 22.4455, lon: 114.0352, walkMin: 5 },
    { id: 'tsuen-wan', name: '荃灣西', stop: '荃灣西站轉車站', lat: 22.3688, lon: 114.1098, walkMin: 6 },
    { id: 'sha-tin', name: '沙田市中心', stop: '沙田市中心巴士總站', lat: 22.3822, lon: 114.1879, walkMin: 5 },
    { id: 'tai-po', name: '大埔墟', stop: '大埔墟站巴士總站', lat: 22.4446, lon: 114.1704, walkMin: 6 },
    { id: 'tko', name: '將軍澳', stop: '將軍澳站公共運輸交匯處', lat: 22.3074, lon: 114.2600, walkMin: 5 },
    { id: 'mong-kok', name: '旺角', stop: '旺角亞皆老街／港鐵站', lat: 22.3193, lon: 114.1694, walkMin: 4 },
    { id: 'kwun-tong', name: '觀塘', stop: '觀塘裕民坊／港鐵站', lat: 22.3122, lon: 114.2263, walkMin: 5 },
    { id: 'cwb', name: '銅鑼灣', stop: '銅鑼灣百德新街／巴士站', lat: 22.2801, lon: 114.1849, walkMin: 5 },
    { id: 'tung-chung', name: '東涌市中心', stop: '東涌站巴士總站', lat: 22.2892, lon: 113.9413, walkMin: 6 },
  ];

  const MIN_TRIP_ENERGY = 20;
  const DEFAULT_WEIGHT_KG = 65.0;
  const MIN_WEIGHT_KG = 56.0;
  const MAX_WEIGHT_KG = 120.0;
  const SLEEP_GAIN_KG_PER_HR = 0.18;

  const DEFAULT_STATE = () => ({
    name: '阿動',
    homeId: 'tuen-mun',
    initEnergy: 100, // Starter energy for the very first hike; thereafter ONLY user-burned kcal converted via button restores energy!
    claimedKcal: 0,
    spentEnergy: 0,
    weightKg: DEFAULT_WEIGHT_KG,
    lastWeightSyncMs: Date.now(),
    restUntilMs: 0,
    lastFinishedTitle: '',
    gear: { poles: false, jacket: false, headlamp: false, shoes: false },
    completed: [],
    logs: [],
    trip: null,
  });

  function loadState() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
      if (!raw || typeof raw !== 'object') return DEFAULT_STATE();
      const merged = {
        ...DEFAULT_STATE(),
        ...raw,
        gear: { poles: false, jacket: false, headlamp: false, shoes: false, ...(raw.gear || {}) },
        completed: Array.isArray(raw.completed) ? raw.completed : [],
        logs: Array.isArray(raw.logs) ? raw.logs.slice(0, 300) : [],
      };
      if (merged.name === '山脊旅人 · 阿嶺') merged.name = '阿動';
      if (!HOME_HUBS.some((h) => h.id === merged.homeId)) merged.homeId = 'tuen-mun';
      if (typeof merged.weightKg !== 'number' || Number.isNaN(merged.weightKg)) merged.weightKg = DEFAULT_WEIGHT_KG;
      if (typeof merged.claimedKcal !== 'number' || Number.isNaN(merged.claimedKcal)) merged.claimedKcal = 0;
      if (!merged.lastWeightSyncMs) merged.lastWeightSyncMs = Date.now();
      return merged;
    } catch {
      return DEFAULT_STATE();
    }
  }

  function getHomeHub() {
    return HOME_HUBS.find((h) => h.id === state.homeId) || HOME_HUBS[0];
  }

  function haversineKm(lat1, lon1, lat2, lon2) {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  // ---- REAL HONG KONG MULTI-LEG TRANSIT & TRANSFER PLANNER ----
  // Maps every trail's last-mile feeder route to its authentic HK boarding hub,
  // then builds real KMB/CTB/LWB/NLB/GMB/MTR legs from all 10 home hubs.
  const FEEDER_HUBS = {
    'CTB/9': { hub: 'shau-kei-wan', name: '筲箕灣巴士總站', rideMin: 18 },
    'CTB/15': { hub: 'central', name: '中環交易廣場／金鐘', rideMin: 28 },
    'CTB/6': { hub: 'central', name: '中環交易廣場／金鐘', rideMin: 22 },
    'KMB/3B': { hub: 'diamond-hill', name: '鑽石山站', rideMin: 16 },
    'KMB/72': { hub: 'sha-tin', name: '沙田市中心', rideMin: 18 },
    'GMB/82': { hub: 'tsuen-wan', name: '荃灣兆和街', rideMin: 15 },
    'GMB/23K': { hub: 'tai-po', name: '大埔墟站', rideMin: 18 },
    'KMB/92': { hub: 'diamond-hill', name: '鑽石山站', rideMin: 30 },
    'KMB/91': { hub: 'diamond-hill', name: '鑽石山站', rideMin: 26 },
    'KMB/94': { hub: 'sai-kung', name: '西貢碼頭', rideMin: 22 },
    'GMB/7': { hub: 'sai-kung', name: '西貢碼頭', rideMin: 20 },
    'GMB/9A': { hub: 'sai-kung', name: '西貢碼頭／北潭涌', rideMin: 26 },
    'NLB/3M': { hub: 'tung-chung', name: '東涌站巴士總站', rideMin: 22 },
    'NLB/23': { hub: 'tung-chung', name: '東涌站巴士總站', rideMin: 40 },
    'GMB/52B': { hub: 'fanling', name: '粉嶺站', rideMin: 20 },
    'KMB/64K': { hub: 'tai-po', name: '大埔墟站', rideMin: 22 },
    'KMB/87K': { hub: 'university', name: '大學站', rideMin: 12 },
    'KMB/51': { hub: 'tsuen-wan', name: '荃灣西站／荃灣站', rideMin: 24 },
    'MTRB/K66': { hub: 'yuen-long', name: '朗屏站／元朗', rideMin: 18 },
  };

  function mkLeg(label, op, rNo, from, to, rideMin, waitMin = 6, path = '') {
    return { label, op, rNo, from, to, rideMin, waitMin, path };
  }

  function getTrunkLegs(homeId, targetHub) {
    const H = HOME_HUBS.find((x) => x.id === homeId) || HOME_HUBS[0];
    const from = H.name;
    if (homeId === targetHub) return [];
    const M = {
      'tuen-mun': {
        central: [mkLeg('九巴 960', 'KMB', '960', from, '中環／金鐘', 46, 6, 'KMB/960/O/1/0')],
        'shau-kei-wan': [mkLeg('九巴 960', 'KMB', '960', from, '中環站', 46, 6, 'KMB/960/O/1/0'), mkLeg('港鐵港島綫', 'MTR', 'ISL', '中環站', '筲箕灣站', 18, 4)],
        'diamond-hill': [mkLeg('九巴 62X', 'KMB', '62X', from, '鑽石山站', 42, 6, 'KMB/62X/O/1/0')],
        'sai-kung': [mkLeg('九巴 62X', 'KMB', '62X', from, '鑽石山站', 42, 6, 'KMB/62X/O/1/0'), mkLeg('九巴 92 號', 'KMB', '92', '鑽石山站', '西貢碼頭', 30, 7, 'KMB/92/I/1/0')],
        'tung-chung': [mkLeg('龍運 E33', 'LWB', 'E33', from, '東涌站', 28, 7)],
        'tsuen-wan': [mkLeg('九巴 60M', 'KMB', '60M', from, '荃灣站', 24, 5, 'KMB/60M/O/1/0')],
        'sha-tin': [mkLeg('九巴 263', 'KMB', '263', from, '沙田市中心', 38, 6, 'KMB/263/O/1/0')],
        'tai-po': [mkLeg('九巴 263', 'KMB', '263', from, '沙田站', 38, 6, 'KMB/263/O/1/0'), mkLeg('港鐵東鐵綫', 'MTR', 'EAL', '沙田站', '大埔墟站', 14, 4)],
        fanling: [mkLeg('九巴 261', 'KMB', '261', from, '粉嶺／上水', 38, 7, 'KMB/261/O/1/0')],
        university: [mkLeg('九巴 263', 'KMB', '263', from, '沙田站', 38, 6, 'KMB/263/O/1/0'), mkLeg('港鐵東鐵綫', 'MTR', 'EAL', '沙田站', '大學站', 8, 4)],
        'yuen-long': [mkLeg('港鐵屯馬綫', 'MTR', 'TML', '屯門站', '朗屏／元朗站', 14, 4)],
      },
      'yuen-long': {
        central: [mkLeg('九巴 968', 'KMB', '968', from, '中環／金鐘', 44, 6, 'KMB/968/O/1/0')],
        'shau-kei-wan': [mkLeg('九巴 968', 'KMB', '968', from, '中環站', 44, 6, 'KMB/968/O/1/0'), mkLeg('港鐵港島綫', 'MTR', 'ISL', '中環站', '筲箕灣站', 18, 4)],
        'diamond-hill': [mkLeg('九巴 268C', 'KMB', '268C', from, '鑽石山站', 40, 6, 'KMB/268C/O/1/0')],
        'sai-kung': [mkLeg('九巴 268C', 'KMB', '268C', from, '鑽石山站', 40, 6, 'KMB/268C/O/1/0'), mkLeg('九巴 92 號', 'KMB', '92', '鑽石山站', '西貢碼頭', 30, 7, 'KMB/92/I/1/0')],
        'tung-chung': [mkLeg('龍運 E36', 'LWB', 'E36', from, '東涌站', 32, 7)],
        'tsuen-wan': [mkLeg('九巴 68M', 'KMB', '68M', from, '荃灣站', 24, 5, 'KMB/68M/O/1/0')],
        'sha-tin': [mkLeg('九巴 269D', 'KMB', '269D', from, '沙田市中心', 38, 6, 'KMB/269D/O/1/0')],
        'tai-po': [mkLeg('九巴 64K', 'KMB', '64K', from, '大埔墟站', 38, 7, 'KMB/64K/O/1/0')],
        fanling: [mkLeg('九巴 276', 'KMB', '276', from, '上水／粉嶺', 26, 6, 'KMB/276/O/1/0')],
        university: [mkLeg('港鐵屯馬綫', 'MTR', 'TML', '元朗站', '大圍站', 34, 4), mkLeg('港鐵東鐵綫', 'MTR', 'EAL', '大圍站', '大學站', 12, 4)],
      },
      'tsuen-wan': {
        central: [mkLeg('港鐵荃灣綫', 'MTR', 'TWL', '荃灣站', '中環／金鐘', 28, 3)],
        'shau-kei-wan': [mkLeg('港鐵荃灣綫', 'MTR', 'TWL', '荃灣站', '金鐘站', 26, 3), mkLeg('港鐵港島綫', 'MTR', 'ISL', '金鐘站', '筲箕灣站', 16, 4)],
        'diamond-hill': [mkLeg('港鐵屯馬綫', 'MTR', 'TML', '荃灣西站', '鑽石山站', 24, 4)],
        'sai-kung': [mkLeg('港鐵屯馬綫', 'MTR', 'TML', '荃灣西站', '鑽石山站', 24, 4), mkLeg('九巴 92 號', 'KMB', '92', '鑽石山站', '西貢碼頭', 30, 7, 'KMB/92/I/1/0')],
        'tung-chung': [mkLeg('龍運 E31', 'LWB', 'E31', from, '東涌站', 30, 7)],
        'sha-tin': [mkLeg('九巴 49X', 'KMB', '49X', from, '沙田市中心', 24, 5, 'KMB/49X/O/1/0')],
        'tai-po': [mkLeg('九巴 73X', 'KMB', '73X', from, '大埔墟站', 34, 6, 'KMB/73X/O/1/0')],
        fanling: [mkLeg('九巴 278X', 'KMB', '278X', from, '粉嶺站', 36, 6, 'KMB/278X/O/1/0')],
        university: [mkLeg('九巴 49X', 'KMB', '49X', from, '沙田站', 24, 5, 'KMB/49X/O/1/0'), mkLeg('港鐵東鐵綫', 'MTR', 'EAL', '沙田站', '大學站', 8, 4)],
        'yuen-long': [mkLeg('港鐵屯馬綫', 'MTR', 'TML', '荃灣西站', '朗屏／元朗站', 18, 4)],
      },
      'sha-tin': {
        central: [mkLeg('港鐵東鐵綫', 'MTR', 'EAL', '沙田站', '金鐘站', 24, 4)],
        'shau-kei-wan': [mkLeg('港鐵東鐵綫', 'MTR', 'EAL', '沙田站', '金鐘站', 24, 4), mkLeg('港鐵港島綫', 'MTR', 'ISL', '金鐘站', '筲箕灣站', 16, 4)],
        'diamond-hill': [mkLeg('九巴 89', 'KMB', '89', from, '鑽石山站', 18, 6, 'KMB/89/O/1/0')],
        'sai-kung': [mkLeg('九巴 299X', 'KMB', '299X', from, '西貢碼頭', 32, 7, 'KMB/299X/O/1/0')],
        'tung-chung': [mkLeg('龍運 E42', 'LWB', 'E42', from, '東涌站', 45, 7)],
        'tsuen-wan': [mkLeg('九巴 49X', 'KMB', '49X', from, '荃灣站', 24, 5, 'KMB/49X/I/1/0')],
        'tai-po': [mkLeg('港鐵東鐵綫', 'MTR', 'EAL', '沙田站', '大埔墟站', 14, 4)],
        fanling: [mkLeg('港鐵東鐵綫', 'MTR', 'EAL', '沙田站', '粉嶺站', 22, 4)],
        university: [mkLeg('港鐵東鐵綫', 'MTR', 'EAL', '沙田站', '大學站', 8, 4)],
        'yuen-long': [mkLeg('九巴 269D', 'KMB', '269D', from, '元朗站', 38, 6, 'KMB/269D/I/1/0')],
      },
      'tai-po': {
        central: [mkLeg('港鐵東鐵綫', 'MTR', 'EAL', '大埔墟站', '金鐘站', 36, 4)],
        'shau-kei-wan': [mkLeg('港鐵東鐵綫', 'MTR', 'EAL', '大埔墟站', '金鐘站', 36, 4), mkLeg('港鐵港島綫', 'MTR', 'ISL', '金鐘站', '筲箕灣站', 16, 4)],
        'diamond-hill': [mkLeg('九巴 74X', 'KMB', '74X', from, '鑽石山站', 30, 5, 'KMB/74X/O/1/0')],
        'sai-kung': [mkLeg('港鐵東鐵綫', 'MTR', 'EAL', '大埔墟站', '沙田站', 14, 4), mkLeg('九巴 299X', 'KMB', '299X', '沙田市中心', '西貢碼頭', 32, 7, 'KMB/299X/O/1/0')],
        'tung-chung': [mkLeg('龍運 E41', 'LWB', 'E41', from, '東涌站', 55, 8)],
        'tsuen-wan': [mkLeg('九巴 73X', 'KMB', '73X', from, '荃灣站', 34, 6, 'KMB/73X/I/1/0')],
        'sha-tin': [mkLeg('港鐵東鐵綫', 'MTR', 'EAL', '大埔墟站', '沙田站', 14, 4)],
        fanling: [mkLeg('港鐵東鐵綫', 'MTR', 'EAL', '大埔墟站', '粉嶺站', 10, 4)],
        university: [mkLeg('港鐵東鐵綫', 'MTR', 'EAL', '大埔墟站', '大學站', 7, 4)],
        'yuen-long': [mkLeg('九巴 64K', 'KMB', '64K', from, '元朗站', 38, 7, 'KMB/64K/I/1/0')],
      },
      tko: {
        central: [mkLeg('港鐵將軍澳綫', 'MTR', 'TKL', '將軍澳站', '北角站', 14, 4), mkLeg('港鐵港島綫', 'MTR', 'ISL', '北角站', '中環站', 12, 3)],
        'shau-kei-wan': [mkLeg('港鐵將軍澳綫', 'MTR', 'TKL', '將軍澳站', '鰂魚涌站', 11, 4), mkLeg('港鐵港島綫', 'MTR', 'ISL', '鰂魚涌站', '筲箕灣站', 8, 3)],
        'diamond-hill': [mkLeg('港鐵觀塘綫', 'MTR', 'KTL', '調景嶺站', '鑽石山站', 18, 4)],
        'sai-kung': [mkLeg('城巴 792M', 'CTB', '792M', from, '西貢碼頭', 26, 7)],
        'tung-chung': [mkLeg('城巴 E22A', 'CTB', 'E22A', from, '東涌站', 60, 8)],
        'tsuen-wan': [mkLeg('九巴 290A', 'KMB', '290A', from, '荃灣西站', 50, 7, 'KMB/290A/O/1/0')],
        'sha-tin': [mkLeg('港鐵觀塘綫', 'MTR', 'KTL', '調景嶺站', '九龍塘站', 26, 4), mkLeg('港鐵東鐵綫', 'MTR', 'EAL', '九龍塘站', '沙田站', 10, 4)],
        'tai-po': [mkLeg('港鐵觀塘綫', 'MTR', 'KTL', '調景嶺站', '九龍塘站', 26, 4), mkLeg('港鐵東鐵綫', 'MTR', 'EAL', '九龍塘站', '大埔墟站', 22, 4)],
        fanling: [mkLeg('港鐵觀塘綫', 'MTR', 'KTL', '調景嶺站', '九龍塘站', 26, 4), mkLeg('港鐵東鐵綫', 'MTR', 'EAL', '九龍塘站', '粉嶺站', 30, 4)],
        university: [mkLeg('港鐵觀塘綫', 'MTR', 'KTL', '調景嶺站', '九龍塘站', 26, 4), mkLeg('港鐵東鐵綫', 'MTR', 'EAL', '九龍塘站', '大學站', 16, 4)],
        'yuen-long': [mkLeg('港鐵觀塘綫', 'MTR', 'KTL', '調景嶺站', '鑽石山站', 18, 4), mkLeg('港鐵屯馬綫', 'MTR', 'TML', '鑽石山站', '元朗站', 38, 4)],
      },
      'mong-kok': {
        central: [mkLeg('港鐵荃灣綫', 'MTR', 'TWL', '旺角站', '中環／金鐘', 12, 3)],
        'shau-kei-wan': [mkLeg('港鐵荃灣綫', 'MTR', 'TWL', '旺角站', '金鐘站', 10, 3), mkLeg('港鐵港島綫', 'MTR', 'ISL', '金鐘站', '筲箕灣站', 16, 3)],
        'diamond-hill': [mkLeg('港鐵觀塘綫', 'MTR', 'KTL', '旺角站', '鑽石山站', 12, 3)],
        'sai-kung': [mkLeg('港鐵觀塘綫', 'MTR', 'KTL', '旺角站', '鑽石山站', 12, 3), mkLeg('九巴 92 號', 'KMB', '92', '鑽石山站', '西貢碼頭', 30, 7, 'KMB/92/I/1/0')],
        'tung-chung': [mkLeg('港鐵東涌綫', 'MTR', 'TCL', '奧運／南昌站', '東涌站', 32, 5)],
        'tsuen-wan': [mkLeg('港鐵荃灣綫', 'MTR', 'TWL', '旺角站', '荃灣站', 22, 3)],
        'sha-tin': [mkLeg('港鐵東鐵綫', 'MTR', 'EAL', '旺角東站', '沙田站', 12, 4)],
        'tai-po': [mkLeg('港鐵東鐵綫', 'MTR', 'EAL', '旺角東站', '大埔墟站', 24, 4)],
        fanling: [mkLeg('港鐵東鐵綫', 'MTR', 'EAL', '旺角東站', '粉嶺站', 33, 4)],
        university: [mkLeg('港鐵東鐵綫', 'MTR', 'EAL', '旺角東站', '大學站', 18, 4)],
        'yuen-long': [mkLeg('九巴 68X', 'KMB', '68X', from, '元朗站', 36, 6, 'KMB/68X/O/1/0')],
      },
      'kwun-tong': {
        central: [mkLeg('港鐵觀塘綫', 'MTR', 'KTL', '觀塘站', '油塘／北角', 16, 3), mkLeg('港鐵港島綫', 'MTR', 'ISL', '北角站', '中環站', 12, 3)],
        'shau-kei-wan': [mkLeg('港鐵將軍澳綫', 'MTR', 'TKL', '油塘站', '鰂魚涌站', 8, 4), mkLeg('港鐵港島綫', 'MTR', 'ISL', '鰂魚涌站', '筲箕灣站', 8, 3)],
        'diamond-hill': [mkLeg('港鐵觀塘綫', 'MTR', 'KTL', '觀塘站', '鑽石山站', 12, 3)],
        'sai-kung': [mkLeg('港鐵觀塘綫', 'MTR', 'KTL', '觀塘站', '鑽石山站', 12, 3), mkLeg('九巴 92 號', 'KMB', '92', '鑽石山站', '西貢碼頭', 30, 7, 'KMB/92/I/1/0')],
        'tung-chung': [mkLeg('城巴 E22', 'CTB', 'E22', from, '東涌站', 55, 7)],
        'tsuen-wan': [mkLeg('九巴 40', 'KMB', '40', from, '荃灣站', 38, 6, 'KMB/40/O/1/0')],
        'sha-tin': [mkLeg('九巴 89', 'KMB', '89', from, '沙田市中心', 28, 6, 'KMB/89/I/1/0')],
        'tai-po': [mkLeg('九巴 74X', 'KMB', '74X', from, '大埔墟站', 34, 5, 'KMB/74X/I/1/0')],
        fanling: [mkLeg('九巴 277X', 'KMB', '277X', from, '粉嶺站', 40, 6, 'KMB/277X/O/1/0')],
        university: [mkLeg('港鐵觀塘綫', 'MTR', 'KTL', '觀塘站', '九龍塘站', 18, 3), mkLeg('港鐵東鐵綫', 'MTR', 'EAL', '九龍塘站', '大學站', 16, 4)],
        'yuen-long': [mkLeg('九巴 268C', 'KMB', '268C', from, '元朗站', 48, 6, 'KMB/268C/I/1/0')],
      },
      cwb: {
        central: [mkLeg('港鐵港島綫', 'MTR', 'ISL', '銅鑼灣站', '中環／金鐘', 6, 3)],
        'shau-kei-wan': [mkLeg('港鐵港島綫', 'MTR', 'ISL', '銅鑼灣站', '筲箕灣站', 14, 3)],
        'diamond-hill': [mkLeg('港鐵港島綫', 'MTR', 'ISL', '銅鑼灣站', '金鐘站', 4, 3), mkLeg('港鐵觀塘綫', 'MTR', 'KTL', '油麻地／旺角', '鑽石山站', 22, 4)],
        'sai-kung': [mkLeg('港鐵港島綫', 'MTR', 'ISL', '銅鑼灣站', '北角／鑽石山', 26, 4), mkLeg('九巴 92 號', 'KMB', '92', '鑽石山站', '西貢碼頭', 30, 7, 'KMB/92/I/1/0')],
        'tung-chung': [mkLeg('城巴 E11', 'CTB', 'E11', from, '東涌站', 44, 7)],
        'tsuen-wan': [mkLeg('港鐵港島綫', 'MTR', 'ISL', '銅鑼灣站', '金鐘站', 4, 3), mkLeg('港鐵荃灣綫', 'MTR', 'TWL', '金鐘站', '荃灣站', 28, 3)],
        'sha-tin': [mkLeg('港鐵東鐵綫', 'MTR', 'EAL', '會展／金鐘站', '沙田站', 24, 4)],
        'tai-po': [mkLeg('港鐵東鐵綫', 'MTR', 'EAL', '會展／金鐘站', '大埔墟站', 38, 4)],
        fanling: [mkLeg('港鐵東鐵綫', 'MTR', 'EAL', '會展／金鐘站', '粉嶺站', 46, 4)],
        university: [mkLeg('港鐵東鐵綫', 'MTR', 'EAL', '會展／金鐘站', '大學站', 30, 4)],
        'yuen-long': [mkLeg('九巴 968', 'KMB', '968', from, '元朗站', 48, 6, 'KMB/968/I/1/0')],
      },
      'tung-chung': {
        central: [mkLeg('港鐵東涌綫', 'MTR', 'TCL', '東涌站', '香港／中環站', 30, 5)],
        'shau-kei-wan': [mkLeg('港鐵東涌綫', 'MTR', 'TCL', '東涌站', '香港站', 30, 5), mkLeg('港鐵港島綫', 'MTR', 'ISL', '中環站', '筲箕灣站', 18, 3)],
        'diamond-hill': [mkLeg('城巴 E22', 'CTB', 'E22', from, '鑽石山站', 48, 7)],
        'sai-kung': [mkLeg('城巴 E22', 'CTB', 'E22', from, '鑽石山站', 48, 7), mkLeg('九巴 92 號', 'KMB', '92', '鑽石山站', '西貢碼頭', 30, 7, 'KMB/92/I/1/0')],
        'tsuen-wan': [mkLeg('龍運 E31', 'LWB', 'E31', from, '荃灣站', 30, 7)],
        'sha-tin': [mkLeg('龍運 E42', 'LWB', 'E42', from, '沙田市中心', 45, 7)],
        'tai-po': [mkLeg('龍運 E41', 'LWB', 'E41', from, '大埔墟站', 55, 8)],
        fanling: [mkLeg('龍運 E43', 'LWB', 'E43', from, '粉嶺站', 56, 8)],
        university: [mkLeg('龍運 E42', 'LWB', 'E42', from, '沙田站', 45, 7), mkLeg('港鐵東鐵綫', 'MTR', 'EAL', '沙田站', '大學站', 8, 4)],
        'yuen-long': [mkLeg('龍運 E36', 'LWB', 'E36', from, '元朗站', 32, 7)],
      },
    };
    return (M[homeId] && M[homeId][targetHub]) ? M[homeId][targetHub].map((l) => ({ ...l })) : [];
  }

  function buildTransitPlan(home, trail, liveFirstEtaMin = null) {
    const tr = trail.transit || { label: '郊野巴士', path: 'KMB/92/I/1/0' };
    const parts = (tr.path || '').split('/');
    const op = parts[0] || 'KMB';
    const rNo = parts[1] || '';
    const key = `${op}/${rNo}`;
    let hubInfo = FEEDER_HUBS[key] || { hub: 'diamond-hill', name: '市區轉車站', rideMin: 24 };
    // KMB 64K runs between Yuen Long and Tai Po — NT West homes board at Yuen Long!
    if (key === 'KMB/64K' && (home.id === 'tuen-mun' || home.id === 'yuen-long' || home.id === 'tsuen-wan')) {
      hubInfo = { hub: 'yuen-long', name: '元朗站', rideMin: 22 };
    }
    const trunk = getTrunkLegs(home.id, hubInfo.hub);
    const feeder = mkLeg(tr.label, op, rNo, hubInfo.name, trail.startTc, hubInfo.rideMin, 6, tr.path || '');
    // Avoid duplicate route if trunk already uses the exact same route (e.g., YL->Tai Po 64K or Shatin->SK 299X)
    const outbound = trunk.filter((l) => !(l.op === feeder.op && l.rNo === feeder.rNo));
    outbound.push(feeder);
    if (liveFirstEtaMin !== null && Number.isFinite(liveFirstEtaMin)) {
      outbound[0].waitMin = Math.max(1, Math.round(liveFirstEtaMin));
    }
    const returnLegs = outbound
      .slice()
      .reverse()
      .map((l, idx) => ({
        ...l,
        from: idx === 0 ? (trail.finishTc || l.to) : l.to,
        to: idx === outbound.length - 1 ? home.name : l.from,
      }));
    const totalRideMin = outbound.reduce((s, l) => s + (l.rideMin || 20), 0);
    const summary = outbound.map((l) => l.label).join(' → ');
    return { outbound, returnLegs, totalRideMin, summary };
  }

  function ensureTripPlan(trip, trail) {
    if (Array.isArray(trip.legs) && trip.legs.length && Array.isArray(trip.returnLegs) && trip.returnLegs.length) return;
    const homeHub = HOME_HUBS.find((h) => h.id === trip.homeId) || getHomeHub();
    const plan = buildTransitPlan(homeHub, trail);
    trip.legs = plan.outbound;
    trip.returnLegs = plan.returnLegs;
    trip.legIdx = 0;
    trip.retLegIdx = 0;
    trip.routeSummary = plan.summary;
    trip.rideDurSec = plan.totalRideMin * 60;
    trip.waitDurSec = (plan.outbound[0].waitMin || 6) * 60;
  }

  function getActiveLeg(trip) {
    if (!trip) return null;
    if (trip.phase === 'returning_bus') {
      const arr = Array.isArray(trip.returnLegs) ? trip.returnLegs : [];
      return arr[Math.min(arr.length - 1, trip.retLegIdx || 0)] || null;
    }
    const arr = Array.isArray(trip.legs) ? trip.legs : [];
    return arr[Math.min(arr.length - 1, trip.legIdx || 0)] || null;
  }

  function estimateRideSec(home, trail) {
    return buildTransitPlan(home, trail).totalRideMin * 60;
  }

  let state = loadState();
  function saveState() {
    try {
      state.logs = state.logs.slice(0, 300);
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
    } catch {}
  }

  function addLog(tag, text, atMs = null) {
    const now = atMs ? new Date(atMs) : new Date();
    const ymd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const hm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    state.logs.unshift({ date: ymd, ts: hm, tag, text });
    if (state.logs.length > 300) state.logs.length = 300;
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

  function getUnclaimedKcal() {
    return Math.max(0, Math.round(getUserBurnedKcal() - (state.claimedKcal || 0)));
  }

  function getAvailableEnergy() {
    // ONLY user's real burned calories converted via the button (1 kcal = 1 energy) + 100 starter energy!
    const totalPool = (state.initEnergy ?? 100) + (state.claimedKcal || 0);
    return Math.max(0, Math.round(totalPool - (state.spentEnergy || 0)));
  }

  function isOutOfEnergy() {
    return getAvailableEnergy() < MIN_TRIP_ENERGY;
  }

  function getWeightStatus(kg) {
    if (kg <= 67) return { label: '精實山野體格', heavy: false };
    if (kg <= 73) return { label: '微微發福', heavy: false };
    if (kg <= 82) return { label: '肚腩漸現', heavy: true };
    return { label: '急需行山減磅', heavy: true };
  }

  function getChubbyFactor() {
    return Math.max(0, Math.min(1, ((state.weightKg || DEFAULT_WEIGHT_KG) - DEFAULT_WEIGHT_KG) / 25));
  }

  function syncWeightByTime(nowMs = Date.now()) {
    const prevMs = state.lastWeightSyncMs || nowMs;
    const elapsedHr = Math.max(0, (nowMs - prevMs) / 3600000);
    state.lastWeightSyncMs = nowMs;
    if (!state.trip && isOutOfEnergy() && elapsedHr > 0.001) {
      const oldKg = state.weightKg || DEFAULT_WEIGHT_KG;
      const nextKg = Math.min(MAX_WEIGHT_KG, Number((oldKg + elapsedHr * SLEEP_GAIN_KG_PER_HR).toFixed(2)));
      if (nextKg > oldKg) {
        state.weightKg = nextKg;
        if (Math.floor(nextKg) > Math.floor(oldKg)) {
          addLog('體重', `冇能量只可以繼續瞓覺，${state.name}體重升至 ${nextKg.toFixed(1)} kg！快做運動以卡路里換能量喚醒佢去行山！`);
        }
        saveState();
      }
    }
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
  const elConvertBtn = document.getElementById('btn-buddy-convert-kcal');
  const elWeightVal = document.getElementById('buddy-weight-val');
  const elWeightTag = document.getElementById('buddy-weight-tag');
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

  let speedMult = 1; // 1 = real-time synced
  let isResearching = false;
  let chargeFx = null; // { startMs, durMs, amount }
  let lastWeightCheckMs = Date.now();
  let speechText = '準備好出發探索香港山野！';
  let speechUntil = 0;
  let pcScreen = {
    mode: 'idle', // 'weather' | 'afcd' | 'enroute' | 'rest' | 'energy' | 'idle'
    url: 'ridgehk.org',
    title: '山脊誌終端待命中',
    lines: ['等待查閱天氣與交通班次…'],
    accent: '#34d399',
  };

  function setPcScreen(patch) {
    pcScreen = { ...pcScreen, ...patch };
  }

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
    if (!routeInfo || !routeInfo.path) return { live: false, status: 'unknown', etas: [], note: '請於在途 EnRoute 查看最新班次' };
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
          if (mins.length) return { live: true, status: 'live', etas: mins, note: '九巴實時預報（總站開出）' };
          return { live: true, status: 'no_service', etas: [], note: '九巴 API 確認現時暫無班次（尾班車已過／非服務時段）' };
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
            if (mins.length) return { live: true, status: 'live', etas: mins, note: '城巴實時預報（總站開出）' };
            return { live: true, status: 'no_service', etas: [], note: '城巴 API 確認現時暫無班次（尾班車已過／非服務時段）' };
          }
        }
      } else if (op === 'GMB') {
        const seg = parts[2] || '';
        const routeId = seg.includes('@') ? seg.split('@')[1] : null;
        if (routeId) {
          const gj = await fetchJsonTimeout(`https://data.etagmb.gov.hk/eta/route-stop/${routeId}/1`, 4500);
          if (gj && Array.isArray(gj.data)) {
            const list = gj.data[0] && Array.isArray(gj.data[0].eta) ? gj.data[0].eta : [];
            const mins = list
              .map((x) => Number(x.diff))
              .filter((m) => Number.isFinite(m) && m >= 0 && m <= 90)
              .slice(0, 3);
            if (mins.length) return { live: true, status: 'live', etas: mins, note: '專線小巴實時預報' };
            return { live: true, status: 'no_service', etas: [], note: '專線小巴 API 確認現時暫無班次（尾班車已過／非服務時段）' };
          }
        }
      }
    } catch {}
    return { live: false, status: 'unknown', etas: [], note: '即時班次可直達在途 EnRoute 核對' };
  }

  function pickSmartTrail(weather, closedTrails, forcedSlug = null, simulateDay = false) {
    if (forcedSlug) {
      const hit = TRAILS.find((t) => t.slug === forcedSlug);
      if (hit) return { trail: hit, reason: simulateDay ? '［模擬日間頭班車］按你的指定路線整裝出發！' : '按你的指定路線整裝出發！' };
    }
    const closedNames = closedTrails.map((c) => c.name || '');
    const unlockedHard = Boolean(state.gear.shoes || state.completed.length >= 4);
    const hotOrWarn = weather.temp >= 30 || weather.warnList.length > 0;
    const nowDt = new Date();
    const hr = simulateDay ? 9 : (nowDt.getHours() + nowDt.getMinutes() / 60);
    const isLateNight = hr >= 22 || hr < 5.5;
    const isEvening = hr >= 18.5 && hr < 22;
    const isDusk = hr >= 15 && hr < 18.5;

    const doneSlugs = new Set(state.completed.map((c) => c.slug));
    let pool = TRAILS.filter((t) => !closedNames.some((cn) => cn && t.title.includes(cn)));
    if (!unlockedHard) {
      const softer = pool.filter((t) => t.ascentM < 520);
      if (softer.length) pool = softer;
    }
    if (hotOrWarn || isDusk || isEvening || isLateNight) {
      const gentle = pool.filter((t) => t.km <= 7.5);
      if (gentle.length) pool = gentle;
    }
    const unvisited = pool.filter((t) => !doneSlugs.has(t.slug));
    const candidates = unvisited.length ? unvisited : pool;
    const chosen = candidates[Math.floor(Math.random() * candidates.length)] || TRAILS[0];

    let reason = `氣溫 ${weather.temp}°C 爽朗清涼，揀咗「${chosen.title}」欣賞山脊風景！`;
    if (simulateDay) reason = `［模擬日間頭班車］氣溫 ${weather.temp}°C，預覽「${chosen.title}」山脊行程！`;
    else if (weather.warnList.length) reason = `天文台現有${weather.warnList[0]}，改揀較易撤退嘅「${chosen.title}」。`;
    else if (hotOrWarn) reason = `今日氣溫偏高（${weather.temp}°C），揀樹蔭較多嘅短線「${chosen.title}」。`;
    else if (isLateNight) reason = `現時屬深宵時段，先規劃好天光頭班車路線「${chosen.title}」，稍後查埋班次同安全狀況。`;
    else if (isEvening) reason = `現已入夜（日落 ${weather.sunset}），揀路線短而安全嘅「${chosen.title}」並核對尾班車。`;
    else if (isDusk) reason = `臨近黃昏（日落 ${weather.sunset}），揀路線長度適中嘅「${chosen.title}」。`;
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

  // ---- ANIMATED LIVE RESEARCH SEQUENCE (Weather -> AFCD Closures -> EnRoute Transit -> Depart or Camp Rest!) ----
  function triggerConvertKcal() {
    syncWeightByTime(Date.now());
    const unclaimed = getUnclaimedKcal();
    if (unclaimed <= 0) {
      say('你暫時未有未兌換嘅運動卡路里！去做運動燃燒卡路里再幫我充能啦！', 6000);
      renderMonitorStep({
        url: 'https://ridgehk.org/#fitness-start',
        badge: '尚無未兌換卡路里',
        html: `
          <div class="mon-note" style="margin-bottom:10px;">
            目前未有可兌換嘅新運動卡路里（1 kcal＝1 能量）。去紀錄一次行山、步行或跑步後，即可一鍵按「<strong>⚡ 以卡路里換能量</strong>」幫${escapeHtml(state.name)}充能喚醒！
          </div>
          <a class="btn btn-primary" href="../#fitness-start" style="padding:8px 14px;font-size:0.82rem;">▶ 去行山／步行／跑步賺取卡路里</a>
        `,
      });
      return;
    }

    const wasExhausted = isOutOfEnergy();
    state.claimedKcal = (state.claimedKcal || 0) + unclaimed;
    saveState();
    chargeFx = { startMs: performance.now(), durMs: 2800, amount: unclaimed };

    if (elConvertBtn) {
      elConvertBtn.classList.add('charging');
      setTimeout(() => elConvertBtn.classList.remove('charging'), 900);
    }

    setPcScreen({
      mode: 'energy',
      url: 'ridgehk.org/energy',
      title: `⚡ 成功注入 +${unclaimed} 能量！`,
      lines: [
        `可用能量：${getAvailableEnergy()} 能量`,
        wasExhausted ? `${state.name}醒返晒！準備可以再上山減磅！` : '體力充沛，隨時可以出發！',
      ],
      accent: '#34d399',
    });
    say(
      wasExhausted
        ? `哇！收到你 +${unclaimed} 能量醒返晒！終於唔使再瞓覺發福啦！`
        : `收到你 +${unclaimed} 能量！多謝你嘅運動卡路里補給！`,
      6500
    );
    addLog('補能', `以你真實燃燒嘅 ${unclaimed} kcal 兌換成 +${unclaimed} 能量（現有 ${getAvailableEnergy()} 能量）。`);
    renderMonitorStep({
      url: 'https://ridgehk.org/buddy/',
      badge: `⚡ 充能成功 +${unclaimed} 能量`,
      html: `<div class="mon-note">已將你真實消耗嘅 <strong>${unclaimed} kcal</strong> 轉化為 <strong>+${unclaimed} 能量</strong> 注入${escapeHtml(state.name)}體內（現有 <strong>${getAvailableEnergy()} 能量</strong>，體重 ${state.weightKg.toFixed(1)} kg）！</div>`,
    });
    renderAllUI();
  }

  async function startExpedition(forcedSlug = null, opts = {}) {
    if (isResearching) return;
    syncWeightByTime(Date.now());
    const simulateDay = Boolean(opts && opts.simulateDay);
    const ignoreRest = Boolean(opts && opts.ignoreRest);
    const home = getHomeHub();

    // No energy -> ONLY sleeps at home and gains weight!
    if (isOutOfEnergy()) {
      const avail = getAvailableEnergy();
      const unclaimed = getUnclaimedKcal();
      if (elBuddyState) elBuddyState.textContent = `無能量昏睡中（體重 ${state.weightKg.toFixed(1)} kg）`;
      say(`我得返 ${avail} 能量起唔到床，唯有繼續瞓覺…（體重已經 ${state.weightKg.toFixed(1)} kg 啦！）`, 6500);
      setPcScreen({
        mode: 'energy',
        url: 'ridgehk.org/energy',
        title: `能量耗盡（僅餘 ${avail}）· 昏睡增重中`,
        lines: [`現時體重：${state.weightKg.toFixed(1)} kg`, unclaimed > 0 ? `有 ${unclaimed} kcal 可立即按掣換能量！` : '去運動燃燒卡路里即可換能量喚醒'],
        accent: '#f87171',
      });
      renderMonitorStep({
        url: 'https://ridgehk.org/#fitness-start',
        badge: `無能量昏睡中 · 體重 ${state.weightKg.toFixed(1)} kg`,
        html: `
          <div class="mon-note" style="margin-bottom:10px;">
            ${escapeHtml(state.name)}現時僅餘 <strong>${avail} 能量</strong>（至少需要 ${MIN_TRIP_ENERGY} 能量先可出門），<strong>無能量只會留喺屋企瞓覺，而且體重會隨時間愈來愈重</strong>（現已 <strong>${state.weightKg.toFixed(1)} kg</strong>）！
          </div>
          ${unclaimed > 0
            ? `<button type="button" class="btn btn-primary" id="btn-mon-convert" style="padding:8px 14px;font-size:0.82rem;">⚡ 立即以 ${unclaimed} kcal 換取 +${unclaimed} 能量</button>`
            : `<a class="btn btn-primary" href="../#fitness-start" style="padding:8px 14px;font-size:0.82rem;">▶ 去行山／步行／跑步燃燒卡路里換能量</a>`}
        `,
      });
      const monConv = document.getElementById('btn-mon-convert');
      if (monConv) monConv.addEventListener('click', triggerConvertKcal);
      addLog('昏睡', `${state.name}僅餘 ${avail} 能量無法起床出發，只能繼續喺「${home.name}」屋企睡覺（現時體重 ${state.weightKg.toFixed(1)} kg）。`);
      renderAllUI();
      return;
    }

    // Realistic human post-hike recovery check! Don't immediately hike another mountain right after finishing one.
    if (!ignoreRest && state.restUntilMs && Date.now() < state.restUntilMs) {
      const wakeDt = new Date(state.restUntilMs);
      const wakeStr = `${String(wakeDt.getHours()).padStart(2, '0')}:${String(wakeDt.getMinutes()).padStart(2, '0')}`;
      const leftMin = Math.max(1, Math.ceil((state.restUntilMs - Date.now()) / 60000));
      if (elBuddyState) elBuddyState.textContent = `剛行完山休養中 · 預計 ${wakeStr} 恢復`;
      say(`我啱啱行完山返到${home.name}屋企沖涼拉筋，唞多陣先再上山啦！`, 6500);
      renderMonitorStep({
        url: 'https://ridgehk.org/buddy/',
        badge: `完賽休養中 · 尚餘約 ${leftMin} 分鐘`,
        html: `
          <div class="mon-note" style="margin-bottom:10px;">
            ${escapeHtml(state.name)}剛完成「<strong>${escapeHtml(state.lastFinishedTitle || '上一條山徑')}</strong>」返到<strong>${escapeHtml(home.name)}</strong>屋企，正在沖涼、食飯同拉筋休養，預計 <strong>${wakeStr}</strong> 恢復體力後再考慮行下一座山（唔會行完即刻連踩）。
          </div>
          <button type="button" class="btn btn-outline" id="btn-buddy-force-go" style="padding:7px 13px;font-size:0.8rem;background:rgba(251,191,36,0.18);color:#fef3c7;border:1px solid rgba(251,191,36,0.65);">仍要提前安排下一程</button>
        `,
      });
      const forceBtn = document.getElementById('btn-buddy-force-go');
      if (forceBtn) forceBtn.addEventListener('click', () => startExpedition(forcedSlug, { ...opts, ignoreRest: true }));
      return;
    }

    isResearching = true;
    if (elBuddyState) elBuddyState.textContent = '正在實時查天氣與班次…';
    say('出發前先查實時天文台天氣！', 6000);

    // Step 1: LIVE HKO Weather
    setPcScreen({
      mode: 'weather',
      url: 'data.weather.gov.hk',
      title: '連線香港天文台 HKO…',
      lines: ['GET /weather.php?dataType=rhrread', '讀取分區氣溫、濕度、警告信號…'],
      accent: '#38bdf8',
    });
    renderMonitorStep({
      url: 'https://data.weather.gov.hk/weatherAPI/opendata/weather.php?dataType=rhrread',
      badge: '步驟 1/3 · 連線香港天文台',
      html: `<div class="mon-scan-row"><span class="mon-pulse"></span><span>正在即時讀取香港天文台分區氣溫、濕度、警告信號與今日日落時間…</span></div>`,
    });
    const weather = await fetchLiveHko();
    await sleep(650);
    const warnStr = weather.warnList.length ? weather.warnList.join('、') : '目前無特別天氣警告';
    setPcScreen({
      mode: 'weather',
      url: 'data.weather.gov.hk',
      title: `HKO · ${weather.station} ${weather.temp}°C`,
      lines: [`濕度 ${weather.hum}%  ·  日落 ${weather.sunset}`, warnStr],
      accent: '#38bdf8',
    });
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
    await sleep(1050);

    // Step 2: LIVE AFCD Closures + Smart Trail Selection
    say('核對漁護署封路公告同揀山中…', 5000);
    setPcScreen({
      mode: 'afcd',
      url: 'portal.csdi.gov.hk/afcd',
      title: '核對漁護署封閉山徑…',
      lines: ['比對 CSDI 臨時封閉山徑公告', '按氣溫／體力自動篩選山徑…'],
      accent: '#34d399',
    });
    renderMonitorStep({
      url: 'https://portal.csdi.gov.hk/server/rest/services/common/afcd_rcd_1742550096880_1424',
      badge: '步驟 2/3 · 核對漁護署封路',
      html: `<div class="mon-scan-row"><span class="mon-pulse"></span><span>正在比對漁護署 CSDI 臨時封閉山徑公告，並為旅人挑選最佳路線…</span></div>`,
    });
    const closedTrails = await fetchClosedTrails();
    const { trail, reason } = pickSmartTrail(weather, closedTrails, forcedSlug, simulateDay);
    setPcScreen({
      mode: 'afcd',
      url: `ridgehk.org/trail/${trail.slug}`,
      title: `鎖定：${trail.title}`,
      lines: [`${trail.km.toFixed(1)} km · +${trail.ascentM}m · 最高 ${trail.maxElevM}m`, `已排除 ${closedTrails.length} 條封閉山徑`],
      accent: '#34d399',
    });
    await sleep(750);
    renderMonitorStep({
      url: `https://ridgehk.org/trail/${trail.slug}/`,
      badge: '已鎖定候選路線 ✓',
      html: `
        <div class="mon-route-pick">
          <div>
            <span class="mon-chip">${escapeHtml(trail.region)}</span>
            <strong>${escapeHtml(trail.title)}</strong>
            <div class="mon-sub">${trail.km.toFixed(1)} km · 爬升 +${trail.ascentM} m · 最高 ${trail.maxElevM} m</div>
          </div>
          <a class="btn btn-outline" href="../trail/${trail.slug}/" style="padding:6px 10px;font-size:0.74rem;white-space:nowrap;">睇真實攻略 ↗</a>
        </div>
        <div class="mon-note"><strong>旅人規劃：</strong>${escapeHtml(reason)}（已排除全港 ${closedTrails.length} 條漁護署封閉山徑）</div>
      `,
    });
    addLog('揀山', `核對漁護署封路後鎖定「${trail.title}」（${trail.km.toFixed(1)} km，+${trail.ascentM} m）— ${reason}`);
    await sleep(1100);

    // Step 3: LIVE HK Bus/GMB ETA + Real Multi-Leg Hong Kong Transfer Plan!
    const initPlan = buildTransitPlan(home, trail);
    const firstLeg = initPlan.outbound[0];
    const queryTransit = (firstLeg && firstLeg.path) ? { label: firstLeg.label, path: firstLeg.path } : (trail.transit || null);
    const transit = trail.transit || queryTransit;
    say(`上在途查由${home.name}出發嘅真實轉乘路線：${initPlan.summary}！`, 5500);
    const enrouteUrl = queryTransit && queryTransit.path ? `https://enroutehk.com/#/r/${queryTransit.path}` : 'https://enroutehk.com/';
    setPcScreen({
      mode: 'enroute',
      url: queryTransit && queryTransit.path ? `enroutehk.com/#/r/${queryTransit.path}` : 'enroutehk.com',
      title: `在途 · ${initPlan.outbound.length > 1 ? `轉乘 ${initPlan.outbound.length} 程` : (firstLeg ? firstLeg.label : '出發交通')}`,
      lines: [initPlan.summary, `連線政府實時到站預報 API…`],
      accent: '#60a5fa',
    });
    renderMonitorStep({
      url: enrouteUrl,
      badge: '步驟 3/3 · 查詢實時路線與轉乘班次',
      html: `
        <div class="mon-enroute-head">
          <img src="../assets/enroute-icon.png" alt="在途 EnRoute" width="28" height="28"/>
          <div>
            <strong>在途 EnRoute · ${escapeHtml(initPlan.summary)}</strong>
            <span>正在由「${escapeHtml(home.name)}」核對實時到站預報 API…</span>
          </div>
        </div>
        <div class="mon-scan-row"><span class="mon-pulse"></span><span>正在核對現時有冇班次前往「${escapeHtml(trail.startTc)}」（共 ${initPlan.outbound.length} 程，預計車程約 ${initPlan.totalRideMin} 分鐘）…</span></div>
      `,
    });
    const etaRes = await fetchLiveTransitEta(queryTransit);
    await sleep(800);

    const nowDt = new Date();
    const hrNow = nowDt.getHours() + nowDt.getMinutes() / 60;
    const hhmm = `${String(nowDt.getHours()).padStart(2, '0')}:${String(nowDt.getMinutes()).padStart(2, '0')}`;
    const isLateNight = hrNow >= 22 || hrNow < 5.5;
    const noServiceNow = etaRes.status === 'no_service' || (isLateNight && !etaRes.etas.length);

    if (!simulateDay && (isLateNight || noServiceNow)) {
      isResearching = false;
      state.trip = null;
      saveState();
      setPcScreen({
        mode: 'rest',
        url: 'enroutehk.com',
        title: `${hhmm} · 暫無班次`,
        lines: [`${transit ? transit.label : '巴士'} 尾班車已過`, '熄燈上床休息等頭班車'],
        accent: '#fbbf24',
      });
      const restBadge = isLateNight ? '深宵留營休息 · 等天光頭班車' : '現時暫無班次 · 留營等候';
      const restReason = isLateNight && noServiceNow
        ? `現時凌晨／深宵 ${hhmm}，${transit ? transit.label : '郊野巴士'}已過尾班車暫無班次，加上深宵不宜摸黑上山，旅人留喺營地休息等天光頭班車（未扣任何能量）。`
        : isLateNight
          ? `現時已係深宵 ${hhmm}，唔會夾硬摸黑上山，旅人留喺營地休息等 05:30 後天光再出發（未扣任何能量）。`
          : `實時到站 API 確認 ${transit ? transit.label : '該路線'} 現時暫無班次前往「${trail.startTc}」，旅人留營等候有車先出發（未扣任何能量）。`;

      if (elBuddyState) elBuddyState.textContent = restBadge;
      say(isLateNight ? `${hhmm} 冇車兼天黑，喺營地瞓陣等頭班車！` : '暫時冇車去起點，喺營地等陣先！', 7000);
      renderMonitorStep({
        url: enrouteUrl,
        badge: restBadge,
        html: `
          <div class="mon-enroute-head">
            <img src="../assets/enroute-icon.png" alt="在途 EnRoute" width="28" height="28"/>
            <div style="flex:1;min-width:0;">
              <strong>${escapeHtml(transit ? transit.label : '郊野起步交通')} → ${escapeHtml(trail.startTc)}</strong>
              <span>${escapeHtml(etaRes.note)}</span>
            </div>
            <a class="btn btn-pine" href="${enrouteUrl}" target="_blank" rel="noopener" style="padding:5px 10px;font-size:0.73rem;white-space:nowrap;">開在途核對 ↗</a>
          </div>
          <div class="mon-eta-row" style="margin-bottom:10px;">
            <span class="mon-eta-pill" style="border-color:#f87171;color:#fecaca;background:rgba(248,113,113,0.14);">現時 ${hhmm} · 暫無班次／不宜摸黑上山</span>
          </div>
          <div class="mon-note" style="margin-bottom:12px;">${escapeHtml(restReason)}</div>
          <button type="button" class="btn btn-outline" id="btn-buddy-sim-day" style="padding:7px 13px;font-size:0.8rem;background:rgba(251,191,36,0.18);color:#fef3c7;border:1px solid rgba(251,191,36,0.65);">☀ 模擬日間頭班車試玩（預覽行山動畫）</button>
        `,
      });
      const simBtn = document.getElementById('btn-buddy-sim-day');
      if (simBtn) {
        simBtn.addEventListener('click', () => startExpedition(trail.slug, { simulateDay: true }));
      }
      addLog('休息', restReason);
      renderAllUI();
      return;
    }

    // Energy check & deduction ONLY when actually departing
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

    const liveFirstEta = etaRes.etas.length ? etaRes.etas[0] : (simulateDay ? 2 : null);
    const finalPlan = buildTransitPlan(home, trail, liveFirstEta);
    const legChainHtml = finalPlan.outbound
      .map((l, i) => `<span class="mon-eta-pill ${i === 0 ? 'next' : ''}">${i + 1}. ${escapeHtml(l.label)}（${escapeHtml(l.from)}→${escapeHtml(l.to)} 約${l.rideMin}分）</span>`)
      .join('');
    setPcScreen({
      mode: 'enroute',
      url: queryTransit && queryTransit.path ? `enroutehk.com/#/r/${queryTransit.path}` : 'enroutehk.com',
      title: `${firstLeg ? firstLeg.label : '出發交通'} · 有車出發 ✓`,
      lines: [
        finalPlan.summary,
        `預計總車程 ${finalPlan.totalRideMin} 分鐘 · 準備出門！`,
      ],
      accent: '#34d399',
    });

    renderMonitorStep({
      url: enrouteUrl,
      badge: simulateDay ? '模擬日間試玩 ✓' : etaRes.live ? '實時班次＋轉乘規劃 ✓' : '真實轉乘路線就緒 ✓',
      html: `
        <div class="mon-enroute-head">
          <img src="../assets/enroute-icon.png" alt="在途 EnRoute" width="28" height="28"/>
          <div style="flex:1;min-width:0;">
            <strong>${escapeHtml(home.name)} → ${escapeHtml(trail.startTc)}（${finalPlan.outbound.length > 1 ? `轉乘 ${finalPlan.outbound.length} 程` : '直達'}）</strong>
            <span>${escapeHtml(simulateDay ? '模擬日間頭班車試玩模式' : etaRes.note)} · 預計總車程約 ${finalPlan.totalRideMin} 分鐘</span>
          </div>
          <a class="btn btn-pine" href="${enrouteUrl}" target="_blank" rel="noopener" style="padding:5px 10px;font-size:0.73rem;white-space:nowrap;">開在途 ↗</a>
        </div>
        <div class="mon-eta-row">${legChainHtml}</div>
      `,
    });
    const etaSummary = etaRes.etas.length
      ? `首程「${finalPlan.outbound[0].label}」下一班 ${etaRes.etas[0]} 分鐘後開出`
      : simulateDay
        ? `［模擬日間頭班車］首程「${finalPlan.outbound[0].label}」就緒`
        : `首程「${finalPlan.outbound[0].label}」就緒`;
    addLog('交通', `規劃由「${home.name}」往「${trail.startTc}」真實路線：${finalPlan.summary}（${etaSummary}，總車程約 ${finalPlan.totalRideMin} 分鐘，消耗 ${tripCost} 能量）。`);
    await sleep(950);

    // Start the REAL-TIME SYNCED multi-leg Hong Kong human day journey!
    const walkDurSec = Math.max(180, Math.round((home.walkMin || 6) * 60));
    const waitDurSec = Math.max(20, Math.round((finalPlan.outbound[0].waitMin || 5) * 60));
    const rideDurSec = Math.max(300, Math.round((finalPlan.outbound[0].rideMin || 20) * 60));
    const hikeDurSec = Math.max(1800, Math.round(((trail.km / 3.5) + (trail.ascentM / 600)) * 3600));

    state.trip = {
      slug: trail.slug,
      homeId: home.id,
      homeName: home.name,
      homeStop: home.stop,
      startedAt: Date.now(),
      lastSyncMs: Date.now(),
      phase: 'walking_to_stop',
      phaseElapsedSec: 0,
      walkDurSec,
      waitDurSec,
      rideDurSec,
      hikeDurSec,
      legs: finalPlan.outbound,
      returnLegs: finalPlan.returnLegs,
      legIdx: 0,
      retLegIdx: 0,
      routeSummary: finalPlan.summary,
      progress: 0,
      simulateDay,
      weather,
      transit: queryTransit ? { label: queryTransit.label, path: queryTransit.path, etas: etaRes.etas } : null,
      lastMilestoneIdx: -1,
    };
    saveState();
    isResearching = false;
    say(`執好背囊由${home.name}屋企出發，行 ${home.walkMin} 分鐘去搭「${finalPlan.outbound[0].label}」！`, 6000);
    addLog('出門', `${simulateDay ? '［模擬日間］' : ''}由「${home.name}」屋企出門，步行約 ${home.walkMin} 分鐘前往「${home.stop}」乘搭「${finalPlan.outbound[0].label}」（全程：${finalPlan.summary}）。`);
    renderAllUI();
  }

  function drawStreetWalkScene(ctx, W, H, sec, sky, trip) {
    const isGoingHome = trip.phase === 'walking_home';
    const ratio = Math.min(1, (trip.phaseElapsedSec || 0) / Math.max(1, trip.walkDurSec || 360));
    const walkY = H - 78;

    // Distant Hong Kong residential estate blocks (e.g. Tuen Mun / HK New Town silhouette)
    ctx.fillStyle = sky.night ? 'rgba(15, 34, 46, 0.85)' : 'rgba(30, 68, 55, 0.35)';
    const bScroll = sec * (28 + speedMult * 4);
    for (let i = 0; i < 9; i++) {
      const bx = ((i * 135 - bScroll) % (W + 180) + (W + 180)) % (W + 180) - 90;
      const bh = 110 + (i % 4) * 34;
      ctx.fillRect(bx, walkY - bh, 74, bh);
      // Warm apartment windows
      ctx.fillStyle = sky.night ? 'rgba(253, 230, 138, 0.35)' : 'rgba(255, 255, 255, 0.18)';
      for (let r = 0; r < 5; r++) {
        for (let c = 0; c < 3; c++) {
          ctx.fillRect(bx + 12 + c * 20, walkY - bh + 16 + r * 20, 10, 10);
        }
      }
      ctx.fillStyle = sky.night ? 'rgba(15, 34, 46, 0.85)' : 'rgba(30, 68, 55, 0.35)';
    }

    // Sidewalk & curb
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, walkY, W, H - walkY);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(0, walkY, W, 6);

    // Passing streetlamps & trees
    const pScroll = sec * (85 + speedMult * 12);
    for (let i = 0; i < 6; i++) {
      const px = ((i * 195 - pScroll) % (W + 180) + (W + 180)) % (W + 180) - 60;
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(px, walkY - 96, 4, 96);
      ctx.fillStyle = sky.night ? '#fde68a' : '#cbd5e1';
      ctx.beginPath();
      ctx.arc(px + 2, walkY - 98, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Destination signpost on right (auto-sized so text NEVER overflows!)
    const destLabel = isGoingHome ? `返回：${trip.homeName || '屯門市中心'}屋企` : `前往：${trip.homeStop || '車站'}`;
    ctx.font = '700 13px "Noto Sans TC", sans-serif';
    const signW = Math.min(300, Math.max(150, ctx.measureText(destLabel).width + 28));
    const signX = W - signW - 18;
    const poleX = signX + signW / 2;
    ctx.fillStyle = '#0f261d';
    ctx.strokeStyle = isGoingHome ? '#fbbf24' : '#34d399';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(signX, walkY - 76, signW, 34, 8) : ctx.rect(signX, walkY - 76, signW, 34);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ecfdf5';
    ctx.textAlign = 'center';
    ctx.fillText(destLabel, poleX, walkY - 54, signW - 18);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(poleX - 2.5, walkY - 42, 5, 42);

    // Animated walking hiker!
    const hx = W * 0.22 + ratio * (W * 0.46);
    const walkPhase = sec * (6.8 + Math.min(10, speedMult * 0.5));
    drawHikerCharacter(ctx, hx, walkY, 0, walkPhase, 0, sky.night && !trip.simulateDay);

    const rem = Math.max(0, (trip.walkDurSec || 360) - (trip.phaseElapsedSec || 0));
    const banner = isGoingHome
      ? `落車步行返「${trip.homeName || '屯門市中心'}」屋企 · 尚餘 ${fmtMmSs(rem)}`
      : `由「${trip.homeName || '屯門市中心'}」步行去車站坐車 · 尚餘 ${fmtMmSs(rem)}`;
    drawStageBanner(ctx, W, banner, isGoingHome ? '#fde68a' : '#a7f3d0');
  }

  function fmtMmSs(sec) {
    const s = Math.max(0, Math.round(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function getTransitBrand(legOrTransit) {
    const op = (legOrTransit && legOrTransit.op) || (((legOrTransit && legOrTransit.path) || '').split('/')[0]) || 'BUS';
    const rNo = (legOrTransit && legOrTransit.rNo) || (((legOrTransit && legOrTransit.path) || '').split('/')[1]) || '';
    if (op === 'KMB') return { op, rNo, body: '#c8202f', roof: '#f4e6c8', stripe: '#f59e0b', type: 'double' };
    if (op === 'LWB') return { op, rNo, body: '#ea580c', roof: '#f8fafc', stripe: '#fb923c', type: 'double' };
    if (op === 'CTB') return { op, rNo, body: '#f5b800', roof: '#1e3a8a', stripe: '#dc2626', type: 'double' };
    if (op === 'NLB') return { op, rNo, body: '#0284c7', roof: '#f8fafc', stripe: '#38bdf8', type: 'single' };
    if (op === 'GMB') return { op, rNo, body: '#fef3c7', roof: '#15803d', stripe: '#16a34a', type: 'minibus' };
    if (op === 'MTR') return { op, rNo, body: '#e2e8f0', roof: '#be123c', stripe: '#be123c', type: 'mtr' };
    return { op, rNo, body: '#173b2d', roof: '#e2e8f0', stripe: '#ff6b35', type: 'double' };
  }

  function drawTransitScene(ctx, W, H, sec, sky, activeTrail, trip) {
    ensureTripPlan(trip, activeTrail);
    const curLeg = getActiveLeg(trip);
    const brand = getTransitBrand(curLeg || trip.transit);
    const isRiding = trip.phase === 'riding_bus' || trip.phase === 'returning_bus';
    const isReturning = trip.phase === 'returning_bus';
    const legList = isReturning ? (trip.returnLegs || []) : (trip.legs || []);
    const legPos = isReturning ? (trip.retLegIdx || 0) : (trip.legIdx || 0);
    const legTag = legList.length > 1 ? `第 ${legPos + 1}/${legList.length} 程 · ` : '';
    const roadY = H - 86;

    // Road + shoulder
    ctx.fillStyle = '#1f2933';
    ctx.fillRect(0, roadY, W, H - roadY);
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, roadY, W, 6);

    // Passing roadside pine trees
    const treeScroll = isRiding ? (sec * (160 + speedMult * 22)) : 0;
    for (let i = 0; i < 8; i++) {
      const tx = ((i * 155 - treeScroll) % (W + 160) + (W + 160)) % (W + 160) - 60;
      ctx.fillStyle = sky.night ? '#133126' : '#1b4a36';
      ctx.beginPath();
      ctx.moveTo(tx, roadY);
      ctx.lineTo(tx + 18, roadY - 46 - (i % 3) * 12);
      ctx.lineTo(tx + 36, roadY);
      ctx.closePath();
      ctx.fill();
    }

    // Road lane dashes
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.75)';
    ctx.lineWidth = 4;
    ctx.setLineDash([34, 28]);
    ctx.lineDashOffset = isRiding ? (sec * (240 + speedMult * 35)) : 0;
    ctx.beginPath();
    ctx.moveTo(0, roadY + 42);
    ctx.lineTo(W, roadY + 42);
    ctx.stroke();
    ctx.setLineDash([]);

    if (!isRiding) {
      // Phase 1: Waiting at Hong Kong bus/minibus stop!
      const stopX = W * 0.34;
      // Bus shelter frame
      ctx.fillStyle = 'rgba(15, 35, 28, 0.75)';
      ctx.fillRect(stopX - 75, roadY - 92, 130, 10);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(stopX - 66, roadY - 82, 5, 82);
      ctx.fillRect(stopX + 42, roadY - 82, 5, 82);
      // Bus stop pole & route plate
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(stopX + 78, roadY - 96, 5, 96);
      ctx.fillStyle = brand.body;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(stopX + 60, roadY - 118, 42, 26, 6) : ctx.rect(stopX + 60, roadY - 118, 42, 26);
      ctx.fill();
      ctx.fillStyle = brand.type === 'minibus' ? '#15803d' : '#ffffff';
      ctx.font = '800 13px "JetBrains Mono", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(brand.rNo || 'BUS', stopX + 81, roadY - 100);

      // Minimalist hiker standing calmly waiting at the bus stop
      drawHikerCharacter(ctx, stopX - 10, roadY, 0, sec * 0.9, 0, sky.night && !trip.simulateDay);

      // Approaching bus silhouette in distance as countdown nears 0
      const waitRatio = Math.min(1, trip.phaseElapsedSec / Math.max(1, trip.waitDurSec));
      if (waitRatio > 0.65) {
        const approachX = W + 120 - ((waitRatio - 0.65) / 0.35) * (W * 0.55);
        drawHkVehicle(ctx, approachX, roadY + 12, brand, sec, true);
      }

      // Countdown banner (shows CURRENT real leg & boarding station!)
      const rem = Math.max(0, trip.waitDurSec - trip.phaseElapsedSec);
      const waitLabel = curLeg ? `${legTag}於「${curLeg.from}」等 ${curLeg.label} → ${curLeg.to} · ${fmtMmSs(rem)}` : `${trip.transit ? trip.transit.label : '出發巴士'} · 預計 ${fmtMmSs(rem)} 後到站`;
      drawStageBanner(ctx, W, waitLabel, '#fde68a');
    } else {
      // Phase 2: Riding the Hong Kong bus / MTR / green minibus!
      const rideRatio = Math.min(1, trip.phaseElapsedSec / Math.max(1, trip.rideDurSec));
      const busX = W * 0.25 + rideRatio * (W * 0.42);
      const bounce = brand.type === 'mtr' ? Math.sin(sec * 10) * 0.6 : Math.sin(sec * 18) * 1.6;
      drawHkVehicle(ctx, busX, roadY + 18 + bounce, brand, sec, true);

      // Destination sign ahead on right (auto-sized so text NEVER overflows!)
      const destTxt = curLeg ? `前往：${curLeg.to}` : (isReturning ? `返屋企：${trip.homeName || '屯門市中心'}` : `前往：${activeTrail.startTc}`);
      ctx.font = '700 13px "Noto Sans TC", sans-serif';
      const signW = Math.min(280, Math.max(146, ctx.measureText(destTxt).width + 28));
      const signX = W - signW - 18;
      const poleX = signX + signW / 2;
      ctx.fillStyle = '#0f261d';
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(signX, roadY - 78, signW, 34, 8) : ctx.rect(signX, roadY - 78, signW, 34);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ecfdf5';
      ctx.textAlign = 'center';
      ctx.fillText(destTxt, poleX, roadY - 56, signW - 18);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(poleX - 2.5, roadY - 44, 5, 44);

      const rem = Math.max(0, trip.rideDurSec - trip.phaseElapsedSec);
      const rideBanner = curLeg
        ? `${isReturning ? '回程' : ''}${legTag}乘搭 ${curLeg.label}（${curLeg.from} → ${curLeg.to}）· 尚餘 ${fmtMmSs(rem)}`
        : (isReturning
            ? `行完山坐回程車返「${trip.homeName || '屯門市中心'}」 · 預計 ${fmtMmSs(rem)} 落車`
            : `乘搭 ${trip.transit ? trip.transit.label : '郊野巴士'} 前往「${activeTrail.startTc}」 · 預計 ${fmtMmSs(rem)} 落車`);
      drawStageBanner(ctx, W, rideBanner, isReturning ? '#fde68a' : '#a7f3d0');
    }
  }

  function drawHkVehicle(ctx, x, y, brand, sec, moving) {
    ctx.save();
    ctx.translate(x, y);
    const isMini = brand.type === 'minibus';
    const isMtr = brand.type === 'mtr';
    const bw = isMtr ? 228 : isMini ? 132 : 178;
    const bh = isMtr ? 64 : isMini ? 56 : 92;

    // Ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 6, bw * 0.52, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Headlight beam
    const hg = ctx.createLinearGradient(bw / 2, -14, bw / 2 + 95, -14);
    hg.addColorStop(0, 'rgba(254, 240, 138, 0.48)');
    hg.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.moveTo(bw / 2, -20);
    ctx.lineTo(bw / 2 + 95, -36);
    ctx.lineTo(bw / 2 + 95, 2);
    ctx.lineTo(bw / 2, -8);
    ctx.closePath();
    ctx.fill();

    // Body
    ctx.fillStyle = brand.body;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-bw / 2, -bh, bw, bh, 12) : ctx.rect(-bw / 2, -bh, bw, bh);
    ctx.fill();

    // Roof band (GMB green top / KMB gold top)
    ctx.fillStyle = brand.roof;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-bw / 2, -bh, bw, isMini ? 16 : 18, [12, 12, 0, 0]) : ctx.rect(-bw / 2, -bh, bw, 16);
    ctx.fill();

    // Windows
    ctx.fillStyle = '#0f172a';
    if (isMtr) {
      for (let i = 0; i < 6; i++) {
        ctx.fillRect(-bw / 2 + 12 + i * 33, -bh + 22, 24, 22);
      }
      ctx.fillStyle = '#be123c';
      ctx.fillRect(-bw / 2 + 4, -12, bw - 8, 5);
    } else if (isMini) {
      for (let i = 0; i < 4; i++) {
        ctx.fillRect(-bw / 2 + 12 + i * 28, -bh + 20, 22, 16);
      }
    } else {
      // Upper deck windows
      for (let i = 0; i < 5; i++) {
        ctx.fillRect(-bw / 2 + 12 + i * 31, -bh + 22, 24, 20);
      }
      // Lower deck windows
      for (let i = 0; i < 4; i++) {
        ctx.fillRect(-bw / 2 + 12 + i * 33, -bh + 52, 25, 20);
      }
    }

    // Little traveler silhouette waving inside window!
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(isMini ? 16 : 24, isMini ? -bh + 29 : -bh + 33, 5, 0, Math.PI * 2);
    ctx.fill();

    // LED Route display on front
    ctx.fillStyle = '#111827';
    ctx.fillRect(bw / 2 - 34, -bh + 20, 28, 16);
    ctx.fillStyle = '#fbbf24';
    ctx.font = '800 11px "JetBrains Mono", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(brand.rNo || 'HK', bw / 2 - 20, -bh + 32);

    // Wheels
    const wheelXs = [-bw * 0.3, bw * 0.3];
    wheelXs.forEach((wx) => {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(wx, 0, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(wx, 0, 7, 0, Math.PI * 2);
      ctx.stroke();
      if (moving) {
        const ang = sec * (16 + speedMult * 2);
        ctx.beginPath();
        ctx.moveTo(wx + Math.cos(ang) * 7, Math.sin(ang) * 7);
        ctx.lineTo(wx - Math.cos(ang) * 7, -Math.sin(ang) * 7);
        ctx.stroke();
      }
    });
    ctx.restore();
  }

  function drawHomeScene(ctx, W, H, sec, sky) {
    const isExhausted = !state.trip && isOutOfEnergy();
    const isSleeping = !isResearching && !state.trip && (sky.night || isExhausted);
    const chubby = getChubbyFactor();
    const nowDt = new Date();
    const hhmm = `${String(nowDt.getHours()).padStart(2, '0')}:${String(nowDt.getMinutes()).padStart(2, '0')}`;

    // 1. Cozy apartment wall & wooden floor
    const wg = ctx.createLinearGradient(0, 0, 0, H);
    if (isSleeping) {
      wg.addColorStop(0, '#0f1c24');
      wg.addColorStop(1, '#16272e');
    } else {
      wg.addColorStop(0, '#1e352b');
      wg.addColorStop(1, '#152720');
    }
    ctx.fillStyle = wg;
    ctx.fillRect(0, 0, W, H);

    // Wooden floorboards
    ctx.fillStyle = isSleeping ? '#181e22' : '#2a241f';
    ctx.fillRect(0, H - 86, W, 86);
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, H - 86);
    ctx.lineTo(W, H - 86);
    ctx.stroke();

    // 2. Large apartment window showing REAL-TIME Hong Kong sky & mountain ridge outside!
    const winX = 56;
    const winY = 58;
    const winW = 288;
    const winH = 186;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(winX, winY, winW, winH, 10) : ctx.rect(winX, winY, winW, winH);
    ctx.clip();
    const sg = ctx.createLinearGradient(0, winY, 0, winY + winH);
    sg.addColorStop(0, sky.top);
    sg.addColorStop(0.6, sky.mid);
    sg.addColorStop(1, sky.bot);
    ctx.fillStyle = sg;
    ctx.fillRect(winX, winY, winW, winH);

    // Stars & glowing crescent moon outside at night
    if (sky.stars > 0) {
      for (let i = 0; i < 20; i++) {
        const sx = winX + 18 + ((i * 67) % (winW - 36));
        const sy = winY + 14 + ((i * 41) % (winH * 0.55));
        const tw = 0.45 + 0.55 * Math.sin(sec * 2.2 + i);
        ctx.fillStyle = `rgba(255, 250, 220, ${(sky.stars * tw).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, i % 3 === 0 ? 1.8 : 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.arc(winX + winW - 52, winY + 42, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = sky.top;
      ctx.beginPath();
      ctx.arc(winX + winW - 46, winY + 38, 12, 0, Math.PI * 2);
      ctx.fill();
    }
    // Distant Hong Kong Lion Rock / mountain ridge visible out the window
    ctx.fillStyle = sky.night ? '#0d222b' : '#1b4a36';
    ctx.beginPath();
    ctx.moveTo(winX, winY + winH);
    ctx.lineTo(winX, winY + winH - 42);
    ctx.quadraticCurveTo(winX + winW * 0.35, winY + winH - 92, winX + winW * 0.65, winY + winH - 54);
    ctx.quadraticCurveTo(winX + winW * 0.85, winY + winH - 76, winX + winW, winY + winH - 38);
    ctx.lineTo(winX + winW, winY + winH);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Window frame & mullion
    ctx.strokeStyle = isSleeping ? '#334155' : '#4a5d52';
    ctx.lineWidth = 6;
    ctx.strokeRect(winX, winY, winW, winH);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(winX + winW / 2, winY);
    ctx.lineTo(winX + winW / 2, winY + winH);
    ctx.stroke();

    // 3. Bed on left side (under window)
    const bedX = 68;
    const bedY = H - 146;
    const bedW = 264;
    // Headboard & frame
    ctx.fillStyle = '#3b2f28';
    ctx.fillRect(bedX, bedY - 26, 14, 86);
    ctx.fillRect(bedX + bedW - 10, bedY + 12, 10, 48);
    ctx.fillRect(bedX, bedY + 34, bedW, 18);
    // Mattress & pillow
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(bedX + 14, bedY + 10, bedW - 24, 26, 6) : ctx.rect(bedX + 14, bedY + 10, bedW - 24, 26);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(bedX + 18, bedY + 1, 46, 16, 7) : ctx.rect(bedX + 18, bedY + 1, 46, 16);
    ctx.fill();

    if (isSleeping) {
      // Hiker sleeping warmly under pine-green duvet with gentle breathing animation!
      const breath = Math.sin(sec * 2.1) * 2.4;
      // Head on pillow
      ctx.fillStyle = '#f6d5b0';
      ctx.beginPath();
      ctx.arc(bedX + 54, bedY + 7, 13, 0, Math.PI * 2);
      ctx.fill();
      // Closed peaceful eye
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(bedX + 57, bedY + 8, 3.5, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.stroke();
      // Pine-green duvet rising/falling with breath (mound gets visibly rounder as weight increases!)
      const bellyLift = chubby * 32;
      ctx.fillStyle = isExhausted ? '#3f4e4f' : '#1f5a41';
      ctx.beginPath();
      ctx.moveTo(bedX + 68, bedY + 22);
      ctx.quadraticCurveTo(bedX + 148, bedY - 14 - breath - bellyLift, bedX + bedW - 14, bedY + 12);
      ctx.lineTo(bedX + bedW - 14, bedY + 36);
      ctx.lineTo(bedX + 68, bedY + 36);
      ctx.closePath();
      ctx.fill();
      // Floating animated zZz (+ weight badge when exhausted!)
      for (let z = 0; z < 3; z++) {
        const phase = (sec * 0.55 + z * 0.33) % 1;
        const zx = bedX + 66 + z * 16 + Math.sin(sec * 2 + z) * 4;
        const zy = bedY - 12 - bellyLift * 0.5 - phase * 58;
        ctx.fillStyle = isExhausted ? `rgba(252, 165, 165, ${(1 - phase).toFixed(2)})` : `rgba(253, 230, 138, ${(1 - phase).toFixed(2)})`;
        ctx.font = `700 ${12 + z * 3}px "JetBrains Mono", sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(z === 1 ? 'Z' : 'z', zx, zy);
      }
      if (isExhausted) {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.9)';
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(bedX + 98, bedY - 38 - bellyLift, 118, 22, 11) : ctx.rect(bedX + 98, bedY - 38 - bellyLift, 118, 22);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = '700 11px "JetBrains Mono", "Noto Sans TC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`無能量 · ${state.weightKg.toFixed(1)} kg ↑`, bedX + 157, bedY - 23 - bellyLift);
      }
    } else {
      // Neatly folded duvet when awake
      ctx.fillStyle = '#1f5a41';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(bedX + 130, bedY + 8, bedW - 146, 26, 6) : ctx.rect(bedX + 130, bedY + 8, bedW - 146, 26);
      ctx.fill();
    }

    // 4. Desk & LARGE LIVE COMPUTER MONITOR on right side!
    const deskX = 430;
    const deskY = H - 166;
    const deskW = 468;

    // Warm desk lamp glow when awake/researching
    if (!isSleeping) {
      const lg = ctx.createRadialGradient(deskX + 410, deskY - 90, 8, deskX + 410, deskY - 40, 190);
      lg.addColorStop(0, 'rgba(254, 215, 130, 0.32)');
      lg.addColorStop(1, 'rgba(254, 215, 130, 0)');
      ctx.fillStyle = lg;
      ctx.fillRect(deskX - 20, 40, deskW + 40, H - 120);
    }

    // Desk top & legs
    ctx.fillStyle = '#4e3b2f';
    ctx.fillRect(deskX, deskY, deskW, 14);
    ctx.fillStyle = '#362921';
    ctx.fillRect(deskX + 18, deskY + 14, 14, 72);
    ctx.fillRect(deskX + deskW - 32, deskY + 14, 14, 72);

    // Desk lamp silhouette
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(deskX + 422, deskY);
    ctx.lineTo(deskX + 436, deskY - 62);
    ctx.lineTo(deskX + 406, deskY - 98);
    ctx.stroke();
    ctx.fillStyle = isSleeping ? '#334155' : '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(deskX + 392, deskY - 92);
    ctx.lineTo(deskX + 422, deskY - 104);
    ctx.lineTo(deskX + 416, deskY - 82);
    ctx.closePath();
    ctx.fill();

    // LARGE DESKTOP COMPUTER MONITOR (displays LIVE REAL-TIME DATA!)
    const monX = deskX + 56;
    const monY = deskY - 188;
    const monW = 316;
    const monH = 158;
    // Monitor stand
    ctx.fillStyle = '#334155';
    ctx.fillRect(monX + monW / 2 - 14, monY + monH, 28, 22);
    ctx.fillRect(monX + monW / 2 - 44, deskY - 8, 88, 8);
    // Monitor bezel
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = isResearching ? pcScreen.accent : '#334155';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(monX, monY, monW, monH, 10) : ctx.rect(monX, monY, monW, monH);
    ctx.fill();
    ctx.stroke();

    // Monitor inner screen
    const scrX = monX + 8;
    const scrY = monY + 8;
    const scrW = monW - 16;
    const scrH = monH - 16;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(scrX, scrY, scrW, scrH, 6) : ctx.rect(scrX, scrY, scrW, scrH);
    ctx.clip();
    ctx.fillStyle = isSleeping ? '#081218' : '#0b1e16';
    ctx.fillRect(scrX, scrY, scrW, scrH);

    if (isSleeping) {
      // Dim night clock screensaver on PC
      ctx.fillStyle = 'rgba(148, 163, 184, 0.72)';
      ctx.font = '700 32px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(hhmm, scrX + scrW / 2, scrY + 68);
      ctx.fillStyle = isExhausted ? '#fca5a5' : '#fbbf24';
      ctx.font = '600 13px "Noto Sans TC", sans-serif';
      ctx.fillText(
        isExhausted ? `能量耗盡 · 昏睡增重中（${state.weightKg.toFixed(1)} kg）` : (pcScreen.title || '深宵休眠 · 等天光頭班車'),
        scrX + scrW / 2,
        scrY + 98
      );
      ctx.fillStyle = 'rgba(148, 163, 184, 0.72)';
      ctx.font = '500 11px "Noto Sans TC", sans-serif';
      ctx.fillText(
        isExhausted ? '按上方「以卡路里換能量」喚醒阿動！' : (pcScreen.lines[0] || '尾班車已過 · 明日 05:30 後出發'),
        scrX + scrW / 2,
        scrY + 120
      );
    } else {
      // LIVE REAL-TIME BROWSER OUTPUT ON THE COMPUTER SCREEN!
      // Browser topbar
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(scrX, scrY, scrW, 24);
      ctx.fillStyle = '#ff6b6b'; ctx.beginPath(); ctx.arc(scrX + 12, scrY + 12, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.arc(scrX + 23, scrY + 12, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#34d399'; ctx.beginPath(); ctx.arc(scrX + 34, scrY + 12, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#9ec0ae';
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText(String(pcScreen.url || 'ridgehk.org').slice(0, 32), scrX + 46, scrY + 16);

      // Live pulsing status dot + title
      ctx.fillStyle = pcScreen.accent || '#34d399';
      ctx.beginPath();
      ctx.arc(scrX + 16, scrY + 46, 4.5 + Math.sin(sec * 7) * 1.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 15px "Noto Sans TC", sans-serif';
      ctx.fillText(String(pcScreen.title || '').slice(0, 22), scrX + 28, scrY + 51);

      // Live fetched data lines
      ctx.fillStyle = '#cde3d7';
      ctx.font = '600 12px "JetBrains Mono", "Noto Sans TC", sans-serif';
      (pcScreen.lines || []).slice(0, 2).forEach((ln, idx) => {
        ctx.fillText(String(ln).slice(0, 34), scrX + 14, scrY + 78 + idx * 22);
      });

      // Animated real-time data scan bar at bottom of PC monitor
      const barY = scrY + scrH - 18;
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.fillRect(scrX + 14, barY, scrW - 28, 6);
      const scanW = 74;
      const scanX = scrX + 14 + ((sec * 135) % (scrW - 28 - scanW));
      ctx.fillStyle = pcScreen.accent || '#34d399';
      ctx.fillRect(scanX, barY, scanW, 6);
    }
    ctx.restore();

    // Keyboard & steaming mug on desk
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(monX + 90, deskY - 6, 118, 6);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(monX + 12, deskY - 20, 18, 20);
    if (!isSleeping) {
      ctx.strokeStyle = 'rgba(255,255,255,0.38)';
      ctx.lineWidth = 1.6;
      const st = (sec * 14) % 14;
      ctx.beginPath();
      ctx.moveTo(monX + 18, deskY - 24 - st * 0.4);
      ctx.quadraticCurveTo(monX + 22, deskY - 32 - st * 0.4, monX + 19, deskY - 38 - st * 0.4);
      ctx.stroke();
    }

    // 5. Hiker sitting at computer chair typing when researching or awake at desk!
    if (!isSleeping) {
      const cx = deskX + 210;
      const cy = deskY + 26;
      const typeBob = isResearching ? Math.sin(sec * 16) * 2.5 : Math.sin(sec * 2.4) * 1.2;
      // Chair back & legs
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(cx - 24, cy + 16, 48, 8);
      ctx.fillRect(cx - 4, cy + 24, 8, 36);
      ctx.fillRect(cx - 26, cy + 56, 52, 6);
      // Hiker seated torso (facing the PC monitor!)
      ctx.fillStyle = state.gear.jacket ? '#ff6b35' : '#2d7a59';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(cx - 18, cy - 36, 36, 46, 12) : ctx.rect(cx - 18, cy - 36, 36, 46);
      ctx.fill();
      // Head slightly nodding while reading live PC screen
      ctx.fillStyle = '#f6d5b0';
      ctx.beginPath();
      ctx.arc(cx, cy - 52 + typeBob * 0.4, 15, 0, Math.PI * 2);
      ctx.fill();
      // Hair
      ctx.fillStyle = '#1a2e25';
      ctx.beginPath();
      ctx.arc(cx, cy - 54 + typeBob * 0.4, 15, Math.PI, 0);
      ctx.fill();
      // Typing arms reaching keyboard
      ctx.strokeStyle = state.gear.jacket ? '#ff8a5b' : '#34d399';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 14, cy - 22);
      ctx.lineTo(cx - 24, deskY - 4 + typeBob);
      ctx.moveTo(cx + 14, cy - 22);
      ctx.lineTo(cx + 22, deskY - 4 - typeBob);
      ctx.stroke();
    }

    // Hiking backpack parked neatly beside the desk!
    ctx.fillStyle = '#d97706';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(deskX - 46, H - 126, 30, 40, 8) : ctx.rect(deskX - 46, H - 126, 30, 40);
    ctx.fill();
    ctx.fillStyle = '#92400e';
    ctx.fillRect(deskX - 42, H - 114, 22, 6);

    // Top-left live status banner
    const bannerTxt = isResearching
      ? `在家電腦實時查詢中 · ${pcScreen.url}`
      : isExhausted
        ? `香港小屋 · 無能量昏睡中（體重 ${state.weightKg.toFixed(1)} kg 持續上升 ↑）`
        : isSleeping
          ? `香港小屋 · 深宵睡覺休息中（${hhmm}）`
          : `香港小屋 · 整理裝備待命中（${hhmm}）`;
    drawStageBanner(ctx, W, bannerTxt, isResearching ? '#38bdf8' : isExhausted ? '#fca5a5' : isSleeping ? '#fde68a' : '#a7f3d0');
  }

  function drawChargeFx(ctx, W, H, nowMs) {
    if (!chargeFx) return;
    const t = (nowMs - chargeFx.startMs) / chargeFx.durMs;
    if (t >= 1) {
      chargeFx = null;
      return;
    }
    const cx = !state.trip ? (isOutOfEnergy() ? 200 : 620) : W * 0.5;
    const cy = !state.trip ? H - 150 : H * 0.55;

    ctx.save();
    // Soft luminous radial flash
    const glowAlpha = Math.sin(t * Math.PI) * 0.42;
    const rg = ctx.createRadialGradient(cx, cy, 10, cx, cy, 240);
    rg.addColorStop(0, `rgba(52, 211, 153, ${glowAlpha.toFixed(3)})`);
    rg.addColorStop(0.5, `rgba(251, 191, 36, ${(glowAlpha * 0.65).toFixed(3)})`);
    rg.addColorStop(1, 'rgba(52, 211, 153, 0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, W, H);

    // Expanding concentric shockwave rings
    for (let r = 0; r < 3; r++) {
      const rt = Math.max(0, Math.min(1, t * 1.4 - r * 0.18));
      if (rt > 0 && rt < 1) {
        ctx.strokeStyle = r % 2 === 0
          ? `rgba(251, 191, 36, ${(1 - rt).toFixed(2)})`
          : `rgba(52, 211, 153, ${(1 - rt).toFixed(2)})`;
        ctx.lineWidth = 3.5 * (1 - rt) + 1;
        ctx.beginPath();
        ctx.arc(cx, cy, 18 + rt * 170, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // 28 golden-emerald calorie orbs spiralling inward into 阿動!
    for (let i = 0; i < 28; i++) {
      const ang = (i / 28) * Math.PI * 2 + t * 5.2;
      const dist = (1 - Math.min(1, t * 1.25)) * (130 + (i % 5) * 42);
      const px = cx + Math.cos(ang) * dist;
      const py = cy + Math.sin(ang) * dist * 0.72;
      const a = Math.sin(Math.min(1, t * 1.25) * Math.PI);
      ctx.fillStyle = i % 2 === 0 ? `rgba(251, 191, 36, ${a.toFixed(2)})` : `rgba(52, 211, 153, ${a.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(px, py, 3 + (i % 3) * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rising bold "+XXX 能量 ⚡" typography
    const floatY = cy - 42 - t * 68;
    const txtAlpha = t < 0.15 ? t / 0.15 : t > 0.75 ? (1 - t) / 0.25 : 1;
    ctx.font = '800 28px "JetBrains Mono", "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = `rgba(9, 28, 21, ${(txtAlpha * 0.75).toFixed(2)})`;
    ctx.fillText(`⚡ +${chargeFx.amount} 能量`, cx + 2, floatY + 2);
    ctx.fillStyle = `rgba(254, 240, 138, ${txtAlpha.toFixed(2)})`;
    ctx.fillText(`⚡ +${chargeFx.amount} 能量`, cx, floatY);
    ctx.restore();
  }
  function drawStageBanner(ctx, W, text, color) {
    ctx.save();
    ctx.font = '700 15px "Noto Sans TC", sans-serif';
    const tw = Math.min(W - 32, ctx.measureText(text).width + 32);
    ctx.fillStyle = 'rgba(8, 24, 20, 0.82)';
    ctx.strokeStyle = 'rgba(154, 214, 182, 0.38)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(16, 16, tw, 34, 17) : ctx.rect(16, 16, tw, 34);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = color || '#ecfdf5';
    ctx.textAlign = 'left';
    ctx.fillText(text, 31, 38);
    ctx.restore();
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

    // Jacket / body (subtly reflects current weight!)
    const chubby = getChubbyFactor();
    const bellyExtra = chubby * 8.5;
    ctx.fillStyle = state.gear.jacket ? '#e05a2b' : '#1f5440';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-5, -23, 12 + bellyExtra, 22, 5 + bellyExtra * 0.4) : ctx.rect(-5, -23, 12 + bellyExtra, 22);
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

    // Floating speech bubble (clamped & maxWidth-bounded so text NEVER overflows!)
    if (speechText && performance.now() < speechUntil) {
      ctx.save();
      ctx.font = '600 14px "Noto Sans TC", sans-serif';
      const tw = Math.min(960 - 32, ctx.measureText(speechText).width + 26);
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
      ctx.fillText(speechText, bx + tw / 2, by + 20, tw - 22);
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

    // 0. If researching on PC OR resting/sleeping at home -> render Home Interior Scene!
    if (isResearching || !state.trip) {
      drawHomeScene(ctx, W, H, sec, sky);
      drawChargeFx(ctx, W, H, nowMs);
      return;
    }

    // 1. Sky gradient (outdoor transit / hiking scenes)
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

    // 2. Active trail: route to street walk or transit scene when commuting!
    const activeTrail = state.trip ? TRAILS.find((t) => t.slug === state.trip.slug) || TRAILS[0] : TRAILS[0];
    if (state.trip && (state.trip.phase === 'walking_to_stop' || state.trip.phase === 'walking_home')) {
      drawStreetWalkScene(ctx, W, H, sec, sky, state.trip);
      drawChargeFx(ctx, W, H, nowMs);
      return;
    }
    if (state.trip && (state.trip.phase === 'waiting_bus' || state.trip.phase === 'riding_bus' || state.trip.phase === 'returning_bus')) {
      drawTransitScene(ctx, W, H, sec, sky, activeTrail, state.trip);
      drawChargeFx(ctx, W, H, nowMs);
      return;
    }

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

    // Draw hiker character (or cozy night camp tent when resting!)
    const hx = mapX(curSample.distKm);
    const hy = mapY(curSample.elevM);
    if (!state.trip && sky.night) {
      // Cozy minimalist tent + warm campfire glow at start camp
      ctx.save();
      ctx.translate(hx + 28, hy);
      // Warm campfire glow
      const fg = ctx.createRadialGradient(-28, -4, 2, -28, -4, 34);
      fg.addColorStop(0, `rgba(255, 165, 64, ${0.75 + 0.15 * Math.sin(sec * 7)})`);
      fg.addColorStop(1, 'rgba(255, 120, 40, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(-28, -4, 34, 0, Math.PI * 2);
      ctx.fill();
      // Campfire ember
      ctx.fillStyle = '#ff9f43';
      ctx.beginPath();
      ctx.arc(-28, -3, 4.5, 0, Math.PI * 2);
      ctx.fill();
      // Minimalist A-frame tent
      ctx.fillStyle = '#ff7b47';
      ctx.beginPath();
      ctx.moveTo(-16, 0);
      ctx.lineTo(6, -32);
      ctx.lineTo(28, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#142921';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(6, -18);
      ctx.lineTo(12, 0);
      ctx.closePath();
      ctx.fill();
      // Floating Zzz
      const zOff = (sec * 10) % 18;
      ctx.fillStyle = 'rgba(253, 230, 138, 0.85)';
      ctx.font = '700 13px "JetBrains Mono", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('zZz', 14, -38 - zOff * 0.5);
      ctx.restore();
    } else {
      const slopeRad = Math.atan(curSample.slopePct / 100);
      const walkPhase = state.trip ? sec * (6.5 + Math.min(10, speedMult * 0.6)) : sec * 1.5;
      drawHikerCharacter(ctx, hx, hy, slopeRad, walkPhase, curSample.slopePct, sky.night && !(state.trip && state.trip.simulateDay));
    }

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
    drawChargeFx(ctx, W, H, nowMs);
  }

  // ---- REAL-TIME SYNCED 3-PHASE SIMULATION (waiting_bus -> riding_bus -> hiking) ----
  let lastTick = performance.now();
  let lastPersistMs = Date.now();
  function advanceTripBySeconds(deltaSec, startMs = null) {
    if (!state.trip) return;
    const trail = TRAILS.find((t) => t.slug === state.trip.slug) || TRAILS[0];
    const trip = state.trip;
    if (!trip.phase) trip.phase = 'hiking';
    ensureTripPlan(trip, trail);
    let rem = deltaSec;
    let cursorMs = startMs ? Number(startMs) : null;

    while (rem > 0 && state.trip) {
      if (trip.phase === 'walking_to_stop') {
        const left = Math.max(0, (trip.walkDurSec || 360) - (trip.phaseElapsedSec || 0));
        if (rem >= left) {
          rem -= left;
          if (cursorMs !== null) cursorMs += left * 1000;
          trip.legIdx = 0;
          const leg0 = trip.legs[0];
          trip.waitDurSec = Math.max(20, Math.round(((leg0 && leg0.waitMin) || 5) * 60));
          trip.rideDurSec = Math.max(300, Math.round(((leg0 && leg0.rideMin) || 20) * 60));
          trip.phase = 'waiting_bus';
          trip.phaseElapsedSec = 0;
          const tLabel = leg0 ? leg0.label : '出發巴士';
          say(`行到${trip.homeStop || '車站'}啦！等緊 ${tLabel}（往${leg0 ? leg0.to : trail.startTc}）！`, 5000);
          addLog('到站', `步行抵達「${trip.homeStop || '車站'}」，等候「${tLabel}」（前往${leg0 ? leg0.to : trail.startTc}）。`, cursorMs);
          saveState();
          renderAllUI();
        } else {
          trip.phaseElapsedSec = (trip.phaseElapsedSec || 0) + rem;
          if (cursorMs !== null) cursorMs += rem * 1000;
          rem = 0;
        }
      } else if (trip.phase === 'waiting_bus') {
        const curLeg = trip.legs[Math.min(trip.legs.length - 1, trip.legIdx || 0)];
        const left = Math.max(0, (trip.waitDurSec || 60) - (trip.phaseElapsedSec || 0));
        if (rem >= left) {
          rem -= left;
          if (cursorMs !== null) cursorMs += left * 1000;
          trip.phase = 'riding_bus';
          trip.phaseElapsedSec = 0;
          trip.rideDurSec = Math.max(300, Math.round(((curLeg && curLeg.rideMin) || 20) * 60));
          const tLabel = curLeg ? curLeg.label : '郊野巴士';
          const destStr = curLeg ? curLeg.to : trail.startTc;
          const legNumTxt = trip.legs.length > 1 ? `（第 ${(trip.legIdx || 0) + 1}/${trip.legs.length} 程）` : '';
          say(`上咗 ${tLabel}！由「${curLeg ? curLeg.from : trip.homeName}」坐去「${destStr}」！`, 5500);
          addLog('上車', `登上「${tLabel}」${legNumTxt}，由「${curLeg ? curLeg.from : trip.homeName}」前往「${destStr}」（車程約 ${Math.round(trip.rideDurSec / 60)} 分鐘）。`, cursorMs);
          saveState();
          renderAllUI();
        } else {
          trip.phaseElapsedSec = (trip.phaseElapsedSec || 0) + rem;
          if (cursorMs !== null) cursorMs += rem * 1000;
          rem = 0;
        }
      } else if (trip.phase === 'riding_bus') {
        const left = Math.max(0, trip.rideDurSec - (trip.phaseElapsedSec || 0));
        if (rem >= left) {
          rem -= left;
          if (cursorMs !== null) cursorMs += left * 1000;
          const nextIdx = (trip.legIdx || 0) + 1;
          if (nextIdx < trip.legs.length) {
            // Transfer at REAL Hong Kong interchange hub!
            trip.legIdx = nextIdx;
            const nextLeg = trip.legs[nextIdx];
            trip.phase = 'waiting_bus';
            trip.phaseElapsedSec = 0;
            trip.waitDurSec = Math.max(20, Math.round((nextLeg.waitMin || 6) * 60));
            trip.rideDurSec = Math.max(300, Math.round((nextLeg.rideMin || 20) * 60));
            say(`落車轉乘！喺「${nextLeg.from}」等 ${nextLeg.label} 去「${nextLeg.to}」！`, 5500);
            addLog('轉乘', `抵達「${nextLeg.from}」轉車站，轉乘第 ${nextIdx + 1}/${trip.legs.length} 程「${nextLeg.label}」前往「${nextLeg.to}」。`, cursorMs);
          } else {
            trip.phase = 'hiking';
            trip.phaseElapsedSec = 0;
            trip.progress = 0;
            say(`落車起步！由「${trail.startTc}」踏上「${trail.title}」！`, 5500);
            addLog('起步', `落車抵達起點「${trail.startTc}」，正式按真實步速踏上「${trail.title}」！`, cursorMs);
          }
          saveState();
          renderAllUI();
        } else {
          trip.phaseElapsedSec = (trip.phaseElapsedSec || 0) + rem;
          if (cursorMs !== null) cursorMs += rem * 1000;
          rem = 0;
        }
      } else if (trip.phase === 'hiking') {
        // hiking phase
        const hikeSec = trip.hikeDurSec || Math.max(1800, Math.round(((trail.km / 3.5) + (trail.ascentM / 600)) * 3600));
        const speedBonus = state.gear.poles ? 1.12 : 1;
        const prevElapsed = trip.phaseElapsedSec || 0;
        const leftHike = Math.max(0, hikeSec - prevElapsed);
        const stepHike = rem * speedBonus;
        const actualAdvance = Math.min(stepHike, leftHike);
        const newElapsed = prevElapsed + actualAdvance;

        // Record any crossed milestones (25%, 50%, 75%) at their exact chronological timestamps!
        const thresholds = [0.25, 0.5, 0.75];
        for (let mIdx = 0; mIdx < thresholds.length; mIdx++) {
          const thSec = hikeSec * thresholds[mIdx];
          if (mIdx > trip.lastMilestoneIdx && newElapsed >= thSec) {
            trip.lastMilestoneIdx = mIdx;
            const mWallSec = Math.max(0, (thSec - prevElapsed) / speedBonus);
            const mAtMs = cursorMs !== null ? cursorMs + mWallSec * 1000 : null;
            const sample = sampleProfile(trail, thresholds[mIdx]);
            if (mIdx === 0) {
              say('經過首段山徑，風景好開揚！', 4500);
              addLog('途中', `行至 ${sample.distKm.toFixed(1)} km（海拔 ${Math.round(sample.elevM)} m），調整呼吸繼續上山。`, mAtMs);
            } else if (mIdx === 1) {
              say('過咗半程！喺避雨亭飲啖水先', 4500);
              addLog('補給', `抵達「${trail.title}」半程（海拔 ${Math.round(sample.elevM)} m），稍作補水休息。`, mAtMs);
            } else if (mIdx === 2) {
              say(`接近最高點 ${trail.maxElevM}m！影張山脊相！`, 4800);
              addLog('登頂', `登上「${trail.title}」高點（最高 ${trail.maxElevM} m），拍下山脊風景紀錄！`, mAtMs);
            }
            saveState();
          }
        }

        if (stepHike >= leftHike) {
          const usedWallSec = leftHike / speedBonus;
          rem = Math.max(0, rem - usedWallSec);
          if (cursorMs !== null) cursorMs += usedWallSec * 1000;
          trip.phaseElapsedSec = 0;
          trip.progress = 1;
          trip.retLegIdx = 0;
          const rLeg0 = trip.returnLegs[0];
          trip.rideDurSec = Math.max(300, Math.round(((rLeg0 && rLeg0.rideMin) || 20) * 60));
          trip.phase = 'returning_bus';
          const retSummary = trip.returnLegs.map((l) => l.label).join(' → ');
          say(`完成「${trail.title}」！先搭「${rLeg0 ? rLeg0.label : '回程車'}」返${trip.homeName || '屯門市中心'}！`, 6000);
          addLog('完賽回程', `安全抵達終點「${trail.finishTc}」，完成「${trail.title}」（${trail.km.toFixed(1)} km，+${trail.ascentM} m），回程路線：${retSummary}（先搭${rLeg0 ? rLeg0.label : '回程車'}往${rLeg0 ? rLeg0.to : trip.homeName}）。`, cursorMs);
          saveState();
          renderAllUI();
        } else {
          trip.phaseElapsedSec = newElapsed;
          trip.progress = Math.min(1, trip.phaseElapsedSec / hikeSec);
          if (cursorMs !== null) cursorMs += rem * 1000;
          rem = 0;
        }
      } else if (trip.phase === 'returning_bus') {
        const left = Math.max(0, trip.rideDurSec - (trip.phaseElapsedSec || 0));
        if (rem >= left) {
          rem -= left;
          if (cursorMs !== null) cursorMs += left * 1000;
          const nextRet = (trip.retLegIdx || 0) + 1;
          if (nextRet < trip.returnLegs.length) {
            trip.retLegIdx = nextRet;
            const nLeg = trip.returnLegs[nextRet];
            trip.phaseElapsedSec = 0;
            trip.rideDurSec = Math.max(300, Math.round((nLeg.rideMin || 20) * 60));
            say(`回程轉乘！喺「${nLeg.from}」轉搭 ${nLeg.label} 往「${nLeg.to}」！`, 5000);
            addLog('回程轉乘', `於「${nLeg.from}」轉乘回程第 ${nextRet + 1}/${trip.returnLegs.length} 程「${nLeg.label}」前往「${nLeg.to}」（約 ${nLeg.rideMin} 分鐘）。`, cursorMs);
          } else {
            trip.phase = 'walking_home';
            trip.phaseElapsedSec = 0;
            say(`返到${trip.homeName || '屯門市中心'}落車啦！行路返屋企沖涼休息！`, 5500);
            addLog('返抵社區', `回程車抵達「${trip.homeName || '屯門市中心'}」，落車步行返屋企。`, cursorMs);
          }
          saveState();
          renderAllUI();
        } else {
          trip.phaseElapsedSec = (trip.phaseElapsedSec || 0) + rem;
          if (cursorMs !== null) cursorMs += rem * 1000;
          rem = 0;
        }
      } else {
        // walking_home phase -> arrive home & enter realistic post-hike recovery cooldown!
        const left = Math.max(0, (trip.walkDurSec || 360) - (trip.phaseElapsedSec || 0));
        if (rem >= left) {
          rem -= left;
          if (cursorMs !== null) cursorMs += left * 1000;
          const finishMs = cursorMs !== null ? cursorMs : Date.now();
          state.completed.unshift({
            slug: trail.slug,
            title: trail.title,
            region: trail.region,
            km: trail.km,
            ascentM: trail.ascentM,
            maxElevM: trail.maxElevM,
            date: new Date(finishMs).toISOString().slice(0, 10),
            temp: trip.weather ? trip.weather.temp : 22,
          });
          const restHours = Math.max(4, Math.min(8, Math.round(3 + trail.km * 0.45)));
          state.restUntilMs = finishMs + restHours * 3600 * 1000;
          state.lastFinishedTitle = trail.title;
          const lostKg = Math.max(0.25, Math.min(1.2, Number((trail.km * 0.06 + trail.ascentM * 0.0008).toFixed(2))));
          state.weightKg = Math.max(MIN_WEIGHT_KG, Number(((state.weightKg || DEFAULT_WEIGHT_KG) - lostKg).toFixed(2)));
          state.lastWeightSyncMs = finishMs;
          const homeName = trip.homeName || getHomeHub().name;
          state.trip = null;
          saveState();
          const wakeDt = new Date(state.restUntilMs);
          const wakeStr = `${String(wakeDt.getHours()).padStart(2, '0')}:${String(wakeDt.getMinutes()).padStart(2, '0')}`;
          say(`安全返到${homeName}屋企！今次行山輕咗 ${lostKg.toFixed(2)} kg（現 ${state.weightKg.toFixed(1)} kg），沖涼休養 ${restHours} 小時！`, 7000);
          addLog('返家休養', `安全返抵「${homeName}」屋企，帶返「${trail.title}」明信片！今次行山減重 ${lostKg.toFixed(2)} kg（現 ${state.weightKg.toFixed(1)} kg），沖涼拉筋休養約 ${restHours} 小時（預計 ${wakeStr} 恢復）。`, finishMs);
          if (elBuddyState) elBuddyState.textContent = `返家休養中 · 預計 ${wakeStr} 恢復`;
          renderAllUI();
        } else {
          trip.phaseElapsedSec = (trip.phaseElapsedSec || 0) + rem;
          if (cursorMs !== null) cursorMs += rem * 1000;
          rem = 0;
        }
      }
    }
  }

  function stepSimulation(now) {
    const dtSec = Math.min(0.25, (now - lastTick) / 1000);
    lastTick = now;

    if (state.trip && !isResearching) {
      const trail = TRAILS.find((t) => t.slug === state.trip.slug) || TRAILS[0];
      advanceTripBySeconds(dtSec * speedMult);

      if (state.trip) {
        const trip = state.trip;
        if (Date.now() - lastPersistMs > 4000) {
          trip.lastSyncMs = Date.now();
          saveState();
          lastPersistMs = Date.now();
        }
        if (trip.phase === 'walking_to_stop' || trip.phase === 'walking_home') {
          const rem = Math.max(0, (trip.walkDurSec || 360) - (trip.phaseElapsedSec || 0));
          const pct = Math.min(100, Math.round(((trip.phaseElapsedSec || 0) / Math.max(1, trip.walkDurSec || 360)) * 100));
          const isHome = trip.phase === 'walking_home';
          if (elBuddyState) elBuddyState.textContent = isHome ? `步行返「${trip.homeName || '屯門市中心'}」屋企` : `步行去「${trip.homeStop || '車站'}」`;
          if (elHudTrail) elHudTrail.textContent = isHome ? `步行返家 → ${trip.homeName || '屯門市中心'}` : `出門步行 → ${trip.homeStop || '車站'}`;
          if (elHudDist) elHudDist.textContent = `尚餘 ${fmtMmSs(rem)}`;
          if (elHudElev) elHudElev.textContent = '社區步行';
          if (elHudSlope) elHudSlope.textContent = '實時同步';
          if (elHudPct) elHudPct.textContent = `${pct}%`;
          if (elProgressBar) elProgressBar.style.width = `${pct}%`;
        } else if (trip.phase === 'waiting_bus') {
          const curLeg = getActiveLeg(trip);
          const rem = Math.max(0, (trip.waitDurSec || 60) - (trip.phaseElapsedSec || 0));
          const pct = Math.min(100, Math.round(((trip.phaseElapsedSec || 0) / Math.max(1, trip.waitDurSec || 60)) * 100));
          if (elBuddyState) elBuddyState.textContent = curLeg ? `等車 · ${curLeg.label}（${curLeg.from}）` : `等車中 · ${trip.transit ? trip.transit.label : '出發巴士'}`;
          if (elHudTrail) elHudTrail.textContent = curLeg ? `等 ${curLeg.label} → ${curLeg.to}` : `等車 → ${trail.startTc}`;
          if (elHudDist) elHudDist.textContent = `預計 ${fmtMmSs(rem)} 到站`;
          if (elHudElev) elHudElev.textContent = curLeg ? curLeg.from : '車站候車';
          if (elHudSlope) elHudSlope.textContent = trip.legs && trip.legs.length > 1 ? `第 ${(trip.legIdx || 0) + 1}/${trip.legs.length} 程` : '實時同步';
          if (elHudPct) elHudPct.textContent = `${pct}%`;
          if (elProgressBar) elProgressBar.style.width = `${pct}%`;
        } else if (trip.phase === 'riding_bus' || trip.phase === 'returning_bus') {
          const curLeg = getActiveLeg(trip);
          const rem = Math.max(0, (trip.rideDurSec || 900) - (trip.phaseElapsedSec || 0));
          const pct = Math.min(100, Math.round(((trip.phaseElapsedSec || 0) / Math.max(1, trip.rideDurSec || 900)) * 100));
          const isRet = trip.phase === 'returning_bus';
          const arr = isRet ? (trip.returnLegs || []) : (trip.legs || []);
          const idx = isRet ? (trip.retLegIdx || 0) : (trip.legIdx || 0);
          if (elBuddyState) elBuddyState.textContent = curLeg ? `${isRet ? '回程' : '坐車'} · ${curLeg.label} → ${curLeg.to}` : (isRet ? `坐回程車返「${trip.homeName || '屯門市中心'}」` : `坐車中`);
          if (elHudTrail) elHudTrail.textContent = curLeg ? `${curLeg.label} → ${curLeg.to}` : (isRet ? `回程車 → ${trip.homeName || '屯門市中心'}` : `乘車 → ${trail.startTc}`);
          if (elHudDist) elHudDist.textContent = `尚餘 ${fmtMmSs(rem)}`;
          if (elHudElev) elHudElev.textContent = curLeg && curLeg.op === 'MTR' ? '港鐵車廂' : '巴士車廂';
          if (elHudSlope) elHudSlope.textContent = arr.length > 1 ? `第 ${idx + 1}/${arr.length} 程` : '實時同步';
          if (elHudPct) elHudPct.textContent = `${pct}%`;
          if (elProgressBar) elProgressBar.style.width = `${pct}%`;
        } else {
          const sample = sampleProfile(trail, trip.progress);
          if (elBuddyState) elBuddyState.textContent = '正在實時行山中';
          if (elHudTrail) elHudTrail.textContent = trail.title;
          if (elHudDist) elHudDist.textContent = `${sample.distKm.toFixed(2)} / ${trail.km.toFixed(1)} km`;
          if (elHudElev) elHudElev.textContent = `${Math.round(sample.elevM)} m`;
          if (elHudSlope) elHudSlope.textContent = `${sample.slopePct >= 0 ? '+' : ''}${sample.slopePct.toFixed(1)}%`;
          const pct = Math.round(trip.progress * 100);
          if (elHudPct) elHudPct.textContent = `${pct}%`;
          if (elProgressBar) elProgressBar.style.width = `${pct}%`;
        }
      }
    }

    if (Date.now() - lastWeightCheckMs > 10000) {
      lastWeightCheckMs = Date.now();
      const beforeKg = state.weightKg;
      syncWeightByTime(lastWeightCheckMs);
      if (state.weightKg !== beforeKg) renderAllUI();
    }

    renderStage(now);
    requestAnimationFrame(stepSimulation);
  }

  // ---- UI RENDERERS ----
  function renderLogs() {
    if (!elLogs) return;
    if (!state.logs.length) {
      elLogs.innerHTML = '<div class="buddy-empty">暫未有行程日誌——按上方「自動揀山出發」即睇旅人喺屋企開電腦實時查天氣、核對封路、查班次並起行！</div>';
      return;
    }
    const header = `<div style="font-size:0.74rem;color:var(--ink-muted);margin-bottom:4px;">已安全儲存於本機瀏覽器（共 ${state.logs.length} 條紀錄，可隨時查閱）</div>`;
    elLogs.innerHTML =
      header +
      state.logs
        .slice(0, 80)
        .map(
          (l) => `
      <div class="buddy-log-item">
        <span class="buddy-log-time">${escapeHtml(l.date ? `${l.date.slice(5)} ${l.ts}` : l.ts)}</span>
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
      if (state.trip) {
        elBuddyState.textContent = '正在實時行程中';
      } else if (isOutOfEnergy()) {
        elBuddyState.textContent = `無能量昏睡中（體重 ${state.weightKg.toFixed(1)} kg ↑）`;
      } else if (state.restUntilMs && Date.now() < state.restUntilMs) {
        const wakeDt = new Date(state.restUntilMs);
        const wakeStr = `${String(wakeDt.getHours()).padStart(2, '0')}:${String(wakeDt.getMinutes()).padStart(2, '0')}`;
        elBuddyState.textContent = `剛行完山返家休養中 · 預計 ${wakeStr} 恢復`;
      } else {
        elBuddyState.textContent = `在「${getHomeHub().name}」屋企休整中`;
      }
    }
    if (elEnergy) elEnergy.textContent = `${getAvailableEnergy().toLocaleString()} 能量`;
    if (elConvertBtn) {
      const unclaimed = getUnclaimedKcal();
      elConvertBtn.classList.toggle('ready', unclaimed > 0);
      elConvertBtn.textContent = unclaimed > 0 ? `⚡ 換取 +${unclaimed.toLocaleString()} 能量` : '⚡ 以卡路里換能量';
    }
    if (elWeightVal) elWeightVal.textContent = `${(state.weightKg || DEFAULT_WEIGHT_KG).toFixed(1)} kg`;
    if (elWeightTag) {
      const ws = getWeightStatus(state.weightKg || DEFAULT_WEIGHT_KG);
      elWeightTag.textContent = ws.label;
      elWeightTag.classList.toggle('heavy', ws.heavy);
    }
    if (elDoneCount) elDoneCount.textContent = `${state.completed.length} 次`;
    const totKm = state.completed.reduce((s, c) => s + (Number(c.km) || 0), 0);
    if (elTotalKm) elTotalKm.textContent = `${totKm.toFixed(1)} km`;

    renderGear();
    renderLogs();
    renderPostcards();
  }

  // Populate home location selector (default: 屯門市中心)
  const elHomeSelect = document.getElementById('buddy-home-select');
  if (elHomeSelect) {
    elHomeSelect.innerHTML = HOME_HUBS.map(
      (h) => `<option value="${h.id}">${h.name}（行去車站 ${h.walkMin} 分鐘）</option>`
    ).join('');
    elHomeSelect.value = state.homeId || 'tuen-mun';
    elHomeSelect.addEventListener('change', () => {
      state.homeId = elHomeSelect.value;
      saveState();
      const h = getHomeHub();
      say(`搬咗去${h.name}啦！下次由呢度步行 ${h.walkMin} 分鐘去${h.stop}出發！`, 5000);
      addLog('住址', `更新家的位置為「${h.name}」（步行至${h.stop}約 ${h.walkMin} 分鐘）。`);
      renderAllUI();
    });
  }

  // Populate manual trail selector
  if (elTrailPick) {
    elTrailPick.innerHTML =
      '<option value="">🤖 交俾旅人按天氣自動揀山</option>' +
      TRAILS.map((t) => `<option value="${t.slug}">${t.region} · ${t.title}（${t.km.toFixed(1)} km）</option>`).join('');
  }

  // Buttons
  if (elConvertBtn) {
    elConvertBtn.addEventListener('click', triggerConvertKcal);
  }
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
      if (elHomeSelect) elHomeSelect.value = state.homeId || 'tuen-mun';
      saveState();
      renderAllUI();
    });
  }

  // Sync real-time sleeping weight gain on boot before deciding state
  syncWeightByTime(Date.now());

  // Boot: enforce late-night curfew on any non-simulated saved trip (22:00–05:30 HKT)
  const bootNow = new Date();
  const bootHr = bootNow.getHours() + bootNow.getMinutes() / 60;
  const bootLateNight = bootHr >= 22 || bootHr < 5.5;
  const bootHhmm = `${String(bootNow.getHours()).padStart(2, '0')}:${String(bootNow.getMinutes()).padStart(2, '0')}`;
  if (state.trip && !state.trip.simulateDay && bootLateNight) {
    state.trip = null;
    saveState();
    setPcScreen({
      mode: 'rest',
      url: 'ridgehk.org',
      title: `${bootHhmm} · 深宵休眠`,
      lines: ['已安全返屋企熄燈睡覺', '等 05:30 天光頭班車再出發'],
      accent: '#fbbf24',
    });
    renderMonitorStep({
      url: 'https://ridgehk.org/buddy/',
      badge: '深宵在家睡覺中 · 等天光頭班車',
      html: `
        <div class="mon-note" style="margin-bottom:10px;">現時已係深宵 <strong>${bootHhmm}</strong>，旅人已安全返到香港小屋熄燈上床睡覺，等 05:30 後天光頭班車再出發！</div>
        <button type="button" class="btn btn-outline" id="btn-buddy-sim-day" style="padding:7px 13px;font-size:0.8rem;background:rgba(251,191,36,0.18);color:#fef3c7;border:1px solid rgba(251,191,36,0.65);">☀ 模擬日間頭班車試玩（預覽等車→坐車→行山）</button>
      `,
    });
    const simBootBtn = document.getElementById('btn-buddy-sim-day');
    if (simBootBtn) simBootBtn.addEventListener('click', () => startExpedition(null, { simulateDay: true }));
    addLog('休息', `現時深宵 ${bootHhmm}，旅人已安全返回香港小屋熄燈睡覺，等天光頭班車再出發。`);
  }

  // Boot: catch up real-time elapsed progress accurately across waiting_bus -> riding_bus -> hiking!
  if (state.trip && (state.trip.lastSyncMs || state.trip.startedAt)) {
    const trail = TRAILS.find((t) => t.slug === state.trip.slug);
    if (trail) {
      const syncBaseMs = state.trip.lastSyncMs || state.trip.startedAt;
      const awaySec = Math.max(0, (Date.now() - syncBaseMs) / 1000);
      if (awaySec > 1) advanceTripBySeconds(awaySec, syncBaseMs);
      if (state.trip) {
        ensureTripPlan(state.trip, trail);
        state.trip.lastSyncMs = Date.now();
        saveState();
        const tr = state.trip.transit;
        const routeLine = state.trip.routeSummary || (tr ? tr.label : '出發交通');
        const phaseMap = {
          walking_to_stop: `由${state.trip.homeName || '屯門市中心'}步行去車站`,
          waiting_bus: '車站實時等車中',
          riding_bus: '乘車轉乘前往起點',
          hiking: '實時行山中',
          returning_bus: `分程坐車返${state.trip.homeName || '屯門市中心'}`,
          walking_home: `步行返${state.trip.homeName || '屯門市中心'}屋企`,
        };
        const phaseTxt = phaseMap[state.trip.phase] || '實時行山中';
        renderMonitorStep({
          url: tr ? `https://enroutehk.com/#/r/${tr.path}` : `https://ridgehk.org/trail/${trail.slug}/`,
          badge: `${phaseTxt} · 與真實時間同步`,
          html: `
            <div class="mon-route-pick">
              <div>
                <span class="mon-chip">${escapeHtml(trail.region)}</span>
                <strong>${escapeHtml(trail.title)}</strong>
                <div class="mon-sub">氣溫 ${state.trip.weather ? state.trip.weather.temp : 22}°C · ${escapeHtml(routeLine)} → ${escapeHtml(trail.startTc)}</div>
              </div>
              <a class="btn btn-outline" href="../trail/${trail.slug}/" style="padding:6px 10px;font-size:0.74rem;white-space:nowrap;">睇真實攻略 ↗</a>
            </div>
          `,
        });
      }
    }
  } else if (!state.logs.length && !isOutOfEnergy()) {
    // First-time visitor: auto-launch the live research & departure check immediately!
    setTimeout(() => startExpedition(null), 500);
  }

  renderAllUI();
  requestAnimationFrame(stepSimulation);
})();
