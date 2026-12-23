import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mockApi, renderApp } from '../test-utils'

const user = { id: 'u1', email: 'anu@example.com', createdAt: '2026-12-16T10:00:00Z' }
const codeSent = (email = 'anu@example.com', devCode?: string) => ({
  status: 200,
  body: { email, expiresInSeconds: 600, resendInSeconds: 30, devCode },
})

afterEach(() => vi.unstubAllGlobals())

describe('A1 sign-in screen', () => {
  it('emails a code, signs in with it, and shows the signed-in page', async () => {
    const calls = mockApi({
      '/auth/me': () => ({ status: 401, body: { message: 'Unauthorized' } }),
      '/events': () => ({ status: 200, body: { events: [] } }),
      '/auth/otp/request': () => codeSent('anu@example.com', '123456'),
      '/auth/otp/verify': () => ({ status: 200, body: { user, isNewUser: true } }),
    })
    renderApp('/sign-in')

    await userEvent.type(await screen.findByLabelText('Email address'), '  anu@example.com ')
    await userEvent.click(screen.getByRole('button', { name: 'Send code' }))

    expect(await screen.findByText('Check your email')).toBeInTheDocument()
    expect(screen.getByText('123456')).toBeInTheDocument() // dev hint
    expect(calls.find((c) => c.path === '/auth/otp/request')!.body).toEqual({ email: 'anu@example.com' })

    await userEvent.type(screen.getByLabelText('6-digit code'), '123456')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByRole('heading', { name: 'My events' })).toBeInTheDocument()
    expect(calls.find((c) => c.path === '/auth/otp/verify')!.body).toEqual({
      email: 'anu@example.com',
      code: '123456',
    })
  })

  it("shows the API's message for an invalid email", async () => {
    mockApi({
      '/auth/me': () => ({ status: 401 }),
      '/events': () => ({ status: 200, body: { events: [] } }),
      '/auth/otp/request': () => ({ status: 400, body: { message: 'Enter a valid email address.' } }),
    })
    renderApp('/sign-in')
    await userEvent.type(await screen.findByLabelText('Email address'), 'anu@')
    await userEvent.click(screen.getByRole('button', { name: 'Send code' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter a valid email address.')
  })

  it("shows the API's message for a wrong code", async () => {
    mockApi({
      '/auth/me': () => ({ status: 401 }),
      '/events': () => ({ status: 200, body: { events: [] } }),
      '/auth/otp/request': () => codeSent(),
      '/auth/otp/verify': () => ({
        status: 400,
        body: { message: 'The code is incorrect or has expired. Request a new code.' },
      }),
    })
    renderApp('/sign-in')
    await userEvent.type(await screen.findByLabelText('Email address'), 'anu@example.com')
    await userEvent.click(screen.getByRole('button', { name: 'Send code' }))
    await userEvent.type(await screen.findByLabelText('6-digit code'), '000000')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('The code is incorrect or has expired')
  })

  it('sends a signed-in visitor straight to the home page, and sign-out returns to the public front page', async () => {
    mockApi({
      '/auth/me': () => ({ status: 200, body: { user } }),
      '/events': () => ({ status: 200, body: { events: [] } }),
      '/auth/sign-out': () => ({ status: 204 }),
    })
    renderApp('/sign-in')
    expect(await screen.findByRole('heading', { name: 'My events' })).toBeInTheDocument()
    expect(screen.getByText('anu@example.com')).toBeInTheDocument() // header
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(await screen.findByRole('heading', { name: 'A place to invite everyone to your celebration.' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sign in' })).toBeInTheDocument()
  })
})

describe('Sign in with Google', () => {
  it('offers only Google in production, with no email code', async () => {
    mockApi({
      '/auth/me': () => ({ status: 401, body: { message: 'Unauthorized' } }),
      '/auth/providers': () => ({ status: 200, body: { google: true, email: false } }),
    })
    renderApp('/sign-in')
    expect(await screen.findByRole('link', { name: /Continue with Google/ })).toHaveAttribute('href', '/api/auth/oidc/google/login')
    expect(screen.queryByLabelText('Email address')).not.toBeInTheDocument()
    expect(screen.queryByText(/or use an email code/)).not.toBeInTheDocument()
  })

  it('says so when Google sign-in did not finish', async () => {
    mockApi({
      '/auth/me': () => ({ status: 401, body: { message: 'Unauthorized' } }),
      '/auth/providers': () => ({ status: 200, body: { google: true, email: false } }),
    })
    renderApp('/sign-in?error=google')
    expect(await screen.findByRole('alert')).toHaveTextContent('Google sign-in did not finish')
  })

  it('falls back to an email code while developing without Google keys', async () => {
    mockApi({
      '/auth/me': () => ({ status: 401, body: { message: 'Unauthorized' } }),
      '/auth/providers': () => ({ status: 200, body: { google: false, email: true } }),
    })
    renderApp('/sign-in')
    expect(await screen.findByLabelText('Email address')).toBeInTheDocument()
    expect(screen.getByText(/Google sign-in appears here once its keys are set/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Continue with Google/ })).not.toBeInTheDocument()
  })
})
