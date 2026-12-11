import { useCallback, useEffect, useState } from 'react'
import AdminDashboard from './AdminDashboard.jsx'
import FarmerDashboard from './FarmerDashboard.jsx'
import AuditLogsPage from './pages/AuditLogsPage.jsx'
import FarmersPage from './pages/FarmersPage.jsx'
import MilkCollectionsPage from './pages/MilkCollectionsPage.jsx'
import MonthlyPaymentsPage from './pages/MonthlyPaymentsPage.jsx'
import UsersPage from './pages/UsersPage.jsx'
import './App.css'

const adminPages = {
  users: UsersPage,
  farmers: FarmersPage,
  collections: MilkCollectionsPage,
  payments: MonthlyPaymentsPage,
  audit: AuditLogsPage,
}

const chapters = [
  {
    title: 'A better way to collect',
    eyebrow: '01 / Welcome',
    text: 'Hello and welcome to my Milk Collection Center System. My name is ZANINKA Angela Jabico, and I am a Software Engineering student at ULK, Kigali Independent University. I am pleased to welcome you to a system designed to make milk collection, recording, payment calculation, data management, and monitoring easier, faster, and more secure. The goal is simple: make each delivery easier to record, make every payment clear, and give the collection team one dependable view of the day.',
    visual: 'welcome',
    stat: 'One clear view',
  },
  {
    title: 'Account access',
    eyebrow: '02 / Registration',
    text: 'The system administrator creates user and farmer accounts so each person receives the correct access. Once your account is ready, sign in with your email and password to open your personal farmer dashboard.',
    visual: 'account',
    stat: 'Protected accounts',
  },
  {
    title: 'Sign in securely',
    eyebrow: '03 / Authentication',
    text: 'If you already have an account, choose Login and enter your email and password. The server compares your password with its protected hash and creates a short-lived, HTTP-only session when the details match. That session is not available to page scripts. If authentication fails or the session expires, protected farmer and collection records stay unavailable until you sign in again.',
    visual: 'security',
    stat: 'Access, verified',
  },
  {
    title: 'Register each farmer',
    eyebrow: '04 / Farmers',
    text: 'The system administrator records each farmer with their full name, phone number, address, and registration date. The farmer list helps staff select the right supplier, avoid confusing similar names, and keep delivery history attached to the correct person.',
    visual: 'farmer',
    stat: 'Farmer records',
  },
  {
    title: 'Record every delivery',
    eyebrow: '05 / Milk collection',
    text: 'To record milk, choose the farmer from the list and enter the volume collected in liters. The system checks that the farmer exists and that the volume is a valid positive amount before saving. Each record receives its collection date and time and remains linked to the farmer and the signed-in user, creating an accurate history for later review.',
    visual: 'collection',
    stat: 'Every liter tracked',
  },
  {
    title: 'Payments, calculated',
    eyebrow: '06 / Payment',
    text: 'Payment is calculated on the server at a fixed rate of 390 Rwandan Francs per liter, so the saved amount cannot be changed by editing the page. The calculation is liters multiplied by 390 RWF. For example, 10 liters multiplied by 390 equals 3,900 Rwandan Francs owed to the farmer. The dashboard previews the total as you enter the volume, and the confirmed amount is saved with the collection record.',
    visual: 'payment',
    stat: '10 L  x  390 RWF',
  },
  {
    title: 'The full picture',
    eyebrow: '07 / Dashboard & data',
    text: 'The dashboard brings the number of registered farmers, total liters collected, payment amounts, and recent delivery records together. The collection ledger keeps each farmer, volume, date, and payment connected in the database, ready for review. User accounts and collection records are protected by authenticated access, prepared statements, and secure password hashing. A clear daily overview helps the center spot activity and follow up on what is owed. Thank you for visiting my Milk Collection Center System. I hope this system makes milk collection, management, and payment easier, faster, and more secure. Welcome, and enjoy using the system.',
    visual: 'dashboard',
    stat: 'Clear, connected records',
  },
]

const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')
const API_LOCATION = API_URL ? ` at ${API_URL}` : ''

async function loadDashboard() {
  const [summary, farmerList, collectionRecords] = await Promise.all([
    request('/api/dashboard'),
    request('/api/farmers'),
    request('/api/collections'),
  ])
  return { summary, farmerList, collectionRecords }
}

async function request(path, options = {}) {
  let response
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
    })
  } catch {
    throw new Error(`Cannot reach the API${API_LOCATION}. Start it from the workspace root with npm run server.`)
  }
  const result = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(result.message || 'Something went wrong. Please try again.')
  return result
}

function Mark({ className = '' }) {
  return <span className={`brand-mark ${className}`} aria-hidden="true"><span /><span /><span /></span>
}

function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem('mcc-session'))
  const [accountType, setAccountType] = useState(() => sessionStorage.getItem('mcc-role') || '')
  const [accountName, setAccountName] = useState(() => sessionStorage.getItem('mcc-account-name') || '')
  const [welcomeName, setWelcomeName] = useState(() => sessionStorage.getItem('mcc-welcome-name') || '')
  const [sessionChecked, setSessionChecked] = useState(() => !token)
  const [page, setPage] = useState(token ? 'dashboard' : 'home')
  const [authMode, setAuthMode] = useState('login')
  const [walkthroughOpen, setWalkthroughOpen] = useState(false)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!token) return undefined

    let active = true
    request('/api/auth/session')
      .then(({ user }) => {
        if (!active) return
        sessionStorage.setItem('mcc-role', user.role)
        sessionStorage.setItem('mcc-account-name', user.name)
        setAccountType(user.role)
        setAccountName(user.name)
        setPage('dashboard')
      })
      .catch(() => {
        if (!active) return
        sessionStorage.removeItem('mcc-session')
        sessionStorage.removeItem('mcc-role')
        sessionStorage.removeItem('mcc-account-name')
        setToken(null)
        setAccountType('')
        setAccountName('')
        setPage('home')
      })
      .finally(() => {
        if (active) setSessionChecked(true)
      })
    return () => { active = false }
  }, [token])

  useEffect(() => {
    if (!walkthroughOpen) window.speechSynthesis?.cancel()
    return () => window.speechSynthesis?.cancel()
  }, [walkthroughOpen])

  async function handleAuth(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const values = Object.fromEntries(form.entries())
    try {
      const result = await request(authMode === 'register' ? '/api/auth/register' : '/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ ...values, adminOnly: authMode === 'admin' }),
      })
      sessionStorage.setItem('mcc-session', 'active')
      const role = result.user.role || 'farmer'
      sessionStorage.setItem('mcc-role', role)
      sessionStorage.setItem('mcc-account-name', result.user.name)
      setToken('active')
      setSessionChecked(false)
      setAccountType(role)
      setAccountName(result.user.name)
      sessionStorage.removeItem('mcc-welcome-name')
      setWelcomeName('')
      setPage('dashboard')
      setNotice(authMode === 'register' ? `Account created. Welcome, ${result.user.name}.` : `Welcome back, ${result.user.name}.`)
    } catch (error) {
      setNotice(error.message)
    }
  }

  const signOut = useCallback(() => {
    request('/api/auth/logout', { method: 'POST' }).catch(() => {})
    sessionStorage.removeItem('mcc-session')
    sessionStorage.removeItem('mcc-role')
    sessionStorage.removeItem('mcc-account-name')
    setToken(null)
    setSessionChecked(true)
    setAccountType('')
    setAccountName('')
    setPage('home')
    setNotice('You have been signed out.')
  }, [])

  return (
    <>
      {!sessionChecked ? (
        <main className="loading-state" role="status">Checking your secure session…</main>
      ) : page === 'home' ? (
        <Landing onPlay={() => setWalkthroughOpen(true)} onAuth={(mode = 'login') => { setAuthMode(mode); setPage('auth'); setNotice('') }} onAdmin={() => { setAuthMode('admin'); setPage('auth'); setNotice('') }} />
      ) : page === 'auth' ? (
        <AuthPage onSubmit={handleAuth} onBack={() => setPage('home')} notice={notice} welcomeName={welcomeName} mode={authMode} onModeChange={(mode) => { setAuthMode(mode); setNotice('') }} />
      ) : (
        accountType === 'admin'
          ? <AdminDashboard adminName={accountName} onSignOut={signOut} notice={notice} setNotice={setNotice} pages={adminPages} />
          : accountType === 'farmer'
            ? <FarmerDashboard onSignOut={signOut} notice={notice} setNotice={setNotice} />
            : <main className="auth-page"><section className="auth-form-side"><p className="form-notice" role="alert">This account does not have system access.</p><button className="button button-secondary" onClick={signOut}>Sign out</button></section></main>
      )}
      {walkthroughOpen && <Walkthrough onClose={() => setWalkthroughOpen(false)} onAuth={() => { setWalkthroughOpen(false); setPage('auth') }} />}
      <aside className="payment-collector-badge" aria-label="Milk supplier NDABONYE Innocent; system advisor and accountant MUKANIYOSENGA Donathile">
        <span>MILK SUPPLIER</span>
        <strong>NDABONYE Innocent</strong>
        <span>SYSTEM ADVISOR AND ACCOUNTANT</span>
        <strong>MUKANIYOSENGA Donathile</strong>
        <strong>0792351246 / 0781771445</strong>
      </aside>
    </>
  )
}

function Landing({ onPlay, onAuth, onAdmin }) {
  return (
    <main className="landing-shell">
      <header className="topbar">
        <a className="brand" href="#home" aria-label="milklineAngInnoent home"><Mark /><span>milklineAngInnoent</span></a>
        <div className="topbar-right"><span className="availability"><i /> Collection center system</span><button className="text-link" onClick={() => onAuth('register')}>Create account</button><button className="text-link" onClick={() => onAuth('login')}>Sign in <span aria-hidden="true">↗</span></button></div>
      </header>

      <section className="landing-hero" id="home">
        <div className="hero-copy">
          <p className="eyebrow"><span>FIELD NOTES 01</span><span className="eyebrow-rule" /> RWANDA</p>
          <h1>Every drop.<br /><em>Accounted for.</em></h1>
          <p className="hero-description">A thoughtful way to manage milk collection, farmer records, and payments, built for the people who keep the supply moving.</p>
          <div className="presenter-line"><img className="presenter-photo" src="/angela%20jabico.png" alt="Portrait of ZANINKA Angela Jabico" /><span><strong>ZANINKA Angela Jabico</strong><small>Software Engineering student · ULK</small></span></div>
          <div className="hero-actions">
            <button className="button button-primary" onClick={onPlay}><span className="play-icon" aria-hidden="true">▶</span> Watch the introduction <span className="button-arrow" aria-hidden="true">↗</span></button>
            <button className="button button-secondary" onClick={() => onAuth('register')}>Create farmer account</button>
            <button className="button button-secondary" onClick={onAdmin}>Admin access</button>
          </div>
          <p className="school-note">Kigali Independent University <span>·</span> Project presentation</p>
        </div>

        <div className="film-column">
          <button className="film-frame" onClick={onPlay} aria-label="Play system introduction">
            <div className="film-topline"><span>INTRODUCING MILKLINEANGINNOENT</span><span>04:20</span></div>
            <div className="film-art" aria-hidden="true">
              <div className="sun-disc" />
              <div className="hill hill-back" /><div className="hill hill-front" />
              <div className="farm-line"><span className="farm-post" /><span className="farm-post" /><span className="farm-post" /><span className="farm-wire" /></div>
              <div className="milk-can"><i /><b /></div>
              <div className="film-graphic-card code-card"><span className="tiny-dots"><i /><i /><i /></span><code>collection.save()</code><small>record secured</small></div>
              <div className="film-graphic-card amount-card"><small>PAYMENT CALCULATED</small><strong>3,900 <span>RWF</span></strong><i>10 liters × 390</i></div>
              <div className="orbit orbit-one" /><div className="orbit orbit-two" />
              <div className="film-center-play"><span>▶</span></div>
              <div className="film-caption">Good records make<br />stronger collections.</div>
              <div className="film-grain" />
            </div>
            <div className="film-bottomline"><span><i /> CHAPTERED WALKTHROUGH</span><span>ENGLISH · CAPTIONS</span></div>
          </button>
          <div className="film-meta"><span>01 — 07</span><span>From registration to a clear daily picture</span><span className="meta-mark">M / C</span></div>
        </div>
      </section>

      <section className="process-strip" aria-label="System workflow">
        <div className="strip-intro"><span className="eyebrow">MADE TO FLOW</span><span>From the first sign-in to the final total.</span></div>
        <div className="process-step"><span>01</span><strong>Register</strong></div><span className="process-line" />
        <div className="process-step"><span>02</span><strong>Collect</strong></div><span className="process-line" />
        <div className="process-step"><span>03</span><strong>Calculate</strong></div><span className="process-line" />
        <div className="process-step"><span>04</span><strong>Review</strong></div>
        <button className="strip-login" onClick={() => onAuth('login')}>Already registered? <strong>Log in <span aria-hidden="true">↗</span></strong></button>
      </section>
      <footer className="landing-footer"><span><Mark /> MILK COLLECTION CENTER SYSTEM</span><span>DESIGNED WITH CARE · KIGALI, RWANDA</span><span>390 RWF / LITER</span></footer>
    </main>
  )
}

function Walkthrough({ onClose, onAuth }) {
  const [active, setActive] = useState(0)
  const [playing, setPlaying] = useState(false)
  const chapter = chapters[active]

  useEffect(() => {
    if (!playing) return undefined
    const utterance = new SpeechSynthesisUtterance(chapter.text)
    utterance.lang = 'en-GB'
    utterance.rate = 0.94
    utterance.onend = () => {
      if (active === chapters.length - 1) setPlaying(false)
      else setActive((current) => current + 1)
    }
    window.speechSynthesis?.cancel()
    window.speechSynthesis?.speak(utterance)
    return () => window.speechSynthesis?.cancel()
  }, [playing, active, chapter.text])

  function togglePlay() {
    if (!('speechSynthesis' in window)) return
    setPlaying((current) => !current)
  }

  function selectChapter(index) {
    window.speechSynthesis?.cancel()
    setPlaying(false)
    setActive(index)
  }

  return (
    <div className="walkthrough-overlay" role="dialog" aria-modal="true" aria-label="milklineAngInnoent system introduction">
      <div className="walkthrough-header"><a className="brand" href="#home"><Mark /><span>milklineAngInnoent</span></a><div className="walkthrough-label"><span className="live-dot" /> SYSTEM INTRODUCTION <span>·</span> {String(active + 1).padStart(2, '0')} / 07</div><button className="icon-button close-button" onClick={onClose} aria-label="Close introduction">×</button></div>
      <div className="walkthrough-content">
        <div className={`scene scene-${chapter.visual}`}>
          <div className="scene-grid" />
          <div className="scene-watermark"><Mark /> MILKLINEANGINNOENT / COLLECTION CENTER</div>
          <div className="scene-visual-content"><SceneVisual type={chapter.visual} /></div>
          <div className="scene-footer"><span>{chapter.eyebrow}</span><span>{chapter.stat}</span></div>
        </div>
        <div className="walkthrough-script">
          <p className="eyebrow">{chapter.eyebrow}</p>
          <h2>{chapter.title}</h2>
          <p className="script-caption" aria-live="polite">{chapter.text}</p>
          <div className="narration-note"><span className="caption-icon">CC</span><span>English captions <i>·</i> Browser narration preview</span></div>
          <div className="walkthrough-controls">
            <button className="button button-primary narration-button" onClick={togglePlay}><span aria-hidden="true">{playing ? 'Ⅱ' : '▶'}</span>{playing ? 'Pause narration' : 'Play narration'}</button>
            <span className="narration-disclaimer">Uses your device voice, not a recording of Angela.</span>
          </div>
          {active === chapters.length - 1 && <div className="walkthrough-end-actions"><button className="button button-primary" onClick={onAuth}>Sign in <span>↗</span></button></div>}
        </div>
      </div>
      <div className="chapter-track"><div className="chapter-progress"><span style={{ width: `${((active + 1) / chapters.length) * 100}%` }} /></div><div className="chapter-buttons">{chapters.map((item, index) => <button key={item.eyebrow} className={active === index ? 'chapter-button active' : 'chapter-button'} onClick={() => selectChapter(index)}><span>{String(index + 1).padStart(2, '0')}</span>{item.title}</button>)}</div></div>
    </div>
  )
}

function SceneVisual({ type }) {
  if (type === 'payment') return <div className="scene-payment"><span className="scene-kicker">MILK COLLECTION · PAYMENT</span><div className="equation"><strong>10</strong><span>liters</span><b>×</b><strong>390</strong><span>RWF / L</span><b>=</b><strong className="equation-total">3,900</strong><span>RWF</span></div><div className="payment-bar"><span style={{ width: '72%' }} /></div><p>Automatically calculated. Recorded with the delivery.</p></div>
  if (type === 'account' || type === 'security') return <div className="scene-auth-card"><div className="auth-card-top"><Mark /><span>{type === 'security' ? 'SECURE SIGN IN' : 'CREATE YOUR ACCOUNT'}</span><i>•••</i></div><div className="auth-field"><small>{type === 'security' ? 'EMAIL ADDRESS' : 'FULL NAME'}</small><span>{type === 'security' ? 'angela@example.com' : 'Your name'}<b>✓</b></span></div><div className="auth-field"><small>PASSWORD</small><span>••••••••••••<b>◉</b></span></div><div className="auth-submit">{type === 'security' ? 'VERIFY IDENTITY' : 'REGISTER SECURELY'} <span>→</span></div><div className="auth-lock">⌑ <span>Protected access · encrypted password storage</span></div></div>
  if (type === 'farmer') return <div className="scene-farmer"><div className="farmer-orbit"><div className="farmer-avatar">F</div><span className="orbit-label label-top">FARMER PROFILE</span><span className="orbit-label label-left">PHONE · ADDRESS</span><span className="orbit-label label-right">REGISTRATION DATE</span></div><div className="scene-farmer-note"><span>01 / FARMER</span><strong>Every supplier,<br />one clear record.</strong></div></div>
  if (type === 'collection') return <div className="scene-collection"><span className="scene-kicker">NEW DELIVERY RECORDED</span><div className="collection-bucket"><i /><b /><span>10.0 <small>L</small></span></div><div className="collection-datapoints"><span><small>FARMER</small><strong>Selected supplier</strong></span><span><small>VOLUME</small><strong>10.0 liters</strong></span><span><small>TIME</small><strong>Today · 09:42</strong></span></div><div className="collection-connector"><i /><i /><i /></div></div>
  if (type === 'dashboard') return <div className="scene-dashboard"><div className="dash-window"><div className="dash-sidebar"><Mark /><i /><i /><i /><i /></div><div className="dash-main"><div className="dash-heading"><span><small>SAMPLE CENTER DASHBOARD</small><strong>Collection overview</strong></span><b>DEMO</b></div><div className="dash-metrics"><span><small>TOTAL FARMERS</small><strong>128</strong><i>Illustrative count</i></span><span><small>MILK TODAY</small><strong>486 <em>L</em></strong><i>Example volume</i></span><span><small>PAYMENTS DUE</small><strong>189,540 <em>RWF</em></strong><i>Example payment</i></span></div><div className="dash-chart"><span>EXAMPLE COLLECTION VOLUME</span><div className="chart-lines"><i /><i /><i /></div><div className="chart-bars">{[42, 63, 48, 79, 56, 92, 70, 100, 65, 84, 54, 73].map((height, index) => <i key={index} style={{ height: `${height}%` }} />)}</div></div></div></div><div className="data-nodes"><span>DATABASE</span><i /><span>AUTHENTICATED</span><i /><span>DEMO VIEW</span></div></div>
  return <div className="scene-welcome"><div className="welcome-sun" /><div className="welcome-copy"><span>FROM THE FIELD</span><strong>Care in.<br />Clarity out.</strong><i>Milk collection, made visible.</i></div><div className="welcome-milk"><div /><span /></div><div className="welcome-code"><small>COLLECTION RECORD</small><code>payment = liters × 390</code><code>save(securely)</code></div><div className="welcome-pulse" /></div>
}

function AuthPage({ onSubmit, onBack, notice, welcomeName, mode, onModeChange }) {
  const registering = mode === 'register'
  return (
    <main className="auth-page">
      <div className="auth-aside">
        <button className="brand" onClick={onBack}><Mark /><span>milklineAngInnoent</span></button>
        <div className="auth-aside-copy">
          <p className="eyebrow">A BETTER DAILY RECORD</p>
          <h1>Good work<br />deserves <em>good records.</em></h1>
          <p>Milk collection, farmer details, and fair payment calculations, together in one secure place.</p>
        </div>
        <span className="auth-aside-bottom">ZANINKA ANGELA JABICO <i>·</i> ULK</span>
      </div>
      <section className="auth-form-side">
        <button className="back-link" onClick={onBack}>← <span>Back to introduction</span></button>
        <div className="auth-form-wrap">
          <p className="eyebrow">WELCOME BACK</p>
          <h2>{welcomeName ? `Welcome, ${welcomeName}` : registering ? 'Create your farmer account' : mode === 'admin' ? 'Administrator sign in' : 'Sign in to milklineAngInnoent'}</h2>
          <p className="auth-helper">{registering ? 'Register as a farmer to record and manage your own milk deliveries.' : mode === 'admin' ? 'Administrator credentials are required to access system management.' : 'Sign in to your assigned dashboard.'}</p>
          <form onSubmit={onSubmit} className="account-form">
            {registering && <>
              <label>Full name<input name="name" type="text" autoComplete="name" minLength="2" maxLength="120" placeholder="Your full name" required /></label>
              <label>Phone number<input name="phone" type="tel" autoComplete="tel" maxLength="40" placeholder="+250 …" required /></label>
              <label>Address<input name="address" type="text" autoComplete="street-address" maxLength="255" placeholder="District, sector or village" required /></label>
            </>}
            <label>Email address<input name="email" type="email" autoComplete="email" placeholder="name@example.com" required /></label>
            <label>Password<input name="password" type="password" autoComplete={registering ? 'new-password' : 'current-password'} minLength={registering ? 8 : undefined} maxLength="72" placeholder={registering ? 'At least 8 characters' : 'Enter your password'} required /></label>
            {notice && <p className="form-notice" role="status">{notice}</p>}
            <button className="button button-primary form-submit" type="submit">{registering ? 'Create account' : mode === 'admin' ? 'Administrator sign in' : 'Sign in'} <span aria-hidden="true">↗</span></button>
          </form>
          {mode !== 'admin' && <p className="auth-switch">{registering ? 'Already have an account?' : 'New to the collection center?'} <button type="button" onClick={() => onModeChange(registering ? 'login' : 'register')}>{registering ? 'Sign in' : 'Create a farmer account'}</button></p>}
          {mode !== 'admin' && <p className="auth-switch"><button type="button" onClick={() => onModeChange('admin')}>Administrator sign in</button></p>}
          {mode === 'admin' && <p className="auth-switch"><button type="button" onClick={() => onModeChange('login')}>Back to farmer sign in</button></p>}
          <p className="auth-security">⌑ <span>Your password is securely hashed and never shown in your dashboard.</span></p>
        </div>
      </section>
    </main>
  )
}

function Dashboard({ onSignOut, notice, setNotice }) {
  const [data, setData] = useState(null)
  const [farmers, setFarmers] = useState([])
  const [collections, setCollections] = useState([])
  const [view, setView] = useState('overview')
  const [loading, setLoading] = useState(true)

  async function refresh() {
    setLoading(true)
    try {
      const { summary, farmerList, collectionRecords } = await loadDashboard()
      setData(summary)
      setFarmers(farmerList)
      setCollections(collectionRecords)
    } catch (error) {
      setNotice(error.message)
      if (/token|authoriz/i.test(error.message)) onSignOut()
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    loadDashboard()
      .then(({ summary, farmerList, collectionRecords }) => {
        if (!active) return
        setData(summary)
        setFarmers(farmerList)
        setCollections(collectionRecords)
      })
      .catch((error) => {
        if (active) setNotice(error.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [setNotice])

  async function addFarmer(event) {
    event.preventDefault()
    const form = event.currentTarget
    const values = Object.fromEntries(new FormData(form).entries())
    try {
      await request('/api/farmers', { method: 'POST', body: JSON.stringify(values) })
      form.reset()
      setNotice('Farmer added successfully.')
      refresh()
    } catch (error) { setNotice(error.message) }
  }

  async function addCollection(event) {
    event.preventDefault()
    const form = event.currentTarget
    const values = Object.fromEntries(new FormData(form).entries())
    try {
      await request('/api/collections', { method: 'POST', body: JSON.stringify(values) })
      form.reset()
      setNotice('Collection recorded. Payment calculated at 390 RWF per liter.')
      refresh()
    } catch (error) { setNotice(error.message) }
  }

  if (view === 'collections') {
    return     <main className="dashboard-shell"><aside className="app-sidebar"><a className="brand" href="#dashboard"><Mark /><span>milklineAngInnoent</span></a><span className="sidebar-label">COLLECTION CENTER</span><nav className="side-nav"><button className="side-nav-item" onClick={() => setView('overview')}><span>◫</span>Overview</button><button className="side-nav-item" onClick={() => setView('farmers')}><span>♙</span>Farmers</button><button className="side-nav-item selected"><span>↗</span>Milk records</button></nav><div className="sidebar-bottom"><span className="sidebar-user">ZA</span><span><strong>ZANINKA Angela</strong><small>Center administrator</small></span><button onClick={onSignOut} aria-label="Sign out" title="Sign out">↗</button></div></aside><section className="dashboard-main"><header className="dashboard-topbar"><span className="breadcrumb">MILKLINEANGINNOENT <i>/</i> MILK RECORDS</span><div><span className="secure-badge">⌑ SECURE SESSION</span><button className="topbar-date" onClick={refresh}>↻ Refresh</button></div></header><div className="dashboard-content"><div className="dashboard-title-row"><div><p className="eyebrow">COLLECTION CENTER · KIGALI</p><h1>Milk collections</h1><p className="dashboard-subtitle">Every delivery, volume, and calculated payment in one record.</p></div><span className="rate-note">390 RWF / liter</span></div>{notice && <p className="dashboard-notice" role="status">{notice}</p>}{loading ? <p className="loading-state">Loading your records…</p> : <section className="data-panel full-panel"><div className="panel-heading"><span><small>COLLECTION LEDGER</small><h2>{collections.length} records</h2></span></div><CollectionTable records={collections} /></section>}</div></section></main>
  }

  return <main className="dashboard-shell"><aside className="app-sidebar"><a className="brand" href="#dashboard"><Mark /><span>milklineAngInnoent</span></a><span className="sidebar-label">COLLECTION CENTER</span><nav className="side-nav">{[['overview', '◫', 'Overview'], ['farmers', '♙', 'Farmers'], ['collections', '↗', 'Milk records']].map(([key, icon, label]) => <button key={key} className={view === key ? 'side-nav-item selected' : 'side-nav-item'} onClick={() => { setView(key); setNotice('') }}><span>{icon}</span>{label}</button>)}</nav><div className="sidebar-bottom"><span className="sidebar-user">ZA</span><span><strong>ZANINKA Angela</strong><small>Center administrator</small></span><button onClick={onSignOut} aria-label="Sign out" title="Sign out">↗</button></div></aside><section className="dashboard-main"><header className="dashboard-topbar"><span className="breadcrumb">MILKLINEANGINNOENT <i>/</i> {view.toUpperCase()}</span><div><span className="secure-badge">⌑ SECURE SESSION</span><button className="topbar-date" onClick={refresh}>↻ Refresh</button></div></header><div className="dashboard-content"><div className="dashboard-title-row"><div><p className="eyebrow">COLLECTION CENTER · KIGALI</p><h1>{view === 'overview' ? 'Good morning, Angela.' : view === 'farmers' ? 'Farmer records' : 'Milk collections'}</h1><p className="dashboard-subtitle">{view === 'overview' ? 'Here is your center at a glance.' : view === 'farmers' ? 'Keep your supplier details current and easy to find.' : 'Every delivery, volume, and calculated payment in one record.'}</p></div><span className="today-date">{new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</span></div>{notice && <p className="dashboard-notice" role="status">{notice}</p>}{loading ? <p className="loading-state">Loading your records…</p> : <>{view === 'overview' && <><div className="metric-grid"><Metric label="REGISTERED FARMERS" value={data?.totalFarmers ?? 0} note="Active supplier records" icon="♙" /><Metric label="MILK COLLECTED" value={`${Number(data?.totalLiters ?? 0).toLocaleString()} L`} note="Across all recorded deliveries" icon="◉" /><Metric label="PAYMENTS CALCULATED" value={`${Number(data?.totalPayment ?? 0).toLocaleString()} RWF`} note="At 390 RWF per liter" icon="↗" /></div><div className="dashboard-panels"><section className="data-panel collection-panel"><div className="panel-heading"><span><small>QUICK ACTION</small><h2>Record a collection</h2></span><span className="panel-symbol">＋</span></div><form className="inline-form" onSubmit={addCollection}><label>Farmer<select name="farmerId" required defaultValue=""><option value="" disabled>Select a farmer</option>{farmers.map((farmer) => <option value={farmer.id} key={farmer.id}>{farmer.name}</option>)}</select></label><label>Liters collected<input name="liters" type="number" min="0.1" step="0.1" placeholder="e.g. 12.5" required onChange={(event) => { const output = event.currentTarget.form?.querySelector('[data-payment]'); if (output) output.textContent = `${(Number(event.currentTarget.value) * 390 || 0).toLocaleString()} RWF` }} /></label><div className="payment-preview"><span>CALCULATED PAYMENT</span><strong data-payment>0 RWF</strong></div><button className="button button-primary" type="submit">Save collection <span>↗</span></button></form></section><section className="data-panel recent-panel"><div className="panel-heading"><span><small>LATEST ACTIVITY</small><h2>Recent collections</h2></span><button className="panel-link" onClick={() => setView('collections')}>View all →</button></div><CollectionTable records={data?.recentCollections ?? []} /></section></div></>}{view === 'farmers' && <div className="dashboard-panels"><section className="data-panel collection-panel"><div className="panel-heading"><span><small>NEW SUPPLIER</small><h2>Add a farmer</h2></span></div><form className="stacked-form" onSubmit={addFarmer}><label>Full name<input name="name" required placeholder="Farmer full name" /></label><label>Phone number<input name="phone" type="tel" required placeholder="+250 …" /></label><label>Address<input name="address" required placeholder="District, sector or village" /></label><label>Registration date<input name="registrationDate" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} /></label><button className="button button-primary" type="submit">Add farmer <span>↗</span></button></form></section><section className="data-panel recent-panel"><div className="panel-heading"><span><small>SUPPLIER DIRECTORY</small><h2>{farmers.length} farmers</h2></span></div><div className="farmer-list">{farmers.map((farmer) => <div className="farmer-row" key={farmer.id}><span className="farmer-avatar-small">{farmer.name?.slice(0, 1).toUpperCase()}</span><span><strong>{farmer.name}</strong><small>{farmer.phone} · {farmer.address}</small></span><time>{new Date(farmer.registrationDate).toLocaleDateString('en-GB')}</time></div>)}</div></section></div>}{view === 'collections' && <section className="data-panel full-panel"><div className="panel-heading"><span><small>COLLECTION LEDGER</small><h2>All milk records</h2></span><span className="rate-note">390 RWF / liter</span></div><CollectionTable records={data?.recentCollections ?? []} /></section>}</>}</div></section></main>
}

function Metric({ label, value, note, icon }) {
  return <article className="metric-card"><div className="metric-card-top"><span>{label}</span><i>{icon}</i></div><strong>{value}</strong><small>{note}</small></article>
}

function CollectionTable({ records }) {
  if (!records.length) return <p className="empty-state">No collections yet. Add farmers and record the first delivery to get started.</p>
  return <div className="table-wrap"><table><thead><tr><th>FARMER</th><th>DATE</th><th>VOLUME</th><th>PAYMENT</th></tr></thead><tbody>{records.map((record) => <tr key={record.id}><td><strong>{record.farmerName}</strong></td><td>{new Date(record.collectedAt).toLocaleDateString('en-GB')}</td><td>{Number(record.liters).toLocaleString()} L</td><td className="payment-cell">{Number(record.payment).toLocaleString()} RWF</td></tr>)}</tbody></table></div>
}

export default App
