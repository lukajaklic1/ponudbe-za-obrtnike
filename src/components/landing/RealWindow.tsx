// A window drawn to look like a window, not like a technical sketch: a frame with depth, glass
// with a sky in it and a reflection across it, a handle and a sill. The app's WindowDrawing stays
// what it is — a measured schematic — and this one is for the public page, where a picture has to
// look like the thing it is selling.
interface Props {
  /** the frame's colour; the default is the anthracite the story picks */
  frame?: string
  width?: number
  className?: string
}

export default function RealWindow({ frame = '#3b3f44', width = 320, className }: Props) {
  // one id per colour is enough: two windows of the same colour can share their gradients
  const k = frame.replace('#', '')
  return (
    <svg width={width} height={width * 0.76} viewBox="0 0 320 243" fill="none" className={className} aria-hidden>
      <defs>
        <linearGradient id={`sky-${k}`} x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0%" stopColor="#cfe3f6" />
          <stop offset="46%" stopColor="#e6eff7" />
          <stop offset="100%" stopColor="#dfe7e2" />
        </linearGradient>
        <linearGradient id={`frame-${k}`} x1="0" y1="0" x2="0.5" y2="1">
          <stop offset="0%" stopColor={frame} stopOpacity="0.92" />
          <stop offset="55%" stopColor={frame} />
          <stop offset="100%" stopColor={frame} stopOpacity="0.86" />
        </linearGradient>
        <linearGradient id={`sill-${k}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#e9ebee" />
          <stop offset="100%" stopColor="#c7ccd2" />
        </linearGradient>
        <clipPath id={`glassL-${k}`}><rect x="46" y="36" width="94" height="158" rx="2" /></clipPath>
        <clipPath id={`glassR-${k}`}><rect x="180" y="36" width="94" height="158" rx="2" /></clipPath>
      </defs>

      {/* the sill it sits on */}
      <rect x="14" y="212" width="292" height="15" rx="3" fill={`url(#sill-${k})`} />
      <rect x="14" y="225" width="292" height="3" rx="1.5" fill="#aab1b8" opacity="0.55" />

      {/* the frame */}
      <rect x="24" y="14" width="272" height="200" rx="5" fill={`url(#frame-${k})`} />
      <rect x="24.8" y="14.8" width="270.4" height="198.4" rx="4.4" stroke="#ffffff" strokeOpacity="0.16" strokeWidth="1.6" />

      {/* two sashes, each with its own frame */}
      {([[36, 'L'], [170, 'R']] as const).map(([x, side]) => (
        <g key={side}>
          <rect x={x} y="26" width="114" height="178" rx="3" fill={`url(#frame-${k})`} />
          <rect x={x + 0.8} y="26.8" width="112.4" height="176.4" rx="2.4" stroke="#ffffff" strokeOpacity="0.18" strokeWidth="1.4" />
          <rect x={x + 10} y="36" width="94" height="158" rx="2" fill={`url(#sky-${k})`} />
          {/* what is behind the glass: a horizon and a hint of green */}
          <g clipPath={`url(#glass${side}-${k})`}>
            <rect x={x + 10} y="150" width="94" height="44" fill="#cbd9c9" opacity="0.75" />
            <circle cx={x + 34} cy="150" r="22" fill="#b9cdb6" opacity="0.7" />
            <circle cx={x + 74} cy="156" r="16" fill="#c3d4bf" opacity="0.6" />
            {/* the reflection across the pane */}
            <path d={`M${x + 4} 120 L${x + 64} 30 L${x + 86} 30 L${x + 4} 152 Z`} fill="#ffffff" opacity="0.34" />
            <path d={`M${x + 70} 30 L${x + 98} 30 L${x + 14} 158 L${x + 4} 158 Z`} fill="#ffffff" opacity="0.18" />
          </g>
          <rect x={x + 10} y="36" width="94" height="158" rx="2" stroke={frame} strokeOpacity="0.5" strokeWidth="1.2" />
        </g>
      ))}

      {/* the handle, on the sash that opens */}
      <rect x="166" y="104" width="7" height="30" rx="3.5" fill="#e8eaec" />
      <rect x="166.7" y="104.7" width="5.6" height="28.6" rx="2.8" stroke="#ffffff" strokeOpacity="0.7" strokeWidth="1" />
      <rect x="158" y="112" width="12" height="14" rx="3" fill="#dfe2e5" />
    </svg>
  )
}
