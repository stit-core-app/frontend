import { useForm } from '@tanstack/react-form'
import { useId } from 'react'
import { t } from '@/shared/i18n'
import { signInErrorText, useSignInMutation } from '../api/sign-in'
import { type SignInInput, SignInSchema } from '../model/schema'

interface TextFieldProps {
  label: string
  type: 'text' | 'password'
  inputMode?: 'email'
  autoComplete: 'username' | 'current-password'
  value: string
  error: string | undefined
  onChange: (value: string) => void
}

function TextField({ label, value, error, onChange, ...input }: TextFieldProps) {
  const id = useId()
  const errorId = `${id}-error`
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-caption">
        {label}
      </label>
      <input
        {...input}
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error !== undefined}
        aria-describedby={error === undefined ? undefined : errorId}
        className="h-control px-4 rounded-control border border-strong bg-control text-body text-primary hover:border-emphasis aria-invalid:border-2 aria-invalid:border-emphasis"
      />
      {error !== undefined && (
        <span id={errorId} className="text-caption-strong">
          {error}
        </span>
      )}
    </div>
  )
}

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
          // Не type="email": его значение браузер правит сам — домен кириллицей станет punycode, и вход не найдёт адрес.
          <TextField
            label={t('app.vhod.email.label')}
            type="text"
            inputMode="email"
            autoComplete="username"
            value={field.state.value}
            error={field.state.meta.errors[0]?.message}
            onChange={field.handleChange}
          />
        )}
      </form.Field>
      <form.Field name="password">
        {(field) => (
          <TextField
            label={t('app.vhod.password.label')}
            type="password"
            autoComplete="current-password"
            value={field.state.value}
            error={field.state.meta.errors[0]?.message}
            onChange={field.handleChange}
          />
        )}
      </form.Field>

      {signIn.error && (
        <p role="alert" className="m-0 text-body-strong">
          {signInErrorText(signIn.error)}
        </p>
      )}

      <button
        type="submit"
        disabled={signIn.isPending}
        className="h-control px-4 rounded-control bg-accent text-body-strong text-on-accent cursor-pointer hover:bg-accent-hover active:bg-accent-active disabled:cursor-default disabled:opacity-60"
      >
        {signIn.isPending ? t('app.vhod.submitting.status') : t('app.vhod.submit.action')}
      </button>
    </form>
  )
}
