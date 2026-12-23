import type { InvitePage } from '../../api'
import { ArchView } from './ArchView'
import { EditorialView, type InviteFrame } from './EditorialView'
import { CardView } from './CardView'
import { PosterView } from './PosterView'
import { SplitView } from './SplitView'
import { MonogramView } from './MonogramView'

export type { InviteFrame }

/**
 * The guest page. The host's template decides the layout (editorial, arch or
 * monogram); its colour palette comes from the event's theme.
 */
export function InviteView({ page, token, frame = 'live' }: { page: InvitePage; token?: string; frame?: InviteFrame }) {
  switch (page.event.template) {
    case 'arch':
      return <ArchView page={page} token={token} frame={frame} />
    case 'monogram':
      return <MonogramView page={page} token={token} frame={frame} />
    case 'card':
      return <CardView page={page} token={token} frame={frame} />
    case 'split':
      return <SplitView page={page} token={token} frame={frame} />
    case 'poster':
      return <PosterView page={page} token={token} frame={frame} />
    default:
      return <EditorialView page={page} token={token} frame={frame} />
  }
}
