import type { CreatedLink } from '../api/links'
import { statsPath } from './stats-token'

const INK = [22, 21, 19] as const
const MUTED = [117, 113, 106] as const
const ACCENT = [232, 80, 31] as const

export async function downloadStatsPdf(link: CreatedLink): Promise<void> {
  const { jsPDF } = await import('jspdf')
  const analyticsUrl = new URL(
    statsPath(link.code, link.manageToken),
    window.location.origin,
  ).toString()

  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const margin = 56
  const maxWidth = doc.internal.pageSize.getWidth() - margin * 2
  let y = margin

  const addSection = (
    label: string,
    value: string,
    options: { mono?: boolean; link?: string } = {},
  ) => {
    const { mono = true, link } = options

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9)
    doc.setTextColor(...MUTED)
    doc.text(label.toUpperCase(), margin, y)
    y += 16

    doc.setFont(mono ? 'courier' : 'helvetica', 'normal')
    doc.setFontSize(11)
    doc.setTextColor(...INK)
    const lines = doc.splitTextToSize(value, maxWidth) as string[]
    doc.text(lines, margin, y)

    if (link) {
      const width = Math.max(...lines.map((line) => doc.getTextWidth(line)))
      doc.link(margin, y - 10, width, lines.length * 14, { url: link })
    }

    y += lines.length * 14 + 18
  }

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(22)
  doc.setTextColor(...INK)
  doc.text('Short link details', margin, y)
  y += 14

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(11)
  doc.setTextColor(...MUTED)
  doc.text('Keep this file to view your link analytics in the future.', margin, y)
  y += 34

  addSection('Short link', link.shortUrl, { link: link.shortUrl })
  addSection('Analytics link', analyticsUrl, { link: analyticsUrl })
  addSection('Management token', link.manageToken)
  addSection(
    'Expires',
    link.expiresAt ? new Date(link.expiresAt).toLocaleString() : 'Never',
    { mono: false },
  )
  addSection('Created', new Date().toLocaleString(), { mono: false })

  doc.setDrawColor(...MUTED)
  doc.setLineWidth(0.5)
  doc.line(margin, y - 8, margin + maxWidth, y - 8)

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9)
  doc.setTextColor(...ACCENT)
  const note = doc.splitTextToSize(
    'Keep this file private. Anyone with the token or analytics link can view the stats. The management token is shown only once and cannot be recovered.',
    maxWidth,
  ) as string[]
  doc.text(note, margin, y + 8)

  doc.save(`short-link-${link.code}-details.pdf`)
}
