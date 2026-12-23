import { useState } from 'react'

/** The full address a guest opens, e.g. https://…/revanth-weds-athira-24-01-27 */
export const inviteUrl = (path: string) => `${window.location.origin}${path}`

/**
 * A WhatsApp link with the message filled in. With a phone number it opens
 * that chat; a 10-digit number is taken as Indian (+91).
 */
export function whatsappUrl(text: string, phone?: string | null): string {
  let digits = phone?.replace(/\D/g, '') ?? ''
  if (digits.length === 10) digits = `91${digits}`
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
}

/** Copies the link; says so for a moment. */
export function CopyLinkButton({ path, label = 'Copy link' }: { path: string; label?: string }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl(path))
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('Copy this link:', inviteUrl(path))
    }
  }
  return (
    <button type="button" className="btn btn-outline btn-sm" onClick={() => void copy()}>
      {copied ? '✓ Copied' : label}
    </button>
  )
}

/** Shown while the event is a draft: the link works for guests only after publishing. */
export function NotPublishedNote({ published }: { published: boolean }) {
  if (published) return null
  return (
    <p className="note">
      Guests can open the link once you publish the invitation (step 5). Until then, use{' '}
      <strong>Preview</strong> to see exactly what guests will see.
    </p>
  )
}
