import { ApiError } from './api.js'

export const SUPPORTED_CURRENCIES = [
  ['USD', 'USD — US Dollar'],
  ['INR', 'INR — Indian Rupee'],
  ['EUR', 'EUR — Euro'],
  ['GBP', 'GBP — British Pound'],
  ['CAD', 'CAD — Canadian Dollar'],
  ['AUD', 'AUD — Australian Dollar'],
  ['SGD', 'SGD — Singapore Dollar'],
]

const supportedCodes = new Set(SUPPORTED_CURRENCIES.map(([code]) => code))

export function isSupportedCurrency(code) {
  return typeof code === 'string' && supportedCodes.has(code.trim().toUpperCase())
}

export async function updatePreferredCurrency(api, preferredCurrency) {
  const normalized = typeof preferredCurrency === 'string' ? preferredCurrency.trim().toUpperCase() : ''
  if (!supportedCodes.has(normalized)) {
    throw new ApiError('http', 400, 'Select a supported reporting currency.')
  }
  const result = await api('/auth/preferences', {
    method: 'PUT',
    body: { preferredCurrency: normalized },
  })
  if (result?.success !== true || typeof result.user?.preferredCurrency !== 'string') {
    throw new ApiError('invalid-response')
  }
  return result.user
}
