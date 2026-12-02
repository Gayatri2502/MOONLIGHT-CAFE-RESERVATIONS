export async function bookingApi<T>(action: string, body?: object, token?: string): Promise<T> {
  const response = await fetch('/api/reservations?action=' + action, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error || 'Please try again.')
  return result
}
