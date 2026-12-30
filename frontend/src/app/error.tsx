'use client'

import { ErrorNotice } from '@/components/common/Notice'

export default function PageError({ reset }: { error: Error; reset: () => void }) {
  return <ErrorNotice error={new Error('This page hit an unexpected error. Reload it, or pick another session.')} retry={reset} />
}
