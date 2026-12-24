import { lang, locale } from '../lib/i18n';
// Fill these in Vercel (Settings → Environment Variables) so the legal pages name a real contact.
export const OPERATOR = (import.meta.env.VITE_OPERATOR_NAME as string | undefined) || { en: 'the YourSpace team', fr: 'l’équipe YourSpace', ru: 'команда YourSpace' }[lang];
export const CONTACT = (import.meta.env.VITE_CONTACT_EMAIL as string | undefined) || '';
export const LEGAL_UPDATED = new Date('2026-12-24T12:00').toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });
