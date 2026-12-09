import { useEffect } from 'react'
import { useLanguage } from '../hooks/useLanguage'
import { INK, FONT, PublicNav, PublicFooter, ClosingCall } from '../components/landing/PublicChrome'
import { FeaturesSection } from './LandingPage'

/** Funkcionalnosti on a page of its own, so the nav moves between pages instead of scrolling. */
export default function FeaturesPage() {
  const { lang, setLang } = useLanguage()
  const sl = lang !== 'en'
  useEffect(() => { window.scrollTo(0, 0) }, [])
  return (
    <div className="fen-public min-h-screen bg-white" style={{ fontFamily: FONT, color: INK }}>
      <PublicNav sl={sl} setLang={setLang} />
      <div className="pt-10 sm:pt-14">
        <FeaturesSection sl={sl} />
      </div>
      <ClosingCall sl={sl} />
      <PublicFooter sl={sl} setLang={setLang} />
    </div>
  )
}
