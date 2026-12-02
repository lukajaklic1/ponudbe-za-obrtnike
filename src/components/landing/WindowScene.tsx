// What belongs beside a window maker's headline is not a window cut out on a background — it is a
// room with light coming through one. So: a wall, a window set into it, two shafts of light falling
// across the floor, a plant in the corner. Flat shapes in the page's own colours, landscape at 3:2,
// so it sits in the panel without looking like clip art.
interface Props {
  className?: string
  /** the frame's colour */
  frame?: string
}

export default function WindowScene({ className, frame = '#2f3338' }: Props) {
  return (
    <svg viewBox="0 0 480 320" fill="none" className={className} aria-hidden preserveAspectRatio="xMidYMid meet">
      <defs>
        <linearGradient id="ws-glass" x1="0" y1="0" x2="0.3" y2="1">
          <stop offset="0%" stopColor="#bcd9f2" />
          <stop offset="52%" stopColor="#dceaf6" />
          <stop offset="100%" stopColor="#c6dcee" />
        </linearGradient>
        <linearGradient id="ws-wall" x1="0" y1="0" x2="0.2" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.07" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0.015" />
        </linearGradient>
        <linearGradient id="ws-shaft" x1="0" y1="0" x2="0.6" y2="1">
          <stop offset="0%" stopColor="#dceaf6" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#dceaf6" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="ws-floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.10" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0.02" />
        </linearGradient>
        <linearGradient id="ws-frame" x1="0" y1="0" x2="0.7" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.22" />
          <stop offset="40%" stopColor="#ffffff" stopOpacity="0.04" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.22" />
        </linearGradient>
      </defs>

      {/* the wall, and the floor it stands on */}
      <rect x="0" y="0" width="480" height="256" fill="url(#ws-wall)" />
      <rect x="0" y="256" width="480" height="64" fill="url(#ws-floor)" />
      <rect x="0" y="252" width="480" height="5" fill="#ffffff" opacity="0.10" />

      {/* the light that falls through the glass */}
      <path d="M150 74 L121 256 L246 256 L236 74 Z" fill="url(#ws-shaft)" />
      <path d="M252 74 L262 256 L380 256 L336 74 Z" fill="url(#ws-shaft)" />

      {/* the window */}
      <g>
        <rect x="140" y="52" width="208" height="178" rx="3" fill={frame} />
        <rect x="140" y="52" width="208" height="178" rx="3" fill="url(#ws-frame)" />
        {([150, 250] as const).map(x => (
          <g key={x}>
            <rect x={x} y="62" width="88" height="158" rx="2" fill={frame} />
            <rect x={x} y="62" width="88" height="158" rx="2" fill="url(#ws-frame)" />
            <rect x={x + 8} y="70" width="72" height="142" rx="1.5" fill="url(#ws-glass)" />
            {/* the light sitting on the pane */}
            <path d={`M${x + 8} 182 L${x + 56} 70 L${x + 72} 70 L${x + 8} 212 Z`} fill="#ffffff" opacity="0.30" />
            <path d={`M${x + 62} 70 L${x + 80} 70 L${x + 24} 212 L${x + 10} 212 Z`} fill="#ffffff" opacity="0.14" />
            <rect x={x + 8} y="70" width="72" height="142" rx="1.5" stroke="#000000" strokeOpacity="0.18" strokeWidth="1.1" />
          </g>
        ))}
        {/* the handle, on the sash that opens */}
        <rect x="243" y="134" width="6" height="24" rx="3" fill="#e3e6e9" />
        {/* the sill */}
        <rect x="128" y="230" width="232" height="11" rx="2" fill="#ffffff" opacity="0.72" />
        <rect x="128" y="239" width="232" height="3" rx="1.5" fill="#000000" opacity="0.18" />
      </g>

      {/* a plant in the corner, because a room has one */}
      <g opacity="0.9">
        <path d="M406 236 C 392 212, 392 190, 404 170" stroke="#8fbf92" strokeOpacity="0.55" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M410 238 C 424 216, 430 196, 424 176" stroke="#8fbf92" strokeOpacity="0.45" strokeWidth="2.4" strokeLinecap="round" />
        <ellipse cx="399" cy="176" rx="13" ry="7" transform="rotate(-38 399 176)" fill="#8fbf92" fillOpacity="0.5" />
        <ellipse cx="428" cy="182" rx="12" ry="6.5" transform="rotate(34 428 182)" fill="#8fbf92" fillOpacity="0.42" />
        <ellipse cx="412" cy="162" rx="11" ry="6" transform="rotate(-6 412 162)" fill="#8fbf92" fillOpacity="0.46" />
        <path d="M392 236 H428 L424 268 H396 Z" fill="#ffffff" fillOpacity="0.16" />
        <path d="M392 236 H428 L427 243 H393 Z" fill="#ffffff" fillOpacity="0.10" />
      </g>
    </svg>
  )
}
