import { useEffect, useState } from 'react'

function HomeClock(): React.JSX.Element {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  const time = new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit'
  }).format(now)
  const date = new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric'
  }).format(now)

  return (
    <div aria-label={`${date}, ${time}`} className="mb-1 grid justify-items-center leading-none drop-shadow-lg">
      <time className="text-[clamp(66px,11vw,112px)] font-extralight tracking-[-0.085em] text-[#f6f7fb] tabular-nums" dateTime={now.toISOString()}>{time}</time>
      <span className="mt-1 text-[13px] tracking-[0.04em] text-[#eaedfc]/75 capitalize">{date}</span>
    </div>
  )
}

export default HomeClock
