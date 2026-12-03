import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { ApiError, requestJson } from '../services/api.js'

const sessionKey = 'valuelens.session'
const AuthContext = createContext(null)

function readStoredToken() {
  try {
    return sessionStorage.getItem(sessionKey) || ''
  } catch {
    return ''
  }
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => ({ token: readStoredToken() }))
  const [sessionError, setSessionError] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const { token, user, notice } = session

  useEffect(() => {
    try {
      if (token) sessionStorage.setItem(sessionKey, token)
      else sessionStorage.removeItem(sessionKey)
    } catch {
      // Session remains usable in memory if storage is blocked.
    }
  }, [token])

  const expire = useCallback(() => {
    setSession(previous => previous.token === token
      ? { token: '', notice: 'Your session expired. Sign in to continue.' }
      : previous)
  }, [token])

  const api = useCallback(async (path, options) => {
    try {
      return await requestJson(path, { ...options, token })
    } catch (error) {
      if (!options?.signal?.aborted && error.kind === 'unauthorized') expire()
      throw error
    }
  }, [token, expire])

  useEffect(() => {
    if (!token || user) return
    const controller = new AbortController()
    api('/auth/me', { signal: controller.signal }).then(result => {
      if (result?.success !== true || typeof result.user?.name !== 'string') throw new ApiError('invalid-response')
      if (!controller.signal.aborted) setSession({ token, user: result.user })
    }).catch(error => {
      if (!controller.signal.aborted && error.kind !== 'unauthorized') setSessionError(error)
    })
    return () => controller.abort()
  }, [api, token, user, attempt])

  const authenticate = useCallback((nextToken, nextUser) => {
    setSessionError(null)
    setSession({ token: nextToken, user: nextUser })
  }, [])

  const signOut = useCallback(() => {
    setSessionError(null)
    setSession({ token: '' })
  }, [])

  const retrySession = useCallback(() => {
    setSessionError(null)
    setAttempt(value => value + 1)
  }, [])

  const updateUser = useCallback(updated => {
    setSession(previous => ({ ...previous, user: { ...previous.user, ...updated } }))
  }, [])

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        notice,
        sessionError,
        api,
        expire,
        authenticate,
        signOut,
        retrySession,
        updateUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}

