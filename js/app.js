const WMO_MAP = {
  0: { label: 'Sereno', icon: 'sun' },
  1: { label: 'Prevalentemente sereno', icon: 'sun' },
  2: { label: 'Parzialmente nuvoloso', icon: 'cloud-sun' },
  3: { label: 'Nuvoloso', icon: 'cloud' },
  45: { label: 'Nebbia', icon: 'cloud-fog' },
  48: { label: 'Nebbia con brina', icon: 'cloud-fog' },
  51: { label: 'Pioviggine leggera', icon: 'cloud-drizzle' },
  53: { label: 'Pioviggine moderata', icon: 'cloud-drizzle' },
  55: { label: 'Pioviggine intensa', icon: 'cloud-drizzle' },
  61: { label: 'Pioggia debole', icon: 'cloud-rain' },
  63: { label: 'Pioggia moderata', icon: 'cloud-rain' },
  65: { label: 'Pioggia forte', icon: 'cloud-rain' },
  66: { label: 'Pioggia gelata debole', icon: 'cloud-rain' },
  67: { label: 'Pioggia gelata forte', icon: 'cloud-rain' },
  71: { label: 'Neve debole', icon: 'snowflake' },
  73: { label: 'Neve moderata', icon: 'snowflake' },
  75: { label: 'Neve forte', icon: 'snowflake' },
  77: { label: 'Granuli di neve', icon: 'snowflake' },
  80: { label: 'Rovesci deboli', icon: 'cloud-rain' },
  81: { label: 'Rovesci moderati', icon: 'cloud-rain' },
  82: { label: 'Rovesci violenti', icon: 'cloud-lightning' },
  85: { label: 'Rovesci di neve deboli', icon: 'snowflake' },
  86: { label: 'Rovesci di neve forti', icon: 'snowflake' },
  95: { label: 'Temporale', icon: 'cloud-lightning' },
  96: { label: 'Temporale con grandine', icon: 'cloud-lightning' },
  99: { label: 'Temporale forte con grandine', icon: 'cloud-lightning' }
};

function getWmo(code) {
  return WMO_MAP[code] || { label: 'Variabile', icon: 'cloud' };
}

let currentLocation = LOCATIONS[0];
let map = null;
let radarLayer = null;
let locationMarker = null;
let radarFullscreenButton = null;

const RADAR_FULLSCREEN_FALLBACK_CLASS = 'radar-map-fallback-fullscreen';

// Theme initialization
function initTheme() {
  const saved = localStorage.getItem('meteo_theme');
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const isDark = saved ? saved === 'dark' : prefersDark;
  document.documentElement.classList.toggle('dark', isDark);
  document.getElementById('theme-color-meta').content = isDark ? '#020617' : '#0f172a';
}

function toggleTheme() {
  const isDark = document.documentElement.classList.toggle('dark');
  localStorage.setItem('meteo_theme', isDark ? 'dark' : 'light');
  document.getElementById('theme-color-meta').content = isDark ? '#020617' : '#0f172a';
}

// Render location pills
function renderLocations() {
  const container = document.getElementById('location-pills');
  container.innerHTML = '';
  LOCATIONS.forEach(loc => {
    const active = loc.id === currentLocation.id;
    const btn = document.createElement('button');
    btn.className = active
      ? 'px-3 py-1.5 rounded-full text-xs font-semibold bg-brand-600 text-white shadow-sm transition-colors whitespace-nowrap'
      : 'px-3 py-1.5 rounded-full text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors whitespace-nowrap';
    btn.textContent = loc.name;
    btn.addEventListener('click', () => {
      if (loc.id === currentLocation.id) return;
      currentLocation = loc;
      localStorage.setItem('meteo_location', loc.id);
      renderLocations();
      fetchWeather(loc);
      updateMapMarker(loc);
    });
    container.appendChild(btn);
  });
}

// Fetch weather from Open-Meteo
async function fetchWeather(loc, forceRefresh = false) {
  const cacheKey = `meteo_cache_v2_${loc.id}`;
  const cached = localStorage.getItem(cacheKey);
  
  if (!forceRefresh && cached) {
    const { timestamp, data } = JSON.parse(cached);
    const isFresh = (Date.now() - timestamp) < 15 * 60 * 1000;
    if (isFresh) {
      renderAll(data, loc, timestamp);
      return;
    }
  }

  const errorBox = document.getElementById('error-box');
  errorBox.classList.add('hidden');

  const url = `https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}&elevation=${loc.alt}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,pressure_msl,wind_speed_10m,wind_gusts_10m,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high` +
    `&hourly=temperature_2m,precipitation_probability,weather_code,snowfall,freezing_level_height,cloud_cover_low,cloud_cover_mid` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,snowfall_sum` +
    `&models=${FORECAST_MODELS.join(',')}&timezone=Europe%2FRome&forecast_days=7`;

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = mergeModels(await res.json());

    // Integrazione ARPA: misure attuali + correzione locale della temperatura prevista
    const [arpaRes, corrRes] = await Promise.allSettled([fetchArpa(loc), computeLocalCorrection(loc)]);
    data.arpa = arpaRes.status === 'fulfilled' ? arpaRes.value : null;
    data.correction = corrRes.status === 'fulfilled' ? corrRes.value : null;
    applyLocalCorrection(data);

    const payload = { timestamp: Date.now(), data: data };
    localStorage.setItem(cacheKey, JSON.stringify(payload));

    renderAll(data, loc, payload.timestamp);
  } catch (err) {
    if (cached) {
      const { timestamp, data } = JSON.parse(cached);
      renderAll(data, loc, timestamp);
      errorBox.textContent = 'Dati non aggiornati. Visualizzazione ultima rilevazione disponibile.';
      errorBox.classList.remove('hidden');
    } else {
      errorBox.textContent = 'Impossibile caricare i dati meteo. Controlla la connessione.';
      errorBox.classList.remove('hidden');
    }
  }
}

// ---------------------------------------------------------------------------
// Modelli di previsione
// Verifica 20/09-21/12/2026 contro le stazioni ARPA di Clusone e Castione (prime 24 h di
// ogni corsa): MeteoSwiss ICON-CH1 ha l'errore medio di temperatura più basso
// (Clusone 0,96 °C contro 1,50 °C di ICON-D2, il modello che Open-Meteo usa di default).
// meteoswiss_icon_seamless = ICON-CH1 (1 km, 33 h) poi ICON-CH2 (2 km, fino a 5 giorni).
// Oltre i 5 giorni si usa best_match (ICON / ECMWF scelti da Open-Meteo).
const FORECAST_MODELS = ['meteoswiss_icon_seamless', 'best_match'];

// Open-Meteo con più modelli restituisce chiavi con suffisso (temperature_2m_<modello>).
// Le uniamo: per ogni ora o giorno il primo modello della lista che ha un valore.
// hourly.source / daily.source indicano il modello usato.
function mergeModels(data) {
  for (const section of ['hourly', 'daily']) {
    const block = data[section];
    if (!block) continue;
    const merged = { time: block.time, source: block.time.map(() => null) };
    const vars = new Set();
    for (const key of Object.keys(block)) {
      const model = FORECAST_MODELS.find(m => key.endsWith('_' + m));
      if (model) vars.add(key.slice(0, -(model.length + 1)));
    }
    for (const v of vars) {
      merged[v] = block.time.map((_, i) => {
        for (const m of FORECAST_MODELS) {
          const val = block[`${v}_${m}`]?.[i];
          if (val !== null && val !== undefined) {
            if (v === 'temperature_2m' || v === 'temperature_2m_max') merged.source[i] = m;
            return val;
          }
        }
        return null;
      });
    }
    data[section] = merged;
  }
  return data;
}

// ---------------------------------------------------------------------------
// Correzione locale della temperatura con la stazione ARPA (statistica, senza server)
// 1. Errore tipico per ora del giorno: modello - misura ARPA negli ultimi CORR_DAYS giorni,
//    alla posizione e quota della stazione. Corregge ad es. le notti di inversione a Clusone,
//    dove il modello è sistematicamente troppo caldo.
// 2. Scarto attuale: quanto il modello sbaglia ora rispetto al suo errore tipico; si somma
//    alle prime ore e si smorza con costante CORR_TAU_H ore.
// Nella verifica sulle stesse 13 settimane: errore medio ICON-CH1 a Castione 0,90 -> 0,79 °C
// (0,72 nelle prime ore), a Clusone 1,01 -> 0,90 °C nelle prime ore.
const CORR_DAYS = 14;
const CORR_TAU_H = 4;
const CORR_MIN_SAMPLES = 5;
const CORR_MAX = 5;

async function computeLocalCorrection(loc) {
  if (!loc.correctTemp || !loc.arpaT || loc.arpaLat === undefined) return null;
  const since = new Date(Date.now() - CORR_DAYS * 86400000 + 3600000); // ARPA: ora solare (UTC+1)
  const sinceStr = since.toISOString().slice(0, 19);
  const query = new URLSearchParams({
    $select: 'data,valore,stato',
    $where: `idsensore='${loc.arpaT}' AND data>'${sinceStr}'`,
    $order: 'data asc',
    $limit: '5000'
  });
  const arpaUrl = `${ARPA_URL}?${query}`;
  const modelUrl = `https://api.open-meteo.com/v1/forecast?latitude=${loc.arpaLat}&longitude=${loc.arpaLon}` +
    `&elevation=${loc.arpaAlt}&hourly=temperature_2m&models=${FORECAST_MODELS[0]}` +
    `&past_days=${CORR_DAYS}&forecast_days=1&timezone=GMT&timeformat=unixtime`;

  const [arpaRes, modelRes] = await Promise.all([fetch(arpaUrl), fetch(modelUrl)]);
  if (!arpaRes.ok || !modelRes.ok) return null;
  const rows = await arpaRes.json();
  const model = await modelRes.json();

  // Misure alle ore piene (epoch ms -> °C)
  const obs = new Map();
  for (const r of rows) {
    if (r.stato !== 'VA' || r.valore === undefined || parseFloat(r.valore) <= -9999) continue;
    const t = parseArpaTime(r.data).getTime();
    if (t % 3600000 === 0) obs.set(t, parseFloat(r.valore));
  }

  const errors = [];
  const temps = model.hourly?.temperature_2m || [];
  model.hourly?.time.forEach((sec, i) => {
    const t = sec * 1000;
    if (obs.has(t) && temps[i] !== null) errors.push({ t, err: temps[i] - obs.get(t) });
  });
  if (errors.length < 24 * 3) return null;

  const sums = Array(24).fill(0), counts = Array(24).fill(0);
  for (const e of errors) {
    const h = new Date(e.t).getUTCHours();
    sums[h] += e.err; counts[h]++;
  }
  const allMean = errors.reduce((a, e) => a + e.err, 0) / errors.length;
  const hourBias = sums.map((s, h) => counts[h] >= CORR_MIN_SAMPLES ? s / counts[h] : allMean);

  const last = errors[errors.length - 1];
  const anomaly = last.err - hourBias[new Date(last.t).getUTCHours()];

  return { hourBias, anomaly, lastObsTime: last.t, samples: errors.length, station: loc.arpaName };
}

function correctionAt(corr, t) {
  const h = new Date(t).getUTCHours();
  const hoursAhead = Math.max(0, (t - corr.lastObsTime) / 3600000);
  const delta = corr.hourBias[h] + corr.anomaly * Math.exp(-hoursAhead / CORR_TAU_H);
  return Math.max(-CORR_MAX, Math.min(CORR_MAX, delta));
}

// Sottrae l'errore stimato dalla temperatura oraria (solo nelle ore del modello su cui è stato
// stimato) e ricalcola minime e massime giornaliere da quei valori.
function applyLocalCorrection(data) {
  const corr = data.correction;
  const hourly = data.hourly;
  if (!corr || !hourly?.temperature_2m) return;
  const offsetMs = (data.utc_offset_seconds || 0) * 1000;
  const toEpoch = t => Date.parse(t + 'Z') - offsetMs;

  hourly.temperature_2m_raw = hourly.temperature_2m.slice();
  hourly.temperature_2m = hourly.temperature_2m.map((v, i) => {
    if (v === null || hourly.source[i] !== FORECAST_MODELS[0]) return v;
    return v - correctionAt(corr, toEpoch(hourly.time[i]));
  });

  const daily = data.daily;
  if (!daily?.time) return;
  daily.time.forEach((day, d) => {
    const vals = hourly.temperature_2m.filter((v, i) =>
      v !== null && hourly.time[i].startsWith(day) && hourly.source[i] === FORECAST_MODELS[0]);
    if (vals.length === 24) {
      daily.temperature_2m_min[d] = Math.min(...vals);
      daily.temperature_2m_max[d] = Math.max(...vals);
      daily.corrected = daily.corrected || [];
      daily.corrected[d] = true;
    }
  });
  corr.applied = true;
}

// ARPA Lombardia (dataset 647i-nhxk): un valore ogni 10 minuti, orari in ORA SOLARE
// (UTC+1 tutto l'anno, senza fuso nel testo) e pubblicati con circa 2 ore di ritardo.
// I sensori di precipitazione danno i mm caduti nei 10 minuti precedenti l'orario indicato.
const ARPA_URL = 'https://www.dati.lombardia.it/resource/647i-nhxk.json';
const ARPA_MAX_AGE_MIN = 180;

function parseArpaTime(str) {
  return new Date(str.replace(/\.\d+$/, '') + '+01:00');
}

async function fetchArpaRows(sensorId, limit) {
  const res = await fetch(`${ARPA_URL}?idsensore=${sensorId}&$order=data%20desc&$limit=${limit}`);
  if (!res.ok) throw new Error(`ARPA HTTP ${res.status}`);
  const rows = await res.json();
  return rows
    .filter(r => r.stato === 'VA' && r.valore !== undefined && parseFloat(r.valore) > -9999)
    .map(r => ({ time: parseArpaTime(r.data).getTime(), value: parseFloat(r.valore) }));
}

async function fetchArpa(loc) {
  if (!loc.arpaT) return null;
  const arpa = { station: loc.arpaName || null };

  const [tRes, pRes, radRes] = await Promise.allSettled([
    fetchArpaRows(loc.arpaT, 6),
    loc.arpaP ? fetchArpaRows(loc.arpaP, 144) : Promise.resolve([]),
    loc.arpaRad ? fetchArpaRows(loc.arpaRad, 3) : Promise.resolve([])
  ]);

  if (tRes.status === 'fulfilled' && tRes.value.length > 0) {
    arpa.temp = tRes.value[0].value;
    arpa.tempTime = tRes.value[0].time;
  }

  if (pRes.status === 'fulfilled' && pRes.value.length > 0) {
    const rows = pRes.value;
    const last = rows[0].time;
    const sumSince = minutes => rows
      .filter(r => r.time > last - minutes * 60000)
      .reduce((acc, r) => acc + r.value, 0);
    arpa.rainTime = last;
    arpa.rain1h = sumSince(60);
    arpa.rain24h = sumSince(24 * 60);
  }

  // Radiazione: media degli ultimi 30 minuti confrontata con quella a cielo sereno
  if (radRes.status === 'fulfilled' && radRes.value.length > 0) {
    const rows = radRes.value;
    const mid = rows.reduce((a, r) => a + r.time, 0) / rows.length - 5 * 60000; // centro degli intervalli
    const measured = rows.reduce((a, r) => a + r.value, 0) / rows.length;
    const elev = solarElevation(new Date(mid), loc.arpaLat ?? loc.lat, loc.arpaLon ?? loc.lon);
    if (elev >= SKY_MIN_SUN_ELEV) {
      arpa.skyIndex = measured / clearSkyRadiation(elev);
      arpa.radTime = rows[0].time;
    }
  }

  return (arpa.temp !== undefined || arpa.rainTime !== undefined || arpa.skyIndex !== undefined) ? arpa : null;
}

// ---------------------------------------------------------------------------
// Cielo: descrizioni più fini dei 4 livelli WMO (0 sereno ... 3 coperto)
// 1. Dal modello: se è "coperto" ma le nubi basse sono poche, il cielo è velato da nubi
//    medio-alte e da terra sembra molto meno grigio.
// 2. Di giorno, dal sensore di radiazione ARPA: indice = sole misurato / sole a cielo sereno.
//    Verificato a Clusone (20/11-20/12/2026): nelle giornate serene l'indice è 1,0-1,1
//    con il sole sopra i 12 gradi, nei giorni coperti 0,1-0,3.
const SKY_MIN_SUN_ELEV = 12;
const SKY_LABELS = {
  sunny: { label: 'Soleggiato', icon: 'sun' },
  hazy: { label: 'Sole velato', icon: 'cloud-sun' },
  cloudy: { label: 'Nuvoloso', icon: 'cloud' },
  overcast: { label: 'Coperto', icon: 'cloud' },
  veiled: { label: 'Cielo velato (nubi alte)', icon: 'cloud-sun' },
  midHigh: { label: 'Nuvoloso, nubi medio-alte', icon: 'cloud' }
};

function solarElevation(date, lat, lon) {
  const start = Date.UTC(date.getUTCFullYear(), 0, 0);
  const n = Math.floor((date.getTime() - start) / 86400000);
  const rad = Math.PI / 180;
  const decl = 23.44 * Math.sin(rad * 360 / 365 * (n - 81));
  const b = rad * 360 / 365 * (n - 81);
  const eot = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
  const solarTime = date.getUTCHours() + date.getUTCMinutes() / 60 + lon / 15 + eot / 60;
  const ha = 15 * (solarTime - 12);
  const sinEl = Math.sin(lat * rad) * Math.sin(decl * rad) + Math.cos(lat * rad) * Math.cos(decl * rad) * Math.cos(ha * rad);
  return Math.asin(sinEl) / rad;
}

// Modello di Haurwitz: radiazione globale a cielo sereno (W/m²)
function clearSkyRadiation(elevDeg) {
  const cz = Math.sin(elevDeg * Math.PI / 180);
  return cz > 0 ? 1098 * cz * Math.exp(-0.057 / cz) : 0;
}

// Solo per i codici senza fenomeni (0-3); nebbia, pioggia e neve restano quelli del modello.
function refineSkyFromModel(code, low, mid) {
  if (code !== 3 || low === null || low === undefined) return null;
  if (low < 30 && (mid ?? 100) < 50) return SKY_LABELS.veiled;
  if (low < 50) return SKY_LABELS.midHigh;
  return SKY_LABELS.overcast;
}

function skyFromRadiation(index) {
  if (index >= 0.85) return SKY_LABELS.sunny;
  if (index >= 0.6) return SKY_LABELS.hazy;
  if (index >= 0.3) return SKY_LABELS.cloudy;
  return SKY_LABELS.overcast;
}

function isArpaFresh(time) {
  return time !== undefined && (Date.now() - time) / 60000 < ARPA_MAX_AGE_MIN;
}

function formatClock(time) {
  return new Date(time).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
}

// Codici WMO di pioggia/rovescio/temporale (esclusa la neve, che i pluviometri misurano male)
const WMO_RAIN_CODES = new Set([51, 53, 55, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99]);

function renderAll(data, loc, timestamp = Date.now()) {
  renderCurrent(data.current, loc, data.arpa, timestamp, data.correction);
  renderHourly(data.hourly);
  renderDaily(data.daily, data.hourly);
  lucide.createIcons();
}

function renderCurrent(cur, loc, arpa = null, timestamp = Date.now(), correction = null) {
  let wmo = getWmo(cur.weather_code);
  const badge = text => `<span class="ml-1.5 px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 text-[10px] uppercase font-bold tracking-wider align-middle">${text}</span>`;

  // La descrizione (es. "Pioggia debole") viene dal modello Open-Meteo, non da ARPA.
  // Se il pluviometro ARPA, con dato recente, non ha misurato pioggia nell'ultima ora,
  // non mostriamo pioggia: il modello spesso la prevede quando non piove.
  const rainFresh = arpa && isArpaFresh(arpa.rainTime);
  let rainCorrected = false;
  if (rainFresh && arpa.rain1h === 0 && WMO_RAIN_CODES.has(cur.weather_code)) {
    wmo = getWmo(3);
    rainCorrected = true;
  }

  // Cielo senza fenomeni: prima la stima più fine del modello, poi (di giorno) il sole misurato
  const skyCode = rainCorrected ? 3 : cur.weather_code;
  let skyMeasured = false;
  if (skyCode <= 3) {
    wmo = refineSkyFromModel(skyCode, cur.cloud_cover_low, cur.cloud_cover_mid) || wmo;
    if (arpa && arpa.skyIndex !== undefined && isArpaFresh(arpa.radTime)) {
      wmo = skyFromRadiation(arpa.skyIndex);
      skyMeasured = true;
    }
  }

  // Temperatura: preferiamo il dato misurato da ARPA se recente
  let displayTemp = Math.round(cur.temperature_2m);
  const tempFresh = arpa && arpa.temp !== undefined && isArpaFresh(arpa.tempTime);
  if (tempFresh) displayTemp = Math.round(arpa.temp);

  document.getElementById('current-temp').innerHTML = `${displayTemp}°` +
    (tempFresh ? badge(`ARPA ${formatClock(arpa.tempTime)}`) : '');
  document.getElementById('current-feels').textContent = `Percepita ${Math.round(cur.apparent_temperature)}°`;
  document.getElementById('current-desc').innerHTML = wmo.label +
    (rainCorrected ? ` <span class="text-xs text-slate-500 dark:text-slate-400">(niente pioggia al pluviometro ARPA)</span>` : '') +
    (skyMeasured ? ` <span class="text-xs text-slate-500 dark:text-slate-400">(sole misurato da ARPA alle ${formatClock(arpa.radTime)})</span>` : '');

  const updateTime = formatClock(timestamp);
  const stationInfo = (tempFresh || rainFresh || skyMeasured) && arpa.station ? ` · Stazione ARPA: ${arpa.station}` : '';

  document.getElementById('current-meta').textContent = `${loc.name} (${loc.alt} m s.l.m.) · Aggiornato alle ${updateTime}${stationInfo}`;
  const corrNote = correction?.applied ? ` · temperature corrette con la stazione ARPA ${correction.station}` : '';
  const forecastInfo = document.getElementById('forecast-info');
  if (forecastInfo) {
    forecastInfo.textContent = 'Fonte: MeteoSvizzera ICON-CH per i primi 5 giorni, poi modello Open-Meteo' + corrNote;
  }
  const hourlyInfo = document.getElementById('hourly-info');
  if (hourlyInfo) {
    hourlyInfo.textContent = 'Fonte: MeteoSvizzera ICON-CH1 (griglia 1 km)' + corrNote;
  }
  document.getElementById('current-icon-wrap').innerHTML = `<i data-lucide="${wmo.icon}" class="w-9 h-9 sm:w-11 sm:h-11"></i>`;

  document.getElementById('stat-humidity').textContent = `${cur.relative_humidity_2m}%`;
  document.getElementById('stat-wind').textContent = `${Math.round(cur.wind_speed_10m)} km/h`;
  const precipLabel = document.getElementById('stat-precip-label');
  if (rainFresh) {
    if (precipLabel) precipLabel.textContent = 'Pioggia 24h ARPA';
    document.getElementById('stat-precip').innerHTML = `${arpa.rain24h.toFixed(1)} mm` +
      `<span class="block text-[10px] font-normal text-slate-500 dark:text-slate-400">ultima ora ${arpa.rain1h.toFixed(1)} mm · alle ${formatClock(arpa.rainTime)}</span>`;
  } else {
    if (precipLabel) precipLabel.textContent = 'Pioggia (modello)';
    document.getElementById('stat-precip').textContent = `${cur.precipitation.toFixed(1)} mm`;
  }
  document.getElementById('stat-pressure').textContent = `${Math.round(cur.pressure_msl)} hPa`;
  
  // Aggiunta raffiche se rilevanti
  if (cur.wind_gusts_10m > cur.wind_speed_10m + 10) {
    document.getElementById('stat-wind').innerHTML = `${Math.round(cur.wind_speed_10m)} <span class="text-[10px] text-amber-600 dark:text-amber-400">(${Math.round(cur.wind_gusts_10m)})</span> km/h`;
  }
}

function renderHourly(hourly) {
  const container = document.getElementById('hourly-list');
  container.innerHTML = '';

  const now = new Date();
  let startIndex = hourly.time.findIndex(t => new Date(t) >= now);
  if (startIndex < 0) startIndex = 0;

  for (let i = startIndex; i < Math.min(startIndex + 24, hourly.time.length); i++) {
    const timeStr = new Date(hourly.time[i]).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
    const wmo = refineSkyFromModel(hourly.weather_code[i], hourly.cloud_cover_low?.[i], hourly.cloud_cover_mid?.[i]) ||
      getWmo(hourly.weather_code[i]);
    const temp = Math.round(hourly.temperature_2m[i]);
    const prob = hourly.precipitation_probability[i] ?? 0;
    const snow = hourly.snowfall[i] ?? 0;
    const flh = Math.round(hourly.freezing_level_height[i] ?? 0);

    const card = document.createElement('div');
    card.className = 'flex flex-col items-center gap-1.5 min-w-[75px] py-2.5 px-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800';
    
    let snowLabel = '';
    if (snow > 0) {
      snowLabel = `<span class="text-[10px] text-blue-500 font-bold">${snow.toFixed(1)}cm</span>`;
    }

    card.innerHTML = `
      <span class="text-xs text-slate-500 dark:text-slate-400">${i === startIndex ? 'Ora' : timeStr}</span>
      <i data-lucide="${wmo.icon}" class="w-5 h-5 text-brand-600 dark:text-brand-100"></i>
      <div class="flex flex-col items-center">
        <span class="text-sm font-semibold">${temp}°</span>
        ${snowLabel}
      </div>
      <div class="flex flex-col items-center gap-0.5">
        <span class="flex items-center gap-0.5 text-[10px] text-sky-600 dark:text-sky-400" title="Probabilità di pioggia"><i data-lucide="droplet" class="w-2.5 h-2.5"></i>${prob}%</span>
        <span class="text-[9px] text-slate-400 dark:text-slate-500">❄️${flh}m</span>
      </div>
    `;
    container.appendChild(card);
  }
}

function minimumSnowFreezingLevel(hourly, dateStr) {
  if (!hourly?.time) return null;

  const levels = hourly.time.flatMap((time, i) => {
    if (!time.startsWith(dateStr) || (hourly.snowfall?.[i] ?? 0) <= 0) return [];
    const level = hourly.freezing_level_height?.[i];
    return level !== null && level !== undefined && Number.isFinite(level) ? [level] : [];
  });

  return levels.length ? Math.min(...levels) : null;
}

function renderDaily(daily, hourly) {
  const container = document.getElementById('daily-list');
  container.innerHTML = '';

  daily.time.forEach((dateStr, idx) => {
    const d = new Date(dateStr);
    const dayName = idx === 0 ? 'Oggi' : d.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric' });
    const wmo = getWmo(daily.weather_code[idx]);
    const tMin = Math.round(daily.temperature_2m_min[idx]);
    const tMax = Math.round(daily.temperature_2m_max[idx]);
    const prob = daily.precipitation_probability_max[idx] ?? 0;
    const snowSum = daily.snowfall_sum[idx] ?? 0;
    const snowLevel = minimumSnowFreezingLevel(hourly, dateStr);

    const row = document.createElement('div');
    row.className = 'flex items-center justify-between py-2.5 text-sm';
    
    let snowIcon = '';
    if (snowSum > 0) {
      const levelLabel = snowLevel !== null
        ? ` · ❄️${Math.round(snowLevel)}m`
        : '';
      snowIcon = `<span class="ml-1 text-[10px] text-blue-500 font-bold" title="Neve prevista${snowLevel !== null ? ' · quota minima nelle ore nevose' : ''}">(${Math.round(snowSum)}cm${levelLabel})</span>`;
    }

    row.innerHTML = `
      <span class="w-24 font-medium capitalize">${dayName}</span>
      <div class="flex items-center gap-2 flex-1 justify-center">
        <i data-lucide="${wmo.icon}" class="w-4 h-4 text-brand-600 dark:text-brand-100"></i>
        <div class="flex flex-col">
          <span class="flex items-center justify-end gap-0.5 text-xs text-sky-600 dark:text-sky-400 w-12" title="Probabilità di pioggia"><i data-lucide="droplet" class="w-3 h-3"></i>${prob}%</span>
          ${snowIcon}
        </div>
      </div>
      <div class="flex items-center gap-2 tabular-nums">
        <span class="text-slate-400 dark:text-slate-500">${tMin}°</span>
        <span class="font-semibold">${tMax}°</span>
      </div>
    `;
    container.appendChild(row);
  });
}

// Initialize Leaflet map + RainViewer radar
function initMap(loc) {
  map = L.map('radar-map', { zoomControl: true }).setView([loc.lat, loc.lon], 10);
  const fullscreenControl = L.control({ position: 'topleft' });
  fullscreenControl.onAdd = () => {
    const container = L.DomUtil.create('div', 'leaflet-bar leaflet-control-radar-fullscreen');
    const button = L.DomUtil.create('button', '', container);
    button.type = 'button';
    button.title = 'Apri il radar a schermo intero';
    button.setAttribute('aria-label', button.title);
    button.setAttribute('aria-pressed', 'false');
    button.innerHTML = `
      <span data-radar-fullscreen-enter aria-hidden="true"><i data-lucide="maximize-2"></i></span>
      <span data-radar-fullscreen-exit aria-hidden="true" hidden><i data-lucide="minimize-2"></i></span>
    `;
    L.DomEvent.disableClickPropagation(container);
    L.DomEvent.on(button, 'click', toggleRadarFullscreen);
    radarFullscreenButton = button;
    return container;
  };
  fullscreenControl.addTo(map);
  document.addEventListener('fullscreenchange', updateRadarFullscreenControl);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && map.getContainer().classList.contains(RADAR_FULLSCREEN_FALLBACK_CLASS)) {
      map.getContainer().classList.remove(RADAR_FULLSCREEN_FALLBACK_CLASS);
      updateRadarFullscreenControl();
    }
  });

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap'
  }).addTo(map);

  locationMarker = L.circleMarker([loc.lat, loc.lon], {
    radius: 7,
    fillColor: '#0284c7',
    color: '#ffffff',
    weight: 2,
    opacity: 1,
    fillOpacity: 0.9
  }).addTo(map).bindPopup(`<strong>${loc.name}</strong><br>${loc.alt} m s.l.m.`);

  loadRadar();
}

function updateRadarFullscreenControl() {
  const container = map.getContainer();
  const isFullscreen = document.fullscreenElement === container
    || container.classList.contains(RADAR_FULLSCREEN_FALLBACK_CLASS);
  document.body.classList.toggle('radar-fullscreen-active', isFullscreen);

  if (radarFullscreenButton) {
    const enterIcon = radarFullscreenButton.querySelector('[data-radar-fullscreen-enter]');
    const exitIcon = radarFullscreenButton.querySelector('[data-radar-fullscreen-exit]');
    const label = isFullscreen ? 'Esci dallo schermo intero' : 'Apri il radar a schermo intero';
    enterIcon.hidden = isFullscreen;
    exitIcon.hidden = !isFullscreen;
    radarFullscreenButton.title = label;
    radarFullscreenButton.setAttribute('aria-label', label);
    radarFullscreenButton.setAttribute('aria-pressed', String(isFullscreen));
  }

  requestAnimationFrame(() => map.invalidateSize());
}

async function toggleRadarFullscreen() {
  const container = map.getContainer();
  try {
    if (document.fullscreenElement === container) {
      await document.exitFullscreen();
    } else if (container.classList.contains(RADAR_FULLSCREEN_FALLBACK_CLASS)) {
      container.classList.remove(RADAR_FULLSCREEN_FALLBACK_CLASS);
      updateRadarFullscreenControl();
    } else if (document.fullscreenEnabled && typeof container.requestFullscreen === 'function') {
      await container.requestFullscreen();
    } else {
      container.classList.add(RADAR_FULLSCREEN_FALLBACK_CLASS);
      updateRadarFullscreenControl();
    }
  } catch (error) {
    console.error('Radar fullscreen error:', error);
    if (!document.fullscreenElement) {
      container.classList.add(RADAR_FULLSCREEN_FALLBACK_CLASS);
      updateRadarFullscreenControl();
    }
  }
}

function updateMapMarker(loc) {
  if (!map || !locationMarker) return;
  locationMarker.setLatLng([loc.lat, loc.lon]).bindPopup(`<strong>${loc.name}</strong><br>${loc.alt} m s.l.m.`);
  map.panTo([loc.lat, loc.lon]);
}

let radarLayers = [];
let radarTimeIndex = 0;
let radarInterval = null;
let radarLastLoad = 0;

// RainViewer (dal 2026) serve tile solo fino allo zoom 7 e aggiorna i dati ogni 10 minuti
const RADAR_MAX_NATIVE_ZOOM = 7;
const RADAR_REFRESH_MS = 10 * 60 * 1000;

async function loadRadar() {
  try {
    const res = await fetch('https://api.rainviewer.com/public/weather-maps.json');
    if (!res.ok) return;
    const data = await res.json();
    const past = data.radar?.past;
    if (!past || past.length === 0) return;
    radarLastLoad = Date.now();

    // Prendiamo gli ultimi 12 frame (circa 2 ore) per l'animazione
    const frames = past.slice(-12);
    
    // Rimuoviamo vecchi layer
    radarLayers.forEach(l => map.removeLayer(l.layer));
    radarLayers = [];
    clearInterval(radarInterval);

    // Carichiamo i nuovi layer (nascosti inizialmente)
    frames.forEach((frame, idx) => {
      const radarUrl = `${data.host}${frame.path}/256/{z}/{x}/{y}/2/1_1.png`;
      const layer = L.tileLayer(radarUrl, { 
        opacity: 0,
        zIndex: 10 + idx,
        maxNativeZoom: RADAR_MAX_NATIVE_ZOOM
      });
      radarLayers.push({
        layer: layer,
        time: new Date(frame.time * 1000).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
      });
      layer.addTo(map);
    });

    // Avviamo animazione
    radarTimeIndex = 0;
    animateRadar();
    radarInterval = setInterval(animateRadar, 800);

  } catch (e) {
    console.error('Radar error:', e);
  }
}

// Auto-refresh del radar: ogni 10 minuti con la pagina visibile, e al ritorno sulla scheda se i dati sono vecchi
setInterval(() => {
  if (map && document.visibilityState === 'visible') loadRadar();
}, RADAR_REFRESH_MS);

document.addEventListener('visibilitychange', () => {
  if (map && document.visibilityState === 'visible' && Date.now() - radarLastLoad >= RADAR_REFRESH_MS) {
    loadRadar();
  }
});

function animateRadar() {
  if (radarLayers.length === 0) return;

  // Nascondi tutti
  radarLayers.forEach(l => l.layer.setOpacity(0));

  // Mostra corrente
  const current = radarLayers[radarTimeIndex];
  current.layer.setOpacity(0.65);
  document.getElementById('radar-time').textContent = `Ore ${current.time}`;

  radarTimeIndex = (radarTimeIndex + 1) % radarLayers.length;
}

// Register Service Worker for PWA
if ('serviceWorker' in navigator) {
  // Quando una nuova versione del service worker prende il controllo, ricarica una volta
  // per mostrare subito i file aggiornati (solo se c'era già una versione installata)
  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return;
    reloading = true;
    window.location.reload();
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}

// Boot
document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('app-version').textContent = `Versione ${APP_VERSION}`;
  initTheme();
  const savedLocId = localStorage.getItem('meteo_location');
  const found = LOCATIONS.find(l => l.id === savedLocId);
  if (found) currentLocation = found;

  renderLocations();
  fetchWeather(currentLocation);
  initMap(currentLocation);

  document.getElementById('theme-toggle').addEventListener('click', toggleTheme);
  document.getElementById('refresh-btn').addEventListener('click', () => {
    fetchWeather(currentLocation, true);
    loadRadar();
  });

  lucide.createIcons();
});
