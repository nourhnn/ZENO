# ZENO

Prototype web responsive de la Carte ZENO et de la vue À faire. La Carte s’ouvre sans sélection. Un clic sur une activité oriente le cerveau 3D et ouvre sa fiche. La scène peut également être tournée à la souris ou au toucher. Chaque activité est ancrée sur la surface du cerveau. Les libellés restent fixes pendant la rotation. À l’arrêt, les points visibles et les liens courts réapparaissent.

## Lancer en local

```sh
python3 -m http.server 8000
```

Ouvrir http://localhost:8000. Aucun paquet à installer. La scène utilise WebGL, avec une image de secours si WebGL est indisponible.

Les activités et les tâches sont des exemples en lecture seule, définis dans `app.js`. Les liens Notion sont affichés uniquement lorsqu’une URL source est renseignée. Ce prototype ne se connecte pas à Notion.


## Modèle 3D

Le maillage provient du modèle [Anatomical Human Brain](https://mint.gg/free-3d-models/anatomical-human-brain) de Mint, publié sous [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). La géométrie a été orientée et quantifiée pour le rendu WebGL. Le matériau en verre fumé est réalisé dans le shader ZENO avec la texture de normales du modèle.
