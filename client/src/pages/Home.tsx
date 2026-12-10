import { useEffect, useRef, useState, type FormEvent } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Link } from 'react-router-dom'
import {
  createLink,
  type CreateLinkPayload,
  type CreatedLink,
} from '../api/links'
import { Footer, LinkIcon, Topbar } from '../components/layout'
import { copyToClipboard } from '../lib/clipboard'
import { formatDateTime } from '../lib/format'
import { downloadStatsPdf } from '../lib/stats-pdf'
import { statsPath } from '../lib/stats-token'
import { normalizeUrl } from '../lib/url'

const ALIAS_PATTERN = /^[a-zA-Z0-9_-]{3,32}$/

function localDateTimeValue(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

type CopiedField = 'link' | 'token' | null

function Home() {
  const [url, setUrl] = useState('')
  const [alias, setAlias] = useState('')
  const [expiresAt, setExpiresAt] = useState('')
  const [showOptions, setShowOptions] = useState(false)
  const [downloadPdf, setDownloadPdf] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<CreatedLink | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [copied, setCopied] = useState<CopiedField>(null)
  const [showQr, setShowQr] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const copyTimer = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (copyTimer.current) {
        window.clearTimeout(copyTimer.current)
      }
    }
  }, [])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (isSubmitting) {
      return
    }

    setError(null)
    setCopied(null)

    let target: string
    let expiresAtIso: string | undefined
    const trimmedAlias = alias.trim()

    try {
      target = normalizeUrl(url)

      if (trimmedAlias && !ALIAS_PATTERN.test(trimmedAlias)) {
        throw new Error(
          'Alias must be 3 to 32 characters: letters, digits, - or _.',
        )
      }

      if (expiresAt) {
        const parsed = new Date(expiresAt)

        if (Number.isNaN(parsed.getTime())) {
          throw new Error('Enter a valid expiry date.')
        }
        if (parsed.getTime() <= Date.now()) {
          throw new Error('Expiry must be in the future.')
        }

        expiresAtIso = parsed.toISOString()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Enter a valid URL.')
      inputRef.current?.focus()
      return
    }

    const payload: CreateLinkPayload = { url: target }
    if (trimmedAlias) payload.alias = trimmedAlias
    if (expiresAtIso) payload.expiresAt = expiresAtIso

    setIsSubmitting(true)
    setResult(null)
    setShowQr(false)

    try {
      const created = await createLink(payload)
      setResult(created)

      if (downloadPdf) {
        void downloadStatsPdf(created)
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not shorten that link.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleCopy(field: Exclude<CopiedField, null>) {
    if (!result) {
      return
    }

    const text = field === 'link' ? result.shortUrl : result.manageToken

    try {
      await copyToClipboard(text)
      setCopied(field)

      if (copyTimer.current) {
        window.clearTimeout(copyTimer.current)
      }

      copyTimer.current = window.setTimeout(() => setCopied(null), 1800)
    } catch {
      setError(
        'Could not copy automatically. Select the text and copy it manually.',
      )
    }
  }

  return (
    <div className="page">
      <Topbar />

      <main className="main">
        <section className="hero">
          <h1>
            Long link in.
            <br />
            <span className="hero-quiet">Short link out.</span>
          </h1>
          <p>
            Paste any URL and get a compact link with built-in analytics — no
            account needed.
          </p>
        </section>

        <form className="shorten-form" onSubmit={handleSubmit} noValidate>
          <label className="sr-only" htmlFor="url-input">
            Long URL
          </label>
          <div className={`field${error ? ' field--error' : ''}`}>
            <span className="field-icon">
              <LinkIcon />
            </span>
            <input
              id="url-input"
              ref={inputRef}
              type="url"
              inputMode="url"
              placeholder="https://example.com/a/very/long/link"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              autoComplete="url"
              spellCheck={false}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'form-error' : undefined}
            />
            <button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Shortening…' : 'Shorten'}
            </button>
          </div>

          <div className="form-options">
            <button
              type="button"
              className="options-toggle"
              onClick={() => setShowOptions((value) => !value)}
              aria-expanded={showOptions}
              aria-controls="shorten-options"
            >
              Custom alias, expiry &amp; PDF
              <span
                className={`chevron${showOptions ? ' chevron--open' : ''}`}
                aria-hidden="true"
              >
                ⌄
              </span>
            </button>

            {showOptions && (
              <div className="options-panel" id="shorten-options">
                <label className="option-field" htmlFor="alias-input">
                  <span>
                    Custom alias <em>optional</em>
                  </span>
                  <div className="alias-input">
                    <span className="alias-prefix">/</span>
                    <input
                      id="alias-input"
                      value={alias}
                      onChange={(event) => setAlias(event.target.value)}
                      placeholder="spring-sale"
                      autoComplete="off"
                      spellCheck={false}
                    />
                  </div>
                  <span className="option-hint">
                    3–32 characters: letters, digits, - or _
                  </span>
                </label>

                <label className="option-field" htmlFor="expiry-input">
                  <span>
                    Expires <em>optional</em>
                  </span>
                  <input
                    id="expiry-input"
                    type="datetime-local"
                    value={expiresAt}
                    min={localDateTimeValue(new Date())}
                    onChange={(event) => setExpiresAt(event.target.value)}
                  />
                  <span className="option-hint">
                    Leave empty for a link that never expires.
                  </span>
                </label>

                <label className="option-checkbox" htmlFor="pdf-input">
                  <input
                    id="pdf-input"
                    type="checkbox"
                    checked={downloadPdf}
                    onChange={(event) => setDownloadPdf(event.target.checked)}
                  />
                  <span>
                    Download a PDF with the link &amp; token
                    <span className="option-hint">
                      Keep it to view analytics later — the token is shown only
                      once.
                    </span>
                  </span>
                </label>
              </div>
            )}
          </div>

          {error && (
            <p className="form-error" id="form-error" role="alert">
              {error}
            </p>
          )}
        </form>

        <div className="home-secondary">
          <span>Already have a short link?</span>
          <Link className="button button--small" to="/stats">
            View analytics
          </Link>
        </div>

        <div className="result-slot" aria-live="polite">
          {result && (
            <section className="result">
              <span className="result-label">Your short link</span>
              <div className="result-row">
                <a
                  className="result-link"
                  href={result.shortUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  {result.shortUrl}
                </a>
                <button
                  type="button"
                  className={`copy-button${copied === 'link' ? ' copy-button--done' : ''}`}
                  onClick={() => handleCopy('link')}
                >
                  {copied === 'link' ? 'Copied' : 'Copy'}
                </button>
              </div>

              <div className="result-actions">
                <a
                  className="button button--primary"
                  href={statsPath(result.code, result.manageToken)}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open analytics
                </a>
                <button
                  type="button"
                  className="button"
                  onClick={() => setShowQr((value) => !value)}
                  aria-expanded={showQr}
                >
                  {showQr ? 'Hide QR code' : 'Show QR code'}
                </button>
                <button
                  type="button"
                  className="button"
                  onClick={() => handleCopy('token')}
                >
                  {copied === 'token' ? 'Token copied' : 'Copy token'}
                </button>
                <button
                  type="button"
                  className="button"
                  onClick={() => void downloadStatsPdf(result)}
                >
                  Download PDF
                </button>
              </div>

              {result.expiresAt && (
                <p className="result-meta">
                  Expires {formatDateTime(result.expiresAt)}
                </p>
              )}

              {showQr && (
                <div className="qr-wrap">
                  <QRCodeSVG
                    value={result.shortUrl}
                    size={168}
                    marginSize={2}
                    bgColor="#ffffff"
                    fgColor="#161513"
                    title={`QR code for ${result.shortUrl}`}
                  />
                </div>
              )}

              <p className="token-note">
                Save the analytics link or token now — or download the PDF — the
                management token is shown only once and cannot be recovered.
              </p>
            </section>
          )}
        </div>
      </main>

      <Footer />
    </div>
  )
}

export default Home
