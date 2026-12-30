export function ErrorNotice({ error, retry }: { error: Error; retry?: () => void }) {
  return (
    <div role="alert" className="panel flex flex-wrap items-center justify-between gap-3">
      <p className="max-w-[70ch] text-sm text-ink-2">{error.message}</p>
      {retry && <button className="btn" onClick={retry}>Try again</button>}
    </div>
  )
}

export function Skeleton({ className, label = 'Loading' }: { className: string; label?: string }) {
  return <div role="status" aria-label={label} className={`skeleton ${className}`} />
}

export const Empty = ({ children }: { children: React.ReactNode }) => <p className="max-w-[65ch] py-6 text-sm text-ink-2">{children}</p>
