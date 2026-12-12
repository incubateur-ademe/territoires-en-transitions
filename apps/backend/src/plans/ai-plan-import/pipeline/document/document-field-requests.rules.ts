import type {
  DocumentFieldRequest,
  DocumentFieldStage,
} from './document-field.schema';

/** Regroupe les demandes d'une étape par cellule, sans perdre les choix de libellés. */
export class DocumentFieldRequests {
  static collect<Request extends DocumentFieldRequest>(
    stage: DocumentFieldStage,
    read: (onUnparsedField: (request: Request) => void) => void
  ): Request[] {
    const requests = new Map<string, Request>();
    read((request) => {
      const requestStage =
        request.kind === 'label' ? request.role : request.kind;
      if (requestStage !== stage) return;
      const previous = requests.get(request.source.id);
      requests.set(
        request.source.id,
        previous?.kind === 'label' && request.kind === 'label'
          ? {
              ...request,
              labels: [...new Set([...previous.labels, ...request.labels])],
            }
          : request
      );
    });
    return [...requests.values()];
  }
}
