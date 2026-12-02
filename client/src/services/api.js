export class ApiError extends Error {
  constructor(kind, status, message = kind) {
    super(message)
    this.name = 'ApiError'
    this.kind = kind
    this.status = status
  }
}

const baseUrl = (import.meta.env?.VITE_API_BASE_URL || '/api').replace(/\/+$/, '')

export async function getJson(path, { token, signal } = {}) {
  if (!token) throw new ApiError('unauthorized', 401)
  return requestJson(path, { token, signal })
}

export async function requestJson(path, { token, signal, method = 'GET', body } = {}) {
  const headers = { Accept: 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  let response
  try {
    response = await fetch(baseUrl + path, {
      headers, method, cache: 'no-store', signal,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch (error) {
    if (signal?.aborted || error.name === 'AbortError') throw error
    throw new ApiError('network')
  }
  if (response.status === 401 || response.status === 403) throw new ApiError('unauthorized', response.status)
  if (!response.ok) {
    const payload = response.status < 500 ? await response.json().catch(() => null) : null
    const message = typeof payload?.message === 'string' ? payload.message : undefined
    throw new ApiError('http', response.status, message)
  }
  try {
    return await response.json()
  } catch (error) {
    if (signal?.aborted || error.name === 'AbortError') throw error
    throw new ApiError('invalid-response')
  }
}

export function listData(payload) {
  if (payload?.success !== true || !Array.isArray(payload.data)) throw new ApiError('invalid-response')
  return payload.data
}

export function errorMessage(error, fallback) {
  if (error.kind === 'network') return 'Couldn’t connect to ValueLens. Check your connection and try again.'
  return error.kind === 'http' && error.message !== error.kind ? error.message : fallback
}
