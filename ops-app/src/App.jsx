import { useEffect, useRef, useState } from 'react'
import { fetchHealth } from './api/client.js'
import QueueScreen from './screens/QueueScreen.jsx'
import ClaimDetailScreen from './screens/ClaimDetailScreen.jsx'
import DashboardScreen from './screens/DashboardScreen.jsx'
import { ToastProvider } from './components/Toast.jsx'
import { DashboardIcon, PanelIcon, QueueIcon, ShieldIcon } from './components/Icons.jsx'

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
    <div className={`health health--${state}`} title={`Backend: ${state}`}>
      <span className="health__dot" aria-hidden="true" />
      <span className="health__label">
        {state === 'ok'
          ? 'Backend connected'
          : state === 'down'
            ? 'Backend unreachable'
            : 'Checking backend…'}
      </span>
    </div>
  )
}

const NAV = [
  { hash: '#/', label: 'Dashboard', icon: DashboardIcon },
  { hash: '#/queue', label: 'Claims queue', icon: QueueIcon },
]

function routeInfo(hash) {
  const detailMatch = hash.match(/^#\/claims\/([^?]+)$/)
  if (detailMatch) {
    const id = decodeURIComponent(detailMatch[1])
    return {
      page: 'detail',
      claimId: id,
      title: `Claim ${id}`,
      crumbs: [
        { label: 'Claims', hash: '#/queue' },
        { label: id },
      ],
    }
  }
  if (hash.startsWith('#/queue')) {
    return {
      page: 'queue',
      title: 'Claims queue',
      crumbs: [{ label: 'Claims' }],
    }
  }
  return { page: 'dashboard', title: 'Dashboard', crumbs: [{ label: 'Operations' }] }
}

function Sidebar({ collapsed, onToggle, active }) {
  return (
    <aside className={`sidebar ${collapsed ? 'sidebar--collapsed' : ''}`}>
      <div className="sidebar__brand">
        <span className="sidebar__mark" aria-hidden="true">
          <ShieldIcon size={20} />
        </span>
        <span className="sidebar__wordmark">
          ClaimDesk <em>Operations</em>
        </span>
      </div>
      <button
        type="button"
        className="sidebar__toggle"
        onClick={onToggle}
        aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        aria-expanded={!collapsed}
        title={collapsed ? 'Expand' : 'Collapse'}
      >
        <PanelIcon size={16} />
      </button>
      <nav className="sidebar__nav" aria-label="Main">
        {NAV.map(({ hash, label, icon: Icon }) => (
          <a
            key={hash}
            href={hash}
            className={`sidebar__item ${active === hash ? 'sidebar__item--active' : ''}`}
            aria-current={active === hash ? 'page' : undefined}
            title={label}
          >
            <span className="sidebar__item-icon" aria-hidden="true">
              <Icon size={18} />
            </span>
            <span className="sidebar__item-label">{label}</span>
          </a>
        ))}
      </nav>
      <div className="sidebar__foot">
        <HealthIndicator />
      </div>
    </aside>
  )
}

export default function App() {
  const hash = useHashRoute()
  const route = routeInfo(hash)
  const [collapsed, setCollapsed] = useState(false)
  const headingRef = useRef(null)

  useEffect(() => {
    document.title =
      route.page === 'detail'
        ? `${route.title} — ClaimDesk Operations`
        : `${route.title} · ClaimDesk Operations`
    // Move keyboard focus to the page heading on route change.
    if (headingRef.current) headingRef.current.focus()
  }, [route.page, route.title])

  useEffect(() => {
    function onResize() {
      if (window.innerWidth <= 1024) setCollapsed(true)
    }
    onResize()
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  return (
    <ToastProvider>
      <div className={`shell ${collapsed ? 'shell--rail' : ''}`}>
        <Sidebar
          collapsed={collapsed}
          onToggle={() => setCollapsed((c) => !c)}
          active={route.page === 'dashboard' ? '#/' : route.page === 'queue' ? '#/queue' : ''}
        />
        <div className="shell__main">
          <header className="topbar">
            <div className="topbar__crumbs" aria-label="Breadcrumb">
              {route.crumbs.map((c) =>
                c.hash ? (
                  <a key={c.label} href={c.hash} className="topbar__crumb">
                    {c.label}
                  </a>
                ) : (
                  <span key={c.label} className="topbar__crumb topbar__crumb--current" aria-current="page">
                    {c.label}
                  </span>
                ),
              )}
            </div>
            <div className="topbar__actions">
              <span className="user-chip" title="Signed in as ops">
                <span className="user-chip__avatar" aria-hidden="true">
                  O
                </span>
                <span className="user-chip__name">Ops user</span>
              </span>
            </div>
          </header>
          <main className="page" id="main">
            <h1 ref={headingRef} className="page__focus" tabIndex={-1}>
              {route.page === 'detail' ? route.title : route.title}
            </h1>
            {route.page === 'detail' ? (
              <ClaimDetailScreen key={route.claimId} claimId={route.claimId} />
            ) : route.page === 'queue' ? (
              <QueueScreen headingRef={headingRef} />
            ) : (
              <DashboardScreen />
            )}
          </main>
        </div>
      </div>
    </ToastProvider>
  )
}
