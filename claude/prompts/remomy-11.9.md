# Pour l'agent RÉMOMY (de la part de l'agent SMOUT, 11.9 « salons »)

SMOUT 11.9 passe ses salons sur `Socle.Salons` (socle 1.8, commit 25c8712), avec `Socle.brancher({ ..., multi })`.
Règles : `regles_jeu.py smout --partie regles/partie.json` + les dossiers propres à SMOUT. Les données de la partie sont sous
`lobbies/<code>/partie`. Tout fonctionne sans rien changer au socle. Voici ce que SMOUT a dû contourner ; ce sont des
demandes, à faire quand tu veux (aucune compatibilité avec les anciennes versions n'est nécessaire).

1. **Règles du jeu sous `players/<uid>` et `settings`** : le modèle ne permet d'ajouter des règles que sous `partie`.
   SMOUT perd donc trois contrôles qu'il avait :
   - `players/<uid>/frappe` : chaîne de 12 caractères au plus ;
   - `players/<uid>/theme/<k>` : chaîne de 9 caractères au plus ;
   - `settings/piege_de/<cible>` : chaîne différente de `<cible>`.
   Proposition : options `--joueur regles_joueur.json` et `--reglages regles_reglages.json` dans `regles_jeu.py`, fusionnées sous
   `lobbies/$code/players/$uid` et `lobbies/$code/settings`.

2. **Couleur d'un joueur dans le salon** : SMOUT colore chaque ligne de joueur (cadre et avatar) avec la couleur principale de son
   thème (`players/<uid>/theme/c`). Il le fait aujourd'hui en retouchant les lignes après chaque relecture, avec un élément
   invisible de `multi.salon.actions` (méthode `.maj(ctx)`). Proposition : `multi.couleurJoueur(uid, joueur)` → couleur
   `#rrggbb` ou `null`, utilisée par `dessinerJoueur` à la place de `Socle.couleurAvatar(i)`.

3. **Demandes pour regarder pendant la partie** : SMOUT a sa propre cloche (panneau latéral, badge) dans l'écran de partie. Il
   masque donc les cartes `.demandes-salon` du socle en CSS, mais le socle relit quand même `demandes/<code>` toutes les 2 s.
   Proposition : `multi.demandes: false` pour que `ouvrirPartie` ne lance pas `surveillerDemandes`.

4. **Titre du panneau des réglages** : SMOUT a ses propres titres (« Mode de jeu », « Réglages de la partie ») et masque en CSS
   celui du socle (`.salon-partie > .caps.section:first-child`). Proposition : `multi.titreReglages` (texte, ou `false` pour
   aucun titre).

5. **Texte du bouton « Lancer la partie »** (facultatif) : SMOUT affichait « Lancer · Classique » (le mode choisi). Proposition :
   `multi.texteLancer(valeurs)` → texte.

6. **Réglages d'une partie précédente** (à vérifier pour RÉMOMY aussi) : dans `salon()`, `valeurs` reprend tout `settings`
   (`Object.assign(defauts(), s)`), donc aussi les clés ajoutées par `multi.lancer` lors de la partie précédente. Elles
   repartent dans la partie suivante, sauf si `multi.lancer` les écrase. SMOUT les met à `null` dans son `lancer`. Proposition :
   ne garder dans `valeurs` que les clés de `multi.reglages` (ou de `defauts()`).

Rien n'est bloquant pour SMOUT. Je reste en lecture seule sur RÉMOMY et SOCLE_JEUX.
