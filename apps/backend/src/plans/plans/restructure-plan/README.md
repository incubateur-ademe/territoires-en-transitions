# Restructuration des plans repris de Territoires & Climat

La reprise de Territoires & Climat (T&C) a créé des plans d'action dont toutes les fiches sont à la racine. Ce
dossier relit le document « programme d'actions » de la démarche liée au plan, range les fiches dans les axes
du document, remplit leurs champs vides, pose leurs secteurs et ajoute leur numéro devant le titre. Seuls les
plans `axe.source = 'reprise_tec'` sont traités ; aucune fiche n'est créée.

## Deux temps

1. **Proposer** (appel au modèle) : le résultat est enregistré dans `plan_restructuration.proposition`, rien n'est
   écrit dans le plan. C'est un job de la file `plan_restructuration_proposal`.
2. **Appliquer** (aucun appel au modèle) : la proposition est écrite dans le plan, dans une transaction. Un plan
   modifié depuis l'import n'est jamais écrit. Une application s'annule tant que personne n'a modifié le plan
   depuis (`revert`).

Avec `autoApply: true`, le job applique lui-même la proposition ; sans, une personne relit puis lance `applyProposed`.

## Statuts

| Statut | Sens |
| --- | --- |
| `en_file` | job en attente ou en cours |
| `proposee` | proposition enregistrée, à relire |
| `a_relire` | proposition enregistrée mais sous le seuil de couverture : elle ne s'applique pas, relancer `enqueue` ou la traiter à part |
| `appliquee` | écrite dans le plan |
| `ecartee` | rien à écrire (voir le motif) |
| `echec` | erreur pendant le job ou l'application (voir `erreur`) |
| `annulee` | application annulée |

Motifs : `plan_touche` (plan modifié depuis l'import), `sans_demarche`, `sans_document` (aucun programme d'actions
déposé), `format_non_lu`, `document_trop_gros`, `lecture_impossible`, `erreur_modele`, `seuil_non_atteint`
(trop peu de fiches rapprochées du document).

Les plans `echec`, `ecartee`, `a_relire` et `annulee` repartent en file sur un nouvel `enqueue` ; les autres
restent figés.

## Appels

Ils sont réservés au service role. La clé reste dans l'environnement, ne jamais l'afficher ni la coller.
Base : `https://api.territoiresentransitions.fr` (en local, l'URL du backend local, par exemple
`http://localhost:8080`). Le chemin complet est `plans.plans.restructurePlan.<procédure>` : `plans` deux fois,
celui du routeur principal puis celui du routeur des plans.

```bash
export BACKEND_URL=https://api.territoiresentransitions.fr
B="$BACKEND_URL/trpc/plans.plans.restructurePlan"
AUTH="Authorization: Bearer $SUPABASE_SERVICE_ROLE_KEY"

# 1. Mettre un lot en file (proposition seulement). limit : 10 par défaut, 100 au plus.
#    Sans planIds : les plans repris sans ligne, par identifiant croissant.
curl -X POST "$B.enqueue" -H "$AUTH" -H 'Content-Type: application/json' \
  -d '{"limit": 10}'
#  → {"enqueued":[…],"skipped":[…]} ; avec "planIds":[…], les plans qui ne sont pas des plans repris
#    rattachés à une démarche, ou dont la ligne est figée, ressortent dans skipped.

# 2. Lister les lignes (sans proposition ni état d'avant) ; "status" est facultatif.
curl -G "$B.list" -H "$AUTH" --data-urlencode 'input={"status":"proposee"}'

# 3. Appliquer les propositions, un plan à la fois. Sans planIds : les lignes `proposee`, limit au plus.
curl -X POST "$B.applyProposed" -H "$AUTH" -H 'Content-Type: application/json' \
  -d '{"limit": 10}'
#  → {"appliquees":[…],"ecartees":[…],"skipped":[…],"echecs":[{"planId":…,"error":"…"}]}
#    skipped : plan sans proposition à appliquer ; echecs : toute autre erreur (journalisée côté backend).

# 4. Annuler une application.
curl -X POST "$B.revert" -H "$AUTH" -H 'Content-Type: application/json' \
  -d '{"planId": 123}'
#  → 400 si rien n'est appliqué, 409 si le plan a été modifié depuis, 404 si le plan n'a pas de ligne.
```

La procédure d'application s'appelle `applyProposed` et non `apply` : tRPC réserve ce nom.

Premier lot conseillé : `enqueue` avec `{"limit": 10}` sans `autoApply`, lire les propositions
(`proposition` dans la table, par `make db-shell` en local), puis `applyProposed` sur ceux qui conviennent
(`{"planIds": [...]}`).

## Démarches restructurées

```sql
select demarche_id from plan_restructuration where status = 'appliquee';
```

## Appel au modèle : à la main, par un humain

Proposer appelle un modèle de langage payant. Un appel réel se lance à la main, par une personne, jamais depuis
un agent, un test ou un planificateur. Le modèle doit être Albert : le backend qui exécute le job est lancé avec
`LLM_PROVIDER=albert`. Les tests automatisés gardent un faux modèle.
