import { skyFor } from '../lib/format'

/** The design's placeholder photo: a night sky over a ridge. Drawn until real photos exist. */
export default function NightArt({ seed, band = false }: { seed: string | number; band?: boolean }) {
  const [a, b] = skyFor(seed)
  return (
    <span className="night-art" aria-hidden="true" style={{ background: `linear-gradient(170deg, ${a}, ${b})` }}>
      <svg viewBox="0 0 72 72" preserveAspectRatio="xMidYMid slice">
        {band && <ellipse cx="38" cy="30" rx="48" ry="6" transform="rotate(-24 38 30)" className="night-band" />}
        <g className="night-stars">
          <circle cx="14" cy="14" r="1" /><circle cx="40" cy="10" r=".8" /><circle cx="58" cy="24" r="1.1" />
          <circle cx="26" cy="32" r=".7" /><circle cx="50" cy="40" r=".8" /><circle cx="8" cy="44" r=".6" />
        </g>
        <path className="night-ground" d="M0 72 V56 L12 54 L18 46 L24 54 L46 56 L58 50 L72 54 V72 Z" />
      </svg>
    </span>
  )
}
