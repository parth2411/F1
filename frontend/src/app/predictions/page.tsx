'use client'

import { ErrorNotice, Skeleton } from '@/components/common/Notice'
import Assistant from '@/components/session/Assistant'
import WinChances from '@/components/WinChances'
import { useCurrent } from '@/lib/api'

export default function PredictionsPage() {
  const current = useCurrent()
  if (current.error) return <ErrorNotice error={current.error} retry={() => current.refetch()} />
  if (!current.data) return <Skeleton className="h-[70vh]" label="Finding the next race" />
  const next = current.data.next
  if (!next) return <><h1>Predictions</h1><p className="mt-2 text-sm text-ink-2">The next race is not on the calendar yet. Past races have a Win chances tab on their own page.</p></>
  return (
    <div>
      <h1>{next.meeting} {next.year}</h1>
      <p className="mb-6 mt-1.5 text-sm text-ink-2">Who is likely to win the next race. This updates after every session; past races keep theirs under Win chances.</p>
      <WinChances year={next.year} meeting={next.meeting_key} />
      <div className="mt-10"><Assistant sessionKey={null} title="Ask about the next race" ideas={['Who is most likely to win, and why?', 'Who could surprise?', 'How sure is this prediction?']} /></div>
    </div>
  )
}
