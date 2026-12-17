import { Injectable, Logger } from '@nestjs/common';
import { collectiviteTable } from '@tet/backend/collectivites/shared/models/collectivite.table';
import { demarcheTable } from '@tet/backend/demarches/shared/models/demarche.table';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { Transaction } from '@tet/backend/utils/database/transaction.utils';
import {
  CollectiviteType,
  collectiviteTypeEnum,
} from '@tet/domain/collectivites';
import {
  PcaetPerimetreSaisineEnum,
  PerimetreInstructeurEnum,
  typesInstructeurDuPerimetre,
  type PcaetPerimetreSaisine,
} from '@tet/domain/demarches';
import { and, eq, inArray, ne, notExists, or, sql, SQL } from 'drizzle-orm';
import {
  couvreLesCodesSql,
  perimetreCodesSql,
  perimetreDepotCodesSql,
} from './perimetre-instructeur.columns';
import { pcaetAvisTable } from './models/pcaet-avis.table';
import {
  pcaetDemandeAvisTable,
  type DemandeAvisSource,
} from './models/pcaet-demande-avis.table';

/** Le type d'instructeur, ventilé par le périmètre qu'il couvre. */
const typesParRegion = typesInstructeurDuPerimetre(
  PerimetreInstructeurEnum.REGION
);
const typesParDepartement = typesInstructeurDuPerimetre(
  PerimetreInstructeurEnum.DEPARTEMENT
);
const typesNationaux = typesInstructeurDuPerimetre(
  PerimetreInstructeurEnum.NATIONAL
);

export type InstructeurSaisi = {
  collectiviteId: number;
  nom: string;
  /** Ce qui départage un service saisi pour avis d'un lecteur, et le national. */
  type: CollectiviteType;
  /**
   * Le territoire de la déposante par lequel ce service est atteint. Un service
   * qui ne la touche que par un périmètre secondaire reçoit le dossier en
   * lecture : l'avis revient à celui du siège.
   */
  perimetre: PcaetPerimetreSaisine;
};

/** Une saisine inscrite, telle qu'on l'adresse. */
export type DemandeAvisDestinataire = InstructeurSaisi & {
  demandeAvisId: number;
  /** Ce qui distingue la DGEC de l'ADEME nationale, deux services nationaux. */
  siren: string | null;
};

@Injectable()
export class PcaetInstructeursRepository {
  private readonly logger = new Logger(PcaetInstructeursRepository.name);

  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * Les collectivités que la transmission d'un dossier atteint : celles dont le
   * périmètre couvre la déposante.
   *
   * La déposante ne se saisit jamais elle-même : une région qui déposerait son
   * propre dossier n'a pas à figurer parmi ses destinataires.
   */
  async listInstructeursCouvrants(
    collectiviteId: number,
    tx?: Transaction,
    /**
     * Le dépôt, quand il est connu : ses EPCI couverts, s'il est porté par un
     * Supra, étendent le territoire à saisir. Le siège reste celui du porteur.
     */
    demarcheId?: number
  ): Promise<InstructeurSaisi[]> {
    const db = tx ?? this.databaseService.db;

    // Les territoires de la déposante : son code principal et ses secondaires.
    // Un EPCI peut chevaucher plusieurs départements — Redon Agglomération
    // s'étale sur 44, 56 et 35 — et doit alors être saisi par les instructeurs
    // de chacun, pas seulement par ceux de son siège.
    const deposantes = await db
      .select({
        regionCodes:
          demarcheId === undefined
            ? perimetreCodesSql(collectiviteTable, 'region')
            : perimetreDepotCodesSql(collectiviteTable, demarcheId, 'region'),
        departementCodes:
          demarcheId === undefined
            ? perimetreCodesSql(collectiviteTable, 'departement')
            : perimetreDepotCodesSql(
                collectiviteTable,
                demarcheId,
                'departement'
              ),
        // Les codes du siège à part : ce sont eux qui départagent une saisine
        // principale d'une secondaire.
        regionPrincipale: collectiviteTable.regionCode,
        departementPrincipal: collectiviteTable.departementCode,
      })
      .from(collectiviteTable)
      .where(eq(collectiviteTable.id, collectiviteId))
      .limit(1);

    const deposante = deposantes[0];
    if (!deposante) {
      return [];
    }

    /**
     * Les services d'une maille qui couvrent l'un des territoires de la
     * déposante — par leur code propre ou par un périmètre secondaire.
     */
    const couvreLaDeposante = (
      types: readonly CollectiviteType[],
      maille: 'region' | 'departement',
      codesDeposante: string[]
    ): SQL | undefined =>
      // Une déposante sans territoire à cette maille ne se compare à rien.
      types.length === 0 || codesDeposante.length === 0
        ? undefined
        : and(
            inArray(collectiviteTable.type, types),
            couvreLesCodesSql(collectiviteTable, maille, codesDeposante)
          );

    const perimetres = [
      couvreLaDeposante(typesParRegion, 'region', deposante.regionCodes),
      couvreLaDeposante(
        typesParDepartement,
        'departement',
        deposante.departementCodes
      ),
      // Le national couvre la déposante quels que soient ses codes.
      typesNationaux.length > 0
        ? inArray(collectiviteTable.type, typesNationaux)
        : undefined,
    ].filter((clause) => clause !== undefined);

    if (perimetres.length === 0) {
      return [];
    }

    /**
     * Le même croisement, mais restreint au territoire du siège : un service qui
     * y répond est saisi au titre du périmètre principal, les autres ne touchent
     * la déposante que par un de ses territoires secondaires.
     *
     * Le national est principal par construction — il couvre le pays, pas un
     * territoire qui pourrait être secondaire.
     *
     * Mesuré sur les périmètres Banatic : aucun service ne répond aux deux à la
     * fois, un périmètre secondaire étant par construction distinct du principal.
     * La formulation tranche quand même en faveur du principal, qui est le plus
     * favorable — un droit ne se perd pas sur une ambiguïté.
     */
    const couvreLeSiege = [
      typesNationaux.length > 0
        ? inArray(collectiviteTable.type, typesNationaux)
        : undefined,
      couvreLaDeposante(
        typesParRegion,
        'region',
        deposante.regionPrincipale ? [deposante.regionPrincipale] : []
      ),
      couvreLaDeposante(
        typesParDepartement,
        'departement',
        deposante.departementPrincipal ? [deposante.departementPrincipal] : []
      ),
    ].filter((clause) => clause !== undefined);

    const perimetre =
      couvreLeSiege.length === 0
        ? sql<PcaetPerimetreSaisine>`${PcaetPerimetreSaisineEnum.SECONDAIRE}`
        : sql<PcaetPerimetreSaisine>`case when ${or(...couvreLeSiege)} then ${
            PcaetPerimetreSaisineEnum.PRINCIPAL
          } else ${PcaetPerimetreSaisineEnum.SECONDAIRE} end`;

    return db
      .select({
        collectiviteId: collectiviteTable.id,
        nom: collectiviteTable.nom,
        type: collectiviteTable.type,
        perimetre,
      })
      .from(collectiviteTable)
      .where(and(or(...perimetres), ne(collectiviteTable.id, collectiviteId)));
  }

  /**
   * Inscrit une demande d'avis par instructeur couvrant, sans toucher à celles
   * qui existent déjà — leur date de saisine fait foi. Un dossier ne se transmet
   * qu'une fois, mais l'écriture reste idempotente : c'est une transmission
   * rejouée, non un second envoi, et elle ne doit rien dupliquer.
   */
  async saisirInstructeurs(
    {
      demarcheId,
      collectiviteId,
      source = 'transmission',
    }: {
      demarcheId: number;
      collectiviteId: number;
      /** D'où vient la saisine : une transmission, ou un dépôt instruit ailleurs. */
      source?: DemandeAvisSource;
    },
    tx?: Transaction
  ): Promise<DemandeAvisDestinataire[]> {
    const db = tx ?? this.databaseService.db;

    const instructeurs = await this.listInstructeursCouvrants(
      collectiviteId,
      tx,
      demarcheId
    );
    if (instructeurs.length === 0) {
      this.logger.warn(
        `Aucun instructeur ne couvre la collectivité ${collectiviteId} : la démarche ${demarcheId} est transmise sans destinataire`
      );
      // Sans rien à inscrire, on rend quand même les saisines du dossier : une
      // ligne posée par le seed en est une, et ses destinataires attendent leur
      // notification comme les autres.
      return this.listDemandesAvisDuDossier(demarcheId, tx);
    }

    await db
      .insert(pcaetDemandeAvisTable)
      .values(
        instructeurs.map((instructeur) => ({
          demarcheId,
          instructeurCollectiviteId: instructeur.collectiviteId,
          source,
          perimetre: instructeur.perimetre,
        }))
      )
      .onConflictDoNothing({
        target: [
          pcaetDemandeAvisTable.demarcheId,
          pcaetDemandeAvisTable.instructeurCollectiviteId,
        ],
      });

    return this.listDemandesAvisDuDossier(demarcheId, tx);
  }

  /**
   * Change la provenance des saisines d'un dossier, quand un super admin corrige
   * la voie par laquelle il a été instruit.
   *
   * Celles qui portent un avis gardent la leur : une saisine
   * `depot_hors_plateforme` part avec le dossier quand la collectivité le
   * supprime, et emporterait l'avis du service.
   */
  async setSaisinesSource(
    { demarcheId, source }: { demarcheId: number; source: DemandeAvisSource },
    tx: Transaction
  ): Promise<void> {
    await tx
      .update(pcaetDemandeAvisTable)
      .set({ source })
      .where(
        and(
          eq(pcaetDemandeAvisTable.demarcheId, demarcheId),
          notExists(
            tx
              .select({ id: pcaetAvisTable.id })
              .from(pcaetAvisTable)
              .where(eq(pcaetAvisTable.demandeAvisId, pcaetDemandeAvisTable.id))
          )
        )
      );
  }

  /**
   * Les saisines inscrites sur un dossier, avec de quoi écrire à chacune.
   *
   * Relire plutôt que se fier au `returning()` de l'insert : avec
   * `onConflictDoNothing`, une transmission rejouée ne rend que les lignes
   * nouvelles et laisserait ses destinataires de côté.
   */
  async listDemandesAvisDuDossier(
    demarcheId: number,
    tx?: Transaction
  ): Promise<DemandeAvisDestinataire[]> {
    return (tx ?? this.databaseService.db)
      .select({
        demandeAvisId: pcaetDemandeAvisTable.id,
        collectiviteId: collectiviteTable.id,
        nom: collectiviteTable.nom,
        type: collectiviteTable.type,
        siren: collectiviteTable.siren,
        perimetre: pcaetDemandeAvisTable.perimetre,
      })
      .from(pcaetDemandeAvisTable)
      .innerJoin(
        collectiviteTable,
        eq(
          collectiviteTable.id,
          pcaetDemandeAvisTable.instructeurCollectiviteId
        )
      )
      .where(eq(pcaetDemandeAvisTable.demarcheId, demarcheId));
  }

  /** Le nom du service saisi par cette demande. */
  async getServiceNom(
    demandeAvisId: number,
    tx?: Transaction
  ): Promise<string | null> {
    const [service] = await (tx ?? this.databaseService.db)
      .select({ nom: collectiviteTable.nom })
      .from(pcaetDemandeAvisTable)
      .innerJoin(
        collectiviteTable,
        eq(
          collectiviteTable.id,
          pcaetDemandeAvisTable.instructeurCollectiviteId
        )
      )
      .where(eq(pcaetDemandeAvisTable.id, demandeAvisId))
      .limit(1);

    return service?.nom ?? null;
  }

  /** Le dossier est-il celui d'une collectivité de test ? */
  async isDossierDeTest(
    demarcheId: number,
    tx?: Transaction
  ): Promise<boolean> {
    const [deposante] = await (tx ?? this.databaseService.db)
      .select({ type: collectiviteTable.type })
      .from(demarcheTable)
      .innerJoin(
        collectiviteTable,
        eq(collectiviteTable.id, demarcheTable.collectiviteId)
      )
      .where(eq(demarcheTable.id, demarcheId))
      .limit(1);

    return deposante?.type === collectiviteTypeEnum.TEST;
  }
}
