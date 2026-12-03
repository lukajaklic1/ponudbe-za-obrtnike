import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'
import { ConfiguratorCore } from './ConfiguratorPage'
import { vitreaDemoData } from '../lib/vitreaDemo'

/** Standalone demo of the configurator for the made-up company Vitrea d.o.o. Nothing is saved to a database. */
export default function DemoConfiguratorPage() {
  const data = useMemo(() => vitreaDemoData(), [])
  const barRef = useRef<HTMLDivElement>(null)
  const [barH, setBarH] = useState(44)
  useEffect(() => { document.title = 'Konfigurator oken · Vitrea d.o.o. (demo)' }, [])
  // the configurator's own header sticks just under the notice bar, so both stay in view
  useLayoutEffect(() => {
    const measure = () => setBarH(barRef.current?.offsetHeight ?? 44)
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])
  return (
    <div className="demo-cfg min-h-screen" style={{ '--demo-bar': `${barH}px` } as CSSProperties}>
      <div ref={barRef} className="sticky top-0 z-50 flex w-full items-center gap-4 bg-[#041818] px-5 py-2.5 text-[13px] leading-[1.5] text-white">
        <Link to="/" className="inline-flex shrink-0 items-center gap-1 text-white underline-offset-4 hover:underline">
          <ChevronLeft className="h-4 w-4" />Nazaj na Fenestio
        </Link>
        <span className="flex-1 text-center">Demo: Vitrea d.o.o. je izmišljeno podjetje za namen demonstracije delovanja spletnega konfiguratorja. Cene so izmišljene, ponudba pa ni pravno veljavna.</span>
      </div>
      <ConfiguratorCore data={data} slug="vitrea-demo" demo />
    </div>
  )
}
