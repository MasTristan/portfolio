# Portfolio de Tristan Mas

Site : [mastristan.github.io/portfolio](https://mastristan.github.io/portfolio/)

Site statique bilingue construit avec [Astro](https://astro.build). Il fait le travail au lieu de le décrire :

- **Scène 3D** : environ 6 400 cubes passent du désordre d'un export au tableau, aux barres de marge, à la prévision, puis au soleil levé. Les barres reprennent les vrais chiffres de l'exemple, ou ceux du fichier déposé.
- **Rendu** : ombres portées, profondeur de champ et halo lumineux (`src/scene/cinema.js`).
- **Avant/après en 3D** : l'export brut s'aligne, les anomalies tombent, les lignes gardées deviennent des barres de marge. Le tableau reste disponible pour les lecteurs d'écran et sans WebGL.
- **Pages projets manipulables** : Bâle III montre un cube par contrat (exposition ou actifs pondérés), le scoring trie 1 000 dossiers du jeu de test selon les seuils choisis.
- **Diagnostic de marge** : le visiteur dépose un export Excel ou CSV. Le calcul se fait dans son navigateur, rien n'est transmis.
- **Comparateur** (page Parcours) : on colle une fiche de poste, la page sépare ce qui est documenté, déclaré ou absent.
- **Lien personnalisé** : `/portfolio/lien/` prépare un lien au nom d'une entreprise et d'un poste.
- **Brief** : le formulaire rédige un e-mail et y inscrit la page d'origine.

## Commandes

```bash
npm ci
npm run dev      # développement
npm test         # moteur de calcul, contenus, comparateur
npm run build    # construit dist/
npm run check    # liens, titres et ressources du site construit
npm run assets   # régénère les CV PDF et les images de partage (après build, avec Playwright)
```

Node 22.23.4 ou plus récent.

## Où modifier quoi

| Besoin | Fichier |
| --- | --- |
| Textes, expériences, compétences, preuves | `src/data/fr.js` et `src/data/en.js` (même structure, vérifiée par les tests) |
| E-mail, liens, chiffres du projet Bâle III | `src/data/profile.js` |
| Adresses des pages | `src/data/routes.js` |
| Compétences reconnues par le comparateur | `src/lib/match.js` |
| Lecture de fichiers et calcul de marge | `src/lib/parse.js`, `xlsx.js`, `margin.js` |
| Scène 3D : couleurs, caméra, cadrage | `src/scene/scene.js` (`HOURS`, `WIDE`, `TALL`) |
| Avant/après 3D : étapes et couleurs | `src/scene/sheet.js` |
| Dossiers réels du scoring | `src/data/scores.js` |
| Formes prises par les cubes | `src/scene/shapes.js` |
| Couleurs et mise en page | `src/styles/global.css` |

La scène s'allège seule sur une machine lente, s'arrête hors de l'écran et reste fixe si le visiteur a demandé moins d'animations. Sans WebGL 2, des dégradés la remplacent.

Les CV sont imprimés depuis les pages `/cv/` et `/en/cv/`. Après un changement d'expérience : `npm run build && npm run assets`, puis relire les PDF.

Un test refuse toute mention de disponibilité ou de statut freelance. Le retirer de `tests/content.test.js` si ce choix change.

## Mise en ligne

Chaque envoi sur `main` lance les tests, construit le site et le publie sur GitHub Pages. Une pull request lance les mêmes contrôles sans publier.
