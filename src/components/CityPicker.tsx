import { useEffect, useState } from 'react';
import { Modal } from './Modal';
import { encodeCity, searchCities, type Place } from '../lib/weather';
import { t } from '../lib/i18n';

/** Search any city in the world for the weather card. */
export function CityPicker({ onPick, onClose }: { onPick: (city: string) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [res, setRes] = useState<Place[] | null>(null);
  const [err, setErr] = useState(false);

  useEffect(() => {
    setErr(false);
    if (q.trim().length < 2) { setRes(null); return; }
    let off = false;
    const t = window.setTimeout(() => {
      searchCities(q).then(r => { if (!off) setRes(r); }, () => { if (!off) { setErr(true); setRes(null); } });
    }, 350);
    return () => { off = true; window.clearTimeout(t); };
  }, [q]);

  return (
    <Modal top title={t("Choose your city")} subtitle={t('Only the city is saved, never your exact position.')} onClose={onClose}>
      <div style={{ marginTop: 12 }}>
        <input className="input" autoFocus placeholder={t("Search a city…")} aria-label={t("Search a city")} value={q} onChange={e => setQ(e.target.value)} />
        {err && <p className="sub" style={{ marginTop: 10 }}>{t("Search is unavailable right now. Check your connection.")}</p>}
        {res && res.length === 0 && <p className="sub" style={{ marginTop: 10 }}>{t("No city found. Try another spelling.")}</p>}
        <div style={{ marginTop: 8, maxHeight: '45dvh', overflowY: 'auto' }}>
          {res?.map((p, i) => (
            <button key={`${p.lat},${p.lon},${i}`} className="uc" style={{ width: '100%', textAlign: 'left' }} onClick={() => onPick(encodeCity(p.name, p.lat, p.lon))}>
              <div className="grow"><b>{p.label}</b></div>
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
}
