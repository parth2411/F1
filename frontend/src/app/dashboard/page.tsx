'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { ErrorNotice, Skeleton } from '@/components/common/Notice'
import { useCurrent } from '@/lib/api'

/** Always opens the most recent finished race. */
export default function LatestRace() {
  const current = useCurrent()
  const router = useRouter()
  const key = current.data?.latest?.key
  useEffect(() => { if (key) router.replace(`/session/${key}`) }, [key, router])
  if (current.error) return <ErrorNotice error={current.error} retry={() => current.refetch()} />
  return <Skeleton className="h-[70vh]" label="Opening the latest race" />
}
