import { useLayoutEffect } from 'react'
import { useLanguage } from '../hooks/useLanguage'
import { INK, FONT, PublicNav, PublicFooter, PageHero, ClosingCall } from '../components/landing/PublicChrome'
import { StartSection } from './LandingPage'

/** Kako začeti on a page of its own. */
export default function StartPage() {
  const { lang, setLang } = useLanguage()
  const sl = lang !== 'en'
  useLayoutEffect(() => { window.scrollTo(0, 0) }, [])
  return (
    <div className="fen-public min-h-screen bg-white" style={{ fontFamily: FONT, color: INK }}>
      <PublicNav sl={sl} setLang={setLang} />
      <PageHero
        sl={sl}
        title={sl ? ['Od registracije do prve ponudbe', 'v štirih preprostih korakih'] : ['From sign-up to your first quote', 'in four simple steps']}
        sub={sl ? 'Brez namestitve in brez kreditne kartice. Prvih 14 dni so vam na voljo vse funkcionalnosti, da lahko program brezplačno preizkusite z lastnimi izdelki in ceniki.'
                : 'No installation and no credit card. For the first 14 days every feature is open, so you can try it on your own products and prices.'} />
      <StartSection sl={sl} hero />
      <ClosingCall sl={sl} />
      <PublicFooter sl={sl} setLang={setLang} />
    </div>
  )
}
