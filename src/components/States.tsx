import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

/** The one way to say "nothing here" or "this did not load", with what to do next. */
export function State({ icon, title, text, error, children }: { icon: IconName; title: string; text?: string; error?: boolean; children?: ReactNode }) {
  return (
    <div className="state" role={error ? 'alert' : undefined}>
      <Icon name={icon} size={30} />
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {children && <div className="row">{children}</div>}
    </div>
  );
}

/** Placeholder rows while people or conversations load. */
export function SkeletonRows({ n = 4, label = 'Loading' }: { n?: number; label?: string }) {
  return (
    <div role="status" aria-label={label}>
      {Array.from({ length: n }, (_, i) => (
        <div className="skrow" key={i} aria-hidden="true"><i className="sk a" /><span className="sklines"><i className="sk" style={{ width: '55%' }} /><i className="sk" style={{ width: '35%' }} /></span></div>
      ))}
    </div>
  );
}
