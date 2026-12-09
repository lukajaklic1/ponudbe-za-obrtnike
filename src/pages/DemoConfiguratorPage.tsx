import { useEffect, useMemo } from 'react'
import { ConfiguratorCore } from './ConfiguratorPage'
import { vitreaDemoData } from '../lib/vitreaDemo'
import { useLanguage } from '../hooks/useLanguage'
import { INK, FONT, PublicNav, PublicFooter } from '../components/landing/PublicChrome'

/**
 * Standalone demo of the configurator for the made-up company Vitrea d.o.o. Nothing is saved.
 * It keeps the public navigation above it, so stepping into the demo from the site does not throw
 * the reader into a different page altogether.
 */
export default function DemoConfiguratorPage() {
  const data = useMemo(() => vitreaDemoData(), [])
  const { lang, setLang } = useLanguage()
  const sl = lang !== 'en'
  useEffect(() => { document.title = 'Konfigurator oken · Vitrea d.o.o. (demo)' }, [])
  return (
    <div className="fen-public min-h-screen bg-white" style={{ fontFamily: FONT, color: INK }}>
      <PublicNav sl={sl} setLang={setLang} />
      <ConfiguratorCore data={data} slug="vitrea-demo" demo hideHeader
        notice="Demo: Vitrea d.o.o. je izmišljeno podjetje. Cene so izmišljene, ponudba ni pravno veljavna." />
      <PublicFooter sl={sl} setLang={setLang} />
    </div>
  )
}
