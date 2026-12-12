/**
 * The last card of a settings page: delete the account. One button opens a window where two things
 * have to be typed, one under the other: the company's name and a fixed phrase. Only then the red
 * button works. Used by the company owner and by the super admin.
 */
import { useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import Modal from './Modal'

export default function DangerDelete({ companyName, phrase, title, intro, warnTitle, warnText, button, confirmButton, onDelete }: {
  companyName: string
  phrase: string
  title: string
  intro: string
  warnTitle: string
  warnText: string
  button: string
  confirmButton: string
  /** does the deleting; returns an error message, or null when done */
  onDelete: () => Promise<string | null>
}) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const ready = name.trim() === companyName.trim() && typed.trim().toLowerCase() === phrase.toLowerCase()
  const field = 'mt-1.5 h-10 w-full px-3 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#f1c9c9] focus:border-[#b42318]'

  async function go() {
    setBusy(true); setError('')
    const err = await onDelete()
    if (err) { setError(err); setBusy(false) }
  }

  return (
    <div>
      <h2 className="text-base font-semibold text-gray-900">{title}</h2>
      <p className="text-sm text-[#5e5e5e] mt-1">{intro}</p>
      <div className="mt-3 flex flex-col sm:flex-row sm:items-center gap-3 rounded-xl border border-[#f6d5d2] bg-[#fef8f7] px-4 py-3.5">
        <span className="w-6 h-6 rounded-md bg-[#d92d20] flex items-center justify-center shrink-0"><AlertTriangle className="w-3.5 h-3.5 text-white" /></span>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-gray-900">{warnTitle}</p>
          <p className="text-sm text-[#5e5e5e] mt-0.5">{warnText}</p>
        </div>
        <button type="button" onClick={() => { setName(''); setTyped(''); setError(''); setOpen(true) }}
          className="shrink-0 h-9 px-4 rounded-lg bg-[#b42318] text-white text-sm font-semibold hover:bg-[#9a1d14] transition-colors self-start sm:self-auto">
          {button}
        </button>
      </div>

      <Modal open={open} onClose={() => !busy && setOpen(false)} title={button} size="md">
        <p className="text-sm leading-6 text-[#3f3f46]">
          Tega dejanja <b>ni mogoče razveljaviti</b>. Trajno bodo izbrisani podjetje <b>{companyName}</b>, vse ponudbe,
          povpraševanja, stranke, ceniki, priloge in uporabniški računi.
        </p>
        <div className="mt-5 pt-4 border-t border-gray-200 space-y-4">
          <label className="block">
            <span className="text-sm text-[#3f3f46]">Za potrditev vpišite ime podjetja <b className="text-gray-900">{companyName}</b></span>
            <input value={name} onChange={e => setName(e.target.value)} autoComplete="off" spellCheck={false} className={field} />
          </label>
          <label className="block">
            <span className="text-sm text-[#3f3f46]">Vpišite <b className="text-gray-900">{phrase}</b></span>
            <input value={typed} onChange={e => setTyped(e.target.value)} autoComplete="off" spellCheck={false} className={field} />
          </label>
        </div>
        {error && <p className="mt-3 text-sm text-[#b42318]">{error}</p>}
        <button type="button" disabled={!ready || busy} onClick={go}
          className="mt-5 w-full h-10 rounded-lg bg-[#b42318] text-white text-sm font-semibold hover:bg-[#9a1d14] disabled:opacity-40 disabled:hover:bg-[#b42318] transition-colors">
          {busy ? 'Brišem …' : confirmButton}
        </button>
      </Modal>
    </div>
  )
}
