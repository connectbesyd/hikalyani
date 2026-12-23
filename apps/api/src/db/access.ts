import { sql } from 'drizzle-orm';
import { events } from './schema.js';

/**
 * True for an event the user may work on: their own, or one where the owner
 * added their email address as a co-host (E10). Every host query uses this,
 * so someone else's event is simply not found (N1). Deleting the event and
 * choosing co-hosts check the owner themselves.
 */
export const canEdit = (userId: string) =>
  sql`(${events.ownerId} = ${userId} or ${events.id} in (
    select c.event_id from event_cohosts c join users u on u.email = c.email where u.id = ${userId}
  ))`;
