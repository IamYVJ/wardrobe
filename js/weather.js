// Today's weather from Open-Meteo (free, no key). Location is asked for only
// when someone taps "Use my location", rounded to about a kilometre, and kept
// in this browser so the forecast can refresh. Only those two numbers leave
// the device; nothing from the wardrobe does.

const KEY = 'wardrobe.weather';
const MAX_AGE = 60 * 60 * 1000; // refetch after an hour

const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
const write = (v) => (v ? localStorage.setItem(KEY, JSON.stringify(v)) : localStorage.removeItem(KEY));

export const hasLocation = () => !!read()?.coords;
export const cached = () => read()?.forecast || null;
export function forget() { write(null); }

function locate() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('This browser cannot share its location.'));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: +p.coords.latitude.toFixed(2), lon: +p.coords.longitude.toFixed(2) }),
      (e) => reject(new Error(e.code === 1 ? 'Location was not allowed. You can allow it in the browser’s site settings.' : 'Could not find your location. Try again.')),
      { maximumAge: 30 * 60 * 1000, timeout: 15000, enableHighAccuracy: false });
  });
}

async function fetchForecast({ lat, lon }) {
  const q = new URLSearchParams({
    latitude: lat, longitude: lon, timezone: 'auto', forecast_days: '1',
    current: 'temperature_2m,apparent_temperature,weather_code,precipitation',
    daily: 'temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,precipitation_probability_max,weather_code,wind_speed_10m_max',
  });
  const res = await fetch(`https://api.open-meteo.com/v1/forecast?${q}`);
  if (!res.ok) throw new Error('The weather service did not answer. Try again later.');
  const j = await res.json();
  const d = j.daily || {};
  return {
    at: Date.now(),
    now: j.current?.temperature_2m,
    feels: j.current?.apparent_temperature,
    hi: d.temperature_2m_max?.[0], lo: d.temperature_2m_min?.[0],
    feelsHi: d.apparent_temperature_max?.[0], feelsLo: d.apparent_temperature_min?.[0],
    rain: d.precipitation_probability_max?.[0] ?? 0,
    wind: d.wind_speed_10m_max?.[0] ?? 0,
    code: d.weather_code?.[0] ?? j.current?.weather_code ?? 0,
  };
}

// Returns the forecast. ask=true may prompt for location.
export async function load({ ask = false, force = false } = {}) {
  const saved = read();
  if (!force && saved?.forecast && Date.now() - saved.forecast.at < MAX_AGE) return saved.forecast;
  let coords = saved?.coords;
  if (!coords || (ask && force)) {
    if (!ask) return saved?.forecast || null;
    coords = await locate();
  }
  const forecast = await fetchForecast(coords);
  write({ coords, forecast });
  return forecast;
}

/* ---------- What the weather means for clothes ---------- */

const RAIN_CODES = new Set([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99]);
const SNOW_CODES = new Set([71, 73, 75, 77, 85, 86]);

export function describe(code) {
  if (code === 0) return 'Clear';
  if (code <= 2) return 'Partly cloudy';
  if (code === 3) return 'Overcast';
  if (code === 45 || code === 48) return 'Fog';
  if (code >= 51 && code <= 57) return 'Drizzle';
  if (code >= 61 && code <= 67) return 'Rain';
  if (SNOW_CODES.has(code)) return 'Snow';
  if (code >= 80 && code <= 82) return 'Showers';
  if (code >= 95) return 'Thunderstorms';
  return 'Mixed';
}

// band: cold < 10°, cool < 17°, mild < 24°, warm < 30°, hot above. Uses how warm it feels at its warmest.
export function conditions(f) {
  const t = f.feelsHi ?? f.hi ?? f.now;
  const band = t < 10 ? 'cold' : t < 17 ? 'cool' : t < 24 ? 'mild' : t < 30 ? 'warm' : 'hot';
  const wet = f.rain >= 50 || RAIN_CODES.has(f.code);
  const snow = SNOW_CODES.has(f.code);
  const swing = f.hi != null && f.lo != null && f.hi - f.lo >= 10;
  return { band, wet, snow, swing, temp: t };
}

export function advice(c) {
  const base = {
    cold: 'Cold. Layer up and take a coat.',
    cool: 'Cool. A jacket or knit will help.',
    mild: 'Mild. Light layers are enough.',
    warm: 'Warm. Keep it light.',
    hot: 'Hot. Breathable, loose and light.',
  }[c.band];
  return [base, c.wet ? 'Rain likely, so skip anything delicate.' : '', c.swing ? 'Cooler morning and evening.' : ''].filter(Boolean).join(' ');
}
