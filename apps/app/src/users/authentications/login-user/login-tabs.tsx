import { zodResolver } from '@hookform/resolvers/zod';
import {
  Button,
  Event,
  Field,
  FieldMessage,
  Input,
  LoginMethod,
  ModalFooterOKCancel,
  Tab,
  Tabs,
  useEventTracker,
} from '@tet/ui';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { appLabels } from '@/app/labels/catalog';
import {
  OidcRecommendedBlock,
  Separateur,
} from '../oidc/login-user-with-oidc/login-user-with-oidc.recommended-block';
import { useLoginUserWithOidc } from '../oidc/login-user-with-oidc/use-login-user-with-oidc';
import { LoginUserWithOidcButtons } from '../oidc/login-user-with-oidc/login-user-with-oidc.buttons';
import { Credentials, LoginPropsWithState } from './type';

/** Gestionnaire d'état pour le formulaire de l'étape 1 */
const useLoginForm = (isPasswordless: boolean, email: string) => {
  const validationSchema = z.object({
    email: z.email({
      error: 'Un email valide est requis',
    }),
    password: z
      .string()
      .refine((value) => (isPasswordless ? true : value.length >= 8), {
        error: 'Le mot de passe doit comporter au moins 8 caractères',
      }),
  });

  return useForm({
    reValidateMode: 'onChange',
    resolver: zodResolver(validationSchema),
    defaultValues: {
      password: '',
      email: email || '',
    },
  });
};

/**
 * Affiche l'étape 1 du panneau de connexion
 * (saisir un email et éventuellement un mot de passe)
 */
export const LoginTabs = (props: LoginPropsWithState) => {
  const { formState: signupState, redirectTo } = props;
  const { email } = signupState;
  const [isPasswordless, setIsPasswordless] = useState(false);
  const form = useLoginForm(isPasswordless, email);
  const ongletTracker = useEventTracker();
  const { backendUrl, recommended, targetProvider } = useLoginUserWithOidc();

  return (
    <>
      {recommended && targetProvider ? (
        <>
          <OidcRecommendedBlock
            backendUrl={backendUrl}
            provider={targetProvider}
            next={redirectTo}
          />
          {/* Provider recommandé mis en avant : on garde les autres providers
              actifs affichés dessous. */}
          <LoginUserWithOidcButtons
            idPrefix="connexion"
            exclude={targetProvider}
            next={redirectTo}
          />
          <Separateur label={appLabels.oidcSeparateurConnexion} />
        </>
      ) : (
        <LoginUserWithOidcButtons idPrefix="connexion" next={redirectTo} />
      )}
      <Tabs
        layoutOnOverflow="wrap"
        tabsListClassName="justify-center [&_button]:w-auto"
        defaultActiveTab={isPasswordless ? 1 : 0}
        onChange={(activeTab) => {
          if (activeTab === 0) {
            // reset le champ mdp qui peut être rempli quand on passe d'un onglet à l'autre
            setIsPasswordless(false);
            ongletTracker(Event.auth.viewAvecMdp);
          } else {
            form.setValue('password', '');
            setIsPasswordless(true);
            ongletTracker(Event.auth.viewSansMdp);
          }
        }}
      >
        <Tab label={appLabels.authOngletConnexionAvecMotDePasse}>
          <LoginStep1Form {...props} form={form} />
        </Tab>
        <Tab label={appLabels.authOngletLienDeConnexion}>
          <LoginStep1Form {...props} form={form} isPasswordless />
        </Tab>
      </Tabs>
    </>
  );
};

/**
 * Affiche le formulaire pour l'étape 1 la connnexion
 */
const LoginStep1Form = (
  props: LoginPropsWithState & {
    form: ReturnType<typeof useLoginForm>;
    isPasswordless?: boolean;
  }
) => {
  const {
    error,
    isLoading,
    isPasswordless,
    setView,
    onSubmit,
    onCancel,
    form,
    formState: { setEmail },
  } = props;
  const {
    handleSubmit,
    register,
    formState: { isValid, errors },
  } = form;
  const eventTracker = useEventTracker();

  const onSubmitForm = (data: Credentials) => {
    // enregistre les données car on a besoin de l'email pour vérifier l'otp à
    // l'étape suivante, dans le cas où l'utilisateur saisi directement le code
    // OTP plutôt que de cliquer sur le lien contenu dans le mail
    setEmail(data.email);
    // envoi les données
    onSubmit(data);
    eventTracker(Event.auth.submitLogin);
    eventTracker(Event.auth.login.click, {
      methode: (isPasswordless
        ? 'lien_magique'
        : 'mot_de_passe') satisfies LoginMethod,
    });
  };

  return (
    <form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmitForm)}>
      <Field
        title={appLabels.authEmailDeConnexion}
        htmlFor="email"
        state={errors.email ? 'error' : isPasswordless ? 'info' : undefined}
        message={
          errors.email?.message?.toString() ||
          (isPasswordless && appLabels.authLienDeConnexionAide) ||
          ''
        }
      >
        <Input id="email" type="text" {...register('email')} />
      </Field>
      {!isPasswordless && (
        <>
          <Field
            title="Mot de passe *"
            htmlFor="password"
            state={errors.password ? 'error' : undefined}
            message={errors.password?.message?.toString()}
          >
            <Input
              id="password"
              type="password"
              className="w-0 grow"
              {...register('password')}
            />
          </Field>
          <Button
            data-test="auth.login.forgotten-pwd"
            type="button"
            variant="underlined"
            onClick={() => setView('mdp_oublie')}
          >
            {appLabels.authMotDePasseOublie}
          </Button>
        </>
      )}
      {!!error && (
        <FieldMessage
          data-test="auth.login.error"
          messageClassName="mt-4"
          state="error"
          message={error}
        />
      )}
      <ModalFooterOKCancel
        btnCancelProps={{ onClick: onCancel }}
        btnOKProps={{
          type: 'submit',
          disabled: !isValid || isLoading,
        }}
      />
    </form>
  );
};
