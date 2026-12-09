import { request } from './http'

export type CreateLinkPayload = {
  url: string
  alias?: string
  expiresAt?: string
}

export type CreatedLink = {
  code: string
  shortUrl: string
  expiresAt: string | null
  manageToken: string
}

export function createLink(payload: CreateLinkPayload): Promise<CreatedLink> {
  return request<CreatedLink>('/api/v1/links', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}
