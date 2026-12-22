'use client';

import { appLabels } from '@/app/labels/catalog';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  StartImpersonationInput,
  startImpersonationInputSchema,
} from '@tet/domain/users';
import { Alert, Button, Field, Input, PageHeader, Textarea } from '@tet/ui';
import { useId } from 'react';
import { useForm } from 'react-hook-form';
import { useStartImpersonation } from './data/use-impersonation';

/** Durée fixée côté serveur, sans prolongation. */
const IMPERSONATION_DURATION_MINUTES = 30;

export const StartImpersonationView = () => {
  const { mutateAsync: startImpersonation, isPending } =
    useStartImpersonation();
  const emailId = useId();
  const reasonId = useId();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<StartImpersonationInput>({
    resolver: zodResolver(startImpersonationInputSchema),
    mode: 'onChange',
  });

  return (
    <div className="flex flex-col gap-8">
      <PageHeader>
        <PageHeader.Title>{appLabels.enTantQueTitre}</PageHeader.Title>
      </PageHeader>
      <form
        onSubmit={handleSubmit((input) =>
          // L'échec est affiché par le toast des mutations.
          startImpersonation(input).catch(() => undefined)
        )}
        className="flex max-w-2xl flex-col gap-6"
      >
        <Alert
          state="warning"
          description={appLabels.enTantQueAvertissement(
            IMPERSONATION_DURATION_MINUTES
          )}
        />
        <Field
          title={appLabels.enTantQueEmail}
          htmlFor={emailId}
          state={errors.email ? 'error' : 'default'}
          message={errors.email?.message}
        >
          <Input
            id={emailId}
            type="text"
            autoComplete="off"
            data-test="backoffice.se-connecter-en-tant-que.email"
            {...register('email')}
          />
        </Field>
        <Field
          title={appLabels.enTantQueMotif}
          htmlFor={reasonId}
          hint={appLabels.enTantQueMotifHint}
          state={errors.reason ? 'error' : 'default'}
          message={errors.reason?.message}
        >
          <Textarea
            id={reasonId}
            dataTest="backoffice.se-connecter-en-tant-que.motif"
            {...register('reason')}
          />
        </Field>
        <Button
          type="submit"
          className="self-start"
          disabled={isSubmitting || isPending}
          dataTest="backoffice.se-connecter-en-tant-que.demarrer"
        >
          {appLabels.enTantQueDemarrer}
        </Button>
      </form>
    </div>
  );
};
