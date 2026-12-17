// Live weather via Open-Meteo (free, no API key). City is geocoded once and cached.
import * as S from './store.js';

const CODES = [
  [[0], 'Clear'], [[1], 'Mostly clear'], [[2], 'Partly cloudy'], [[3], 'Overcast'], [[45, 48], 'Fog'],
  [[51, 53, 55, 56, 57], 'Drizzle'], [[61, 63, 65, 66, 67], 'Rain'], [[71, 73, 75, 77], 'Snow'],
  [[80, 81, 82], 'Showers'], [[85, 86], 'Snow showers'], [[95, 96, 99], 'Thunderstorms'],
];
export const describe = (code) => (CODES.find(([c]) => c.includes(code)) || [0, 'Unsettled'])[1];

const CACHE_KEY = 'jarvis.weather.v1';
let inflight = null;

export async function geocode(city) {
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`);
  if (!r.ok) throw new Error('geocode');
  const j = await r.json();
  const g = j.results && j.results[0];
  if (!g) return null;
  return { lat: g.latitude, lon: g.longitude, label: [g.name, g.admin1 && g.country_code === 'US' ? g.admin1 : g.country].filter(Boolean).join(', ') };
}

export async function setCity(city) {
  const geo = await geocode(city);
  if (!geo) return null;
  S.update((s) => { s.profile.geo = geo; s.profile.city = city; });
  localStorage.removeItem(CACHE_KEY);
  return geo;
}

export function getWeather({ force = false } = {}) {
  const p = S.get().profile;
  if (!p.geo) return Promise.resolve(null);
  const unit = S.get().settings.units === 'f' ? 'fahrenheit' : 'celsius';
  if (!force) {
    try {
      const c = JSON.parse(localStorage.getItem(CACHE_KEY));
      if (c && Date.now() - c.t < 30 * 60e3 && c.key === `${p.geo.lat},${p.geo.lon},${unit}`) return Promise.resolve(c.data);
    } catch { /* ignore */ }
  }
  if (inflight) return inflight;
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${p.geo.lat}&longitude=${p.geo.lon}&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=2&timezone=auto&temperature_unit=${unit}`;
  inflight = fetch(url).then((r) => { if (!r.ok) throw new Error('forecast'); return r.json(); }).then((j) => {
    const data = {
      label: p.geo.label, temp: Math.round(j.current.temperature_2m), feels: Math.round(j.current.apparent_temperature),
      wind: Math.round(j.current.wind_speed_10m), text: describe(j.current.weather_code), code: j.current.weather_code,
      hi: Math.round(j.daily.temperature_2m_max[0]), lo: Math.round(j.daily.temperature_2m_min[0]), rain: j.daily.precipitation_probability_max[0],
      tmrHi: Math.round(j.daily.temperature_2m_max[1]), tmrLo: Math.round(j.daily.temperature_2m_min[1]), tmrRain: j.daily.precipitation_probability_max[1],
      unit: unit === 'fahrenheit' ? '°F' : '°C',
    };
    localStorage.setItem(CACHE_KEY, JSON.stringify({ t: Date.now(), key: `${p.geo.lat},${p.geo.lon},${unit}`, data }));
    return data;
  }).catch(() => null).finally(() => { inflight = null; });
  return inflight;
}

export async function weatherReport() {
  const p = S.get().profile;
  if (!p.geo) return `I don't know where you are yet. Say "set my city to" and a place, or add it in Settings.`;
  const w = await getWeather();
  if (!w) return "I couldn't reach the weather service just now.";
  const rain = w.rain >= 40 ? ` ${w.rain}% chance of rain, so maybe take an umbrella.` : '';
  return `It's ${w.temp}${w.unit} and ${w.text.toLowerCase()} in ${w.label.split(',')[0]}, feeling like ${w.feels}. Today's high is ${w.hi}, low ${w.lo}.${rain}`;
}
