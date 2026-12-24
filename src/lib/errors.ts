import { t, tx } from './i18n';
/**
 * Turns an error into a sentence a person can act on.
 * Messages written by our own server are already clear and are kept; Firebase codes are translated.
 */
export function errMsg(e: unknown, fallback: string): string {
  const code = (e as { code?: string } | null)?.code ?? '';
  const msg = e instanceof Error ? e.message : '';
  if (code.includes('permission-denied')) return t('{what} You may not have permission for this. If the app was just updated, reload the page and try again.', { what: tx(fallback) });
  if (code.includes('unavailable') || code.includes('network') || !navigator.onLine) return t('No connection. Check your internet and try again.');
  if (code.includes('unauthenticated') || code.includes('requires-recent-login')) return t('Please sign in again to do this.');
  if (code.includes('resource-exhausted') || code.includes('too-many-requests')) return t('Too many attempts. Wait a minute and try again.');
  if (code.includes('not-found')) return t('{what} It may have been deleted.', { what: tx(fallback) });
  if (code.includes('already-exists')) return t('This already exists.');
  // A readable message from our server (for example "One voice message per minute").
  if (msg && !/^(Firebase|firestore|FirebaseError|Failed to fetch|TypeError|NetworkError)/i.test(msg) && msg.length < 160 && !msg.includes('auth/')) return tx(msg);
  return tx(fallback);
}
