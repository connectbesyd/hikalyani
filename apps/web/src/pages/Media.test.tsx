import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { CreditRequest, EventMedia, InvitePage } from '../api'
import { fromIstInput, toIstInput } from '../events/media'
import { youtubeEmbed } from '../partners/partners'
import { draft, mockApi, renderApp, testUser } from '../test-utils'

afterEach(() => vi.unstubAllGlobals())

const signedIn = { '/auth/me': () => ({ status: 200, body: { user: testUser } }) }
const media = (over: Partial<EventMedia> = {}): EventMedia => ({
  albumUrl: null,
  streamUrl: null,
  streamStartsAt: null,
  showAlbum: true,
  showStream: true,
  ...over,
})

describe('India time in a date-and-time field', () => {
  it('converts both ways', () => {
    expect(toIstInput('2027-01-24T04:30:00.000Z')).toBe('2027-01-24T10:00')
    expect(toIstInput(null)).toBe('')
    expect(fromIstInput('2027-01-24T10:00')).toBe('2027-01-24T10:00:00+05:30')
    expect(fromIstInput('')).toBeNull()
  })

  it('finds the video in YouTube links, live links included', () => {
    expect(youtubeEmbed('https://www.youtube.com/live/abc123xyz?feature=share')).toBe('https://www.youtube-nocookie.com/embed/abc123xyz')
    expect(youtubeEmbed('https://youtu.be/abc123xyz')).toBe('https://www.youtube-nocookie.com/embed/abc123xyz')
    expect(youtubeEmbed('https://fb.watch/abc')).toBeNull()
    expect(youtubeEmbed('https://evil.example/watch?v=abc123xyz')).toBeNull()
  })
})

describe("The host's album and live stream page", () => {
  it('saves the links with the start in India time, and the two switches', async () => {
    let current = media()
    const calls = mockApi({
      ...signedIn,
      'GET /events/:id': () => ({ status: 200, body: draft() }),
      'GET /events/:id/media': () => ({ status: 200, body: current }),
      'PUT /events/:id/media': (body) => {
        current = media({
          albumUrl: (body.albumUrl as string) || null,
          streamUrl: (body.streamUrl as string) || null,
          streamStartsAt: body.streamStartsAt ? new Date(String(body.streamStartsAt)).toISOString() : null,
          showAlbum: !!body.showAlbum,
          showStream: !!body.showStream,
        })
        return { status: 200, body: current }
      },
    })
    renderApp('/events/e1/edit/media')
    const form = await screen.findByRole('form', { name: 'Album and live stream' })
    await userEvent.type(within(form).getByLabelText('Stream link'), 'https://youtu.be/abc123xyz')
    fireEvent.change(within(form).getByLabelText('Starts at (India time)'), { target: { value: '2027-01-24T10:00' } })
    await userEvent.type(within(form).getByLabelText('Album link'), 'https://drive.google.com/drive/folders/1Ab')
    await userEvent.click(within(form).getByRole('checkbox', { name: /Show the album button/ }))
    await userEvent.click(within(form).getByRole('button', { name: 'Save' }))

    expect(calls.find((c) => c.method === 'PUT')!.body).toEqual({
      streamUrl: 'https://youtu.be/abc123xyz',
      streamStartsAt: '2027-01-24T10:00:00+05:30',
      albumUrl: 'https://drive.google.com/drive/folders/1Ab',
      showStream: true,
      showAlbum: false,
    })
    expect(await within(form).findByRole('status')).toHaveTextContent('Saved')
  })

  it('shows what the photographer shared, and why a link was refused', async () => {
    const calls = mockApi({
      ...signedIn,
      'GET /events/:id': () => ({ status: 200, body: draft() }),
      'GET /events/:id/media': () => ({
        status: 200,
        body: media({ albumUrl: 'https://drive.google.com/x', streamUrl: 'https://youtu.be/abc123xyz', streamStartsAt: '2027-01-24T04:30:00.000Z' }),
      }),
      'PUT /events/:id/media': () => ({
        status: 400,
        body: { statusCode: 400, message: ['albumUrl: Paste an https link from Google Drive or Google Photos'] },
      }),
    })
    renderApp('/events/e1/edit/media')
    const form = await screen.findByRole('form', { name: 'Album and live stream' })
    expect(within(form).getByLabelText('Stream link')).toHaveValue('https://youtu.be/abc123xyz')
    expect(within(form).getByLabelText('Starts at (India time)')).toHaveValue('2027-01-24T10:00')
    await userEvent.clear(within(form).getByLabelText('Album link'))
    await userEvent.type(within(form).getByLabelText('Album link'), 'https://dropbox.com/x')
    await userEvent.click(within(form).getByRole('button', { name: 'Save' }))
    expect(await within(form).findByText('Paste an https link from Google Drive or Google Photos')).toBeInTheDocument()
    expect(calls.some((c) => c.method === 'PUT')).toBe(true)
  })
})

describe("The photographer's links for an accepted event", () => {
  const request = (over: Partial<CreditRequest> = {}): CreditRequest => ({
    eventId: 'e1',
    title: 'Revanth weds Athira',
    firstDate: '2027-01-24',
    status: 'accepted',
    albumUrl: null,
    streamUrl: null,
    streamStartsAt: null,
    ...over,
  })

  it('saves the album and stream, and only for events they accepted', async () => {
    const calls = mockApi({
      ...signedIn,
      'GET /partners/me/enquiries': () => ({ status: 200, body: { enquiries: [], unread: 0 } }),
      'GET /partners/me/requests': () => ({
        status: 200,
        body: { requests: [request(), request({ eventId: 'e2', title: 'Housewarming', status: 'pending' })] },
      }),
      'PUT /partners/me/requests/:id/links': (body) => ({ status: 200, body }),
    })
    renderApp('/photographer/inbox')
    const form = await screen.findByRole('form', { name: 'Links for Revanth weds Athira' })
    // The pending one has no links form yet.
    expect(screen.queryByRole('form', { name: 'Links for Housewarming' })).not.toBeInTheDocument()

    await userEvent.type(within(form).getByLabelText(/Photo album/), 'https://drive.google.com/drive/folders/1Ab')
    await userEvent.type(within(form).getByLabelText(/Live stream/), 'https://youtu.be/abc123xyz')
    fireEvent.change(within(form).getByLabelText(/Stream starts/), { target: { value: '2027-01-24T10:00' } })
    await userEvent.click(within(form).getByRole('button', { name: 'Save links' }))
    expect(calls.find((c) => c.method === 'PUT')).toMatchObject({
      path: '/partners/me/requests/e1/links',
      body: {
        albumUrl: 'https://drive.google.com/drive/folders/1Ab',
        streamUrl: 'https://youtu.be/abc123xyz',
        streamStartsAt: '2027-01-24T10:00:00+05:30',
      },
    })
    expect(await within(form).findByRole('status')).toHaveTextContent('Saved')
  })
})

describe('The live stream and album on the invitation', () => {
  const TOKEN = 'revanth-weds-athira-24-01-27'
  const base = (m: InvitePage['media']): InvitePage => ({
    preview: false,
    event: {
      ...draft(),
      type: 'wedding',
      typeLabel: 'Wedding',
      title: 'Revanth weds Athira',
      name1: 'Revanth',
      name2: 'Athira',
      welcomeLine: null,
      message: null,
      replyBy: null,
      contactPhone: null,
      hero: null,
      gallery: [],
      showCountdown: false,
    },
    wishes: [],
    photographer: null,
    media: m,
    functions: [],
  })
  const open = (m: InvitePage['media']) => {
    mockApi({
      '/auth/me': () => ({ status: 401, body: { message: 'Unauthorized' } }),
      'GET /invites/:token': () => ({ status: 200, body: base(m) }),
    })
    renderApp(`/${TOKEN}`)
  }
  const iso = (offsetHours: number) => new Date(Date.now() + offsetHours * 3_600_000).toISOString()

  it('announces a stream that has not started, without showing the video yet', async () => {
    open({ stream: { url: 'https://youtu.be/abc123xyz', startsAt: iso(48) }, albumUrl: null })
    const section = await screen.findByRole('region', { name: 'Watch Live' })
    expect(within(section).getByText(/The live stream starts .* Come back then to watch\./)).toBeInTheDocument()
    expect(document.querySelector('iframe')).toBeNull()
    expect(within(section).queryByRole('link')).not.toBeInTheDocument()
  })

  it('plays the stream once it has started, with a link that always works', async () => {
    open({ stream: { url: 'https://youtu.be/abc123xyz', startsAt: iso(-1) }, albumUrl: null })
    const section = await screen.findByRole('region', { name: 'Watch Live' })
    expect(within(section).getByText('The celebration is live now.')).toBeInTheDocument()
    expect(document.querySelector('iframe')!.getAttribute('src')).toBe('https://www.youtube-nocookie.com/embed/abc123xyz')
    expect(within(section).getByRole('link', { name: /Open the stream/ })).toHaveAttribute('href', 'https://youtu.be/abc123xyz')
  })

  it('offers the recording afterwards, and a plain link for a stream that cannot be embedded', async () => {
    open({ stream: { url: 'https://fb.watch/abc', startsAt: iso(-48) }, albumUrl: null })
    const section = await screen.findByRole('region', { name: 'Watch Live' })
    expect(within(section).getByText('Watch the recording of the celebration.')).toBeInTheDocument()
    expect(document.querySelector('iframe')).toBeNull()
    expect(within(section).getByRole('link', { name: /Open the stream/ })).toHaveAttribute('rel', 'noopener noreferrer')
  })

  it('shows a stream with no start time as live, and the album as a button', async () => {
    open({ stream: { url: 'https://youtu.be/abc123xyz', startsAt: null }, albumUrl: 'https://drive.google.com/drive/folders/1Ab' })
    expect(await screen.findByText('The celebration is live now.')).toBeInTheDocument()
    const album = screen.getByRole('region', { name: 'The Album' })
    expect(within(album).getByRole('link', { name: /Open the album/ })).toHaveAttribute('href', 'https://drive.google.com/drive/folders/1Ab')
  })

  it('shows neither when there is no link', async () => {
    open({ stream: null, albumUrl: null })
    await screen.findByRole('heading', { level: 1 })
    expect(screen.queryByRole('region', { name: 'Watch Live' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'The Album' })).not.toBeInTheDocument()
  })
})
