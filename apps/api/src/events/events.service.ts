import { ConflictException, Injectable, ForbiddenException, NotFoundException, BadRequestException } from '@nestjs/common';
import type { EventFunctionRow, EventRow } from '../db/schema.js';
import { designView, themesOf, type DesignView } from './design.js';
import { EVENT_TYPES, eventTitle, initialFunctions, type EventType, type WeddingFunction } from './event-types.js';
import type { CreateFunction, UpdateEvent, UpdateFunction } from './events.schemas.js';
import { EventsRepository } from './events.repository.js';
import { lifecycleOf, type EventLifecycle } from './lifecycle.js';
import { PhotosService, photoUrl, type EventPhotosView } from './photos/photos.service.js';

export interface EventFunctionView {
  id: string;
  name: string;
  date: string | null;
  startTime: string | null;
  endTime: string | null;
  venueName: string | null;
  venueAddress: string | null;
  mapsUrl: string | null;
}

/** E1: how an event is going. */
export interface EventCounts {
  replies: number;
  attending: number;
  notAttending: number;
  /** Everyone coming (adults and children), and how many of them eat Veg or Non-veg. */
  peopleComing: number;
  veg: number;
  nonVeg: number;
  /** Register: entries, the people they cover, and how many are invited already. */
  guests: number;
  people: number;
  invited: number;
  /** E18: open tasks that are late, due today, or have a reminder that has come. */
  tasksDue: number;
}

export interface EventSummaryView {
  id: string;
  type: EventType;
  typeLabel: string;
  status: string;
  title: string;
  firstDate: string | null;
  /** Small version of the main photo, for the events list. */
  heroUrl: string | null;
  /** Owner, or co-host (E10): a co-host cannot delete the event or choose co-hosts. */
  role: 'owner' | 'cohost';
  /** Only in the list. */
  counts: EventCounts;
  updatedAt: Date;
}

export interface EventView extends Omit<EventSummaryView, 'firstDate' | 'heroUrl' | 'counts'>, DesignView {
  name1: string | null;
  name2: string | null;
  welcomeLine: string | null;
  message: string | null;
  replyBy: string | null;
  contactPhone: string | null;
  timezone: string;
  createdAt: Date;
  functions: EventFunctionView[];
  photos: EventPhotosView;
  /** When the guest page closes and the photos go; and when they went. */
  lifecycle: EventLifecycle & { photosDeletedAt: Date | null };
}

const NOT_FOUND = 'Event not found';

@Injectable()
export class EventsService {
  constructor(
    private readonly repo: EventsRepository,
    private readonly photos: PhotosService,
  ) {}

  async create(ownerId: string, type: EventType, chosen?: WeddingFunction[]): Promise<EventView> {
    const { event, functions } = await this.repo.create(ownerId, type, initialFunctions(type, chosen));
    return toView(event, functions, { hero: null, gallery: [] }, ownerId);
  }

  async list(ownerId: string): Promise<EventSummaryView[]> {
    const rows = await this.repo.listForOwner(ownerId);
    const { replied, register, tasks } = await this.repo.countsFor(rows.map((r) => r.event.id));
    return rows.map(({ event, firstDate, heroId }) => {
      const r = replied.find((x) => x.eventId === event.id);
      const g = register.find((x) => x.eventId === event.id);
      return {
        ...summary(event),
        role: roleOf(event, ownerId),
        firstDate: firstDate ?? null,
        heroUrl: heroId ? photoUrl(heroId, 'sm') : null,
        counts: {
          replies: r?.replies ?? 0,
          attending: r?.attending ?? 0,
          notAttending: (r?.replies ?? 0) - (r?.attending ?? 0),
          peopleComing: r?.people ?? 0,
          veg: r?.veg ?? 0,
          nonVeg: r?.nonVeg ?? 0,
          guests: g?.guests ?? 0,
          people: g?.people ?? 0,
          invited: g?.invited ?? 0,
          tasksDue: tasks.find((x) => x.eventId === event.id)?.due ?? 0,
        },
      };
    });
  }

  async get(ownerId: string, id: string): Promise<EventView> {
    const found = await this.repo.findOwned(ownerId, id);
    if (!found) throw new NotFoundException(NOT_FOUND);
    return toView(found.event, found.functions, await this.photos.forEvent(id), ownerId);
  }

  /** C16: the builder autosaves one or a few fields at a time. */
  async update(ownerId: string, id: string, changes: UpdateEvent): Promise<EventView> {
    if (changes.template !== undefined || changes.theme !== undefined) changes = await this.resolveDesign(ownerId, id, changes);
    // Accent swatches belong to a theme: a new theme starts from its own accent.
    if ((changes.theme || changes.template) && changes.accentColor === undefined) changes = { ...changes, accentColor: null };
    const event = await this.repo.update(ownerId, id, changes);
    if (!event) throw new NotFoundException(NOT_FOUND);
    return this.get(ownerId, event.id);
  }

  /**
   * A theme is a palette of the page's template. A new template keeps the current
   * palette when it also offers it, and otherwise starts from its own first one.
   */
  private async resolveDesign(ownerId: string, id: string, changes: UpdateEvent): Promise<UpdateEvent> {
    const found = await this.repo.findOwned(ownerId, id);
    if (!found) throw new NotFoundException(NOT_FOUND);
    const current = designView(found.event);
    const template = changes.template ?? current.template;
    const palettes = themesOf(template);
    if (changes.theme !== undefined) {
      if (!palettes.includes(changes.theme)) {
        throw new BadRequestException([`theme: This colour is not one of the ${template} template's colours`]);
      }
      return changes;
    }
    return { ...changes, theme: palettes.includes(current.theme) ? current.theme : palettes[0] };
  }

  async delete(ownerId: string, id: string): Promise<void> {
    const photoIds = await this.photos.idsForEvent(id);
    if (!(await this.repo.delete(ownerId, id))) {
      // A co-host can see the event but not delete it.
      if (await this.repo.findOwned(ownerId, id)) throw new ForbiddenException('Only the owner can delete this event.');
      throw new NotFoundException(NOT_FOUND);
    }
    // The rows went with the event (cascade); now its files.
    await this.photos.deleteFiles(photoIds);
  }

  async addFunction(ownerId: string, eventId: string, body: CreateFunction): Promise<EventFunctionView> {
    const fn = await this.repo.addFunction(ownerId, eventId, body.name ?? 'New function');
    if (!fn) throw new NotFoundException(NOT_FOUND);
    return functionView(fn);
  }

  async updateFunction(
    ownerId: string,
    eventId: string,
    functionId: string,
    changes: UpdateFunction,
  ): Promise<EventFunctionView> {
    const fn = await this.repo.updateFunction(ownerId, eventId, functionId, changes);
    if (!fn) throw new NotFoundException('Function not found');
    return functionView(fn);
  }

  async deleteFunction(ownerId: string, eventId: string, functionId: string): Promise<void> {
    const result = await this.repo.deleteFunction(ownerId, eventId, functionId);
    if (result === 'not-found') throw new NotFoundException('Function not found');
    if (result === 'last-function') throw new ConflictException('An event needs at least one function.');
  }
}

export function summary(event: EventRow): Omit<EventSummaryView, 'firstDate' | 'heroUrl' | 'counts' | 'role'> {
  // A type no longer offered reads as "Other" (the migrations convert them; this is a safety net).
  const type: EventType = Object.hasOwn(EVENT_TYPES, event.type) ? (event.type as EventType) : 'other';
  return {
    id: event.id,
    type,
    typeLabel: EVENT_TYPES[type].label,
    status: event.status,
    title: eventTitle(type, event.name1, event.name2),
    updatedAt: event.updatedAt,
  };
}

export function functionView(fn: EventFunctionRow): EventFunctionView {
  return {
    id: fn.id,
    name: fn.name,
    date: fn.date,
    startTime: fn.startTime,
    endTime: fn.endTime,
    venueName: fn.venueName,
    venueAddress: fn.venueAddress,
    mapsUrl: fn.mapsUrl,
  };
}

const roleOf = (event: EventRow, userId: string): 'owner' | 'cohost' => (event.ownerId === userId ? 'owner' : 'cohost');

function toView(event: EventRow, functions: EventFunctionRow[], photos: EventPhotosView, userId: string): EventView {
  return {
    ...summary(event),
    role: roleOf(event, userId),
    name1: event.name1,
    name2: event.name2,
    welcomeLine: event.welcomeLine,
    message: event.message,
    replyBy: event.replyBy,
    contactPhone: event.contactPhone,
    timezone: event.timezone,
    ...designView(event),
    createdAt: event.createdAt,
    functions: functions.map(functionView),
    photos,
    lifecycle: { ...lifecycleOf(functions), photosDeletedAt: event.photosDeletedAt },
  };
}
