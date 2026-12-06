import { forwardRef, type InputHTMLAttributes } from 'react'
import { cn } from '../../lib/cn'

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string
  /** shows a red star after the label (the field must be filled in) */
  requiredMark?: boolean
  error?: string
  unit?: string
}

const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, error, id, unit, requiredMark, ...props }, ref) => {
    return (
      <div className="flex flex-col gap-1">
        {label && (
          <label htmlFor={id} className="text-xs font-medium" style={{ color: '#52525b' }}>
            {label}{requiredMark && <span style={{ color: '#b42318' }} aria-hidden> *</span>}
          </label>
        )}
        {unit ? (
          <div className={cn(
            'flex items-center rounded-lg border bg-white transition-colors focus-within:ring-2 focus-within:ring-gray-200 focus-within:border-[#101112]',
            error ? 'border-red-400 bg-red-50 focus-within:ring-red-400' : 'border-gray-300 hover:border-gray-400',
          )}>
            <input
              ref={ref}
              id={id}
              className={cn('flex-1 min-w-0 bg-transparent px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:outline-none', className)}
              {...props}
            />
            <span className="px-3 text-sm text-gray-500 whitespace-nowrap border-l border-gray-300 self-stretch flex items-center">{unit}</span>
          </div>
        ) : (
          <input
            ref={ref}
            id={id}
            className={cn(
              'block w-full rounded-lg border px-3 py-2 text-sm text-gray-900 placeholder-gray-400 transition-colors focus:outline-none focus:ring-2 focus:ring-gray-200 focus:border-[#101112] disabled:bg-gray-50 disabled:text-[#52525b] disabled:border-[#dcdfe3] disabled:cursor-not-allowed',
              error
                ? 'border-red-400 bg-red-50 focus:ring-red-400'
                : 'border-gray-300 bg-white hover:border-gray-400',
              className,
            )}
            {...props}
          />
        )}
        {error && <p className="text-xs text-red-600">{error}</p>}
      </div>
    )
  },
)
Input.displayName = 'Input'

export default Input
