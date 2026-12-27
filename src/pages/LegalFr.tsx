import type { ReactNode } from 'react';
import { LEGAL_UPDATED, OPERATOR } from '../data/legal';

/** French version of the legal pages. Keep it in step with Legal.tsx. */
export function LegalFr({ kind, contact }: { kind: 'terms' | 'privacy' | 'rules'; contact: ReactNode }) {
  if (kind === 'terms') return (
    <>
      <h1>Conditions d’utilisation</h1>
      <p className="sub">Dernière mise à jour : {LEGAL_UPDATED}</p>
      <p>Ces conditions régissent votre utilisation de YourSpace, une plateforme personnelle pour découvrir, enregistrer et partager des contenus, exploitée par {OPERATOR} (« nous »). En créant un compte, vous les acceptez.</p>
      <h2>1. Qui peut utiliser YourSpace</h2>
      <p>Vous devez avoir au moins 18 ans. Vous êtes responsable de votre compte, de la confidentialité de votre mot de passe et de ce qui se passe sur votre compte. Une personne, un compte.</p>
      <h2>2. Vos contenus</h2>
      <p>Vous conservez les droits sur les photos, tableaux, légendes et messages que vous créez. Vous nous accordez une licence limitée pour les stocker, les afficher et les transmettre dans YourSpace afin que le service fonctionne (par exemple, montrer votre photo dans le fil des autres membres). La licence prend fin quand vous supprimez le contenu ou votre compte, hormis de brèves sauvegardes techniques.</p>
      <p>Ne partagez que ce que vous avez créé vous-même ou que vous avez le droit de partager. Ne publiez rien d’illégal ni qui porte atteinte aux droits d’autrui.</p>
      <h2>3. Règles</h2>
      <p>Ne publiez et n’envoyez pas : de nudité ou de contenu sexuel ; de contenu sexualisant des mineurs de quelque façon que ce soit (signalé aux autorités) ; de violence choquante ; de contenu incitant à l’automutilation, à la haine, au harcèlement ou à la discrimination ; de spam, d’arnaques ou de logiciels malveillants ; d’informations personnelles sur autrui sans son accord. N’essayez pas de contourner les contrôles de sécurité, d’accéder à d’autres comptes ou de perturber le service.</p>
      <h2>4. Modération</h2>
      <p>Les photos sont vérifiées automatiquement avant publication, et ces vérifications ne sont pas parfaites. Les membres peuvent signaler une photo ; elle est masquée après plusieurs signalements de personnes différentes. Nous pouvons retirer des contenus et suspendre ou supprimer les comptes qui enfreignent ces règles, avec ou sans préavis en cas de manquement grave. Vous pouvez bloquer un membre à tout moment depuis son profil. Pour signaler un problème, écrivez à {contact}.</p>
      <h2>5. Contenus de tiers</h2>
      <p>Les actualités de votre fil proviennent des flux publics d’éditeurs comme BBC News, The Guardian, The New York Times, FRANCE 24 et Le Monde in English. Les photos d’inspiration viennent d’Unsplash et sont créditées à leurs auteurs. Nous affichons des titres, de courts résumés et des images avec un lien vers l’article d’origine ; le contenu appartient à ses éditeurs et nous ne le contrôlons pas. Les savoirs, lieux et idées sont les premières lignes d’articles de Wikipédia (CC BY-SA), avec des images de Wikimedia Commons ; ces images sont chargées depuis les serveurs de Wikimedia, qui reçoivent votre adresse IP.</p>
      <h2>6. Disponibilité et responsabilité</h2>
      <p>YourSpace est fourni « en l’état ». Nous essayons de le maintenir en service, sans pouvoir garantir qu’il sera toujours disponible ou exempt d’erreurs. Dans les limites permises par la loi, nous ne sommes pas responsables des pertes indirectes ni des contenus publiés par les membres. Rien ici ne limite les droits que vous accorde la législation impérative sur la consommation.</p>
      <h2>7. Fermer votre compte</h2>
      <p>Vous pouvez supprimer votre compte à tout moment dans Profil → Réglages → Supprimer le compte. Votre profil, vos tableaux, vos photos, vos commentaires, vos « j’aime » et les messages que vous avez envoyés sont alors supprimés. Les messages que d’autres vous ont envoyés restent chez eux.</p>
      <h2>8. Modifications et contact</h2>
      <p>Nous pouvons mettre à jour ces conditions et afficherons la nouvelle date ci-dessus. Continuer à utiliser YourSpace après un changement vaut acceptation. Questions : {contact}.</p>
      <p className="sub" style={{ marginTop: 18 }}>Ce texte est un modèle et ne constitue pas un conseil juridique. Faites-le relire avant un lancement public.</p>
    </>
  );
  if (kind === 'rules') return (
    <>
      <h1>Règles de la communauté</h1>
      <p className="sub">YourSpace permet aux 18–25 ans de découvrir, garder et partager. Que cela reste sûr et bienveillant.</p>
      <h2>Interdit</h2>
      <ul>
        <li><b>Nudité et contenu sexuel.</b> Tout ce qui implique des mineurs est signalé aux autorités.</li>
        <li><b>Violence choquante</b> et contenus qui la glorifient.</li>
        <li><b>Automutilation</b>, suicide ou troubles alimentaires : les contenus qui y encouragent.</li>
        <li><b>Haine et harcèlement :</b> attaques contre des personnes pour ce qu’elles sont, menaces, intimidation, divulgation d’informations privées.</li>
        <li><b>Activités illégales :</b> drogues, armes, arnaques, contenus volés ou piratés.</li>
        <li><b>Spam :</b> liens, numéros de téléphone, publicités, faux comptes, messages en masse.</li>
        <li><b>Usurpation d’identité</b> et photos de personnes prises ou partagées sans leur accord.</li>
        <li>Les contenus que vous n’avez pas le droit de partager (droit d’auteur).</li>
      </ul>
      <h2>Comment nous vérifions</h2>
      <p>Les photos et légendes passent par un contrôle de sécurité automatique avant d’apparaître. Les infractions claires sont refusées. Les publications douteuses ne sont publiées qu’après examen par une personne. Les messages sont privés et ne sont pas analysés.</p>
      <h2>Signaler et bloquer</h2>
      <p>Utilisez <b>Signaler</b> sur une photo (menu ⋯ ou page de la photo) ou sur un profil, et <b>Bloquer</b> sur un profil. Une photo signalée par 3 personnes différentes est masquée automatiquement et examinée par un modérateur ; une fois rétablie, elle n’est plus masquée automatiquement. L’auteur est prévenu quand une photo est masquée, rétablie ou retirée.</p>
      <h2>Si vous enfreignez les règles</h2>
      <p>Nous retirons le contenu. En cas de manquement grave ou répété, nous suspendons ou supprimons le compte. Les contenus illégaux peuvent être signalés aux autorités. Vous pouvez nous contacter à tout moment (voir les Conditions d’utilisation).</p>
    </>
  );
  return (
    <>
      <h1>Politique de confidentialité</h1>
      <p className="sub">Dernière mise à jour : {LEGAL_UPDATED}</p>
      <p>{OPERATOR} est responsable de vos données personnelles dans YourSpace. Contact : {contact}.</p>
      <h2>Ce que nous collectons et pourquoi</h2>
      <ul>
        <li><b>Compte :</b> adresse e-mail, nom, mot de passe (conservé uniquement par Firebase Authentication, jamais lisible par nous) ou informations de connexion Google. Pour créer et sécuriser votre compte.</li>
        <li><b>Profil :</b> nom d’utilisateur, bio, photo de profil, centres d’intérêt, ville, listes d’amis et de personnes bloquées, choix de confidentialité, langue de l’application. Pour faire fonctionner votre profil et personnaliser votre fil et la météo.</li>
        <li><b>Vos contenus :</b> tableaux, éléments enregistrés, favoris, publications et sources masquées, notes, rappels, photos publiées et légendes. Pour fournir le service.</li>
        <li><b>Messages :</b> ceux que vous envoyez et recevez, et le moment où vous les lisez. Pour acheminer les conversations.</li>
        <li><b>Dernière connexion :</b> la dernière fois que YourSpace était ouvert, visible par les personnes que vous avez ajoutées en amis. Désactivable dans Profil → Réglages ; l’heure enregistrée est alors supprimée.</li>
        <li><b>Notifications :</b> si vous les activez, un abonnement push pour votre appareil et un court signal « discussion affichée » pour ne pas vous prévenir d’une conversation déjà à l’écran.</li>
        <li><b>Sécurité :</b> les photos publiées, leurs légendes et les photos que vous importez sur vos tableaux (même privés) sont envoyées au service de modération d’OpenAI pour détecter nudité, violence et automutilation avant publication. Les signalements sont conservés. Les messages vocaux (s’ils sont activés) sont transcrits par un service de reconnaissance vocale et le texte est vérifié de la même façon ; l’audio n’est conservé que dans la conversation avec votre ami.</li>
      </ul>
      <p>Bases légales (RGPD) : l’exécution du contrat (votre compte et les fonctionnalités), notre intérêt légitime (sécurité, prévention des abus) et votre consentement (notifications push, que vous pouvez retirer dans les réglages du navigateur).</p>
      <h2>Qui reçoit des données</h2>
      <ul>
        <li><b>Google Firebase</b> (authentification et base de données) et <b>Vercel</b> (hébergement et fonctions serveur).</li>
        <li><b>OpenAI</b> (contrôle de sécurité des images, légendes et textes).</li>
        <li><b>Groq</b> ou <b>OpenAI</b> (transcription des messages vocaux, uniquement s’ils sont activés ; ces prestataires sont établis aux États-Unis).</li>
        <li><b>Open-Meteo</b> reçoit les coordonnées de la ville choisie pour afficher la météo.</li>
        <li>Les images d’actualité sont chargées directement depuis les serveurs des éditeurs (BBC, The Guardian, The New York Times, FRANCE 24, Le Monde), qui peuvent voir votre adresse IP.</li>
        <li><b>Unsplash</b> (et Pexels, si activé) : les photos d’inspiration sont chargées directement depuis leurs serveurs ; ils reçoivent donc votre adresse IP et peuvent compter les vues et téléchargements. Voir la <a href="https://unsplash.com/privacy" target="_blank" rel="noopener noreferrer">politique de confidentialité d’Unsplash</a>.</li>
        <li>Les autres membres voient ce que vous rendez public : nom, nom d’utilisateur, photo, bio et centres d’intérêt (sauf profil privé), tableaux publics et photos publiées.</li>
      </ul>
      <p>Certains de ces prestataires sont situés hors de l’Espace économique européen ; les transferts s’appuient sur les garanties qu’ils offrent, comme les clauses contractuelles types.</p>
      <h2>Stockage sur votre appareil</h2>
      <p>YourSpace utilise le stockage local du navigateur pour vos réglages, les actualités récentes et, si la personnalisation du fil est activée, ce que vous ouvrez et regardez dans le fil (pour le classer ; vous pouvez la désactiver ou la réinitialiser dans Fil → Personnaliser). Il utilise aussi un service worker pour les notifications. Nous n’utilisons pas de cookies publicitaires ni de suivi.</p>
      <h2>Durée de conservation</h2>
      <p>Jusqu’à ce que vous supprimiez les données ou votre compte. La suppression du compte efface le profil, les tableaux, les photos, les commentaires, les « j’aime » et les messages que vous avez envoyés. Les signalements faits par d’autres à votre sujet peuvent être conservés par sécurité.</p>
      <h2>Vos droits</h2>
      <p>Vous pouvez accéder à vos données, les corriger, les exporter et les supprimer, vous opposer à certains traitements et retirer votre consentement. L’essentiel se fait dans Profil → Modifier et Réglages. Pour le reste, écrivez à {contact}. Vous pouvez aussi saisir la CNIL (cnil.fr) ou votre autorité locale de protection des données.</p>
      <h2>Sécurité</h2>
      <p>Les connexions sont chiffrées, l’accès est contrôlé par des règles de base de données et les photos sont vérifiées avant publication. Les messages ne sont pas chiffrés de bout en bout : seules les personnes d’une conversation peuvent la lire dans l’application, mais l’administrateur du service a un accès technique à la base et ne s’en sert que pour traiter un signalement ou une obligation légale. Aucun service n’est parfaitement sûr ; signalez tout problème à {contact}.</p>
      <p className="sub" style={{ marginTop: 18 }}>Ce texte est un modèle et ne constitue pas un conseil juridique. Faites-le relire avant un lancement public.</p>
    </>
  );
}
