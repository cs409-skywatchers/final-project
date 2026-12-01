import { Link, useParams } from 'react-router'
import { spotPath } from '../lib/format'

/** Stands in for screens that later jobs build. */
export default function Placeholder({ title, text, backTo }: { title: string; text: string; backTo?: 'spot' }) {
  const { id } = useParams()
  return (
    <main className="placeholder">
      <h1>{title}</h1>
      <p>{text}</p>
      <Link className="btn btn-outline" to={backTo === 'spot' && id ? spotPath(id) : '/'}>
        {backTo === 'spot' ? 'Back to the Spot' : 'Back to all Spots'}
      </Link>
    </main>
  )
}
