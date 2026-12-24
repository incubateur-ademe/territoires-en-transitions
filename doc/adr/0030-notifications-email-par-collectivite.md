# 30. Désactiver les notifications par email d'une collectivité

Date du 23 décembre 2026

## Statut

Proposé

## Contexte

Des partenaires et des agents de l'ADEME essaient l'application sur trois
collectivités de démonstration. Une affectation de pilote pendant un essai peut
envoyer un vrai email à une personne qui travaille aussi sur d'autres collectivités.
Le réglage individuel de cette personne s'applique à toutes ses collectivités.

Le [système de notifications](0014-notifications-email.md) prépare le contenu
au moment de l'envoi. Un même email peut regrouper des fiches de plusieurs
collectivités. Ignorer le message entier ferait perdre des affectations réelles.

## Décision

Le support active le mode super-admin et ouvre
[Administration > Modifier la collectivité](../../apps/app/src/app/pages/Support/AjouterCollectivite/modifier-collectivite.page.tsx)
sur chaque collectivité concernée. L'interrupteur "Envoyer les notifications par
email pour cette collectivité" enregistre immédiatement le choix pour tous
les destinataires, quel que soit le type de la collectivité.

Comme pour l'affichage des référentiels, la mutation
`collectivites.preferences.update` exige le mode super-admin. Le
[repository](../../apps/backend/src/collectivites/collectivite-preferences/collectivite-preferences.repository.ts)
verrouille la ligne avant de fusionner les préférences pour conserver les modifications
concurrentes des référentiels et des notifications.

Seule la valeur `false` de `collectivite.preferences.notifications.emailEnabled`
suspend les notifications déclenchées par cette collectivité. Le réglage reste
en vigueur si elle change de type. En l'absence de cette clé ou si elle vaut
`true`, les règles habituelles s'appliquent, y compris les préférences du
destinataire.

| Événement | Collectivité qui détermine l'envoi |
| --- | --- |
| Affectation à une action ou sous-action | Celle de chaque fiche |
| Transmission, avis, clôture ou publication d'un PCAET | La déposante, y compris pour un email aux instructeurs ou au support |
| Fin d'import de plan ou de génération de rapport, en succès ou en échec | Celle du plan |

Les invitations et l'authentification restent nécessaires pour accéder à la
démo. Les messages du formulaire de contact sont des envois explicites.
Les alertes de fichiers infectés restent indispensables à la sécurité.
Ces envois restent actifs.

[NotificationsService](../../apps/backend/src/utils/notifications/notifications.service.ts)
vérifie la préférence avant la mise en file. Pour les messages d'une seule
collectivité, il la relit après le rendu de chaque email, juste avant l'appel
SMTP. Un contrôle vaut pour cet envoi uniquement. Une erreur de lecture
empêche l'envoi et suit la politique de réessai de la file.
Le générateur détermine l'origine à partir des données de l'événement, y compris
pour les messages déjà en attente. Un message devenu inutile est supprimé de la
file sans tentative d'envoi.

La transmission d'un PCAET exclut déjà les dossiers de test des envois aux
services instructeurs et au support, même quand les emails sont activés.
L'alerte au support part directement après la transaction. Elle vérifie à
nouveau le type et la préférence de la déposante après le rendu, juste avant
l'envoi.

Pour les pilotes, on écarte les fiches concernées avant le regroupement pour
éviter de repousser un envoi attendu. On filtre à nouveau lors de la préparation
du contenu. Si une seule fiche reste après ce filtrage, le mail omet le nom de
l'auteur de l'affectation, car la file conserve un seul auteur pour tout le groupe.

Une affectation peut arriver pendant que le worker annule un groupe de fiches
dont les notifications sont désactivées. Le regroupement verrouille la ligne
jusqu'à la fin de la transaction.
Le worker ne la supprime que si elle est encore en attente et que son contenu
est inchangé. La nouvelle affectation reste ainsi en file dans les deux ordres
d'exécution.

## Alternatives écartées

- Désactiver seulement les affectations laisserait partir les autres notifications
  déclenchées par les essais.
- Filtrer toutes les collectivités de type `test` empêcherait de vérifier les
  notifications sur d'autres environnements de test.
- Réserver ce réglage aux collectivités de test lierait le choix des envois au
  type administratif de la collectivité. Un changement de type pourrait alors
  réactiver les notifications sans intervention du support.
- Une liste d'identifiants dans le backend ou sa configuration obligerait à
  exposer séparément cette information à l'application. Les préférences sont
  déjà disponibles des deux côtés.
- Une migration Sqitch avec les identifiants de production rejouerait le ciblage
  dans chaque base. Un même identifiant peut désigner des collectivités différentes
  selon l'environnement. En outre, une vérification qui impose `false` échouerait
  après une réactivation volontaire.
- Un script manuel exigerait un accès à la base pour chaque changement.
  Le support dispose déjà des droits nécessaires dans l'application.

## Conséquences

Le [déploiement](0025-migrations-au-demarrage-du-backend.md) seul conserve les
envois existants. L'équipe applique le réglage une fois les anciennes instances
remplacées, car elles peuvent encore envoyer des emails ou retirer la nouvelle
clé lors d'une écriture des préférences. La désactivation conserve les autres
préférences. Réactiver l'interrupteur autorise les envois futurs
sans rejouer les messages supprimés.

Sur un dossier PCAET en cours, la désactivation coupe aussi les notifications
aux services instructeurs et au support. Les saisines et les échéances restent
inchangées. L'interface signale cette portée à côté de l'interrupteur.

Sur ces collectivités, l'utilisateur retrouve le résultat d'un import dans
l'historique. Pour les [rapports PowerPoint](0015-generation-pptx.md),
l'application suit la génération et télécharge le fichier sur la page du plan.
Il faut laisser cette page ouverte pour recevoir le fichier automatiquement.
