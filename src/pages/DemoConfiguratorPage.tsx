import { useEffect, useMemo } from 'react'
import { ConfiguratorCore } from './ConfiguratorPage'
import { vitreaDemoData } from '../lib/vitreaDemo'

/** Standalone demo of the configurator for the made-up company Vitrea d.o.o. Nothing is saved to a database. */
export default function DemoConfiguratorPage() {
  const data = useMemo(() => vitreaDemoData(), [])
  useEffect(() => { document.title = 'Konfigurator oken · Vitrea d.o.o. (demo)' }, [])
  return (
    <ConfiguratorCore data={data} slug="vitrea-demo" demo
      notice="Demo: Vitrea d.o.o. je izmišljeno podjetje za namen demonstracije delovanja spletnega konfiguratorja. Cene so izmišljene, ponudba pa ni pravno veljavna." />
  )
}
