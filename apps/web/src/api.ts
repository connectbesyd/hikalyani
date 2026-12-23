export class ApiError extends Error {
  readonly status: number
  readonly retryAfterSeconds?: number
  /** Validation messages by field, from the API's "field: message" list. */
  readonly fieldErrors: Record<string, string>
  /** The whole error body, for answers that carry more than a message (e.g. an invitation that has ended). */
  readonly body: Record<string, unknown>

  constructor(status: number, message: string, retryAfterSeconds?: number, fieldErrors: Record<string, string> = {}, body: Record<string, unknown> = {}) {
    super(message)
    this.status = status
    this.retryAfterSeconds = retryAfterSeconds
    this.fieldErrors = fieldErrors
    this.body = body
  }
}

function parseFieldErrors(messages: string[]): Record<string, string> {
  const errors: Record<string, string> = {}
  for (const m of messages) {
    const match = /^(\w+): (.+)$/.exec(m)
    if (match && !errors[match[1]]) errors[match[1]] = match[2]
  }
  return errors
}

/** Calls the API on the same origin, with the session cookie. */
export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const method = init.method ?? (init.body ? 'POST' : 'GET')
  // A file upload goes as multipart form data; the browser sets its Content-Type.
  const isForm = init.body instanceof FormData
  const res = await fetch(`/api${path}`, {
    method,
    credentials: 'same-origin',
    headers: init.body && !isForm ? { 'Content-Type': 'application/json' } : undefined,
    body: init.body ? (isForm ? (init.body as FormData) : JSON.stringify(init.body)) : undefined,
  })
  if (res.status === 204) return undefined as T
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const messages: string[] = Array.isArray(data.message) ? data.message : data.message ? [data.message] : []
    const fieldErrors = parseFieldErrors(messages)
    const first = messages[0]?.replace(/^\w+: /, '')
    throw new ApiError(res.status, first ?? 'Something went wrong. Please try again.', data.retryAfterSeconds, fieldErrors, data)
  }
  return data as T
}

export interface User {
  id: string
  email: string
  createdAt: string
  /** On the platform team: can open the admin area. */
  isAdmin?: boolean
}

export interface OtpRequested {
  email: string
  expiresInSeconds: number
  resendInSeconds: number
  devCode?: string
}

export const authApi = {
  me: () => api<{ user: User }>('/auth/me'),
  requestOtp: (email: string) => api<OtpRequested>('/auth/otp/request', { body: { email } }),
  verifyOtp: (email: string, code: string) =>
    api<{ user: User; isNewUser: boolean }>('/auth/otp/verify', { body: { email, code } }),
  providers: () => api<{ google: boolean; email: boolean }>('/auth/providers'),
  signOut: () => api<void>('/auth/sign-out', { method: 'POST' }),
}

export interface EventFunction {
  id: string
  name: string
  date: string | null
  startTime: string | null
  endTime: string | null
  venueName: string | null
  venueAddress: string | null
  mapsUrl: string | null
}

/** E1: how an event is going. */
export interface EventCounts {
  replies: number
  attending: number
  notAttending: number
  /** Everyone coming (adults and children). */
  peopleComing: number
  veg: number
  nonVeg: number
  /** Register: entries, the people they cover, and how many are invited already. */
  guests: number
  people: number
  invited: number
  /** Open tasks that are late, due today, or have a reminder that has come. */
  tasksDue: number
}

/** Owner, or co-host (E10): a co-host cannot delete the event or add co-hosts. */
export type Role = 'owner' | 'cohost'

export interface EventSummary {
  id: string
  type: string
  typeLabel: string
  status: 'draft' | 'published'
  title: string
  firstDate: string | null
  /** Small version of the main photo. */
  heroUrl: string | null
  role: Role
  /** Only in the list. */
  counts: EventCounts
  updatedAt: string
}

export interface Photo {
  id: string
  kind: 'hero' | 'gallery'
  width: number
  height: number
  /** C8: the point kept in view when cropped, 0..1 from the left and top. */
  focalX: number
  focalY: number
  urls: { sm: string; md: string; lg: string }
}

export interface EventPhotos {
  hero: Photo | null
  gallery: Photo[]
}

/** C9/C10: how the guest page looks. */
export type Template = 'editorial' | 'arch' | 'monogram' | 'card' | 'split' | 'poster'
export type Theme = 'kasavu' | 'temple' | 'classic' | 'blush' | 'night' | 'emerald'

export interface Design {
  /** The page's layout. */
  template: Template
  /** The colour palette, one of the template's. */
  theme: Theme
  /** #rrggbb, or null for the theme's own. */
  accentColor: string | null
  showCountdown: boolean
  showGallery: boolean
  showWishes: boolean
  showStream: boolean
}

export interface EventDetail extends Omit<EventSummary, 'firstDate' | 'heroUrl' | 'counts'>, Design {
  name1: string | null
  name2: string | null
  welcomeLine: string | null
  message: string | null
  replyBy: string | null
  contactPhone: string | null
  timezone: string
  createdAt: string
  functions: EventFunction[]
  photos: EventPhotos
  /** When the guest page closes and the photos are deleted (dates are YYYY-MM-DD). */
  lifecycle?: EventLifecycle
}

export interface EventLifecycle {
  lastDate: string | null
  /** The last day guests can open the invitation. */
  closesOn: string | null
  photosDeleteOn: string | null
  closed: boolean
  photosDue: boolean
  photosDeletedAt: string | null
}

/** What a guest gets for an invitation that has ended: enough for a thank-you page in its colours. */
export interface EndedInvite {
  title: string
  type: string
  typeLabel: string
  name1: string | null
  name2: string | null
  lastDate: string | null
  template: Template
  theme: Theme
  accentColor: string | null
  /** The Google Drive or Photos album, if the host shared it: guests can still see the photos. */
  albumUrl?: string | null
}

export type EventChanges = Partial<
  Pick<
    EventDetail,
    'type' | 'name1' | 'name2' | 'welcomeLine' | 'message' | 'replyBy' | 'contactPhone'
  > &
    Design
>
export type FunctionChanges = Partial<Omit<EventFunction, 'id'>>

export const eventsApi = {
  list: () => api<{ events: EventSummary[] }>('/events'),
  create: (type: string, functions?: string[]) => api<EventDetail>('/events', { body: { type, functions } }),
  get: (id: string) => api<EventDetail>(`/events/${id}`),
  update: (id: string, changes: EventChanges) => api<EventDetail>(`/events/${id}`, { method: 'PATCH', body: changes }),
  delete: (id: string) => api<void>(`/events/${id}`, { method: 'DELETE' }),
  addFunction: (id: string, name?: string) => api<EventFunction>(`/events/${id}/functions`, { body: { name } }),
  updateFunction: (id: string, fnId: string, changes: FunctionChanges) =>
    api<EventFunction>(`/events/${id}/functions/${fnId}`, { method: 'PATCH', body: changes }),
  deleteFunction: (id: string, fnId: string) =>
    api<void>(`/events/${id}/functions/${fnId}`, { method: 'DELETE' }),
  uploadPhoto: (id: string, kind: Photo['kind'], file: File) => {
    const form = new FormData()
    form.append('kind', kind)
    form.append('file', file)
    return api<Photo>(`/events/${id}/photos`, { body: form })
  },
  setPhotoFocus: (id: string, photoId: string, focalX: number, focalY: number) =>
    api<Photo>(`/events/${id}/photos/${photoId}`, { method: 'PATCH', body: { focalX, focalY } }),
  deletePhoto: (id: string, photoId: string) => api<void>(`/events/${id}/photos/${photoId}`, { method: 'DELETE' }),
  reorderGallery: (id: string, ids: string[]) =>
    api<EventPhotos>(`/events/${id}/photos/order`, { method: 'PUT', body: { ids } }),
}

/* ---------- Invite links and the register ---------- */

/** Which functions an invitation covers: all (also ones added later), or the listed ones. */
export const INVITED_VIA = [
  { key: 'in_person', label: 'In person' },
  { key: 'phone_call', label: 'Phone call' },
  { key: 'whatsapp', label: 'WhatsApp' },
  { key: 'printed_card', label: 'Printed card' },
] as const
export type InvitedVia = (typeof INVITED_VIA)[number]['key']

/** D4: a guest's answer. */
export interface OwnReply {
  name: string
  attending: boolean
  meal: Meal | null
  /** How many are coming; both 0 when not attending. */
  adults: number
  children: number
  at: string
}
export type Meal = 'veg' | 'non_veg'

export interface Reply extends OwnReply {
  id: string
  /** Another reply has the same name. */
  duplicate: boolean
}

/** E2: what the host types for a reply. */
export interface ReplyChanges {
  name?: string
  attending?: boolean
  meal?: Meal | null
  adults?: number
  children?: number
}

export interface ReplyCounts {
  replies: number
  attending: number
  notAttending: number
  /** Everyone coming: adults and children. */
  people: number
  adults: number
  children: number
  /** People (not replies) whose party chose Veg or Non-veg. */
  veg: number
  nonVeg: number
}

/** F1-F4: someone in the register. The host sends them the event's link with a message. */
export interface Guest {
  id: string
  name: string
  /** The WhatsApp text sent with the link; null for the default greeting. */
  message: string | null
  guestGroup: string | null
  phone: string | null
  people: number
  notes: string | null
  invitedAt: string | null
  invitedVia: InvitedVia | null
  createdAt: string
}

export type GuestChanges = Partial<
  Pick<Guest, 'name' | 'message' | 'guestGroup' | 'phone' | 'people' | 'notes' | 'invitedVia'>
> & { invited?: boolean }

/** What a guest sees when they open a link. */
/** A wish the host approved, as the wall shows it. */
export interface WallWish {
  name: string
  message: string
  at: string
}

export interface InvitePage {
  /** True when the host previews it before publishing. */
  preview: boolean
  event: Design & {
    type: string
    typeLabel: string
    title: string
    name1: string | null
    name2: string | null
    welcomeLine: string | null
    message: string | null
    replyBy: string | null
    contactPhone: string | null
    hero: Photo | null
    /** Empty when the host hides the gallery. */
    gallery: Photo[]
  }
  /** Approved wishes, newest first; empty when the host hides the wall. */
  wishes: WallWish[]
  /** D14: the photographer who accepted the credit, if their page is live. */
  photographer: { studioName: string; slug: string } | null
  /** D9: the live stream, and the photo album once the event has begun. */
  media: { stream: { url: string; startsAt: string | null } | null; albumUrl: string | null }
  functions: EventFunction[]
}

/** The address guests open, made from the title and first date. */
export interface EventLink {
  /** e.g. /revanth-weds-athira-24-01-27; the site's address goes in front. Null while it can't be made. */
  path: string | null
  problem: string | null
}

/** C11/C15: what is ready before publishing. */
export interface ChecklistItem {
  key: 'names' | 'date' | 'venue' | 'photo' | 'replyBy'
  label: string
  required: boolean
  done: boolean
  /** The builder step where it is fixed. */
  step: 'details' | 'functions' | 'photos'
}
export interface Publish {
  status: 'draft' | 'published'
  path: string | null
  checklist: ChecklistItem[]
  canPublish: boolean
  /** What publishing costs, and whether it is paid. Absent in older responses. */
  payment?: PaymentState
}

export interface PaymentState {
  /** False when payments are off: publishing is free. */
  required: boolean
  paid: boolean
  /** In paise. */
  amount: number
  currency: string
  /** Razorpay test keys: no real money moves. */
  testMode: boolean
}

export interface PaymentOrder {
  orderId: string
  amount: number
  currency: string
  keyId: string
}

export const paymentApi = {
  order: (eventId: string) => api<PaymentOrder>(`/events/${eventId}/payment/order`, { method: 'POST' }),
  verify: (eventId: string, body: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) =>
    api<PaymentState>(`/events/${eventId}/payment/verify`, { method: 'POST', body }),
}

export const publishApi = {
  get: (eventId: string) => api<Publish>(`/events/${eventId}/publish`),
  publish: (eventId: string) => api<Publish>(`/events/${eventId}/publish`, { method: 'POST' }),
  unpublish: (eventId: string) => api<Publish>(`/events/${eventId}/publish`, { method: 'DELETE' }),
}

/** E10: the people who can work on an event. */
export interface Cohosts {
  owner: { email: string }
  /** The signed-in user's own address. */
  me: string
  isOwner: boolean
  cohosts: { email: string; joined: boolean; addedAt: string }[]
  max: number
}

export const cohostsApi = {
  list: (eventId: string) => api<Cohosts>(`/events/${eventId}/cohosts`),
  add: (eventId: string, email: string) => api<Cohosts>(`/events/${eventId}/cohosts`, { body: { email } }),
  remove: (eventId: string, email: string) =>
    api<Cohosts>(`/events/${eventId}/cohosts/${encodeURIComponent(email)}`, { method: 'DELETE' }),
}

export const eventLinkApi = {
  get: (eventId: string) => api<EventLink>(`/events/${eventId}/link`),
}

export const guestsApi = {
  list: (eventId: string) => api<{ guests: Guest[] }>(`/events/${eventId}/guests`),
  create: (eventId: string, body: GuestChanges) => api<Guest>(`/events/${eventId}/guests`, { body }),
  update: (eventId: string, id: string, body: GuestChanges) =>
    api<Guest>(`/events/${eventId}/guests/${id}`, { method: 'PATCH', body }),
  delete: (eventId: string, id: string) => api<void>(`/events/${eventId}/guests/${id}`, { method: 'DELETE' }),
}

export const invitesApi = {
  open: (token: string) => api<InvitePage>(`/invites/${token}`),
  reply: (
    token: string,
    body: { name: string; attending: boolean; meal: Meal | null; adults: number; children: number; website?: string; replyKey?: string },
  ) =>
    api<OwnReply>(`/invites/${token}/replies`, { body }),
  preview: (token: string) => api<InvitePage>(`/invites/${token}/preview`),
  /** G1: a wish; it waits for the host's approval. */
  wish: (token: string, body: { name: string; message: string; website?: string }) =>
    api<{ received: true }>(`/invites/${token}/wishes`, { body }),
}

/** G2/G3: the host's review of wishes. */
export interface Wish extends WallWish {
  id: string
  approved: boolean
}

export const wishesApi = {
  list: (eventId: string) =>
    api<{ wishes: Wish[]; counts: { pending: number; approved: number } }>(`/events/${eventId}/wishes`),
  review: (eventId: string, id: string, approved: boolean) =>
    api<Wish>(`/events/${eventId}/wishes/${id}`, { method: 'PATCH', body: { approved } }),
  delete: (eventId: string, id: string) => api<void>(`/events/${eventId}/wishes/${id}`, { method: 'DELETE' }),
}

export const repliesApi = {
  list: (eventId: string) => api<{ replies: Reply[]; counts: ReplyCounts }>(`/events/${eventId}/replies`),
  add: (eventId: string, body: Required<ReplyChanges>) => api<Reply>(`/events/${eventId}/replies`, { body }),
  edit: (eventId: string, id: string, body: ReplyChanges) =>
    api<Reply>(`/events/${eventId}/replies/${id}`, { method: 'PATCH', body }),
  delete: (eventId: string, id: string) => api<void>(`/events/${eventId}/replies/${id}`, { method: 'DELETE' }),
  /** The spreadsheet file; opened as a download, not fetched. */
  exportUrl: (eventId: string) => `/api/events/${eventId}/replies/export.csv`,
}

/* ---------- Photographers (section I) and the admin area (M) ---------- */

export interface PartnerPhoto {
  id: string
  kind: 'cover' | 'gallery'
  width: number
  height: number
  urls: { sm: string; md: string; lg: string }
}

export interface PartnerPackage {
  name: string
  price: string
  details: string
}

/** What anyone sees on a photographer's page. */
export interface PartnerPublic {
  slug: string
  studioName: string
  ownerName: string | null
  phone: string | null
  district: string | null
  areas: string | null
  services: string[]
  about: string | null
  packages: PartnerPackage[]
  videos: string[]
  instagram: string | null
  website: string | null
  cover: PartnerPhoto | null
  gallery: PartnerPhoto[]
  /** What hosts said; empty for a profile that is not live. */
  reviews?: PartnerReviews
}

export interface PartnerReview {
  rating: number
  comment: string | null
  /** The event it was written for, e.g. "Revanth weds Athira". */
  by: string
  at: string
}

export interface PartnerReviews {
  average: number
  count: number
  items: PartnerReview[]
}

/** The photographer's own view: hidden ('draft') until the team makes it live. */
export interface PartnerOwn extends PartnerPublic {
  id: string
  status: 'draft' | 'live'
}

export interface PartnerCard {
  slug: string
  studioName: string
  district: string | null
  services: string[]
  cover: PartnerPhoto | null
  rating: { average: number; count: number } | null
}

export interface PartnerChanges {
  studioName: string
  ownerName?: string | null
  phone?: string | null
  district?: string | null
  areas?: string | null
  services?: string[]
  about?: string | null
  packages?: PartnerPackage[]
  videos?: string[]
  instagram?: string | null
  website?: string | null
}

export interface DirectoryFilter {
  district?: string
  service?: string
  q?: string
}

export const partnersApi = {
  mine: () => api<{ profile: PartnerOwn | null }>('/partners/me'),
  save: (body: PartnerChanges) => api<PartnerOwn>('/partners/me', { method: 'PUT', body }),
  addPhoto: (kind: 'cover' | 'gallery', file: File) => {
    const form = new FormData()
    form.append('kind', kind)
    form.append('file', file)
    return api<PartnerPhoto>('/partners/me/photos', { body: form })
  },
  deletePhoto: (id: string) => api<void>(`/partners/me/photos/${id}`, { method: 'DELETE' }),
  directory: (filter: DirectoryFilter = {}) => {
    const params = new URLSearchParams()
    for (const [k, v] of Object.entries(filter)) if (v) params.set(k, v)
    const qs = params.toString()
    return api<{ partners: PartnerCard[] }>(`/partners${qs ? `?${qs}` : ''}`)
  },
  profile: (slug: string) => api<PartnerPublic>(`/partners/${slug}`),
  /** I6: a family writes to a photographer. */
  enquire: (slug: string, body: EnquiryBody) => api<{ received: true }>(`/partners/${slug}/enquiries`, { body }),
  enquiries: () => api<{ enquiries: Enquiry[]; unread: number }>('/partners/me/enquiries'),
  setEnquiryStatus: (id: string, status: 'new' | 'read') =>
    api<Enquiry>(`/partners/me/enquiries/${id}`, { method: 'PATCH', body: { status } }),
  deleteEnquiry: (id: string) => api<void>(`/partners/me/enquiries/${id}`, { method: 'DELETE' }),
  requests: () => api<{ requests: CreditRequest[] }>('/partners/me/requests'),
  /** D9: the album and live stream links for an event they accepted. */
  setLinks: (eventId: string, body: MediaLinks) => api<MediaLinks>(`/partners/me/requests/${eventId}/links`, { method: 'PUT', body }),
  respond: (eventId: string, answer: 'accept' | 'decline') =>
    api<void>(`/partners/me/requests/${eventId}/${answer}`, { method: 'POST' }),
}

/** D9: the two links of an event. Clear one by sending null. */
export interface MediaLinks {
  albumUrl?: string | null
  streamUrl?: string | null
  /** An ISO time with an offset, e.g. 2027-01-24T10:00:00+05:30. */
  streamStartsAt?: string | null
}

/** D9/E7: what the host sees and chooses. */
export interface EventMedia {
  albumUrl: string | null
  streamUrl: string | null
  streamStartsAt: string | null
  showAlbum: boolean
  showStream: boolean
}

export const eventMediaApi = {
  get: (eventId: string) => api<EventMedia>(`/events/${eventId}/media`),
  set: (eventId: string, body: MediaLinks & { showAlbum?: boolean; showStream?: boolean }) =>
    api<EventMedia>(`/events/${eventId}/media`, { method: 'PUT', body }),
}

export interface EnquiryBody {
  name: string
  phone: string
  message: string
  eventDate?: string | null
  website?: string
}

export interface Enquiry {
  id: string
  name: string
  phone: string
  message: string
  eventDate: string | null
  status: 'new' | 'read'
  createdAt: string
}

/** An event that credits the photographer: only what they need to answer. */
export interface CreditRequest {
  eventId: string
  title: string
  firstDate: string | null
  status: 'pending' | 'accepted' | 'declined'
  /** The links they have shared for this event. */
  albumUrl: string | null
  streamUrl: string | null
  streamStartsAt: string | null
}

/** D14/I8: the photographer a host credited on an event, and their review. */
export interface EventPhotographer {
  photographer: { slug: string; studioName: string; district: string | null; status: 'pending' | 'accepted' | 'declined' } | null
  review: { rating: number; comment: string | null } | null
  canReview: boolean
  reviewNote: string | null
}

export const eventPhotographerApi = {
  get: (eventId: string) => api<EventPhotographer>(`/events/${eventId}/photographer`),
  set: (eventId: string, slug: string) => api<EventPhotographer>(`/events/${eventId}/photographer`, { method: 'PUT', body: { slug } }),
  remove: (eventId: string) => api<EventPhotographer>(`/events/${eventId}/photographer`, { method: 'DELETE' }),
  review: (eventId: string, body: { rating: number; comment: string | null }) =>
    api<EventPhotographer>(`/events/${eventId}/photographer/review`, { method: 'PUT', body }),
}

export interface AdminPhotographer {
  id: string
  studioName: string
  slug: string
  email: string
  district: string | null
  status: 'draft' | 'live'
  createdAt: string
}

export interface AdminOverview {
  users: number
  events: { total: number; published: number }
  photographers: { total: number; live: number }
}

export const adminApi = {
  overview: () => api<AdminOverview>('/admin/overview'),
  photographers: () => api<{ photographers: AdminPhotographer[] }>('/admin/photographers'),
  approve: (id: string) => api<{ id: string; status: 'draft' | 'live' }>(`/admin/photographers/${id}/approve`, { method: 'POST' }),
  hide: (id: string) => api<{ id: string; status: 'draft' | 'live' }>(`/admin/photographers/${id}/hide`, { method: 'POST' }),
  reviews: () => api<{ reviews: AdminReview[] }>('/admin/reviews'),
  hideReview: (id: string) => api<{ id: string; status: 'hidden' }>(`/admin/reviews/${id}/hide`, { method: 'POST' }),
  showReview: (id: string) => api<{ id: string; status: 'shown' }>(`/admin/reviews/${id}/show`, { method: 'POST' }),
}

export interface AdminReview {
  id: string
  studioName: string
  rating: number
  comment: string | null
  by: string
  status: 'shown' | 'hidden'
  createdAt: string
}

/* ---------- Budget and to-do list (E18) ---------- */

export interface Expense {
  id: string
  category: string
  title: string
  vendor: string | null
  planned: number
  paid: number
  /** Planned and not yet paid. */
  toPay: number
  dueDate: string | null
  notes: string | null
}

export interface Budget {
  total: number | null
  expenses: Expense[]
  summary: {
    planned: number
    paid: number
    toPay: number
    /** total - planned; null without a total; negative when over budget. */
    left: number | null
    overBudget: boolean
    byCategory: { category: string; planned: number; paid: number }[]
  }
}

export interface ExpenseBody {
  category: string
  title: string
  vendor?: string | null
  planned?: number
  paid?: number
  dueDate?: string | null
  notes?: string | null
}

export const budgetApi = {
  get: (eventId: string) => api<Budget>(`/events/${eventId}/budget`),
  setTotal: (eventId: string, total: number | null) => api<Budget>(`/events/${eventId}/budget`, { method: 'PUT', body: { total } }),
  add: (eventId: string, body: ExpenseBody) => api<Budget>(`/events/${eventId}/budget/expenses`, { body }),
  update: (eventId: string, id: string, body: Partial<ExpenseBody>) =>
    api<Budget>(`/events/${eventId}/budget/expenses/${id}`, { method: 'PATCH', body }),
  remove: (eventId: string, id: string) => api<Budget>(`/events/${eventId}/budget/expenses/${id}`, { method: 'DELETE' }),
}

export type TaskAttention = 'overdue' | 'due-today' | 'reminder'

export interface Task {
  id: string
  title: string
  notes: string | null
  dueDate: string | null
  remindAt: string | null
  done: boolean
  /** Why it needs the host now; null when it can wait. */
  attention: TaskAttention | null
}

export interface Tasks {
  tasks: Task[]
  counts: { open: number; done: number; needAttention: number }
}

export interface TaskBody {
  title?: string
  notes?: string | null
  dueDate?: string | null
  /** An ISO time with an offset; '' or null clears it. */
  remindAt?: string | null
  done?: boolean
}

export const tasksApi = {
  list: (eventId: string) => api<Tasks>(`/events/${eventId}/tasks`),
  add: (eventId: string, body: TaskBody & { title: string }) => api<Tasks>(`/events/${eventId}/tasks`, { body }),
  update: (eventId: string, id: string, body: TaskBody) => api<Tasks>(`/events/${eventId}/tasks/${id}`, { method: 'PATCH', body }),
  remove: (eventId: string, id: string) => api<Tasks>(`/events/${eventId}/tasks/${id}`, { method: 'DELETE' }),
  suggested: (eventId: string) => api<Tasks>(`/events/${eventId}/tasks/suggested`, { method: 'POST' }),
}
