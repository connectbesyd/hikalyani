/** Stars for a rating (1-5), or for an average with how many reviews it comes from. Read aloud as words. */
export function Stars({ rating, average, count }: { rating?: number; average?: number; count?: number }) {
  const value = rating ?? average ?? 0
  const filled = Math.round(value)
  const label =
    rating !== undefined
      ? `${rating} out of 5 stars`
      : `Rated ${average} out of 5 from ${count} ${count === 1 ? 'review' : 'reviews'}`
  return (
    <span className="stars" role="img" aria-label={label}>
      <span aria-hidden="true">
        {'★'.repeat(filled)}
        <span className="stars-off">{'★'.repeat(5 - filled)}</span>
      </span>
      {average !== undefined && (
        <span className="stars-text" aria-hidden="true">
          {' '}
          {average} ({count})
        </span>
      )}
    </span>
  )
}
