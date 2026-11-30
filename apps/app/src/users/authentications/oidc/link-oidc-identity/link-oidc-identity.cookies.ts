/**
 * Cookie httpOnly posé par le callback OIDC du backend avec le ticket du
 * cas 3 (`OIDC_COOKIES.ticketBinding`). Seule la page serveur le lit : sa
 * valeur prouve que le ticket revient du navigateur qui a fait le parcours.
 */
export const OIDC_TICKET_BINDING_COOKIE = 'oidc-ticket-binding';
