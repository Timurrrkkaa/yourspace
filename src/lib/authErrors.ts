import { t } from './i18n';
/** Turns Firebase Auth error codes into friendly messages. */
export function authMessage(e: unknown): string {
  const code = (e as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/email-already-in-use': return t('An account with this email already exists. Try logging in.');
    case 'auth/invalid-email': return t('Enter a valid email address.');
    case 'auth/weak-password': return t('Choose a stronger password (at least 8 characters).');
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found': return t('Email or password is incorrect.');
    case 'auth/too-many-requests': return t('Too many attempts. Please wait a moment and try again.');
    case 'auth/network-request-failed': return t('Network error. Check your connection and try again.');
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request': return t('Sign-in was cancelled.');
    case 'auth/operation-not-allowed': return t('This sign-in method is not enabled in Firebase yet (Authentication → Sign-in method).');
    case 'auth/requires-recent-login': return t('For security, please confirm your password and try again.');
    default: return t('Something went wrong. Please try again.');
  }
}
