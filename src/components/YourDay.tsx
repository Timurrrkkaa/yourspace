import { useRef, useState, type FormEvent } from 'react';
import { useAuth } from '../context/AuthContext';
import { uid } from '../lib/hash';
import type { Note, Reminder } from '../types';
import { useSave } from '../lib/useSave';
import { useToast } from '../context/ToastContext';
import { Icon } from './Icon';
import { ago } from './feed';
import { t, locale } from '../lib/i18n';

/** Today's to-dos, what is coming up, and notes. Nothing empty is shown; the form appears only when asked. */
export function YourDay() {
  const { profile, patch } = useAuth();
  const keep = useSave();
  const toast = useToast();
  const latest = useRef(profile);
  latest.current = profile;
  const [adding, setAdding] = useState<'reminder' | 'note' | null>(null);
  const [text, setText] = useState('');
  const [due, setDue] = useState('');
  const [allNotes, setAllNotes] = useState(false);
  if (!profile) return null;

  const today = new Date().toLocaleDateString('en-CA');
  const label = (d?: string) => !d ? '' : d < today ? t('Overdue') : d === today ? t('Today') : new Date(d + 'T12:00').toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' });
  const sorted = [...profile.reminders].sort((a, b) => Number(a.done) - Number(b.done) || (a.due ?? '').localeCompare(b.due ?? ''));
  const now = sorted.filter(r => !r.due || r.due <= today);
  const upcoming = sorted.filter(r => r.due && r.due > today);
  const notes = allNotes ? profile.notes : profile.notes.slice(0, 2);
  const clear = !now.length && !upcoming.length && !profile.notes.length;

  const save = (e: FormEvent) => {
    e.preventDefault();
    const value = text.trim();
    if (!value) return;
    if (adding === 'note') {
      if (profile.notes.length >= 50) return toast('You have 50 notes, the maximum. Delete one to add another.', 'error');
      keep(patch({ notes: [{ id: uid(), text: value.slice(0, 500), at: Date.now() }, ...profile.notes] }));
    } else keep(patch({ reminders: [{ id: uid(), text: value.slice(0, 80), when: due || 'Today', done: false, ...(due ? { due } : {}) }, ...profile.reminders] }));
    setText(''); setDue(''); setAdding(null);
  };
  const open = (kind: 'reminder' | 'note') => { setAdding(a => (a === kind ? null : kind)); setText(''); setDue(''); };

  // Deleting is one tap, so it can be taken back. Undo works on the list as it is by then.
  const removeReminder = (r: Reminder) => {
    keep(patch({ reminders: profile.reminders.filter(x => x.id !== r.id) }));
    toast('Reminder deleted', 'ok', { label: 'Undo', run: () => keep(patch({ reminders: [r, ...latest.current!.reminders.filter(x => x.id !== r.id)] })) });
  };
  const removeNote = (n: Note) => {
    keep(patch({ notes: profile.notes.filter(x => x.id !== n.id) }));
    toast('Note deleted', 'ok', { label: 'Undo', run: () => keep(patch({ notes: [n, ...latest.current!.notes.filter(x => x.id !== n.id)].sort((a, b) => b.at - a.at) })) });
  };

  const row = (r: Reminder) => (
    <div key={r.id} className={`li ${r.done ? 'done' : ''}`}>
      <button className="check" onClick={() => keep(patch({ reminders: profile.reminders.map(x => (x.id === r.id ? { ...x, done: !x.done } : x)) }))} aria-label={t(r.done ? 'Mark “{text}” as not done' : 'Mark “{text}” as done', { text: r.text })}><span className="cb"><Icon name="check" size={14} /></span></button>
      <span className="tx grow">{r.text}</span>
      {r.due && !r.done && <span className="sub" style={{ fontSize: 'var(--t-meta)', color: r.due < today ? 'var(--danger)' : undefined }}>{label(r.due)}</span>}
      <button className="ib" onClick={() => removeReminder(r)} aria-label={t('Delete “{text}”', { text: r.text })}><Icon name="x" size={14} /></button>
    </div>
  );

  return (
    <section className="sec" aria-label={t("Your day")}>
      <div className="row between wrap">
        <h2>{t("Your day")}</h2>
        <div className="row" style={{ gap: 8 }}>
          <button id="add-reminder" className="btn sm" aria-expanded={adding === 'reminder'} onClick={() => open('reminder')}><Icon name="plus" size={14} />{" "}{t("Reminder")}</button>
          <button className="btn sm" aria-expanded={adding === 'note'} onClick={() => open('note')}><Icon name="plus" size={14} />{" "}{t("Note")}</button>
        </div>
      </div>
      {adding && (
        <form className="dayform" onSubmit={save}>
          <input className="input" autoFocus placeholder={adding === 'note' ? t("Write a note…") : t("What do you need to remember?")} aria-label={adding === 'note' ? t("New note") : t("New reminder")} maxLength={adding === 'note' ? 500 : 80} value={text} onChange={e => setText(e.target.value)} />
          <div className="row">
            {adding === 'reminder' && <input className="input" type="date" aria-label={t("Due date (optional)")} min={today} value={due} onChange={e => setDue(e.target.value)} style={{ width: 'auto' }} />}
            <button className="btn pri" style={{ marginLeft: 'auto' }}>{t("Add")}</button>
          </div>
          {adding === 'reminder' && <p className="sub" style={{ fontSize: 'var(--t-meta)' }}>{t("With a date and notifications on, you get a morning notification that day.")}</p>}
        </form>
      )}
      {clear && !adding && <p className="calm">{t("Your day is looking clear.")}</p>}
      {now.length > 0 && <div>{now.map(row)}</div>}
      {upcoming.length > 0 && <><h3 className="daygroup">{t("Upcoming")}</h3><div>{upcoming.slice(0, 5).map(row)}</div></>}
      {notes.length > 0 && (
        <>
          <h3 className="daygroup">{t("Notes")}</h3>
          {notes.map(n => (
            <div key={n.id} className="li" style={{ alignItems: 'flex-start' }}>
              <span className="grow" style={{ overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>{n.text}<span className="sub" style={{ display: 'block', fontSize: 'var(--t-caption)' }}>{ago(new Date(n.at).toISOString())}</span></span>
              <button className="ib" onClick={() => removeNote(n)} aria-label={t("Delete note")}><Icon name="x" size={14} /></button>
            </div>
          ))}
          {profile.notes.length > 2 && <button className="lnk" style={{ padding: '10px 0', textDecoration: 'none' }} onClick={() => setAllNotes(!allNotes)}>{allNotes ? t("Show fewer") : t('Show all {n} notes', { n: profile.notes.length })}</button>}
        </>
      )}
    </section>
  );
}
