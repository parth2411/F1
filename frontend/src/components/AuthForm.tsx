'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/hooks/useAuth'

const FIELDS = {
  first_name: { label: 'First name', type: 'text', autoComplete: 'given-name', maxLength: 50 },
  last_name: { label: 'Last name', type: 'text', autoComplete: 'family-name', maxLength: 50 },
  email: { label: 'Email', type: 'email', autoComplete: 'email', maxLength: 255 },
  password: { label: 'Password', type: 'password', autoComplete: 'current-password', maxLength: 72 },
}

export default function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const { submit } = useAuth()
  const router = useRouter()
  const isNew = mode === 'register'
  const names = (isNew ? ['first_name', 'last_name', 'email', 'password'] : ['email', 'password']) as (keyof typeof FIELDS)[]

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const body = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
    submit.mutate({ path: mode, body }, {
      onSuccess: () => {
        const next = new URLSearchParams(window.location.search).get('next') ?? '/'
        router.push(/^\/(?![/\\])/.test(next) ? next : '/') // same-site paths only
      },
    })
  }

  return (
    <div className="mx-auto mt-10 max-w-sm">
      <h1>{isNew ? 'Create an account' : 'Sign in'}</h1>
      <p className="mt-2 text-sm text-ink-2">An account is only needed for the race assistant. Everything else is open.</p>
      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        {names.map((n) => (
          <div key={n}>
            <label htmlFor={n} className="mb-1.5 block text-sm font-medium">{FIELDS[n].label}</label>
            <input id={n} name={n} required className="field" type={FIELDS[n].type} maxLength={FIELDS[n].maxLength}
              autoComplete={isNew && n === 'password' ? 'new-password' : FIELDS[n].autoComplete} minLength={isNew && n === 'password' ? 6 : undefined} />
            {isNew && n === 'password' && <p className="mt-1.5 text-xs text-ink-3">At least 6 characters.</p>}
          </div>
        ))}
        {submit.error && <p role="alert" className="text-sm text-stop">{submit.error.message}</p>}
        <button className="btn btn-primary h-10 w-full" disabled={submit.isPending}>
          {submit.isPending ? 'One moment…' : isNew ? 'Create account' : 'Sign in'}
        </button>
      </form>
      <p className="mt-5 text-sm text-ink-2">
        {isNew ? 'Already have an account? ' : 'New here? '}
        <Link href={isNew ? '/auth/login' : '/auth/register'} className="text-ink underline underline-offset-4">{isNew ? 'Sign in' : 'Create an account'}</Link>
      </p>
    </div>
  )
}
