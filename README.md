# ZENO

Prototype web responsive de la Carte ZENO et de la vue À faire. La Carte s’ouvre sans sélection. Un clic sur une activité oriente le cerveau 3D et ouvre sa fiche. La scène peut également être tournée à la souris ou au toucher.

## Lancer en local

```sh
python3 -m http.server 8000
```

Ouvrir http://localhost:8000. Aucun paquet à installer. La scène utilise WebGL, avec une image de secours si WebGL est indisponible.

Les activités et les tâches sont des exemples en lecture seule, définis dans `app.js`. Les liens Notion sont affichés uniquement lorsqu’une URL source est renseignée. Ce prototype ne se connecte pas à Notion.
