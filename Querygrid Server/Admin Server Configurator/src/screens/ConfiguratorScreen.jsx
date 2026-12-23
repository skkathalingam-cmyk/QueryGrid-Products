import { useEffect, useState } from 'react'
import Sidebar from '../components/Sidebar'

const LOADING_DURATION_MS = 30000

function isAdminServerInstalled(docbase) {
  return Boolean(docbase) && String(docbase.adminServer).toLowerCase() !== 'not installed'
}

function statusLabel(docbase) {
  return docbase.licensingService ? 'licensing service' : docbase.adminServer
}

export default function ConfiguratorScreen({ credentials, onPrevious }) {
  const [step, setStep] = useState('loading')
  const [loadingProgress, setLoadingProgress] = useState(0)
  const [systemData, setSystemData] = useState(null)
  const [selectedDocbaseName, setSelectedDocbaseName] = useState('')
  const [adminPackage, setAdminPackage] = useState(null)
  const [packageError, setPackageError] = useState('')
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [isPreparingNext, setIsPreparingNext] = useState(false)
  const [refreshError, setRefreshError] = useState('')
  const [execution, setExecution] = useState({ progress: 0, status: '', logs: [], error: '', success: false })

  useEffect(() => {
    let cancelled = false
    const startedAt = Date.now()
    const interval = setInterval(() => {
      const elapsed = Date.now() - startedAt
      setLoadingProgress(Math.min(95, Math.round((elapsed / LOADING_DURATION_MS) * 100)))
    }, 250)

    const load = async () => {
      try {
        const data = await window.electronAPI.fetchSystemConfiguration(credentials)
        const remaining = Math.max(0, LOADING_DURATION_MS - (Date.now() - startedAt))
        await new Promise((resolve) => setTimeout(resolve, remaining))
        if (cancelled) return
        clearInterval(interval)
        setSystemData(data)
        setLoadingProgress(100)
        setStep('overview')
      } catch (error) {
        if (cancelled) return
        clearInterval(interval)
        setExecution((current) => ({ ...current, error: error.message }))
      }
    }

    load()
    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [credentials])

  useEffect(() => window.electronAPI.onConfigurationProgress((update) => {
    setExecution((current) => ({
      ...current,
      progress: update.progress,
      status: update.status,
      logs: update.log ? [...current.logs, update.log] : current.logs,
      failed: current.failed || Boolean(update.failed),
    }))
  }), [])

  const selectedDocbase = systemData?.docbases.find((docbase) => docbase.docbase_name === selectedDocbaseName)
  const selectedHasAdminServer = isAdminServerInstalled(selectedDocbase)

  const refreshDocbases = async () => {
    setIsRefreshing(true)
    setRefreshError('')
    try {
      const data = await window.electronAPI.fetchSystemConfiguration(credentials)
      setSystemData(data)
      if (!data.docbases.some((docbase) => docbase.docbase_name === selectedDocbaseName)) {
        setSelectedDocbaseName('')
      }
    } catch (error) {
      setRefreshError(error.message)
    } finally {
      setIsRefreshing(false)
    }
  }

  const selectPackage = async () => {
    setPackageError('')
    setAdminPackage(null)
    try {
      const result = await window.electronAPI.selectAdminPackage()
      if (result) setAdminPackage(result)
    } catch (error) {
      setPackageError(error.message)
    }
  }

  const runOperation = async (operation) => {
    setExecution({
      progress: 0,
      status: operation === 'install' ? 'Starting Admin Server installation...' : 'Starting Admin Server removal...',
      logs: [],
      error: '',
      success: false,
    })
    setStep('execution')

    const result = operation === 'install'
      ? await window.electronAPI.installAdminServer({ zipPath: adminPackage.zipPath, docbaseName: selectedDocbaseName })
      : await window.electronAPI.uninstallAdminServer(selectedDocbaseName)

    if (result.cancelled) {
      setExecution({ progress: 0, status: '', logs: [], error: '', success: false })
      setStep('select')
      return
    }

    if (!result.success) {
      setExecution((current) => ({ ...current, progress: 100, failed: true, error: result.message, status: '' }))
      return
    }
    setExecution((current) => ({ ...current, progress: 100, success: true }))
  }

  const configureMore = async () => {
    setIsPreparingNext(true)
    try {
      const data = await window.electronAPI.fetchSystemConfiguration(credentials)
      setSystemData(data)
      setSelectedDocbaseName('')
      setAdminPackage(null)
      setPackageError('')
      setRefreshError('')
      setExecution({ progress: 0, status: '', logs: [], error: '', success: false })
      setStep('select')
    } catch (error) {
      setExecution((current) => ({ ...current, error: `Unable to refresh docbases: ${error.message}` }))
    } finally {
      setIsPreparingNext(false)
    }
  }

  const titles = {
    loading: 'Fetching Database Server Configurations',
    overview: 'Server Configuration Information',
    select: 'Select Docbase',
    package: 'Admin Server Package',
    execution: 'Configuration',
  }

  return (
    <div className="home-container">
      <Sidebar />
      <div className="content">
        <div className="content-header"><h2>{titles[step]}</h2></div>
        <div className="content-body">
          {step === 'loading' && (
            <section className="setup-section installation-progress-section">
              <p className="welcome-instruction">Fetching Database Server Configurations</p>
              <div className="installation-progress-track">
                <div className="installation-progress-fill" style={{ width: `${loadingProgress}%` }} />
              </div>
              <p className="installation-progress-percent">{loadingProgress}%</p>
              {execution.error && <p className="connection-status connection-status-error">{execution.error}</p>}
            </section>
          )}

          {step === 'overview' && (
            <section className="setup-section overview-summary">
              <div className="setup-summary">
                <h3>Server Details</h3>
                <p>Server Version: {systemData.config.SERVER_VERSION || 'Unknown'}</p>
                <p>Java Path: {systemData.config.JAVA_PATH || 'Unknown'}</p>
                <p>Database Type: {systemData.config.DB_TYPE || 'Unknown'}</p>
                <p>Database Host: {systemData.config.DB_HOST || 'Unknown'}</p>
                <p>Database Port: {systemData.config.DB_PORT || 'Unknown'}</p>
              </div>
              <div className="setup-summary">
                <div className="section-heading-row">
                  <h3>Configured Docbases</h3>
                  <button className="btn btn-secondary btn-compact" disabled={isRefreshing} onClick={refreshDocbases}>
                    {isRefreshing ? 'Refreshing...' : 'Refresh'}
                  </button>
                </div>
                {refreshError && <p className="connection-status connection-status-error">{refreshError}</p>}
                {systemData.docbases.length === 0 ? (
                  <p>No docbases have been configured yet.</p>
                ) : (
                  <ul className="component-list">
                    {systemData.docbases.map((docbase) => (
                      <li key={docbase.docbase_name}>
                        <span>{docbase.docbase_name}{systemData.config.DB_DOCBASE === docbase.docbase_name ? ' (Primary)' : ''}</span>
                        <span className={`status-label ${isAdminServerInstalled(docbase) ? 'installed' : 'not-installed'}`}>{statusLabel(docbase)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          )}

          {step === 'select' && (
            <section className="setup-section wide-section">
              <p className="welcome-instruction">Select the docbase whose Admin Server configuration you want to change.</p>
              <div className="selection-list">
                {systemData.docbases.map((docbase) => (
                  <label
                    className={`selection-row${selectedDocbaseName === docbase.docbase_name ? ' selected' : ''}`}
                    key={docbase.docbase_name}
                    style={docbase.licensingService ? { opacity: 0.6, cursor: 'not-allowed' } : undefined}
                    title={docbase.licensingService ? 'This docbase is dedicated to the Licensing Service.' : undefined}
                  >
                    <input type="radio" name="docbase" disabled={docbase.licensingService} checked={selectedDocbaseName === docbase.docbase_name} onChange={() => setSelectedDocbaseName(docbase.docbase_name)} />
                    <span className="selection-main">
                      <strong>{docbase.docbase_name}</strong>
                      <small>Version {docbase.docbase_version} · Superuser {docbase.docbase_superuser_name} · Port {docbase.port ?? '-'}{docbase.licensingService ? ` · Dedicated to the Licensing Service (port ${docbase.lsPort ?? '-'})` : ''}</small>
                    </span>
                    <span className={`status-label ${isAdminServerInstalled(docbase) ? 'installed' : 'not-installed'}`}>{statusLabel(docbase)}</span>
                  </label>
                ))}
              </div>
            </section>
          )}

          {step === 'package' && (
            <section className="setup-section wide-section">
              <p className="welcome-instruction">Select the QueryGrid Admin Server ZIP package for <strong>{selectedDocbaseName}</strong>.</p>
              <div className="package-picker">
                <div><strong>{adminPackage?.packageName || 'No package selected'}</strong><p>{adminPackage?.zipPath || 'Choose an Admin Server package ZIP file.'}</p></div>
                <button className="btn btn-secondary" onClick={selectPackage}>Browse...</button>
              </div>
              {packageError && <p className="connection-status connection-status-error">{packageError}</p>}
              {adminPackage && (
                <div className="package-details">
                  <h3 className="section-title">Package Info</h3>
                  <div className="details-table component-table">
                    {adminPackage.packageInfo.map((property) => (
                      <div className="details-row" key={property.name}><strong>{property.name}</strong><span>{property.value}</span></div>
                    ))}
                  </div>
                  <h3 className="section-title">Package Contents</h3>
                  <div className="package-contents">
                    {adminPackage.contents.map((fileName) => <p key={fileName}>{fileName}</p>)}
                  </div>
                </div>
              )}
            </section>
          )}

          {step === 'execution' && (
            <section className="setup-section installation-progress-section">
              <p className="welcome-instruction">Applying the Admin Server configuration for <strong>{selectedDocbaseName}</strong>.</p>
              <div className="installation-progress-track">
                <div className={`installation-progress-fill${execution.failed ? ' installation-progress-fill-error' : ''}`} style={{ width: `${execution.progress}%` }} />
              </div>
              <p className="installation-progress-percent">{execution.failed ? `${execution.progress}% - Failed` : `${execution.progress}%`}</p>
              <div className="installation-log">
                {execution.logs.map((log, index) => <p key={`${log}-${index}`}>{log}</p>)}
                {execution.status && <p className="installation-log-current">{execution.status}</p>}
                {execution.error && <p className="execution-error">{execution.error}</p>}
              </div>
            </section>
          )}
        </div>

        <div className="content-footer footer-split">
          <button className="btn btn-secondary" onClick={() => window.electronAPI.closeApp()}>Cancel</button>
          <div className="button-group">
            {step === 'overview' && <button className="btn btn-secondary" onClick={onPrevious}>Previous</button>}
            {step === 'overview' && <button className="btn btn-primary" disabled={systemData.docbases.length === 0} onClick={() => setStep('select')}>Next</button>}
            {step === 'select' && <button className="btn btn-secondary" onClick={() => setStep('overview')}>Previous</button>}
            {step === 'select' && selectedDocbase && selectedHasAdminServer && <button className="btn btn-danger" onClick={() => runOperation('uninstall')}>Uninstall</button>}
            {step === 'select' && selectedDocbase && !selectedHasAdminServer && <button className="btn btn-primary" onClick={() => setStep('package')}>Next</button>}
            {step === 'package' && <button className="btn btn-secondary" onClick={() => setStep('select')}>Previous</button>}
            {step === 'package' && <button className="btn btn-primary" disabled={!adminPackage} onClick={() => runOperation('install')}>Install</button>}
            {step === 'execution' && (execution.success || execution.failed) && <button className="btn btn-secondary" disabled={isPreparingNext} onClick={configureMore}>{isPreparingNext ? 'Refreshing...' : 'Configure More'}</button>}
            {step === 'execution' && execution.success && <button className="btn btn-primary" disabled={isPreparingNext} onClick={() => window.electronAPI.closeApp(true)}>Finish</button>}
          </div>
        </div>
      </div>
    </div>
  )
}