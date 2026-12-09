import { useLocation } from 'react-router-dom'

/**
 * One line at the very top of every page, so nobody takes this for the finished thing while the
 * domain is already pointed at it. It scrolls away with the page; the headers below stay sticky.
 * The supplier's own configurator is left alone — that page belongs to them, not to us.
 */
export default function BetaBar() {
  const { pathname } = useLocation()
  if (pathname.startsWith('/k/')) return null
  return (
    <div className="w-full bg-[#101112] text-white">
      <p className="mx-auto max-w-[1400px] px-4 py-2.5 text-center text-[13.5px] leading-6 font-medium tracking-[-0.01em]">
        Beta različica · aplikacija je v testiranju
      </p>
    </div>
  )
}
