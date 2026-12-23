import { StrictMode, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronDown, ChevronRight,
  CalendarDays, CircleAlert, Eye, EyeOff, Filter, Folder, FolderOpen, Gauge, Home, KeyRound,
  LoaderCircle, LockKeyhole, LogOut, Mail, Pencil, Plus, RefreshCw, RotateCw, Search, Server,
  Shield, SquareTerminal, Terminal, Trash2, UserRound, UsersRound, X } from 'lucide-react'
import '@fontsource/ibm-plex-sans/400.css'
import '@fontsource/ibm-plex-sans/500.css'
import '@fontsource/ibm-plex-sans/600.css'
import queryGridLogo from './assets/querygridInstaller.svg'
import { groupsApi, licensesApi, usersApi } from './services/admin-api.js'
import packageInfo from '../package.json'
import './index.css'

async function browserRequest(path, body) {
  const response = await fetch(`/api/${path}`, { credentials: 'same-origin',
    ...(body !== undefined ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) })
  const result = await response.json()
  if (!response.ok) {
    const error = new Error(result.error || 'Unable to complete this request.')
    error.code = result.code
    throw error
  }
  return result
}

const api = window.electronAPI || {
  getDocbases: () => browserRequest('docbases'),
  login: credentials => browserRequest('login', credentials),
  getDirectory: () => browserRequest('directory'),
  checkSession: () => browserRequest('session'),
  executeCommand: command => fetch('/api/console', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: command }).then(async response => {
    const text = await response.text()
    if (!response.ok) {
      const error = new Error(text)
      error.code = response.headers.get('X-Session-Error') || undefined
      throw error
    }
    return text
  }),
  logout: () => browserRequest('logout', {}),
  syncLicense: objectId => browserRequest(objectId ? `licenses/${encodeURIComponent(objectId)}/sync` : 'licenses/sync', {}),
}

function redactConsoleCommand(command) {
  return command.split(';').map(segment => {
    const fields = segment.split(',')
    const action = fields[0]?.trim().toLowerCase()
    if (action === 'set' && fields[2]?.trim().toLowerCase() === 'password') fields[3] = '••••'
    if (action === 'connect' && fields.length > 3) fields[3] = '••••'
    return fields.join(',')
  }).join(';')
}

function AdminConsoleDialog({ session, onClose, onSessionExpired }) {
  const [promptSession, setPromptSession] = useState(session.sessionInstance || 'S0')
  const [command, setCommand] = useState('')
  const [running, setRunning] = useState(false)
  const [history, setHistory] = useState([])
  const [historyIndex, setHistoryIndex] = useState(-1)
  const inputRef = useRef(null)
  const outputRef = useRef(null)
  const [lines, setLines] = useState(() => [
    { kind: 'system', text: 'Querygrid Admin Console - Interactive Application interface' },
    { kind: 'system', text: 'Copyright (c) 2026. All rights reserved.' },
    { kind: 'blank', text: '' },
    { kind: 'system', text: `Connecting to Server using docbase ${session.repository}` },
    { kind: 'system', text: `"Session ${session.sessionInstance || 'S0'} started for user ${session.username}."` },
    { kind: 'blank', text: '' },
  ])

  useEffect(() => {
    if (!running) inputRef.current?.focus()
  }, [running])
  useEffect(() => { outputRef.current?.scrollTo(0, outputRef.current.scrollHeight) }, [lines, running])

  async function submit(event) {
    event.preventDefault()
    const entered = command.trim()
    if (!entered || running) return
    const prompt = promptSession || 'S0'
    setCommand('')
    setHistory(previous => [entered, ...previous])
    setHistoryIndex(-1)
    setLines(previous => [...previous, { kind: 'command', prompt, text: redactConsoleCommand(entered) }])
    setRunning(true)
    try {
      const result = await api.executeCommand(entered)
      if (result) setLines(previous => [...previous, ...String(result).split(/\r?\n/).map(text => ({ kind: 'result', text }))])
      const state = await api.checkSession()
      setPromptSession(state.sessionInstance || 'S0')
    } catch (failure) {
      if (failure.code === 'SESSION_EXPIRED') onSessionExpired()
      else setLines(previous => [...previous, { kind: 'error', text: failure.message }])
    } finally {
      setRunning(false)
    }
  }

  function handleKeyDown(event) {
    if (event.key === 'Escape' && !running) onClose()
    if (event.key === 'ArrowUp' && history.length) {
      event.preventDefault()
      const nextIndex = Math.min(historyIndex + 1, history.length - 1)
      setHistoryIndex(nextIndex)
      setCommand(history[nextIndex])
    }
    if (event.key === 'ArrowDown' && historyIndex >= 0) {
      event.preventDefault()
      const nextIndex = historyIndex - 1
      setHistoryIndex(nextIndex)
      setCommand(nextIndex < 0 ? '' : history[nextIndex])
    }
  }

  return <div className="console-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && !running) onClose() }}>
    <section className="admin-console" role="dialog" aria-modal="true" aria-labelledby="console-title">
      <header className="console-titlebar">
        <div><Terminal size={17} /><h2 id="console-title">Admin Console</h2></div>
        <span>{session.repository}</span>
        <button className="console-close" onClick={onClose} disabled={running} aria-label="Close Admin Console" title="Close"><X size={17} /></button>
      </header>
      <div className="console-output" ref={outputRef} aria-live="polite" aria-label="Console output">
        {lines.map((line, index) => <div className={`console-line ${line.kind}`} key={`${index}-${line.kind}`}>
          {line.kind === 'command' && <><span>{line.prompt}&gt;</span><code>{line.text}</code></>}
          {line.kind !== 'command' && line.kind !== 'blank' && <span>{line.text}</span>}
          {line.kind === 'blank' && '\u00a0'}
        </div>)}
        {running && <div className="console-running"><LoaderCircle size={14} className="spin" /> Running command…</div>}
      </div>
      <form className="console-input-line" onSubmit={submit}>
        <span>{promptSession || 'S0'}&gt;</span>
        <input ref={inputRef} aria-label="Admin Console command" value={command} onChange={event => setCommand(event.target.value)} onKeyDown={handleKeyDown} spellCheck="false" autoComplete="off" placeholder="Enter command" disabled={running} />
        <button type="submit" disabled={running || !command.trim()} aria-label="Run command"><ArrowRight size={16} /></button>
      </form>
      <footer className="console-status"><span><i /> Connected</span><span>{session.username}</span></footer>
    </section>
  </div>
}

function licenseOption(license) {
  const active = license.keyStored && !license.expired
  return { value: license.objectId, keyStored: license.keyStored, expired: license.expired,
    label: `${license.name}${active ? '' : ' (No active key)'}` }
}

function localDateInputValue(date = new Date()) {
  const pad = value => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function dateInputParts(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''))
  if (!match) return null
  const parts = match.slice(1).map(Number)
  const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]))
  return date.getUTCFullYear() === parts[0] && date.getUTCMonth() === parts[1] - 1
      && date.getUTCDate() === parts[2] ? parts : null
}

function expirationDateInputValue(value) {
  const match = /^(\d{2})-(\d{2})-(\d{4})$/.exec(String(value || ''))
  if (match) return `${match[3]}-${match[2]}-${match[1]}`
  return dateInputParts(value) ? value : ''
}

function expirationValueFromDateInput(value) {
  const parts = dateInputParts(value)
  return parts ? `${String(parts[2]).padStart(2, '0')}-${String(parts[1]).padStart(2, '0')}-${parts[0]}` : ''
}

function addDaysToDateInput(value, days) {
  const parts = dateInputParts(value)
  if (!parts || !Number.isSafeInteger(days)) return ''
  const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + days))
  return localDateInputValue(new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
}

function daysFromToday(value) {
  const parts = dateInputParts(value)
  const todayParts = dateInputParts(localDateInputValue())
  if (!parts || !todayParts) return 0
  return (Date.UTC(parts[0], parts[1] - 1, parts[2])
    - Date.UTC(todayParts[0], todayParts[1] - 1, todayParts[2])) / 86400000
}

function minimumExpirationDateInputValue(currentValue) {
  const tomorrow = addDaysToDateInput(localDateInputValue(), 1)
  return currentValue && currentValue < tomorrow ? currentValue : tomorrow
}

function maskAuthorizationUrl(value) {
  return String(value || '').replace(/([?&]client_secret=)[^&#]*/i, '$1[redacted]')
}

// Mirrors electron/license-utils.cjs; the sandboxed renderer cannot load that module directly.
function isIncompleteAuthorizationUrl(value) {
  return /<client_secret>|%3Cclient_secret%3E/i.test(String(value || ''))
}

function selectOptions(values = []) {
  return values.map(value => ({ value, label: value }))
}

function createNewDefinition(kind, directory, session) {
  const licenses = directory?.licenses || []
  const types = directory?.types || {}
  if (kind === 'user') return {
    resource: usersApi,
    title: 'New User',
    fields: [
      { name: 'username', label: 'User name', required: true, maxLength: 30 },
      { name: 'login_name', label: 'Login name', required: true, maxLength: 30 },
      { name: 'email', label: 'Email', type: 'email', required: true, maxLength: 30 },
      { name: 'password', label: 'Password', type: 'password', required: true, hint: 'Up to 72 bytes.' },
      { name: 'role', label: 'Role', type: 'select', required: true, placeholder: 'Select role', options: selectOptions(types.userRoles) },
      { name: 'isActive', label: 'Active', type: 'checkbox' },
      { name: 'licenseId', label: 'License', type: 'select', placeholder: 'No license', options: licenses.map(licenseOption) },
    ],
    values: { username: '', login_name: '', email: '', password: '', role: (types.userRoles || []).includes('USER') ? 'USER' : '', isActive: true, licenseId: '' },
  }
  if (kind === 'group') {
    const users = directory?.users || []
    const owner = users.find(user => user.loginName === session?.username)
      || users.find(user => user.username === session?.username)
    return {
      resource: groupsApi,
      title: 'New Group',
      fields: [
        { name: 'groupName', label: 'Group name', required: true },
        { name: 'createdBy', label: 'Owner', type: 'select', placeholder: 'Signed-in user',
          options: users.map(user => ({ value: user.objectId, label: `${user.username}${user.loginName ? ` (${user.loginName})` : ''}` })) },
        { name: 'groupRoles', label: 'Role', type: 'select', placeholder: 'Select role', options: selectOptions(types.groupRoles) },
        { name: 'isLocked', label: 'Locked', type: 'checkbox' },
      ],
      values: { groupName: '', createdBy: owner?.objectId || '', groupRoles: '', isLocked: false },
    }
  }
  const today = localDateInputValue()
  return {
    resource: licensesApi,
    title: 'New License',
    fields: [
      { name: 'licenseName', label: 'License name', required: true },
      { name: 'licenseType', label: 'Type', type: 'select', placeholder: 'Select license type', options: selectOptions(types.licenseTypes) },
      { name: 'licenseDuration', label: 'Duration (days)', type: 'number', min: 1, step: 1, required: true },
      { name: 'licenseExpiration', label: 'Expiration', type: 'date', required: true },
    ],
    values: { licenseName: '', licenseType: '', licenseDuration: '365', licenseExpiration: addDaysToDateInput(today, 365) },
  }
}
function createEditDefinition(entry, licenses = [], types = {}) {
  if (entry.kind === 'user') return {
    resource: usersApi,
    title: 'Edit User Properties',
    fields: [
      { name: 'username', label: 'User name', required: true },
      { name: 'login_name', label: 'Login name', required: true },
      { name: 'email', label: 'Email', required: true },
      { name: 'role', label: 'Role', type: 'select', placeholder: 'Select role', options: (types.userRoles || []).map(value => ({ value, label: value })) },
      { name: 'isActive', label: 'Active', type: 'checkbox' },
      { name: 'licenseId', label: 'License', type: 'select', options: licenses.map(licenseOption) },
      { name: 'password', label: 'Replace password', type: 'password', optional: true, hint: 'Leave blank to keep the current password.' },
    ],
    values: { username: entry.username, login_name: entry.loginName, email: entry.email, role: entry.role, isActive: entry.active, licenseId: entry.license?.objectId || '', password: '' },
  }
  if (entry.kind === 'group') return {
    resource: groupsApi,
    title: 'Edit Group Properties',
    fields: [
      { name: 'groupName', label: 'Group name', required: true },
      { name: 'groupRoles', label: 'Role', type: 'select', placeholder: 'Select role', options: (types.groupRoles || []).map(value => ({ value, label: value })) },
      { name: 'isLocked', label: 'Locked', type: 'checkbox' },
      { name: 'licenseSet', label: 'Licenses', type: 'multiselect', options: licenses.map(licenseOption) },
    ],
    values: { groupName: entry.name, groupRoles: entry.role, isLocked: entry.locked, licenseSet: (entry.licenses || []).map(license => license.objectId) },
  }
  return {
    resource: licensesApi,
    title: 'Edit License Properties',
    fields: [
      { name: 'licenseName', label: 'License name', required: true },
      { name: 'licenseType', label: 'Type', type: 'select', placeholder: 'Select license type', options: (types.licenseTypes || []).map(value => ({ value, label: value })) },
      { name: 'licenseDuration', label: 'Duration (days)', type: 'number', min: 1, step: 1, required: true },
      { name: 'licenseExpiration', label: 'Expiration', type: 'date', required: true },
      { name: 'isExpired', label: 'Expired', type: 'checkbox' },
    ],
    values: { licenseName: entry.name, licenseType: entry.type || '', licenseDuration: String(entry.duration ?? ''), licenseExpiration: expirationDateInputValue(entry.expiration), isExpired: entry.expired },
  }
}

function RelationshipTransferPicker({ items = [], itemType = 'license', selectedIds = [], onChange = () => {} }) {
  const [query, setQuery] = useState('')
  const [sourceSelection, setSourceSelection] = useState([])
  const [targetSelection, setTargetSelection] = useState([])
  const selectedSet = new Set(selectedIds)
  const getName = item => itemType === 'license' ? item.name : item.username
  const available = items.filter(item => !selectedSet.has(item.objectId)
    && getName(item).toLowerCase().includes(query.trim().toLowerCase()))
  const selected = selectedIds.map(id => items.find(item => item.objectId === id)).filter(Boolean)

  function moveToSelection() {
    const additions = available.filter(item => sourceSelection.includes(item.objectId)).map(item => item.objectId)
    onChange([...selectedIds, ...additions])
    setSourceSelection([])
  }

  function moveToSource() {
    onChange(selectedIds.filter(id => !targetSelection.includes(id)))
    setTargetSelection([])
  }

  function moveSelected(direction) {
    if (targetSelection.length !== 1) return
    const index = selectedIds.indexOf(targetSelection[0])
    const nextIndex = index + direction
    if (index < 0 || nextIndex < 0 || nextIndex >= selectedIds.length) return
    const next = [...selectedIds]
    ;[next[index], next[nextIndex]] = [next[nextIndex], next[index]]
    onChange(next)
  }

  function renderItem(item) {
    if (itemType === 'user') return `${item.username}${item.loginName ? ` (${item.loginName})` : ''}`
    return `${item.name} — ${item.keyStored && !item.expired ? 'Active key' : 'No active key'}`
  }

  const itemLabel = itemType === 'user' ? 'users' : 'licenses'
  const itemLabelSingular = itemType === 'user' ? 'user' : 'license'
  return <div className="license-transfer">
    <fieldset className="license-transfer-pane"><legend>Source</legend>
      <label className="license-transfer-search"><Search size={15} /><input value={query} onChange={event => setQuery(event.target.value)} placeholder={`Filter ${itemLabel}`} aria-label={`Filter source ${itemLabel}`} /><button type="button" title={`Filter ${itemLabel}`} aria-label={`Filter ${itemLabel}`}><Filter size={15} /></button></label>
      <select multiple size={12} aria-label={`Source ${itemLabel}`} value={sourceSelection} onChange={event => setSourceSelection(Array.from(event.target.selectedOptions, option => option.value))}>
        {available.map(item => <option key={item.objectId} value={item.objectId}>{renderItem(item)}</option>)}
      </select>
    </fieldset>
    <div className="license-transfer-actions">
      <button type="button" onClick={moveToSelection} disabled={!sourceSelection.length} title={`Add selected ${itemLabel}`} aria-label={`Add selected ${itemLabel}`}><ArrowRight size={17} /></button>
      <button type="button" onClick={moveToSource} disabled={!targetSelection.length} title={`Remove selected ${itemLabel}`} aria-label={`Remove selected ${itemLabel}`}><ArrowLeft size={17} /></button>
    </div>
    <fieldset className="license-transfer-pane"><legend>Selection</legend>
      <select multiple size={12} aria-label={`Selected ${itemLabel}`} value={targetSelection} onChange={event => setTargetSelection(Array.from(event.target.selectedOptions, option => option.value))}>
        {selected.map(item => <option key={item.objectId} value={item.objectId}>{renderItem(item)}</option>)}
      </select>
    </fieldset>
    <div className="license-transfer-order">
      <button type="button" onClick={() => moveSelected(-1)} disabled={targetSelection.length !== 1 || selectedIds.indexOf(targetSelection[0]) <= 0} title={`Move selected ${itemLabelSingular} up`} aria-label={`Move selected ${itemLabelSingular} up`}><ArrowUp size={16} /></button>
      <button type="button" onClick={() => moveSelected(1)} disabled={targetSelection.length !== 1 || selectedIds.indexOf(targetSelection[0]) === selectedIds.length - 1} title={`Move selected ${itemLabelSingular} down`} aria-label={`Move selected ${itemLabelSingular} down`}><ArrowDown size={16} /></button>
    </div>
  </div>
}

function DirectoryActionDialog({ dialog, busy, error, onClose, onSubmit, onSaveCertificate, onValueChange }) {
  const firstControl = useRef(null)
  const [initialValues] = useState(() => Object.fromEntries(Object.entries(dialog.values || {})
    .map(([name, value]) => [name, Array.isArray(value) ? [...value] : value])))
  useEffect(() => { firstControl.current?.focus() }, [])
  const isEdit = ['edit', 'consolidate', 'members', 'create'].includes(dialog.type)
  const isDelete = dialog.type === 'delete'
  const hasChanges = dialog.type === 'create' || isEdit && dialog.fields.some(field => {
    const current = dialog.values[field.name]
    const initial = initialValues[field.name]
    return Array.isArray(current) && Array.isArray(initial)
      ? current.length !== initial.length || current.some((value, index) => value !== initial[index])
      : current !== initial
  })

  return <div className="directory-action-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && !busy) onClose() }}>
    <section className={`directory-action-dialog ${['consolidate', 'members'].includes(dialog.type) ? 'consolidation-dialog' : ''}`} role="dialog" aria-modal="true" aria-labelledby="directory-action-title" onKeyDown={event => { if (event.key === 'Escape' && !busy) onClose() }}>
      <header>
        <div><span>{dialog.entry.kind.toUpperCase()}</span><h2 id="directory-action-title">{dialog.title}</h2></div>
        <button className="console-close" onClick={onClose} disabled={busy} aria-label="Close dialog"><X size={17} /></button>
      </header>
      {isEdit ? <form onSubmit={onSubmit}>
        {['consolidate', 'members'].includes(dialog.type) ? <RelationshipTransferPicker items={dialog.items} itemType={dialog.itemType} selectedIds={dialog.values[dialog.fieldName]} onChange={value => onValueChange(dialog.fieldName, value)} /> : <div className="directory-edit-fields">
          {dialog.fields.map((field, index) => {
            if (field.type === 'checkbox') return <div className="directory-edit-check" key={field.name}><input id={`directory-edit-${field.name}`} ref={index === 0 ? firstControl : undefined} type="checkbox" checked={Boolean(dialog.values[field.name])} onChange={event => onValueChange(field.name, event.target.checked)} /><label htmlFor={`directory-edit-${field.name}`}>{field.label}</label></div>
            if (field.type === 'select' || field.type === 'multiselect') {
              const selectedOption = field.options.find(option => option.value === dialog.values[field.name])
              const licenseInactive = field.name === 'licenseId' && selectedOption && (!selectedOption.keyStored || selectedOption.expired)
              return <label className="directory-edit-field" key={field.name}>{field.label}<select ref={index === 0 ? firstControl : undefined} multiple={field.type === 'multiselect'} required={field.required} value={dialog.values[field.name] ?? (field.type === 'multiselect' ? [] : '')} onChange={event => onValueChange(field.name, field.type === 'multiselect' ? Array.from(event.target.selectedOptions, option => option.value) : event.target.value)}>{field.type === 'select' && field.placeholder && <option value="">{field.placeholder}</option>}{field.options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select>{licenseInactive && <small className="license-key-warning" role="status">License doesn&apos;t have an active key.</small>}{field.hint && <small>{field.hint}</small>}</label>
            }
            return <label className="directory-edit-field" key={field.name}>
              <span className="directory-edit-field-label">{field.type === 'date' && <CalendarDays size={13} aria-hidden="true" />}{field.label}</span>
              <input ref={index === 0 ? firstControl : undefined} type={field.type || 'text'} value={dialog.values[field.name] ?? ''}
                min={field.type === 'date' ? minimumExpirationDateInputValue(dialog.values[field.name]) : field.min}
                step={field.step} required={field.required} maxLength={field.maxLength}
                onChange={event => onValueChange(field.name, event.target.value)}
                autoComplete={field.type === 'password' ? 'new-password' : 'off'} />
              {field.hint && <small>{field.hint}</small>}
            </label>
          })}
        </div>}
        {error && <div className="directory-action-error" role="alert"><CircleAlert size={15} />{error}</div>}
        <footer><button type="button" className="close-prompt-no" onClick={onClose} disabled={busy}>Cancel</button><button type="submit" className="close-prompt-yes" disabled={busy || !hasChanges}>{dialog.type === 'create' ? (busy ? 'Creating…' : 'Create') : busy ? 'Saving…' : 'Save changes'}</button></footer>
      </form> : isDelete ? <>
        <p className="directory-action-copy">Delete <strong>{dialog.entry.displayName}</strong>? This action cannot be undone.</p>
        {error && <div className="directory-action-error" role="alert"><CircleAlert size={15} />{error}</div>}
        <footer><button type="button" className="close-prompt-no" onClick={onClose} disabled={busy}>Cancel</button><button type="button" className="directory-delete-confirm" onClick={onSubmit} disabled={busy}><Trash2 size={15} />{busy ? 'Deleting…' : 'Delete'}</button></footer>
      </> : dialog.type === 'list' ? <>
        <p className="directory-action-copy">{dialog.description}</p>
        {dialog.items.length ? <ul className="directory-action-list">{dialog.items.map((item, index) => <li key={item.id || item.primary || index}><strong>{item.primary}{item.detail && <small className="directory-action-detail">{item.detail}</small>}</strong>{item.secondary && <span className={item.tone ? `directory-action-status ${item.tone}` : undefined}>{item.secondary}</span>}</li>)}</ul> : <p className="directory-action-empty">{dialog.emptyMessage}</p>}
        <footer><button type="button" className="close-prompt-yes" onClick={onClose}>Done</button></footer>
      </> : dialog.type === 'certificate' ? <form onSubmit={onSubmit}>
        <div className="certificate-fields">
          <label className="directory-edit-field">Authorization URL
            <input ref={firstControl} type="url" value={dialog.values.authorizationUrl} required maxLength={4096}
              onChange={event => onValueChange('authorizationUrl', event.target.value)} autoComplete="off" />
          </label>
          {isIncompleteAuthorizationUrl(dialog.values.authorizationUrl) && <label className="directory-edit-field">Client secret
            <input type="password" value={dialog.values.clientSecret} required maxLength={1024}
              onChange={event => onValueChange('clientSecret', event.target.value)} autoComplete="off" spellCheck="false" />
            <small className="license-key-warning" role="status">This authorization URL contains the &lt;client_secret&gt; placeholder. Enter the client secret issued by the Licensing Service; the completed URL is saved with the certificate.</small>
          </label>}
          <label className="directory-edit-field">Certificate JSON
            <textarea value={dialog.values.certificateJson} readOnly rows={10} spellCheck="false" aria-label="Returned certificate JSON" />
          </label>
        </div>
        {error && <div className="directory-action-error" role="alert"><CircleAlert size={15} />{error}</div>}
        <footer>
          <button type="button" className="close-prompt-no" onClick={onClose} disabled={busy}>Cancel</button>
          {dialog.values.certificateJson && <button type="button" className="close-prompt-yes" onClick={onSaveCertificate} disabled={busy}>{busy ? 'Saving…' : 'Save Certificate'}</button>}
          <button type="submit" className="close-prompt-yes" disabled={busy || !dialog.values.authorizationUrl.trim()
            || (isIncompleteAuthorizationUrl(dialog.values.authorizationUrl) && !dialog.values.clientSecret.trim())}>{busy ? 'Getting…' : dialog.values.certificateJson ? 'Get Again' : 'Get Certificate'}</button>
        </footer>
      </form> : <>
        <p className="directory-action-copy">{dialog.message}</p>
        <footer><button type="button" className="close-prompt-yes" onClick={onClose}>Close</button></footer>
      </>}
    </section>
  </div>
}

function ExplorerHome({ session, directory, loading, error, onRefresh, onSignOut, onOpenConsole }) {
  const [view, setView] = useState('all')
  const [query, setQuery] = useState('')
  const [selection, setSelection] = useState(null)
  const [openedEntryKey, setOpenedEntryKey] = useState(null)
  const [contextMenu, setContextMenu] = useState(null)
  const [licenseSubmenuOpen, setLicenseSubmenuOpen] = useState(false)
  const [licenseKeySubmenuOpen, setLicenseKeySubmenuOpen] = useState(false)
  const [actionDialog, setActionDialog] = useState(null)
  const [actionBusy, setActionBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  const [newMenu, setNewMenu] = useState(null)
  const contextMenuRef = useRef(null)
  const allEntries = [
    ...(directory?.groups || []).map(group => ({ ...group, kind: 'group', displayName: group.name })),
    ...(directory?.users || []).map(user => ({ ...user, kind: 'user', displayName: user.username })),
    ...(directory?.licenses || []).map(license => ({ ...license, kind: 'license', displayName: license.name, role: license.type })),
  ]
  const openedEntry = allEntries.find(entry => `${entry.kind}:${entry.objectId}` === openedEntryKey)
  const openedGroup = openedEntry?.kind === 'group' ? openedEntry : null
  const entries = openedGroup
    ? openedGroup.members.map(member => {
      const user = directory?.users.find(candidate => candidate.objectId === member.objectId) || {
        ...member, email: '', groups: [openedGroup.name], license: null,
      }
      return { ...user, kind: 'user', displayName: user.username }
    }).filter(entry => {
      const searchable = [entry.username, entry.loginName, entry.email, entry.role, ...entry.groups]
      return searchable.some(value => String(value || '').toLowerCase().includes(query.trim().toLowerCase()))
    })
    : allEntries.filter(entry => view === 'all' || entry.kind === ({ groups: 'group', users: 'user', licenses: 'license' })[view])
      .filter(entry => {
      const searchable = entry.kind === 'group'
        ? [entry.name, entry.role, entry.owner, ...entry.members.map(member => member.username)]
        : entry.kind === 'license'
          ? [entry.name, entry.type, entry.authorizationUrl, entry.duration, entry.expiration]
          : [entry.username, entry.loginName, entry.email, entry.role, ...entry.groups]
      return searchable.some(value => String(value || '').toLowerCase().includes(query.trim().toLowerCase()))
      }).sort((first, second) => first.displayName.localeCompare(second.displayName, undefined, { sensitivity: 'base' }))
  const selected = entries.find(entry => `${entry.kind}:${entry.objectId}` === selection) || entries[0] || null

  function chooseView(nextView) {
    setView(nextView)
    setSelection(null)
    setOpenedEntryKey(null)
  }

  const label = openedGroup ? `Users in ${openedGroup.name}` : view === 'all' ? 'Users, groups & licenses' : view === 'groups' ? 'Groups' : view === 'users' ? 'Users' : 'Licenses'
  const categoryCrumb = openedEntry ? ({ group: 'Groups', user: 'Users', license: 'Licenses' })[openedEntry.kind] : view === 'all' ? null : label

  function openEntry(entry) {
    const key = `${entry.kind}:${entry.objectId}`
    setView(({ group: 'groups', user: 'users', license: 'licenses' })[entry.kind])
    setSelection(null)
    setOpenedEntryKey(key)
  }

  function showContextMenu(event, entry) {
    event.preventDefault()
    const menuWidth = 244
    const menuHeight = entry.kind === 'license' ? 250 : 190
    const submenuSide = window.innerWidth - event.clientX < 470 ? 'left' : 'right'
    setSelection(`${entry.kind}:${entry.objectId}`)
    setLicenseSubmenuOpen(false)
    setLicenseKeySubmenuOpen(false)
    setContextMenu({ entry, x: Math.max(8, Math.min(event.clientX, window.innerWidth - menuWidth - 8)),
      y: Math.max(8, Math.min(event.clientY, window.innerHeight - menuHeight - 8)), submenuSide })
  }

  function runContextAction(action, entry) {
    setContextMenu(null)
    setLicenseSubmenuOpen(false)
    setLicenseKeySubmenuOpen(false)
    setActionError('')
    if (action === 'edit') {
      const definition = createEditDefinition(entry, directory?.licenses || [], directory?.types || {})
      setActionDialog({ type: 'edit', entry, ...definition })
    } else if (action === 'delete') {
      setActionDialog({ type: 'delete', title: `Delete ${entry.kind === 'user' ? 'User' : entry.kind === 'group' ? 'Group' : 'License'}`, entry })
    } else if (action === 'view-membership') {
      setActionDialog({ type: 'list', title: 'View Group Membership', entry,
        description: `Groups that ${entry.displayName} belongs to.`,
        items: entry.groups.map(group => ({ primary: group, secondary: 'Group' })),
        emptyMessage: 'This user is not a member of any groups.' })
    } else if (action === 'edit-users') {
      setActionDialog({ type: 'members', title: 'Edit Users', entry, resource: groupsApi,
        itemType: 'user', fieldName: 'userSet', items: directory?.users || [], fields: [{ name: 'userSet' }],
        values: { userSet: (entry.members || []).map(member => member.objectId) } })
    } else if (action === 'view-allocated-license') {
      const allocations = entry.kind === 'user' ? [entry.license].filter(Boolean) : entry.licenses || []
      setActionDialog({ type: 'list', title: 'View Allocated License', entry,
        description: `Licenses allocated to ${entry.displayName}.`,
        items: allocations.map(license => ({ id: license.objectId, primary: license.name, secondary: license.expired ? 'Expired' : 'Active' })),
        emptyMessage: 'No licenses are allocated.' })
    } else if (action === 'allocate-license') {
      const licenses = directory?.licenses || []
      setActionDialog({ type: 'edit', entry, resource: usersApi, title: 'Allocate License',
        fields: [{ name: 'licenseId', label: 'License', type: 'select', placeholder: 'Select license', options: licenses.map(licenseOption) }],
        values: { licenseId: entry.license?.objectId || '' } })
    } else if (action === 'consolidate-license') {
      const licenses = directory?.licenses || []
      setActionDialog({ type: 'consolidate', entry, resource: groupsApi, title: 'Consolidate License',
        itemType: 'license', fieldName: 'licenseSet', items: licenses, fields: [{ name: 'licenseSet' }],
        values: { licenseSet: (entry.licenses || []).map(license => license.objectId) } })
    } else if (action === 'view-counters') {
      const users = entry.allocatedUsers || []
      const groups = entry.allocatedGroups || []
      setActionDialog({ type: 'list', title: 'View Counters', entry,
        description: `${users.length} user allocation${users.length === 1 ? '' : 's'} and ${groups.length} group allocation${groups.length === 1 ? '' : 's'}.`,
        items: [...users.map(name => ({ primary: name, secondary: 'User' })), ...groups.map(name => ({ primary: name, secondary: 'Group' }))],
        emptyMessage: 'No users or groups are allocated this license.' })
    }
  }

  async function importLicenseKey(entry) {
    if (!window.electronAPI?.importLicenseKey) {
      setActionDialog({ type: 'notice', title: 'Add License Key', entry,
        message: 'License file import is available in the Windows desktop application.' })
      return
    }
    setActionBusy(true)
    try {
      const result = await window.electronAPI.importLicenseKey(entry.objectId)
      if (result == null) return
      await onRefresh()
      setActionDialog({ type: 'notice', title: 'License Key Added', entry,
        message: result.authorizationIncomplete
          ? 'The key from the selected license file was saved. Its authorization URL still contains the <client_secret> placeholder, so use Get License Certificate and enter the client secret to enable synchronization.'
          : 'The key from the selected license file was saved to this license record.' })
    } catch (failure) {
      setActionDialog({ type: 'notice', title: 'License Key Import Failed', entry, message: failure.message })
    } finally {
      setActionBusy(false)
    }
  }

  function openCertificateDialog(entry) {
    setContextMenu(null)
    setLicenseKeySubmenuOpen(false)
    setActionError('')
    setActionDialog({ type: 'certificate', title: 'Get License Certificate', entry,
      values: { authorizationUrl: entry.authorizationUrl || '', clientSecret: '', certificateJson: '', fetchedAuthorizationUrl: '' } })
  }

  async function saveFetchedCertificate() {
    if (!actionDialog || actionDialog.type !== 'certificate' || actionBusy) return
    setActionBusy(true)
    setActionError('')
    try {
      if (!window.electronAPI?.saveLicenseCertificate) {
        throw new Error('Certificate retrieval is available in the Windows desktop application.')
      }
      await window.electronAPI.saveLicenseCertificate({ objectId: actionDialog.entry.objectId,
        certificateJson: actionDialog.values.certificateJson,
        authorizationUrl: actionDialog.values.fetchedAuthorizationUrl })
      await onRefresh()
      setActionDialog({ type: 'notice', title: 'Certificate Saved', entry: actionDialog.entry,
        message: 'The fetched certificate was saved to this license.' })
    } catch (failure) {
      setActionError(failure.response?.data?.error || failure.message || 'Unable to save the certificate.')
    } finally {
      setActionBusy(false)
    }
  }

  async function syncLicenses(entry) {
    setContextMenu(null)
    setLicenseKeySubmenuOpen(false)
    setNewMenu(null)
    if (actionBusy) return
    const title = entry ? 'Sync with Licensing Service' : 'Sync All Licenses'
    const dialogEntry = entry || { kind: 'license', displayName: 'All licenses' }
    if (!api.syncLicense) {
      setActionDialog({ type: 'notice', title, entry: dialogEntry, message: 'License synchronization is not available.' })
      return
    }
    setActionBusy(true)
    setActionDialog({ type: 'notice', title, entry: dialogEntry, message: 'Contacting the Licensing Service…' })
    try {
      const response = await api.syncLicense(entry ? entry.objectId : null)
      const results = Array.isArray(response) ? response : [response].filter(Boolean)
      const names = new Map((directory?.licenses || []).map(license => [license.objectId, license.name]))
      await onRefresh()
      setActionDialog({ type: 'list', title, entry: dialogEntry,
        description: entry ? `Licensing Service result for ${entry.displayName}.`
          : `${results.length} license${results.length === 1 ? '' : 's'} with an authorization URL ${results.length === 1 ? 'was' : 'were'} checked.`,
        items: results.map((result, index) => ({ id: result?.objectId || String(index),
          primary: result?.license?.licenseName || names.get(result?.objectId) || result?.objectId || 'License',
          detail: result?.message || '', secondary: String(result?.status || 'UNKNOWN'),
          tone: ({ VALID: 'success', EXPIRED: 'error', REVOKED: 'error', UNREACHABLE: 'warning', SKIPPED: 'muted' })[result?.status] })),
        emptyMessage: 'No licenses have an authorization URL to synchronize.' })
    } catch (failure) {
      setActionDialog({ type: 'notice', title: 'License Sync Failed', entry: dialogEntry,
        message: failure.response?.data?.error || failure.message || 'Unable to synchronize licenses.' })
    } finally {
      setActionBusy(false)
    }
  }

  function openNewDialog(kind) {
    setNewMenu(null)
    setContextMenu(null)
    setActionError('')
    setActionDialog({ type: 'create', entry: { kind }, ...createNewDefinition(kind, directory, session) })
  }

  function updateActionValue(name, value) {
    setActionDialog(previous => {
      if (!previous) return previous
      const values = { ...previous.values, [name]: value }
      if (previous.type === 'certificate' && (name === 'authorizationUrl' || name === 'clientSecret')) {
        values.certificateJson = ''
        values.fetchedAuthorizationUrl = ''
      } else if (previous.entry.kind === 'license' && name === 'licenseDuration') {
        const days = Number(value)
        if (value !== '' && Number.isSafeInteger(days) && days > 0) {
          values.licenseExpiration = addDaysToDateInput(localDateInputValue(), days)
        }
      } else if (previous.entry.kind === 'license' && name === 'licenseExpiration') {
        const days = daysFromToday(value)
        values.licenseDuration = days > 0 ? String(days) : ''
      }
      return { ...previous, values }
    })
  }

  async function submitAction(event) {
    event.preventDefault()
    if (!actionDialog || actionBusy) return
    setActionBusy(true)
    setActionError('')
    try {
      if (actionDialog.type === 'certificate') {
        if (!window.electronAPI?.getLicenseCertificate) {
          throw new Error('Certificate retrieval is available in the Windows desktop application.')
        }
        const result = await window.electronAPI.getLicenseCertificate({ authorizationUrl: actionDialog.values.authorizationUrl,
          clientSecret: isIncompleteAuthorizationUrl(actionDialog.values.authorizationUrl) ? actionDialog.values.clientSecret : undefined })
        setActionDialog(previous => ({ ...previous, values: { ...previous.values,
          certificateJson: result.certificateJson, fetchedAuthorizationUrl: result.authorizationUrl } }))
        return
      }
      const resource = actionDialog.resource
      if (actionDialog.type === 'create') {
        const values = Object.fromEntries(actionDialog.fields
          .filter(field => field.type === 'checkbox' || String(actionDialog.values[field.name] ?? '').trim())
          .map(field => [field.name, field.type === 'checkbox' ? Boolean(actionDialog.values[field.name])
            : String(actionDialog.values[field.name]).trim()]))
        if (actionDialog.entry.kind === 'user') values.password = actionDialog.values.password
        if (actionDialog.entry.kind === 'license') {
          values.licenseDuration = Number(values.licenseDuration)
          values.licenseExpiration = expirationValueFromDateInput(values.licenseExpiration)
        }
        const created = await resource.create(values)
        await onRefresh()
        if (created?.data?.objectId) setSelection(`${actionDialog.entry.kind}:${created.data.objectId}`)
        setActionDialog(null)
        return
      }
      if (actionDialog.type === 'edit' || actionDialog.type === 'consolidate' || actionDialog.type === 'members') {
        const values = Object.fromEntries(actionDialog.fields
          .filter(field => !field.optional || String(actionDialog.values[field.name] ?? '').trim())
          .map(field => [field.name, actionDialog.values[field.name]]))
        if (actionDialog.entry.kind === 'license' && Object.hasOwn(values, 'licenseDuration')) {
          values.licenseDuration = Number(values.licenseDuration)
          values.licenseExpiration = expirationValueFromDateInput(values.licenseExpiration)
        }
        await resource.update(actionDialog.entry.objectId, values)
      } else if (actionDialog.type === 'delete') {
        const apiResource = { user: usersApi, group: groupsApi, license: licensesApi }[actionDialog.entry.kind]
        await apiResource.delete(actionDialog.entry.objectId)
      } else return
      await onRefresh()
      setActionDialog(null)
    } catch (failure) {
      setActionError(failure.response?.data?.error || failure.message || 'Unable to complete the request.')
    } finally {
      setActionBusy(false)
    }
  }

  function navigateBreadcrumb(index) {
    if (index === 0) {
      chooseView('all')
    } else if (index === 1 && categoryCrumb) {
      chooseView(categoryCrumb.toLowerCase())
    }
  }

  return (
    <div className="explorer-shell">
      <header className="explorer-topbar">
        <div className="explorer-brand">
          <img src={queryGridLogo} alt="" />
          <span>QueryGrid</span>
          <span className="brand-product">Admin Server</span>
        </div>
        <div className="topbar-spacer" />
        <span className="account-label"><span className="account-avatar">{session.username?.slice(0, 1).toUpperCase()}</span>{session.username}</span>
        <button className="toolbar-button" onClick={onOpenConsole} title="Admin Console" aria-label="Open Admin Console"><SquareTerminal size={18} /></button>
        <button className="toolbar-button" onClick={onSignOut} title="Sign out" aria-label="Sign out"><LogOut size={17} /></button>
      </header>

      <div className="explorer-addressbar">
        <nav className="address-path" aria-label="Breadcrumb">
          <button className="breadcrumb-home" aria-label="Home" title="Home" onClick={() => navigateBreadcrumb(0)}><Home size={16} /></button>
          {categoryCrumb && <><span className="path-separator">›</span><button className="breadcrumb-link" onClick={() => navigateBreadcrumb(1)}>{categoryCrumb}</button></>}
          {openedEntry && <><span className="path-separator">›</span><span className="breadcrumb-current">{openedEntry.displayName || '(unnamed)'}</span></>}
        </nav>
        <label className="explorer-search"><Search size={16} /><input aria-label="Search users and groups" value={query} onChange={event => setQuery(event.target.value)} placeholder={`Search ${label.toLowerCase()}`} /><kbd>⌘ F</kbd></label>
      </div>

      <div className="explorer-workspace">
        <aside className="explorer-sidebar" aria-label="Directory navigation">
          <p className="sidebar-heading">DOCBASE</p>
          <div className="docbase-entry"><Server size={16} /><span>{session.repository}</span><span className="connection-indicator" title="Connected" /></div>
          <p className="sidebar-heading sidebar-heading-section">DIRECTORY</p>
          <nav className="directory-nav">
            <button className={view === 'all' ? 'nav-item selected' : 'nav-item'} onClick={() => chooseView('all')}><Home size={17} /><span>All items</span><span className="nav-count">{(directory?.groups.length || 0) + (directory?.users.length || 0) + (directory?.licenses.length || 0)}</span></button>
            <button className={view === 'groups' ? 'nav-item selected' : 'nav-item'} onClick={() => chooseView('groups')}><Folder size={17} /><span>Groups</span><span className="nav-count">{directory?.groups.length || 0}</span></button>
            <button className={view === 'users' ? 'nav-item selected' : 'nav-item'} onClick={() => chooseView('users')}><UsersRound size={17} /><span>Users</span><span className="nav-count">{directory?.users.length || 0}</span></button>
            <button className={view === 'licenses' ? 'nav-item selected' : 'nav-item'} onClick={() => chooseView('licenses')}><KeyRound size={17} /><span>Licenses</span><span className="nav-count">{directory?.licenses.length || 0}</span></button>
          </nav>
          <div className="sidebar-footer"><span className="connection-indicator" /> Connected to {session.repository}</div>
        </aside>

        <section className="directory-content" aria-label={label}>
          <div className="directory-toolbar">
            <div><h1>{label}</h1><p>{entries.length} {entries.length === 1 ? 'item' : 'items'}</p></div>
            <div className="directory-toolbar-actions">
              {view === 'licenses' && !openedEntry && <button className="toolbar-button" onClick={() => void syncLicenses(null)} disabled={loading || actionBusy} title="Sync all licenses with the Licensing Service" aria-label="Sync all licenses"><RotateCw size={17} className={actionBusy ? 'spin' : ''} /></button>}
              {!openedEntry && <button className="toolbar-button" disabled={loading || !directory}
                onClick={event => {
                  if (view !== 'all') { openNewDialog(({ groups: 'group', users: 'user', licenses: 'license' })[view]); return }
                  const bounds = event.currentTarget.getBoundingClientRect()
                  setNewMenu({ x: Math.max(8, Math.min(bounds.right - 244, window.innerWidth - 252)), y: bounds.bottom + 4 })
                }}
                title={view === 'all' ? 'New user, group, or license' : `New ${({ groups: 'Group', users: 'User', licenses: 'License' })[view]}`}
                aria-label={view === 'all' ? 'New item' : `New ${({ groups: 'group', users: 'user', licenses: 'license' })[view]}`}
                aria-haspopup={view === 'all' ? 'menu' : undefined}><Plus size={18} /></button>}
              <button className="toolbar-button" onClick={onRefresh} disabled={loading} title="Refresh directory" aria-label="Refresh directory"><RefreshCw size={17} className={loading ? 'spin' : ''} /></button>
            </div>
          </div>
          {error && <div className="directory-error" role="alert"><CircleAlert size={16} /><span>{error}</span><button onClick={onRefresh}>Retry</button></div>}
          <div className="directory-columns"><span>Name</span><span>Type</span><span>Role</span><span>Status</span></div>
          <div className="directory-list" role="listbox" aria-label={`${label} list`}>
            {loading && !directory ? <div className="directory-empty"><LoaderCircle size={20} className="spin" /> Loading directory…</div>
              : entries.length === 0 ? <div className="directory-empty">{query ? 'No matching items.' : openedGroup ? 'No Users added' : view === 'all' ? 'No users, groups, or licenses found in this docbase.' : `No ${view} found in this docbase.`}</div>
                : entries.map(entry => {
                  const key = `${entry.kind}:${entry.objectId}`
                  const isSelected = (selection ? key === selection : key === `${entries[0].kind}:${entries[0].objectId}`)
                  return <button key={key} className={isSelected ? 'directory-row selected' : 'directory-row'} role="option" aria-selected={isSelected} onClick={() => setSelection(key)} onContextMenu={event => showContextMenu(event, entry)} onDoubleClick={entry.kind === 'group' ? () => openEntry(entry) : undefined} title={entry.kind === 'group' ? 'Double-click to open; right-click for options' : 'Right-click for options'}>
                    <span className="item-name"><span className={`item-icon ${entry.kind}-icon`}>{entry.kind === 'group' ? <FolderOpen size={19} /> : entry.kind === 'license' ? <KeyRound size={19} /> : <UserRound size={19} />}</span><span className="name-copy"><strong>{entry.displayName || '(unnamed)'}</strong><small>{entry.kind === 'group' ? `${entry.members.length} members` : entry.kind === 'license' ? (entry.keyStored ? 'Key stored' : 'No key stored') : entry.email}</small></span></span>
                    <span className="table-cell type-cell">{entry.kind === 'group' ? 'Group' : entry.kind === 'license' ? 'License' : 'User'}</span>
                    <span className="table-cell role-cell">{entry.role || '—'}</span>
                    <span className="table-cell status-cell"><i className={entry.kind === 'group' ? (entry.locked ? 'status-dot locked' : 'status-dot active') : entry.kind === 'license' ? (entry.expired ? 'status-dot inactive' : 'status-dot active') : (entry.active ? 'status-dot active' : 'status-dot inactive')} />{entry.kind === 'group' ? (entry.locked ? 'Locked' : 'Available') : entry.kind === 'license' ? (entry.expired ? 'Expired' : 'Active') : (entry.active ? 'Active' : 'Inactive')}</span>
                  </button>
                })}
          </div>
          <div className="directory-statusbar"><span>{entries.length} {entries.length === 1 ? 'item' : 'items'}</span></div>
        </section>

        <aside className="details-pane" aria-label="Selected item details">
          {selected ? <>
            <div className={`detail-hero ${selected.kind}`}>
              {selected.kind === 'group' ? <FolderOpen size={30} /> : selected.kind === 'license' ? <KeyRound size={30} /> : <UserRound size={30} />}
              <strong>{selected.displayName || '(unnamed)'}</strong>
              <span>{selected.kind === 'group' ? 'Group' : selected.kind === 'license' ? 'License' : 'User'}</span>
            </div>
            <div className="detail-section"><h2>Details</h2>
              {selected.kind === 'group' ? <>
                <Detail label="Group role" value={selected.role || '—'} />
                <Detail label="Owner" value={selected.owner || '—'} />
                <Detail label="Members" value={String(selected.members.length)} />
                <Detail label="Allocated licenses" value={String(selected.licenses?.length || 0)} />
                <Detail label="Status" value={selected.locked ? 'Locked' : 'Available'} />
                <div className="detail-members"><span>MEMBERS</span>{selected.members.length ? selected.members.map(member => <div key={member.objectId}><UserRound size={15} /><span>{member.username}</span></div>) : <p>No users present.</p>}</div>
                <div className="detail-members"><span>LICENSES</span>{selected.licenses?.length ? selected.licenses.map(license => <div key={license.objectId}><KeyRound size={15} /><span>{license.name}</span></div>) : <p>No licenses allocated.</p>}</div>
              </> : selected.kind === 'license' ? <>
                <Detail label="Type" value={selected.type || '—'} icon={<KeyRound size={14} />} />
                <Detail label="License key" value={selected.keyStored ? 'Stored (hidden)' : 'Not set'} />
                <Detail label="Duration" value={selected.duration == null ? '—' : `${selected.duration} day${selected.duration === 1 ? '' : 's'}`} />
                <Detail label="Expiration" value={selected.expiration || '—'} />
                <Detail label="Created" value={selected.createdAt || '—'} />
                <Detail label="Status" value={selected.expired ? 'Expired' : 'Active'} />
                <Detail label="Allocated users" value={String(selected.allocatedUsers?.length || 0)} />
                <Detail label="Allocated groups" value={String(selected.allocatedGroups?.length || 0)} />
                <Detail label="Service License ID" value={selected.externalLicenseId || '—'} />
                <Detail label="Max Counters" value={selected.maxCounters == null ? '—' : String(selected.maxCounters)} />
                <Detail label="Authorization URL" value={maskAuthorizationUrl(selected.authorizationUrl) || '—'} />
              </> : <>
                <Detail label="Login name" value={selected.loginName || '—'} />
                <Detail label="Email" value={selected.email || '—'} icon={<Mail size={14} />} />
                <Detail label="Role" value={selected.role || '—'} icon={<Shield size={14} />} />
                <Detail label="Status" value={selected.active ? 'Active' : 'Inactive'} />
                <Detail label="License" value={selected.license?.name || 'Not assigned'} icon={<KeyRound size={14} />} />
                <div className="detail-members"><span>GROUPS</span>{selected.groups.length ? selected.groups.map(group => <div key={group}><Folder size={15} /><span>{group}</span></div>) : <p>No groups</p>}</div>
              </>}
              <div className="detail-id"><span>OBJECT ID</span><code>{selected.objectId}</code></div>
            </div>
          </> : <div className="details-empty"><UsersRound size={25} /><span>Select an item to view its details</span></div>}
        </aside>
      </div>
      {contextMenu && <div className="directory-context-layer" onMouseDown={() => setContextMenu(null)}>
        <div ref={contextMenuRef} className="directory-context-menu" role="menu" aria-label={`${contextMenu.entry.kind} options`}
          style={{ left: contextMenu.x, top: contextMenu.y }} onMouseDown={event => event.stopPropagation()}
          onContextMenu={event => event.preventDefault()} onKeyDown={event => { if (event.key === 'Escape') setContextMenu(null) }}>
          <button role="menuitem" onClick={() => runContextAction('edit', contextMenu.entry)}><Pencil size={15} /><span>Edit Properties</span></button>
          {contextMenu.entry.kind === 'user' && <button role="menuitem" onClick={() => runContextAction('view-membership', contextMenu.entry)}><UsersRound size={15} /><span>View Group Membership</span></button>}
          {contextMenu.entry.kind === 'group' && <button role="menuitem" onClick={() => runContextAction('edit-users', contextMenu.entry)}><UsersRound size={15} /><span>Edit Users</span></button>}
          {contextMenu.entry.kind !== 'license' && <div className="directory-context-parent" onMouseEnter={() => setLicenseSubmenuOpen(true)} onMouseLeave={() => setLicenseSubmenuOpen(false)}>
            <button role="menuitem" aria-haspopup="menu" aria-expanded={licenseSubmenuOpen} onClick={() => setLicenseSubmenuOpen(open => !open)}><KeyRound size={15} /><span>License</span><ChevronRight size={14} /></button>
            {licenseSubmenuOpen && <div className={`directory-context-menu directory-context-submenu ${contextMenu.submenuSide}`} role="menu" aria-label="License options">
              {contextMenu.entry.kind === 'user' ? <>
                <button role="menuitem" onClick={() => runContextAction('allocate-license', contextMenu.entry)}><KeyRound size={15} /><span>Allocate License</span></button>
                <button role="menuitem" onClick={() => runContextAction('view-allocated-license', contextMenu.entry)}><FolderOpen size={15} /><span>View Allocated License</span></button>
              </> : <>
                <button role="menuitem" onClick={() => runContextAction('consolidate-license', contextMenu.entry)}><KeyRound size={15} /><span>Consolidate License</span></button>
                <button role="menuitem" onClick={() => runContextAction('view-allocated-license', contextMenu.entry)}><FolderOpen size={15} /><span>View Allocated License</span></button>
              </>}
            </div>}
          </div>}
          {contextMenu.entry.kind === 'license' && <>
            <button role="menuitem" onClick={() => runContextAction('view-counters', contextMenu.entry)}><Gauge size={15} /><span>View Counters</span></button>
            <div className="directory-context-parent" onMouseEnter={() => setLicenseKeySubmenuOpen(true)} onMouseLeave={() => setLicenseKeySubmenuOpen(false)}>
              <button role="menuitem" aria-haspopup="menu" aria-expanded={licenseKeySubmenuOpen} onClick={() => setLicenseKeySubmenuOpen(open => !open)}><KeyRound size={15} /><span>Update License</span><ChevronRight size={14} /></button>
              {licenseKeySubmenuOpen && <div className={`directory-context-menu directory-context-submenu ${contextMenu.submenuSide}`} role="menu" aria-label="Update license options">
                <button role="menuitem" onClick={() => openCertificateDialog(contextMenu.entry)}><Shield size={15} /><span>Get License Certificate</span></button>
                <button role="menuitem" onClick={() => { const entry = contextMenu.entry; setContextMenu(null); setLicenseKeySubmenuOpen(false); void importLicenseKey(entry) }}><KeyRound size={15} /><span>Import License File</span></button>
              </div>}
            </div>
            <button role="menuitem" onClick={() => void syncLicenses(contextMenu.entry)} disabled={actionBusy}><RotateCw size={15} /><span>Sync with Licensing Service</span></button>
          </>}
          <div className="directory-context-separator" />
          <button role="menuitem" className="directory-context-delete" onClick={() => runContextAction('delete', contextMenu.entry)}><Trash2 size={15} /><span>Delete</span></button>
        </div>
      </div>}
      {newMenu && <div className="directory-context-layer" onMouseDown={() => setNewMenu(null)}>
        <div className="directory-context-menu" role="menu" aria-label="New item" style={{ left: newMenu.x, top: newMenu.y }}
          onMouseDown={event => event.stopPropagation()} onContextMenu={event => event.preventDefault()}
          onKeyDown={event => { if (event.key === 'Escape') setNewMenu(null) }}>
          <button role="menuitem" autoFocus onClick={() => openNewDialog('user')}><UserRound size={15} /><span>New User</span></button>
          <button role="menuitem" onClick={() => openNewDialog('group')}><Folder size={15} /><span>New Group</span></button>
          <button role="menuitem" onClick={() => openNewDialog('license')}><KeyRound size={15} /><span>New License</span></button>
        </div>
      </div>}
      {actionDialog && <DirectoryActionDialog dialog={actionDialog} busy={actionBusy} error={actionError}
        onClose={() => { if (!actionBusy) { setActionDialog(null); setActionError('') } }}
        onSubmit={submitAction}
        onSaveCertificate={saveFetchedCertificate}
        onValueChange={updateActionValue} />}
    </div>
  )
}

function Detail({ label, value, icon }) {
  return <div className="detail-row"><span>{icon}{label}</span><strong>{value}</strong></div>
}

export function App() {
  const [docbases, setDocbases] = useState([])
  const [docbase, setDocbase] = useState('')
  const [loading, setLoading] = useState(true)
  const [restoringSession, setRestoringSession] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [connected, setConnected] = useState(null)
  const [directory, setDirectory] = useState(null)
  const [directoryLoading, setDirectoryLoading] = useState(false)
  const [directoryError, setDirectoryError] = useState('')
  const [dialogMode, setDialogMode] = useState(null)
  const [consoleOpen, setConsoleOpen] = useState(false)
  const pending = useRef(false)
  const cancelCloseButton = useRef(null)
  const confirmDialogButton = useRef(null)
  const selected = docbases.find(item => item.name === docbase)
  const installationUnavailable = selected?.installation?.trim().toLowerCase() === 'not installed'

  useEffect(() => {
    let cancelled = false
    async function restoreSession() {
      const [docbasesResult, sessionResult] = await Promise.allSettled([
        api.getDocbases(),
        api.checkSession(),
      ])
      if (cancelled) return

      const availableDocbases = docbasesResult.status === 'fulfilled' ? docbasesResult.value : []
      if (docbasesResult.status === 'fulfilled') setDocbases(availableDocbases)
      else setError(docbasesResult.reason.message)
      setDocbase(availableDocbases[0]?.name || '')

      if (sessionResult.status === 'fulfilled' && sessionResult.value?.authenticated === true) {
        setConnected(sessionResult.value)
        setDocbase(sessionResult.value.repository)
        setDirectoryLoading(true)
      }

      setLoading(false)
      setRestoringSession(false)
    }
    void restoreSession()
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    const unsubscribe = window.electronAPI?.onCloseRequested(() => setDialogMode('quit'))
    return unsubscribe
  }, [])

  useEffect(() => {
    if (!connected) return undefined
    let cancelled = false
    api.getDirectory().then(result => {
      if (!cancelled) setDirectory(result)
    }).catch(failure => {
      if (cancelled) return
      if (failure.code === 'SESSION_EXPIRED') setDialogMode('expired')
      else setDirectoryError(failure.message)
    }).finally(() => {
      if (!cancelled) setDirectoryLoading(false)
    })
    return () => { cancelled = true }
  }, [connected])

  useEffect(() => {
    if (!dialogMode) return undefined
    if (dialogMode === 'expired') confirmDialogButton.current?.focus()
    else cancelCloseButton.current?.focus()
    function handleEscape(event) {
      if (event.key === 'Escape') {
        event.preventDefault()
        if (dialogMode === 'quit') {
          setDialogMode(null)
          void window.electronAPI?.confirmClose(false)
        } else if (dialogMode === 'logout') {
          setDialogMode(null)
        }
      }
    }
    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [dialogMode])

  useEffect(() => {
    if (!connected) return undefined
    const idleLimit = 30 * 60 * 1000
    const sessionCheckInterval = 5 * 60 * 1000
    let lastSessionCheck = Date.now()
    let checkingSession = false
    let idleTimer

    function resetIdleTimer() {
      clearTimeout(idleTimer)
      idleTimer = setTimeout(() => setDialogMode('expired'), idleLimit)
      if (checkingSession || Date.now() - lastSessionCheck < sessionCheckInterval) return
      lastSessionCheck = Date.now()
      checkingSession = true
      api.checkSession().catch(failure => {
        if (failure.code === 'SESSION_EXPIRED') setDialogMode('expired')
      }).finally(() => { checkingSession = false })
    }

    idleTimer = setTimeout(() => setDialogMode('expired'), idleLimit)
    const activityEvents = ['pointerdown', 'keydown', 'wheel', 'touchstart']
    for (const eventName of activityEvents) window.addEventListener(eventName, resetIdleTimer, { passive: true })
    return () => {
      clearTimeout(idleTimer)
      for (const eventName of activityEvents) window.removeEventListener(eventName, resetIdleTimer)
    }
  }, [connected])

  async function refresh() {
    if (pending.current || loading) return
    setLoading(true)
    setError('')
    try {
      const items = await api.getDocbases()
      setDocbases(items)
      setDocbase(previous => items.some(item => item.name === previous) ? previous : items[0]?.name || '')
    } catch (failure) { setError(failure.message) }
    finally { setLoading(false) }
  }

  async function signIn(event) {
    event.preventDefault()
    if (pending.current || loading || !selected || installationUnavailable) return
    pending.current = true
    setSubmitting(true)
    setError('')
    try {
      const session = await api.login({ docbase, username, password })
      setPassword('')
      setVisible(false)
      setDirectory(null)
      setDirectoryError('')
      setDirectoryLoading(true)
      setConnected(session)
    } catch (failure) { setError(failure.message) }
    finally { pending.current = false; setSubmitting(false) }
  }

  async function signOut() {
    if (pending.current) return
    pending.current = true
    setSubmitting(true)
    setError('')
    try { await api.logout() }
    catch (failure) {
      if (failure.code === 'SESSION_EXPIRED') setDialogMode('expired')
      else setDirectoryError(failure.message)
    }
    finally {
      setConnected(null)
      setDirectory(null)
      setDirectoryError('')
      setDirectoryLoading(false)
      setConsoleOpen(false)
      pending.current = false
      setSubmitting(false)
    }
  }

  async function refreshDirectory() {
    if (directoryLoading) return
    setDirectoryLoading(true)
    setDirectoryError('')
    try { setDirectory(await api.getDirectory()) }
    catch (failure) {
      if (failure.code === 'SESSION_EXPIRED') setDialogMode('expired')
      else setDirectoryError(failure.message)
    }
    finally { setDirectoryLoading(false) }
  }

  function cancelDialog() {
    const currentDialog = dialogMode
    setDialogMode(null)
    if (currentDialog === 'quit') void window.electronAPI?.confirmClose(false)
  }

  async function confirmDialog() {
    const currentDialog = dialogMode
    setDialogMode(null)
    if (currentDialog === 'quit') {
      await window.electronAPI?.confirmClose(true)
    } else if (currentDialog === 'logout') {
      await signOut()
    } else if (currentDialog === 'expired') {
      void api.logout().catch(() => {})
      setError('')
      setConsoleOpen(false)
      setConnected(null)
      setDirectory(null)
      setDirectoryError('')
      setDirectoryLoading(false)
    }
  }

  if (restoringSession) return <main className="session-restore" role="status" aria-live="polite">
    <div><img src={queryGridLogo} alt="" /><span>Restoring session...</span><LoaderCircle size={18} className="spin" /></div>
  </main>

  return (
    <main className={connected ? 'home-root' : 'login-shell'}>
      {connected ? <ExplorerHome session={connected} directory={directory} loading={directoryLoading}
        error={directoryError} onRefresh={refreshDirectory} onSignOut={() => setDialogMode('logout')}
        onOpenConsole={() => setConsoleOpen(true)} /> : <>
        <section className="brand-panel" aria-label="QueryGrid Admin Server">
          <div className="brand-lockup">
            <img className="brand-logo" src={queryGridLogo} alt="" />
            <span className="brand-wordmark">QueryGrid</span>
          </div>
        </section>

        <section className="access-panel">
          <div className="form-area">
            <div className="form-heading"><p className="section-eyebrow">QUERYGRID ADMIN SERVER</p><h2>Sign in</h2></div>
            <form onSubmit={signIn}>
              <div className="field-label-row"><label htmlFor="docbase">Docbase</label><button className="icon-button refresh-button" type="button" onClick={refresh} disabled={loading || submitting} title="Refresh docbases" aria-label="Refresh docbases"><RefreshCw size={15} className={loading ? 'spin' : ''} /></button></div>
              <div className="field-wrap"><Server className="field-icon" size={18} /><select id="docbase" value={docbase} onChange={event => { setDocbase(event.target.value); setError('') }} disabled={loading || submitting || !docbases.length} required>
                {!docbases.length && <option value="">{loading ? 'Loading docbases...' : 'No docbases available'}</option>}
                {docbases.map(item => <option key={item.name} value={item.name}>{item.name}</option>)}
              </select><ChevronDown className="select-chevron" size={17} /></div>
              <div className="endpoint-row" aria-live="polite"><span className="endpoint-dot" /><span>REST endpoint</span><code>{selected?.baseUrl || 'Not configured'}</code></div>
              {installationUnavailable ? <p className="installation-note" role="status"><CircleAlert size={14} /> Admin Server is not installed in the selected docbase</p> : <>
                <label className="field-label" htmlFor="username">Username</label>
                <div className="field-wrap"><UserRound className="field-icon" size={18} /><input id="username" name="username" autoComplete="username" value={username} onChange={event => setUsername(event.target.value)} placeholder="Username" maxLength={255} disabled={submitting} required /></div>
                <label className="field-label" htmlFor="password">Password</label>
                <div className="field-wrap"><LockKeyhole className="field-icon" size={18} /><input id="password" name="password" autoComplete="current-password" type={visible ? 'text' : 'password'} value={password} onChange={event => setPassword(event.target.value)} placeholder="Password" maxLength={1024} disabled={submitting} required /><button className="icon-button password-toggle" type="button" onClick={() => setVisible(previous => !previous)} disabled={submitting} aria-label={visible ? 'Hide password' : 'Show password'} title={visible ? 'Hide password' : 'Show password'}>{visible ? <EyeOff size={18} /> : <Eye size={18} />}</button></div>
                {error && <div className="error-message" role="alert"><CircleAlert size={17} /><span>{error}</span></div>}
                <button className="primary-button" disabled={loading || submitting || !selected} type="submit"><span>{submitting ? 'Signing in...' : 'Sign in'}</span>{submitting ? <LoaderCircle size={19} className="spin" /> : <ArrowRight size={19} />}</button>
              </>}
            </form>
          </div>
        </section>
      </>}
      <footer className="app-version">v{packageInfo.version.replace(/\.0$/, '')}</footer>
      {consoleOpen && connected && <AdminConsoleDialog session={connected} onClose={() => setConsoleOpen(false)} onSessionExpired={() => { setConsoleOpen(false); setDialogMode('expired') }} />}
      {dialogMode && <div className="close-prompt-backdrop">
        <section className="close-prompt" role="alertdialog" aria-modal="true" aria-labelledby="close-prompt-title" aria-describedby="close-prompt-message">
          <h2 id="close-prompt-title">{dialogMode === 'quit' ? 'Exit Application?' : dialogMode === 'logout' ? 'Sign out?' : 'Session expired'}</h2>
          <p id="close-prompt-message">{dialogMode === 'quit'
            ? 'Are you sure you want to quit QueryGrid Admin Server?'
            : dialogMode === 'logout'
              ? `Are you sure you want to sign out of ${connected?.repository || 'this docbase'}?`
              : 'Your session expired after 30 minutes of inactivity. Sign in again to continue.'}</p>
          <div className="close-prompt-actions">
            {dialogMode !== 'expired' && <button ref={cancelCloseButton} className="close-prompt-no" type="button" onClick={cancelDialog}>{dialogMode === 'logout' ? 'Stay signed in' : 'No'}</button>}
            <button ref={confirmDialogButton} className="close-prompt-yes" type="button" onClick={confirmDialog}>{dialogMode === 'expired' ? 'Return to sign in' : dialogMode === 'logout' ? 'Sign out' : 'Yes'}</button>
          </div>
        </section>
      </div>}
    </main>
  )
}

createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>)