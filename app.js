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
async function fetchWeather(loc) {
  const errorBox = document.getElementById('error-box');
  errorBox.classList.add('hidden');

  const url = `https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,pressure_msl,wind_speed_10m` +
    `&hourly=temperature_2m,precipitation_probability,weather_code` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max` +
    `&timezone=Europe%2FRome&forecast_days=7`;

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    renderCurrent(data.current, loc);
    renderHourly(data.hourly);
    renderDaily(data.daily);
    lucide.createIcons();
  } catch (err) {
    errorBox.textContent = 'Impossibile caricare i dati meteo. Controlla la connessione e riprova.';
    errorBox.classList.remove('hidden');
  }
}

function renderCurrent(cur, loc) {
  const wmo = getWmo(cur.weather_code);
  document.getElementById('current-temp').textContent = `${Math.round(cur.temperature_2m)}°`;
  document.getElementById('current-feels').textContent = `Percepita ${Math.round(cur.apparent_temperature)}°`;
  document.getElementById('current-desc').textContent = wmo.label;
  const now = new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  document.getElementById('current-meta').textContent = `${loc.name} (${loc.alt} m s.l.m.) · Aggiornato alle ${now}`;
  document.getElementById('current-icon-wrap').innerHTML = `<i data-lucide="${wmo.icon}" class="w-9 h-9 sm:w-11 sm:h-11"></i>`;

  document.getElementById('stat-humidity').textContent = `${cur.relative_humidity_2m}%`;
  document.getElementById('stat-wind').textContent = `${Math.round(cur.wind_speed_10m)} km/h`;
  document.getElementById('stat-precip').textContent = `${cur.precipitation.toFixed(1)} mm`;
  document.getElementById('stat-pressure').textContent = `${Math.round(cur.pressure_msl)} hPa`;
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

    const card = document.createElement('div');
    card.className = 'flex flex-col items-center gap-1.5 min-w-[68px] py-2.5 px-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800';
    card.innerHTML = `
      <span class="text-xs text-slate-500 dark:text-slate-400">${i === startIndex ? 'Ora' : timeStr}</span>
      <i data-lucide="${wmo.icon}" class="w-5 h-5 text-brand-600 dark:text-brand-100"></i>
      <span class="text-sm font-semibold">${temp}°</span>
      <span class="text-[11px] text-sky-600 dark:text-sky-400">${prob}%</span>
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

    const row = document.createElement('div');
    row.className = 'flex items-center justify-between py-2.5 text-sm';
    row.innerHTML = `
      <span class="w-24 font-medium capitalize">${dayName}</span>
      <div class="flex items-center gap-2 flex-1 justify-center">
        <i data-lucide="${wmo.icon}" class="w-4 h-4 text-brand-600 dark:text-brand-100"></i>
        <span class="text-xs text-sky-600 dark:text-sky-400 w-9 text-right">${prob}%</span>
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

async function loadRadar() {
  try {
    const res = await fetch('https://api.rainviewer.com/public/weather-maps.json');
    if (!res.ok) return;
    const data = await res.json();
    const past = data.radar?.past;
    if (!past || past.length === 0) return;

    const latest = past[past.length - 1];
    const radarUrl = `${data.host}${latest.path}/256/{z}/{x}/{y}/2/1_1.png`;

    if (radarLayer) map.removeLayer(radarLayer);
    radarLayer = L.tileLayer(radarUrl, { opacity: 0.65, zIndex: 10 }).addTo(map);

    const time = new Date(latest.time * 1000).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
    document.getElementById('radar-time').textContent = `Agg. ${time}`;
  } catch (e) {
    // Silent fallback
  }
}

// Register Service Worker for PWA
if ('serviceWorker' in navigator) {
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
    fetchWeather(currentLocation);
    loadRadar();
  });

  lucide.createIcons();
});
