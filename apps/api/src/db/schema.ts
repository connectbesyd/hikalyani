import { sql } from 'drizzle-orm';
import { boolean, date, index, integer, jsonb, pgTable, primaryKey, real, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

/** A1: every person signs in with their email address, verified by a code. */
export const users = pgTable('users', {
  id: uuid().primaryKey().default(sql`gen_random_uuid()`),
  /** Lower-cased, e.g. anu.thomas@gmail.com. */
  email: text().notNull().unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  lastSignInAt: timestamp('last_sign_in_at', { withTimezone: true }),
});

/** A1: one-time sign-in codes sent by email. Only a hash of the code is stored. */
export const otpChallenges = pgTable(
  'otp_challenges',
  {
    id: uuid().primaryKey().default(sql`gen_random_uuid()`),
    email: text().notNull(),
    codeHash: text('code_hash').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    attempts: integer().notNull().default(0),
    /** Set when the code is used, or when a newer code replaces it. */
    consumedAt: timestamp('consumed_at', { withTimezone: true }),
  },
  (t) => [index('otp_challenges_email_created_idx').on(t.email, t.createdAt)],
);

/** Browser sessions for @nestjs/authentication (see auth/drizzle-session.store.ts). */
export const sessions = pgTable(
  'sessions',
  {
    /** SHA-256 of the cookie token; the token itself is never stored. */
    id: text().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    lastActiveAt: timestamp('last_active_at', { withTimezone: true }).notNull(),
    mfa: text(),
    metadata: jsonb().$type<Record<string, unknown>>(),
  },
  (t) => [index('sessions_user_id_idx').on(t.userId)],
);

/** Google sign-in in progress: kept in Postgres so a restart or a second server does not lose it (see auth/drizzle-oidc-state.store.ts). */
export const oidcStates = pgTable(
  'oidc_states',
  {
    state: text().primaryKey(),
    /** The transaction (PKCE verifier, nonce, where to return to), as JSON. */
    data: jsonb().notNull().$type<Record<string, unknown>>(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (t) => [index('oidc_states_expires_idx').on(t.expiresAt)],
);

/** C1-C3: an event (invitation) a host is building or has published. */
export const events = pgTable(
  'events',
  {
    id: uuid().primaryKey().default(sql`gen_random_uuid()`),
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** One of EVENT_TYPES (events/event-types.ts). */
    type: text().notNull(),
    /** draft | published */
    status: text().notNull().default('draft'),
    /** The guest address, e.g. revanth-weds-athira-24-01-27. Set when the host first asks for the link; frozen once published. */
    slug: text().unique(),
    /** C3: the names on the invitation; name2 only for couple events. */
    name1: text('name_1'),
    name2: text('name_2'),
    name1Ml: text('name_1_ml'),
    name2Ml: text('name_2_ml'),
    welcomeLine: text('welcome_line'),
    message: text(),
    replyBy: date('reply_by', { mode: 'string' }),
    contactPhone: text('contact_phone'),
    /** C9/C10: the guest page's design (events/design.ts). */
    /** The guest page's layout (events/design.ts). */
    template: text().notNull().default('editorial'),
    theme: text().notNull().default('olive'),
    /** #rrggbb; null: the theme's own. */
    accentColor: text('accent_color'),
    /** Always en: the invitation is in English only. */
    language: text().notNull().default('en'),
    showCountdown: boolean('show_countdown').notNull().default(true),
    showGallery: boolean('show_gallery').notNull().default(true),
    showWishes: boolean('show_wishes').notNull().default(true),
    showStream: boolean('show_stream').notNull().default(true),
    /** D9: the photographer's (or host's) Google Drive / Google Photos album, shown once the event has begun. */
    albumUrl: text('album_url'),
    showAlbum: boolean('show_album').notNull().default(true),
    /** D9: the live stream (YouTube or another link) and when it starts. showStream (above) hides it. */
    streamUrl: text('stream_url'),
    streamStartsAt: timestamp('stream_starts_at', { withTimezone: true }),
    /** E18: what the host plans to spend in all, in rupees. */
    budgetTotal: integer('budget_total'),
    /** Dates and times of functions are local to this zone. */
    timezone: text().notNull().default('Asia/Kolkata'),
    /** When the photos were deleted, some time after the celebration (events/lifecycle.ts). */
    photosDeletedAt: timestamp('photos_deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('events_owner_id_idx').on(t.ownerId, t.updatedAt)],
);

/**
 * E10: people the owner lets help with an event, named by email address (they
 * may not have signed in yet). A co-host can do everything the owner can, except
 * delete the event or choose co-hosts.
 */
export const eventCohosts = pgTable(
  'event_cohosts',
  {
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    /** Lower-cased. */
    email: text().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.eventId, t.email] }), index('event_cohosts_email_idx').on(t.email)],
);

/** E18: a cost the host expects or has paid: venue, catering, photography... */
export const eventExpenses = pgTable(
  'event_expenses',
  {
    id: uuid().primaryKey().default(sql`gen_random_uuid()`),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    category: text().notNull(),
    title: text().notNull(),
    vendor: text(),
    /** Rupees agreed or estimated. */
    planned: integer().notNull().default(0),
    /** Rupees paid so far. */
    paid: integer().notNull().default(0),
    dueDate: date('due_date', { mode: 'string' }),
    notes: text(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('event_expenses_event_idx').on(t.eventId, t.createdAt)],
);

/** E18: the host's to-do list for an event, with an optional due date and reminder. */
export const eventTasks = pgTable(
  'event_tasks',
  {
    id: uuid().primaryKey().default(sql`gen_random_uuid()`),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    title: text().notNull(),
    notes: text(),
    dueDate: date('due_date', { mode: 'string' }),
    /** When to remind the host: shown as a reminder in the app once this time has passed. */
    remindAt: timestamp('remind_at', { withTimezone: true }),
    done: boolean().notNull().default(false),
    doneAt: timestamp('done_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('event_tasks_event_idx').on(t.eventId, t.done, t.dueDate)],
);

/** C2/C5: the functions of an event (e.g. betrothal, wedding, reception), each with its own date and venue. */
export const eventFunctions = pgTable(
  'event_functions',
  {
    id: uuid().primaryKey().default(sql`gen_random_uuid()`),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    date: date({ mode: 'string' }),
    /** HH:MM, local to the event's timezone. */
    startTime: text('start_time'),
    endTime: text('end_time'),
    venueName: text('venue_name'),
    venueAddress: text('venue_address'),
    /** C5: a Google Maps link the host pasted. */
    mapsUrl: text('maps_url'),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('event_functions_event_id_idx').on(t.eventId, t.sortOrder)],
);

/**
 * C7/C8: an event's photos. One hero (the main photo) and a gallery. The files
 * live in storage as photos/<id>/{sm,md,lg}.webp; the original is not kept.
 */
export const eventPhotos = pgTable(
  'event_photos',
  {
    id: uuid().primaryKey(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    /** hero | gallery */
    kind: text().notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    /** Size of the upright image, in pixels. */
    width: integer().notNull(),
    height: integer().notNull(),
    /** C8: the point to keep in view when the photo is cropped (0..1 from the left / top). */
    focalX: real('focal_x').notNull().default(0.5),
    focalY: real('focal_y').notNull().default(0.5),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('event_photos_event_id_idx').on(t.eventId, t.kind, t.sortOrder),
    uniqueIndex('event_photos_one_hero_idx').on(t.eventId).where(sql`kind = 'hero'`),
  ],
);

/**
 * F1-F4: the invitation register. A guest has no link or page of their own:
 * everyone opens the event's one address, and the host sends it with a
 * WhatsApp message written for them.
 */
export const invitations = pgTable(
  'invitations',
  {
    id: uuid().primaryKey().default(sql`gen_random_uuid()`),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    /** The guest's (or family's) name. */
    name: text().notNull(),
    /** The WhatsApp text sent with the link. Null: the default greeting. */
    message: text(),
    /** F2: bride's side, friends, ... or the host's own group. */
    guestGroup: text('guest_group'),
    /** F1 */
    phone: text(),
    people: integer(),
    notes: text(),
    /** F3/F4: when and how the host invited them. */
    invitedAt: timestamp('invited_at', { withTimezone: true }),
    invitedVia: text('invited_via'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('invitations_event_id_idx').on(t.eventId, t.createdAt)],
);

/**
 * D4: a guest's reply. A personal link (register) keeps one reply, updated if
 * the guest answers again; a group link collects one per guest who answers.
 */
export const replies = pgTable(
  'replies',
  {
    id: uuid().primaryKey().default(sql`gen_random_uuid()`),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    attending: boolean().notNull(),
    /** veg | non_veg; null when not attending. It applies to the whole party. */
    meal: text(),
    /** How many are coming with this reply; 0 when not attending. */
    adults: integer().notNull().default(1),
    children: integer().notNull().default(0),
    /** A secret the guest's browser keeps: sending the reply again with it updates this row instead of adding another. */
    editKey: text('edit_key'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('replies_event_id_idx').on(t.eventId, t.createdAt),
    uniqueIndex('replies_event_edit_key_idx').on(t.eventId, t.editKey).where(sql`edit_key is not null`),
  ],
);

/**
 * G1-G3: blessings guests leave. Every wish waits for the host (or co-host) to
 * approve it; only approved wishes show on the public wishes wall.
 */
export const wishes = pgTable(
  'wishes',
  {
    id: uuid().primaryKey().default(sql`gen_random_uuid()`),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    message: text().notNull(),
    /** pending | approved */
    status: text().notNull().default('pending'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('wishes_event_id_idx').on(t.eventId, t.status, t.createdAt)],
);

/**
 * I1/I4: a photographer's portfolio. One per account. It stays hidden ('draft')
 * until an admin makes it 'live'; payment (J2) will gate that later.
 */
export const partnerProfiles = pgTable('partner_profiles', {
  id: uuid().primaryKey().default(sql`gen_random_uuid()`),
  ownerId: uuid('owner_id')
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: 'cascade' }),
  /** The public address, /p/<slug>. Follows the studio name while hidden; fixed once live. */
  slug: text().notNull().unique(),
  /** draft | live */
  status: text().notNull().default('draft'),
  studioName: text('studio_name').notNull(),
  ownerName: text('owner_name'),
  phone: text(),
  district: text(),
  areas: text(),
  services: jsonb().$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  about: text(),
  packages: jsonb().$type<{ name: string; price: string; details: string }[]>().notNull().default(sql`'[]'::jsonb`),
  /** YouTube links. */
  videos: jsonb().$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  instagram: text(),
  website: text(),
  liveAt: timestamp('live_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** I6: a family's enquiry to a photographer, from the public page. Only the photographer sees it. */
export const partnerEnquiries = pgTable(
  'partner_enquiries',
  {
    id: uuid().primaryKey().default(sql`gen_random_uuid()`),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => partnerProfiles.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    phone: text().notNull(),
    message: text().notNull(),
    /** The date of the event they are asking about, if they said. */
    eventDate: date('event_date', { mode: 'string' }),
    /** new | read */
    status: text().notNull().default('new'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('partner_enquiries_profile_idx').on(t.profileId, t.createdAt)],
);

/**
 * D14/I8: a host crediting a photographer on an event. The photographer must
 * accept ("I worked on this event"); only then does the credit show on the
 * invitation, and only then can the host review them.
 */
export const eventPartners = pgTable('event_partners', {
  eventId: uuid('event_id')
    .primaryKey()
    .references(() => events.id, { onDelete: 'cascade' }),
  profileId: uuid('profile_id')
    .notNull()
    .references(() => partnerProfiles.id, { onDelete: 'cascade' }),
  /** pending | accepted | declined */
  status: text().notNull().default('pending'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** I8: a host's review of a photographer, one per event. It outlives the event, so deleting the event is no way to remove it. */
export const partnerReviews = pgTable(
  'partner_reviews',
  {
    id: uuid().primaryKey().default(sql`gen_random_uuid()`),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => partnerProfiles.id, { onDelete: 'cascade' }),
    eventId: uuid('event_id')
      .unique()
      .references(() => events.id, { onDelete: 'set null' }),
    authorId: uuid('author_id').references(() => users.id, { onDelete: 'set null' }),
    /** The event's title when it was written, e.g. "Revanth weds Athira". */
    eventTitle: text('event_title').notNull(),
    rating: integer().notNull(),
    comment: text(),
    /** shown | hidden (by the admin) */
    status: text().notNull().default('shown'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('partner_reviews_profile_idx').on(t.profileId, t.status, t.createdAt)],
);

/** A photographer's cover photo and portfolio gallery; files are stored like event photos. */
export const partnerPhotos = pgTable(
  'partner_photos',
  {
    id: uuid().primaryKey(),
    profileId: uuid('profile_id')
      .notNull()
      .references(() => partnerProfiles.id, { onDelete: 'cascade' }),
    /** cover | gallery */
    kind: text().notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    width: integer().notNull(),
    height: integer().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('partner_photos_profile_idx').on(t.profileId, t.kind, t.sortOrder)],
);

/**
 * Payments (Razorpay). One row per order we create. The row turns 'paid' only
 * after Razorpay's signature or webhook proves it; the amount always comes from us.
 */
export const payments = pgTable(
  'payments',
  {
    id: uuid().primaryKey().default(sql`gen_random_uuid()`),
    /** What was bought: 'event' (publishing one invitation). */
    kind: text().notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    /** Kept when the event is deleted, for the books. */
    eventId: uuid('event_id').references(() => events.id, { onDelete: 'set null' }),
    /** In paise: 24900 = Rs 249. */
    amount: integer().notNull(),
    currency: text().notNull().default('INR'),
    /** created | paid | failed | refunded */
    status: text().notNull().default('created'),
    razorpayOrderId: text('razorpay_order_id').notNull().unique(),
    razorpayPaymentId: text('razorpay_payment_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    paidAt: timestamp('paid_at', { withTimezone: true }),
  },
  (t) => [index('payments_event_idx').on(t.eventId, t.status), index('payments_user_idx').on(t.userId)],
);

export type UserRow = typeof users.$inferSelect;
export type PaymentRow = typeof payments.$inferSelect;
export type EventRow = typeof events.$inferSelect;
export type EventFunctionRow = typeof eventFunctions.$inferSelect;
export type EventPhotoRow = typeof eventPhotos.$inferSelect;
export type PartnerProfileRow = typeof partnerProfiles.$inferSelect;
export type EventExpenseRow = typeof eventExpenses.$inferSelect;
export type EventTaskRow = typeof eventTasks.$inferSelect;
export type EventPartnerRow = typeof eventPartners.$inferSelect;
export type PartnerEnquiryRow = typeof partnerEnquiries.$inferSelect;
export type PartnerReviewRow = typeof partnerReviews.$inferSelect;
export type PartnerPhotoRow = typeof partnerPhotos.$inferSelect;
export type WishRow = typeof wishes.$inferSelect;
export type InvitationRow = typeof invitations.$inferSelect;
export type ReplyRow = typeof replies.$inferSelect;
