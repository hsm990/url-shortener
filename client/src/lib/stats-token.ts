const CODE_PATTERN = /^[a-zA-Z0-9_-]{3,32}$/

export function tokenFromHash(hash: string): string | null {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash
  if (!raw) return null

  const token = new URLSearchParams(raw).get('token')?.trim()
  return token ? token : null
}

export function statsPath(code: string, token: string): string {
  return `/stats/${encodeURIComponent(code)}#token=${encodeURIComponent(token)}`
}

export function parseLinkInput(
  raw: string,
): { code: string; token: string | null } | null {
  const trimmed = raw.trim()
  if (!trimmed) return null

  let path = trimmed
  let hash = ''

  if (/^[a-z][a-z\d+.-]*:\/\//i.test(trimmed)) {
    let parsed: URL

    try {
      parsed = new URL(trimmed)
    } catch {
      return null
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null
    }

    path = parsed.pathname
    hash = parsed.hash
  }

  let code = path.replace(/^\/+/, '').replace(/^stats\//i, '')
  code = code.split('/')[0] ?? ''

  if (!CODE_PATTERN.test(code)) return null

  return { code, token: tokenFromHash(hash) }
}
