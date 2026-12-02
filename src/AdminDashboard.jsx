import { useEffect, useState } from 'react'

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:7000').replace(/\/$/, '')

async function request(path, options = {}) {
  let response
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...options.headers },
    })
  } catch {
    throw new Error(`Cannot reach the API at ${API_URL}.`)
  }
  const result = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(result.message || 'Unable to load administrator data.')
  return result
}

function formatNumber(value) {
  return Number(value || 0).toLocaleString('en-RW', { maximumFractionDigits: 2 })
}

function AdminDashboard({ adminName, onSignOut, notice, setNotice }) {
  const currentMonth = new Date().toISOString().slice(0, 7)
  const [month, setMonth] = useState(currentMonth)
  const [data, setData] = useState(null)
  const [history, setHistory] = useState(null)
  const [selectedFarmer, setSelectedFarmer] = useState(null)
  const [loading, setLoading] = useState(true)

  async function refresh() {
    setLoading(true)
    try {
      setData(await request(`/api/admin/dashboard?month=${month}`))
    } catch (error) {
      setNotice(error.message)
      if (/administrator access|sign in|session/i.test(error.message)) onSignOut()
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    request(`/api/admin/dashboard?month=${month}`)
      .then((dashboard) => { if (active) setData(dashboard) })
      .catch((error) => { if (active) setNotice(error.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [month, setNotice])

  async function showHistory(farmer) {
    setSelectedFarmer(farmer)
    setHistory(null)
    try {
      setHistory(await request(`/api/admin/farmers/${farmer.farmerId}/collections`))
    } catch (error) {
      setNotice(error.message)
    }
  }

  async function markPaid(farmer) {
    try {
      await request(`/api/admin/payments/${farmer.farmerId}/${month}`, { method: 'PUT' })
      setNotice(`Payment marked paid for ${farmer.farmerName}.`)
      refresh()
    } catch (error) {
      setNotice(error.message)
    }
  }

  return (
    <main className="dashboard-shell admin-dashboard-shell">
      <aside className="app-sidebar">
        <a className="brand" href="#admin-dashboard"><span className="brand-mark" aria-hidden="true"><span /><span /><span /></span><span>milkline<span className="brand-period">.</span></span></a>
        <span className="sidebar-label">ADMINISTRATION</span>
        <nav className="side-nav"><a className="side-nav-item selected" href="#admin-overview"><span>▦</span>All farmers</a><a className="side-nav-item" href="#payment-overview"><span>◷</span>Monthly payments</a></nav>
        <div className="sidebar-bottom"><span className="sidebar-user">ZA</span><span><strong>{adminName || 'Administrator'}</strong><small>Center administrator</small></span><button onClick={onSignOut} aria-label="Sign out" title="Sign out">↗</button></div>
      </aside>
      <section className="dashboard-main">
        <header className="dashboard-topbar"><span className="breadcrumb">MILKLINE <i>/</i> ADMIN DASHBOARD</span><div><span className="secure-badge">⌑ ADMIN SESSION</span><button className="topbar-date" onClick={refresh}>↻ Refresh</button></div></header>
        <div className="dashboard-content" id="admin-overview">
          <div className="dashboard-title-row admin-title-row"><div><p className="eyebrow">COLLECTION CENTER · ADMINISTRATION</p><h1>All farmer accounts</h1><p className="dashboard-subtitle">Review deliveries, monthly totals, and payment status.</p></div><label className="month-picker">PAYMENT MONTH<input aria-label="Payment month" type="month" value={month} onChange={(event) => { setMonth(event.target.value); setHistory(null); setSelectedFarmer(null) }} /></label></div>
          {notice && <p className="dashboard-notice" role="status">{notice}</p>}
          {loading ? <p className="loading-state">Loading farmer accounts…</p> : data && <>
            <div className="metric-grid admin-metric-grid">
              <AdminMetric label="REGISTERED FARMERS" value={data.farmerCount} note="Linked farmer accounts" icon="♙" />
              <AdminMetric label="DELIVERED TODAY" value={`${formatNumber(data.dailyLiters)} L`} note="All farmers" icon="↗" />
              <AdminMetric label="MONTHLY MILK" value={`${formatNumber(data.monthlyLiters)} L`} note={month} icon="▤" />
              <AdminMetric label="MONTHLY AMOUNT OWED" value={`${formatNumber(data.amountOwed)} RWF`} note="Calculated at 390 RWF per liter" icon="₣" />
            </div>
            <section className="data-panel admin-farmers-panel" id="payment-overview">
              <div className="panel-heading"><span><small>FARMER PAYMENT REGISTER</small><h2>{data.farmers.length} farmer accounts</h2></span><span className="rate-note">390 RWF / liter</span></div>
              <div className="table-wrap"><table><thead><tr><th>FARMER</th><th>ACCOUNT</th><th>TODAY</th><th>MONTHLY MILK</th><th>RATE</th><th>AMOUNT OWED</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>{data.farmers.length ? data.farmers.map((farmer) => <tr key={farmer.farmerId}><td><strong>{farmer.farmerName}</strong></td><td>{farmer.farmerEmail}</td><td>{formatNumber(farmer.dailyLiters)} L</td><td>{formatNumber(farmer.monthlyLiters)} L</td><td>{formatNumber(farmer.pricePerLiter)} RWF</td><td className="payment-cell">{formatNumber(farmer.amountOwed)} RWF</td><td><span className={`payment-status ${farmer.paymentStatus === 'Paid' ? 'paid' : 'pending'}`}>{farmer.paymentStatus}</span></td><td><div className="admin-row-actions"><button className="panel-link" onClick={() => showHistory(farmer)}>History</button>{farmer.paymentStatus !== 'Paid' && <button className="panel-link" onClick={() => markPaid(farmer)}>Mark paid</button>}</div></td></tr>) : <tr><td colSpan="8">No farmer accounts are registered yet.</td></tr>}</tbody></table></div>
            </section>
            {selectedFarmer && <section className="data-panel admin-history-panel"><div className="panel-heading"><span><small>COMPLETE DELIVERY HISTORY</small><h2>{selectedFarmer.farmerName}</h2></span><button className="panel-link" onClick={() => { setSelectedFarmer(null); setHistory(null) }}>Close ×</button></div>{history === null ? <p className="loading-state">Loading delivery history…</p> : <div className="table-wrap"><table><thead><tr><th>DELIVERY DATE</th><th>LITERS DELIVERED</th><th>REACHED MARKET</th><th>PRICE / LITER</th><th>AMOUNT</th></tr></thead><tbody>{history.length ? history.map((record) => <tr key={record.id}><td>{new Date(record.collectedAt).toLocaleDateString('en-GB')}</td><td>{formatNumber(record.liters)} L</td><td>{formatNumber(record.marketLiters)} L</td><td>{formatNumber(record.pricePerLiter)} RWF</td><td className="payment-cell">{formatNumber(record.payment)} RWF</td></tr>) : <tr><td colSpan="5">No deliveries recorded.</td></tr>}</tbody></table></div>}</section>}
          </>}
        </div>
      </section>
    </main>
  )
}

function AdminMetric({ label, value, note, icon }) {
  return <article className="metric-card"><div className="metric-card-top"><span>{label}</span><i>{icon}</i></div><strong>{typeof value === 'number' ? formatNumber(value) : value}</strong><small>{note}</small></article>
}

export default AdminDashboard