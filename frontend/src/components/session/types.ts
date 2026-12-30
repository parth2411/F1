import type { Driver, SessionData } from '@/lib/api'

/** What every session view receives. `order` is finishing order. */
export interface View { s: SessionData; order: Driver[]; selected: number[]; toggle: (n: number) => void }
