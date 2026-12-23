import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { ReplyRow } from '../../db/schema.js';
import { InvitesRepository } from '../invites/invites.repository.js';
import type { EditReplyInput, HostReplyInput, ReplyInput } from './replies.schemas.js';
import { assertGuestCanOpen } from '../public-access.js';
import { RepliesRepository } from './replies.repository.js';

/** A reply as the guest sees it once sent. */
export interface OwnReplyView {
  name: string;
  attending: boolean;
  meal: string | null;
  adults: number;
  children: number;
  at: Date;
}

export interface ReplyView extends OwnReplyView {
  id: string;
  /** E3: another reply has the same name (ignoring case and extra spaces). */
  duplicate: boolean;
}

export interface ReplyCounts {
  replies: number;
  attending: number;
  notAttending: number;
  /** E1: everyone coming: adults and children. */
  people: number;
  adults: number;
  children: number;
  /** People (not replies) whose party chose Veg or Non-veg: what the caterer needs. */
  veg: number;
  nonVeg: number;
}

const NOT_AVAILABLE = 'This invitation is not available. Check the link, or ask the host for a new one.';

@Injectable()
export class RepliesService {
  constructor(
    private readonly repo: RepliesRepository,
    private readonly invites: InvitesRepository,
  ) {}

  /** D4: a guest answers from the invitation. Only once the event is published. */
  async submit(slug: string, input: ReplyInput): Promise<OwnReplyView> {
    const found = await this.invites.findBySlug(slug);
    assertGuestCanOpen(found);
    const values = cleaned(input);
    // A bot filled the hidden field: answer as if saved, keep nothing.
    if (input.website) return { ...values, at: new Date() };
    return ownView(await this.repo.save(found.event.id, values, input.replyKey));
  }

  async list(ownerId: string, eventId: string): Promise<{ replies: ReplyView[]; counts: ReplyCounts }> {
    const rows = await this.repo.listForOwner(ownerId, eventId);
    if (!rows) throw new NotFoundException('Event not found');
    const seen = new Map<string, number>();
    for (const r of rows) seen.set(sameName(r.name), (seen.get(sameName(r.name)) ?? 0) + 1);
    const list = rows.map((reply) => ({ id: reply.id, ...ownView(reply), duplicate: seen.get(sameName(reply.name))! > 1 }));
    return { replies: list, counts: countReplies(list) };
  }

  /** E2: the host adds a reply a guest gave in person or by phone. */
  async add(ownerId: string, eventId: string, input: HostReplyInput): Promise<ReplyView> {
    if (!(await this.invites.ownsEvent(ownerId, eventId))) throw new NotFoundException('Event not found');
    const row = await this.repo.save(eventId, cleaned(input));
    return this.one(ownerId, eventId, row.id);
  }

  /** E2: fixes a reply. Not-attending clears the food choice; attending needs one. */
  async edit(ownerId: string, eventId: string, id: string, input: EditReplyInput): Promise<ReplyView> {
    const current = await this.repo.findOwned(ownerId, eventId, id);
    if (!current) throw new NotFoundException('Reply not found');
    const next = {
      name: input.name ?? current.name,
      attending: input.attending ?? current.attending,
      meal: input.meal === undefined ? current.meal : input.meal,
      adults: input.adults ?? (current.adults || 1),
      children: input.children ?? current.children,
    };
    if (next.attending && !next.meal) throw new BadRequestException(['meal: Choose Veg or Non-veg']);
    await this.repo.update(id, cleaned(next));
    return this.one(ownerId, eventId, id);
  }

  /** E4: the replies as a spreadsheet file (CSV). */
  async exportCsv(ownerId: string, eventId: string): Promise<string> {
    const { replies } = await this.list(ownerId, eventId);
    const rows = [
      ['Name', 'Coming', 'Adults', 'Children', 'Food', 'Replied on'],
      ...[...replies].reverse().map((r) => [
        r.name,
        r.attending ? 'Yes' : 'No',
        String(r.adults),
        String(r.children),
        r.meal === 'veg' ? 'Veg' : r.meal === 'non_veg' ? 'Non-veg' : '',
        r.at.toISOString().slice(0, 10),
      ]),
    ];
    // The byte order mark lets Excel read non-English names correctly.
    return '\uFEFF' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
  }

  private async one(ownerId: string, eventId: string, id: string): Promise<ReplyView> {
    const found = (await this.list(ownerId, eventId)).replies.find((r) => r.id === id);
    if (!found) throw new NotFoundException('Reply not found');
    return found;
  }

  async delete(ownerId: string, eventId: string, id: string) {
    if (!(await this.repo.deleteOwned(ownerId, eventId, id))) throw new NotFoundException('Reply not found');
  }
}

const sameName = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();

const cleaned = (r: { name: string; attending: boolean; meal?: string | null; adults?: number; children?: number }) => ({
  name: r.name,
  attending: r.attending,
  meal: r.attending ? (r.meal ?? null) : null,
  adults: r.attending ? (r.adults ?? 1) : 0,
  children: r.attending ? (r.children ?? 0) : 0,
});

/** A CSV cell: quoted, and made harmless if a spreadsheet would read it as a formula. */
export function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function ownView(r: ReplyRow): OwnReplyView {
  return { name: r.name, attending: r.attending, meal: r.meal, adults: r.adults, children: r.children, at: r.updatedAt };
}

export function countReplies(list: OwnReplyView[]): ReplyCounts {
  const yes = list.filter((r) => r.attending);
  const party = (r: OwnReplyView) => r.adults + r.children;
  const sum = (rows: OwnReplyView[], pick: (r: OwnReplyView) => number) => rows.reduce((n, r) => n + pick(r), 0);
  return {
    replies: list.length,
    attending: yes.length,
    notAttending: list.length - yes.length,
    people: sum(yes, party),
    adults: sum(yes, (r) => r.adults),
    children: sum(yes, (r) => r.children),
    veg: sum(yes.filter((r) => r.meal === 'veg'), party),
    nonVeg: sum(yes.filter((r) => r.meal === 'non_veg'), party),
  };
}
