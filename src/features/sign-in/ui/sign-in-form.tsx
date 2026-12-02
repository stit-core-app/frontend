import { useForm } from '@tanstack/react-form'
import { t } from '@/shared/i18n'
import { Button } from '@/shared/ui/button'
import { Field } from '@/shared/ui/field'
import { TextInput } from '@/shared/ui/text-input'
import { signInErrorText, useSignInMutation } from '../api/sign-in'
import { type SignInInput, SignInSchema } from '../model/schema'

interface SignInFormProps {
  onSignedIn: () => void
}

export function SignInForm({ onSignedIn }: SignInFormProps) {
  const signIn = useSignInMutation()

  const form = useForm({
    defaultValues: { email: '', password: '' } satisfies SignInInput,
    validators: { onChange: SignInSchema },
    onSubmit: async ({ value }) => {
      // Отказ показывает signIn.error; без перехвата он ушёл бы в unhandled rejection.
      const session = await signIn.mutateAsync(SignInSchema.parse(value)).catch(() => null)
      if (session) onSignedIn()
    },
  })

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
      className="flex flex-col gap-4"
    >
      <form.Field name="email">
        {(field) => (
          <Field label={t('app.vhod.email.label')} error={field.state.meta.errors[0]?.message}>
            {(control) => (
              // Не type="email": его значение браузер правит сам — домен кириллицей станет punycode, и вход не найдёт адрес.
              <TextInput
                {...control}
                type="text"
                inputMode="email"
                autoComplete="username"
                value={field.state.value}
                onChange={(event) => field.handleChange(event.target.value)}
              />
            )}
          </Field>
        )}
      </form.Field>
      <form.Field name="password">
        {(field) => (
          <Field label={t('app.vhod.password.label')} error={field.state.meta.errors[0]?.message}>
            {(control) => (
              <TextInput
                {...control}
                type="password"
                autoComplete="current-password"
                value={field.state.value}
                onChange={(event) => field.handleChange(event.target.value)}
              />
            )}
          </Field>
        )}
      </form.Field>

      {signIn.error && (
        <p role="alert" className="m-0 text-body-strong">
          {signInErrorText(signIn.error)}
        </p>
      )}

      <div className="flex items-center gap-3">
        <Button variant="primary" type="submit" loading={signIn.isPending}>
          {t('app.vhod.submit.action')}
        </Button>
        <p role="status" className="m-0 text-body text-secondary">
          {signIn.isPending ? t('app.vhod.submitting.status') : null}
        </p>
      </div>
    </form>
  )
}
