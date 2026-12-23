import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { PartnerEnquiryRow, PartnerReviewRow } from '../db/schema.js';
import { summary } from '../events/events.service.js';
import type { User } from '../users/users.repository.js';
import { EngagementRepository } from './engagement.repository.js';
import type { LinksInput } from '../events/media/media.schemas.js';
import type { CreditInput, EnquiryInput, EnquiryStatusInput, ReviewInput } from './partners.schemas.js';
import { todayInIndia } from '../common/today.js';
import { PartnersRepository } from './partners.repository.js';

export interface EnquiryView {
  id: string;
  name: string;
  phone: string;
  message: string;
  eventDate: string | null;
  status: 'new' | 'read';
  createdAt: Date;
}

/** An event that credits the photographer, with only what they need to answer. */
export interface RequestView {
  eventId: string;
  title: string;
  firstDate: string | null;
  status: 'pending' | 'accepted' | 'declined';
  /** D9: the links they have shared for this event. */
  albumUrl: string | null;
  streamUrl: string | null;
  streamStartsAt: Date | null;
}

export interface ReviewView {
  rating: number;
  comment: string | null;
  /** The event it was written for, e.g. "Revanth weds Athira". */
  by: string;
  at: Date;
}

export interface CreditView {
  photographer: { slug: string; studioName: string; district: string | null; status: 'pending' | 'accepted' | 'declined' } | null;
  /** This host's own review, if they wrote one. */
  review: { rating: number; comment: string | null } | null;
  canReview: boolean;
  /** Why not, when they cannot yet. */
  reviewNote: string | null;
}

/** I6/I8/D14: enquiries, crediting a photographer on an event, and reviews. */
@Injectable()
export class EngagementService {
  constructor(
    private readonly repo: EngagementRepository,
    private readonly partners: PartnersRepository,
  ) {}

  /* ---------- enquiries ---------- */

  /** A family writes to a photographer from their public page. */
  async submitEnquiry(slug: string, input: EnquiryInput): Promise<{ received: true }> {
    const profile = await this.partners.findBySlug(slug);
    if (!profile || profile.status !== 'live') throw new NotFoundException('This photographer page is not available.');
    // A bot filled the hidden field: answer as if saved, keep nothing.
    if (input.website) return { received: true };
    const saved = await this.repo.addEnquiry(profile.id, {
      name: input.name,
      phone: input.phone,
      message: input.message,
      eventDate: input.eventDate ?? null,
    });
    if (!saved) throw new HttpException('This photographer cannot take more enquiries right now. Please try WhatsApp or a call.', HttpStatus.TOO_MANY_REQUESTS);
    return { received: true };
  }

  async enquiries(userId: string): Promise<{ enquiries: EnquiryView[]; unread: number }> {
    const profile = await this.ownProfile(userId);
    const rows = await this.repo.listEnquiries(profile.id);
    return { enquiries: rows.map(enquiryView), unread: rows.filter((r) => r.status === 'new').length };
  }

  async setEnquiryStatus(userId: string, id: string, input: EnquiryStatusInput): Promise<EnquiryView> {
    const profile = await this.ownProfile(userId);
    const row = await this.repo.setEnquiryStatus(profile.id, id, input.status);
    if (!row) throw new NotFoundException('Enquiry not found');
    return enquiryView(row);
  }

  async deleteEnquiry(userId: string, id: string): Promise<void> {
    const profile = await this.ownProfile(userId);
    if (!(await this.repo.deleteEnquiry(profile.id, id))) throw new NotFoundException('Enquiry not found');
  }

  /* ---------- the photographer answers a credit ---------- */

  async requests(userId: string): Promise<{ requests: RequestView[] }> {
    const profile = await this.ownProfile(userId);
    const rows = await this.repo.requestsFor(profile.id);
    return {
      requests: rows.map((r) => ({
        eventId: r.event.id,
        title: summary(r.event).title,
        firstDate: r.firstDate,
        status: r.status as RequestView['status'],
        albumUrl: r.event.albumUrl,
        streamUrl: r.event.streamUrl,
        streamStartsAt: r.event.streamStartsAt,
      })),
    };
  }

  async respond(userId: string, eventId: string, answer: 'accepted' | 'declined'): Promise<void> {
    const profile = await this.ownProfile(userId);
    if (!(await this.repo.respond(profile.id, eventId, answer))) throw new NotFoundException('Request not found');
  }

  /** D9: an accepted photographer shares the album and the live stream. Nothing else of the event is theirs to change. */
  async setLinks(userId: string, eventId: string, input: LinksInput) {
    const profile = await this.ownProfile(userId);
    const row = await this.repo.setLinks(profile.id, eventId, input);
    if (!row) throw new NotFoundException('Accept the request for this event first.');
    return row;
  }

  /* ---------- the host credits a photographer, and reviews them ---------- */

  async credit(user: User, eventId: string): Promise<CreditView> {
    const found = await this.repo.creditFor(user.id, eventId);
    if (!found) throw new NotFoundException('Event not found');
    const review = await this.repo.reviewOfEvent(eventId);
    const eligibility = this.eligibility(found);
    return {
      photographer: found.credit
        ? {
            slug: found.credit.profile.slug,
            studioName: found.credit.profile.studioName,
            district: found.credit.profile.district,
            status: found.credit.credit.status as 'pending' | 'accepted' | 'declined',
          }
        : null,
      review: review ? { rating: review.rating, comment: review.comment } : null,
      canReview: eligibility === null,
      reviewNote: eligibility,
    };
  }

  /** Credits a photographer (live profiles only), replacing any earlier one. They must accept. */
  async setCredit(user: User, eventId: string, input: CreditInput): Promise<CreditView> {
    if (!(await this.repo.creditFor(user.id, eventId))) throw new NotFoundException('Event not found');
    const profile = await this.partners.findBySlug(input.slug);
    if (!profile || profile.status !== 'live') throw new NotFoundException('That photographer is not listed.');
    await this.repo.setCredit(eventId, profile.id);
    return this.credit(user, eventId);
  }

  async removeCredit(user: User, eventId: string): Promise<CreditView> {
    if (!(await this.repo.creditFor(user.id, eventId))) throw new NotFoundException('Event not found');
    await this.repo.removeCredit(eventId);
    return this.credit(user, eventId);
  }

  /** I8: only a host whose photographer accepted, once the event has happened. One review per event; writing again edits it. */
  async saveReview(user: User, eventId: string, input: ReviewInput): Promise<CreditView> {
    const found = await this.repo.creditFor(user.id, eventId);
    if (!found) throw new NotFoundException('Event not found');
    const why = this.eligibility(found);
    if (why || !found.credit) throw new ForbiddenException(why ?? 'Credit a photographer first.');
    await this.repo.saveReview({
      profileId: found.credit.profile.id,
      eventId,
      authorId: user.id,
      eventTitle: summary(found.event).title,
      rating: input.rating,
      comment: input.comment ?? null,
    });
    return this.credit(user, eventId);
  }

  /* ---------- the public page ---------- */

  async reviewsFor(profileId: string): Promise<{ average: number; count: number; items: ReviewView[] }> {
    const rows = await this.repo.shownReviews(profileId);
    const rating = (await this.repo.ratings([profileId])).get(profileId);
    return { average: rating?.average ?? 0, count: rating?.count ?? 0, items: rows.map(reviewView) };
  }

  /* ---------- admin ---------- */

  async adminReviews() {
    const rows = await this.repo.adminReviews();
    return rows.map(({ review, studioName }) => ({
      id: review.id,
      studioName,
      rating: review.rating,
      comment: review.comment,
      by: review.eventTitle,
      status: review.status as 'shown' | 'hidden',
      createdAt: review.createdAt,
    }));
  }

  async setReviewStatus(id: string, status: 'shown' | 'hidden') {
    if (!(await this.repo.setReviewStatus(id, status))) throw new NotFoundException('Review not found');
    return { id, status };
  }

  /* ---------- helpers ---------- */

  private async ownProfile(userId: string) {
    const profile = await this.partners.findByOwner(userId);
    if (!profile) throw new NotFoundException('You have no photographer page yet.');
    return profile;
  }

  /** Null when the host may review; otherwise the reason, in words they can act on. */
  private eligibility(found: { event: { status: string }; firstDate: string | null; credit: { credit: { status: string } } | null }): string | null {
    if (!found.credit) return 'Credit your photographer first.';
    if (found.credit.credit.status !== 'accepted') return 'You can review once your photographer has accepted the credit.';
    if (found.event.status !== 'published') return 'You can review once the invitation has been published.';
    if (!found.firstDate || found.firstDate >= todayInIndia()) return 'You can review after the event has happened.';
    return null;
  }
}

export { todayInIndia } from '../common/today.js';

const enquiryView = (r: PartnerEnquiryRow): EnquiryView => ({
  id: r.id,
  name: r.name,
  phone: r.phone,
  message: r.message,
  eventDate: r.eventDate,
  status: r.status as 'new' | 'read',
  createdAt: r.createdAt,
});

const reviewView = (r: PartnerReviewRow): ReviewView => ({ rating: r.rating, comment: r.comment, by: r.eventTitle, at: r.createdAt });
