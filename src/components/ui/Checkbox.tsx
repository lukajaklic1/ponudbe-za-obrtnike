import { Check } from 'lucide-react'

// App-wide checkbox: rounded box, blue with a white tick when checked, label clickable.
export default function Checkbox({ checked, onChange, label, disabled, size = 'sm' }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean; size?: 'sm' | 'xs' }) {
  return (
    // relative: the hidden input stays next to the box, so clicking does not scroll the page to it
    <label className={`relative inline-flex items-center gap-2.5 select-none group w-fit ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={e => onChange(e.target.checked)} className="sr-only peer" />
      <span className={`flex items-center justify-center w-[18px] h-[18px] rounded-[5px] border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-gray-400 peer-focus-visible:ring-offset-1 ${checked ? 'bg-[#101112] border-[#101112]' : 'bg-white border-gray-300 group-hover:border-gray-400'}`}>
        {checked && <Check className="w-3 h-3 text-white" strokeWidth={3} />}
      </span>
      <span className={size === 'xs' ? 'text-xs text-[#6b6b6b]' : 'text-sm text-gray-800'}>{label}</span>
    </label>
  )
}
