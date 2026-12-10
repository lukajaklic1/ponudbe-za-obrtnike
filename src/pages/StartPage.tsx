import { useEffect } from 'react'
import { useLanguage } from '../hooks/useLanguage'
import { INK, FONT, PublicNav, PublicFooter, PageHero, ClosingCall } from '../components/landing/PublicChrome'
import { StartSection } from './LandingPage'

/** Kako začeti on a page of its own. */
export default function StartPage() {
  const { lang, setLang } = useLanguage()
  const sl = lang !== 'en'
  useEffect(() => { window.scrollTo(0, 0) }, [])
  return (
    <div className="fen-public min-h-screen bg-white" style={{ fontFamily: FONT, color: INK }}>
      <PublicNav sl={sl} setLang={setLang} />
      <PageHero
        eyebrow={sl ? 'Kako začeti' : 'Getting started'}
        title={sl ? ['Od registracije do prve ponudbe', 'v štirih preprostih korakih'] : ['From sign-up to your first quote', 'in four simple steps']}
        sub={sl ? 'Brez namestitve in brez kreditne kartice. Prvih 14 dni imate odprte vse funkcionalnosti, da program preizkusite na svojih izdelkih in cenah.'
                : 'No installation and no credit card. For the first 14 days every feature is open, so you can try it on your own products and prices.'} />
      <StartSection sl={sl} hero />
      <ClosingCall sl={sl} />
      <PublicFooter sl={sl} setLang={setLang} />
    </div>
  )
}
