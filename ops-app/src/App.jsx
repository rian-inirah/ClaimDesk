import { useEffect, useState } from 'react'
import { fetchHealth } from './api/client.js'
import QueueScreen from './screens/QueueScreen.jsx'
import ClaimDetailScreen from './screens/ClaimDetailScreen.jsx'

function useHashRoute() {
  const [hash, setHash] = useState(window.location.hash || '#/')
  useEffect(() => {
    function onChange() {
      setHash(window.location.hash || '#/')
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return hash
}

function HealthIndicator() {
  const [state, setState] = useState('checking') // checking | ok | down

  useEffect(() => {
    let alive = true
    const check = () =>
      fetchHealth()
        .then(() => alive && setState('ok'))
        .catch(() => alive && setState('down'))
    check()
    const timer = setInterval(check, 30000)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [])

  return (
    <span className="health">
      <span
        className={`health__dot ${state === 'ok' ? 'health__dot--ok' : state === 'down' ? 'health__dot--down' : ''}`}
        aria-hidden="true"
      />
      {state === 'ok'
        ? 'Backend connected'
        : state === 'down'
          ? 'Backend unreachable'
          : 'Checking backend…'}
    </span>
  )
}

export default function App() {
  const hash = useHashRoute()
  const detailMatch = hash.match(/^#\/claims\/(.+)$/)

  return (
    <div className="shell">
      <header className="topbar">
        <span className="topbar__brand">
          ClaimDesk <span>· Operations</span>
        </span>
        <HealthIndicator />
      </header>
      <main className="page">
        {detailMatch ? (
          <ClaimDetailScreen key={detailMatch[1]} claimId={detailMatch[1]} />
        ) : (
          <QueueScreen />
        )}
      </main>
    </div>
  )
}
