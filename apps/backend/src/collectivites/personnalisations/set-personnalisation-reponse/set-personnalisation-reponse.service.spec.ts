import { Test } from '@nestjs/testing';
import { PermissionService } from '@tet/backend/users/authorizations/permission.service';
import { AuthenticatedUser } from '@tet/backend/users/models/auth.models';
import { success } from '@tet/backend/utils/result.type';
import { TransactionManager } from '@tet/backend/utils/transaction/transaction-manager.service';
import { ListPersonnalisationReponsesService } from '../list-personnalisation-reponses/list-personnalisation-reponses.service';
import { SetPersonnalisationReponseHistoriqueRepository } from './set-personnalisation-reponse-historique.repository';
import { SetPersonnalisationReponseRepository } from './set-personnalisation-reponse.repository';
import { SetPersonnalisationReponseService } from './set-personnalisation-reponse.service';

const QUESTION_ID = 'dechets_1';

describe('SetPersonnalisationReponseService', () => {
  let service: SetPersonnalisationReponseService;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        SetPersonnalisationReponseService,
        {
          provide: TransactionManager,
          useValue: {
            executeSingle: (operation: (tx: unknown) => unknown) =>
              operation({}),
          },
        },
        {
          provide: PermissionService,
          useValue: { isAllowed: async () => success(true) },
        },
        {
          provide: ListPersonnalisationReponsesService,
          useValue: {
            listPersonnalisationReponses: async () =>
              success([
                {
                  questionId: QUESTION_ID,
                  questionType: 'binaire',
                  reponse: null,
                  justification: null,
                },
              ]),
          },
        },
        {
          provide: SetPersonnalisationReponseRepository,
          useValue: {
            setReponse: async () =>
              success({
                questionType: 'binaire',
                reponse: true,
                newRow: {},
                oldRow: null,
              }),
          },
        },
        {
          provide: SetPersonnalisationReponseHistoriqueRepository,
          useValue: { saveReponseBinaire: async () => undefined },
        },
      ],
    }).compile();
    service = moduleRef.get(SetPersonnalisationReponseService);
  });

  const setReponse = () =>
    service.setPersonnalisationReponse(
      { collectiviteId: 1, questionId: QUESTION_ID, reponse: true },
      { id: 'user-id' } as AuthenticatedUser
    );

  test("un listener en échec n'empêche ni les suivants ni le succès de la réponse", async () => {
    const nextListener = vi.fn().mockResolvedValue(undefined);
    service.registerResponseListener(() => Promise.reject(new Error('échec')));
    service.registerResponseListener(nextListener);

    const result = await setReponse();

    expect(result.success).toBe(true);
    expect(nextListener).toHaveBeenCalledWith(
      expect.objectContaining({ questionId: QUESTION_ID, reponseChanged: true })
    );
  });

  test("les listeners s'exécutent l'un après l'autre", async () => {
    const calls: string[] = [];
    service.registerResponseListener(async () => {
      calls.push('début 1');
      await new Promise((resolve) => setTimeout(resolve, 5));
      calls.push('fin 1');
    });
    service.registerResponseListener(async () => {
      calls.push('début 2');
    });

    await setReponse();

    expect(calls).toEqual(['début 1', 'fin 1', 'début 2']);
  });
});
