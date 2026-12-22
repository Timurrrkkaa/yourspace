// Fill these in Vercel (Settings → Environment Variables) so the legal pages name a real contact.
export const OPERATOR = (import.meta.env.VITE_OPERATOR_NAME as string | undefined) || 'the YourSpace team';
export const CONTACT = (import.meta.env.VITE_CONTACT_EMAIL as string | undefined) || '';
export const LEGAL_UPDATED = '22 December 2026';
