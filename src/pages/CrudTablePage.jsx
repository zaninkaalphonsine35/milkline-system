import { useEffect, useState } from 'react'
import { apiRequest, isAuthorizationError } from '../api.js'

function formatNumber(value) {
  return Number(value || 0).toLocaleString('en-RW', { maximumFractionDigits: 2 })
}

function displayValue(value, key) {
  if (value === null || value === undefined || value === '') return '—'
  if (key === 'oldValues' || key === 'newValues') {
    if (typeof value === 'string') {
      try { return JSON.stringify(JSON.parse(value)) } catch { return value }
    }
    return JSON.stringify(value)
  }
  if (key === 'collectedAt' || key === 'createdAt' || key === 'paidAt') {
    return new Date(value).toLocaleString('en-GB')
  }
  if (key === 'paymentMonth' || key === 'registrationDate') return String(value).slice(0, 10)
  if (['liters', 'marketLiters', 'pricePerLiter', 'payment', 'amount'].includes(key)) return formatNumber(value)
  return String(value)
}

function CrudTablePage({ resource, refreshKey = 0, onSignOut, setNotice }) {
  const [records, setRecords] = useState([])
  const [farmers, setFarmers] = useState([])
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(null)
  const [accountFor, setAccountFor] = useState(null)
  const [localRefresh, setLocalRefresh] = useState(0)
  const readOnly = resource.readOnly === true

  useEffect(() => {
    let active = true
    const tasks = [apiRequest(resource.path).then((items) => {
      if (active) setRecords(items)
    })]
    if (resource.fields?.some((field) => field.type === 'farmer')) {
      tasks.push(apiRequest('/api/admin/farmers').then((items) => {
        if (active) setFarmers(items)
      }))
    }

    Promise.all(tasks)
      .catch((error) => {
        if (!active) return
        setNotice(error.message)
        if (isAuthorizationError(error.message)) onSignOut()
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [resource, refreshKey, localRefresh, onSignOut, setNotice])

  async function submitRecord(event) {
    event.preventDefault()
    const isEditing = Boolean(editing?.id)
    const values = Object.fromEntries(new FormData(event.currentTarget).entries())
    if (resource.preparePayload) resource.preparePayload(values)
    setLoading(true)
    const endpoint = isEditing
      ? `${resource.path}/${editing.id}`
      : resource.createPath || resource.path
    try {
      await apiRequest(endpoint, {
        method: isEditing ? 'PUT' : 'POST',
        body: JSON.stringify(values),
      })
      setEditing(null)
      setNotice(`${resource.title} record ${isEditing ? 'updated' : 'created'} successfully.`)
      setRecords(await apiRequest(resource.path))
    } catch (error) {
      setNotice(error.message)
      if (isAuthorizationError(error.message)) onSignOut()
    } finally {
      setLoading(false)
    }
  }

  async function submitFarmerAccount(event) {
    event.preventDefault()
    const values = Object.fromEntries(new FormData(event.currentTarget).entries())
    setLoading(true)
    try {
      await apiRequest(resource.accountPath(accountFor.id), {
        method: 'POST',
        body: JSON.stringify(values),
      })
      setAccountFor(null)
      setNotice(`Account for ${accountFor.name} created successfully.`)
      setRecords(await apiRequest(resource.path))
    } catch (error) {
      setNotice(error.message)
      if (isAuthorizationError(error.message)) onSignOut()
    } finally {
      setLoading(false)
    }
  }

  async function deleteRecord(record) {
    if (!window.confirm(`Delete ${resource.title.toLowerCase()} record ${record.id}?`)) return
    setLoading(true)
    try {
      await apiRequest(`${resource.path}/${record.id}`, { method: 'DELETE' })
      setNotice(`${resource.title} record deleted successfully.`)
      setRecords(await apiRequest(resource.path))
    } catch (error) {
      setNotice(error.message)
      if (isAuthorizationError(error.message)) onSignOut()
    } finally {
      setLoading(false)
    }
  }

  function startEditing(record) {
    const values = { ...record }
    if (resource.editValues) resource.editValues(values, record)
    setAccountFor(null)
    setEditing(values)
    setNotice('')
  }

  function beginCreate() {
    setAccountFor(null)
    setEditing({})
    setNotice('')
  }

  function beginAccountCreation(record) {
    setEditing(null)
    setAccountFor(record)
    setNotice('')
  }

  return (
    <section className="data-panel admin-management-panel">
      <div className="panel-heading">
        <span><small>{readOnly ? 'AUDIT HISTORY' : 'LIVE DATABASE CONTENT'}</small><h2>{records.length} records</h2></span>
        <div className="admin-row-actions">
          <button className="panel-link" onClick={() => setLocalRefresh((count) => count + 1)}>Refresh</button>
          {!readOnly && <button className="button button-primary admin-create-button" onClick={beginCreate}>＋ Add record</button>}
        </div>
      </div>
      {loading ? <p className="loading-state">Loading live database records…</p> : <>
        {!readOnly && editing !== null && (
          <form className="admin-record-form" onSubmit={submitRecord}>
            <h3>{editing.id ? `Update record #${editing.id}` : `Create ${resource.title.toLowerCase()}`}</h3>
            <div className="admin-form-grid">
              {resource.fields.map((field) => {
                if (field.hideWhenEditing && editing.id) return null
                const required = field.required || (!editing.id && field.requiredOnCreate)
                if (field.name === 'password' && editing.id) {
                  return <label key={field.name}>{field.label} (optional)<input name={field.name} type="password" autoComplete="new-password" minLength="8" maxLength="72" placeholder="Leave blank to keep current password" /></label>
                }
                if (field.type === 'farmer') {
                  return <label key={field.name}>{field.label}<select name={field.name} defaultValue={editing[field.name] || ''} required={required}><option value="" disabled>Select farmer</option>{farmers.map((farmer) => <option key={farmer.id} value={farmer.id}>{farmer.name}</option>)}</select></label>
                }
                if (field.type === 'status') {
                  return <label key={field.name}>{field.label}<select name={field.name} defaultValue={editing[field.name] || 'Pending'} required={required}><option>Pending</option><option>Paid</option></select></label>
                }
                return <label key={field.name}>{field.label}<input name={field.name} type={field.type || 'text'} defaultValue={editing[field.name] ?? ''} required={required} min={field.min} step={field.step} autoComplete={field.name === 'password' ? 'new-password' : undefined} /></label>
              })}
            </div>
            <div className="admin-form-actions"><button className="button button-primary" type="submit">{editing.id ? 'Save changes' : 'Create record'}</button><button className="button button-secondary" type="button" onClick={() => setEditing(null)}>Cancel</button></div>
            {resource.note && <p className="admin-form-note">{resource.note}</p>}
          </form>
        )}
        {!readOnly && accountFor && resource.accountPath && (
          <form className="admin-record-form" onSubmit={submitFarmerAccount}>
            <h3>Create sign-in for {accountFor.name}</h3>
            <div className="admin-form-grid">
              <label>Email address<input name="email" type="email" required maxLength="190" autoComplete="email" /></label>
              <label>Initial password<input name="password" type="password" required minLength="8" maxLength="72" autoComplete="new-password" /></label>
            </div>
            <p className="admin-form-note">The account will be linked to this farmer profile. Share the initial password with the farmer securely.</p>
            <div className="admin-form-actions"><button className="button button-primary" type="submit">Create farmer account</button><button className="button button-secondary" type="button" onClick={() => setAccountFor(null)}>Cancel</button></div>
          </form>
        )}
        <div className="table-wrap">
          <table>
            <thead><tr>{resource.columns.map(([key, label]) => <th key={key}>{label}</th>)}{!readOnly && <th>ACTIONS</th>}</tr></thead>
            <tbody>{records.length ? records.map((record) => {
              const protectedAdmin = resource.protectAdmin && record.role === 'admin'
              return <tr key={record.id}>
                {resource.columns.map(([key]) => <td key={key}>{displayValue(record[key], key)}</td>)}
                {!readOnly && <td><div className="admin-row-actions">{protectedAdmin ? <span className="secure-badge">PROTECTED ADMIN</span> : <><button className="panel-link" onClick={() => startEditing(record)}>Edit</button>{resource.accountPath && !record.userId && <button className="panel-link" onClick={() => beginAccountCreation(record)}>Create account</button>}<button className="panel-link admin-delete-link" onClick={() => deleteRecord(record)}>Delete</button></>}</div></td>}
              </tr>
            }) : <tr><td colSpan={resource.columns.length + (readOnly ? 0 : 1)}>No records found in the database.</td></tr>}</tbody>
          </table>
        </div>
      </>}
    </section>
  )
}

export default CrudTablePage
