import { Injectable, Logger } from '@nestjs/common';
import { getErrorMessage } from '@tet/domain/utils';
import Crisp from 'crisp-api';
import { DateTime } from 'luxon';
import { AirtableService } from '../../airtable/airtable.service';
import ConfigurationService from '../../config/configuration.service';
import { NotionBugCreatorService } from '../../notion/notion-bug-creator/notion-bug-creator.service';
import { BuildCrispCrmNoteService } from './build-crisp-crm-note.service';
import { BuildCrispUserDataService } from './build-crisp-user-data.service';
import {
  isOperatorNote,
  parseTetCommand,
  textOf,
} from './build-crisp-tet-request';
import { CrispTetService } from './crisp-tet.service';
import { CrispEventRequest } from '../models/crisp-event.request';
import { CrispMessageReceivedEventDataDto } from '../models/crisp-message-received-event-data.dto';
import { CrispOperatorIndo } from '../models/get-crisp-operator.response';
import { CrispSessionMessage } from '../models/get-crisp-session-messages.response';
import { CrispSession } from '../models/get-crisp-session.response';

@Injectable()
export class CrispService {
  private readonly logger = new Logger(CrispService.name);
  private readonly crispClient: Crisp;

  private readonly TICKET_REGEXP =
    /^(ticket|support)(?:\s*(\d*)([jh]))?(?:\s*:\s*(.*))?/i;
  private readonly DEFAULT_TICKET_DAYS = 2;

  private readonly FEEDBACK_REGEXP = /^feedback(?:\s*(\d*)([jh]))?/i;
  private readonly DEFAULT_FEEDBACK_DAYS = 2;

  // Note réduite à la commande seule : « /crm » ou « /@crm ».
  private readonly CRM_REGEXP = /^\/@?crm$/i;

  // cache des messageKeys en cours de traitement pour éviter les doublons en cas
  // d'appels en parallèle (présuppose que tools est déployé sur seule instance)
  private readonly processingMessages = new Set<string>();

  // conversations déjà enrichies, pour ne solliciter DB et Airtable qu'une fois
  // par conversation (même hypothèse d'instance unique)
  private readonly enrichedSessions = new Set<string>();
  private readonly ENRICHED_SESSION_TTL_MS = 12 * 60 * 60 * 1000;

  constructor(
    private readonly notionBugCreatorService: NotionBugCreatorService,
    private readonly configurationService: ConfigurationService,
    private readonly airtableService: AirtableService,
    private readonly buildCrispUserDataService: BuildCrispUserDataService,
    private readonly buildCrispCrmNoteService: BuildCrispCrmNoteService,
    private readonly crispTetService: CrispTetService
  ) {
    this.crispClient = new Crisp();
    this.crispClient.authenticateTier(
      'website',
      configurationService.get('CRISP_TOKEN_IDENTIFIER'),
      configurationService.get('CRISP_TOKEN_KEY')
    );
  }

  async getSessionMessages(
    sessionId: string,
    websiteId: string,
    delay: number,
    delayUnit: 'j' | 'h'
  ): Promise<{
    filteredMessages: CrispSessionMessage[];
    allMessages: CrispSessionMessage[];
  }> {
    const allMessages =
      (await this.crispClient.website.getMessagesInConversation(
        websiteId,
        sessionId
      )) as CrispSessionMessage[];
    this.logger.log(
      `Found ${allMessages.length} messages in session ${sessionId} on website ${websiteId}`
    );
    let startTime = DateTime.now().setZone('Europe/Paris');

    if (delayUnit === 'j') {
      startTime = startTime.minus({ days: delay }).startOf('day');
    } else if (delayUnit === 'h') {
      startTime = startTime.minus({ hours: delay });
    }
    const filteredMessages = allMessages.filter(
      (message) =>
        message.type === 'text' && message.timestamp >= startTime.toMillis()
    );
    this.logger.log(
      `Filtered messages in session ${sessionId} on website ${websiteId} to ${filteredMessages.length} messages (start time ${startTime})`
    );

    return { filteredMessages, allMessages };
  }

  async handleMessageReceived(
    body: CrispEventRequest<CrispMessageReceivedEventDataDto>
  ) {
    // No need to verify crisp webhook signature because we are requesting the data from the Crisp API = no direct trust of webhook content

    const messageId = body.data.fingerprint;
    const sessionId = body.data.session_id;
    const websiteId = body.website_id || body.data.website_id;
    this.logger.log(
      `Handling message ${body.data.type} (identifiant ${messageId}) received from ${body.data.from} for session ${sessionId} on website ${websiteId}: `
    );

    // Le webhook ne reçoit pas forcément les messages visiteur (`message:send`) :
    // on enrichit sur n'importe quel message, une seule fois par conversation.
    await this.enrichConversationWithUserData(websiteId, sessionId);

    if (body.data.from !== 'operator' || body.data.type !== 'note') {
      this.logger.log(
        `Ignoring message received for session ${sessionId} on website ${websiteId} because it's not from an operator`
      );
      return;
    } else {
      this.logger.log(
        `Note received for session ${sessionId} on website ${websiteId} from operator: ${JSON.stringify(
          body.data
        )}`
      );
    }

    const messageKey = `${websiteId}-${sessionId}-${messageId}`;
    if (this.processingMessages.has(messageKey)) {
      this.logger.log(`Ignoring duplicate call for message ${messageKey}`);
      return;
    }
    this.processingMessages.add(messageKey);

    try {
      const claimedContent = body.data.content?.trim() || '';
      if (parseTetCommand(claimedContent)) {
        // Sans attendre : Crisp n'attend pas la réponse de l'assistant. Le
        // service relit lui-même la note auprès de l'API Crisp.
        void this.crispTetService.handleTetRequest(
          websiteId,
          sessionId,
          messageId
        );
        return { type: 'tet' };
      }
      if (!this.isCommand(claimedContent)) {
        this.logger.log(
          `Ignoring message received for session ${sessionId} on website ${websiteId} because it doesn't match ticket, feedback, crm or tet`
        );
        return { type: 'none' };
      }

      // Le webhook n'est pas signé : `from`, `type` et `content` viennent de
      // l'appelant. La commande n'est exécutée que si l'API Crisp confirme une
      // note d'opérateur avec ce contenu.
      const content = await this.getVerifiedOperatorNote(
        websiteId,
        sessionId,
        messageId
      );
      if (content === null) {
        this.logger.warn(
          `Note ${messageId} not confirmed as an operator note by the Crisp API for session ${sessionId}: ignored`
        );
        return { type: 'none' };
      }

      const ticketMatch = content.match(this.TICKET_REGEXP);
      const feedbackMatch = content.match(this.FEEDBACK_REGEXP);
      if (this.CRM_REGEXP.test(content)) {
        return await this.handleCrmRequest(websiteId, sessionId);
      } else if (ticketMatch) {
        return await this.handleTicketCreationRequest(
          websiteId,
          sessionId,
          messageId,
          ticketMatch
        );
      } else if (feedbackMatch) {
        return await this.handleFeedbackCreationRequest(
          websiteId,
          sessionId,
          messageId,
          feedbackMatch
        );
      }
      return { type: 'none' };
    } finally {
      // continue à éviter les doublons tout en limitant la taille du cache
      setTimeout(() => this.processingMessages.delete(messageKey), 30_000);
    }
  }

  private isCommand(content: string): boolean {
    return (
      this.CRM_REGEXP.test(content) ||
      this.TICKET_REGEXP.test(content) ||
      this.FEEDBACK_REGEXP.test(content)
    );
  }

  /** Texte de la note relu auprès de l'API Crisp, `null` si ce n'en est pas une. */
  private async getVerifiedOperatorNote(
    websiteId: string,
    sessionId: string,
    fingerprint: number
  ): Promise<string | null> {
    try {
      const messages =
        (await this.crispClient.website.getMessagesInConversation(
          websiteId,
          sessionId
        )) as CrispSessionMessage[];
      const note = messages.find(
        (message) => message.fingerprint === fingerprint
      );
      return note && isOperatorNote(note) ? textOf(note).trim() : null;
    } catch (error) {
      this.logger.error(
        `Unable to read note ${fingerprint} through the Crisp API for session ${sessionId}: ${getErrorMessage(
          error
        )}`
      );
      return null;
    }
  }

  /**
   * Ajoute le mode de connexion et le lien vers la fiche CRM Airtable aux
   * données du contact (« Données pour … » dans Crisp), une seule fois par
   * conversation pour ménager le quota Airtable.
   */
  async enrichConversationWithUserData(websiteId: string, sessionId: string) {
    const sessionKey = `${websiteId}-${sessionId}`;
    if (this.enrichedSessions.has(sessionKey)) {
      return;
    }
    this.enrichedSessions.add(sessionKey);
    setTimeout(
      () => this.enrichedSessions.delete(sessionKey),
      this.ENRICHED_SESSION_TTL_MS
    ).unref();

    try {
      const session = (await this.crispClient.website.getConversation(
        websiteId,
        sessionId
      )) as CrispSession;
      const email = session.meta?.email;
      if (!email || !session.people_id) {
        return;
      }

      const userData = await this.buildCrispUserDataService.buildUserData(
        email
      );
      if (!userData) {
        return;
      }

      // PATCH : fusionne avec les données déjà présentes sur le contact.
      // Le corps attendu par l'API est `{ data }` ; le type de crisp-api 12
      // (données à plat) est faux, le client envoie le corps tel quel.
      await this.crispClient.website.updatePeopleData(
        websiteId,
        session.people_id,
        { data: userData } as unknown as Record<string, string>
      );
      this.logger.log(
        `Contact ${
          session.people_id
        } (session ${sessionId}) on website ${websiteId} enriched: ${JSON.stringify(
          userData
        )}`
      );
    } catch (error) {
      // on retentera au prochain message
      this.enrichedSessions.delete(sessionKey);
      this.logger.error(
        `Error enriching session ${sessionId} on website ${websiteId}: ${getErrorMessage(
          error
        )}`
      );
    }
  }

  /** Répond par une note récapitulant le compte, ses collectivités et leurs plans. */
  async handleCrmRequest(websiteId: string, sessionId: string) {
    try {
      const session = (await this.crispClient.website.getConversation(
        websiteId,
        sessionId
      )) as CrispSession;
      const email = session.meta?.email;
      const content = email
        ? await this.buildCrispCrmNoteService.buildCrmNote(email)
        : 'Aucun email connu pour cette conversation.';

      await this.sendNote(websiteId, sessionId, content);
      return { type: 'crm' };
    } catch (error) {
      this.logger.error(
        `Error building CRM note for session ${sessionId} on website ${websiteId}: ${getErrorMessage(
          error
        )}`
      );
      await this.sendNote(
        websiteId,
        sessionId,
        `Error building CRM note: ${getErrorMessage(error)}`
      );
    }
  }

  private sendNote(websiteId: string, sessionId: string, content: string) {
    return this.crispClient.website.sendMessageInConversation(
      websiteId,
      sessionId,
      { type: 'note', from: 'operator', origin: 'chat', content }
    );
  }

  async handleTicketCreationRequest(
    websiteId: string,
    sessionId: string,
    messageId: number,
    ticketMatch: RegExpMatchArray
  ) {
    try {
      const isSupport =
        ticketMatch.length >= 1 && ticketMatch[1]
          ? ticketMatch[1].toLowerCase() === 'support'
          : false;
      const delay =
        ticketMatch.length >= 2 && ticketMatch[2]
          ? parseInt(ticketMatch[2])
          : this.DEFAULT_TICKET_DAYS;
      const delayUnit: 'j' | 'h' =
        ticketMatch.length >= 3 && ticketMatch[3]
          ? (ticketMatch[3].toLowerCase() as 'j' | 'h')
          : 'j';

      const ticketTitle = ticketMatch.length >= 4 ? ticketMatch[4] : null;

      this.logger.log(
        `Ticket found in message received for session ${sessionId} on website ${websiteId}: ${
          ticketMatch[0]
        } (type ${
          isSupport ? 'support' : 'bug'
        }, delay ${delay}${delayUnit}, title ${ticketTitle})`
      );

      const session = (await this.crispClient.website.getConversation(
        websiteId,
        sessionId
      )) as CrispSession;

      // Session url are not provided by the Crisp API, we need to build it manually
      // Besides, we add a query parameter so that the url is unique for a note
      session.session_url = `https://app.crisp.chat/website/${websiteId}/inbox/${sessionId}?message=${messageId}`;

      const { filteredMessages } = await this.getSessionMessages(
        sessionId,
        websiteId,
        delay,
        delayUnit
      );

      const { ticket, created } =
        await this.notionBugCreatorService.createTicketFromCrispSession(
          session,
          filteredMessages,
          ticketTitle,
          isSupport
        );

      if (created) {
        this.logger.log(
          `Sending ticket note for session ${sessionId} on website ${websiteId} with ticket URL ${
            ticket.url || ticket.id
          }`
        );
        await this.crispClient.website.sendMessageInConversation(
          websiteId,
          sessionId,
          {
            type: 'note',
            from: 'operator',
            origin: 'chat',
            content: `Url du ticket: ${ticket.url || ticket.id}`,
          }
        );
      } else {
        this.logger.log(
          `Ticket already exists for session ${sessionId} on website ${websiteId}: ${ticket.url}, do not send note`
        );
      }

      return { type: 'ticket', url: ticket.url, created };
    } catch (error) {
      this.logger.error(error);
      this.logger.error(
        `Error creating ticket from session ${sessionId} on website ${websiteId}: ${getErrorMessage(
          error
        )}`
      );

      await this.crispClient.website.sendMessageInConversation(
        websiteId,
        sessionId,
        {
          type: 'note',
          from: 'operator',
          origin: 'chat',
          content: `Error creating ticket: ${getErrorMessage(error)}`,
        }
      );
    }
  }

  async handleFeedbackCreationRequest(
    websiteId: string,
    sessionId: string,
    messageId: number,
    feedbackMatch: RegExpMatchArray
  ) {
    try {
      const delay =
        feedbackMatch.length >= 1 && feedbackMatch[1]
          ? parseInt(feedbackMatch[1])
          : this.DEFAULT_FEEDBACK_DAYS;
      const delayUnit: 'j' | 'h' =
        feedbackMatch.length >= 2 && feedbackMatch[2]
          ? (feedbackMatch[2].toLowerCase() as 'j' | 'h')
          : 'j';

      this.logger.log(
        `Feedback found in message received for session ${sessionId} on website ${websiteId}: ${feedbackMatch[0]} (delay ${delay}${delayUnit})`
      );

      const session = (await this.crispClient.website.getConversation(
        websiteId,
        sessionId
      )) as CrispSession;
      // Session url are not provided by the Crisp API, we need to build it manually
      // Besides, we add a query parameter so that the url is unique for a note
      session.session_url = `https://app.crisp.chat/website/${websiteId}/inbox/${sessionId}?message=${messageId}`;

      const { filteredMessages, allMessages } = await this.getSessionMessages(
        sessionId,
        websiteId,
        delay,
        delayUnit
      );

      // Retrieve operator email from Crisp API
      const operator = allMessages.findLast(
        (message) => message.from === 'operator' && message.user
      )?.user;
      if (operator) {
        if (operator.user_id && !operator.email) {
          this.logger.log(
            `Retrieving operator ${operator.user_id} email from Crisp API`
          );
          // crisp-api 12 type la réponse en camelCase, l'API renvoie du snake_case.
          const operatorInfo =
            (await this.crispClient.website.getWebsiteOperator(
              websiteId,
              operator.user_id
            )) as unknown as CrispOperatorIndo;
          this.logger.log(
            `Operator ${operator.user_id} info: ${JSON.stringify(operatorInfo)}`
          );
          operator.email = operatorInfo.email;
        } else {
          this.logger.log(
            `Operator ${operator.user_id} email already retrieved: ${operator.email}`
          );
        }
      } else {
        this.logger.log(
          `No operator found in messages for session ${sessionId} on website ${websiteId}`
        );
      }

      const { feedback, created } =
        await this.airtableService.createFeedbackFromCrispSession(
          session,
          filteredMessages,
          operator
        );

      if (created) {
        this.logger.log(
          `Sending feedback note for session ${sessionId} on website ${websiteId} with feedback URL ${
            feedback.url || feedback.id
          }`
        );
        await this.crispClient.website.sendMessageInConversation(
          websiteId,
          sessionId,
          {
            type: 'note',
            from: 'operator',
            origin: 'chat',
            content: `Url du feedback: ${feedback.url || feedback.id}`,
          }
        );
      } else {
        this.logger.log(
          `Feedback already exists for session ${sessionId} on website ${websiteId}: ${feedback.url}, do not send note`
        );
      }

      return { type: 'feedback', url: feedback.url, created };
    } catch (error) {
      this.logger.error(error);
      this.logger.error(
        `Error creating feedback from session ${sessionId} on website ${websiteId}: ${getErrorMessage(
          error
        )}`
      );

      await this.crispClient.website.sendMessageInConversation(
        websiteId,
        sessionId,
        {
          type: 'note',
          from: 'operator',
          origin: 'chat',
          content: `Error creating feedback: ${getErrorMessage(error)}`,
        }
      );
    }
  }
}
