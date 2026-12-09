const MAX_URL_LENGTH = 2048

export function normalizeUrl(raw: string): string {
  const trimmed = raw.trim()

  if (!trimmed) {
    throw new Error('Paste a URL first.')
  }

  const hasScheme = /^[a-z][a-z\d+.-]*:\/\//i.test(trimmed)
  const candidate = hasScheme ? trimmed : `https://${trimmed}`

  if (candidate.length > MAX_URL_LENGTH) {
    throw new Error(`URLs can be at most ${MAX_URL_LENGTH} characters.`)
  }

  let parsed: URL

  try {
    parsed = new URL(candidate)
  } catch {
    throw new Error("That doesn't look like a valid URL.")
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http and https links are supported.')
  }

  return parsed.toString()
}
