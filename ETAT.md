# SMOUT — état du projet

_Mis à jour à la fin de chaque tâche (voir `CLAUDE.md`, « Méthode de travail »). Historique détaillé des versions : `claude/feuille-de-route.md`._

**Dernière mise à jour : 28/11/2026**

## En ligne
- Version : **9.26** (release Windows seule `SMOUT.9.26.exe`, 01/12/2026 ; site à jour ; règle `podiums` : `moyenne` et `temps` ajoutés). 9.26 : temps de la semaine rattrapés (`rattraperTemps`) et archivés avec le podium (YLO/VICTOR/JO corrigé : Victor 2e, 6 mots 4,67), pastilles 🔥/🏆 visibles sur téléphone, « Toi : Xe » sur la ligne du podium, titre sans date, classement plus large. À confirmer par Victor : le temps de YLO (8 s) cette semaine. Version précédente 9.25 (release `SMOUT.9.25.exe`, 01/12/2026 ; site https://vicovert.github.io/SMOUT/ à jour ; règles Firebase publiées : `classements/hebdo` et `podiums`). Classement du mot du jour HEBDOMADAIRE remis à zéro chaque lundi (mots, moyenne, temps moyen), bloc et colonne « Semaine dernière » avec médailles, premières places 🏆 (fiche joueur et pastille), fiche joueur « Total de mots du jour trouvés » sans « Moyenne ». Semaine du 23/11 archivée (YLO 1er, JO 2e, VICTOR 3e) et semaine en cours reconstituée depuis le 30/11 par `archiver-semaines.yml` (lancé à la main, simulation par défaut). Joris corrigé (2 mots). 9.24 : temps moyen ; 9.23 et 9.22 : thèmes lisibles sur toutes les pages ; 9.21 : doublons du mot du jour. En attente : vue spectateur omnisciente + fin de manche anticipée en Élimination (branche `claude/awesome-cerf-cfp96h`) ; vérification complète à étendre (Mot piégé, spectateur) ; consigne `CLAUDE.md` sur les sauvegardes à mettre à jour (plus d'outil `create_branch` : `git push`).
- Protocole multi : `VERSION_JEU` 9.1, données sous `/v7` (spectateurs, demandes)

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
- Les fils cloud poussent sur des branches `claude/...` alors que le CI ne teste que `travail-*` : à trancher.

## Notes techniques
- Tests PC : `tests/test_solo_base.py` et `tests/test_solo_72.py` affichent « RAPPEL TK EN ECHEC » (fonction, arguments, pile) si un rappel Tkinter plante. `design.py` ignore les appels Tk sans événement (parasites, vus sur le CI quand une fenêtre sous le pointeur est recréée).
