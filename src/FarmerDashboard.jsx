import { useEffect, useState } from 'react'

const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')
const API_LOCATION = API_URL ? ` at ${API_URL}` : ''

async function request(path, options = {}) {
  let response
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...options.headers },
    })
  } catch {
    throw new Error(`Cannot reach the API${API_LOCATION}.`)
  }
  const result = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(result.message || 'Unable to load farmer records.')
  return result
}

function formatNumber(value) {
  return Number(value || 0).toLocaleString('en-RW', { maximumFractionDigits: 2 })
}

function todayInputValue() {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function FarmerDashboard({ onSignOut, notice, setNotice }) {
  const [data, setData] = useState(null)
  const [records, setRecords] = useState([])
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(null)
  const [litersInput, setLitersInput] = useState('')

  async function refresh() {
    setLoading(true)
    try {
      const [dashboard, deliveries] = await Promise.all([
        request('/api/farmer/dashboard'),
        request('/api/collections'),
      ])
      setData(dashboard)
      setRecords(deliveries)
    } catch (error) {
      setNotice(error.message)
      if (/sign in|session|account is not linked/i.test(error.message)) onSignOut()
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    Promise.all([request('/api/farmer/dashboard'), request('/api/collections')])
      .then(([summary, deliveries]) => {
        if (!active) return
        setData(summary)
        setRecords(deliveries)
      })
      .catch((error) => {
        if (active) setNotice(error.message)
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [setNotice])

  async function saveDelivery(event) {
    event.preventDefault()
    const values = Object.fromEntries(new FormData(event.currentTarget).entries())
    values.liters = Number(values.liters)
    values.marketLiters = Number(values.marketLiters || 0)
    try {
      await request(editing ? `/api/collections/${editing.id}` : '/api/collections', {
        method: editing ? 'PUT' : 'POST',
        body: JSON.stringify(values),
      })
      setEditing(null)
      setLitersInput('')
      setNotice(editing ? 'Delivery updated successfully.' : 'Delivery saved successfully.')
      await refresh()
    } catch (error) {
      setNotice(error.message)
      if (/sign in|session|account is not linked/i.test(error.message)) onSignOut()
    }
  }

  async function deleteDelivery(record) {
    if (!window.confirm(`Delete your ${formatNumber(record.liters)} L delivery from ${String(record.collectedAt).slice(0, 10)}?`)) return
    try {
      await request(`/api/collections/${record.id}`, { method: 'DELETE' })
      setNotice('Delivery deleted successfully.')
      await refresh()
    } catch (error) {
      setNotice(error.message)
      if (/sign in|session|account is not linked/i.test(error.message)) onSignOut()
    }
  }

  function startEditing(record) {
    setEditing(record)
    setLitersInput(String(record.liters))
  }

  function cancelEditing() {
    setEditing(null)
    setLitersInput('')
  }

  return (
    <main className="dashboard-shell farmer-dashboard-shell">
      <aside className="app-sidebar">
        <a className="brand" href="#farmer-dashboard"><span className="brand-mark" aria-hidden="true"><span /><span /><span /></span><span>milklineAngInnoent</span></a>
        <span className="sidebar-label">FARMER ACCOUNT</span>
        <nav className="side-nav"><a className="side-nav-item selected" href="#overview"><span>◫</span>My overview</a><a className="side-nav-item" href="#delivery-history"><span>↗</span>Delivery history</a></nav>
        <div className="sidebar-bottom"><span className="sidebar-user">{data?.farmerName?.slice(0, 1).toUpperCase() || 'F'}</span><span><strong>{data?.farmerName || 'Farmer account'}</strong><small>Farmer</small></span><button className="sign-out-button" onClick={onSignOut} aria-label="Sign out" title="Sign out">Sign out</button></div>
      </aside>
      <section className="dashboard-main">
        <header className="dashboard-topbar"><span className="breadcrumb">MILKLINEANGINNOENT <i>/</i> FARMER OVERVIEW</span><div><span className="secure-badge">⌑ SECURE SESSION</span><button className="topbar-date" onClick={refresh}>↻ Refresh</button></div></header>
        <div className="dashboard-content" id="overview">
          <div className="dashboard-title-row farmer-title-row"><div><p className="eyebrow">PERSONAL FARMER DASHBOARD</p><h1>{data?.farmerName || 'Your milk account'}</h1><p className="dashboard-subtitle">Your deliveries, market volumes, and earnings at a glance.</p></div><span className="today-date">{new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</span></div>
          {notice && <p className="dashboard-notice" role="status">{notice}</p>}
          {loading ? <p className="loading-state">Loading your farmer dashboard…</p> : data && <>
            <section className="data-panel collection-panel farmer-delivery-form-panel">
              <div className="panel-heading"><span><small>{editing ? 'UPDATE DELIVERY' : 'NEW DAILY DELIVERY'}</small><h2>{editing ? 'Edit your delivery' : 'Record a milk delivery'}</h2></span></div>
              <form className="inline-form" onSubmit={saveDelivery} key={editing?.id || 'new'}>
                <label>Delivery date<input name="deliveryDate" type="date" defaultValue={editing ? String(editing.collectedAt).slice(0, 10) : todayInputValue()} required /></label>
                <label>Liters delivered<input name="liters" type="number" min="0.1" max="10000" step="0.1" value={litersInput} onChange={(event) => setLitersInput(event.target.value)} placeholder="e.g. 12.5" required /></label>
                <label>Liters reaching market<input name="marketLiters" type="number" min="0" max={editing?.liters || 10000} step="0.1" defaultValue={editing?.marketLiters ?? 0} /></label>
                <div className="payment-preview"><span>PAYMENT AT 390 RWF / L</span><strong>{formatNumber(Number(litersInput || 0) * 390)} RWF</strong></div>
                <div className="admin-form-actions"><button className="button button-primary" type="submit">{editing ? 'Save changes' : 'Add delivery'}</button>{editing && <button className="button button-secondary" type="button" onClick={cancelEditing}>Cancel</button>}</div>
              </form>
            </section>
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
            <section className="data-panel farmer-history-panel" id="delivery-history">
              <div className="panel-heading"><span><small>YOUR RECORDS</small><h2>Delivery history</h2></span><span className="rate-note">{records.length} records</span></div>
              <div className="table-wrap"><table><thead><tr><th>DATE</th><th>DELIVERED</th><th>MARKET</th><th>RATE</th><th>AMOUNT</th><th>ACTIONS</th></tr></thead><tbody>{records.length ? records.map((record) => <tr key={record.id}><td>{new Date(record.collectedAt).toLocaleDateString('en-GB')}</td><td>{formatNumber(record.liters)} L</td><td>{formatNumber(record.marketLiters)} L</td><td>{formatNumber(record.pricePerLiter)} RWF</td><td className="payment-cell">{formatNumber(record.payment)} RWF</td><td><div className="admin-row-actions"><button className="panel-link" onClick={() => startEditing(record)}>Edit</button><button className="panel-link admin-delete-link" onClick={() => deleteDelivery(record)}>Delete</button></div></td></tr>) : <tr><td colSpan="6">No delivery records yet. Add your first delivery above.</td></tr>}</tbody></table></div>
            </section>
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