'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useMutation } from '@tanstack/react-query'
import { getToken, useAuth } from '@/hooks/useAuth'
import { api } from '@/lib/api'

type Message = { role: 'user' | 'assistant'; content: string }

export default function Assistant({ sessionKey, ideas, title = 'Ask about this session' }: { sessionKey: number | null; ideas: string[]; title?: string }) {
  const { user, isLoading } = useAuth()
  const [messages, setMessages] = useState<Message[]>([])
  const [draft, setDraft] = useState('')
  const end = useRef<HTMLDivElement>(null)
  const ask = useMutation({
    mutationFn: (message: string) => api<{ response: string }>('/chat/f1-expert', {
      method: 'POST', token: getToken(),
      body: { message, session_key: sessionKey, history: messages.slice(-6).map((m) => ({ ...m, content: m.content.slice(0, 8000) })) },
    }),
    onMutate: (content) => { setMessages((m) => [...m, { role: 'user', content }]); setDraft('') },
    onSuccess: ({ response }) => setMessages((m) => [...m, { role: 'assistant', content: response }]),
    onError: (_e, content) => { setMessages((m) => m.slice(0, -1)); setDraft(content) }, // keep the question so it can be resent
  })
  useEffect(() => { if (messages.length) end.current?.scrollIntoView({ block: 'nearest' }) }, [messages])

  if (isLoading) return null
  if (!user) return (
    <div className="max-w-[60ch]">
      <h2>{title}</h2>
      <p className="mb-4 mt-2 text-sm text-ink-2">The assistant answers from the dashboard&apos;s own data: results, stints, pit stops, race control and win chances. It uses a metered language model, so it needs an account.</p>
      <Link href={`/auth/login?next=${encodeURIComponent(sessionKey ? `/session/${sessionKey}?tab=assistant` : '/predictions')}`} className="btn btn-primary">Sign in</Link>
    </div>
  )

  return (
    <section className="panel mx-auto max-w-3xl">
      <h2>{title}</h2>
      <div className="my-4 max-h-[26rem] min-h-40 space-y-4 overflow-y-auto" aria-live="polite">
        {!messages.length && <div className="flex flex-wrap gap-2">{ideas.map((q) => <button key={q} className="btn" disabled={ask.isPending} onClick={() => ask.mutate(q)}>{q}</button>)}</div>}
        {messages.map((m, i) => (
          <div key={i} className={m.role === 'user' ? 'ml-auto w-fit max-w-[85%] rounded-lg bg-raised px-3.5 py-2 text-sm' : 'max-w-[68ch] whitespace-pre-wrap text-sm leading-relaxed text-ink-2'}>{m.content}</div>
        ))}
        {ask.isPending && <p className="animate-pulse text-sm text-ink-3">Reading the data…</p>}
        <div ref={end} />
      </div>
      {ask.error && <p role="alert" className="mb-3 text-sm text-stop">{ask.error.message}</p>}
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (draft.trim() && !ask.isPending) ask.mutate(draft.trim()) }}>
        <input aria-label="Your question" className="field" value={draft} maxLength={2000} onChange={(e) => setDraft(e.target.value)} placeholder="Ask about pace, strategy or incidents" />
        <button className="btn btn-primary h-10" disabled={!draft.trim() || ask.isPending}>Ask</button>
      </form>
      <p className="mt-2 text-xs text-ink-3">Answers are generated and can be wrong. Check them against the other tabs.</p>
    </section>
  )
}
