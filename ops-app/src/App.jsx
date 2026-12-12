import { useEffect, useState } from 'react'

export default function App() {
  const [health, setHealth] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then(setHealth)
      .catch((e) => setError(String(e)))
  }, [])

  return (
    <div style={{ fontFamily: 'system-ui, sans-serif', maxWidth: 560, margin: '80px auto', padding: '0 16px' }}>
      <h1>ClaimDesk — Operations</h1>
      <p>Claims queue and review desk.</p>
      <p>
        Backend: {error ? (
          <span style={{ color: 'crimson' }}>unreachable ({error})</span>
        ) : health ? (
          <span style={{ color: 'green' }}>connected ✓ ({health.datasets.seed_claims} claims in queue once seeded)</span>
        ) : (
          'checking…'
        )}
      </p>
      <p style={{ color: '#888' }}>The claims queue arrives in the next milestone.</p>
    </div>
  )
}
