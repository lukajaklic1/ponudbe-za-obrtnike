import { useEffect } from 'react'
import { useLanguage } from '../hooks/useLanguage'
import { INK, FONT, PublicNav, PublicFooter, PageHero, ClosingCall } from '../components/landing/PublicChrome'
import { FeaturesSection } from './LandingPage'

/** Funkcionalnosti on a page of its own, so the nav moves between pages instead of scrolling. */
export default function FeaturesPage() {
  const { lang, setLang } = useLanguage()
  const sl = lang !== 'en'
  useEffect(() => { window.scrollTo(0, 0) }, [])
  return (
    <div className="fen-public min-h-screen bg-white" style={{ fontFamily: FONT, color: INK }}>
      <PublicNav sl={sl} setLang={setLang} />
      <PageHero
        eyebrow={sl ? 'Funkcionalnosti' : 'Features'}
        title={sl ? ['Vse, kar potrebujete', 'za učinkovito prodajo oken'] : ['Everything you need', 'to sell windows effectively']}
        sub={sl ? 'Spletni konfigurator, ponudbe, stranke in cenik v enem programu — od prvega povpraševanja do sklenjene prodaje.'
                : 'An online configurator, quotes, customers and price lists in one place — from the first enquiry to the closed sale.'} />
      <FeaturesSection sl={sl} hero />
      <ClosingCall sl={sl} />
      <PublicFooter sl={sl} setLang={setLang} />
    </div>
  )
}
