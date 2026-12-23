import { GoneException, NotFoundException } from '@nestjs/common';
import type { EventWithFunctions } from './invites/invites.repository.js';
import { designView } from './design.js';
import { summary } from './events.service.js';
import { lifecycleOf } from './lifecycle.js';

const NOT_AVAILABLE = 'This invitation is not available. Check the link, or ask the host for a new one.';
export const ENDED = 'This celebration has ended, and its invitation is now closed.';

/**
 * What a guest may open: a published invitation that has not closed. A draft or unknown address
 * is "not found" (nothing leaks before publishing); a closed one is "gone" (410), so the page can say so.
 */
export function assertGuestCanOpen(found: EventWithFunctions | null, extra = true): asserts found is EventWithFunctions {
  if (!found || found.event.status !== 'published' || !extra) throw new NotFoundException(NOT_AVAILABLE);
  const life = lifecycleOf(found.functions);
  if (life.closed) {
    // Enough for a warm 'it has ended' page in the event's own colours, which then invites the
    // visitor to make their own. Names and the date were public on the invitation already.
    const { title, type, typeLabel } = summary(found.event);
    const { template, theme, accentColor } = designView(found.event);
    throw new GoneException({
      statusCode: 410,
      message: ENDED,
      ended: { title, type, typeLabel, name1: found.event.name1, name2: found.event.name2, lastDate: life.lastDate, template, theme, accentColor,
        // The photo album (Google Drive or Photos) stays reachable: guests come back for the photos.
        albumUrl: found.event.showAlbum && found.event.albumUrl ? found.event.albumUrl : null },
    });
  }
}
