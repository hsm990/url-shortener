import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

export function LinkIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M10.5 13.5a4 4 0 0 0 5.66 0l2.84-2.84a4 4 0 0 0-5.66-5.66l-1.42 1.42" />
      <path d="M13.5 10.5a4 4 0 0 0-5.66 0L5 13.34a4 4 0 0 0 5.66 5.66l1.42-1.42" />
    </svg>
  )
}

export function BrandIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="12"
      height="12"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9 15l6-6" />
      <path d="M11 6l1-1a4 4 0 0 1 6 6l-1 1" />
      <path d="M13 18l-1 1a4 4 0 0 1-6-6l1-1" />
    </svg>
  )
}

export function Topbar({ note = 'URL shortener' }: { note?: string }) {
  return (
    <header className="topbar">
      <Link className="brand" to="/">
        <span className="brand-mark" aria-hidden="true">
          <BrandIcon />
        </span>
        short<span className="brand-dot">.</span>
      </Link>
      <span className="topbar-note">{note}</span>
    </header>
  )
}

export function Footer({ children }: { children?: ReactNode }) {
  return (
    <footer className="footer">
      {children ?? (
        <>
          <span>Only http and https links are supported.</span>
          <span>
            Press <kbd>Enter</kbd> to shorten
          </span>
        </>
      )}
    </footer>
  )
}
