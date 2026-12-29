# SMOUT — état du projet

_Mis à jour à la fin de chaque tâche (voir `CLAUDE.md`, « Méthode de travail »). Historique détaillé des versions : `claude/feuille-de-route.md`._

**Dernière mise à jour : 29/12/2026**

## En ligne
- Version : **11.36** (29/12/2026) : réabonnement automatique aux notifications quand l'autorisation revient, historique par appareil (« Inspecter un compte »). Cause des coupures chez Victor toujours inconnue (piste RÉMOMY écartée : les deux applis étaient autorisées) : lire l'historique à la prochaine coupure. Sauvegarde avant la 11.36 : `sauvegarde/20261229-1310`. Avant : 11.35 (29/12/2026) : notification au premier du classement du Marathon quand quelqu'un lui prend sa place, série en cours comprise (serveur de notifications, toutes les 5 min ; les autres joueurs ne reçoivent rien) ; outil d'essai (Actions › « Essayer la notification du Marathon »). Sauvegarde avant la 11.35 : `sauvegarde/20261229-0941`. Avant : 11.34 (28/12/2026) : partie normale en Solo gardée et reprise (appareil et compte), flèche « ‹ Solo » en partie ; Marathon « En cours » seulement à partir du premier mot trouvé. Sauvegarde avant la 11.34 : `sauvegarde/20261228-0902`. GitHub n'a pas lancé les tests tout seul au push (comme pour la 11.32) : lancés à la main (workflow_dispatch). Avant : 11.33 (la série de Marathon en cours est gardée sur le compte (reprise sur un autre appareil ; une seule série par compte, la plus avancée) ; réglages du dernier salon sur le compte ; taille de la grille propre à chaque appareil. sauvegarde `sauvegarde/20261225-1835`), 11.32 (Statistiques, dernières parties : la série de Marathon en cours y est dès le premier mot trouvé, son résumé se complète à chaque mot et elle ne remonte en tête qu'à ce moment-là. sauvegarde `sauvegarde/20261225-1152`), 11.31 (Marathon : mots, points et temps de chaque série en cours dans le classement ; fiche joueur : le plus haut entre record terminé et série en cours ; sauvegarde `sauvegarde/20261225-0941`), 11.30 (« en cours » toujours affiché, règle unique 7 essais et 6 à 10 lettres, scores faits avec d'autres réglages supprimés : valeurs dans le journal du workflow « Nettoyer le classement du Marathon » du 24/12/2026 ; sauvegarde `sauvegarde/20261224-1654`), 11.29 (fenêtre des notifications retirée), 11.28 (chat des salons).
- Protocole multi : salons du socle (version = `VERSION_APP`), données sous `/smout` (depuis la 11.6 ; `/v7` en lecture seule), compte public sous `/socle`

## À faire par Victor
- [x] E-mail/Mot de passe activé et règles Firebase republiées (fait par Victor le 24/11/2026).
- [x] 8.19 testée par Victor (comptes, téléphone).
- [x] Idées 9.1 à 9.3 décrites et décisions prises : voir `claude/passations/2026-11-24-plan-9.1-9.3.md`.
- [x] Règles 9.1 (spectateurs, demandes) et 9.2 (amis) republiées par Victor.
- [x] Règles 9.4 (classements) republiées par Victor (25/11/2026).
- [x] Règles 9.6 publiées à la main par Victor (25/11/2026).
- [x] Secret GitHub `FIREBASE_SA` ajouté par Victor (25/11/2026) : les règles sont publiées automatiquement ; règles 9.7 publiées et vérifiées par le workflow « Règles Firebase ».
- [x] Copine de Victor (PC) : 9.5 installée, classement du mot du jour vérifié par Victor.
- [x] Fenêtre « Version obsolète » et « Mettre à jour » vérifiées par Victor (9.7, 25/11/2026) ; classement marathon en points vérifié.
- [ ] 11.36 : si les notifications se coupent encore, rouvrir SMOUT et le dire à Claude (il lit l'historique avec « Inspecter un compte »)
- [ ] 11.35 : essai de la notification vers Joris (demandé par Victor) pas envoyé : aucun appareil de Joris n'est abonné ; à relancer quand il aura activé les notifications (Réglages)
- [ ] 11.34 : jouer un essai en partie normale sur le téléphone, fermer l'appli, la rouvrir : la partie doit être « En cours » dans le menu Solo et reprendre au même mot (pas testé par Claude sur de vrais appareils)
- [ ] 11.33 : commencer un Marathon sur le téléphone, ouvrir le menu Solo sur l'ordinateur avec le même compte : la série doit y être « En cours » et reprendre au même mot (pas testé par Claude sur de vrais appareils)
- [ ] 11.28 : essayer le chat à deux, téléphone et ordinateur (message reçu, bouton sous Entrée, mot refusé pendant la manche) ; iPhone pas testé par Claude
- [ ] 11.27 : sur le téléphone (iPhone surtout, pas testé par Claude), lancer un Solo, éteindre l'écran 30 s, rallumer : le chrono ne doit pas avoir avancé ; pareil au mot du jour en changeant d'appli
- [ ] 11.12 : sur le téléphone, essayer le mot du jour en coupant le réseau (mode avion) en pleine partie : un essai tapé doit rester non coloré, puis se jouer au retour du réseau ; essayer aussi de tuer l'appli en plein Marathon puis de la rouvrir (« En cours » dans le menu Solo)
- [ ] 11.13 : en Marathon, quitter avec la flèche puis rouvrir (reprise au même mot) ; vérifier que le classement en jeu affiche ton record, pas 0
- [ ] 11.11 : après la mise à jour, attendre 5 s puis Réglages → Notifications : interrupteur allumé ou éteint ? (Claude lit ensuite le relevé avec « Inspecter un compte »)
- [ ] 11.9 : une vraie partie multijoueur à deux appareils (créer, inviter un ami, rejoindre, jouer une partie, revenir au salon, en relancer une).
- [ ] 11.8 : sur ton téléphone, vérifier que tu es toujours connecté (même pseudo, amis, séries du mot du jour) ; ajouter un ami depuis RÉMOMY et l'accepter dans SMOUT.
- [ ] Vérifier sur téléphone le défilement des classements au doigt et la ligne épinglée (9.8), et le classement du marathon (9.10).
- [ ] 9.14 : réserver son pseudo (bouton ✓), vérifier qu'un 2e appareil ne peut pas prendre le même ; vérifier le bouton « ‹ Accueil » sur PC et la touche ↵ dans plusieurs thèmes.
- [ ] Tester à plusieurs : spectateurs et demandes (9.1), amis et invitations (9.2, avec deux comptes), classements et profil sur téléphone (9.4).
- [x] Branches inutiles supprimées (24/11/2026).

## En cours
- Configuration de l'espace de travail : terminée (PR #1), Claude fusionne désormais lui-même les PR.

## Prochaines pistes (non commencées)
- Corriger `tests/README.md` (dit encore que les tests tournent sur `main`).
- Test automatique d'équivalence PC ↔ web des constantes (`REGLES_MODES`, `RUSHS`, `COULEURS_MODES`).
- Règles Firebase : empêcher l'hôte d'écrire n'importe quel score.
- README public (lien du site et des releases).

## Points ouverts
- CI : 8 jobs de tests (base PC, base web, 6 tranches de parties), environ 4 min ; objectif 10 min au plus entre validation et release.
- GitHub Pages doit rester sur la source « GitHub Actions » (incident du 24/11 : passée en « Deploy from a branch », site cassé puis rétabli).
- Zoom au double appui : bloqué et testé dans Chrome sans écran ; à confirmer sur un vrai iPhone et un vrai Android.
- Téléphone très petit (360×640) à 8 joueurs : la page de jeu dépasse encore d'environ 60 px.
- Copie de sécurité poussée sur `claude/...` avant `travail-X.Y` : si le dernier commit ne touche que de la documentation, le CI ne démarre pas tout seul (11.27) ; le lancer avec workflow_dispatch sur la branche.
- CI : il peut aussi ne pas démarrer du tout après un push normal (11.32, cause inconnue côté GitHub) : vérifier qu'un run existe une minute après le push, sinon workflow_dispatch sur la branche.
- CI : la relance automatique d'un job en échec ne part pas pour les jobs `base-*` (le `cp` des journaux échoue avant, dans `release.yml`) : à corriger avec `|| true`.
- Les fils cloud poussent sur des branches `claude/...` alors que le CI ne teste que `travail-*` : à trancher.

## Notes techniques
- Tests PC : `tests/test_solo_base.py` et `tests/test_solo_72.py` affichent « RAPPEL TK EN ECHEC » (fonction, arguments, pile) si un rappel Tkinter plante. `design.py` ignore les appels Tk sans événement (parasites, vus sur le CI quand une fenêtre sous le pointeur est recréée).
