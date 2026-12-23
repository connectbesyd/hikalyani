import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { AppShell } from '../components/AppShell'
import { COMPANY } from './company'

export function LegalPage({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <AppShell>
      <article className="container page legal">
        <Link to="/" className="back-link">
          ← Home
        </Link>
        <h1>{title}</h1>
        <p className="muted">Last updated {COMPANY.lastUpdated}</p>
        {intro && <p className="lead">{intro}</p>}
        {children}
      </article>
    </AppShell>
  )
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2>{title}</h2>
      {children}
    </section>
  )
}
