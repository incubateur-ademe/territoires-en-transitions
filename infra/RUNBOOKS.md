# Runbooks `infra/`

Procédures ponctuelles, sorties du [README](README.md) pour qu'il reste lisible.

- [Restauration complète de la base et bascule](#restauration-complète-de-la-base-et-bascule)
- [Retrait du bucket Électrification](#retrait-du-bucket-électrification)
- [Lock Terraform fantôme](#lock-terraform-fantôme)

## Restauration complète de la base et bascule

`data_layer/backup/restore.sh` ne convient pas pour passer de Supabase Cloud à la RDB
Scaleway : il restaure les données seules dans un schéma posé par Sqitch (ADR 0016), et le
rejeu de toutes les migrations bute sur des extensions absentes de Scaleway ; il ne reprend
qu'`auth.users` (tout le monde serait déconnecté) ; et il anonymise. On restaure donc le dump
**complet** (schéma + données, schéma `sqitch` compris : les déploiements suivants repartent
de là) avec [`scripts/restore-db.sh`](scripts/restore-db.sh) :

- les schémas internes de Supabase (`net`, `vault`, `graphql`, `realtime`…), les
  publications, event triggers et extensions indisponibles sont écartés, ainsi que `cron` :
  les jobs `pg_cron`, dépréciés, ne sont pas repris ;
- `auth` est restauré en `supabase_auth_admin` (GoTrue reste propriétaire de son schéma), le
  reste en `tet_admin`, dans l'ordre qu'imposent les FK vers `auth.users` ;
- `extensions` est ajouté au `search_path` des rôles, comme sur Supabase ;
- en preprod : `clean_data.sql`, plus la purge des sessions, refresh tokens et facteurs MFA, et
  de la configuration des webhooks (`webhooks.webhook_configuration`, URL des partenaires de prod).

La cible est lue dans les outputs de `infra/nonprod` (`restore-preprod-db`) ou de `infra/prod`
(`restore-prod-db`).

### Répétition sur preprod

Prérequis : VPN des opérateurs monté (`wg-quick up tet`, la base n'a pas d'endpoint public), `psql` et
`pg_restore` 15+, `rclone`.

```sh
source infra/scripts/tf-env.sh && source infra/scripts/coolify-env.sh

# 1. Arrêter supabase-api, backend et tools preprod dans Coolify : le script
#    refuse de tourner tant que GoTrue ou Storage sont connectés. tools ne le
#    bloque pas, mais pendant pg_restore il lirait la configuration des webhooks
#    de la prod (vidée seulement après) et posterait chez les partenaires.

# 2. Télécharger le dernier backup de prod (données personnelles : hors du repo,
#    à supprimer après usage). Au-delà de 14 jours : weekly/ ou monthly/.
mkdir -p ~/tet-dumps && chmod 700 ~/tet-dumps
node_modules/.bin/dotenvx run -q --env-keys-file=.env.keys -f .env -- bash -c '
  AWS_ACCESS_KEY_ID="$BACKUP_AWS_ACCESS_KEY_ID" AWS_SECRET_ACCESS_KEY="$BACKUP_AWS_SECRET_ACCESS_KEY" \
  aws s3 cp "s3://$BACKUP_BUCKET/daily/backup-AAAA-MM-JJ.dump" ~/tet-dumps/ \
    --endpoint-url "$BACKUP_ENDPOINT_URL" --region "$BACKUP_REGION"'

# 3. Relire le tri du sommaire : ce qui est écarté, et les triggers sur auth.
make -C infra/nonprod restore-preprod-db d=$HOME/tet-dumps/backup-AAAA-MM-JJ.dump list=true

# 4. Restaurer (≈ remplace toute la base preprod). Hash bcrypt entre quotes simples.
RESTORE_ENCRYPTED_PASSWORD='$2a$10$…' \
  make -C infra/nonprod restore-preprod-db d=$HOME/tet-dumps/backup-AAAA-MM-JJ.dump
```

Le script refuse de continuer si le dump vient d'un GoTrue ou d'un Storage plus récent que
l'image déployée (`auth.schema_migrations`, `storage.migrations`). Il s'arrête en échec s'il
a rencontré des erreurs : le journal, indiqué en fin de sortie, les liste
(`grep -n 'error:'`). Les données de `client_scores`, `pre_audit_scores` et
`post_audit_scores`, et celles des vues matérialisées que supprime
`evaluation/drop_client_scores_dependances`, ne sont pas reprises : leurs définitions si
(`_skip_data`). Une entrée du sommaire à écarter en plus : `EXCLUDE_REGEX='…'`. Rejouable :
chaque passage repart de zéro.

5. **Démarrer supabase-api** : GoTrue applique ses migrations au-delà de celles du dump,
   Storage les siennes. Puis `make -C infra/nonprod bootstrap-storage-sql` (propriété et
   droits des tables que Storage vient de créer).

6. **Fichiers** : Storage API range un objet sous `<tenant>/<bucket>/<name>/<version>`
   (tenant `tet-preprod`), l'endpoint S3 de Supabase l'expose sous `<bucket>/<name>`. Copie
   objet par objet à partir de `storage.objects`, avec deux remotes rclone : `supa` (endpoint
   S3 du projet Supabase prod, clés « S3 access keys » du dashboard) et `scw`
   (`tet-preprod-storage`, clés du secret `supabase-storage-s3-*`) :

   ```sh
   psql "…tet_admin@<pg_private_endpoint_ip>…" -AtF $'\t' -c \
     "select bucket_id, name, coalesce(version, '') from storage.objects" > objects.tsv
   while IFS=$'\t' read -r b n v; do
     printf 'supa:%s/%s\0scw:tet-preprod-storage/tet-preprod/%s/%s%s\0' \
       "$b" "$n" "$b" "$n" "${v:+/$v}"
   done < objects.tsv | xargs -0 -n2 -P16 rclone copyto
   ```

7. **Redéployer le backend et tools** (la configuration des webhooks est vide : tools ne
   poste plus rien), puis vérifier : `/auth/v1/health`, `/storage/v1/status`, login
   avec le mot de passe de `RESTORE_ENCRYPTED_PASSWORD`, téléchargement d'une preuve,
   export d'un indicateur, chaîne JWT (étape 8 du plan
   `doc/plans/2026-09-25-001-…`). Noter la durée totale : c'est le RTO de la bascule.

**Point à vérifier — droits** : le dump est pris en `--no-acl`. Le backend, propriétaire de
tout, n'en souffre pas ; une politique RLS de `storage.objects` qui lit une table applicative
sans `security definer` échouerait pour `authenticated`. C'est ce que vérifie le
téléchargement d'une preuve à l'étape 7.

### Bascule de production

Même chemin, avec trois différences : un dump **frais** pris une fois l'application en
lecture seule (`data_layer/backup/backup.sh`, pas celui de la nuit), **aucune**
anonymisation (les sessions et refresh tokens restent valides grâce au même `JWT_SECRET`), et
une cible lue dans `infra/prod` :

```sh
make -C infra/prod restore-prod-db d=$HOME/tet-dumps/backup-AAAA-MM-JJ.dump list=true
make -C infra/prod restore-prod-db d=$HOME/tet-dumps/backup-AAAA-MM-JJ.dump
```

Garde-fou : le script refuse de tourner si la RDB prod a une connexion
(`auth.users.last_sign_in_at`) postérieure à la date du dump, c'est-à-dire si elle est déjà
en service. Les répétitions sur la RDB prod avant la bascule passent. Séquence complète (TTL
DNS, fenêtre de maintenance, garde de Supabase Cloud en lecture seule pendant 14 jours,
rollback) : section « Stratégie de bascule » de
`doc/plans/2026-05-15-001-migration-infra-supabase-koyeb-vers-scaleway-coolify.md`.

**Fichiers en deux passes.** La copie complète de l'étape 6 a pris 2 h 45 pour 273 Go
(répétition preprod du 2026-10-23) : trop long pour la fenêtre de maintenance.

1. **Quelques jours avant**, application en ligne : passe complète, en lisant
   `storage.objects` sur la base Supabase prod. Noter l'instant `T` du `select`.
2. **Pendant la fenêtre**, une fois le dump frais restauré : la même boucle, en ne listant
   que les objets touchés depuis `T`. `updated_at` couvre les créations comme les
   ré-uploads, qui donnent une nouvelle `version` donc une nouvelle clé :

   ```sql
   select bucket_id, name, coalesce(version, '') from storage.objects
   where updated_at > timestamptz '<T>' - interval '1 hour'
   ```

   La marge d'une heure couvre les objets dont la transaction a commencé avant `T` et a été
   validée après le `select` de la passe 1 : `updated_at` vaut `now()`, le début de la
   transaction, et ces objets échapperaient sinon aux deux passes. `copyto` saute les
   objets déjà identiques, la marge ne coûte presque rien.

Les objets supprimés entre-temps restent dans le bucket Scaleway, orphelins et sans
conséquence. Ils faussent aussi le contrôle final : `rclone size` doit compter **au moins**
autant d'objets que `select count(*) from storage.objects`. Sinon, relancer la boucle de
la passe 2 (`copyto` saute les objets déjà identiques).

## Retrait du bucket Électrification

Après le déploiement de [#6207](https://github.com/incubateur-ademe/territoires-en-transitions/pull/6207)
sur le backend et les workers, traiter la préprod puis la prod **avant la reprise
des exports anonymisés et des resets**. Une restauration recopie les métadonnées
Storage, y compris les identités des opérateurs, sans les fichiers.

1. Une fois les deux jeux publiés dans PostgreSQL, suspendre les publications et vérifier les
   [exports du catalogue et des lauréats](../doc/development/publish-electrification-data.md#administration-et-restauration-par-cli)
   de la cible. Attendre la fin des imports et faire valider l'abandon des
   anciennes versions de recette. Leur suppression est irréversible.
2. Dans le terminal du conteneur **backend** de la cible, depuis `/app`, lancer
   l'inventaire ci-dessous avec `preprod` ou `prod`. Les clés restent dans le conteneur.
3. Si le bucket est absent, passer aux contrôles ci-dessous. Sinon, vérifier que
   l'inventaire ne contient que les fichiers attendus dans `catalogue/` et
   `laureats/`. Après validation, relancer le même bloc en ajoutant
   la confirmation affichée après le nom de l'environnement, avant `<<'JS'`.
   Une modification des chemins ou versions invalide cette confirmation.

```sh
node --input-type=module - preprod <<'JS'
import { createHash } from 'node:crypto';
import pg from 'pg';
import { createClient } from '@supabase/supabase-js';
import { buildDatabaseSsl } from './dist/utils/database/build-database-ssl.js';

const [target, confirmation] = process.argv.slice(2);
const { ENV_NAME, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_DATABASE_URL: url,
  SUPABASE_DATABASE_SSL_ROOT_CERT: ca } = process.env;
const bucket = 'plans-electrification-data';
const host = target === 'prod' ? 'supabase-api' : 'supabase-api.preprod';
if (!['preprod', 'prod'].includes(target) || ENV_NAME !== target ||
    SUPABASE_URL !== `https://${host}.territoiresentransitions.fr` || !url || !ca)
  throw Error('Vérifier la cible et la configuration du backend');

const db = new pg.Client({ connectionString: url, ssl: buildDatabaseSsl({ url, ca }) });
await db.connect();
try {
  const { rows: [state] } = await db.query(`
    SELECT EXISTS (SELECT FROM storage.buckets WHERE id = $1) AS present,
      EXISTS (SELECT FROM storage.buckets WHERE id = $1 AND name = $1 AND public IS FALSE)
      AND NOT EXISTS (SELECT FROM public.collectivite_bucket WHERE bucket_id = $1)
      AND EXISTS (SELECT FROM public.plan_programme_catalogue WHERE reference_programme = 'electrification' AND active)
      AND EXISTS (SELECT FROM public.plan_programme_liste_laureats WHERE reference_programme = 'electrification' AND active)
      AND NOT EXISTS (SELECT FROM public.ai_plan_import_job WHERE options->>'profile' = 'annexe-3-electrification'
                      AND status IN ('pending', 'running', 'awaiting_answer')) AS ready`, [bucket]);
  const { rows } = await db.query(
    'SELECT name, version FROM storage.objects WHERE bucket_id = $1 ORDER BY name', [bucket]);
  const expected = /^(catalogue|laureats)\/(active|versions\/[a-f0-9]{64})\.json$/;
  if (!state.present && !rows.length) {
    console.log(target, bucket, 'absent de Storage');
  } else {
    if (!state.ready || rows.some(({ name }) => !expected.test(name)))
      throw Error('Vérifier le bucket privé, les publications, les imports et les chemins');
    const hash = createHash('sha256').update(JSON.stringify([target, bucket, rows])).digest('hex');
    const token = `supprimer-${target}-${hash}`;
    console.log(target, bucket, rows.length, 'objets');
    console.table(rows);
    if (!confirmation) {
      console.log('Inventaire seul. Confirmation pour la suppression', token);
    } else {
      if (confirmation !== token) throw Error('Confirmation incorrecte ou inventaire modifié');
      const { storage } = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
      for (let i = 0; i < rows.length; i += 1000) {
        const names = rows.slice(i, i + 1000).map(row => row.name);
        const { data, error } = await storage.from(bucket).remove(names);
        if (error || data.length !== names.length) throw Error("Suppression incomplète, refaire l'inventaire");
      }
      if ((await storage.deleteBucket(bucket)).error) throw Error('Retrait du bucket à vérifier');
    }
  }
} finally {
  await db.end();
}
JS
```

En cas d'erreur, reprendre à l'inventaire. Pour les objets référencés, utiliser
l'[API Storage](https://supabase.com/docs/guides/storage/management/delete-objects)
comme ci-dessus. Ne jamais modifier les tables `storage` en SQL ni vider le
bucket Scaleway partagé.

Relancer l'inventaire sans confirmation et vérifier le message `absent de Storage`.
Un reset de préprod a pu laisser des fichiers sans métadonnées. Dans la console
Scaleway, contrôler aussi le préfixe de la cible.

| Environnement | Bucket Scaleway | Préfixe à vérifier |
| --- | --- | --- |
| Préprod | `tet-preprod-storage` | `tet-preprod/plans-electrification-data/` |
| Prod | `tet-prod-storage` | `tet-prod/plans-electrification-data/` |

Si des fichiers subsistent, faire confirmer par l'équipe infra qu'il s'agit
de versions orphelines de ces deux jeux avant de les supprimer individuellement.
Une fois les deux préfixes vides, relancer l'export depuis un nouveau dump de
prod, puis les resets à partir de cet export.

## Montée de version de Storage API

`DB_INSTALL_ROLES=false` : une nouvelle table du schéma `storage` reçoit les droits des
rôles de requête (privilèges par défaut), mais pas la politique RLS « service_role voit
tout ». La clé service_role n'y verrait aucune ligne. Après le redéploiement de supabase-api,
rejouer `003-bootstrap-storage.sql`, idempotent, d'abord en preprod :

```sh
make -C infra/nonprod bootstrap-storage-sql   # VPN monté
```

puis en prod, par un tunnel SSH vers la RDB (clé du serveur comme dans « Rencontres : après
le premier apply ») :

```sh
wg-quick up tet
KEY="$(mktemp)"
scw secret version access-by-path project-id=<projet tet-prod> \
  secret-name="$(terraform -chdir=infra/prod output -raw server_ssh_key_secret_name)" \
  secret-path=/ revision=latest -o json | jq -r '.data' | base64 -d > "$KEY"
PG="$(terraform -chdir=infra/prod output -raw pg_private_endpoint_ip):$(terraform -chdir=infra/prod output -raw pg_private_endpoint_port)"
ssh -fN -o ExitOnForwardFailure=yes -L 15432:"$PG" -i "$KEY" \
  root@$(terraform -chdir=infra/prod output -raw server_ssh_host)

PGPASSWORD="$(terraform -chdir=infra/prod output -raw pg_admin_password)" PGSSLMODE=require \
  psql -h localhost -p 15432 -U "$(terraform -chdir=infra/prod output -raw pg_admin_user)" \
  -d "$(terraform -chdir=infra/prod output -raw pg_database_name)" \
  -f infra/nonprod/supabase-api/sql/003-bootstrap-storage.sql
pkill -f '15432:'; rm -f "$KEY"
```

## Rencontres : après le premier apply

L'isolation du rôle `rencontres` repose sur le privilège `none` de RDB
([`prod/rencontres.tf`](prod/rencontres.tf)). Contrôlé le 2026-11-16, après le premier
`terraform apply` de `infra/prod`, puis le 2026-12-14 après la restauration de la bascule :
les deux points passent. À refaire si l'instance ou le
rôle est recréé, **avant** de basculer `DATABASE_URL` :

```sh
# 1. Le plan doit être vide (permission ignorée : Scaleway la relit « custom »
#    après une restauration). Une erreur « couldn't retrieve privileges » sur
#    scaleway_rdb_privilege.rencontres_tet : terraform state rm, puis apply, qui la
#    recrée en reposant « none ». Si l'erreur revient, refaire le state rm et
#    retirer aussi le bloc de prod/rencontres.tf. Juger ensuite sur le point 2,
#    seul témoin de l'isolation.
terraform -chdir=infra/prod plan

# 2. Le rôle rencontres ne doit pas pouvoir ouvrir la base de TET. L'instance n'a
#    pas d'endpoint public et le VPN ne relaie pas le VPC de
#    prod : tunnel SSH par le serveur de prod, VPN monté (cf. README, « Accès aux
#    serveurs (VPN) »). Sa clé est dans le projet tet-prod.
wg-quick up tet
KEY="$(mktemp)" # 600 dès la création : clé root du serveur de prod
scw secret version access-by-path project-id=<projet tet-prod> \
  secret-name="$(terraform -chdir=infra/prod output -raw server_ssh_key_secret_name)" \
  secret-path=/ revision=latest -o json | jq -r '.data' | base64 -d > "$KEY"
PG="$(terraform -chdir=infra/prod output -raw rencontres_database_url | sed -E 's|.*@([^/]+)/.*|\1|')"
# ExitOnForwardFailure : si un ancien tunnel tient déjà le port, échouer plutôt que
# tester l'ancienne instance.
ssh -fN -o ExitOnForwardFailure=yes -L 15432:"$PG" -i "$KEY" \
  root@$(terraform -chdir=infra/prod output -raw server_ssh_host)

export PGPASSWORD="$(terraform -chdir=infra/prod output -raw rencontres_db_password)" PGSSLMODE=require
for db in rencontres tet; do
  echo "== $db"
  psql -h localhost -p 15432 -U rencontres -d "$db" -Atc 'select current_user, current_database()'
done
# Attendu : « rencontres|rencontres » (témoin : mot de passe et réseau fonctionnent),
# puis un refus sur tet. Fermer le tunnel et effacer clé et mot de passe :
pkill -f '15432:'; rm -f "$KEY"; unset PGPASSWORD
```

Si la connexion passe, ne pas basculer : le rôle peut appeler toute fonction de `tet`
exécutable par `PUBLIC`. Tenter `REVOKE CONNECT ON DATABASE tet FROM PUBLIC` avec
`tet_admin`, après avoir vérifié que les rôles de TET ont leur propre `CONNECT`. `tet_admin`
n'est pas superuser et l'ordre peut être refusé : il reste alors une instance dédiée à
rencontres.

## Lock Terraform fantôme

Un apply interrompu brutalement peut laisser son `.tflock` dans le bucket de state :

```sh
# Identifier le fichier de lock (adapter le préfixe au stack concerné)
aws s3 ls --endpoint-url https://s3.fr-par.scw.cloud s3://tet-tfstate/platform/
# Le supprimer après avoir vérifié qu'aucun apply n'est en cours
aws s3 rm --endpoint-url https://s3.fr-par.scw.cloud s3://tet-tfstate/platform/terraform.tfstate.tflock
```
