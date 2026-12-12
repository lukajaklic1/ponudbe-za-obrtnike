import { Lock } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useLanguage } from '../../hooks/useLanguage'

/**
 * What a page shows when its section is not open to this person. Rights reach an open app at once,
 * so this can replace a page while someone is looking at it: they are told, not thrown out.
 */
export default function NoAccess() {
  const { lang } = useLanguage()
  const sl = lang !== 'en'
  return (
    <div className="flex items-center justify-center px-4 py-20">
      <div className="max-w-sm text-center">
        <div className="w-12 h-12 rounded-full bg-[#f1f1f1] flex items-center justify-center mx-auto"><Lock className="w-5 h-5 text-[#52525b]" /></div>
        <h1 className="text-lg font-semibold text-gray-900 mt-4">{sl ? 'Nimate dovoljenja za ogled te strani' : 'You do not have access to this page'}</h1>
        <p className="text-sm leading-6 text-[#5e5e5e] mt-2">
          {sl ? 'Za dostop prosite skrbnika vašega podjetja, da vam dodeli pravice.' : 'Ask an admin of your company to give you access.'}
        </p>
        <Link to="/home" className="mt-6 inline-flex h-10 items-center justify-center px-4 rounded-lg bg-[#101112] text-white text-sm font-medium hover:bg-[#2c2d30] transition-colors">
          {sl ? 'Na domačo stran' : 'Go to home'}
        </Link>
      </div>
    </div>
  )
}
