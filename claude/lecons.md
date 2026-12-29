# Leçons apprises
- (11.36) Deux jeux installés depuis la même adresse web (SMOUT, RÉMOMY) partagent UNE autorisation de notification sur Android : elle suit la dernière appli ouverte (code de Chromium ; à confirmer sur le téléphone de Victor). Avant de chercher un bug d'abonnement, regarder l'autre appli.
- (11.33) Le socle sait qui a écrit en dernier d'après l'heure du serveur : si la machine de test redémarre (horloge qui recule), `synchro_web` échoue sur « appareil en retard » et « réponse perdue » sans que le code soit en cause ; regarder `uptime` puis relancer.
- (11.27) Des robots qui touchent au hasard, sur six formats d'écran, trouvent des débordements qu'aucun parcours écrit ne voyait ; mesurer une barre centrée avec `getBoundingClientRect` (premier → dernier élément), jamais `scrollWidth`, qui ignore ce qui dépasse à gauche.
- (11.27) Une page peut être ouverte deux fois (deux onglets, deux appareils) et une lecture réseau peut rater : toute écriture d'avancement se fusionne avec ce qui existe, jamais d'écrasement à l'aveugle.
- (11.12) Un `nettoyageEcran.push` fait AVANT `ecran()` est exécuté par ce même `ecran()` : minuteurs et écouteurs d'une page se créent après l'avoir affichée. Tester aussi le mot du jour à cheval sur minuit, dans deux onglets et sur deux appareils (le temps local ne suffit pas).
- 01/12/2026 (10.0) : pour une refonte visuelle, faire un audit capturé de toutes les pages puis des avant/après injectés dans le vrai site (données réalistes : 8 joueurs, 10+ au classement) avant de coder ; Victor rejette les pages « empilées » sans conception.
- Les parcours de test doivent vérifier TOUT l'état visible d'une partie reprise (chrono, score, essais, couleurs du clavier), pas seulement une partie de l'état (29/11/2026 : le chrono du mot du jour repartait de zéro malgré un parcours « quitter puis revenir »).
- 24/11/2026 : CI découpé en 8 jobs courts (base-pc, base-web, 6 tranches de parties) : ~4 min au lieu de 10-25 ; un cache npm exige package-lock.json (ignoré par git) : ne pas l'activer.
- 24/11/2026 : avant de pousser, chercher dans tests/ les textes et boutons modifiés (robots web et PC) : sinon CI rouge à coup sûr.
- 24/11/2026 : Firebase Auth avec protection contre l'énumération des e-mails : rattacher un joueur anonyme par accounts:signUp + idToken (accounts:update est refusé).
- Pages : si la source GitHub Pages repasse en « Deploy from a branch », chaque push sur une branche de travail republie le dépôt brut (site cassé) : Victor remet « GitHub Actions » (Settings → Pages), puis relancer pages.yml sur main (pages.yml refait un 2e essai tout seul depuis la 9.0 ; relancer si les deux échouent).

Une ligne par leçon, la plus récente en haut. Ajoutées à la clôture d'un fil (voir `claude/PASSATION.md`). Une leçon qui devient une règle durable passe dans `CLAUDE.md`.

- 22/11/2026 — Un merge par l'interface GitHub d'une branche déjà squashée (PR #2 `travail-8.10`) relance build et site pour rien : supprimer les branches de travail après le squash-merge.
- 22/11/2026 — Un push sur `main` déclenche build + release avec le titre du commit comme tag : une modification de documentation seule ne doit pas déclencher de release (d'où le `paths-ignore` des workflows).
- 22/11/2026 — Dans les fils cloud, `gh` n'est pas utilisable (sauf recherche) : vérifier une release avec l'outil GitHub `get_release_by_tag`.
