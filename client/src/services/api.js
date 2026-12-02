export class ApiError extends Error {
  constructor(kind, status) {
    super(kind)
    this.name = 'ApiError'
    this.kind = kind
    this.status = status
  }
}

const baseUrl = (import.meta.env?.VITE_API_BASE_URL || '/api').replace(/\/+$/, '')

export async function getJson(path, { token, signal } = {}) {
  if (!token) throw new ApiError('unauthorized', 401)
  let response
  try {
    response = await fetch(baseUrl + path, {
      headers: { Accept: 'application/json', Authorization: 'Bearer ' + token },
      cache: 'no-store', signal,
    })
  } catch (error) {
    if (signal?.aborted || error.name === 'AbortError') throw error
    throw new ApiError('network')
  }
  if (response.status === 401 || response.status === 403) throw new ApiError('unauthorized', response.status)
  if (!response.ok) throw new ApiError('http', response.status)
  try {
    return await response.json()
  } catch (error) {
    if (signal?.aborted || error.name === 'AbortError') throw error
    throw new ApiError('invalid-response')
  }
}
