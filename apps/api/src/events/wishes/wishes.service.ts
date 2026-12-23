import { HttpException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import type { WishRow } from '../../db/schema.js';
import { InvitesRepository } from '../invites/invites.repository.js';
import type { ReviewWishInput, WishInput } from './wishes.schemas.js';
import { assertGuestCanOpen } from '../public-access.js';
import { WishesRepository } from './wishes.repository.js';

/** A wish as the public wall shows it. */
export interface WallWishView {
  name: string;
  message: string;
  at: Date;
}

export interface WishView extends WallWishView {
  id: string;
  approved: boolean;
}

const NOT_AVAILABLE = 'This invitation is not available. Check the link, or ask the host for a new one.';

@Injectable()
export class WishesService {
  constructor(
    private readonly repo: WishesRepository,
    private readonly invites: InvitesRepository,
  ) {}

  /** G1/G2: a guest leaves a wish; it waits for review. Only once the event is published and shows wishes. */
  async submit(slug: string, input: WishInput): Promise<{ received: true }> {
    const found = await this.invites.findBySlug(slug);
    assertGuestCanOpen(found, !!found?.event.showWishes);
    // A bot filled the hidden field: answer as if saved, keep nothing.
    if (input.website) return { received: true };
    const saved = await this.repo.add(found.event.id, { name: input.name, message: input.message });
    if (!saved) throw new HttpException('Too many wishes are waiting for the host. Please try again later.', HttpStatus.TOO_MANY_REQUESTS);
    return { received: true };
  }

  /** The wall: approved wishes, newest first. */
  async wall(eventId: string): Promise<WallWishView[]> {
    return (await this.repo.approved(eventId)).map(wallView);
  }

  async list(userId: string, eventId: string): Promise<{ wishes: WishView[]; counts: { pending: number; approved: number } }> {
    const rows = await this.repo.listFor(userId, eventId);
    if (!rows) throw new NotFoundException('Event not found');
    return {
      wishes: rows.map(view),
      counts: { pending: rows.filter((r) => r.status === 'pending').length, approved: rows.filter((r) => r.status === 'approved').length },
    };
  }

  async review(userId: string, eventId: string, id: string, input: ReviewWishInput): Promise<WishView> {
    const row = await this.repo.review(userId, eventId, id, input.approved);
    if (!row) throw new NotFoundException('Wish not found');
    return view(row);
  }

  async delete(userId: string, eventId: string, id: string) {
    if (!(await this.repo.delete(userId, eventId, id))) throw new NotFoundException('Wish not found');
  }
}

const wallView = (r: WishRow): WallWishView => ({ name: r.name, message: r.message, at: r.createdAt });
const view = (r: WishRow): WishView => ({ id: r.id, ...wallView(r), approved: r.status === 'approved' });
