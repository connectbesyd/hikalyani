import type { ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { useAuth } from './auth'
import { EventBuilder } from './pages/EventBuilder'
import { EventHome } from './pages/EventHome'
import { Home } from './pages/Home'
import { Admin } from './pages/Admin'
import { Invite } from './pages/Invite'
import { Contact, Privacy, Refunds, Terms } from './pages/Legal'
import { Landing } from './pages/Landing'
import { PartnerEditor } from './pages/PartnerEditor'
import { PartnerInbox } from './pages/PartnerInbox'
import { PartnerPage } from './pages/PartnerPage'
import { Photographers } from './pages/Photographers'
import { WishesPage } from './pages/WishesPage'
import { NewEvent } from './pages/NewEvent'
import { SignIn } from './pages/SignIn'

/** Photographer accounts do not create events: send them to their own page. */
function HostOnly({ children }: { children: ReactNode }) {
  const { isPhotographer } = useAuth()
  return isPhotographer ? <Navigate to="/photographer" replace /> : <>{children}</>
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  if (user === undefined) return <p className="loading">Loading…</p>
  if (!user) return <Navigate to="/sign-in" replace />
  return children
}

/** The front page: visitors see the public landing page; signed-in hosts see their events. */
function HomeOrLanding() {
  const { user } = useAuth()
  if (user === undefined) return <p className="loading">Loading…</p>
  return user ? <Home /> : <Landing />
}

export default function App() {
  return (
    <Routes>
      <Route path="/sign-in" element={<SignIn />} />
      <Route path="/privacy" element={<Privacy />} />
      <Route path="/terms" element={<Terms />} />
      <Route path="/refunds" element={<Refunds />} />
      <Route path="/contact" element={<Contact />} />
      <Route path="/" element={<HomeOrLanding />} />
      {/* Photographers: the public directory and pages, and each photographer's own page. */}
      <Route path="/photographers" element={<Photographers />} />
      <Route path="/p/:slug" element={<PartnerPage />} />
      <Route
        path="/photographer"
        element={
          <RequireAuth>
            <PartnerEditor />
          </RequireAuth>
        }
      />
      <Route
        path="/photographer/inbox"
        element={
          <RequireAuth>
            <PartnerInbox />
          </RequireAuth>
        }
      />
      <Route
        path="/admin"
        element={
          <RequireAuth>
            <Admin />
          </RequireAuth>
        }
      />
      <Route
        path="/events/new"
        element={
          <RequireAuth>
            <HostOnly>
              <NewEvent />
            </HostOnly>
          </RequireAuth>
        }
      />
      <Route
        path="/events/:id"
        element={
          <RequireAuth>
            <EventHome />
          </RequireAuth>
        }
      />
      <Route
        path="/events/:id/edit/:step?"
        element={
          <RequireAuth>
            <EventBuilder />
          </RequireAuth>
        }
      />
      {/* What guests open, e.g. /revanth-weds-athira-24-01-27: no sign-in. Ranks below every fixed route above. */}
      <Route path="/:slug" element={<Invite />} />
      <Route path="/:slug/wishes" element={<WishesPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
