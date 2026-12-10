// The pieces every public page shares: tokens, the navbar, the footer, the language picker,
// the call-to-action button and the fade-in wrapper. The landing page and the pricing page use them.
import '@fontsource-variable/geist'
import { Link, useLocation } from 'react-router-dom'
import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Check, ChevronDown, Globe, Menu, X } from 'lucide-react'
import AppLogo from '../ui/AppLogo'
import { entityLines } from '../../lib/legalEntity'

/* ── tokens ─────────────────────────────────────────────────────────── */
export const INK = '#041818'
export const MUTED = 'rgba(4,24,24,0.66)'
export const HAIR = 'rgba(4,24,24,0.10)'
export const ON_DARK = '#dff9f9'
export const GREEN = '#81de60'
export const GREY_BAND = '#f4f5f7'
export const SHADOW = '0 12px 40px rgba(60,79,109,0.10), 0 2px 8px rgba(60,79,109,0.05)'
export const FONT = "'Geist Variable', Inter, ui-sans-serif, system-ui, sans-serif"
export const WRAP = 'max-w-[1730px] mx-auto px-6 sm:px-10 lg:px-16'
/** the sentence under a title: same size, same weight, same black, on every public page */
export const LEAD = 'text-[19px] leading-[1.55] sm:text-[21px] sm:leading-[1.5]'
export const LEAD_STYLE = { color: INK, fontWeight: 450 } as React.CSSProperties

export function Cta({ to, children, tone = 'green', small = false }: { to: string; children: React.ReactNode; tone?: 'green' | 'ink'; small?: boolean }) {
  const style = tone === 'green' ? { backgroundColor: GREEN, color: INK } : { backgroundColor: INK, color: '#ffffff' }
  return (
    <Link to={to} style={style}
      className={`inline-flex items-center gap-2 whitespace-nowrap rounded-lg font-medium transition-[opacity,transform] hover:opacity-90 active:scale-[0.99] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#266df0] ${small ? 'h-10 pl-4 pr-3.5 text-[15px]' : 'h-12 pl-6 pr-5 text-[16px]'}`}>
      {children}<ArrowRight className={small ? 'w-4 h-4' : 'w-[18px] h-[18px]'} />
    </Link>
  )
}

/**
 * The blue wash the public pages open on: a sky that fades into white under the first screen.
 * Give it the height of the area it should cover; it draws behind whatever stands on top of it.
 */
export function BlueWash({ height }: { height: number }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0" style={{ height }}>
      <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg, #bcd8fb 0%, #d4e6fc 20%, #e9f2fe 42%, #f7fbff 62%, #ffffff 80%)' }} />
      <div className="absolute inset-0" style={{ background: 'radial-gradient(1400px 1000px at 78% 10%, rgba(104,165,246,0.08), rgba(255,255,255,0) 64%)' }} />
      <div className="absolute inset-0" style={{ background: 'radial-gradient(900px 520px at 6% 80%, rgba(255,255,255,0.88), rgba(255,255,255,0) 60%)' }} />
      <div className="absolute inset-x-0 bottom-0 h-72" style={{ background: 'linear-gradient(180deg, rgba(255,255,255,0), #ffffff 86%)' }} />
    </div>
  )
}

/** fades a block in the first time it comes into view; honours prefers-reduced-motion */
export function Reveal({ children, delay = 0, className = '' }: { children: React.ReactNode; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setShown(true); return }
    const io = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) { setShown(true); io.disconnect() }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return (
    <div ref={ref} className={className} style={{
      opacity: shown ? 1 : 0,
      transform: shown ? 'none' : 'translateY(16px)',
      transition: `opacity 600ms ease ${delay}ms, transform 700ms cubic-bezier(0.22,1,0.36,1) ${delay}ms`,
    }}>{children}</div>
  )
}

/** the language picker: a compact one in the bar, a bordered one in the footer that opens upwards */
export function LangMenu({ lang, setLang, onDark, footer = false }: { lang: 'sl' | 'en'; setLang: (l: 'sl' | 'en') => void; onDark: boolean; footer?: boolean }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const down = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', down); document.addEventListener('keydown', key)
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key) }
  }, [open])
  return (
    <div ref={ref} className={footer ? 'relative' : 'relative hidden sm:block'}>
      {footer ? (
        <button type="button" onClick={() => setOpen(o => !o)} aria-haspopup="menu" aria-expanded={open}
          className="inline-flex items-center gap-2 h-9 pl-3.5 pr-3 rounded-lg text-[14px] text-white transition-colors hover:bg-white/10"
          style={{ border: '1px solid rgba(255,255,255,0.22)' }}>
          <Globe className="w-4 h-4" />{lang === 'sl' ? 'Slovensko' : 'English'}<ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      ) : (
        <button type="button" onClick={() => setOpen(o => !o)} aria-haspopup="menu" aria-expanded={open}
          className="h-10 px-3 inline-flex items-center gap-1.5 rounded-lg text-[15px] font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#266df0]"
          style={{ color: onDark ? ON_DARK : INK }}>
          {lang === 'sl' ? 'SL' : 'EN'}<ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      )}
      {open && (
        <div role="menu" className={`absolute right-0 w-44 ${footer ? 'bottom-full mb-2' : 'mt-1.5'}`}>
          <div className="rounded-xl bg-white py-1.5" style={{ border: `1px solid ${HAIR}`, boxShadow: SHADOW }}>
            {([['sl', 'Slovensko'], ['en', 'English']] as const).map(([k, label]) => (
              <button key={k} type="button" role="menuitem" onClick={() => { setLang(k); setOpen(false) }}
                className="w-full flex items-center justify-between px-3.5 py-2 text-[15px] text-left transition-colors hover:bg-black/5"
                style={{ color: INK }}>
                {label}{lang === k && <Check className="w-4 h-4" style={{ color: '#00a35f' }} />}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

/** a link to a part of the landing page; plain anchor there, a route plus anchor elsewhere */
function PageLink({ href, className, style, onClick, children }: { href: string; className?: string; style?: React.CSSProperties; onClick?: () => void; children: React.ReactNode }) {
  const onHome = useLocation().pathname === '/'
  if (href.startsWith('#')) {
    return onHome
      ? <a href={href} className={className} style={style} onClick={onClick}>{children}</a>
      : <Link to={'/' + href} className={className} style={style} onClick={onClick}>{children}</Link>
  }
  if (href.startsWith('mailto:')) return <a href={href} className={className} style={style} onClick={onClick}>{children}</a>
  return <Link to={href} className={className} style={style} onClick={onClick}>{children}</Link>
}

/** the bar: clear while the top of the page shows, then a frosted light bar */
export function PublicNav({ sl, setLang }: { sl: boolean; setLang: (l: 'sl' | 'en') => void }) {
  const path = useLocation().pathname
  const onHome = path === '/'
  const [scrolled, setScrolled] = useState(false)
  // on a phone the links have nowhere to go, so they live behind this
  const [menu, setMenu] = useState(false)
  useEffect(() => { setMenu(false) }, [path])
  useEffect(() => {
    if (!menu) return
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false)
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [menu])
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 120)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
  const links: [string, string, string][] = [
    ['/demo/konfigurator', 'Konfigurator', 'Configurator'],
    ['/funkcionalnosti', 'Funkcionalnosti', 'Features'],
    ['/kako-zaceti', 'Kako začeti', 'Getting started'],
    ['/cenik', 'Cenik', 'Pricing'],
  ]
  return (
    <header className="sticky top-0 z-40 transition-colors duration-300"
      style={scrolled
        ? { backgroundColor: 'rgba(255,255,255,0.68)', backdropFilter: 'blur(18px) saturate(150%)', WebkitBackdropFilter: 'blur(18px) saturate(150%)' }
        : { backgroundColor: 'transparent' }}>
      <div className={`${WRAP} h-16 sm:h-20 flex items-center justify-between gap-4`}>
        <div className="flex items-center gap-8 min-w-0">
          <Link to="/" className="shrink-0" onClick={e => {
            if (!onHome) return
            e.preventDefault()
            // the address keeps the last anchor otherwise, and a reload would drop the reader back down the page
            window.history.replaceState(null, '', window.location.pathname + window.location.search)
            window.scrollTo({ top: 0, behavior: 'smooth' })
          }}><AppLogo size="md" showName /></Link>
          <nav className="hidden lg:flex items-center gap-7">
            {links.map(([href, s, e]) => (
              <PageLink key={href} href={href} className="text-[15px] font-medium whitespace-nowrap transition-opacity hover:opacity-60" style={{ color: INK }}>{sl ? s : e}</PageLink>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-1 sm:gap-3">
          <LangMenu lang={sl ? 'sl' : 'en'} setLang={setLang} onDark={false} />
          <Link to="/login" className="hidden sm:inline-flex h-10 px-3 items-center rounded-lg text-[15px] font-medium transition-colors"
            style={{ color: INK }}>{sl ? 'Prijava' : 'Log in'}</Link>
          <span className="hidden sm:inline-flex"><Cta to="/register" tone="ink" small>{sl ? 'Začnite brezplačno' : 'Start for free'}</Cta></span>
          <button type="button" onClick={() => setMenu(o => !o)} aria-expanded={menu}
            aria-label={sl ? 'Meni' : 'Menu'}
            className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg transition-colors hover:bg-black/5"
            style={{ color: INK }}>
            {menu ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* the phone menu: the same links, one under the other, with the two buttons at the end */}
      {menu && (
        <div className="lg:hidden border-t" style={{ borderColor: HAIR, backgroundColor: 'rgba(255,255,255,0.96)', backdropFilter: 'blur(18px) saturate(150%)', WebkitBackdropFilter: 'blur(18px) saturate(150%)' }}>
          <nav className={`${WRAP} py-3 flex flex-col`}>
            {links.map(([href, s, e]) => (
              <PageLink key={href} href={href} onClick={() => setMenu(false)}
                className="py-3 text-[16px] font-medium border-b" style={{ color: INK, borderColor: HAIR }}>{sl ? s : e}</PageLink>
            ))}
            <div className="flex flex-col gap-2 pt-4 pb-2">
              <span className="[&>a]:w-full [&>a]:justify-center [&>a]:h-12 [&>a]:whitespace-nowrap">
                <Cta to="/register" tone="ink" small>{sl ? 'Začnite brezplačno' : 'Start for free'}</Cta>
              </span>
              <Link to="/login" onClick={() => setMenu(false)}
                className="h-12 inline-flex items-center justify-center rounded-lg text-[15px] font-medium"
                style={{ color: INK, border: `1px solid ${HAIR}` }}>{sl ? 'Prijava' : 'Log in'}</Link>
            </div>
            <div className="flex items-center gap-2 pb-1">
              {(['sl', 'en'] as const).map(l => (
                <button key={l} type="button" onClick={() => { setLang(l); setMenu(false) }}
                  className="h-9 px-3 rounded-lg text-[14px] font-medium transition-colors"
                  style={(l === 'sl') === sl ? { backgroundColor: INK, color: '#ffffff' } : { color: MUTED, border: `1px solid ${HAIR}` }}>
                  {l === 'sl' ? 'Slovensko' : 'English'}
                </button>
              ))}
            </div>
          </nav>
        </div>
      )}
    </header>
  )
}

/** the footer on deep black: everything white */
export function PublicFooter({ sl, setLang }: { sl: boolean; setLang: (l: 'sl' | 'en') => void }) {
  const cols: [string, [string, string][]][] = [
    [sl ? 'Platforma' : 'Platform', [[sl ? 'Konfigurator' : 'Configurator', '/demo/konfigurator'], [sl ? 'Funkcionalnosti' : 'Features', '/funkcionalnosti'], [sl ? 'Kako začeti' : 'Getting started', '/kako-zaceti'], [sl ? 'Cenik' : 'Pricing', '/cenik']]],
    [sl ? 'Podpora' : 'Support', [[sl ? 'Pogosta vprašanja' : 'FAQ', '#vprasanja'], [sl ? 'Kontakt' : 'Contact', 'mailto:info@tce.si'], [sl ? 'Prijava' : 'Log in', '/login']]],
    [sl ? 'Podjetje' : 'Company', [[sl ? 'Pogoji uporabe' : 'Terms of service', '/terms'], [sl ? 'Politika zasebnosti' : 'Privacy policy', '/privacy']]],
  ]
  return (
    <footer style={{ backgroundColor: '#0a0b0b', color: '#ffffff' }}>
      <div className={`${WRAP} pt-20 sm:pt-24 pb-10`}>
        <div className="grid gap-14 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr] lg:gap-10">
          <div className="max-w-[340px]">
            <AppLogo size="md" showName dark />
            <p className="mt-6 text-[17px] leading-[1.6]" style={{ fontWeight: 450 }}>
              {sl ? 'Spletni konfigurator oken, avtomatizirana priprava ponudb in pregled prodaje na enem mestu.' : 'An online window configurator, automated quote preparation and a view of your sales in one place.'}
            </p>
          </div>
          {cols.map(([title, links]) => (
            <div key={title}>
              <p className="text-[13px] font-medium uppercase tracking-[0.12em]">{title}</p>
              <div className="mt-6 flex flex-col gap-3.5 text-[16px]">
                {links.map(([label, href]) => <PageLink key={label} href={href} className="w-fit transition-opacity hover:opacity-60">{label}</PageLink>)}
              </div>
            </div>
          ))}
        </div>
        {/* who the provider is: the law wants this on the site, not only in the terms */}
        <div className="mt-20 pt-7 text-[13.5px] leading-6" style={{ borderTop: '1px solid rgba(255,255,255,0.14)', color: 'rgba(255,255,255,0.62)' }}>
          <p className="font-medium" style={{ color: 'rgba(255,255,255,0.86)' }}>{sl ? 'Ponudnik storitve' : 'Service provider'}</p>
          <p className="mt-1.5 max-w-[760px]">{entityLines(sl).join(' · ')}</p>
        </div>
        <div className="mt-7 flex flex-wrap items-center justify-between gap-4 text-[14px]">
          <span>© {new Date().getFullYear()} Fenestio. {sl ? 'Vse pravice pridržane.' : 'All rights reserved.'}</span>
          <LangMenu lang={sl ? 'sl' : 'en'} setLang={setLang} onDark footer />
        </div>
      </div>
    </footer>
  )
}

/** the dark closing call that ends the public pages */
export function ClosingCall({ sl }: { sl: boolean }) {
  return (
    <section style={{ backgroundColor: '#161818', color: '#ffffff' }}>
      <div className={`${WRAP} py-28 sm:py-36 text-center`}>
        <Reveal>
          <h2 className="mx-auto text-balance text-[34px] leading-[1.12] sm:text-[46px] sm:leading-[1.1] lg:text-[52px] tracking-[-0.028em]">
            {sl
              ? <>Naj Fenestio prevzame <br className="hidden sm:block" />pripravo ponudb, vi pa se <br className="hidden sm:block" />osredotočite na prodajo.</>
              : <>Let Fenestio prepare <br className="hidden sm:block" />your quotes, and you focus <br className="hidden sm:block" />on selling.</>}
          </h2>
          <div className="mt-10 flex flex-col items-center">
            <Link to="/register" className="inline-flex h-12 items-center gap-2 rounded-lg pl-6 pr-5 text-[16px] font-medium transition-opacity hover:opacity-90" style={{ backgroundColor: '#ffffff', color: INK }}>
              {sl ? 'Začnite brezplačno' : 'Start for free'}<ArrowRight className="w-[18px] h-[18px]" />
            </Link>
          </div>
        </Reveal>
      </div>
    </section>
  )
}

/**
 * The opening of a page that a nav link leads to: an eyebrow, the title over two lines and one
 * sentence under it. It gives such a page the weight of the landing hero, so moving between the
 * pages feels the same as arriving on the first one.
 */
export function PageHero({ title, sub, wash = 760, sl = true }: { title: [string, string]; sub: string; wash?: number; sl?: boolean }) {
  return (
    <div className="relative overflow-hidden -mt-16 sm:-mt-20 pt-16 sm:pt-20 bg-white">
      <BlueWash height={wash} />
      <section className="relative pt-12 sm:pt-24 lg:pt-28 pb-16 sm:pb-20 lg:pb-24">
      <div className={WRAP}>
        <Reveal>
          <h1 className="text-center text-[31px] leading-[1.2] sm:text-[52px] sm:leading-[1.14] lg:text-[62px] lg:leading-[1.12] tracking-[-0.028em]" style={{ color: INK }}>
            {title[0]}<span className="hidden sm:inline"><br /></span><span className="sm:hidden"> </span>{title[1]}
          </h1>
          <p className={`mt-7 sm:mt-8 mx-auto max-w-[58ch] text-center ${LEAD}`} style={LEAD_STYLE}>{sub}</p>
          <div className="mt-9 sm:mt-10 flex justify-center">
            <Cta to="/register" tone="ink">{sl ? 'Začnite brezplačno' : 'Start for free'}</Cta>
          </div>
        </Reveal>
      </div>
      </section>
    </div>
  )
}
