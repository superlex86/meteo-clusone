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
  const cacheKey = `meteo_cache_${loc.id}`;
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
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,pressure_msl,wind_speed_10m,wind_gusts_10m` +
    `&hourly=temperature_2m,precipitation_probability,weather_code,snowfall,freezing_level_height` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,snowfall_sum` +
    `&timezone=Europe%2FRome&forecast_days=7`;

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    
    // Integrazione ARPA
    const arpaData = await fetchArpa(loc);
    data.arpa = arpaData;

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

async function fetchArpa(loc) {
  if (!loc.arpaT) return null;
  
  try {
    // Ultimo valore temperatura
    const resT = await fetch(`https://dati.lombardia.it/resource/647i-nhxk.json?idsensore=${loc.arpaT}&\$order=data%20desc&\$limit=1`);
    const dataT = await resT.json();
    
    // Ultimo valore pioggia (somma ultime 24h o ultimo valore significativo)
    // Per semplicità ora prendiamo l'ultimo valore istantaneo
    const resP = await fetch(`https://dati.lombardia.it/resource/647i-nhxk.json?idsensore=${loc.arpaP}&\$order=data%20desc&\$limit=1`);
    const dataP = await resP.json();

    const arpa = {};
    if (dataT.length > 0 && dataT[0].stato === 'VA' && dataT[0].valore !== '-9999') {
      arpa.temp = parseFloat(dataT[0].valore);
      arpa.time = dataT[0].data;
    }
    if (dataP.length > 0 && dataP[0].stato === 'VA' && dataP[0].valore !== '-9999') {
      arpa.precip = parseFloat(dataP[0].valore);
    }
    
    return Object.keys(arpa).length > 0 ? arpa : null;
  } catch (e) {
    return null;
  }
}

function renderAll(data, loc, timestamp = Date.now()) {
  renderCurrent(data.current, loc, data.arpa, timestamp);
  renderHourly(data.hourly);
  renderDaily(data.daily);
  lucide.createIcons();
}

function renderCurrent(cur, loc, arpa = null, timestamp = Date.now()) {
  const wmo = getWmo(cur.weather_code);
  
  // Se abbiamo dato ARPA fresco (ultime 2 ore), lo preferiamo per la temperatura reale
  let displayTemp = Math.round(cur.temperature_2m);
  let isArpa = false;
  
  if (arpa && arpa.temp !== undefined) {
    const arpaDate = new Date(arpa.time);
    const diffMin = (new Date() - arpaDate) / 1000 / 60;
    if (diffMin < 120) { // Fresco se < 2 ore (considerando anche ora solare/legale)
      displayTemp = Math.round(arpa.temp);
      isArpa = true;
    }
  }

  document.getElementById('current-temp').textContent = `${displayTemp}°`;
  document.getElementById('current-feels').textContent = `Percepita ${Math.round(cur.apparent_temperature)}°`;
  document.getElementById('current-desc').innerHTML = isArpa 
    ? `${wmo.label} <span class="ml-1.5 px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 text-[10px] uppercase font-bold tracking-wider">Rilevato ARPA</span>`
    : wmo.label;
  
  const updateTime = new Date(timestamp).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  
  document.getElementById('current-meta').textContent = `${loc.name} (${loc.alt} m s.l.m.) · Aggiornato alle ${updateTime}`;
  document.getElementById('current-icon-wrap').innerHTML = `<i data-lucide="${wmo.icon}" class="w-9 h-9 sm:w-11 sm:h-11"></i>`;

  document.getElementById('stat-humidity').textContent = `${cur.relative_humidity_2m}%`;
  document.getElementById('stat-wind').textContent = `${Math.round(cur.wind_speed_10m)} km/h`;
  if (arpa && arpa.precip !== undefined && !Number.isNaN(arpa.precip)) {
    document.getElementById('stat-precip').innerHTML = `${arpa.precip.toFixed(1)} <span class="text-[10px] text-emerald-600 dark:text-emerald-400">ARPA</span> mm`;
  } else {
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
    const wmo = getWmo(hourly.weather_code[i]);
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
        <span class="text-[10px] text-sky-600 dark:text-sky-400">${prob}%</span>
        <span class="text-[9px] text-slate-400 dark:text-slate-500">❄️${flh}m</span>
      </div>
    `;
    container.appendChild(card);
  }
}

function renderDaily(daily) {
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

    const row = document.createElement('div');
    row.className = 'flex items-center justify-between py-2.5 text-sm';
    
    let snowIcon = '';
    if (snowSum > 0) {
      snowIcon = `<span class="ml-1 text-[10px] text-blue-500 font-bold">(${Math.round(snowSum)}cm)</span>`;
    }

    row.innerHTML = `
      <span class="w-24 font-medium capitalize">${dayName}</span>
      <div class="flex items-center gap-2 flex-1 justify-center">
        <i data-lucide="${wmo.icon}" class="w-4 h-4 text-brand-600 dark:text-brand-100"></i>
        <div class="flex flex-col">
          <span class="text-xs text-sky-600 dark:text-sky-400 w-9 text-right">${prob}%</span>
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
