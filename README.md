# Periple

Site : https://aryann94.github.io/Periple/

Projet de dataviz sur le voyage, fait par Aryan Inc pour le cours Web Graphique (M1, 2026-2027).

## Les pages

- **Pays** : un quiz de 12 questions qui propose un pays parmi 41.
- **Passeports** : un globe qui montre où on peut aller avec chaque passeport, de 2019 à 2026.
- **Budget** : le prix d'un séjour dans 40 pays, sans le billet d'avion.
- **Projet** : la présentation, l'explication technique, les données et les crédits.

## Lancer le site

Il n'y a rien à installer pour le site, mais il lui faut un serveur local :

```
py -m http.server 8000
```

Puis ouvrir http://localhost:8000. Three.js, D3, GSAP et Lenis sont chargés depuis un CDN, donc il faut une connexion.

## Les dossiers

- À la racine : les pages HTML, le CSS et le JavaScript.
- `data/` : les données du site en CSV et en JSON. `data/raw/` garde les fichiers d'origine.
- `scripts/` : les scripts Python qui préparent les données. Chacun explique son rôle en haut du fichier.
- `img/`, `models/`, `sounds/`, `fonts/` : les images, l'astronaute en 3D, les sons et les polices.

Pour vérifier le quiz et les textes, avec Python et Node.js :

```
py scripts/test_quiz.py
```

## Les données

Les 12 CSV et la version Excel se téléchargent sur la [page Projet](https://aryann94.github.io/Periple/projet.html#donnees). Elles viennent de Passport Index, France Diplomatie, Wikidata, Wikipédia, la Banque mondiale, le CIA World Factbook, Budget Your Trip, la BCE et Natural Earth.

Chaque source garde sa licence. Le détail est dans [LICENCES.txt](data/documentation/LICENCES.txt). Les prix de Budget Your Trip ne sont pas libres de droits. Les photos, les sons et les polices sont crédités en bas de la page Projet.
