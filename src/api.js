const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')
const API_LOCATION = API_URL ? ` at ${API_URL}` : ''

export async function apiRequest(path, options = {}) {
  let response
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...options.headers },
    })
  } catch {
    throw new Error(`Cannot reach the API${API_LOCATION}.`)
  }
  const result = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(result.message || 'Unable to load administrator data.')
  return result
}

export function isAuthorizationError(message) {
  return /administrator access|sign in|session/i.test(message)
}
