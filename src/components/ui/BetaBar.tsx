import { useLocation } from 'react-router-dom'

/**
 * One line at the top of the pages anybody can reach, so nobody takes this for the finished thing
 * while the domain is already pointed at it. Inside the application it would only steal height from
 * the sidebar, and on a supplier's own configurator it does not belong at all.
 */
const PUBLIC = new Set([
  '/', '/login', '/register', '/cenik', '/funkcionalnosti', '/kako-zaceti', '/privacy', '/terms',
  '/forgot-password', '/reset-password', '/accept-invite', '/demo/konfigurator',
])

export default function BetaBar() {
  const { pathname } = useLocation()
  const path = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname
  if (!PUBLIC.has(path)) return null
  return (
    <div className="w-full bg-[#101112] text-white">
      <p className="mx-auto max-w-[1400px] px-4 py-2.5 text-center text-[13.5px] leading-6 font-medium tracking-[-0.01em]">
        Beta različica · aplikacija je v testiranju
      </p>
    </div>
  )
}
