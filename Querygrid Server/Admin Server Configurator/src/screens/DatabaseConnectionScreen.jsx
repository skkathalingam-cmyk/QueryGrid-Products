import { useEffect, useState } from 'react'
import Sidebar from '../components/Sidebar'

export default function DatabaseConnectionScreen({ onPrevious, onNext }) {
  const [database, setDatabase] = useState(null)
  const [credentials, setCredentials] = useState({ username: '', password: '' })
  const [result, setResult] = useState(null)
  const [isTesting, setIsTesting] = useState(false)
  const [isRefreshing, setIsRefreshing] = useState(false)

  useEffect(() => {
    window.electronAPI.getDatabaseConfiguration()
      .then(setDatabase)
      .catch((error) => setResult({ success: false, message: error.message }))
  }, [])

  const refreshDatabaseConfiguration = async () => {
    setIsRefreshing(true)
    setResult(null)
    try {
      setDatabase(await window.electronAPI.getDatabaseConfiguration())
    } catch (error) {
      setResult({ success: false, message: error.message })
    } finally {
      setIsRefreshing(false)
    }
  }

  const testConnection = async () => {
    setIsTesting(true)
    setResult(null)
    try {
      setResult(await window.electronAPI.testDatabaseConnection(credentials))
    } catch (error) {
      setResult({ success: false, message: error.message })
    } finally {
      setIsTesting(false)
    }
  }

  return (
    <div className="home-container">
      <Sidebar />
      <div className="content">
        <div className="content-header"><h2>Database Server Connection</h2></div>
        <div className="content-body">
          <section className="setup-section">
            <p className="welcome-instruction">Enter the database server superuser credentials to load the existing QueryGrid configuration.</p>
            <div className="section-heading-row">
              <h3 className="section-title">Database Server configuration</h3>
              <button className="btn btn-secondary btn-compact" disabled={isRefreshing} onClick={refreshDatabaseConfiguration}>
                {isRefreshing ? 'Refreshing...' : 'Refresh'}
              </button>
            </div>
            <div className="config-strip">
              <span><strong>Host</strong>{database?.host || 'Loading...'}</span>
              <span><strong>Port</strong>{database?.port || '-'}</span>
              <span><strong>Type</strong>{database?.databaseType || '-'}</span>
            </div>
            <p className="field-hint">Loaded from {database?.configPath || 'querygrid_server.config.properties'}</p>
            <div className="database-form">
              <div className="form-field">
                <label htmlFor="database-superuser">Superuser name</label>
                <input id="database-superuser" value={credentials.username} onChange={(event) => setCredentials({ ...credentials, username: event.target.value })} />
              </div>
              <div className="form-field">
                <label htmlFor="database-password">Superuser password</label>
                <input id="database-password" type="password" value={credentials.password} onChange={(event) => setCredentials({ ...credentials, password: event.target.value })} />
              </div>
              <button className="btn btn-secondary test-button" disabled={!database || !credentials.username.trim() || !credentials.password || isTesting} onClick={testConnection}>
                {isTesting ? 'Testing...' : 'Test Connection'}
              </button>
            </div>
            {result && <p className={`connection-status${result.success ? '' : ' connection-status-error'}`}>{result.message}</p>}
          </section>
        </div>
        <div className="content-footer footer-split">
          <button className="btn btn-secondary" onClick={() => window.electronAPI.closeApp()}>Cancel</button>
          <div className="button-group">
            <button className="btn btn-secondary" onClick={onPrevious}>Previous</button>
            <button className="btn btn-primary" disabled={!result?.success} onClick={() => onNext(credentials)}>Next</button>
          </div>
        </div>
      </div>
    </div>
  )
}