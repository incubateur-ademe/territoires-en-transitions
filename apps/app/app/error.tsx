'use client'; // Error boundaries must be Client Components

import { ErrorPage } from '@/app/utils/error/error.page';

// Capte les erreurs des layouts enfants (ex. la garde d'onboarding de
// `(authed)`) à l'intérieur de `RootLayout`, donc sous `MaintenanceBanner`.
// `global-error.tsx` ne couvre plus que `RootLayout` lui-même.
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <ErrorPage error={error} retry={reset} />;
}
