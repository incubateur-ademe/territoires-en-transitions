import { Injectable } from '@nestjs/common';
import { demarchePiloteTable } from '@tet/backend/demarches/shared/models/demarche-pilote.table';
import { demarcheTable } from '@tet/backend/demarches/shared/models/demarche.table';
import { indicateurDefinitionTable } from '@tet/backend/indicateurs/indicateur/indicateur-definition.table';
import { indicateurPiloteTable } from '@tet/backend/indicateurs/shared/models/indicateur-pilote.table';
import { ficheActionSharingTable } from '@tet/backend/plans/fiches/share-fiches/fiche-action-sharing.table';
import { axeTable } from '@tet/backend/plans/fiches/shared/models/axe.table';
import { ficheActionPiloteTable } from '@tet/backend/plans/fiches/shared/models/fiche-action-pilote.table';
import { ficheActionReferentTable } from '@tet/backend/plans/fiches/shared/models/fiche-action-referent.table';
import { ficheActionTable } from '@tet/backend/plans/fiches/shared/models/fiche-action.table';
import { planPiloteTable } from '@tet/backend/plans/fiches/shared/models/plan-pilote.table';
import { planReferentTable } from '@tet/backend/plans/fiches/shared/models/plan-referent.table';
import { actionDefinitionTable } from '@tet/backend/referentiels/models/action-definition.table';
import { actionPiloteTable } from '@tet/backend/referentiels/models/action-pilote.table';
import { utilisateurCollectiviteAccessTable as membres } from '@tet/backend/users/authorizations/utilisateur-collectivite-access.table';
import { createdByNom, dcpTable } from '@tet/backend/users/models/dcp.table';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { Transaction } from '@tet/backend/utils/database/transaction.utils';
import {
  and,
  eq,
  exists,
  inArray,
  isNull,
  notExists,
  or,
  sql,
} from 'drizzle-orm';
import { AnyPgColumn, PgTable } from 'drizzle-orm/pg-core';
import { invitationTable } from '../../membres/invitation.table';
import { invitationPersonneTagTable } from '../../membres/mutate-invitations/invitation-personne-tag.table';
import { personneTagTable as tags } from './personne-tag.table';
import { ListRattachementsInput, Source, Target } from './rattachements.input';

function relation<T extends PersonneTable, K extends keyof T & string>(
  table: T,
  key: K
) {
  return { table, key, column: table[key] };
}

const fiche = {
  resource: ficheActionTable,
  id: ficheActionTable.id,
  titre: ficheActionTable.titre,
  collectiviteId: ficheActionTable.collectiviteId,
};
const plan = {
  resource: axeTable,
  id: axeTable.id,
  titre: axeTable.nom,
  collectiviteId: axeTable.collectiviteId,
};

export const transferredTables = [
  {
    type: 'fichePilote',
    ...relation(ficheActionPiloteTable, 'ficheId'),
    ...fiche,
  },
  {
    type: 'ficheReferent',
    ...relation(ficheActionReferentTable, 'ficheId'),
    ...fiche,
  },
  {
    type: 'indicateur',
    ...relation(indicateurPiloteTable, 'indicateurId'),
    resource: indicateurDefinitionTable,
    id: indicateurDefinitionTable.id,
    titre: indicateurDefinitionTable.titre,
    collectiviteId: indicateurPiloteTable.collectiviteId,
  },
  {
    type: 'mesure',
    ...relation(actionPiloteTable, 'actionId'),
    resource: actionDefinitionTable,
    id: actionDefinitionTable.actionId,
    titre: actionDefinitionTable.nom,
    collectiviteId: actionPiloteTable.collectiviteId,
  },
  {
    type: 'demarche',
    ...relation(demarchePiloteTable, 'demarcheId'),
    resource: demarcheTable,
    id: demarcheTable.id,
    titre: demarcheTable.titre,
    collectiviteId: demarcheTable.collectiviteId,
  },
  { type: 'planPilote', ...relation(planPiloteTable, 'planId'), ...plan },
  { type: 'planReferent', ...relation(planReferentTable, 'planId'), ...plan },
] as const;

type PersonneTable = PgTable & { tagId: AnyPgColumn; userId: AnyPgColumn };
const matchesSource = (table: PersonneTable, source: Source) =>
  'tagIds' in source
    ? inArray(table.tagId, source.tagIds)
    : eq(table.userId, source.userId);

function inCollectivite(
  db: DatabaseService['db'] | Transaction,
  relation: (typeof transferredTables)[number],
  collectiviteId: number
) {
  const owned = eq(relation.collectiviteId, collectiviteId);
  if (relation.key !== 'ficheId') return owned;
  return or(
    owned,
    exists(
      db
        .select({ id: ficheActionSharingTable.ficheId })
        .from(ficheActionSharingTable)
        .where(
          and(
            eq(ficheActionSharingTable.ficheId, ficheActionTable.id),
            eq(ficheActionSharingTable.collectiviteId, collectiviteId)
          )
        )
    )
  );
}

export async function lockPersonneTags(
  tx: Transaction,
  collectiviteId: number,
  tagIds: number[]
) {
  return tx
    .select({ id: tags.id, nom: tags.nom })
    .from(tags)
    .where(
      and(eq(tags.collectiviteId, collectiviteId), inArray(tags.id, tagIds))
    )
    .orderBy(tags.id)
    .for('update');
}

export const noPendingInvitation = (db: DatabaseService['db'] | Transaction) =>
  notExists(
    db
      .select({ id: invitationTable.id })
      .from(invitationPersonneTagTable)
      .innerJoin(
        invitationTable,
        eq(invitationTable.id, invitationPersonneTagTable.invitationId)
      )
      .where(
        and(
          eq(invitationPersonneTagTable.tagId, tags.id),
          eq(invitationPersonneTagTable.tagNom, tags.nom),
          eq(invitationTable.collectiviteId, tags.collectiviteId),
          eq(invitationTable.pending, true),
          eq(invitationTable.active, true)
        )
      )
  );

// Une suppression en cascade ne doit jamais effacer un rattachement absent de l'aperçu.
export const isUnused = (db: DatabaseService['db'] | Transaction) =>
  and(
    ...transferredTables.map(({ table }) =>
      notExists(
        db
          .select({ tagId: table.tagId })
          .from(table)
          .where(eq(table.tagId, tags.id))
      )
    )
  );

@Injectable()
export class RattachementsRepository {
  constructor(private readonly database: DatabaseService) {}

  listAnciensMembres(collectiviteId: number, tx?: Transaction) {
    const db = tx ?? this.database.db;
    return db
      .select({ userId: membres.userId, nom: createdByNom })
      .from(membres)
      .innerJoin(dcpTable, eq(dcpTable.id, membres.userId))
      .where(
        and(
          eq(membres.collectiviteId, collectiviteId),
          eq(membres.isActive, false),
          or(
            ...transferredTables.map((relation) =>
              exists(
                db
                  .select({ userId: relation.table.userId })
                  .from(relation.table)
                  .innerJoin(
                    relation.resource,
                    eq(relation.column, relation.id)
                  )
                  .where(
                    and(
                      eq(relation.table.userId, membres.userId),
                      inCollectivite(db, relation, collectiviteId)
                    )
                  )
              )
            )
          )
        )
      )
      .orderBy(createdByNom);
  }

  async findPersonnes(
    collectiviteId: number,
    tagIds: number[],
    userIds: string[],
    tx?: Transaction
  ) {
    const db = tx ?? this.database.db;
    // En READ COMMITTED, une requête distincte voit l'invitation validée pendant l'attente du verrou.
    if (tx && tagIds.length) await lockPersonneTags(tx, collectiviteId, tagIds);
    const tagQuery = db
      .select({
        id: tags.id,
        available: sql<boolean>`${noPendingInvitation(db)}`,
      })
      .from(tags)
      .where(
        and(eq(tags.collectiviteId, collectiviteId), inArray(tags.id, tagIds))
      )
      .orderBy(tags.id);
    const userQuery = db
      .select({ id: membres.userId, active: membres.isActive })
      .from(membres)
      .where(
        and(
          eq(membres.collectiviteId, collectiviteId),
          inArray(membres.userId, userIds)
        )
      );
    const foundTags = tagIds.length ? await tagQuery : [];
    if (
      tx &&
      (foundTags.length !== tagIds.length ||
        foundTags.some((tag) => !tag.available))
    ) {
      return { tags: foundTags, users: [] };
    }
    if (tx && userIds.length) await this.lockComptes(userIds, tx);
    const foundUsers = userIds.length
      ? await (tx ? userQuery.orderBy(membres.userId).for('share') : userQuery)
      : [];
    return { tags: foundTags, users: foundUsers };
  }

  // Le compte est commun aux collectivités qui partagent une fiche, même avant son adhésion.
  async lockComptes(userIds: string[], tx: Transaction) {
    await tx
      .select({ id: dcpTable.id })
      .from(dcpTable)
      .where(inArray(dcpTable.id, userIds))
      .orderBy(dcpTable.id)
      .for('no key update');
  }

  async list(
    { collectiviteId, source }: ListRattachementsInput,
    tx?: Transaction
  ) {
    const db = tx ?? this.database.db;
    const groups = await Promise.all(
      transferredTables.map(async (relation) => {
        const { table, resource, id, type, titre, column } = relation;
        const isFiche = relation.key === 'ficheId';
        const scope = inCollectivite(db, relation, collectiviteId);
        const query = db
          .select({
            id: sql<string>`${id}::text`,
            titre: isFiche
              ? sql<
                  string | null
                >`case when ${ficheActionTable.deleted} then null else ${titre} end`
              : titre,
            deleted: isFiche
              ? sql<boolean>`coalesce(${ficheActionTable.deleted}, false)`
              : sql<boolean>`false`,
            sousAction: isFiche
              ? sql<boolean>`${ficheActionTable.parentId} is not null`
              : sql<boolean>`false`,
            referentielId:
              type === 'mesure'
                ? actionDefinitionTable.referentielId
                : sql<null>`null`,
            status:
              type === 'demarche' ? demarcheTable.status : sql<null>`null`,
          })
          .from(table)
          .innerJoin(resource, eq(column, id))
          .where(and(scope, matchesSource(table, source)));
        const rows = await (tx
          ? query.for('update', {
              of: type === 'demarche' ? [table, demarcheTable] : table,
            })
          : query);
        return rows.map((row) => ({ ...row, type, key: `${type}:${row.id}` }));
      })
    );
    // Plusieurs variantes d'un nom peuvent déjà coexister dans le même rôle.
    return [...new Map(groups.flat().map((row) => [row.key, row])).values()];
  }

  async replace(
    input: ListRattachementsInput,
    items: Rattachement[],
    target: Target | null,
    authorId: string,
    tx: Transaction
  ) {
    for (const relation of transferredTables) {
      const ids = items
        .filter((item) => item.type === relation.type)
        .map((item) => item.id);
      if (!ids.length) continue;
      const table: PersonneTable = relation.table;
      const { column } = relation;
      const scope = and(
        inArray(column, ids),
        'collectiviteId' in relation.table
          ? eq(relation.table.collectiviteId, input.collectiviteId)
          : undefined
      );
      const removed = await tx
        .delete(table)
        .where(and(scope, matchesSource(table, input.source)))
        .returning();
      if (!target || !removed.length) continue;
      const targetScope = and(
        scope,
        'tagId' in target
          ? and(eq(table.tagId, target.tagId), isNull(table.userId))
          : and(eq(table.userId, target.userId), isNull(table.tagId))
      );
      // Ces relations n'ont pas toutes une clé primaire. Le verrou stabilise les ctid jusqu'à la suppression.
      const ctid = sql<string>`ctid`;
      const existing = await tx
        .select({ id: column, ctid })
        .from(table)
        .where(targetScope)
        .orderBy(
          column,
          ...('createdAt' in relation.table ? [relation.table.createdAt] : []),
          ctid
        )
        .for('update');
      const assigned = new Set<string>();
      const duplicates: string[] = [];
      for (const row of existing) {
        const id = String(row.id);
        if (assigned.has(id)) duplicates.push(row.ctid);
        else assigned.add(id);
      }
      if (duplicates.length) {
        await tx
          .delete(table)
          .where(and(targetScope, inArray(ctid, duplicates)));
      }
      const rows = removed.flatMap(({ id, ...row }) => {
        const itemId = String(row[relation.key]);
        if (assigned.has(itemId)) return [];
        assigned.add(itemId);
        return [
          {
            ...row,
            ...('createdBy' in row
              ? { createdBy: row.createdBy ?? authorId }
              : {}),
            tagId: null,
            userId: null,
            ...target,
          },
        ];
      });
      if (rows.length)
        await tx.insert(table).values(rows).onConflictDoNothing();
    }
  }

  async deleteUnused(
    collectiviteId: number,
    tagIds: number[],
    tx: Transaction
  ) {
    const deleted = await tx
      .delete(tags)
      .where(
        and(
          eq(tags.collectiviteId, collectiviteId),
          inArray(tags.id, tagIds),
          isUnused(tx)
        )
      )
      .returning({ id: tags.id });
    return deleted.length === tagIds.length;
  }
}

export type Rattachement = Awaited<
  ReturnType<RattachementsRepository['list']>
>[number];
