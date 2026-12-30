import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, ApiError } from '@/lib/api'

export interface User { id: number; email: string; first_name: string; last_name: string }
type Session = { user: User; token: string }

const TOKEN = 'auth_token'
export const getToken = () => (typeof window === 'undefined' ? null : localStorage.getItem(TOKEN))

/** Shared through the query cache, so the header updates the moment someone signs in. */
export function useAuth() {
  const qc = useQueryClient()
  const me = useQuery<User | null>({
    queryKey: ['me'],
    queryFn: async () => {
      const token = getToken()
      if (!token) return null
      try {
        return (await api<{ user: User }>('/auth/verify', { token })).user
      } catch (err) {
        if (err instanceof ApiError && (err.status === 401 || err.status === 404)) {
          localStorage.removeItem(TOKEN)
          return null
        }
        throw err
      }
    },
  })
  const submit = useMutation<Session, Error, { path: 'login' | 'register'; body: Record<string, string> }>({
    mutationFn: ({ path, body }) => api<Session>(`/auth/${path}`, { method: 'POST', body }),
    onSuccess: ({ user, token }) => {
      localStorage.setItem(TOKEN, token)
      qc.setQueryData(['me'], user)
    },
  })
  const logout = () => {
    localStorage.removeItem(TOKEN)
    qc.setQueryData(['me'], null)
  }
  return { user: me.data ?? null, isLoading: me.isLoading, submit, logout }
}
