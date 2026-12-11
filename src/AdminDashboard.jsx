import { useEffect, useState } from 'react'
import { apiRequest, isAuthorizationError } from './api.js'

const pageTitles = {
  users: 'User accounts',
  farmers: 'Farmer records',
  collections: 'Milk collections',
  payments: 'Monthly payments',
  audit: 'Administrator audit log',
}

const navItems = [
  ['overview', '▦', 'Overview'],
  ['users', '♙', 'Users'],
  ['farmers', '♧', 'Farmers'],
  ['collections', '↗', 'Milk collections'],
  ['payments', '◷', 'Monthly payments'],
  ['audit', '≡', 'Audit log'],
]

function formatNumber(value) {
  return Number(value || 0).toLocaleString('en-RW', { maximumFractionDigits: 2 })
}

function AdminDashboard({ adminName, onSignOut, notice, setNotice, pages }) {
  const [view, setView] = useState('overview')
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7))
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [reload, setReload] = useState(0)
  const [pageRefresh, setPageRefresh] = useState(0)

  useEffect(() => {
    if (view !== 'overview') return undefined

    let active = true
    apiRequest(`/api/admin/dashboard?month=${month}`)
      .then((dashboard) => { if (active) setData(dashboard) })
      .catch((error) => {
        if (!active) return
        setNotice(error.message)
        if (isAuthorizationError(error.message)) onSignOut()
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [view, month, reload, onSignOut, setNotice])

  function navigate(key) {
    setView(key)
    if (key === 'overview') setLoading(true)
  }

  function refresh() {
    if (view === 'overview') {
      setLoading(true)
      setReload((count) => count + 1)
    } else {
      setPageRefresh((count) => count + 1)
    }
  }

  const ActivePage = pages[view]

  return (
    <main className="dashboard-shell admin-dashboard-shell">
      <aside className="app-sidebar">
        <a className="brand" href="#admin-dashboard"><span className="brand-mark" aria-hidden="true"><span /><span /><span /></span><span>milklineAngInnoent</span></a>
        <span className="sidebar-label">ADMINISTRATION</span>
        <nav className="side-nav">
          {navItems.map(([key, icon, label]) => (
            <button key={key} className={`side-nav-item${view === key ? ' selected' : ''}`} onClick={() => navigate(key)}>
              <span>{icon}</span>{label}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom"><span className="sidebar-user">MD</span><span><strong>{adminName || 'MUKANIYOSENGA Donathile'}</strong><small>System Advisor and Accountant</small></span><button onClick={onSignOut} aria-label="Sign out" title="Sign out">↗</button></div>
      </aside>
      <section className="dashboard-main">
        <header className="dashboard-topbar"><span className="breadcrumb">MILKLINEANGINNOENT <i>/</i> {view.toUpperCase()}</span><div><span className="secure-badge">⌑ ADMIN SESSION</span><button className="topbar-date" onClick={refresh}>↻ Refresh</button></div></header>
        <div className="dashboard-content">
          <div className="dashboard-title-row admin-title-row">
            <div><p className="eyebrow">COLLECTION CENTER · ADMINISTRATION</p><h1>{view === 'overview' ? 'System overview' : pageTitles[view]}</h1><p className="dashboard-subtitle">Authenticated management · MUKANIYOSENGA Donathile · 0792351246 / 0781771445</p></div>
            {view === 'overview' && <label className="month-picker">PAYMENT MONTH<input aria-label="Payment month" type="month" value={month} onChange={(event) => { setLoading(true); setMonth(event.target.value) }} /></label>}
          </div>
          {notice && <p className="dashboard-notice" role="status">{notice}</p>}
          {view === 'overview' ? loading ? <p className="loading-state">Loading live database records…</p> : data && (
            <>
              <div className="metric-grid admin-metric-grid">
                <AdminMetric label="REGISTERED FARMERS" value={data.farmerCount} note="All supplier records" icon="♙" />
                <AdminMetric label="DELIVERED TODAY" value={`${formatNumber(data.dailyLiters)} L`} note="All farmers" icon="↗" />
                <AdminMetric label="MONTHLY MILK" value={`${formatNumber(data.monthlyLiters)} L`} note={month} icon="▤" />
                <AdminMetric label="MONTHLY AMOUNT OWED" value={`${formatNumber(data.amountOwed)} RWF`} note="Calculated at 390 RWF per liter" icon="₣" />
              </div>
              <section className="data-panel admin-farmers-panel">
                <div className="panel-heading"><span><small>FARMER PAYMENT REGISTER</small><h2>{data.farmers.length} farmer accounts</h2></span><button className="panel-link" onClick={() => navigate('farmers')}>Manage farmers →</button></div>
                <div className="table-wrap"><table><thead><tr><th>FARMER</th><th>ACCOUNT</th><th>TODAY</th><th>MONTHLY MILK</th><th>AMOUNT OWED</th><th>STATUS</th></tr></thead><tbody>
                  {data.farmers.length ? data.farmers.map((farmer) => <tr key={farmer.farmerId}><td><strong>{farmer.farmerName}</strong></td><td>{farmer.farmerEmail || '—'}</td><td>{formatNumber(farmer.dailyLiters)} L</td><td>{formatNumber(farmer.monthlyLiters)} L</td><td className="payment-cell">{formatNumber(farmer.amountOwed)} RWF</td><td><span className={`payment-status ${farmer.paymentStatus === 'Paid' ? 'paid' : 'pending'}`}>{farmer.paymentStatus}</span></td></tr>) : <tr><td colSpan="6">No farmer records are registered yet.</td></tr>}
                </tbody></table></div>
              </section>
            </>
          ) : ActivePage ? (
            <ActivePage key={view} refreshKey={pageRefresh} onSignOut={onSignOut} setNotice={setNotice} />
          ) : null}
        </div>
      </section>
    </main>
  )
}

function AdminMetric({ label, value, note, icon }) {
  return <article className="metric-card"><div className="metric-card-top"><span>{label}</span><i>{icon}</i></div><strong>{typeof value === 'number' ? formatNumber(value) : value}</strong><small>{note}</small></article>
}

export default AdminDashboard
