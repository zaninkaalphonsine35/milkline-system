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
  if (!response.ok) throw new Error(result.message || 'Unable to load farmer records.')
  return result
}

function formatNumber(value) {
  return Number(value || 0).toLocaleString('en-RW', { maximumFractionDigits: 2 })
}

function FarmerDashboard({ onSignOut, notice, setNotice }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)

  async function refresh() {
    setLoading(true)
    try {
      setData(await request('/api/farmer/dashboard'))
    } catch (error) {
      setNotice(error.message)
      if (/sign in|session|account is not linked/i.test(error.message)) onSignOut()
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    request('/api/farmer/dashboard')
      .then((summary) => { if (active) setData(summary) })
      .catch((error) => {
        if (active) setNotice(error.message)
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [setNotice])

  async function addDelivery(event) {
    event.preventDefault()
    const form = event.currentTarget
    const values = Object.fromEntries(new FormData(form).entries())
    try {
      await request('/api/collections', { method: 'POST', body: JSON.stringify(values) })
      form.reset()
      setNotice('Success! Your milk delivery data has been saved successfully.')
      refresh()
    } catch (error) {
      setNotice(error.message)
    }
  }

  return (
    <main className="dashboard-shell farmer-dashboard-shell">
      <aside className="app-sidebar">
        <a className="brand" href="#farmer-dashboard"><span className="brand-mark" aria-hidden="true"><span /><span /><span /></span><span>milkline<span className="brand-period">.</span></span></a>
        <span className="sidebar-label">FARMER ACCOUNT</span>
        <nav className="side-nav"><a className="side-nav-item selected" href="#overview"><span>◫</span>My overview</a><a className="side-nav-item" href="#delivery-history"><span>↗</span>Delivery history</a></nav>
        <div className="sidebar-bottom"><span className="sidebar-user">{data?.farmerName?.slice(0, 1).toUpperCase() || 'F'}</span><span><strong>{data?.farmerName || 'Farmer account'}</strong><small>Farmer</small></span><button className="sign-out-button" onClick={onSignOut} aria-label="Sign out" title="Sign out">Sign out</button></div>
      </aside>
      <section className="dashboard-main">
        <header className="dashboard-topbar"><span className="breadcrumb">MILKLINE <i>/</i> FARMER OVERVIEW</span><div><span className="secure-badge">⌑ SECURE SESSION</span><button className="topbar-date" onClick={refresh}>↻ Refresh</button></div></header>
        <div className="dashboard-content" id="overview">
          <div className="dashboard-title-row farmer-title-row"><div><p className="eyebrow">PERSONAL FARMER DASHBOARD</p><h1>{data?.farmerName || 'Your milk account'}</h1><p className="dashboard-subtitle">Your deliveries, market volumes, and earnings at a glance.</p></div><span className="today-date">{new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</span></div>
          {notice && <p className="dashboard-notice" role="status">{notice}</p>}
          {loading ? <p className="loading-state">Loading your farmer dashboard…</p> : data && <>
            <div className="farmer-metric-grid">
              <FarmerMetric label="YOUR TOTAL MILK DELIVERED" value={`${formatNumber(data.totalLitersDelivered)} L`} note="Liters across all your recorded deliveries" icon="◉" />
              <FarmerMetric label="DAILY MILK COLLECTION" value={`${formatNumber(data.dailyMilkCollection)} L`} note="Collected today" icon="↗" />
              <FarmerMetric label="WEEKLY MILK COLLECTION" value={`${formatNumber(data.weeklyMilkCollection)} L`} note="Current calendar week" icon="▥" />
              <FarmerMetric label="MONTHLY MILK COLLECTION" value={`${formatNumber(data.monthlyMilkCollection)} L`} note="Current calendar month" icon="▤" />
              <FarmerMetric label="MILK REACHED THE MARKET" value={`${formatNumber(data.milkReachedMarket)} L`} note="All-time market volume" icon="⌁" />
              <FarmerMetric label="PRICE PER LITER" value={`${formatNumber(data.pricePerLiter)} RWF`} note="Current collection rate" icon="₣" />
              <FarmerMetric label="TOTAL VALUE OF YOUR MILK" value={`${formatNumber(data.totalAmountEarned)} RWF`} note="All your deliveries × 390 RWF per liter" icon="＋" />
              <FarmerMetric label="MONTHLY PAYMENT" value={`${formatNumber(data.monthlyPayment)} RWF`} note="Calculated from this month's deliveries" icon="◷" />
              <FarmerMetric label="PAYMENT STATUS" value={data.paymentStatus} note="Monthly payment calculation" icon="✓" status />
            </div>
            <div className="farmer-lower-grid">
              <section className="data-panel delivery-entry-panel">
                <div className="panel-heading"><span><small>NEW DELIVERY</small><h2>Log a milk delivery</h2></span><span className="panel-symbol">＋</span></div>
                <form className="stacked-form" onSubmit={addDelivery}>
                  <label>Delivery date<input name="deliveryDate" type="date" max={new Date().toISOString().slice(0, 10)} defaultValue={new Date().toISOString().slice(0, 10)} required /></label>
                  <label>Liters delivered<input name="liters" type="number" min="0.1" max="10000" step="0.1" placeholder="e.g. 12.5" required /></label>
                  <label>Liters reached the market<input name="marketLiters" type="number" min="0" max="10000" step="0.1" defaultValue="0" required /></label>
                  <p className="delivery-rate-note">Payment is calculated automatically at 390 RWF per delivered liter.</p>
                  <button className="button button-primary" type="submit">Save delivery <span>↗</span></button>
                </form>
              </section>
              <section className="data-panel farmer-history-panel" id="delivery-history">
                <div className="panel-heading"><span><small>YOUR RECORDS</small><h2>Delivery history</h2></span><span className="rate-note">{data.recentCollections.length} records</span></div>
                <div className="table-wrap"><table><thead><tr><th>DATE</th><th>DELIVERED</th><th>MARKET</th><th>RATE</th><th>AMOUNT</th></tr></thead><tbody>{data.recentCollections.length ? data.recentCollections.map((record) => <tr key={record.id}><td>{new Date(record.collectedAt).toLocaleDateString('en-GB')}</td><td>{formatNumber(record.liters)} L</td><td>{formatNumber(record.marketLiters)} L</td><td>{formatNumber(record.pricePerLiter)} RWF</td><td className="payment-cell">{formatNumber(record.payment)} RWF</td></tr>) : <tr><td colSpan="5">No delivery records yet.</td></tr>}</tbody></table></div>
              </section>
            </div>
          </>}
        </div>
      </section>
    </main>
  )
}

function FarmerMetric({ label, value, note, icon, status = false }) {
  return <article className={`metric-card farmer-metric-card${status ? ' farmer-status-card' : ''}`}><div className="metric-card-top"><span>{label}</span><i>{icon}</i></div><strong>{value}</strong><small>{note}</small></article>
}

export default FarmerDashboard