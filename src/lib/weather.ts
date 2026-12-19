// Live weather from Open-Meteo (free, no API key).
export const CITIES: Record<string, { lat: number; lon: number }> = {
  Paris: { lat: 48.8566, lon: 2.3522 },
  Lyon: { lat: 45.764, lon: 4.8357 },
  London: { lat: 51.5072, lon: -0.1276 },
  Brussels: { lat: 50.8503, lon: 4.3517 },
  Berlin: { lat: 52.52, lon: 13.405 },
  Madrid: { lat: 40.4168, lon: -3.7038 },
  Lisbon: { lat: 38.7223, lon: -9.1393 },
  Rome: { lat: 41.9028, lon: 12.4964 },
  'New York': { lat: 40.7128, lon: -74.006 },
  'Montréal': { lat: 45.5017, lon: -73.5673 },
  Tokyo: { lat: 35.6762, lon: 139.6503 },
  Dubai: { lat: 25.2048, lon: 55.2708 },
};

export type WxKind = 'sun' | 'cloud' | 'rain' | 'snow';

export interface Weather {
  now: number;
  kind: WxKind;
  label: string;
  hours: { time: string; temp: number; kind: WxKind }[];
  days: { date: string; hi: number; lo: number; kind: WxKind }[];
}

function decode(code: number): { kind: WxKind; label: string } {
  if (code <= 1) return { kind: 'sun', label: code === 0 ? 'Clear sky' : 'Mostly clear' };
  if (code === 2) return { kind: 'cloud', label: 'Partly cloudy' };
  if (code === 3) return { kind: 'cloud', label: 'Overcast' };
  if (code === 45 || code === 48) return { kind: 'cloud', label: 'Fog' };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { kind: 'snow', label: 'Snow' };
  if (code >= 51 && code <= 67) return { kind: 'rain', label: 'Rain' };
  if (code >= 80 && code <= 82) return { kind: 'rain', label: 'Showers' };
  if (code >= 95) return { kind: 'rain', label: 'Thunderstorm' };
  return { kind: 'cloud', label: 'Cloudy' };
}

export async function fetchWeather(city: string): Promise<Weather> {
  const c = CITIES[city] ?? CITIES.Paris;
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${c.lat}&longitude=${c.lon}&current=temperature_2m,weather_code&hourly=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=5`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('weather ' + res.status);
  const j = await res.json();
  const cur = decode(j.current.weather_code);
  const start = Math.max(0, (j.hourly.time as string[]).findIndex(t => t > j.current.time));
  const hours = [0, 1, 2, 3, 4].map(k => {
    const i = start + k;
    return { time: String(j.hourly.time[i]).slice(11, 16), temp: Math.round(j.hourly.temperature_2m[i]), kind: decode(j.hourly.weather_code[i]).kind };
  });
  const days = (j.daily.time as string[]).map((date, i) => ({
    date,
    hi: Math.round(j.daily.temperature_2m_max[i]),
    lo: Math.round(j.daily.temperature_2m_min[i]),
    kind: decode(j.daily.weather_code[i]).kind,
  }));
  return { now: Math.round(j.current.temperature_2m), kind: cur.kind, label: cur.label, hours, days };
}
