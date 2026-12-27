import { lang, t } from '../lib/i18n';
import { LegalFr } from './LegalFr';
import { LegalRu } from './LegalRu';
import { CONTACT, LEGAL_UPDATED, OPERATOR } from '../data/legal';

const contact = CONTACT ? <a href={`mailto:${CONTACT}`}>{CONTACT}</a> : <em>{t('(contact address not configured yet)')}</em>;

function Terms() {
  return (
    <>
      <h1>Terms of Use</h1>
      <p className="sub">Last updated {LEGAL_UPDATED}</p>
      <p>These terms govern your use of YourSpace, a personal platform to discover, save and share content, operated by {OPERATOR} (“we”). By creating an account you accept them.</p>

      <h2>1. Who can use YourSpace</h2>
      <p>You must be at least 18 years old. You are responsible for your account, for keeping your password safe and for what happens under it. One person, one account.</p>

      <h2>2. Your content</h2>
      <p>You keep the rights to the photos, boards, captions and messages you create. You give us a limited licence to store, display and deliver them inside YourSpace so the service works (for example, showing your photo in the Feed to other members). The licence ends when you delete the content or your account, except for short technical backups.</p>
      <p>Only share what you took yourself or have the right to share. Do not post anything that is illegal or that infringes someone else’s rights.</p>

      <h2>3. Rules</h2>
      <p>Do not post or send: nudity or sexual content; content involving minors in any sexualised way (reported to the authorities); graphic violence; content that promotes self-harm, hatred, harassment or discrimination; spam, scams or malware; personal information about others without their consent. Do not try to bypass the safety checks, access other accounts, or disrupt the service.</p>

      <h2>4. Moderation</h2>
      <p>Photos are checked automatically before they are published, and those checks are not perfect. Members can report a photo; it is hidden after several reports from different people. We may remove content and suspend or delete accounts that break these rules, with or without notice when the breach is serious. You can block other members at any time from their profile. To report a problem, write to {contact}.</p>

      <h2>5. Third-party content</h2>
      <p>The news in your Feed comes from public feeds of publishers such as BBC News, The Guardian, The New York Times, FRANCE 24 and Le Monde in English. Inspiration photos come from Unsplash and are credited to their photographers. We show headlines, short summaries and images with a link to the original article; the content belongs to its publishers and we do not control it. Facts, places and ideas are the opening lines of Wikipedia articles (CC BY-SA), with pictures from Wikimedia Commons; those pictures load from Wikimedia’s servers, which receive your IP address.</p>

      <h2>6. Availability and liability</h2>
      <p>YourSpace is provided “as is”. We try to keep it running but cannot promise it will always be available or error-free. To the extent the law allows, we are not liable for indirect losses, or for content posted by members. Nothing here limits rights you have under mandatory consumer law.</p>

      <h2>7. Ending your account</h2>
      <p>You can delete your account at any time in Profile → Settings → Delete account. Your profile, boards, photos, comments, likes and the messages you sent are then deleted. Messages other people sent you stay in their app.</p>

      <h2>8. Changes and contact</h2>
      <p>We may update these terms and will show the new date above. Continuing to use YourSpace after a change means you accept it. Questions: {contact}.</p>
      <p className="sub" style={{ marginTop: 18 }}>This text is a template and not legal advice. Have it reviewed before a public launch.</p>
    </>
  );
}

function Privacy() {
  return (
    <>
      <h1>Privacy Policy</h1>
      <p className="sub">Last updated {LEGAL_UPDATED}</p>
      <p>{OPERATOR} is responsible for your personal data in YourSpace. Contact: {contact}.</p>

      <h2>What we collect and why</h2>
      <ul>
        <li><b>Account:</b> email address, name, password (stored only by Firebase Authentication, never readable by us), or Google sign-in details. To create and secure your account.</li>
        <li><b>Profile:</b> username, bio, profile photo, interests, city, friends and blocked lists, privacy choice, app language. To run your profile and personalise your Feed and weather.</li>
        <li><b>Your content:</b> boards, saved items, favourites, hidden posts and sources, notes, reminders, photos you publish and captions. To provide the service.</li>
        <li><b>Messages:</b> the messages you send and receive and when you read them. To deliver conversations.</li>
        <li><b>Last seen:</b> the time you last had YourSpace open, shown to the people you added as friends. You can turn it off in Profile → Settings; the stored time is then deleted.</li>
        <li><b>Notifications:</b> if you turn them on, a push subscription for your device, and a short “viewing this chat” signal so you are not notified about a conversation already on screen.</li>
        <li><b>Safety:</b> photos you publish, their captions and photos you upload to your boards (private ones too) are sent to OpenAI’s moderation service to detect nudity, violence and self-harm before publication. Reports about a photo are stored. Voice messages (when enabled) are transcribed by a speech-to-text service and the text is checked the same way; the audio is stored only in the conversation with your friend.</li>
      </ul>
      <p>Legal bases (GDPR): performing the contract (running your account and features), our legitimate interest (security, preventing abuse), and your consent (push notifications, which you can withdraw in your browser settings).</p>

      <h2>Who receives data</h2>
      <ul>
        <li><b>Google Firebase</b> (authentication and database) and <b>Vercel</b> (hosting and server functions).</li>
        <li><b>OpenAI</b> (image, caption and text safety check).</li>
        <li><b>Groq</b> or <b>OpenAI</b> (speech-to-text for voice messages, only when voice messages are enabled; these providers are based in the United States).</li>
        <li><b>Open-Meteo</b> receives the coordinates of the city you choose to show the weather.</li>
        <li>News images are loaded directly from the publishers’ servers (BBC, The Guardian, The New York Times, FRANCE 24, Le Monde), which can see your IP address.</li>
        <li><b>Unsplash</b> (and Pexels, if enabled): inspiration photos are loaded directly from their servers, so they receive your IP address and can count views and downloads of photos. See the <a href="https://unsplash.com/privacy" target="_blank" rel="noopener noreferrer">Unsplash Privacy Policy</a>.</li>
        <li>Other members see what you make public: your name, username, photo, bio and interests (unless your profile is private), your public boards and photos you publish.</li>
      </ul>
      <p>Some of these providers are located outside the European Economic Area; transfers rely on the safeguards they offer, such as standard contractual clauses.</p>

      <h2>Storage on your device</h2>
      <p>YourSpace uses your browser’s local storage for your settings, recent news items and, if Feed personalisation is on, what you open and look at in the Feed (to rank it; you can switch this off or reset it in Feed → Customize). It also uses a service worker for notifications. We do not use advertising or tracking cookies.</p>

      <h2>How long we keep data</h2>
      <p>Until you delete it or your account. Deleting your account removes your profile, boards, photos, comments, likes and the messages you sent. Reports other people made about you may be kept for safety.</p>

      <h2>Your rights</h2>
      <p>You can access, correct, export and delete your data, object to some processing and withdraw consent. Most of this is available in Profile → Edit and Settings. For anything else, write to {contact}. You can also complain to the CNIL (cnil.fr) or your local data protection authority.</p>

      <h2>Security</h2>
      <p>Connections are encrypted, access is controlled by database rules, and photos are checked before publication. Messages are not end-to-end encrypted: only the people in a conversation can read it in the app, but the service administrator has technical access to the database and only uses it to handle a report or a legal obligation. No service is perfectly secure; report any problem to {contact}.</p>
      <p className="sub" style={{ marginTop: 18 }}>This text is a template and not legal advice. Have it reviewed before a public launch.</p>
    </>
  );
}

function Rules() {
  return (
    <>
      <h1>Community rules</h1>
      <p className="sub">YourSpace is for people aged 18 to 25 to discover, save and share. Keep it safe and kind.</p>
      <h2>Not allowed</h2>
      <ul>
        <li><b>Nudity and sexual content.</b> Anything involving minors is reported to the authorities.</li>
        <li><b>Graphic violence</b> and content that glorifies it.</li>
        <li><b>Self-harm</b>, suicide or eating-disorder content that encourages it.</li>
        <li><b>Hate and harassment:</b> attacks on people for who they are, threats, bullying, doxxing.</li>
        <li><b>Illegal activity:</b> drugs, weapons, scams, stolen or pirated content.</li>
        <li><b>Spam:</b> links, phone numbers, adverts, fake accounts, mass messages.</li>
        <li><b>Impersonation</b> and photos of people taken or shared without their consent.</li>
        <li>Content you do not have the right to share (copyright).</li>
      </ul>
      <h2>How we check</h2>
      <p>Photos and captions go through an automatic safety check before they appear. Clear violations are refused. Doubtful posts are not published until a person reviews them. Messages are private and are not scanned.</p>
      <h2>Report and block</h2>
      <p>Use <b>Report</b> on a photo (⋯ menu or photo page) or on a profile, and <b>Block</b> on a profile. A photo reported by 3 different people is hidden automatically and reviewed by a moderator; once restored, it is not hidden automatically again. The author is told when a photo is hidden, restored or removed.</p>
      <h2>What happens if you break the rules</h2>
      <p>We remove the content. For serious or repeated breaches we suspend or delete the account. Illegal content may be reported to the authorities. You can contact us at any time (see the Terms of Use).</p>
    </>
  );
}

export function Legal({ kind }: { kind: 'terms' | 'privacy' | 'rules' }) {
  return (
    <div className="legal">
      <div className="legal-in">
        <a className="btn sm" href="#" onClick={e => { e.preventDefault(); window.location.hash = ''; }}>← {t('Back')}</a>
        <div style={{ height: 14 }} />
        {lang === 'fr' ? <LegalFr kind={kind} contact={contact} /> : lang === 'ru' ? <LegalRu kind={kind} contact={contact} /> : kind === 'terms' ? <Terms /> : kind === 'rules' ? <Rules /> : <Privacy />}
        <p style={{ marginTop: 22 }}><a href="#rules">{t('Community rules')}</a> · <a href="#terms">{t('Terms of Use')}</a> · <a href="#privacy">{t('Privacy Policy')}</a></p>
      </div>
    </div>
  );
}
