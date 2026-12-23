import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { EventDetail } from '../api'
import { InviteView } from '../events/invite/InviteView'
import { firstStart } from '../events/invite/time'
import { pageFromEvent } from '../events/ThemeStep'
import { draft, fn, mockApi, renderApp, testUser } from '../test-utils'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const wedding = (over: Partial<EventDetail> = {}) =>
  draft({
    title: 'Revanth weds Athira',
    name1: 'Revanth',
    name2: 'Athira',
    functions: [fn({ id: 'f1', name: 'Wedding', date: '2027-01-24', startTime: '10:30' })],
    ...over,
  })

function setup(event: EventDetail, fail = false) {
  let current = event
  const calls = mockApi({
    '/auth/me': () => ({ status: 200, body: { user: testUser } }),
    'GET /events/:id': () => ({ status: 200, body: current }),
    'PATCH /events/:id': (body) => {
      if (fail) return { status: 500, body: { message: 'Server error' } }
      current = { ...current, ...body }
      return { status: 200, body: current }
    },
  })
  renderApp('/events/e1/edit/theme')
  return calls
}

const phone = () => document.querySelector<HTMLElement>('.phone-frame .iv')!
const accent = () => phone().style.getPropertyValue('--iv-accent')
const patches = (calls: ReturnType<typeof mockApi>) => calls.filter((c) => c.method === 'PATCH').map((c) => c.body)

describe('C9: theme previews', () => {
  it('shows every theme with the host’s own names, and saves the choice', async () => {
    const calls = setup(wedding())
    const themes = await screen.findAllByRole('button', { pressed: undefined, name: /^(Kasavu|Temple|Classic|Blush|Night|Emerald):/ })
    expect(themes.map((t) => t.getAttribute('aria-label')!.split(':')[0])).toEqual(['Kasavu', 'Temple', 'Classic', 'Blush', 'Night', 'Emerald'])
    expect(screen.getByRole('button', { name: /^Kasavu:/ })).toHaveAttribute('aria-pressed', 'true')
    // Each small preview is the real page, with the host's names.
    for (const thumb of within(screen.getByRole('group', { name: 'Themes' })).getAllByRole('button').map((b) => b.querySelector('.theme-thumb')!)) {
      expect(thumb.querySelector('h1')).toHaveTextContent('Revanth & Athira')
    }

    await userEvent.click(screen.getByRole('button', { name: /^Night/ }))
    expect(accent()).toBe('#c9a86a')
    await waitFor(() => expect(patches(calls)).toEqual([{ theme: 'night', accentColor: null }]))
    expect(screen.getByRole('button', { name: /^Night/ })).toHaveAttribute('aria-pressed', 'true')
  })

  it('puts the theme back when saving fails', async () => {
    setup(wedding(), true)
    await userEvent.click(await screen.findByRole('button', { name: /^Temple/ }))
    await waitFor(() => expect(accent()).toBe('#a67c1a'))
    expect(await screen.findByText(/Couldn't save/)).toBeInTheDocument()
  })
})

describe('Templates', () => {
  it('offers six layouts, each with its own colours, and keeps the current colour when the new layout offers it', async () => {
    const calls = setup(wedding())
    const templates = within(await screen.findByRole('group', { name: 'Templates' }))
    expect(templates.getAllByRole('button').map((b) => b.getAttribute('aria-label')!.split(' template:')[0])).toEqual(['Editorial', 'Arch', 'Monogram', 'Card', 'Split', 'Poster'])
    expect(templates.getByRole('button', { name: /^Editorial/ })).toHaveAttribute('aria-pressed', 'true')
    // Each layout's small preview is that layout.
    expect(document.querySelector('.theme-thumb .tpl-arch')).not.toBeNull()
    expect(document.querySelector('.theme-thumb .tpl-mono')).not.toBeNull()

    await userEvent.click(templates.getByRole('button', { name: /^Arch/ }))
    await waitFor(() => expect(patches(calls)).toEqual([{ template: 'arch', theme: 'kasavu', accentColor: null }]))
    expect(templates.getByRole('button', { name: /^Arch/ })).toHaveAttribute('aria-pressed', 'true')
    // The colours are now the Arch template's.
    const colours = within(screen.getByRole('group', { name: 'Themes' }))
    expect(colours.getAllByRole('button').map((b) => b.getAttribute('aria-label')!.split(':')[0])).toEqual(['Blush', 'Kasavu', 'Temple', 'Classic', 'Night', 'Emerald'])
    expect(phone().classList.contains('tpl-arch')).toBe(true)
    // The builder's previews do not show the opening screen: it belongs to the real page.
    expect(document.querySelector('.iv-loader')).toBeNull()
    expect(screen.getByText(/one arch for each function/)).toBeInTheDocument()
  })

  it('keeps the current colour when the next template has it too', async () => {
    const calls = setup(wedding({ template: 'arch', theme: 'night' }))
    const templates = within(await screen.findByRole('group', { name: 'Templates' }))
    await userEvent.click(templates.getByRole('button', { name: /^Monogram/ }))
    await waitFor(() => expect(patches(calls)).toEqual([{ template: 'monogram', theme: 'night', accentColor: null }]))
  })
})

describe('C10: theme options', () => {
  it('changes the accent colour; the theme’s own colour is saved as none', async () => {
    const calls = setup(wedding())
    await userEvent.click(await screen.findByRole('button', { name: 'Kumkum red' }))
    expect(accent()).toBe('#8c1c13')
    await userEvent.click(screen.getByRole('button', { name: 'Gold' }))
    await waitFor(() => expect(patches(calls)).toEqual([{ accentColor: '#8c1c13' }, { accentColor: null }]))
    expect(screen.getByRole('button', { name: 'Gold' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('has no language choice: the invitation is in English only', async () => {
    setup(wedding())
    await screen.findByRole('button', { name: 'Gold' })
    expect(screen.queryByText('Language')).not.toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: /Malayalam/ })).not.toBeInTheDocument()
  })

  it('hides sections', async () => {
    const calls = setup(wedding())
    await userEvent.click(await screen.findByRole('checkbox', { name: /Photo gallery/ }))
    await userEvent.click(screen.getByRole('checkbox', { name: /Countdown/ }))
    await waitFor(() => expect(patches(calls)).toEqual([{ showGallery: false }, { showCountdown: false }]))
    expect(screen.getByRole('checkbox', { name: /Live stream/ })).toBeChecked()
  })
})

describe('Countdown', () => {
  it('counts to the first dated function, in Kerala time', () => {
    const start = firstStart([
      fn({ id: 'b', date: '2027-01-24', startTime: '18:30' }),
      fn({ id: 'a', date: '2027-01-22', startTime: '10:00' }),
      fn({ id: 'c', date: null }),
    ])
    expect(start!.toISOString()).toBe('2027-01-22T04:30:00.000Z')
    expect(firstStart([fn({ date: null })])).toBeNull()
  })

  it('shows days, hours and minutes, and goes once the function starts', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-01-20T04:00:00Z')) // 2 days, 0 hours, 30 minutes before
    const page = pageFromEvent(wedding({ functions: [fn({ date: '2027-01-22', startTime: '10:00' })] }))
    const { unmount } = render(<InviteView page={page} frame="phone" />)
    expect(screen.getByRole('timer').textContent).toBe('2days00hrs30min00sec')
    unmount()

    vi.setSystemTime(new Date('2027-01-23T00:00:00Z'))
    render(<InviteView page={page} frame="phone" />)
    expect(screen.queryByRole('timer')).not.toBeInTheDocument()
  })
})
