import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../auth'

/** The website frame every page sits in: header with brand and account, then the page. */
export function AppShell({ children }: { children: ReactNode }) {
  const { user, isPhotographer, signOut } = useAuth()

  return (
    <div className="shell">
      <header className="site-header">
        <div className="container header-row">
          <Link to="/" className="logo">
            <span className="logo-mark" aria-hidden="true">
              ✦
            </span>
            Hello Kalyani
          </Link>
          <nav className="header-nav" aria-label="Account">
            {user ? (
              <>
                {isPhotographer && (
                  <Link to="/photographer" className="header-link">
                    My photographer page
                  </Link>
                )}
                {user.isAdmin && (
                  <Link to="/admin" className="header-link">
                    Admin
                  </Link>
                )}
                <span className="header-user">{user.email}</span>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => void signOut()}>
                  Sign out
                </button>
              </>
            ) : (
              <Link to="/sign-in" className="btn btn-outline btn-sm">
                Sign in
              </Link>
            )}
          </nav>
        </div>
      </header>
      <main className="site-main">{children}</main>
      <footer className="site-footer">
        <div className="container">
          <nav className="legal-links" aria-label="Policies">
          <Link to="/privacy">Privacy</Link>
          <Link to="/terms">Terms</Link>
          <Link to="/refunds">Refunds</Link>
          <Link to="/contact">Contact</Link>
        </nav>
          <span>© {new Date().getFullYear()} Besyd</span>
        </div>
      </footer>
    </div>
  )
}
