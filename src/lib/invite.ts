
import { t } from './i18n';

/** Invite a friend to YourSpace: native share sheet on phones, copied link elsewhere. */
export async function inviteFriend(username: string | undefined, toast: (m: string) => void) {
  const url = window.location.origin + '/';
  const text = t('Join me on YourSpace: discover, save and share what you love.') + (username ? ' ' + t('Find me as @{name}.', { name: username }) : '');
  try {
    if (navigator.share) await navigator.share({ title: 'YourSpace', text, url });
    else { await navigator.clipboard.writeText(`${text} ${url}`); toast(t("Invitation copied. Paste it to a friend.")); }
  } catch { /* the person closed the share sheet */ }
}
