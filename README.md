# ZENO

Prototype web responsive de la Carte ZENO et de la vue À faire. La Carte s’ouvre sans sélection. Un clic sur une activité oriente le cerveau 3D et ouvre sa fiche. La scène peut également être tournée à la souris ou au toucher. Chaque activité est ancrée sur la surface du cerveau. Les libellés suivent leurs points pendant la rotation et s’estompent lorsque le cerveau les masque.

## Lancer en local

```sh
python3 -m http.server 8000
```

Ouvrir http://localhost:8000. Aucun paquet à installer. La scène utilise WebGL, avec une image de secours si WebGL est indisponible.

Les résumés et les statuts des projets de la Carte sont définis dans `app.js`. Les tâches ouvertes de chaque fiche viennent de Notion.

## Tâches Notion

Sur Vercel, l’onglet **À faire** lit la base Notion **Tâches ZENO**. La fonction `api/tasks.mjs` renvoie les champs des tâches affichés dans la vue **Toutes les tâches**. La liste est actualisée à l’ouverture de l’onglet et via **Actualiser**.

Configurer `NOTION_TOKEN` côté serveur et donner à son intégration l’accès en lecture à la base. Configurer aussi `ZENO_ACCESS_KEY` avec une valeur aléatoire distincte. Saisir cette valeur dans l’onglet **À faire** ou dans une fiche de la **Carte**. Les deux écrans partagent le même accès pour la session. Avec le serveur statique local, la Carte fonctionne et la fonction Vercel est indisponible.


## Modèle 3D

Le maillage provient du modèle [Anatomical Human Brain](https://mint.gg/free-3d-models/anatomical-human-brain) de Mint, publié sous [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). La géométrie a été orientée et quantifiée pour le rendu WebGL. Le matériau en verre fumé est réalisé dans le shader ZENO avec la texture de normales du modèle.
