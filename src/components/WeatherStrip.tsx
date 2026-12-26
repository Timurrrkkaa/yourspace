import { useEffect, useState } from 'react';
import { CITIES, cityName, fetchWeather, type Weather } from '../lib/weather';
import { CityPicker } from './CityPicker';
import { Icon } from './Icon';
import { Modal } from './Modal';
import { t, locale } from '../lib/i18n';

const dayName = (iso: string, i: number) => (i === 0 ? t('Today') : new Date(iso + 'T12:00').toLocaleDateString(locale, { weekday: 'short' }));

/** One quiet line of weather; the full forecast opens only when asked for. */
export function WeatherStrip({ city, onCity }: { city: string; onCity: (c: string) => void }) {
  const [wx, setWx] = useState<{ data?: Weather; error?: boolean }>({});
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState(false);
  useEffect(() => {
    let off = false;
    setWx({});
    fetchWeather(city).then(data => { if (!off) setWx({ data }); }, () => { if (!off) setWx({ error: true }); });
    return () => { off = true; };
  }, [city]);
  const d = wx.data;

  return (
    <>
      <button className="wxs" aria-label={t("Weather, open the forecast")} onClick={() => setOpen(true)}>
        {d ? <Icon name={d.kind} size={26} /> : <Icon name="cloud" size={26} />}
        <span className="temp">{d ? `${d.now}°` : '–'}</span>
        <span className="grow"><b>{d ? d.label : wx.error ? t("Weather unavailable") : t("Loading forecast…")}</b><span className="sub">{[city && cityName(city), d && t('H {hi}° L {lo}°', { hi: d.days[0].hi, lo: d.days[0].lo })].filter(Boolean).join(' · ')}</span></span>
        <span className="chev" aria-hidden="true">›</span>
      </button>
      {open && !pick && (
        <Modal title={cityName(city)} onClose={() => setOpen(false)}>
          {!d && <p className="sub" style={{ margin: '14px 0' }}>{wx.error ? t("The forecast is unavailable right now. Check your connection.") : t("Loading…")}</p>}
          {d && (
            <div className="wxfull">
              <p className="big">{d.now}° <span>{d.label}</span></p>
              <div className="hrs" aria-label={t("Hourly forecast")}>{d.hours.map(h => <div key={h.time}>{h.time}<Icon name={h.kind} size={18} /><b>{h.temp}°</b></div>)}</div>
              <div className="hrs" aria-label={t("Five-day forecast")}>{d.days.map((x, i) => <div key={x.date}>{dayName(x.date, i)}<Icon name={x.kind} size={18} /><b>{x.hi}°</b>{x.lo}°</div>)}</div>
            </div>
          )}
          <label className="f" htmlFor="wxcity">{t("City")}</label>
          <select className="select" id="wxcity" style={{ width: '100%', padding: '10px 13px' }} value={city} onChange={e => (e.target.value === '__other' ? setPick(true) : onCity(e.target.value))}>
            {!(city in CITIES) && <option value={city}>{cityName(city)}</option>}
            {Object.keys(CITIES).map(c => <option key={c}>{c}</option>)}
            <option value="__other">{t("Other city…")}</option>
          </select>
          <p className="sub" style={{ marginTop: 12, fontSize: 'var(--t-caption)' }}>{t("Forecast by Open-Meteo.")}</p>
        </Modal>
      )}
      {pick && <CityPicker onClose={() => setPick(false)} onPick={c => { onCity(c); setPick(false); }} />}
    </>
  );
}
