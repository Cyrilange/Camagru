# Camagru — correction point par point

J’ai comparé le projet au sujet **Camagru v4.1** présent dans le dossier et à la grille de correction fournie. J’ai monté une instance Docker indépendante à partir du contenu de travail des fichiers suivis par Git, avec une base neuve, des comptes de test et une boîte Mailpit locale. Les photos et les comptes de la base habituelle ont été préservés.

## Lancer la vérification en soutenance

Depuis la racine du dépôt, avec Git, Make, Python 3 et Docker Compose disponibles, lancer :

```sh
./eval.sh --manual
```

Le lanceur [eval.sh](eval.sh) exécute [eval.py](eval.py), écrit avec la bibliothèque standard de Python. La commande crée une instance de test accessible uniquement sur la machine locale, ouvre une base vierge et vérifie les parcours de l’API. Elle affiche ensuite les adresses du site et de Mailpit ainsi que le chemin du fichier privé contenant les identifiants du compte de démonstration. Ouvrir la console du navigateur pour la partie manuelle et répondre aux points de la grille dans le terminal. La pile temporaire et sa base sont supprimées à la fin.

Pour exécuter uniquement les contrôles automatiques, utiliser `./eval.sh`. Le code de sortie vaut zéro lorsque les contrôles demandés réussissent. Une rubrique marquée `[MANUAL]` reste à examiner. La commande `make` reste celle à présenter pour démarrer l’application elle-même.

## 1. Préliminaires

| Point de la grille | Contrôle et résultat |
| --- | --- |
| Dépôt et identité | Le dépôt configuré est `Cyrilange/Camagru`. Le projet et le dernier auteur local correspondent à ce nom. Seule l’affectation sur l’intra de 42 permet de confirmer qu’il s’agit du dépôt officiel de soutenance. |
| Alias et scripts | Aucun alias Git configuré ni lien symbolique dans l’index examiné. J’ai lu le Makefile, les Dockerfiles, la configuration Compose, celle de Nginx et le SQL de démarrage avant l’essai. |
| Dépendances autorisées | Le client utilise les API natives du navigateur. Les quatre dépendances directes du serveur couvrent les requêtes préparées MariaDB, les formulaires multipart, le traitement d’images et le courriel. Leurs équivalents PHP sont PDO MySQL, la gestion native des fichiers reçus, GD et `mail()`. Les correspondances sont détaillées dans [CHECKLIST.md](CHECKLIST.md). |
| Mode d’erreur PDO | Le projet utilise `mysql2`. Son interface de promesses rejette les requêtes en erreur. L’équivalent PHP à expliquer est `PDO::ERRMODE_EXCEPTION`. |
| Secrets | Les fichiers `.env` sont ignorés par Git. Make crée les mots de passe locaux avec des permissions `0600`. J’ai retiré au processus backend l’accès au mot de passe administrateur de MariaDB et vérifié le résultat dans le conteneur. |
| Contenu remis | La version corrigée de `test.http` contient deux lectures publiques. Le commit antérieur `e33321f` contient quatre champs de mot de passe littéraux dans ce fichier. Les valeurs ne sont pas reproduites ici. Une correction du fichier courant laisse les anciens commits consultables. Si une valeur a servi sur un compte réel, elle doit être changée. |

## 2. Démarrage et journaux

**Démarrage réussi.** Avec `make`, Nginx, le backend, MariaDB et Mailpit ont atteint l’état `healthy`. La galerie s’ouvre directement et l’inscription peut démarrer sans assistant de configuration.

J’ai configuré le service web pour lancer Nginx avec la configuration livrée et aligné la version d’image du Dockerfile frontend sur celle de Compose. Les parcours ordinaires réussis n’ont produit aucun message applicatif dans les consoles surveillées des navigateurs actuels. MariaDB et Mailpit écrivent leurs propres journaux de service. Durant les séries automatisées rapprochées, Nginx a refusé une inscription avec le statut 429 et journalisé la limitation. Ce diagnostic reste actif. La checklist relève aussi un avertissement de l’hôte sur les cgroups pendant l’initialisation de MariaDB.

## 3. Création de compte

**Vérifié.** Un mot de passe simple est rejeté dans le formulaire et par le serveur. Une inscription valide produit un courriel d’activation dans Mailpit. La connexion échoue avant activation, réussit après activation, et une seconde utilisation du même lien est refusée.

J’ai resserré la validation serveur des adresses, notamment pour les points consécutifs et les noms de domaine mal formés. Une nouvelle inscription et une tentative avec des identifiants déjà utilisés renvoient le même message public. La réponse de ce formulaire ne révèle donc plus si une adresse est inscrite.

## 4. Authentification et récupération

**Vérifié.** Connexion par nom d’utilisateur, refus d’un mauvais mot de passe, déconnexion en un clic et récupération par courriel. J’ai suivi le lien de récupération reçu, changé le mot de passe, puis ouvert une session avec le nouveau. Les pages de compte proposent aussi la déconnexion à un utilisateur déjà connecté.

## 5. Éditeur photo — ft_snapchat

**Vérifié avec webcam simulée et fichiers locaux.** L’accès anonyme renvoie vers la connexion. La capture webcam attend une image disponible et au moins un sticker. Une photo importée peut être publiée avec zéro, un ou plusieurs stickers. Cette distinction respecte la règle du sujet sur la capture et les trois cas d’import de la grille.

J’ai déplacé les filtres de publication vers le serveur. Pour un import, le navigateur envoie le fichier original et le choix du filtre. Le serveur valide et décode l’image, applique le filtre, superpose les stickers et enregistre le PNG. J’ai contrôlé les pixels et la conservation de la transparence sur les six modes, dont le mode Original. Un fichier dont le contenu ne représente pas une image est refusé.

Le studio contient un en-tête, une zone principale et un pied de page. J’ai placé les miniatures personnelles dans un panneau latéral sur grand écran. Sur téléphone elles suivent les commandes de publication. Les photos sauvegardées apparaissent dans ces miniatures et dans la galerie.

## 6. Galerie — ft_instagram

**Vérifié avec deux comptes.** La galerie est publique. Les photos les plus récentes arrivent en premier, avec un départage par identifiant lorsque l’heure de création est identique. Une page pleine contient cinq photos et la page suivante est accessible. Un utilisateur connecté peut aimer une photo et publier un commentaire.

Un commentaire du deuxième compte a déclenché un courriel pour le propriétaire. Après désactivation de la préférence, le commentaire suivant a été enregistré et aucun courriel de notification n’est arrivé à sa nouvelle adresse lors du contrôle.

## 7. Préférences utilisateur

**Vérifié.** J’ai modifié le nom d’utilisateur, l’adresse, le mot de passe et la préférence de notification. La nouvelle adresse a reçu le courriel de récupération. La reconnexion avec les nouveaux identifiants a réussi.

J’ai ajouté au profil un formulaire avec validation native. Le bouton d’enregistrement attend la lecture de la préférence existante. Cela évite d’enregistrer une case encore décochée pendant le chargement. Une adresse mal saisie est signalée avant l’envoi.

## 8. Droits — CanCanCan

| Opération | Résultat observé |
| --- | --- |
| Visiteur ouvrant directement l’éditeur | Redirection vers la connexion |
| Visiteur consultant la galerie | Autorisé |
| Visiteur envoyant un like ou un commentaire à l’API | Rejeté avec le statut 401 |
| Utilisateur supprimant la photo d’un autre compte | Rejeté avec le statut 403 |
| Propriétaire supprimant sa photo depuis le studio | Suppression réussie |

## 9. Compatibilité et mobile

Les parcours complets ont été exercés sur Chromium 159 et Firefox 159. Sur **Firefox 41.0 et Chromium 46**, j’ai rejoué la connexion, la pagination, le like, la capture avec webcam simulée, l’apparition de la miniature, la sauvegarde d’une préférence et la déconnexion. Les anciens navigateurs ont fait l’objet d’un parcours ciblé. L’intégralité des scénarios n’y a pas été rejouée.

Le contrôle du seul débordement horizontal laissait passer un défaut réel. À 320 px, certains liens de la navigation du profil se recouvraient. À 641 px, le menu centré empiétait sur les liens du compte. J’ai corrigé la disposition aux deux seuils. Les mesures des rectangles cliquables du profil passent dans les trois langues sur neuf largeurs de 320 à 768 px, dans les deux moteurs actuels. Les contrôles mobiles utilisent des fenêtres de navigateur redimensionnées. La webcam physique et un téléphone physique restent à vérifier en soutenance.

## 10. Sécurité

| Point de la grille | Vérification |
| --- | --- |
| Stockage des mots de passe | Requête de contrôle dans MariaDB. Les quatre premiers comptes de test contenaient tous un sel et une empreinte scrypt au format attendu. Aucune valeur n’a été affichée. |
| Affichage des commentaires | Un commentaire contenant des chevrons a été affiché comme texte. Le rendu échappe les caractères HTML avant insertion. |
| Requêtes SQL | La connexion recherche le compte par requête préparée avec paramètres liés. Le serveur vérifie ensuite le mot de passe par dérivation scrypt et comparaison de l’empreinte. Un mot de passe incorrect a été refusé. |
| Dépendances de production | L’audit npm du fichier de verrouillage a signalé zéro vulnérabilité connue au moment du contrôle. |

## 11. Bonus

L’édition présente un aperçu en direct des stickers et du filtre. La publication, les likes et les commentaires utilisent des échanges asynchrones. Le studio permet de télécharger le PNG et la galerie construit des liens de partage pour Facebook et WhatsApp. Le test a vérifié la destination de ces liens. La publication sur un compte social externe et le partage natif vers Instagram n’ont pas été exercés.

**Estimation indicative si le correcteur valide tout le tronc commun : 3/5.** L’aperçu en direct de plusieurs couches, le rendu des filtres et les échanges asynchrones ont un effet observable. Le téléchargement et les liens de partage complètent ces fonctions. La grille réserve la note finale au pair évaluateur.
