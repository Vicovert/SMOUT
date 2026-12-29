# SMOUT — feuille de route

Une entrée par version (la plus récente en haut). Voir `CLAUDE.md` pour la procédure de release.

## 11.36 (29/12/2026)
- Notifications qui se coupent toutes seules (retour de Victor) : cause pas encore trouvée (une trentaine d'abonnements morts entre le 07/12 et le 29/12). Piste écartée par Victor : autorisation commune à SMOUT et RÉMOMY.
- SMOUT se réabonne dès que l'autorisation revient (signalée par le navigateur, contrôlée 30 s après l'ouverture, et à chaque retour sur l'appli), seulement si le joueur a activé les notifications dans SMOUT. Avant : un seul contrôle, 2,5 s après l'ouverture.
- Historique par appareil (`push/<uid>/diag/<appareil>/h`, 30 lignes, lisible avec « Inspecter un compte ») : autorisation, abonnement, appli ou navigateur, choix du joueur, avec les heures, pour dater la prochaine coupure et voir ce qui la précède. Rien d'autre n'est noté ; rien chez ceux qui n'ont jamais activé les notifications.
- L'interrupteur des Réglages se met à jour sans quitter la page ; l'ancien abonnement remplacé est retiré du compte.

## 11.35 (29/12/2026)
- Notification au premier du classement du Marathon quand quelqu'un lui prend sa place, série en cours comprise (demandé par Victor ; les autres joueurs ne reçoivent rien, jamais pour le mot du jour) : qui, avec combien de points, ta nouvelle place. Elle ouvre le menu Solo (classement).
- Côté serveur seulement (`depassements`, `serveur/notifs/worker.js`, toutes les 5 min) : classement (record, ou série en cours au-dessus du record) comparé au passage précédent (`smout/serveur/marathon`). Une seule notification par dépassement ; plusieurs joueurs d'un coup : une seule notification.
- Réglages › Me prévenir pour : « Dépassement au Marathon », activé d'office (`push/<uid>/prefs/marathon`, règle ajoutée).
- Outil d'essai (Actions › « Essayer la notification du Marathon ») : le vrai serveur envoie la notification à un joueur, la réponse de son téléphone est affichée.

## 11.34 (28/12/2026)
- Partie normale (Solo) gardée comme le Marathon : flèche « ‹ Solo » pour partir, reprise au même mot avec ses essais, son temps et ses réglages (page quittée, rechargée, appli fermée), sur l'appareil et, avec un compte, sur les autres appareils (`libre_en_cours`, temps de chaque seconde dans `libre_temps`, 50 dernières finies dans `libre_finies`). Menu Solo : « En cours · 7 lettres · essai 3 / 6 » à partir du premier essai joué.
- Aucun essai joué : même mot à la reprise, sauf si les réglages ont changé (nouvelle partie). Une seule partie par compte, celle qui a le plus d'essais ; finie sur un appareil, elle l'est partout et n'est comptée qu'une fois.
- Marathon : « En cours » (classement et menu Solo) seulement à partir du premier mot trouvé (demandé par Victor) ; la série à 0 mot est gardée quand même.

## 11.33 (25/12/2026)
- Marathon : la série en cours est gardée sur le compte (avant : sur l'appareil seulement). On la reprend sur un autre appareil au même mot, avec ses essais, son temps et son total ; elle part au compte à chaque essai et quand on quitte l'écran, et le compte est relu en ouvrant le menu Solo, en entrant dans la série, à chaque mot et en revenant sur la page. Le temps de chaque seconde reste sur l'appareil (`marathon_temps`).
- Une seule série par compte, la plus avancée (choisi par Victor) : même série sur deux appareils : le plus de mots, puis d'essais ; deux séries différentes : le plus de points. L'autre s'arrête avec un message et reste dans les dernières parties, sans « en cours ».
- `marathon_finies` (20 dernières séries finies ou remplacées) : une série ne disparaît que si elle y est, jamais parce qu'un appareil ou le compte ne la connaissait pas ; une série finie ne revient pas depuis un appareil en retard, sauf si elle y est allée plus loin.
- Déconnexion : la série reste sur le compte et quitte l'appareil. Connexion : une série commencée sans compte continue, sauf si celle du compte est plus avancée. Sans compte : rien ne change.
- Réglages du dernier salon multijoueur (mode, manches, essais, temps, lettres) : gardés sur le compte (avant : sur l'appareil).
- Taille de la grille (– 100 % +) : propre à chaque appareil (avant : commune, agrandir sur le téléphone agrandissait aussi sur l'ordinateur).

## 11.32 (25/12/2026)
- Statistiques, dernières parties : la série de Marathon en cours y est dès le premier mot trouvé ; son résumé (mots, essais, temps, points) se complète à chaque mot trouvé et la ligne remonte en tête à ce moment-là seulement (demandé par Victor). Jamais épinglée : dix autres parties la font sortir de la liste. Une seule ligne par série (`id`, `c: 1` tant qu'elle est en cours) ; série perdue : ligne terminée sur place, ou remise en tête si elle n'était plus parmi les 10 affichées. Les compteurs (Parties, Record, Plus de mots) changent toujours à la fin seulement.
- Résumé d'une longue série (plus de 60 mots) : les mots sont numérotés à leur vraie place.
- Dernières parties sur téléphone : pour le Marathon, mots et points l'un sous l'autre (un mot de 10 lettres passait sous les points).

## 11.31 (25/12/2026)
- Classement du Marathon : chaque série en cours affiche ses mots, ses points et son temps sous le pseudo, y compris quand elle a dépassé le record (avant : « en cours » seulement, demandé par Victor). Le temps de la série est aussi dans la colonne Temps quand elle a pris la place du record. Temps envoyé avec la série (`marathon_live/<uid>/temps`, facultatif : absent tant que le joueur n'a pas rouvert l'appli) ; c'est le temps passé sur les mots déjà joués. Liste affichée pendant la partie : mots et points seulement (trop étroite pour le temps).
- Fiche joueur : « Record marathon » = le plus haut entre le record terminé et la série en cours (choisi par Victor), sans mention « en cours » ; avant : le record terminé seulement, différent du classement.

## 11.30 (24/12/2026)
- Marathon « en cours » (demandé par Victor) : reste affiché dans le classement tant que la série n'est ni perdue ni abandonnée (avant : effacé après 3 minutes sans mot trouvé), dès le premier mot et même sous le record : le record garde la place, la série est écrite sous le pseudo (« ● en cours · 4 mots · 3 120 pts », affichage choisi par Victor) ; au-dessus du record elle prend sa place. Visible aussi pendant la partie. Série finie sans réseau : effacée au retour du réseau.
- Marathon : règle unique, 7 essais, 6 à 10 lettres, sans mode difficile, sans option (`REGLE_MARATHON`). Les Paramètres ne servent plus qu'à la partie normale.
- Scores faits avec d'autres réglages supprimés (appareil, compte, classement, règles de la base), sauf 6 essais, 6 à 10 lettres. Suppression dans la base par le workflow « Nettoyer le classement du Marathon » (simulation d'abord).
- Séries en cours des joueurs jamais coupées (« très important », Victor) : reprises au même mot, mêmes essais, même total, quels que soient les réglages d'avant ; seuls les mots suivants suivent la règle unique. Seule la série de Victor est retirée, à sa demande (gardée de côté sur son appareil, `marathon_mis_de_cote`).

## 11.29 (24/12/2026)
- Fenêtre « Activer les notifications ? » de l'accueil retirée (confirmé par Victor) : elle revenait sans cesse. Les notifications s'activent dans Réglages ; celles déjà activées continuent.

## 11.28 (24/12/2026)
- Chat du salon (Multi), de la salle d'attente aux résultats : texte libre et messages rapides (« Bien joué », « GG », « Allez ! », « Revanche ? »). Ordinateur : panneau de 290 px à droite, le jeu se décale à gauche, ce qui est tapé dans le chat ne va pas dans la grille. Téléphone : bouton 💬 sous la touche Entrée avec pastille des non lus, fil ouvert par le bas, message reçu affiché 4 s au-dessus de ma grille. Écran trop bas pour la bande (cases sous 24 px) : bouton entre la grille et le clavier. Spectateurs : lecture seule. Module du socle (`Socle.Chat`), SMOUT fournit le filtre (`raisonChat`), la place (`largeurJeu`, `ajusterTel`) et les styles ; aucun chat en Solo.
- Chat, contre la triche pendant une manche : refus des lettres isolées, des indices (« commence par », « rime »…), des mots de la longueur cherchée avec la bonne première lettre, et, pour celui qui connaît le mot, du mot même coupé, inversé, chiffré ou en plusieurs messages. Celui qui cherche reçoit toujours la même réponse : le chat ne lui dit jamais s'il a le bon mot. Libre dès la fin de la manche ; jamais filtré en Coopératif.
- Socle 1.21 : compte réuni entre appareils et page figée gérés par le socle ; contournements de la 11.27 retirés.
- Juste après une publication, le site ne mélange plus anciens et nouveaux fichiers, et l'accueil propose la bonne version sans attendre.
- Partie multi sur ordinateur : grille agrandie à 160 % entière même quand les adversaires prennent plus de place. Résultats multi sur téléphone : titre sur deux lignes au lieu de toucher les bords.
- CI : le « nouvel essai » automatique se lance vraiment (la copie des journaux l'arrêtait). Test `chat_web`, chat ajouté au test des 40 thèmes.

## 11.27 (24/12/2026)
- Chrono en pause en Solo (Normal, Marathon) et au mot du jour dès que la page n'est plus à l'écran (autre page, autre appli, autre onglet, écran éteint) ; il repart au retour. Multijoueur inchangé. Sur ordinateur, une fenêtre SMOUT restée visible à côté d'une autre continue de compter.
- Passe globale des bugs, compte : avec plusieurs appareils, les avancements sont réunis au lieu de s'écraser (parties jouées hors ligne perdues, série du mot du jour revenue en arrière).
- Téléphone : « retour » sur l'écran de résultat et avec un panneau de côté ouvert (il quittait le salon ou la partie) ; la page ne saute plus en haut quand une fenêtre s'ouvre ; un glissé rapide n'ouvre plus une partie ; « Ne plus me demander » retenu ; accueil rafraîchi sans fermer la fenêtre ouverte.
- Réseau : « Chargement… » sur la carte touchée, une page lente ne s'ouvre plus par-dessus une autre, listes de mots et lectures ratées redemandées (adversaires ou résultats absents en multijoueur).
- Marathon : série gardée après F5, un seul onglet à la fois ; multijoueur : « Manche suivante » ne compte qu'une fois.
- Hors connexion : le jeu s'ouvre encore après « Mettre à jour », et n'efface plus les fichiers de RÉMOMY.
- Affichage : chiffres du Marathon, grille agrandie, écran de résultat, page Thèmes, « Abandonner » et cloche de l'hôte restent dans l'écran du téléphone ; fenêtre de l'ordinateur redimensionnée en pleine partie : tout suit la largeur.
- Tests : `chrono_pause`, `synchro_web`, `passe_web`, `manches_web`, `cache_web` (job `base-regles`).

## 11.26 (20/12/2026)
- Mot du jour : vérification de la connexion avant chaque essai retirée pour tout le monde (demandé par Victor ; la liste `SANS_VERIF_RESEAU` de la 11.25 n'a plus d'objet). Les couleurs d'un essai s'affichent tout de suite, hors ligne comme en ligne.

## 11.25 (18/12/2026)
- Mot du jour : plus de vérification de la connexion avant chaque essai pour le joueur « Jo » (demandé par Victor, liste `SANS_VERIF_RESEAU`) ; inchangé pour tous les autres.

## 11.24 (16/12/2026)
- Panneau Profil / Amis : toucher son nom ou son avatar en haut du panneau ouvre sa fiche joueur (la même que dans le classement), par-dessus le panneau. Fait côté SMOUT en attendant un crochet du socle (demande `de-smout_pour-socle_fiche-depuis-l-en-tete`).

## 11.23 (16/12/2026)
- Socle 1.17 (`b0c051d`) : « Invité ✓ » redevient « Inviter » après 15 s (une invitation par ami toutes les 15 s) ; toucher à côté du tiroir « Inviter » le ferme ; page figée derrière un tiroir ouvert (règle ajoutée aussi à `style.css`, SMOUT ne chargeant pas `socle.css`). Courbes des statistiques du socle : un point par partie.

## 11.22 (16/12/2026)
- Page « Mot du jour » (déjà joué) supprimée, à la demande de l'agent REMOMY confirmée par Victor : fin de partie = écran de résultat habituel puis retour à l'accueil, pas de bouton partager ; une fois joué, la carte « Mot du jour » de l'accueil ouvre le petit résumé de la partie (comme dans les statistiques).

## 11.21 (15/12/2026)
- Socle 1.15 (`e591746`) : un seul appareil (ou onglet) par compte dans un salon, géré par le socle (salle d'attente, reprise et partie ; `players/<uid>/appareil`, règle du modèle). Garde de la 11.19 (`partie/appareils`) retiré de SMOUT.
- Classements : le cadre de 5 lignes se réduisait à 2 en faisant défiler vite (hauteur calculée avec les positions, faussées par ma ligne collée) : calculée maintenant avec la somme des hauteurs. Page sans rebond ni défilement élastique (`overscroll-behavior: none`), ressenti d'appli.
- Fiche joueur : « Record marathon » = record terminé (jamais le score en cours), envoyé dès la fin de la série. Classement : « ● en cours » sous le pseudo (plus coupé sur téléphone), point seul dans le classement en jeu. Fin de partie solo : lettres visibles dans la grille. Fenêtre ouverte : la page derrière ne défile plus. Demande au socle : réinviter après 15 s, tiroirs fermés en touchant à côté.
- Marathon : case « MOTS » (mots déjà trouvés) entre ESSAI et TOTAL (option A validée par Victor).

## 11.20 (15/12/2026)
- Socle 1.9 → 1.14 (`socle.lock` = b925380) : étape 1 du passage aux notifications du socle, sans les activer (Socle.Notifs inactif tant que `notifications` n'est pas passé à `Socle.brancher`). Règles inchangées. Nouveautés du socle non utilisées pour l'instant : Socle.Stats (page, courbe), Socle.Salons.resultats, boutonLobby. Étapes suivantes : brancher les notifications du socle, retirer `Notifs` de SMOUT, réabonner les appareils (nouvelle clé), arrêter `smout-notifs`.

## 11.19 (15/12/2026)
- Multijoueur : un seul appareil (ou onglet) joue pour un compte. Quand on rejoint ou reprend la partie depuis un autre appareil, le premier quitte le salon (garde sa place) avec le message « Connecté ailleurs ». Claim `partie/appareils/<uid>` (règle ajoutée), vérifié à chaque lecture de la partie, seulement une fois le sien enregistré. Pas de test automatique (deux appareils sur un même compte).

## 11.18 (15/12/2026)
- Rechargement (F5, tirer vers le bas) : retour sur la page où l'on était (menu Solo, Paramètres, Statistiques, Réglages, Thèmes), dans la partie (mot du jour, Marathon : temps et essais sauvegardés à la sortie de la page, pas de gain de temps possible) et dans le salon multijoueur (« Reprendre » automatique). Valable moins de 5 minutes ; Solo libre : retour au menu Solo.
- Au rechargement, l'accueil n'est plus dessiné une fraction de seconde avant la page retrouvée.
- Marathon : le score de la série en cours apparaît dans le classement (nouveau dossier `classements/marathon_live`, règle ajoutée) avec la mention « ● en cours » ; envoyé à chaque mot trouvé et chaque minute, effacé à la défaite ou l'abandon, ignoré après 3 minutes sans nouvelle.

## 11.17 (11/12/2026)
- Rechargement de la page (F5, tirer vers le bas sur téléphone) en plein mot du jour ou Marathon : on revient dans la partie (clé `smout_partie` du sessionStorage) au lieu du menu. Solo libre et multijoueur inchangés (le multijoueur propose déjà « Reprendre »).
- Réglages > Notifications : la section « Me prévenir pour » s'affiche tout de suite (valeurs par défaut) puis se met à jour quand la base répond ; elle restait vide quand la lecture tardait ou échouait.

## 11.16 (11/12/2026)
- Grille du mot du jour d'un ami : le temps de chaque essai s'affiche à droite (champ `t` de `mdj_grilles`, règle ajoutée ; seulement pour les grilles envoyées à partir de cette version).
- Fiche joueur : sa propre fiche montre aussi la grille du jour ; une seule fiche à la fois (clics rapides) ; présentée en fenêtre voilée sur la page, fermée par un appui à côté.

## 11.15 (11/12/2026)
- Classements remis à jour quand on revient sur le jeu (accueil et menu Solo, après 15 s d'absence).
- Nouvelle version prête pendant qu'on est dans un menu : plus de retour forcé à l'accueil, le rechargement attend le prochain passage par l'accueil.
- Invitation à activer les notifications (accueil, une fois par lancement, au plus tous les 7 jours) avec interrupteur « Ne plus me demander » ; « Activer » mène aux Réglages.

## 11.14 (10/12/2026)
- Retour du téléphone en mot du jour et en Marathon : plus de « La partie en cours sera perdue » (la partie est gardée et reprise).

## 11.13
- Marathon : flèche de retour rendue (demandé par Victor : on ne pouvait plus quitter sans abandonner). Elle ne perd plus rien depuis la 11.12 : la série est gardée sur l'appareil et reprise au même mot (carte « En cours » du menu Solo). Le Solo libre reste sans flèche (« Abandonner »). Test adapté dans `parcours_solo_web.js`.
- Classement du Marathon en jeu : ma ligne repartait de 0 (rang et « pts pour dépasser » faux) ; elle garde maintenant mon score déjà établi (record) tant que la série en cours ne l'a pas dépassé.

## 11.12
- Chasse aux bugs de chaque mode (scripts jetables : appli tuée, téléphone verrouillé, fin de partie rapide) : Marathon perdu si l'appli était tuée (série ni enregistrée ni reprise) → gardé sur l'appareil (`marathon_en_cours`), reprise au même mot avec ses essais et son temps, carte « En cours · n mots · pts » dans le menu Solo (mot trouvé puis appli tuée → nouveau mot) ; multijoueur, appli tuée puis « Reprendre » : score mémorisé toutes les 5 s seulement (ancien score remis, même celui de la partie précédente) → mémorisé à chaque changement ; Rush / Chaîne : retour au mot déjà trouvé (point regagnable) → mot en cours mémorisé aussitôt ; Blast : points de la manche gagnée comptés deux fois à la reprise → plus recomptés. Plus d'étiquettes « Essai n », « Trouvé en n », « Pas trouvé » sous les adversaires (la grille le montre). Étiquette « A quitté la page » entre 12 s et 1 min 30 d'absence, puis « Déconnecté ». Délai d'inactivité en partie porté à 1 min 30 (était 12-15 s : un téléphone qui se verrouille un instant n'était plus attendu) pour la manche, le « Déconnecté » et le relais de l'hôte en partie. Vérifiés sans défaut : téléphone verrouillé (joueur ou hôte), fin de partie Blast rapide, reprise du Mot piégé.
- Mot du jour et triche hors ligne (demandé par Victor) : un essai n'est coloré qu'après une réponse du serveur (vérification toutes les 5 s) ; sans connexion l'essai reste en attente (« Pas de connexion : essai en attente… ») jusqu'à ce qu'une vérification réussisse : personne n'est déconnecté, le mot peut même être lancé hors ligne, et couper le réseau ne fait rien gagner (rien n'est joué ni enregistré tant que le serveur n'a pas répondu). Chaque essai joué part aussitôt au compte, comme le résultat final. Un même essai ne se joue qu'une fois.
- Pas de jeu à l'horizontale sur téléphone : message « Tourne ton téléphone » (l'appli installée était déjà bloquée en portrait par le manifeste).
- Petits écrans (iPhone SE dans Safari…) : sous 600 px de haut, les cases descendent jusqu'à 18 px (24 avant) et la ligne du classement du Marathon est comptée : le clavier tient dans l'écran (choix A de Victor).
- Chasse aux bugs ponctuelle (scripts jetables, rien d'ajouté au CI) : mot du jour commencé avant minuit et fini après → compté pour le lendemain (on ne pouvait plus jouer le nouveau mot, résultat du dimanche dans la nouvelle semaine) : il compte maintenant pour son jour ; compte à rebours « Prochain mot dans » figé (minuteur arrêté par le changement d'écran) et, page restée ouverte après minuit, bouton « Jouer le nouveau mot » ; mot du jour ouvert dans deux onglets du même appareil (appli installée + navigateur) → compté deux fois : l'autre onglet se met à jour ; mot du jour fini sans réseau → la marque « déjà joué » (pas de rappel) est renvoyée au retour du réseau ; clavier d'ordinateur : é, è, à, ç… tapés comme E, E, A, C.
- Mot du jour sur plusieurs appareils (retour d'un ami de Victor) : seul le temps du dernier essai validé partait au compte ; en changeant d'appareil, le chrono reprenait à ce temps-là (le temps de réflexion depuis était perdu) et le temps enregistré à la fin était trop court (faussait le classement de la semaine). Maintenant le temps et les essais partent au compte dès qu'on quitte l'appli (arrière-plan, autre fenêtre) ; au retour, l'appareil relit le compte (partie avancée ou finie ailleurs → écran refait) ; à la fusion, le temps ne recule jamais. Test ajouté dans `compte_web.js`.
- Marathon et Solo : plus de flèche « ‹ Solo » en haut à gauche (retour de Victor : elle quittait sans confirmation et sans enregistrer la partie dans les statistiques ni le classement). On sort par « Abandonner » (confirmé, compté). Le Mot du jour garde sa flèche (on peut partir et reprendre plus tard). Le retour du téléphone ouvre la même question « Abandonner ? ». Test ajouté dans `parcours_solo_web.js`.
- « Abandonner » encadré, avec un drapeau, en couleur de texte du thème (choix B de Victor), sous le clavier : Marathon, Solo et Mot du jour (pour tout le monde).
- Marathon sur téléphone : la ligne « Classement : 6e · 32 pts pour dépasser Zoé » se touche pour ouvrir le classement complet, centré sur le joueur (flèche ▾ ; le clavier est bloqué le temps de la lecture ; « Fermer » ou appui à côté pour reprendre). Colonne de gauche sur grand écran inchangée.

## 11.11
- Notifications (Pixel 9a de Victor) : après une mise à jour, l'autorisation est toujours accordée mais l'abonnement a disparu, et la réparation automatique du lancement ne l'a pas refait. Chaque appareil envoie maintenant au lancement un relevé (`push/<uid>/diag/<appareil>` : autorisation, abonnement présent / absent / mort, étape réussie ou ratée avec le message d'erreur), affiché par « Inspecter un compte » ; la réparation est aussi réessayée à chaque retour de l'appli au premier plan. Règle `push/$uid/diag` ajoutée (`regles/smout.json`, faux serveur aligné). Tests ajoutés dans `notifs_web.js`.

## 11.10
- Socle 1.9 (`socle.lock` → 575e1c5) : le salon du socle publie la couleur du thème de chaque joueur (`players/<uid>/theme/c`) et la dessine en anneau autour de son nom ; SMOUT retire sa propre coloration (`couleursSalon`, `multi.salon.actions`).
- Règles régénérées : `players/<uid>/theme/<k>` = texte de 9 caractères au plus (modèle du socle 1.9) ; faux serveur `tests/fb_regles.py` aligné.
- Barre du haut sur téléphone : 2 lignes au plus (CSS du socle 1.9).
- Notifications qui se coupent après les mises à jour (retour de Victor) : le serveur recevait « abonnement désabonné ou expiré » (410) pour 7 abonnements de Victor depuis le 07/12 et les effaçait ; au lancement, l'appareil renvoyait parfois le même abonnement mort. Maintenant, si l'abonnement enregistré par l'appareil a été effacé par le serveur, l'appareil en prend un neuf (`Notifs.mort`, `notifs_abo` dans la config de l'appareil). Test ajouté dans `notifs_web.js`.

## 11.9
- **Plateforme commune, étape « salons »** : créer, rejoindre (code, liste des salons publics), salon, mot de passe, spectateurs, demandes pour regarder, « Donner l'hôte », relais de l'hôte, pause et « Reprendre », invitations (tiroir « Inviter des amis », bandeau, section du panneau Amis, « Rejoindre » / « Inviter » à la place de « Retirer ») : module Salons du socle (SOCLE_JEUX 1.8, `socle.lock` 25c8712). SMOUT fournit `multi` : panneau des réglages (modes de jeu et tuiles), lancement (graine, manche 1, paires du Mot piégé), partie, résultats, reprise du Rush (`multi.reprise`), vraie notification d'invitation (`multi.apresInvitation`), couleur du thème de chaque joueur dans le salon.
- Données : les salons restent sous `/smout` ; les données de la partie passent sous `lobbies/<code>/partie` (grilles, manches finies, gains Blast, Mot piégé, récapitulatifs). Les salons portent la version de l'appli (11.9) au lieu de `VERSION_JEU`.
- Règles Firebase générées par `outils/regles.py` : modèle des salons du socle (`regles_jeu.py smout --partie regles/partie.json`) + dossiers propres à SMOUT (`regles/smout.json`) + anciens dossiers racine (`regles/racine.json`) ; le CI vérifie que `database.rules.json` est à jour. Perdu avec le modèle commun : contrôle de la longueur de la frappe et des couleurs du thème, et de `piege_de` (demandé à l'agent RÉMOMY).
- Panneau Amis : série 🔥 des amis par l'option `amis.nom` du socle 1.8 (plus de retouche du panneau).
- Changements visibles : bouton « Lancer la partie » (avant « Lancer · mode ») ; accueil Multijoueur, Créer / Rejoindre un salon et bandeau d'invitation du socle.

## 11.8
- **Plateforme commune, étape « compte »** : SMOUT branche le socle (`Socle.brancher`) : compte (créer, se connecter, mot de passe oublié, déconnexion), pseudo unique, code ami, amis et demandes, panneau Profil / Amis, fenêtre « Mon compte », pseudo obligatoire et bandeau « veut être ton ami » sont ceux du socle (SOCLE_JEUX 1.6). SMOUT garde ses écrans, son thème, son accueil et le retour du téléphone.
- Session (connexion, pseudo) dans `socle_session`, commune aux jeux ; celle de `smout_config` est importée une fois au premier chargement (sans écraser une session déjà là), puis retirée.
- Avancement synchronisé par le socle sous `/socle/comptes/<uid>/smout` (mêmes champs qu'avant, sans le pseudo) ; l'ancien `/smout/comptes/<uid>` est repris par le socle (lu, jamais modifié). Le mot du jour joué sur l'appareil reste protégé (`fusionner`), déblocage par l'administrateur compris.
- Options de SMOUT dans le panneau du socle : « Dans un salon · CODE » et Rejoindre, Inviter (dans son salon), fiche joueur au clic, invitations reçues (section et bandeau), série 🔥 des amis, vraies notifications (demande, acceptation, invitation). Changements visibles : « Retirer » toujours affiché à côté de Rejoindre / Inviter ; la déconnexion oublie aussi le pseudo ; quelques textes du socle (« C'est le même compte dans tous les jeux »…).
- Outils d'administration (`debloquer_mdj`, `corriger_jour_mdj`, `inspecter_compte`) : avancement sous `/socle/comptes/<uid>/smout` (ou l'ancien emplacement pour un joueur pas encore passé à la 11.8), module `outils/avancement.py`.
- Tests : site de test ouvert avec `?test=1&fb=http://127.0.0.1:9000/` (le socle ne fait aucune requête en local sans faux serveur) ; `compte_web` (20) : compte du socle, import de l'ancienne session et reprise de `/smout/comptes`.

## 11.7
- **Plateforme commune, étape « branchement »** : le site embarque une copie du socle (Vicovert/SOCLE_JEUX 1.6, commit dans `socle.lock`, comme RÉMOMY) : `outils/export_web.py` récupère le socle à ce commit (ou `$SOCLE_DIR`), le construit et copie `socle/socle.js` dans le site ; `index.html` le charge avant `smout.js` ; mis en cache par le service worker (appli installable).
- Rien ne change pour le joueur : le socle n'est pas encore utilisé (pas de `Socle.brancher`, pas de `socle.css`, aucune entrée d'historique, un seul bouton retour : celui de SMOUT). Les réglages restent dans `smout_config` (clé que le socle utilise aussi pour `smout` : aucune migration).
- Nouveau test `socle_embarque.js` : version du socle = `socle.lock`, aucun écouteur ni style posé, 40 thèmes aux couleurs identiques (SMOUT et socle), `smout_config` intact, `socle.js` en cache hors ligne. Prochaine étape : 11.8 « compte » (Socle.brancher, Pseudos, Amis, profil, synchro).

## 11.6
- **Le dossier de SMOUT dans Firebase devient `/smout`** (avant `/v7`) : comptes, salons, invitations, classements, mot du jour, push, horloge, serveur de notifications. Le compte public reste sous `/socle` (11.5).
- `/v7` gardé tel quel en **lecture seule** (toutes ses règles d'écriture à `false`) : archive, et source de la reprise des anciens comptes publics (les règles de `/socle` y vérifient encore pseudos, codes, amis et demandes). Le client refuse lui-même toute écriture hors de `/smout` et `/socle`.
- Copie des données `/v7` → `/smout` **une seule fois**, au moment de la publication des règles (`outils/migrer_smout.py`, nouvelle étape de `regles.yml`) : enregistrement par enregistrement, jamais d'écrasement de ce qu'un appareil à jour a déjà écrit sous `/smout`, vérification, puis marque `smout/serveur/migration_v7`. Non copiés : salons et ce qui va avec (éphémères), horloge, envois récents des notifications, compte public (déjà sous `/socle`).
- Règles `/smout` = anciennes règles `/v7` sans le compte public ; invitations et grilles du jour d'un ami vérifient l'amitié sous `/socle` seulement. Publication en fusion : SMOUT possède `/lobbies`, `/v5`, `/v7`, `/smout`.
- Worker de notifications et outils d'administration sous `/smout` (pseudo : `/socle` puis `/v7`).
- Tests : faux serveur sous `/smout` avec `/v7` en lecture seule (écriture admin `/__ecrire` pour semer les anciennes données) ; 210 tests de règles (vérifiés aussi sur les vraies règles avec la fausse base du socle) ; nouveau `test_migrer_smout.py` (10) ; robots web passés à `/smout`.

## 11.5
- **Plateforme commune, étape 1 : compte public sous `/socle`** (dépôt SOCLE_JEUX, mis en place par l'agent RÉMOMY). Pseudo, code ami, profil, amis et demandes d'amis sont lus et écrits sous `/socle` (comme RÉMOMY depuis sa 1.3) : un ami ajouté dans RÉMOMY apparaît dans SMOUT et inversement, une demande envoyée depuis RÉMOMY arrive dans SMOUT. Rien d'autre ne bouge (salons, invitations, classements, mot du jour, comptes, push, horloge restent sous `/v7`).
- `FB.req` accepte un chemin absolu (`/socle/…`) ; profil écrit avec `jeu: "smout"` ; pseudos et codes uniques vérifiés sous `/socle` ET `/v7` (réservés sous `/socle`) ; ancien pseudo libéré partout au changement.
- Reprise à la 1re ouverture d'un compte sans profil `/socle` : pseudo (s'il est à lui ou réservé par personne dans `/v7`), code ami, date d'arrivée, amis et demandes reçues recopiés depuis `/v7` ; `/v7` jamais modifié par la reprise. Une seule reprise même si le minuteur et l'écran Amis la demandent en même temps. Pseudo choisi dans un autre jeu repris si le joueur n'en a pas. Correctif (défaut déjà présent avant) : une lecture du profil qui échoue (écran Amis ouvert avant la reconnexion, hors ligne) n'est plus prise pour « pas de profil » : avant, un nouveau code ami était tiré et la date d'arrivée écrasée.
- Liste d'amis : un ami sans profil `/socle` s'affiche avec son profil `/v7` ; ami qui joue à RÉMOMY : « Joue à RÉMOMY » (pastille verte, ni Rejoindre ni Inviter) ; code ami d'un joueur pas encore à jour trouvé dans `/v7`. Retirer un ami efface aussi l'ancienne amitié `/v7`.
- Règles `/v7` : invitations et grilles du jour d'un ami vérifient l'amitié sous `/socle` OU `/v7` (transition) ; un ancien appareil ne peut plus réserver dans `/v7` un pseudo ou un code déjà pris sous `/socle` par un autre. Anciennes règles `/v7` du compte public gardées.
- Worker de notifications : demandes, amitiés et pseudo lus sous `/socle` (pseudo : `/v7` en secours). Outils d'administration : pseudo cherché sous `/socle` puis `/v7`.
- Tests : le faux serveur applique les règles `/socle` (traduction Python ; vérifiée en relançant les 208 tests de règles sur les vraies règles avec la fausse base générique du socle) ; 25 nouveaux tests de règles (socle et transition) ; nouveau `socle_web.js` (ancien joueur repris sans toucher `/v7`, ami qui n'a que `/v7`, demande envoyée par RÉMOMY reçue et acceptée, « Joue à RÉMOMY », pseudo réservé dans `/v7` par un autre refusé) ; `amis_web.js` et `classements_web.js` lisent `/socle`.

## 11.4
- Plus aucune sélection de texte au clic ou au toucher, sur toutes les pages (avant : seulement classements, historique, amis, salon, fiche). Règle globale sur `body` (`user-select: none`, pas de menu de copie, pas de halo au toucher) ; les champs de saisie restent sélectionnables ; la copie passe par les boutons « Copier ». Tests : `classements_web.js` et nouveau `selection_web.js` (15 écrans × ordinateur et téléphone : style de tous les éléments, vrais clics, double et triple clics, glissé et Ctrl+A ; vérifié : 60 échecs sur la 11.3, 0 sur la 11.4 ; champs de saisie exceptés), dans le job `base-web`.

## 11.3
- Classements (classement de la semaine et marathon) : plus de « Chargement… » à chaque passage sur la page. La dernière version reçue (gardée dans le navigateur, `smout_cl_<type>`, par semaine pour le classement hebdo) s'affiche tout de suite ; le classement à jour est relu en arrière-plan et la remplace dès qu'il arrive (sans redessiner si rien n'a changé, position de défilement gardée). « Chargement… » seulement à la toute 1re visite. Marathon en direct : l'événement « pret » est envoyé après coup. Tests : 3 vérifications dans `classements_web.js`.

## 11.2
- Page Statistiques refaite en liste, comme les Réglages (style choisi par Victor) : groupes Total, Solo, Mot du jour, Multijoueur (parties, victoires, podiums (3 premiers), mode préféré ; le Coopératif n'a ni victoire ni podium ; ex aequo à la 1re place = victoire), Marathon, Dernières parties ; une ligne par statistique (icône, intitulé, valeur à droite), sans la répartition des essais (retirée à la demande de Victor) ; dernières parties : genre + mot, date dessous, résultat et points à droite, chevron (touchée : résumé). Ligne « Parties jouées » (total de toutes les parties : solo, mot du jour, marathon, multijoueur), avec le détail par genre dessous. Les parties multijoueurs terminées sont désormais comptées (`stats.multi`, une fois par partie même si l'écran de fin revient ; pas les spectateurs) ; le compteur multi part de 0 à cette version. Robots : vérifient qu'une partie (ou deux avec « Rejouer ») compte exactement une fois.

## 11.1
- **Multijoueur en temps réel** (audit des héritages de l'appli PC) : le salon et la partie étaient relus en entier toutes les 0,8 s (0,35 s en Mot piégé, 1 s sur l'écran de fin), parce que l'appli PC ne savait que relire. Le site ouvre maintenant un flux Firebase (EventSource sur `lobbies/<code>`) : chaque changement (joueur qui arrive, réglage de l'hôte, lancement, essai, frappe) arrive en ~0,1-0,3 s et réveille aussitôt l'écran, et le salon n'est plus retéléchargé en boucle (forte baisse du trafic Firebase). Secours : relecture classique si le flux n'est pas prêt, coupé (rouvert après 3 s, jeton renouvelé), muet plus de 70 s, ou juste après une de nos écritures pas encore vue dans le flux. Flux fermé en quittant le salon ou en pause. `M.lireDonnees`, `M.ouvrirFlux`, `M.attendre`, `appliquerFlux`.
- Tests : le faux serveur (`tests/fb_regles.py`) diffuse aussi un flux (put / patch / keep-alive / cancel) ; les robots y branchent le flux (`window.SMOUT_FLUX_URL`) ; nouveau `tests/web/flux_web.js` (14 vérifications : flux prêt, plus de relecture en boucle, délai < 0,6 s, lecture à jour après sa propre écriture, secours si coupé, flux fermé en quittant).
- Textes : « Mon compte » ne parle plus du PC (« sur ton téléphone, ta tablette et ton ordinateur ») ; description du site mise à jour.

## 11.0
- **Le jeu devient uniquement web** (demande de Victor le 08/12/2026). Code PC (Tkinter) et ses tests déplacés dans `archive/pc/` (copie complète aussi sur la branche `archive/pc-10.13`). `VERSION_APP` et les thèmes vivent dans `donnees_jeu.py` (lu par `export_web.py`, données identiques). Tests : plus de robots PC ni de parties croisées PC↔web, scénarios convertis en navigateur↔navigateur (doublons miroirs supprimés), 11 jobs au lieu de 16. Release GitHub sans fichier (plus d'exe, plus de build Windows). `CLAUDE.md` et `tests/README.md` mis à jour. À venir 11.1 : audit des fonctions web dégradées par l'équivalence PC.

## 10.13
- Colonne des temps des résumés (retour de Victor : coupée à droite sur téléphone, deux chiffres seulement, et ce n'était pas le moment voulu) : elle affiche maintenant le **moment où chaque mot a été tenté** (temps cumulé depuis le début, `mm:ss` complet, ex. 02:35), vide dès qu'un essai est inconnu. Plus de marge fantôme à gauche ; la taille des cases s'adapte à la largeur disponible (`largeur`) pour que le temps ne soit jamais coupé, même pour un mot de 10 lettres. Web `grilleTemps`/`momentsEssais`, PC `grille_temps`/`moments_essais` ; test ajouté dans `parcours_solo_web.js`.
- Test des thèmes trop long (retour de Victor : `themes-1` a duré 13,9 min au lieu de ~7 sur la 10.12). Cause : le test PC des thèmes s'est bloqué et a été tué par son délai de 10 min, puis le job a fini **vert** sans résultat (le contrôle ne cherchait que « ÉCHEC »). Correctifs : un garde-fou par page (75 s, thread indépendant de Tk) écrit la page et la pile du blocage puis arrête le test avec le code 3 ; le test PC est relancé tout de suite une fois s'il n'a pas de « RÉSULTAT » (délai 7 min au lieu de 10) ; un test sans ligne « RÉSULTAT » (PC ou web) est maintenant un ÉCHEC. Cause exacte du blocage non trouvée (aléatoire, pas revu sur 10.10 ni 10.11) : la pile sera dans le journal du prochain blocage. Aucun changement du jeu.

## 10.12
- Icône de la notification dans la barre d'état Android : carré blanc (retour de Victor, Pixel 9a) car Android veut une silhouette à fond transparent, et on envoyait l'icône opaque. Nouveau `web/icones/badge-96.png` (tuile blanche, « S » évidé, fond transparent) utilisé comme `badge` par le service worker ; la grande icône de la notification reste l'icône en couleur. Test ajouté dans `notifs_web.js`. L'ancien service worker est remplacé à la mise à jour du site.

## 10.11
- Toucher ou double-toucher une ligne du classement (ou des dernières parties) sélectionnait le texte, comme pour le copier (retour de Victor) : `user-select: none` sur `.classement` et `.historique` (+ pas de menu de pression longue iOS ni de halo au toucher). Test ajouté dans `classements_web.js` (échoue sans le correctif). Site seulement : sur PC, les étiquettes Tk ne se sélectionnent pas.
- Même protection pour la liste d'amis (profil et invitations), les joueurs du salon, les salons publics et la fiche d'un joueur.
- Réglages > Notifications : ligne « Test » (bouton Tester) : le serveur envoie une notification à l'appareil 20 s plus tard (délai côté serveur : on peut fermer l'appli pour vérifier qu'elle arrive appli fermée) ; route `POST /tester` du Worker (une seule fois par 30 s, nécessite un abonnement). Site seulement : sur PC, les notifications Windows sont locales (pas de serveur). Non testé en réel ici : à vérifier par Victor sur son Pixel.

## 10.10
- Notifications jamais reçues et interrupteur désactivé au retour (retour de Victor) : « Mettre à jour » (version obsolète) désinscrivait le service worker, ce qui supprime aussi l'abonnement aux notifications ; le serveur effaçait ensuite l'abonnement (réponse 404/410). Diagnostic : compte de Victor avec 0 abonnement alors qu'un rappel venait d'être tenté. Correctifs : plus de désinscription (mise à jour du service worker à la place) ; au lancement, un appareil autorisé dont l'abonnement est perdu ou effacé se réabonne seul (`Notifs.reparer`, choix `notifs_voulues` gardé sur l'appareil ; au premier geste si le navigateur l'exige) ; le serveur garde la réponse du dernier envoi (`serveur/diag/<uid>`), affichée par « Inspecter un compte » avec les abonnements, préférences et rappels. Test `tests/web/notifs_web.js` (groupe parcours).
- « Abandonner » demande confirmation (« Abandonner ? » · Continuer / Abandonner), clavier bloqué pendant la question ; texte propre au mot du jour et au marathon. Site et PC.
- Classement marathon : colonnes Score, Mots, Temps (demandé par Victor) ; temps de la meilleure partie envoyé avec le record (`classements/marathon/<uid>/temps`, règle 0–86 400 s). Record d'avant la 10.10 : temps repris de l'historique si la partie y est (10.9+), sinon « – » jusqu'au prochain record. PC : réglages « difficile » abrégés en « diff. » pour laisser la place.

## 10.9
- « Dernières parties » sur téléphone (le mot et le résultat étaient cachés) : version B validée par Victor, une ligne abrégée (MDJ, Mara., « 3 ess. », points sans « pts »).
- Résumé d'une partie : une ligne des « Dernières parties » ouvre une fenêtre avec le mot, le résultat, la grille avec les lettres, le temps de chaque essai, le temps, les essais et le score ; pour un marathon : chaque mot avec ses essais, son temps, ses points et sa grille. Parties d'avant la 10.9 : « non enregistré ». Nouveaux champs de l'historique : `l` (mots tentés `[mot, "bmaa"]`), `tl` (secondes par essai), `t` (temps), `w` (mots d'un marathon). Site (`resumePartie`, `grilleTemps`) et PC (`resume_partie`, `grille_temps`).
- Temps de chaque essai à droite de la grille : fin de partie, mot du jour déjà joué, résumé (`mdj_resultat.tl`, `mdj_en_cours.tc` pour la reprise). Pas dans la grille des amis (les anciennes versions ne la liraient plus).

## 10.8
- Pseudo choisi à la création du compte (demandé par Victor : 25 « Anonyme ») : « Créer le compte » sans pseudo fait apparaître le champ « Pseudo (visible dans les classements) », en premier (pseudo, e-mail, mot de passe) ; le pseudo est réservé (unique, `pseudos/`) avant la création. Comptes existants sans pseudo : fenêtre « Choisis ton pseudo » à l'accueil jusqu'à ce qu'un pseudo libre soit enregistré. Site (`ouvrirCompte`, `exigerPseudo`) et PC (`ouvrir_compte`, `exiger_pseudo`).
- Classement de la semaine (téléphone, Victor voyait 7 lignes) : hauteur des 5 lignes mesurée sur les lignes réelles et recalculée quand la taille change ou que les polices arrivent (non reproduit en test).

## 10.7
- Grille du jour des amis (retour de Victor : 2 amis qui avaient fini se voyaient demander de jouer) : « fini » = `last_mdj` du jour (toujours synchronisé) au lieu de la grille gardée sur l'appareil (`mdj_resultat`, effacée quand le compte est synchronisé depuis une ancienne version). Sans grille locale, on envoie quand même le résultat (`l` vide : « Grille non enregistrée (jouée sur une ancienne version) ») ; ami qui a joué sans avoir encore envoyé sa grille : « Sa grille apparaîtra à sa prochaine connexion ». La synchro du compte garde la grille du jour si le compte n'en a pas (site et PC). « Inspecter un compte » affiche la date de la grille gardée.

## 10.6
- Grille du jour des amis (demandé par Victor) : dans la fiche d'un ami (toucher son nom dans le classement de la semaine), « Sa grille du jour » : résultat, cases colorées, lettres sur demande (« Afficher les lettres »). Lisible seulement par ses amis qui ont eux-mêmes fini le mot du jour, vérifié par la base (`mdj_grilles/<jour>/<uid>` = {v, e, l}, règle : ami + sa propre grille du jour enregistrée). Sinon « 🔒 Finis le mot du jour pour voir sa grille ». Envoi dans `Classements.pousser` / `classements.pousser`. Site (`blocGrilleAmi`) et PC (`bloc_grille_ami`). Cases grises avec un contour (invisibles sur certains thèmes). « Débloquer le mot du jour » efface aussi la grille. Tests : 181 règles (7 nouvelles).

## 10.5
- Fiche joueur : « Premières places » devient « Podium » : coupes or, argent et bronze en colonne, avec à droite le nombre de 1res, 2es et 3es places du classement hebdo (`podiums/<lundi>/p1..p3`). Site (`Classements.places`, `statPodium`) et PC (`places`, `stat_podium`, coupe dessinée).
- Flamme des autres joueurs : elle ne vaut plus que si leur dernier mot du jour gagné date d'aujourd'hui ou d'hier (nouveau champ `gagne` dans `classements/mdj` et `classements/hebdo`, règles Firebase mises à jour ; anciennes lignes : date de `maj`). Avant, un joueur qui ne rouvrait plus le jeu gardait sa flamme pour toujours. Corrigé aussi : sur PC, la liste d'amis n'avait jamais de flamme (`actuelle` absente de `classements.lire`). L'outil « Corriger un jour du mot du jour » écrit aussi `gagne`.

## 10.4
- Vue omnisciente (travail commencé le 28/11, repris) : qui ne joue plus (spectateur, éliminé en Élimination, hors manche au Mot piégé) voit le mot à trouver (1re lettre mise en évidence en Mystère), les lettres et la frappe de chacun, au Mot piégé « qui a choisi le mot de qui », en Rush/Chaîne le mot de chacun. Site et PC (`omni`, `lbl_mot_omni`). Corrigé au passage : la ligne Rush du brouillon cassait la chaîne des états des joueurs.
- Élimination : dès que tous les joueurs en lice ont trouvé sauf un, la manche s'arrête (il est éliminé de toute façon). Site et PC.
- Tests : `test_spectateur_pc` 20 (mot affiché au spectateur), outil de capture `capt_omni.js`.

## 10.3
- Coopératif (demandé par Victor) : les blocs des coéquipiers n'ont plus qu'une ligne, avec ce que chacun tape en direct (la frappe est maintenant publiée aussi en Coopératif) ; plus de score individuel (bloc et en-tête) ; fin de partie d'équipe (demandée « moins triste ») : bandeau 🏆 « Bravo l'équipe ! » / « Sans faute ! » / 🤝 « Pas cette fois… », « N / M mots trouvés ensemble », avatars de l'équipe, essais, joueurs, meilleur trouveur, puis chaque manche (mot, qui l'a trouvé et en combien d'essais de l'équipe : `recap_manches/rN/coop = {par, e, n}`). Plus de podium ni de tableau. Site (`finCoop`) et PC (`fin_coop`).
- Partie multi sur petit téléphone : le pourcentage de zoom est masqué sous 420 px (la cloche dépassait à droite).

## 10.2
- Outil d'administration « Corriger un jour du mot du jour » (`outils/corriger_jour_mdj.py`, workflow `corriger-jour-mdj.yml`, lancé par Victor : pseudo, jour de la semaine en cours, trouvé / raté / supprimer, essais, temps) : corrige ensemble le compte (stats.mdj_sem et son détail par jour, historique, statistiques) et la ligne du classement de la semaine. Un jour supprimé aujourd'hui peut être rejoué (même mécanisme que le déblocage). Testé hors ligne sur une base simulée (4 cas) ; pas encore lancé sur la vraie base.
- Clients : résultat de chaque jour gardé dans `stats.mdj_sem.jours` ({v, e, t}) ; temps d'un jour joué avant la 10.2 inconnu (l'outil le remplace par le temps moyen de la semaine) ; le compte est relu toutes les 30 s (site `Amis.tic`, PC `amis.tic`) : une correction s'applique sans relancer le jeu.

## 10.1
- Mot du jour réservé aux comptes (demandé par Victor : un ami l'avait joué sans être connecté et restait bloqué une fois connecté) : sans compte, une fenêtre « Le mot du jour se joue avec un compte » propose « Se connecter » (site `demanderCompteMdj`, PC `ouvrir_solo`). Les tests hors ligne utilisent `MDJ_SANS_COMPTE` (site : `window.MDJ_SANS_COMPTE`, PC : `main.MDJ_SANS_COMPTE`).
- Outil d'administration « Débloquer le mot du jour » (`outils/debloquer_mdj.py`, workflow `debloquer-mdj.yml`, lancé par Victor depuis l'onglet Actions avec le pseudo) : le compte repasse à « pas joué » avec `mdj_deblocage` = le jour bloqué ; l'appareil (10.1 ou plus) oublie alors sa partie de ce jour-là au lieu de re-bloquer le compte (une seule fois, `mdj_debloque_vu`). Efface aussi le rappel du soir (`push/<uid>/joue`).
- Tests : `parcours_solo_web` réécrit (sans compte → fenêtre ; déblocage administrateur ; D et E avec un compte), `solo_web` 61.

## 10.0
- Vraies notifications (demandé par Victor : « vraies notifs pour ceux qui l'ont téléchargé comme appli », et notifications plus rapides) :
  - Serveur `serveur/notifs/worker.js` (Cloudflare Worker gratuit, compte de Victor, `https://smout-notifs.vicdosreis.workers.dev`), déployé par `.github/workflows/notifs.yml` (secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `FIREBASE_SA` passé au Worker sans être affiché). Web Push chiffré (RFC 8291, vérifié avec la bibliothèque de référence `http_ece`) et signé VAPID ; clé VAPID créée au premier appel et gardée dans `v7/serveur/vapid` (illisible par les joueurs).
  - `POST /notifier` : l'expéditeur (jeton Firebase vérifié) prévient après une demande d'ami, une acceptation ou une invitation ; le serveur vérifie que l'événement existe dans la base, une même notification au plus une fois par minute. Rappel du mot du jour toutes les 15 min à l'heure choisie (fuseau du joueur), seulement s'il n'est pas joué (`push/<uid>/joue`).
  - Nouvelle page **Réglages** (engrenage sur l'accueil, à côté de Statistiques, site et PC) qui regroupe les notifications (demandé par Victor : pas dans les paramètres du solo). Site : abonnement par appareil (Réglages → « Recevoir les notifications sur cet appareil »), `sw.js` affiche la notification et ouvre la bonne page (amis, salon, mot du jour). iPhone : seulement l'appli ajoutée à l'écran d'accueil (iOS 16.4+).
  - PC : notification Windows (et icône qui clignote) pour une demande d'ami ou une invitation quand SMOUT est ouvert mais pas au premier plan (rien quand il est fermé) ; mêmes préférences du compte (`push/<uid>/prefs`) que le site.
  - Rapidité : flux Firebase ouvert en continu (EventSource sur le site, `requests` en flux sur PC) sur `amis_demandes` et `invitations` : affichage en moins d'une seconde ; le relevé toutes les 10 s reste en secours.
- Pages Paramètres (solo) et Réglages refaites en liste (demandé par Victor : « on dirait le travail d'un amateur ») : titre en haut à gauche, groupes en cartes, une ligne par réglage (icône, intitulé, contrôle à droite), interrupteurs à bascule, essais en sélecteur 4·5·6·7·8, longueur « − 6 + à − 10 + », heure du rappel en petit menu, enregistrement immédiat sans bouton ni petits commentaires. Mêmes composants sur PC (`Bascule`, `Segments`, `PasPlage`, `ChoixHeure`, `CarteReglages`, icônes `ICONES_REGLAGES`). Plus de « Taille de la grille » dans les paramètres : elle se règle en jeu (− 100 % +), comme en multijoueur.
- Audit de toutes les pages (téléphone, ordinateur, PC) puis corrections validées par Victor (avant/après) :
  - mot final lisible en fin de partie perdue (plus de tuiles « absentes » pâles) ; « Salon d'Alice » (élision, `salonDe` / `salon_de`) ;
  - téléphone, parties solo : grille centrée et clavier en bas de l'écran ;
  - salon : une seule ligne « + N places libres » ; sur téléphone, « Lancer » fixé en bas de l'écran ;
  - bouton retour avec le nom de la page (« ‹ Accueil », « ‹ Solo », « ‹ Multijoueur », « ‹ Quitter ») sur le site, comme sur PC ;
  - PC aligné sur le site : touches ⌫ et ↵, pastille « avatar + pseudo ✎ » dans le multijoueur, cadenas bien fermé ;
  - Multijoueur : titre à gauche en haut, cartes compactes avec icône ; Créer un salon en liste (Public / 🔒 Privé, mot de passe en interrupteur) ;
  - carte Paramètres du menu Solo aux couleurs du thème (plus de blanc fixe) ;
  - mot du jour déjà joué : ma grille (lettres cachées, bouton « Afficher les lettres »), temps, essais, série, « Prochain mot dans … », classement de la semaine (`mdj_resultat`, synchronisé avec le compte) ;
  - statistiques : plus de pastilles « 0 » ;
  - plus aucun bouton « Partager / Copier le résultat » (demandé par Victor : inutile) ;
  - classements : cadre de 5 lignes exactement (le haut de la 5e dépassait derrière ma ligne collée en bas).
- Règles Firebase : `v7/push/<uid>` (abos, prefs, joue), lisible et modifiable par son seul propriétaire. Tests : `test_regles` 174, `amis_web` 20 (serveur prévenu), outils de capture `capt_notifs.js` / `capt_notifs_pc.py`.
- Non vérifiable dans le cloud : réception réelle sur un téléphone et notification Windows (à tester par Victor).

## 9.26
- Temps moyens de la semaine (signalé par Victor : « n'ont pas été archivés et ont disparu ») : les temps des mots du jour trouvés depuis la 9.24 (`stats.mdj.temps_*`) n'étaient pas repris dans la semaine (l'historique ne garde pas le temps de chaque partie) et la ligne de la semaine, qui remplace l'ancienne ligne à chaque envoi, les perdait. `rattraperTemps` / `rattraper_temps` les ajoutent une seule fois à la semaine en cours (au plus autant que de mots trouvés cette semaine).
- Pastille 🏆 sur téléphone (signalé par Victor : la 1re de la semaine dernière n'avait pas la pastille) : elle était masquée sur téléphone ; elle s'affiche maintenant en petit sous le numéro de rang (le pseudo restait trop serré avec la flamme).
- Retouches demandées par Victor : « Aujourd'hui : » conservé sur téléphone mais en plus petit ; pastilles 🔥 et 🏆 plus étroites (même hauteur, icône un peu plus petite) ; pseudo un peu plus petit sur téléphone et seul raccourci (…) avant les pastilles ; « Toi : 8e » sur la ligne du podium, à droite ; colonnes espacées ; classement plus large sur ordinateur (580 px) et PC (560 px) ; plus de date à droite du titre.
- Archivage des temps (« aussi importants que la moyenne ») : le podium garde maintenant la moyenne et le temps moyen de ses 3 premiers (règles Firebase et tests mis à jour) ; l'outil d'archivage ajoute le temps moyen (depuis les stats des comptes, même règle que `rattraperTemps`) aux lignes de la semaine en cours qui n'en ont pas. Les temps des mots du jour d'avant la 9.24 n'existent pas : la semaine du 23/11 n'a pas de temps (sauf éventuellement le 29/11).
- Données : semaine archivée du 23/11 corrigée par `archiver-semaines.yml` (`--surcharge VICTOR=6/4.67 --maj`) : l'historique de Victor avait perdu 2 jours (limite de 30 parties) ; classement YLO 1er (7), VICTOR 2e (6), JO 3e ; podium réécrit. L'outil signale maintenant les comptes dont l'historique est incomplet (seul Victor).
- Rappel : les dates affichées sont celles de la semaine EN COURS (titre du classement) ; le bloc « Semaine dernière » n'a pas de dates.
- Tests : `classements_web` 25, `test_classements_pc` 17 (rattrapage des temps).

## 9.25
- Classement HEBDOMADAIRE du mot du jour (demandé par Victor), remis à zéro chaque lundi (heure locale, comme le mot du jour) : mots trouvés, moyenne d'essais et temps moyen de la semaine ; tri mots, puis moyenne, puis temps moyen. Données : `classements/hebdo/<lundi>/<uid>` (nouvelles règles Firebase, `mots` 0–7, `moyenne` 1–8, `temps` 1–86 400…) ; le compteur de la semaine est dans les statistiques (`stats.mdj_sem`, synchronisé avec le compte, repris depuis l'historique la 1re fois ; `synchroSemaine` / `synchro_semaine`).
- Colonne « Sem. dernière » (place de chacun la semaine dernière : 1er, 2e… ou « – ») entre le pseudo et « Mots » (demandée par Victor ; le nom « S-1 » est remplacé).
- Bloc « Semaine dernière » (sans dates) au-dessus des intitulés de colonnes : podium des 3 premiers et « Toi : 8e ». La 1re personne qui ouvre le jeu après le lundi enregistre le podium dans `podiums/<lundi>` (écrit une seule fois : règle de la base ; le 1er doit figurer au classement de la semaine avec le même nombre de mots).
- « Premières places 🏆 » : nombre de semaines gagnées (podiums/*/p1/uid), dans la fiche joueur, et pastille 🏆 N à côté de la flamme dans le classement (ordinateur et appli PC ; masquée sur téléphone, pseudo trop serré).
- Fiche joueur : « Mots du jour » devient « Total de mots du jour trouvés » (ne se remet jamais à zéro) ; « Moyenne » retiré. Classement un peu plus large sur ordinateur (540 px site, 520 px appli).
- Tests : `test_regles` 162, `classements_web` 23, `test_classements_pc` 15 ; outils de capture `capt_hebdo_reel.js`, `capt_hebdo_pc.py`.
- Semaine du 30/11 (demandé par Victor) : le classement repart du lundi 30/11 et la semaine du 23/11 est archivée (positions + podium) par l'outil `archiver-semaines.yml` (`outils/archiver_semaines.py`, simulation par défaut, lancé à la main) à partir de l'historique des comptes : semaine archivée YLO 1er (7 mots), JO 2e, VICTOR 3e ; podium `podiums/2026-11-23` écrit (1 première place pour YLO) ; semaine en cours reconstituée sans écraser les lignes déjà envoyées par les joueurs. Fiche joueur : les chiffres sont alignés sur la même ligne.
- Limites : le classement de la semaine en cours repart de l'historique existant (sans temps) ; la correction des doublons du mot du jour (9.21) ne recalcule pas la semaine ; les médailles du bloc sont des pastilles de couleur sur PC (Tk n'affiche pas l'émoji en couleur).

## 9.24
- Classement du mot du jour : colonne « Temps moy. » (demandée par Victor ; maquette validée sur pages complètes) à droite de « Moyenne » : temps moyen des mots du jour trouvés, au format `1:42`, « – » si aucun. Le temps de chaque mot du jour trouvé est cumulé dans les statistiques (`temps_total`, `temps_nb`, synchronisés avec le compte ; seuls les mots trouvés à partir de la 9.24 comptent), envoyé au classement (`classements/mdj/<uid>/temps`, 1 à 86 400 s ; règles Firebase mises à jour) et relu. PC et web (`tempsMoyenMdj` / `temps_moyen_mdj`, `texteTemps` / `texte_temps`).
- Tests : `test_regles` 150, `classements_web` et `test_classements_pc` (temps 1:42 envoyé et affiché).

## 9.23
- Test des thèmes étendu (demandé par Victor : « toutes les pages, pas seulement l'accueil ») : web 26 pages (mot du jour déjà joué / en cours, fins de partie solo et marathon, mot inconnu, bandeau d'invitation, fenêtre « quitter la partie »…) × 40 thèmes = 1 040 pages, PC 20 pages (salon, partie multi, scores finaux, fins de partie, mot inconnu…) × 40 thèmes. Résultat : web 0 texte caché ; PC : 6 textes cachés trouvés sur les pages multijoueur (« Hôte », « Donner l'hôte », règle du mode, scores finaux, bouton inactif) corrigés (`design.teinte`), 0 ensuite. CI : 6 jobs `themes-1..6`.
- Vérification de tout ce qui est visible (demandé par Victor : « lance la vérification de tout ce qui est visible ») : les parcours comparent avant / après chaque sortie, pause, retour et rechargement un instantané complet (chiffres du haut, grilles, couleur de chaque touche du clavier, message, boutons) pour les 8 modes multi et le mot du jour (web) ; mot du jour PC (grille, clavier, essai). Texte de fin de manche gagnée rétabli identique à la reprise (« Bien joué ! »). Le chrono en multi est un compte à rebours (ne doit jamais remonter).

## 9.22
- Lisibilité des thèmes (demandé par Victor : « aucun texte caché sur certains fonds, sur chaque page »). Mesure par `tests/web/themes_contraste.js` (DOM : couleur du texte et fond réellement dessiné, dégradés et transparences compris, 19 pages × 40 thèmes) et `tests/test_themes_pc.py` (Tk : étiquettes et textes de canevas, 12 pages × 40 thèmes). Avant : 1 337 textes sous 3:1 sur 39 thèmes web (surtout les thèmes clairs : scores en jaune, couleurs des modes, pastilles). Après : 0 sur web et PC.
- Correctif central dans la palette (`calculerPalette` / `calculer_palette`) : `contraste()` choisit blanc ou noir selon le meilleur rapport WCAG (plus de blanc sur les tons moyens) ; `lisible()` assombrit ou éclaircit une couleur de même teinte juste ce qu'il faut ; nouvelles variantes texte `mal_t`, `bien_t`, `accent_t`, `bleu_t` (les couleurs `mal`/`bien` restent pour les fonds, bordures et tuiles) ; `texte`, `texte2`, `danger`, `succes`, lettre d'une tuile « absent » ajustés si besoin ; carte principale : dégradé resserré (`hero_fin`) et texte `sur_hero`. Web : variables CSS `--mal-t`… et `--mc-t` / `--mc-sur` (couleurs des modes), `teinteLisible` / `surCouleur`. PC : `design.teinte()` appliquée dans `etiquette`, boutons secondaires, cartes de choix, pastilles.
- Équivalence PC / web des nouvelles couleurs vérifiée sur les 40 thèmes (écarts d'un point de valeur d'arrondi seulement, comme avant).
- Correctif mot du jour (signalé par Victor : en quittant puis en revenant, le chrono repartait de zéro) : le temps écoulé est retenu chaque seconde dans `mdj_temps` (local, non synchronisé) et repris au retour, même sans essai validé et après un rechargement ; il se met en pause pendant l'absence. PC et web. Tests : `parcours_solo_web` (chrono après sortie, retour, rechargement), `test_solo_72`.
- CI : 4 jobs `themes-1..4` (10 thèmes chacun, web puis PC) en plus du job `parcours` : 14 jobs au total.

## 9.21
- Réparation des mots du jour comptés en double (signalé par Victor : un ami a joué avant et après la création de son compte, avant la 9.17) : au démarrage (envoi des classements), `reparerDoublonsMdj` / `reparer_doublons_mdj` repèrent dans l'historique les jours avec plusieurs mots du jour, gardent la 1re partie et retirent les suivantes des statistiques (parties, victoires, répartition) ; séries et « dernier gagné » recalculés ; le classement se met à jour tout seul. Sans effet s'il n'y a pas de doublon. PC et web.
- Nouveau banc « parcours » (job `parcours` du CI, `tests/web/parcours_web.js`, `parcours_solo_web.js`) : les trajets inhabituels d'un joueur que les parties normales ne couvrent pas. Multi, pour chaque mode (sauf Mot piégé) : partie → retour au salon → 2e partie dans le même salon (scores, grilles, éliminés remis à zéro), pause puis reprise, rechargement de la page puis « Reprendre ». Solo : mot du jour déconnecté / connecté / autre appareil / rechargé en cours de partie, marathon (jamais 2 parties comptées).
- Outil `tests/web/themes_contraste.js` : mesure, pour les 40 thèmes et 19 pages, le contraste de chaque texte et icône avec son fond réel (semi-transparences et dégradés compris). Premier passage : 39 thèmes sur 40 ont au moins un texte sous 3:1 (surtout les thèmes clairs : texte jaune `mal` des scores, couleurs des modes, pastilles). Correction prévue en 9.22 (validation de Victor sur des captures avant/après).

## 9.20
- Anti-triche (signalé par Victor : en quittant puis en revenant dans une partie, le mot repartait à zéro et on pouvait regagner un point) : à la reprise d'une partie (pause puis « Reprendre »), on retrouve ses essais de la manche, la manche déjà gagnée ou perdue reste finie (« Tu as déjà trouvé ce mot ») et, en Rush / Chaîne, le mot en cours (`rush_index`, aussi retenu dans `partie_en_cours` si la fiche du joueur a été effacée). PC et web (`restaurer`).
- Téléphone : en fin de manche, ma grille reste affichée (en premier, « (toi) ») à la taille des grilles des autres, au lieu de disparaître.
- Tests : `reprise_web` (13, échoue sans le correctif), `test_hote_pc` (manche gagnée gardée à la reprise), `frappe_web` (ma grille visible).

## 9.19
- Correctif téléphone (signalé par Victor : en quittant la page pendant une partie multi puis en revenant, le jeu restait figé sur l'état d'avant) : une requête en cours au moment de quitter pouvait ne jamais se terminer et bloquait la boucle de lecture du salon. Désormais les requêtes ont une durée limite (12 s) et celles lancées avant l'absence sont abandonnées au retour sur la page (`fetchLimite`, web seulement : le PC a déjà des délais sur ses requêtes).
- Test : `reveil_tel` (échoue sans le correctif, passe avec).

## 9.18
- Correctif Élimination (signalé par Victor : des joueurs éliminés dans un salon le restaient dans tous les salons suivants) : les réglages reçus du salon étaient fusionnés dans les réglages locaux, et la liste `elimines` d'une partie précédente n'était jamais effacée (la nouvelle partie n'en a pas encore). Désormais `adopterReglages` / `adopter_reglages` oublient les clés propres à une partie (`elimines`, `piege_*`) absentes des nouveaux réglages. PC et web.
- Tests : `hote_web` et `test_hote_pc` (cas « éliminés oubliés »).
- En attente de validation (branche `claude/awesome-cerf-cfp96h`) : vue omnisciente des spectateurs et fin de manche anticipée en Élimination.

## 9.17
- Correctif mot du jour (signalé par Victor : un ami a joué le mot du jour avant de se connecter à son compte et a pu le rejouer, 2 mots du jour le même jour) : en se connectant, l'avancement du compte remplaçait tout, y compris le jour du dernier mot du jour joué. Désormais `last_mdj` garde le plus récent des deux (appareil / compte) et le compte est mis à jour ; au lancement du mot du jour, le compte est relu (joué sur un autre appareil du même compte). PC et web (`Compte.tirer` / `compte.tirer`, `solo` / `initialiser_partie`).
- Tests : `compte_web` 17, `test_compte` 21 (cas « joué avant de se connecter »).
- Non corrigé rétroactivement : le mot du jour compté deux fois par l'ami reste dans ses statistiques.

- Avatars aux couleurs du thème (option B validée par Victor) : tous les avatars (le mien, classements, amis, salons) prennent 6 teintes tirées du thème (couleur principale, bien placé, touche Valider et des mélanges), lettre en contraste automatique. PC et web (`couleur_avatar` / `couleurAvatar`).

- Correctif amis (signalé par Victor : on pouvait ajouter plusieurs fois la même personne, redemander en ami un ami, et « des fois ça le met, des fois pas ») : l'ajout vérifiait des listes locales parfois pas encore chargées. Désormais `Amis.demander` / `amis.demander` vérifient dans la base : déjà amis → « Vous êtes déjà amis. » ; il m'avait déjà demandé → on devient amis ; demande déjà envoyée → « Demande déjà envoyée ». Fiche joueur : « Vous êtes amis ✓ » ou « Demande d'ami envoyée ✓ » au lieu du bouton quand c'est le cas.
- Règles Firebase (publiées automatiquement) : on peut relire la demande qu'on a envoyée ; impossible d'envoyer une demande à quelqu'un qui est déjà ami.
- Tests : règles 147/147, `amis_web` 19, `test_amis_pc` 17, `classements_web` 14.

- Panneau profil + amis : onglet « Amis » en premier et ouverture sur les amis ; pastille de notifications sur l'avatar = demandes d'amis + invitations à rejoindre une partie (nouvelle section « Invitations » avec Rejoindre / Ignorer) ; 🔥 série à côté du pseudo dans la liste d'amis.
- Pseudo : petit bouton ✓ pour l'enregistrer (plus d'enregistrement automatique), **pseudos uniques** : `pseudos/<PSEUDO>` = uid (réservé en l'enregistrant ; règles publiées automatiquement) ; bulle « Ce pseudo est déjà pris » sous la zone de texte ; au multijoueur, un pseudo réservé par un autre est refusé (créer / rejoindre). Les pseudos ne sont réservés qu'en les enregistrant dans le profil (les robots de test n'en réservent pas).
- Compte : « Se déconnecter » devient une icône rouge à droite de l'adresse.
- Textes retirés : « Enregistré automatiquement… », « Il s'affiche pour les autres joueurs… », « Ton avancement est enregistré… », « Donne-le pour ajouter des amis. », « Choix du mot : sans limite de temps… », « Ils rejoignent sans taper le code… », « …le mot du jour se joue toujours en 7 essais ».
- Mode daltonien retiré (un ancien réglage n'a plus d'effet).
- PC : bouton retour bien visible « ‹ nom de la page » (Accueil, Solo, Thèmes, Multijoueur, Quitter) : `design.BoutonRetour`.
- Touche « Valider » du clavier : couleur calculée selon le thème (teinte la plus éloignée du bien placé, du mal placé et de l'absent), identique PC / web (`couleur_valider` / `couleurValider`, vérifié sur les 40 thèmes).
- 10 nouveaux thèmes validés par Victor (40 au total) : Glacier, Lagon, Béton, Nuit polaire, Bonbon, Agrumes, Cobalt, Terre cuite, Bordeaux, Sable.
- Tests : règles 145/145, `amis_web` 17, `compte_web` 16, `solo72_web` 27, `solo_web` 59, `test_amis_pc` 15, `test_solo_72` 16, `test_classements_pc` 7.

- Panneau sur le côté (à droite) qui réunit le profil et les amis (version A validée par Victor : onglets « Profil » / « Amis »), ouvert par l'avatar seul : plus d'écran Amis ni de bouton Amis, plus de fenêtre « Ton pseudo ». S'ouvre sur « Amis » s'il y a des demandes ; pastille rouge des demandes sur l'avatar (accueil) ; multijoueur : le pseudo (site) ou l'avatar (PC) ouvre le panneau. PC et web (`panneauProfil` / `panneau_profil`). Sur PC, pas de voile assombri (Tk ne sait pas faire de transparence) : le panneau se ferme par la croix ou Échap.
- Tests adaptés : `amis_web.js` (17), `compte_web.js` (16), `test_amis_pc.py` (15).

- Série actuelle du mot du jour en petite pastille 🔥 à droite du pseudo : classement, fiche joueur, et posée sur mon avatar de l'accueil (dessinée dans le même canevas sur PC : pas de cadre) (pas dans « Ton pseudo », demandes de Victor). PC et web.
- Classement du mot du jour : en-têtes « Mots » (pastille bleue, couleur de la carte Mot du jour) et « Moyenne » ; plus de colonne « série ».
- Fiche joueur : Mots du jour, Moyenne, Record marathon.

- Classement du mot du jour (maquette validée par Victor sur pages complètes) : tri par nombre total de mots du jour trouvés, puis moyenne d'essais (pour ne pas « tout perdre » le jour où le mot est raté) ; colonnes « trouvés » · « moy. essais » · « série » (série actuelle, 🔥) ; « Aujourd'hui : 3 essais / raté / pas joué » sous le pseudo. PC et web. Base : `classements/mdj/<uid>/trouves` (règles publiées automatiquement). Un joueur encore sur une ancienne version n'apparaît qu'une fois passé en 9.11.
- Tests : règles 140/140, `classements_web.js` (14), `test_classements_pc.py` (7).

- Classement du marathon (maquette validée par Victor sur pages complètes) : 2 lignes par joueur (pseudo, puis réglages de la meilleure partie : essais, longueur des mots, difficile), colonnes « mots » (de cette partie) et « meilleur » ; PC et web. Nouvelle stat `marathon.meilleur_detail` ; base `classements/marathon/<uid>` : `mots`, `essais`, `lmin`, `lmax`, `difficile` (règles publiées automatiquement). Records antérieurs : « – » et pas de réglages jusqu'à la prochaine meilleure partie.
- Pseudos limités à 10 caractères partout (au lieu de 15) ; les plus longs sont coupés à 10.
- Tests : règles 138/138, `classements_web.js` (14), `solo_web.js` (pseudo de 10 caractères).

- Grand écran (site sur ordinateur et appli PC) : classements de l'accueil (mot du jour) et du menu Solo (marathon) centrés sous les cartes, 460 px de large (440 sur PC), comme sur téléphone (version « A moins large » validée par Victor). Le classement en direct du marathon en partie garde sa colonne à gauche.
- Numéro de version en haut à gauche de l'accueil (« v9.9 »), à la place de la ligne du bas.

- Classement du mot du jour (style C validé par Victor) : colonnes « série max » · « moy. essais » · « aujourd'hui » ; tri par meilleure série puis, à égalité, par moyenne d'essais la plus basse (raté = 8, calculée depuis les stats, donc aussi pour les parties passées ; pas de minimum de parties). Pastille de moyenne verte ≤ 3,5, jaune ≤ 4,5, rouge au-delà. Base : `classements/mdj/<uid>/moyenne` (règles publiées automatiquement).
- Tous les classements (mot du jour, marathon) : la liste entière, 5 lignes visibles, on fait défiler ; ma ligne reste collée en bas (ou en haut si on a défilé au-delà). Site : `position: sticky` ; PC : `Defilant` + ligne épinglée.
- Accueil : tableau plus large (site 420 px, PC 380 px), cartes un peu moins larges à côté sur grand écran ; colonnes resserrées sur téléphone.
- Tests : règles 136/136, `classements_web.js` (13).

- Nouveau calcul du score en solo et en marathon (option A validée par Victor), même formule PC (`design.score_mot`) et web (`scoreMot`) :
  - points = 100 par lettre × (1 + essais restants / essais permis) × réglages (8 essais ×1, 6 ×1,3, 4 ×1,6 ; difficile ×1,25) × rapidité (−10 % par minute, au plus −50 %) × (−5 % par mot inconnu) ;
  - le score affiché pendant la partie = les points si le mot est trouvé à cet essai.
- Classement du marathon en points (meilleur score d'une partie), repart de zéro : nouvelle stat `marathon.meilleur_points` ; base `classements/marathon/<uid>/score` (**règles à republier**) ; en direct « Encore N pts pour dépasser X » ; fiche joueur et menu Solo en points.
- Tests : règles 134/134, `classements_web.js`, `test_classements_pc.py`, `test_solo_base.py` (mot inconnu −5 %).

- Classement du mot du jour (maquette C validée par Victor) : deux colonnes, « série max » (pastille 🔥, ordre du classement) et « aujourd'hui » (pastille verte « 3 essais », rouge « raté », grise « pas joué ») ; « Ta série en cours » retirée (doublon). PC et web.
  - Le résultat du jour vient des stats (historique) : aussi pour une partie jouée avant la mise à jour. Base : `classements/mdj/<uid>/jour` (date) et `essais` (0 = raté) ; **règles à republier**.
- Mot du jour sans score (demande de Victor) : plus de score pendant la partie ni à la fin, « Mot inconnu » sans −100 points, partage sans « pts ». PC et web.
- Retours de Victor : 🔥 en couleur sur PC (image `fichiers/flamme14.png`, Tk n'affiche les émojis qu'en noir et blanc) ; « Ton record » retiré sous le classement marathon (doublon).
- Barre Temps / Score / Essai / Total (site) : ne passe plus sur 2 lignes, les chiffres rétrécissent si elle est trop large (`ajusterStats`).
- Tests : règles 132/132, `classements_web.js` (11).

- Version obsolète (demande de Victor : il fallait fermer et rouvrir le jeu) : au lancement et au retour sur l'appli, l'accueil affiche une fenêtre centrée « Version obsolète · la X.Y est disponible » avec « Plus tard » et « Mettre à jour » (une fois par lancement, jamais en pleine partie).
  - Site : lit `version.json` (généré par `export_web.py`, jamais en cache, ignoré par le service worker) ; « Mettre à jour » vide le cache hors ligne et recharge ; `index.html` appelle `smout.js`, `style.css` et `donnees.js` avec `?v=X.Y`.
  - PC (Windows seulement) : lit la dernière release GitHub ; « Mettre à jour » télécharge `SMOUT.X.Y.exe` à côté de l'actuel, le lance et se ferme (en cas d'échec : bouton vers la page des versions).
- Classement du mot du jour : la copine de Victor jouait sur PC ; un SMOUT.exe en 9.3 ou avant n'envoie rien au classement (il faut au moins la 9.4).

- Classements (maquettes validées par Victor ; top 5 + ma place, toucher une ligne ouvre la fiche), PC et web :
  - mot du jour (meilleure série, série en cours en note) sur l'accueil : colonne à droite sur grand écran, sous les cartes sinon ;
  - marathon (record de mots) dans le menu Solo (colonne à gauche sur grand écran) et en partie (« Classement : 4e · 15 mots pour dépasser X ») ;
  - seuls les comptes y apparaissent (« Crée un compte pour apparaître dans le classement ») ; le pseudo suit les changements.
- Fiche joueur : pseudo, « Joueur depuis <mois année> », meilleure série, record marathon, « Ajouter en ami » ; depuis les classements et la liste d'amis.
- Mot piégé sur téléphone : les lettres tapées s'affichent DANS les mini-grilles (lettres visibles dès 9 px, police plus grande) et les grilles des autres ont un peu plus de place (demande de Victor).
- Profil « Ton pseudo » (demande de Victor) : une croix pour fermer au lieu d'« Annuler », plus de bouton « Enregistrer » (enregistré à chaque frappe, « Enregistré ✓ »), pas de focus automatique (le clavier du téléphone ne s'ouvre plus tout seul) ; PC et web.
- Règles Firebase (**à republier**) : `classements/mdj/<uid>` (meilleure série : +1 par jour écoulé au plus, 365 au plus à la création) et `classements/marathon/<uid>` (record ≤ 500) ; chacun n'écrit que sa ligne.
- Tests : règles 130/130, `tests/web/classements_web.js` (10), `tests/test_classements_pc.py` (7).

## 9.3
- Retour de Victor (téléphone) : une fois son mot trouvé, on ne voyait pas ce que les autres tapent et valident. Corrigé :
  - frappe en direct dans tous les modes (sauf Rush/Chaîne, chacun son mot, et Coopératif, grille commune), visible seulement une fois SA manche finie (pas de triche) ; PC et web ;
  - téléphone : manche finie → ma grille et le clavier s'effacent, les grilles des autres s'agrandissent sur toute la place (comme la vue spectateur) ; les mini-cases réaffichent leurs lettres quand elles grandissent ;
  - le spectateur web voit aussi lettres et frappe dès le début (comme sur PC).
- Les classements (mot du jour, marathon) et la fiche joueur passent en 9.4.
- Tests : `tests/web/frappe_web.js` (6).

## 9.2
- Liste d'amis (comptes e-mail seulement ; maquettes validées par Victor), PC et web : écran Amis (icône sur l'accueil et dans le Multijoueur, pastille = demandes reçues) avec mon code ami (6 caractères, « Donne-le pour ajouter des amis. »), ajout par code, demandes reçues (Accepter / Refuser), liste avec statut (En ligne, Dans un salon · code, Hors ligne · il y a…), Inviter / Rejoindre / Retirer.
- Bandeau en haut de tous les écrans (pas en pleine partie) : « X t'invite dans son salon · Rejoindre / Ignorer » ou « X veut être ton ami · Voir / Ignorer ».
- « Inviter des amis » dans le salon (bouton à côté du code) et en partie (icône) : panneau latéral sans voile, amis en ligne d'abord, « Invité ✓ ».
- Rejoindre par invitation : sans taper le code ; le mot de passe du salon reste demandé ; partie en cours → spectateur directement (choix de Victor : toujours direct).
- Règles Firebase (**à republier**) : `codes_amis`, `profils`, `amis`, `amis_demandes`, `invitations`, et entrée en spectateur pendant une partie pour un invité. Signe de vie du profil toutes les 30 s (comptes seulement ; aucune connexion ouverte sans compte).
- Tests : règles 120/120, `tests/web/amis_web.js` (17), `tests/test_amis_pc.py` (15).

## 9.1
- Fenêtres du jeu à la place des fenêtres natives (confirm/alert du navigateur, messagebox du PC) : confirmations et messages dans la DA (titre, texte, boutons Annuler / action), PC et web (`dialogue`, `confirmer`, `informer`).
- Spectateurs (maquettes validées par Victor) : salon plein → on entre comme spectateur ; « x spectateurs » sous la liste des joueurs ; « Passer spectateur » sur sa propre ligne (pas pour l'hôte) ; « Prendre la place » sur une place libre. Le spectateur le reste pendant la partie : pas de grille ni de clavier, les grilles de tous les joueurs réparties sur toute la place, il voit tout (en Mot piégé aussi les mots à trouver), n'écrit rien dans la partie (bloqué dans le client et par les règles), peut quitter à tout moment.
- Rejoindre une partie EN COURS : demande à l'hôte (fenêtre « En attente de l'hôte », « Quitter » avec confirmation retire la demande). L'hôte a une cloche en haut à droite (pastille = nombre de demandes actives) qui ouvre un panneau latéral sans voile (le jeu reste utilisable) : Accepter (→ spectateur jusqu'au retour au salon) ou Refuser (le demandeur est prévenu). Partie terminée pendant l'attente : on entre directement dans le salon.
- Code du salon affiché pour tous en partie, dans la ligne Manche / Temps / Score.
- Règles Firebase (**à republier**) : `lobbies/<code>/spectateurs/<uid>` (lecture du salon par les spectateurs, entrée libre seulement avant la partie, avec la preuve du mot de passe), `demandes/<code>/<uid>` (écrite par le demandeur, lue et effacée par l'hôte), mots du Mot piégé lisibles par les spectateurs. `VERSION_JEU` 9.1 (un client plus ancien entrait en joueur dans une partie en cours).
- Tests : règles 100/100, `tests/web/spectateur_web.js` (17), `tests/test_spectateur_pc.py` (19), robots et tests adaptés aux fenêtres du jeu.

## 9.0
- Hôte : bouton « Lobby » (flèche de retour + « Lobby », contour jaune) en haut à gauche, à côté de la flèche, en pleine partie (aussi pendant le choix du Mot piégé) et sur l'écran de fin de partie, PC et web, téléphone compris. Il ramène tous les joueurs au salon après confirmation (« Ramener tous les joueurs au salon ? »). Remplace le petit lien « Retour au salon » de droite. Design validé par Victor.
- Moins de petits textes qui font doublon (PC et web) : plus de « mode · n lettres » ni de « Mot piégé · choisis le mot de … » en haut du jeu (il reste « Mot n° … » en Rush et « Mot choisi par … » pendant la devinette du Mot piégé), plus de ligne d'explication sous « Choisis le mot que … devra deviner », plus de « n sur m mots choisis », plus de « Salon de … · mode · Partie terminée » sur l'écran de fin.
- Écran de fin : « (hôte) » en gris à côté du nom de l'hôte, sur le podium et dans le tableau (la couronne reste réservée au gagnant), mis à jour si l'hôte change.
- Écran de fin, tous les modes : récapitulatif par manche, un bandeau par manche (option D validée par Victor), dans une zone qui défile quand la liste est longue (PC et téléphone). Classique, Blast, Précision, Mystère, Élimination, Coopératif : le mot de la manche en cases dans le bandeau, puis chaque joueur « trouvé en N » ou « pas trouvé » (l'hôte écrit `recap_manches/r<n>` = {mot, res} en passant à la suite, calculé depuis `match_data` ; pas de règle Firebase à republier, l'hôte peut écrire dans son salon). Rush et Chaîne : les mots de chaque manche en cases. Mot piégé : « Alice → Bob · mot en cases · trouvé en 3 / pas trouvé », « au hasard » signalé.
- Pseudo : lettres (accents compris), chiffres et espaces uniquement, 15 caractères au plus, espaces multiples fusionnés et retirés au début et à la fin (`nettoyer_pseudo` / `nettoyerPseudo`, mêmes résultats PC et web) ; les pseudos déjà enregistrés sont nettoyés à la lecture.
- Tests : « Lobby » visible en haut à gauche pour l'hôte seulement (web et PC, `hote_web.js`, `test_hote_pc.py`).

## 8.19
- Comptes : la création affichait « Les comptes ne sont pas encore activés sur le serveur » même avec E-mail/Mot de passe activé. Cause : la protection contre l'énumération des e-mails (activée par défaut sur le projet Firebase) refuse `accounts:update` (« Please verify the new email before changing email »). Le rattachement du joueur anonyme passe désormais par `accounts:signUp` avec son `idToken` (même identifiant), PC et web — vérifié sur le vrai projet avec un compte de test aussitôt supprimé.
- Tests : le faux serveur refuse maintenant `update` comme le vrai projet (les tests de comptes reçoivent l'opération appelée), ce qui aurait détecté le bug.

## 8.18
- Téléphone, page de jeu multijoueur (option « A » validée par Victor) : les mini-grilles des adversaires passent en haut (jusqu'à 4 par ligne, cadre avec nom et score), ma grille au milieu prend la hauteur qui reste, le clavier est en bas : tout tient sur un écran, sans défiler, de 2 à 8 joueurs (390×844 et 360×780 ; seul un très petit écran 360×640 à 8 joueurs défile encore un peu). Recalcul automatique quand la hauteur change (textes, Mot piégé). Ordinateur inchangé.
- Téléphone : plus de bascule « clavier du téléphone », seul le clavier du jeu sert à écrire.
- Téléphone : plus de zoom de la page au double appui ni au pincement (viewport non zoomable, `touch-action: manipulation`, gestes iOS bloqués ; un 2e appui rapide reste un clic).
- PC et web, solo et multijoueur : le réglage « taille » (− 100 % +) agrandit ou réduit aussi le clavier (`Clavier.set_zoom` / `--kz`).
- Tests : `tests/web/jeu_tel.js` (2, 4 et 8 joueurs sur téléphone : adversaires en haut, clavier visible, pas de défilement, zoom), `clavier_tel.js` revu (pas de clavier natif, pas de zoom au double appui, clavier qui suit la taille), clavier zoomé côté PC (solo et partie).

## 8.17
- Comptes SMOUT (e-mail + mot de passe, Firebase Authentication), PC et web : « Créer un compte » rattache le joueur de l'appareil à l'adresse (même identifiant, rien n'est perdu) ; « Se connecter » sur un autre PC ou téléphone reprend le même joueur et son avancement (pseudo, thème, thèmes perso, réglages, statistiques, série et mot du jour, partie multijoueur en cours). L'avancement est copié sous `/v7/comptes/<uid>` (lisible par son seul propriétaire), envoyé 2 s après chaque changement et relu au démarrage. On reste connecté tant qu'on ne se déconnecte pas. Mot de passe oublié par e-mail. Accès : fenêtre « Ton pseudo » → section Compte.
- Retour en pleine partie : fenêtre « Quitter la partie ? » avec Continuer / Quitter la partie / Mettre en pause. En pause, on garde sa place dans le salon et « Reprendre » (accueil du multijoueur) ramène dans la partie, aussi depuis un autre appareil connecté au même compte ; délai de reprise porté de 15 min à 2 h.
- Hôte : bouton « Donner l'hôte » sur la ligne de chaque joueur du salon ; si l'hôte part, le relais va au premier arrivé dans le salon (heure d'arrivée `arrivee`), et non plus au plus petit identifiant.
- Règles Firebase : `comptes/<uid>` ; **à republier**, et **activer E-mail/Mot de passe** dans Authentication (sans quoi la création de compte affiche « Les comptes ne sont pas encore activés sur le serveur »). `VERSION_JEU` inchangée (8.10).
- Tests : règles 83/83, comptes web 16/16 puis PC 20/20 (compte créé sur le web repris sur PC), salon et partie (donner l'hôte, pause, reprise, relais au premier arrivé) web 15/15 et PC 15/15.

## 8.16
- Mot piégé : on voit en permanence chez les autres joueurs (sauf soi) le mot qu'ils doivent trouver (« Mot à trouver : … » sous leur grille, dès que la devinette est lancée), ce qu'ils tapent en direct (ligne en cours, publiée au plus 5 fois par seconde) et les lettres de leurs essais. Avec « Cible cachée », la cible du mot qu'on a choisi n'est révélée qu'à partir de la devinette.
- Thème de chaque joueur : sa grille garde SES couleurs (bien placé, mal placé, absent, fond) chez tous les autres, dans tous les modes multijoueur, PC et web (`players/<uid>/theme`, publié au début de chaque manche).
- Mot du jour : la journée ne compte comme jouée que lorsque le mot a été vu (victoire, défaite ou abandon). En quittant avant, on reprend avec ses essais déjà faits, ses pénalités et son temps (`mdj_en_cours` dans la config), PC et web.
- Règles Firebase : `players/<uid>/frappe` (≤ 12 caractères) et `players/<uid>/theme` (couleurs ≤ 9 caractères) validés ; **à republier** (non bloquant : sans elles, tout fonctionne mais sans validation). `VERSION_JEU` inchangée (8.10).
- Tests : règles 77/77, mot du jour repris (PC et web), robots du Mot piégé : frappe publiée, mots et thèmes des autres affichés (PC et web, croisés).

## 8.15
- 8 joueurs par salon au lieu de 4 (PC et web) : liste des salons « n/8 », 8 places dans le salon (plus compactes), 2 couleurs d'avatar de plus. **Règles Firebase à republier** (`index/nb` ≤ 8) ; `VERSION_JEU` inchangée (8.10). Aucun mode n'est limité à 4 ; Blast garde ses points pour les 4 premiers (4, 3, 2, 1).
- Page de jeu : les grilles des adversaires s'adaptent au nombre de joueurs (calcul commun `disposition_adv` / `dispositionAdv`) : 1 à 3 adversaires = nom et score à droite de la grille ; au-delà, plusieurs colonnes et nom + score au-dessus de la grille si les cases sont plus grandes ainsi (jusqu'à 3 colonnes, 7 adversaires).
- Mot piégé : option du salon « Cible cachée » (on choisit son mot sans savoir pour qui ; « Ton mot » n'apparaît plus sous la grille de la cible). Les paires sont maintenant tirées au hasard à chaque manche (en évitant celles de la manche précédente quand c'est possible). La cible reste lisible dans la base (règles Firebase) : option de confort, pas de secret cryptographique.
- Menu Solo : bouton Paramètres clair (blanc cassé, texte sombre), bien distinct du fond.
- Tests : règles 72/72 (nb ≤ 8), 2 scénarios croisés « cible cachée » (x1, x2), `tests/web/captures_jeu.js` et `tests/capture_jeu_pc.py` (page de jeu de chaque mode, de 1 à 8 joueurs).

## 8.14
- Salon multijoueur repensé : sections « Mode de jeu » et « Réglages de la partie » ; cartes de mode avec leur description (masquée sur téléphone) ; les curseurs sont remplacés par des tuiles « − valeur + » (manches, temps, essais sur une ligne, lettres min/max dessous). Le temps avance par paliers (15 s … 1 min … 10 min). Les invités voient les mêmes tuiles, sans boutons, sous le bandeau du mode. Bouton « En attente d'un 2e joueur… » neutre tant qu'on est seul.
- Paramètres solo : page centrée, mêmes tuiles que le salon ; nouveau réglage « Taille de la grille » (60 à 160 %).
- Solo : boutons − / + de taille de grille dans la barre du haut (comme en multijoueur ; réglage commun au solo et au multi).
- Web, téléphone : panneau « Joueurs » du salon en pleine largeur.
- `VERSION_JEU` inchangée (8.10, protocole identique) : pas de règles Firebase à republier, compatible avec les joueurs en 8.10.

## 8.13
- Menu Solo plus attrayant (design « C » validé par Victor), PC et web : titre « SOLO » en tuiles colorées, grand bouton « Jouer » en dégradé, puis Marathon (violet, record en sous-titre) et Paramètres (réglages en cours), chacun avec son icône (▶, ∞, engrenage). `CarteMenu` gagne `icone`, `degrade`, `rond`, `grand`.

## 8.12
- Mystère (multi) : un joueur qui a trouvé le mot n'apparaît plus « Pas trouvé » sous sa mini-grille chez les autres (la case de la lettre cachée était comptée comme ratée), PC et web.

## 8.11
- Podium de fin de partie : les joueurs ex aequo ont la même hauteur de marche (hauteur choisie selon le rang, plus selon la place), PC et web.

## 8.10
- Mot piégé : toutes les cases du mot à choisir sont affichées dès le départ ; celles au-delà de la longueur minimale sont en pointillé (« facultatives »), pour qu'on voie qu'on peut écrire 6 **ou** 7 lettres.
- Mot piégé : seul l'hôte voit le bouton « Forcer le démarrage » (mis à jour en continu, aussi après un changement d'hôte) ; plus de fenêtre de confirmation, retour visuel « c'est parti ! ». Un mot de secours refusé est retenté.
- Mot piégé : « Ton mot : … » s'affiche sous la mini-grille du joueur concerné (plus sous sa propre grille).
- Mini-grilles des adversaires plus grandes quand il y a peu de joueurs (jusqu'à 30 px avec 1 adversaire, 24 px avec 2, 18 px au-delà), PC et web.
- Plus de déconnexion pour inactivité : un joueur inactif n'est plus retiré du salon (il apparaît « Déconnecté ») ; s'il a été retiré quand même, il se réinscrit tout seul ; l'hôte inactif est relayé par un joueur actif ; un salon n'est supprimable qu'après 30 min sans signe de vie (au lieu de 2). Les paires du Mot piégé se font entre joueurs actifs.
- `VERSION_JEU` 8.10 ; **règles Firebase à republier** (délai d'abandon d'un salon : 30 min).
- Tests : 69/69 règles, robots mis à jour (clic réel sur « Forcer le démarrage », « Ton mot » sous la grille de la cible).

## 8.9
- Web : clavier du jeu « aplati » en multijoueur corrigé (régression de la 8.7 : le clavier s'écrasait en colonne étroite à côté des mini-grilles).
- Mot piégé : plus de limite de temps pour choisir son mot ; la devinette commence quand tous les mots sont choisis, ou quand l'hôte clique « Forcer le démarrage » (mot au hasard pour ceux qui n'ont rien choisi). Le temps de jeu ne court qu'à partir de là. Avancement « n sur m mots choisis ». Longueur libre dans la plage du salon (6 **ou** 7 lettres : une case de plus apparaît à chaque lettre).
- Mot piégé : verdicts plus rapides (rafraîchissement du salon toutes les 0,35 s au lieu de 0,8 s). Les mots choisis sont vérifiés dans le dictionnaire au moment du choix (PC et web) ; les mots tirés au hasard viennent de la liste de jeu.
- L'hôte peut ramener tout le monde au salon en cours de partie (bouton « Retour au salon » + confirmation), tous modes, PC et web.
- Bug « salon invisible » (liste et code) : (1) horloge locale décalée de plus de 30 s → le web comparait l'âge de l'annonce à sa propre heure ; il se synchronise maintenant sur le serveur (nouveau chemin `v7/horloge/$uid` dans les règles, **à republier**) ; (2) ancienne version du site gardée par le cache hors ligne → rechargement automatique à la mise à jour, et salons d'une autre version désormais signalés dans la liste au lieu d'être cachés.
- Salon : l'invité voit les réglages choisis par l'hôte (manches, temps, essais, lettres, choix du mot) en lecture seule, sans les curseurs (PC et web).
- Mot piégé : on voit le mot qu'on a choisi pour sa cible (jamais ceux des autres), pendant l'attente et la devinette.
- Mot piégé : barème simplifié, **1 point si on trouve son mot, 0 sinon** (le choisisseur ne marque pas ; remplace le barème équilibré de la 8.6).
- `VERSION_JEU` 8.9 (protocole : fin du choix infinie par défaut).
- Tests : `horloge_decalee.js`, 4 cas de règles (68/68), parties « retour au salon » (hôte web et hôte PC), démarrage forcé dans les parties Mot piégé ; robot PC à la taille réelle de fenêtre, longueur de mot alternée (mini/maxi).
- **Règles Firebase à republier** (`database.rules.json` : ajout de `horloge`).

## 8.8
- CI plus rapide : tests joués une seule fois, sur la branche `travail-*` (4 jobs parallèles : base, croisés a/b, Mot piégé ; ≈ 8 min au lieu de ≈ 20), plus de re-test sur `main`.
- Sur `main` : builds Windows/Mac/Linux + release directement (≈ 5 min) ; le site web est publié tout de suite par `pages.yml`.
- `tests/lancer_tests.sh` accepte `GROUPE=…` pour ne jouer qu'une partie de la suite.
- Web : le bouton « retour » du téléphone (ou Alt+←) revient à l'écran précédent comme la flèche de l'écran, ferme d'abord une fenêtre ouverte, demande confirmation en partie, et ne quitte la page que depuis l'accueil (`tests/web/retour_tel.js`). Non vérifié sur un vrai téléphone.

## 8.7
- Accueil (PC et web) : Solo et Multijoueur côte à côte, chacun de sa couleur (rouge « bien placé » / jaune « mal placé » du thème) ; le Mot du jour, à part en dessous, en bleu clair.
- Web, téléphone : clavier du jeu refait (touches plus larges et hautes, pleine largeur, appui immédiat sans délai ni zoom, vibration légère, ⌫ et ↵).
- Web, téléphone : bouton « ⌨ Clavier du téléphone » en jeu (solo et multi) pour taper avec le clavier natif (champ invisible : lettres, accents ramenés à la lettre, effacer, entrée), préférence mémorisée ; absent sur ordinateur, qui utilise déjà le clavier physique.
- Tests : nouveau `tests/web/clavier_tel.js` (accueil, taille des touches, saisie native).

## 8.6
- Nouveau mode multijoueur « Mot piégé » (bleu `#5B7CFA`) : chacun choisit en secret (30 s, mot au hasard sinon) le mot que son voisin devra deviner, puis devine celui qu'on lui a choisi. Paires tirées au lancement, décalage différent à chaque manche, 2 joueurs minimum.
- Barème : chaque paire distribue autant de points que d'essais ; le devineur a le barème Précision, le choisisseur les essais ratés (0 si mot au hasard).
- Confidentialité par les règles Firebase (`v7/pieges`, mot jamais lisible par sa cible) : les essais sont évalués par le choisisseur, ou par un autre joueur s'il est parti, qui révèle le mot en fin de paire. **Règles à republier dans la console** (compatibles 8.5).
- `VERSION_JEU` passe à 8.6 : les clients 8.5 ne jouent plus avec les 8.6.
- Web : portage strictement équivalent (`smout.js`) ; PC : `page_multi.py`.
- Tests : 33 cas de règles, 3 parties PC, 3 parties croisées PC ↔ web (choix invalide, mot au hasard, joueur parti, évaluation de secours), robot web étendu. Suite complète 24/24.
- Limites connues : l'hôte peut déjà écrire n'importe quel score ; à 2 joueurs, si l'un part, la paire de l'autre est annulée.

## 8.5
- Reprend les 8.3 et 8.4 (jamais publiées : leur CI a échoué sur les nouvelles vérifications de scores) avec les correctifs.
- Élimination : le contrôle de score accepte les deux ordres (BOB = 0, les autres = 1 et 2), car le plus lent est éliminé au hasard des temps.
- CI : le journal de la 1re tentative est conservé (`/tmp/essai1`) avant la relance, pour diagnostiquer les échecs ponctuels (un `Traceback` isolé à l'étape « Solo PC » a été vu une fois, non reproductible).

## 8.4 (non publiée, incluse dans la 8.5)
- Reprend la 8.3 (jamais publiée : son CI a échoué sur la nouvelle vérification des scores) avec le correctif.
- Vérification des scores : référence = scores relevés par l'hôte (avant « Rejouer », qui remet les scores à 0) ; cohérence entre joueurs contrôlée sur les scores finaux seulement.

## 8.3 (non publiée, incluse dans la 8.4)
- Banc de tests : 5 parties croisées PC ↔ web ajoutées (Mystère ×2, Rush ×2, Précision avec défaite), de sorte que les 8 modes multijoueur sont couverts.
- Vérification automatique des scores (`tests/verif_scores.py`) : chaque partie croisée est contrôlée selon la règle de son mode, et tous les joueurs doivent voir les mêmes scores.
- CI : délai maximal du workflow de release porté à 75 min (suite plus longue).

## 8.2
- Multijoueur : « Créer un salon » / « Rejoindre un salon » (code ou liste), plus de Partie rapide.
- Salon privé : cadenas, couleurs public/privé, champ « Mot de passe ».
- Curseurs (plage de lettres, manches, temps, essais) dans le salon et les Paramètres solo.
- Salon épuré : modes en pastilles, règle sur une ligne, invités avec simple bandeau.
- Thèmes : aperçu fixe pendant le défilement, plus de retour en haut de page (PC et web).
- Logo SMOUT aux couleurs de MOTUS.
- Correctif : thème personnalisé incomplet. Banc de tests fiabilisé.

## Pistes
- (à compléter)
