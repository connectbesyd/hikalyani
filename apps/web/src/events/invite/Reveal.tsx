import { useEffect, useRef, useState, type ReactNode } from 'react'

/** Fades content in as it scrolls into view, on the real page only. */
export function Reveal({ live, className = '', children }: { live: boolean; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(!live || !('IntersectionObserver' in window))
  useEffect(() => {
    if (visible || !ref.current) return
    const io = new IntersectionObserver(
      ([en]) => {
        if (en.isIntersecting) {
          setVisible(true)
          io.disconnect()
        }
      },
      { threshold: 0.12 },
    )
    io.observe(ref.current)
    return () => io.disconnect()
  }, [visible])
  return (
    <div ref={ref} className={`${className} iv-reveal${visible ? ' is-visible' : ''}`}>
      {children}
    </div>
  )
}
