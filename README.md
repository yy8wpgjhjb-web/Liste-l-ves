# Listes d'élèves — installation sur iPad / iPhone

Application 100% autonome (React inclus, rien n'est chargé depuis un site
externe) : une fois déposée en ligne et installée, elle fonctionne sans
connexion internet, et tes données restent uniquement sur l'appareil.

## Étape 1 — Créer un nouveau dépôt GitHub (depuis ton Mac)

1. Va sur **github.com** → connecte-toi (ou crée un compte gratuit).
2. **+** en haut à droite → **New repository** → donne-lui un nom (ex.
   `listes-eleves`) → reste en **Public** → ne coche aucune case → **Create
   repository**.

## Étape 2 — Déposer les fichiers

1. Sur la page du dépôt vide, clique **« uploading an existing file »**.
2. Glisse-dépose **le contenu** de ce dossier — `index.html`,
   `app.compiled.js`, `manifest.json`, `service-worker.js`, les dossiers
   `vendor` et `icons` — pas le dossier lui-même, son contenu.
3. **Commit changes**.

## Étape 3 — Activer GitHub Pages

1. Dans le dépôt, va dans **Settings** → **Pages** (menu de gauche).
2. Source : **Deploy from a branch** → Branch **main**, dossier **/ (root)**
   → **Save**.
3. Attends 1 à 2 minutes, rafraîchis : tu obtiens une adresse
   `https://ton-pseudo.github.io/suivi-eleves/`.

## Étape 4 — Installer sur l'iPhone / iPad

1. Ouvre cette adresse **dans Safari** (uniquement Safari, pas Chrome).
2. **Partager** → **Sur l'écran d'accueil** → **Ajouter**.

## Récupérer les listes d'élèves

Dans l'onglet **Classes**, le bouton **« Importer classes & élèves »** lit
directement les fichiers exportés depuis le Carnet de punitions ou le
Tirage au sort (même format). Tu peux aussi exporter depuis Listes d'élèves
vers ces deux autres applications de la même façon.

## Pour les mises à jour futures

Dépose les nouveaux fichiers sur le même dépôt (en remplaçant les
existants), puis rouvre l'app une fois sur l'appareil avec le wifi activé —
elle récupère la mise à jour automatiquement, sans toucher à tes données.

⚠️ Ne supprime jamais les données du site dans Safari (Réglages → Safari →
Effacer historique et données de site web) : ça effacerait aussi les
données de l'app. Pense à exporter une sauvegarde de temps en temps depuis
Réglages → Sauvegarde des données.
