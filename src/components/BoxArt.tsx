/** Cross-section of a roller shutter box on the wall: square, or with the lower front edge cut at an angle.
 *  The wall is on the left, the rolled-up shutter inside, the guide going down to the window. */
export default function BoxArt({ shape, size = 76 }: { shape: 'square' | 'bevel'; size?: number }) {
  return <svg width={size} height={size * 58 / 76} viewBox="0 0 76 58" fill="none">
    {/* wall */}
    <rect x={6} y={6} width={8} height={48} fill="#e3e6ea" />
    <line x1={14} y1={6} x2={14} y2={54} stroke="#9aa3ad" strokeWidth={1.2} />
    {/* box */}
    {shape === 'square'
      ? <rect x={14} y={12} width={46} height={32} rx={1.5} fill="#f3f5f7" stroke="#6b7280" strokeWidth={1.5} />
      : <path d="M14 12 H60 V30 L46 44 H14 Z" fill="#f3f5f7" stroke="#6b7280" strokeWidth={1.5} strokeLinejoin="round" />}
    {/* rolled-up shutter and the curtain going down */}
    <circle cx={34} cy={27} r={9} fill="#dfe3e8" stroke="#9aa3ad" strokeWidth={1.2} />
    <circle cx={34} cy={27} r={2} fill="#9aa3ad" />
    <line x1={25} y1={27} x2={25} y2={54} stroke="#9aa3ad" strokeWidth={1.5} />
  </svg>
}
