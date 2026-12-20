// Moderators: account ids listed in VITE_ADMIN_UIDS (only shows the buttons; the server checks ADMIN_UIDS itself).
export const isAdmin = (uid?: string) => !!uid && (import.meta.env.VITE_ADMIN_UIDS ?? '').split(',').map((s: string) => s.trim()).includes(uid);
