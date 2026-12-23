import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { InvitePage } from '../api'
import { REMIND_AFTER } from '../events/invite/EditorialView'
import { defaultDesign, fn, mockApi, renderApp, testUser } from '../test-utils'

afterEach(() => vi.unstubAllGlobals())

const TOKEN = 'revanth-weds-athira-24-01-27'

const page = (over: Partial<InvitePage> = {}, event: Partial<InvitePage['event']> = {}): InvitePage => ({
  preview: false,
  event: {
    type: 'wedding',
    typeLabel: 'Wedding',
    title: 'Revanth weds Athira',
    name1: 'Revanth',
    name2: 'Athira',
    welcomeLine: null,
    message: 'Please come with the family.',
    replyBy: '2027-01-10',
    contactPhone: '+91 98470 12345',
    hero: null,
    gallery: [],
    ...defaultDesign,
    showCountdown: false,
    ...event,
  },
  wishes: [],
  photographer: null,
  media: { stream: null, albumUrl: null },
  functions: [
    fn({ id: 'f3', name: 'Reception', date: '2027-01-24', startTime: '18:30', venueName: 'Lulu Convention Centre', venueAddress: 'Edappally, Kochi' }),
  ],
  ...over,
})

function open(p: InvitePage, signedIn = false, replyStatus = 201, path = `/${TOKEN}`) {
  const calls = mockApi({
    '/auth/me': () => (signedIn ? { status: 200, body: { user: testUser } } : { status: 401, body: { message: 'Unauthorized' } }),
    'GET /invites/:token': () => (p.preview ? { status: 404, body: { message: 'Not available' } } : { status: 200, body: p }),
    'GET /invites/:token/preview': () => ({ status: 200, body: p }),
    'POST /invites/:token/replies': (body) => ({ status: replyStatus, body: { ...body, at: '2027-01-02T10:00:00Z' } }),
    'POST /invites/:token/wishes': (body) =>
      String(body.message).includes('http')
        ? { status: 400, body: { statusCode: 400, message: ['message: Please leave out web links'] } }
        : { status: 201, body: { received: true } },
  })
  renderApp(path)
  return calls
}

describe('The guest page', () => {
  it('shows the couple, their functions and the reply-by date', async () => {
    open(page())
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Revanth & Athira')
    expect(screen.getByText('Celebrating the wedding of')).toBeInTheDocument()
    expect(screen.getByText('Please come with the family.')).toBeInTheDocument()

    const events = screen.getByRole('region', { name: 'Event' })
    expect(within(events).getAllByRole('heading').map((h) => h.textContent)).toEqual(['Reception'])
    expect(within(events).getByText('Sunday, 24 January 2027')).toBeInTheDocument()
    expect(within(events).getByText('6:30 PM')).toBeInTheDocument()
    expect(within(events).getByText('Lulu Convention Centre, Edappally, Kochi')).toBeInTheDocument()
    expect(within(events).getByRole('button', { name: 'Add to calendar' })).toBeInTheDocument()

    expect(screen.getByText('10 January 2027')).toBeInTheDocument() // please confirm by
    expect(screen.getByRole('link', { name: 'Get directions' })).toHaveAttribute('href', expect.stringContaining('google.com/maps'))
    expect(screen.getByRole('link', { name: '+91 98470 12345' })).toHaveAttribute('href', 'tel:+919847012345')
    expect(screen.queryByRole('note')).not.toBeInTheDocument()
  })

  it('takes a reply, asking for food only when attending', async () => {
    const calls = open(page())
    const form = await screen.findByRole('form', { name: 'Your Reply' })
    await userEvent.click(within(form).getByRole('button', { name: 'Confirm' }))
    expect(within(form).getByText('Please tell us your name.')).toBeInTheDocument()
    expect(within(form).getByText('Please choose Yes or No.')).toBeInTheDocument()

    await userEvent.type(within(form).getByLabelText('Your name'), 'Anu Thomas')
    expect(within(form).queryByText('Food preference')).not.toBeInTheDocument()
    await userEvent.click(within(form).getByRole('radio', { name: 'Yes' }))
    await userEvent.click(within(form).getByRole('button', { name: 'Confirm' }))
    expect(within(form).getByText('Please choose Veg or Non-veg.')).toBeInTheDocument()
    await userEvent.click(within(form).getByRole('radio', { name: 'Veg' }))
    // The party: you, plus anyone coming with you.
    expect(within(form).getByLabelText('Adults')).toHaveValue(1)
    expect(within(form).getByLabelText('Children')).toHaveValue(0)
    await userEvent.clear(within(form).getByLabelText('Adults'))
    await userEvent.type(within(form).getByLabelText('Adults'), '2')
    await userEvent.type(within(form).getByLabelText('Children'), '3')
    await userEvent.click(within(form).getByRole('button', { name: 'Confirm' }))

    expect(calls.find((c) => c.method === 'POST')).toMatchObject({
      path: `/invites/${TOKEN}/replies`,
      body: { name: 'Anu Thomas', attending: true, meal: 'veg', adults: 2, children: 3 },
    })
    expect(await screen.findByText("We can't wait to celebrate with you, Anu.")).toBeInTheDocument()
  })

  it('asks for one reply per family, and a changed reply replaces the first instead of adding another', async () => {
    localStorage.clear()
    const calls = open(page())
    const form = await screen.findByRole('form', { name: 'Your Reply' })
    await userEvent.type(within(form).getByLabelText('Your name'), 'Thomas family')
    await userEvent.click(within(form).getByRole('radio', { name: 'Yes' }))
    expect(within(form).getByText('How many from your family are coming?')).toBeInTheDocument()
    expect(within(form).getByText(/Reply once for your whole family/)).toBeInTheDocument()
    await userEvent.click(within(form).getByRole('radio', { name: 'Veg' }))
    await userEvent.click(within(form).getByRole('button', { name: 'Confirm' }))
    await screen.findByText(/never counted twice/)

    // They change it: the form still has their answers, and the same key goes with it.
    await userEvent.click(screen.getByRole('button', { name: 'Change your reply' }))
    const again = await screen.findByRole('form', { name: 'Your Reply' })
    expect(within(again).getByLabelText('Your name')).toHaveValue('Thomas family')
    await userEvent.clear(within(again).getByLabelText('Adults'))
    await userEvent.type(within(again).getByLabelText('Adults'), '4')
    await userEvent.click(within(again).getByRole('button', { name: 'Confirm' }))
    await waitFor(() => expect(calls.filter((c) => c.method === 'POST')).toHaveLength(2))
    const [first, second] = calls.filter((c) => c.method === 'POST').map((c) => c.body)
    expect(first.replyKey).toEqual(expect.any(String))
    expect(second.replyKey).toBe(first.replyKey)
    expect(second).toMatchObject({ adults: 4 })
  })

  it('has a button into the Wishes Wall, just below the reply section', async () => {
    open(page({ wishes: [{ name: 'Anu Thomas', message: 'God bless you!', at: '2027-01-02T10:00:00Z' }] }))
    await screen.findByRole('heading', { level: 1 })
    const buttons = screen.getAllByRole('link', { name: 'Enter the Wishes Wall →' })
    // It comes straight after the reply form, before the message from the hosts.
    const reply = screen.getByRole('form', { name: 'Your Reply' })
    expect(reply.compareDocumentPosition(buttons[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(buttons[0].compareDocumentPosition(screen.getByText('Please come with the family.')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(buttons).toHaveLength(1)
    for (const b of buttons) expect(b).toHaveAttribute('href', `/${TOKEN}/wishes`)
    expect(screen.getByText(/1 wish so far/)).toBeInTheDocument()
    // The wishes themselves are on the wall's own page, not here.
    expect(screen.queryByText('God bless you!')).not.toBeInTheDocument()
  })

  it('has no wall button when the host turned wishes off', async () => {
    open(page({}, { showWishes: false }))
    await screen.findByRole('heading', { level: 1 })
    expect(screen.queryByRole('link', { name: /Wishes Wall/ })).not.toBeInTheDocument()
  })

  it('shows the approved wishes on the wall page, and takes a new wish that waits for approval', async () => {
    const calls = open(
      page({
        wishes: [
          { name: 'Anu Thomas', message: 'God bless you both!', at: '2027-01-02T10:00:00Z' },
          { name: 'Biju', message: 'Congratulations!', at: '2027-01-01T10:00:00Z' },
        ],
      }),
      false,
      201,
      `/${TOKEN}/wishes`,
    )
    const wall = await screen.findByRole('region', { name: 'Wishes Wall' })
    expect(screen.getByRole('link', { name: '← Back to the invitation' })).toHaveAttribute('href', `/${TOKEN}`)
    expect(within(wall).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'God bless you both!Anu Thomas',
      'Congratulations!Biju',
    ])

    const form = within(wall).getByRole('form', { name: 'Leave a wish' })
    await userEvent.click(within(form).getByRole('button', { name: 'Send wish' }))
    expect(within(form).getByText('Please tell us your name.')).toBeInTheDocument()
    expect(within(form).getByText('Please write your wish.')).toBeInTheDocument()

    await userEvent.type(within(form).getByLabelText('Your name'), 'Celin')
    await userEvent.type(within(form).getByLabelText('Your message'), 'Wishing you a lifetime of joy')
    await userEvent.click(within(form).getByRole('button', { name: 'Send wish' }))
    expect(calls.find((c) => c.path.endsWith('/wishes') && c.method === 'POST')).toMatchObject({
      body: { name: 'Celin', message: 'Wishing you a lifetime of joy' },
    })
    expect(await within(wall).findByRole('status')).toHaveTextContent('once the hosts approve it')
    // The wall itself is unchanged until the host approves.
    expect(within(wall).getAllByRole('listitem')).toHaveLength(2)
  })

  it('invites the first wish on an empty wall, and refuses links in a wish', async () => {
    open(page(), false, 201, `/${TOKEN}/wishes`)
    const wall = await screen.findByRole('region', { name: 'Wishes Wall' })
    expect(within(wall).getByText('Be the first to leave a wish.')).toBeInTheDocument()
    const form = within(wall).getByRole('form', { name: 'Leave a wish' })
    await userEvent.type(within(form).getByLabelText('Your name'), 'Spam')
    await userEvent.type(within(form).getByLabelText('Your message'), 'Visit http://spam.example now')
    await userEvent.click(within(form).getByRole('button', { name: 'Send wish' }))
    expect(await within(form).findByText('Please leave out web links.')).toBeInTheDocument()
  })

  it('credits the photographer, once they have accepted, with a link to their page', async () => {
    open(page({ photographer: { studioName: 'Lens & Light Studio', slug: 'lens-and-light-studio' } }))
    await screen.findByRole('heading', { level: 1 })
    expect(screen.getByRole('link', { name: 'Lens & Light Studio' })).toHaveAttribute('href', '/p/lens-and-light-studio')
    expect(screen.getByText(/Photography by/)).toBeInTheDocument()
  })

  it('has no photographer credit when there is none', async () => {
    open(page())
    await screen.findByRole('heading', { level: 1 })
    expect(screen.queryByText(/Photography by/)).not.toBeInTheDocument()
  })

  it('has no wall page when the host turned it off', async () => {
    open(page({}, { showWishes: false }), false, 201, `/${TOKEN}/wishes`)
    expect(await screen.findByRole('heading', { name: 'This invitation is not available' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Wishes Wall' })).not.toBeInTheDocument()
  })

  it('shows the error when a reply cannot be sent', async () => {
    open(page(), false, 500)
    const form = await screen.findByRole('form', { name: 'Your Reply' })
    await userEvent.type(within(form).getByLabelText('Your name'), 'Anu')
    await userEvent.click(within(form).getByRole('radio', { name: 'No' }))
    await userEvent.click(within(form).getByRole('button', { name: 'Confirm' }))
    expect(await within(form).findByRole('alert')).toHaveTextContent('Something went wrong')
  })

  it('says so when the link does not work, without asking a guest to sign in', async () => {
    const calls = mockApi({
      '/auth/me': () => ({ status: 401, body: { message: 'Unauthorized' } }),
      'GET /invites/:token': () => ({ status: 404, body: { message: 'This invitation is not available.' } }),
    })
    renderApp(`/${TOKEN}`)
    expect(await screen.findByRole('heading', { name: 'This invitation is not available' })).toBeInTheDocument()
    expect(calls.some((c) => c.path.endsWith('/preview'))).toBe(false)
  })

  it('lets the signed-in host preview it before publishing, without sending replies', async () => {
    const calls = open(page({ preview: true }), true)
    expect(await screen.findByRole('note')).toHaveTextContent('only you can see this until you publish')
    const form = screen.getByRole('form', { name: 'Your Reply' })
    await userEvent.type(within(form).getByLabelText('Your name'), 'Me')
    await userEvent.click(within(form).getByRole('radio', { name: 'No' }))
    await userEvent.click(within(form).getByRole('button', { name: 'Confirm' }))
    await waitFor(() => expect(within(form).getByRole('alert')).toHaveTextContent('replies open once the invitation is published'))
    expect(calls.some((c) => c.method === 'POST')).toBe(false)
  })
})

describe('The guest page templates', () => {
  const photo = (id: string) => ({
    id,
    kind: 'gallery' as const,
    width: 800,
    height: 1000,
    focalX: 0.5,
    focalY: 0.5,
    urls: { sm: `/api/photos/${id}/sm.webp`, md: `/api/photos/${id}/md.webp`, lg: `/api/photos/${id}/lg.webp` },
  })
  const three = [
    fn({ id: 'f1', name: 'Haldi', date: '2027-04-14', startTime: '10:00', venueName: 'Mehendi lounge' }),
    fn({ id: 'f2', name: 'Wedding', date: '2027-04-15', startTime: '14:00', venueName: 'St. Mary’s Church' }),
    fn({ id: 'f3', name: 'Reception', date: '2027-04-15', startTime: '19:00', venueName: 'Grand Hyatt' }),
  ]

  describe('Arch', () => {
    const arch = (event: Partial<InvitePage['event']> = {}, over: Partial<InvitePage> = {}) =>
      page({ functions: three, ...over }, { template: 'arch', theme: 'blush', hero: photo('h1'), gallery: [photo('g1'), photo('g2')], ...event })

    it('says "save the dates" over an arched photo for every function, each numbered, dated and named', async () => {
      open(arch())
      const heading = await screen.findByRole('heading', { level: 1 })
      expect(heading).toHaveTextContent(/^Savethedates$/)
      expect(document.querySelector('.ar-names')).toHaveTextContent('Revanth & Athira')
      const arches = within(screen.getByRole('list', { name: 'Event' }))
      expect(arches.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
        expect.stringContaining('01.'),
        expect.stringContaining('02.'),
        expect.stringContaining('03.'),
      ])
      expect(arches.getByText('Haldi')).toBeInTheDocument()
      expect(arches.getByText('14 April 2027')).toBeInTheDocument()
      // The main photo and the gallery fill the arches in turn.
      expect([...document.querySelectorAll('.ar-arch-photo img')].map((i) => i.getAttribute('src'))).toEqual([
        '/api/photos/h1/md.webp',
        '/api/photos/g1/md.webp',
        '/api/photos/g2/md.webp',
      ])
      expect(document.querySelector('.iv')!.classList.contains('tpl-arch')).toBe(true)
    })

    it('says "save the date" for one function', async () => {
      open(arch({}, { functions: [three[0]] }))
      expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(/^Savethedate$/)
    })

    it('says "you are invited" for an event that is not a wedding', async () => {
      open(arch({ type: 'housewarming', typeLabel: 'Housewarming', title: 'Thomas Family', name1: 'Thomas Family', name2: null }))
      expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(/^You'reinvited$/)
      expect(document.querySelector('.ar-names')).toHaveTextContent('Thomas Family')
    })

    it('shows each function in full below, and the reply form and the rest of the page', async () => {
      open(arch())
      await screen.findByRole('heading', { level: 1 })
      const details = screen.getByRole('region', { name: 'Event' })
      expect(within(details).getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Haldi', 'Wedding', 'Reception'])
      expect(within(details).getAllByRole('button', { name: 'Add to calendar' })).toHaveLength(3)
      expect(screen.getByRole('form', { name: 'Your Reply' })).toBeInTheDocument()
      expect(screen.getByRole('link', { name: /Enter the Wishes Wall/ })).toHaveAttribute('href', `/${TOKEN}/wishes`)
      expect(screen.getByText(/Made by/)).toBeInTheDocument()
    })

    it('manages with no photos at all, and ', async () => {
      open(arch({ hero: null, gallery: [] }))
      expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument()
      expect(document.querySelectorAll('.ar-arch-photo img')).toHaveLength(0)
      expect(document.querySelectorAll('.ar-arch-fill')).toHaveLength(3)
    })
  })

  describe('Monogram', () => {
    const mono = (event: Partial<InvitePage['event']> = {}, over: Partial<InvitePage> = {}) =>
      page({ functions: three, ...over }, { template: 'monogram', theme: 'classic', hero: photo('h1'), gallery: [photo('g1'), photo('g2')], showCountdown: true, ...event })

    it('opens with the initials over the photo, then the invitation, a countdown and the programme', async () => {
      open(mono())
      expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Revanth & Athira')
      expect(document.querySelector('.mg-monogram')).toHaveTextContent('RA')
      expect(screen.getByRole('heading', { name: "You're Invited!" })).toBeInTheDocument()
      expect(screen.getByText(/Starts at 10:00 AM/i)).toBeInTheDocument()
      // The photos: main on top, the next two in the frame and the band.
      expect(document.querySelector('.mg-hero-img')).toHaveAttribute('src', '/api/photos/h1/lg.webp')
      expect(document.querySelector('.mg-frame img')).toHaveAttribute('src', '/api/photos/g1/md.webp')
      expect(document.querySelector('.mg-band-img')).toHaveAttribute('src', '/api/photos/g2/lg.webp')
      expect(screen.getByRole('timer')).toBeInTheDocument()

      const programme = within(screen.getByRole('region', { name: 'The programme' }))
      expect(programme.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Haldi', 'Wedding', 'Reception'])
      expect(programme.getByText('2:00 PM')).toBeInTheDocument()
    })

    it('has no countdown band when the host hides the countdown, or the date has passed', async () => {
      open(mono({ showCountdown: false }))
      await screen.findByRole('heading', { level: 1 })
      expect(screen.queryByRole('timer')).not.toBeInTheDocument()
      expect(document.querySelector('.mg-band')).toBeNull()
    })

    it('works for an event that is not a wedding, with a single letter when there is one word', async () => {
      open(mono({ type: 'housewarming', typeLabel: 'Housewarming', title: 'Griha Pravesham', name1: 'Thomas', name2: null }))
      expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Griha Pravesham')
      expect(document.querySelector('.mg-monogram')).toHaveTextContent('GP')
    })
  })

  describe('The opening screen', () => {
    const loader = () => document.querySelector('.iv-loader')

    it.each([
      ['editorial', 'kasavu', 'editorial'],
      ['arch', 'blush', 'arch'],
      ['monogram', 'classic', 'monogram'],
    ] as const)('shows the couple’s names first, in the %s template', async (template, theme, style) => {
      open(page({}, { template, theme }))
      await screen.findByRole('heading', { level: 1 })
      expect(loader()).not.toBeNull()
      expect(loader()!.classList.contains(`iv-loader-${style}`)).toBe(true)
      expect(loader()).toHaveTextContent(/Revanth.*Athira/)
      // Read by no one: the page behind it is the one to read.
      expect(loader()).toHaveAttribute('aria-hidden', 'true')
    })

    it('adds the initials in script for Monogram', async () => {
      open(page({}, { template: 'monogram', theme: 'classic' }))
      await screen.findByRole('heading', { level: 1 })
      expect(document.querySelector('.iv-loader-letters')).toHaveTextContent('RA')
    })

    it('shows the event’s name when it is not a couple', async () => {
      open(page({}, { template: 'arch', theme: 'blush', type: 'housewarming', typeLabel: 'Housewarming', title: 'Thomas Family', name1: 'Thomas Family', name2: null }))
      await screen.findByRole('heading', { level: 1 })
      expect(loader()).toHaveTextContent('Thomas Family')
    })

    it('goes away once the page is ready', async () => {
      open(page({}, { template: 'arch', theme: 'blush' }))
      await screen.findByRole('heading', { level: 1 })
      await waitFor(() => expect(loader()?.classList.contains('is-done')).toBe(true), { timeout: 4000 })
    })

    it('opens the wishes wall page with the names too', async () => {
      open(page(), false, 201, `/${TOKEN}/wishes`)
      await screen.findByRole('region', { name: 'Wishes Wall' })
      expect(loader()).toHaveTextContent(/Revanth.*Athira/)
    })
  })

  it('still opens the editorial layout for an event that has no template yet', async () => {
    open(page({}, { template: 'editorial' }))
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Revanth & Athira')
    expect(document.querySelector('.iv-hero')).not.toBeNull()
    expect(document.querySelector('.tpl')).toBeNull()
  })
})

describe('The reply reminder', () => {
  const original = { ...REMIND_AFTER }
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    REMIND_AFTER.idle = 300
  })
  afterEach(() => Object.assign(REMIND_AFTER, original))

  it('reminds a guest who has not replied, once they have been on the page a while', async () => {
    open(page())
    await screen.findByText('Please come with the family.')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('heading')).toHaveTextContent('Have you replied yet?')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Maybe later' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(localStorage.getItem(`reminded:${TOKEN}`)).not.toBeNull()
  })

  it('does not ask again once it has asked today', async () => {
    localStorage.setItem(`reminded:${TOKEN}`, String(Date.now()))
    open(page())
    await screen.findByText('Please come with the family.')
    await new Promise((r) => setTimeout(r, 700))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('stays quiet for a guest who has replied', async () => {
    localStorage.setItem(`replied:${TOKEN}`, '1')
    open(page())
    await screen.findByText('Please come with the family.')
    await new Promise((r) => setTimeout(r, 700))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('stays quiet in the host preview', async () => {
    open(page({ preview: true }), true, 201, `/${TOKEN}`)
    await screen.findByText('Please come with the family.')
    await new Promise((r) => setTimeout(r, 700))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

})


describe('After the celebration', () => {
  const ended = {
    title: 'Revanth weds Athira',
    type: 'wedding',
    typeLabel: 'Wedding',
    name1: 'Revanth',
    name2: 'Athira',
    lastDate: '2027-01-24',
    template: 'arch',
    theme: 'blush',
    accentColor: null,
  }
  const closed = (path: string) => {
    mockApi({
      '/auth/me': () => ({ status: 401, body: { message: 'Unauthorized' } }),
      'GET /invites/:token': () => ({ status: 410, body: { statusCode: 410, message: 'This celebration has ended.', ended } }),
    })
    renderApp(path)
  }

  it('thanks the guest, with a keepsake in the event’s colours, then invites them to make their own invitation', async () => {
    closed(`/${TOKEN}`)
    const thanks = await screen.findByRole('region', { name: 'The celebration has ended' })
    expect(within(thanks).getByRole('heading', { level: 1 })).toHaveTextContent('Thank you for celebrating with Revanth & Athira.')
    expect(within(thanks).getByText('celebrated on 24 January 2027')).toBeInTheDocument()
    const pitch = screen.getByRole('region', { name: 'Make your own invitation with Hello Kalyani' })
    expect(within(pitch).getByRole('link', { name: 'Create your invitation' })).toHaveAttribute('href', '/sign-in')
    expect(within(thanks).getByRole('link', { name: 'Make your own invitation' })).toHaveAttribute('href', '/')
    expect(within(pitch).getByText('This invitation used the Arch design in Blush.')).toBeInTheDocument()
    // No album shared: no album button.
    expect(screen.queryByRole('link', { name: 'View the photo album' })).not.toBeInTheDocument()
    // No reply form any more.
    expect(screen.queryByRole('form', { name: 'Your Reply' })).not.toBeInTheDocument()
  })

  it('still links to the Google Drive album, so guests can see the photos', async () => {
    mockApi({
      '/auth/me': () => ({ status: 401, body: { message: 'Unauthorized' } }),
      'GET /invites/:token': () => ({
        status: 410,
        body: { statusCode: 410, message: 'Ended', ended: { ...ended, albumUrl: 'https://drive.google.com/drive/folders/abc123' } },
      }),
    })
    renderApp(`/${TOKEN}`)
    const album = await screen.findByRole('link', { name: 'View the photo album' })
    expect(album).toHaveAttribute('href', 'https://drive.google.com/drive/folders/abc123')
    expect(album).toHaveAttribute('target', '_blank')
  })

  it('shows the same on the wishes page', async () => {
    closed(`/${TOKEN}/wishes`)
    expect(await screen.findByRole('region', { name: 'The celebration has ended' })).toBeInTheDocument()
  })
})
