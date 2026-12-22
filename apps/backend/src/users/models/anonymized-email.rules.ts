const ANONYMIZED_EMAIL_DOMAIN = 'supprime.invalid';

export function toAnonymizedEmail(userId: string): string {
  return `supprime-${userId}@${ANONYMIZED_EMAIL_DOMAIN}`;
}

export function isAnonymizedEmail(email: string): boolean {
  return email.toLowerCase().endsWith(`@${ANONYMIZED_EMAIL_DOMAIN}`);
}
