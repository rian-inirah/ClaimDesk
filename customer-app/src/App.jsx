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
      <h1>ClaimDesk — Customer</h1>
      <p>File and track your motor insurance claim.</p>
      <p>
        Backend: {error ? (
          <span style={{ color: 'crimson' }}>unreachable ({error})</span>
        ) : health ? (
          <span style={{ color: 'green' }}>connected ✓ ({health.datasets.policies} policies, {health.datasets.garages} garages, {health.datasets.seed_claims} seed claims)</span>
        ) : (
          'checking…'
        )}
      </p>
      <p style={{ color: '#888' }}>Claim filing arrives in the next milestone.</p>
    </div>
  )
}
