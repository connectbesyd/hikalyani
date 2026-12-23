import { BadRequestException, HttpException, Injectable, NotFoundException } from '@nestjs/common';
import type { InvitationRow } from '../../db/schema.js';
import { designView, type DesignView } from '../design.js';
import { functionView, summary, type EventFunctionView } from '../events.service.js';
import { PhotosService, type PhotoView } from '../photos/photos.service.js';
import { EngagementRepository } from '../../partners/engagement.repository.js';
import { WishesRepository } from '../wishes/wishes.repository.js';
import type { WallWishView } from '../wishes/wishes.service.js';
import type { GuestInput } from './invites.schemas.js';
import { InvitesRepository, type EventWithFunctions, type GuestValues } from './invites.repository.js';
import { isSlugOf, slugBase } from './slug.js';
import { PaymentsService, type PaymentState } from '../../payments/payments.service.js';
import { assertGuestCanOpen } from '../public-access.js';
import { todayInIndia } from '../../partners/engagement.service.js';

/** A register entry. The host sends them the event's address; they have no page of their own. */
export interface GuestView {
  id: string;
  name: string;
  /** The WhatsApp text sent with the link; null for the default greeting. */
  message: string | null;
  guestGroup: string | null;
  phone: string | null;
  people: number;
  notes: string | null;
  invitedAt: Date | null;
  invitedVia: string | null;
  createdAt: Date;
}

/** The address guests open, once the event has what it is made from. */
export interface EventLinkView {
  /** e.g. /revanth-weds-athira-24-01-27; the web app's origin goes in front. Null while it can't be made. */
  path: string | null;
  /** Why there is no address yet. */
  problem: string | null;
}

/** C15: one thing to have in place before publishing. */
export interface ChecklistItem {
  key: 'names' | 'date' | 'venue' | 'photo' | 'replyBy';
  label: string;
  /** Required items block publishing; the others are only suggestions. */
  required: boolean;
  done: boolean;
  /** The builder step where it is fixed. */
  step: 'details' | 'functions' | 'photos';
}

export interface PublishView {
  status: 'draft' | 'published';
  /** The address guests open; null while there is no function date. */
  path: string | null;
  checklist: ChecklistItem[];
  /** Every required item is done, and the invitation is paid for when payments are on. */
  canPublish: boolean;
  /** What publishing costs and whether it is paid. */
  payment: PaymentState;
}

/** What a guest sees when they open the address. */
export interface InvitePageView {
  /** True when the host is looking at it before it is published. */
  preview: boolean;
  event: DesignView & {
    type: string;
    typeLabel: string;
    title: string;
    name1: string | null;
    name2: string | null;
    welcomeLine: string | null;
    message: string | null;
    replyBy: string | null;
    contactPhone: string | null;
    hero: PhotoView | null;
    /** Empty when the host hides the gallery. */
    gallery: PhotoView[];
  };
  /** G3: the wishes the host approved; empty when the host hides the wall. */
  wishes: WallWishView[];
  /** D14: the photographer who accepted the credit, if their page is live. */
  photographer: { studioName: string; slug: string } | null;
  /** D9: the live stream and photo album, when the host shows them. */
  media: {
    stream: { url: string; startsAt: Date | null } | null;
    /** Only once the event has begun, and when the host shows it. */
    albumUrl: string | null;
  };
  functions: EventFunctionView[];
}

/** One message for an unknown address and an unpublished event: an address reveals nothing until it works. */
const NOT_AVAILABLE = 'This invitation is not available. Check the link, or ask the host for a new one.';

@Injectable()
export class InvitesService {
  constructor(
    private readonly repo: InvitesRepository,
    private readonly photos: PhotosService,
    private readonly wishes: WishesRepository,
    private readonly partners: EngagementRepository,
    private readonly payments: PaymentsService,
  ) {}

  /* ---------- host: the register ---------- */

  async list(ownerId: string, eventId: string): Promise<GuestView[]> {
    const rows = await this.repo.list(ownerId, eventId);
    if (!rows) throw new NotFoundException('Event not found');
    return rows.map(view);
  }

  async create(ownerId: string, eventId: string, input: GuestInput): Promise<GuestView> {
    const values = { ...toValues(input), name: input.name!, people: input.people ?? 1 };
    const row = await this.repo.create(ownerId, eventId, values);
    if (!row) throw new NotFoundException('Event not found');
    return view(row);
  }

  async update(ownerId: string, eventId: string, id: string, input: GuestInput): Promise<GuestView> {
    const row = await this.repo.update(ownerId, eventId, id, toValues(input));
    if (!row) throw new NotFoundException('Guest not found');
    return view(row);
  }

  async delete(ownerId: string, eventId: string, id: string) {
    if (!(await this.repo.delete(ownerId, eventId, id))) throw new NotFoundException('Guest not found');
  }

  /* ---------- host: the address ---------- */

  /**
   * The event's address: its title and first date, e.g. revanth-weds-athira-24-01-27.
   * It follows the names and date while the event is a draft; once published it
   * stays, so the link already sent keeps working.
   */
  async link(ownerId: string, eventId: string): Promise<EventLinkView> {
    const found = await this.repo.ownedEvent(ownerId, eventId);
    if (!found) throw new NotFoundException('Event not found');
    const { event, functions } = found;
    if (event.status === 'published' && event.slug) return { path: `/${event.slug}`, problem: null };

    const dates = functions.map((f) => f.date).filter((d): d is string => !!d);
    const base = slugBase(summary(event).title, dates.sort()[0] ?? null);
    if (!base) return { path: null, problem: 'Add the date of a function first (step 2), and the link is made for you.' };
    if (event.slug && isSlugOf(event.slug, base)) return { path: `/${event.slug}`, problem: null };

    let slug = base;
    for (let n = 2; await this.repo.slugTaken(slug, event.id); n++) slug = `${base}-${n}`;
    await this.repo.setSlug(event.id, slug);
    return { path: `/${slug}`, problem: null };
  }

  /* ---------- host: publishing ---------- */

  /** C11/C15: what is ready, and the address. */
  async publishState(ownerId: string, eventId: string): Promise<PublishView> {
    const { path } = await this.link(ownerId, eventId);
    const found = await this.repo.ownedEvent(ownerId, eventId);
    if (!found) throw new NotFoundException('Event not found');
    return this.publishView(found, path);
  }

  /** C15: puts the invitation live, at the address it already has. */
  async publish(ownerId: string, eventId: string): Promise<PublishView> {
    const { path } = await this.link(ownerId, eventId);
    const found = await this.repo.ownedEvent(ownerId, eventId);
    if (!found) throw new NotFoundException('Event not found');
    const view = await this.publishView(found, path);
    if (!path || !view.checklist.every((i) => !i.required || i.done)) {
      const missing = view.checklist.filter((i) => i.required && !i.done).map((i) => i.label);
      throw new BadRequestException(['status: Finish these first: ' + missing.join(', ')]);
    }
    if (view.payment.required && !view.payment.paid) {
      throw new HttpException({ statusCode: 402, message: ['payment: Pay to publish this invitation'] }, 402);
    }
    await this.repo.setStatus(eventId, 'published');
    return { ...view, status: 'published' };
  }

  /** Takes it offline: the link stops opening for guests. Replies and the register are kept. */
  async unpublish(ownerId: string, eventId: string): Promise<PublishView> {
    const found = await this.repo.ownedEvent(ownerId, eventId);
    if (!found) throw new NotFoundException('Event not found');
    await this.repo.setStatus(eventId, 'draft');
    return this.publishState(ownerId, eventId);
  }

  private async publishView({ event, functions }: EventWithFunctions, path: string | null): Promise<PublishView> {
    const couple = event.type === 'wedding';
    const dated = functions.filter((f) => f.date);
    const { hero } = await this.photos.forEvent(event.id);
    const checklist: ChecklistItem[] = [
      {
        key: 'names',
        label: couple ? 'Names of the couple' : 'The name on the invitation',
        required: true,
        done: couple ? !!event.name1 && !!event.name2 : !!event.name1,
        step: 'details',
      },
      { key: 'date', label: 'Date of at least one function', required: true, done: dated.length > 0, step: 'functions' },
      {
        key: 'venue',
        label: 'Venue for every function',
        required: false,
        done: functions.length > 0 && functions.every((f) => f.venueName || f.venueAddress),
        step: 'functions',
      },
      { key: 'photo', label: 'A main photo', required: false, done: !!hero, step: 'photos' },
      { key: 'replyBy', label: 'Last date to reply', required: false, done: !!event.replyBy, step: 'details' },
    ];
    const payment = await this.payments.state(event.id);
    // A published invitation stays live whatever its payment state; paying is only the gate to going live.
    const settled = !payment.required || payment.paid;
    return {
      status: event.status === 'published' ? 'published' : 'draft',
      path,
      checklist,
      canPublish: checklist.every((i) => !i.required || i.done) && settled,
      payment,
    };
  }

  /* ---------- guests ---------- */

  /** D: a guest opens the address. Only published events are shown. */
  async open(slug: string): Promise<InvitePageView> {
    const found = await this.repo.findBySlug(slug);
    assertGuestCanOpen(found);
    return this.page(found, false);
  }

  /** The host sees exactly what guests will see, before publishing. */
  async preview(ownerId: string, slug: string): Promise<InvitePageView> {
    const found = await this.repo.findBySlug(slug, ownerId);
    if (!found) throw new NotFoundException(NOT_AVAILABLE);
    return this.page(found, found.event.status !== 'published');
  }

  private async page({ event, functions }: EventWithFunctions, preview: boolean): Promise<InvitePageView> {
    const { hero, gallery } = await this.photos.forEvent(event.id);
    const design = designView(event);
    const { type, typeLabel, title } = summary(event);
    return {
      preview,
      event: {
        type,
        typeLabel,
        title,
        name1: event.name1,
        name2: event.name2,
        welcomeLine: event.welcomeLine,
        message: event.message,
        replyBy: event.replyBy,
        contactPhone: event.contactPhone,
        hero,
        gallery: design.showGallery ? gallery : [],
        ...design,
      },
      wishes: design.showWishes
        ? (await this.wishes.approved(event.id)).map((w) => ({ name: w.name, message: w.message, at: w.createdAt }))
        : [],
      photographer: await this.partners.publicCredit(event.id),
      media: {
        stream: design.showStream && event.streamUrl ? { url: event.streamUrl, startsAt: event.streamStartsAt } : null,
        albumUrl: event.showAlbum && event.albumUrl && eventHasBegun(functions) ? event.albumUrl : null,
      },
      functions: functions.map(functionView),
    };
  }
}

/** Maps the request to columns. */
function toValues(input: GuestInput): GuestValues {
  const { invited, ...values } = input;
  return strip({
    ...values,
    // F4: ticking records when; unticking clears how, too.
    invitedAt: invited === undefined ? undefined : invited ? new Date() : null,
    invitedVia: invited === false ? null : values.invitedVia,
  });
}

/** Drops undefined, so a PATCH changes only what it sends. */
function strip<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}

function view(i: InvitationRow): GuestView {
  return {
    id: i.id,
    name: i.name,
    message: i.message,
    guestGroup: i.guestGroup,
    phone: i.phone,
    people: i.people ?? 1,
    notes: i.notes,
    invitedAt: i.invitedAt,
    invitedVia: i.invitedVia,
    createdAt: i.createdAt,
  };
}

/** The album is shown from the day of the first function (India time). */
function eventHasBegun(functions: { date: string | null }[]): boolean {
  const first = functions.map((f) => f.date).filter((d): d is string => !!d).sort()[0];
  return !!first && first <= todayInIndia();
}
