import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { User } from '../../users/users.repository.js';
import { CohostsRepository, MAX_COHOSTS } from './cohosts.repository.js';

export interface CohostsView {
  owner: { email: string };
  /** The caller's own address, to find themselves in the list. */
  me: string;
  /** Whether the caller is the owner: only the owner chooses co-hosts. */
  isOwner: boolean;
  cohosts: { email: string; joined: boolean; addedAt: Date }[];
  max: number;
}

@Injectable()
export class CohostsService {
  constructor(private readonly repo: CohostsRepository) {}

  async list(user: User, eventId: string): Promise<CohostsView> {
    const found = await this.repo.list(user.id, eventId);
    if (!found) throw new NotFoundException('Event not found');
    return {
      owner: { email: found.ownerEmail },
      me: user.email,
      isOwner: found.ownerId === user.id,
      cohosts: found.cohosts.map((c) => ({ email: c.email, joined: c.joined, addedAt: c.createdAt })),
      max: MAX_COHOSTS,
    };
  }

  async add(user: User, eventId: string, email: string): Promise<CohostsView> {
    const current = await this.repo.list(user.id, eventId);
    if (current?.ownerEmail === email) throw new BadRequestException(['email: That is your own address: you already own this event']);
    const result = await this.repo.add(user.id, eventId, email);
    if (result === 'not-found') throw new NotFoundException('Event not found');
    if (result === 'not-owner') throw new ForbiddenException('Only the owner of the event can add co-hosts.');
    if (result === 'already') throw new ConflictException('That person is already a co-host.');
    if (result === 'full') throw new BadRequestException([`email: An event can have only ${MAX_COHOSTS} co-host. Remove the current one first.`]);
    return this.list(user, eventId);
  }

  async remove(user: User, eventId: string, email: string): Promise<CohostsView | null> {
    const result = await this.repo.remove(user.id, user.email, eventId, email);
    if (result === 'not-found') throw new NotFoundException('Co-host not found');
    if (result === 'not-allowed') throw new ForbiddenException('Only the owner can remove other co-hosts.');
    // A co-host who removed themselves can no longer see the event.
    return (await this.repo.list(user.id, eventId)) ? this.list(user, eventId) : null;
  }
}
