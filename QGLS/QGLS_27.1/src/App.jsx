import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import SignInScreen from './components/auth/SignInScreen.jsx';
import ToastContainer from './components/common/ToastContainer.jsx';
import ClientDetailsDrawer from './components/clients/ClientDetailsDrawer.jsx';
import IssueClientModal from './components/clients/IssueClientModal.jsx';
import OneTimeSecretModal from './components/clients/OneTimeSecretModal.jsx';
import ConfirmDialog from './components/dialogs/ConfirmDialog.jsx';
import SidebarNav from './components/layout/SidebarNav.jsx';
import TopHeader from './components/layout/TopHeader.jsx';
import PartitionDirectory from './components/partitions/PartitionDirectory.jsx';
import PartitionDetailPane from './components/partitions/PartitionDetailPane.jsx';
import PartitionFormModal from './components/partitions/PartitionFormModal.jsx';
import { addDays } from './components/common/StatusBadge.jsx';
import { qglsApi, downloadLicFile, getApiBase } from './services/qglsApi.js';
import { demoPartitions } from './services/demoData.js';

function addDateDays(date, days) {
  return addDays(date, Number(days));
}

function updatePartitionAllocation(partition) {
  const allocatedCounters = partition.clients.reduce((total, client) => total + client.allocatedCounters, 0);
  return {
    ...partition,
    allocatedCounters,
    availableCounters: Math.max(0, partition.totalCounters - allocatedCounters)
  };
}

function randomHex(byteCount) {
  return Array.from(crypto.getRandomValues(new Uint8Array(byteCount)), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function makeDemoKey(keySize) {
  return randomHex(Math.ceil(keySize / 2)).slice(0, keySize).toUpperCase();
}

export default function App() {
  const [auth, setAuth] = useState('');
  const [demoMode, setDemoMode] = useState(false);
  const [username, setUsername] = useState('');
  const [partitions, setPartitions] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [partitionForm, setPartitionForm] = useState(null);
  const [issueOpen, setIssueOpen] = useState(false);
  const [selectedClient, setSelectedClient] = useState(null);
  const [oneTime, setOneTime] = useState(null);
  const [confirmation, setConfirmation] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [apiConfigured, setApiConfigured] = useState(false);
  const [docbases, setDocbases] = useState([]);
  const [selectedDocbase, setSelectedDocbase] = useState('');
  const [configurationError, setConfigurationError] = useState('');
  const [appCloseRequested, setAppCloseRequested] = useState(false);
  const [detailPaneWidth, setDetailPaneWidth] = useState(540);
  const [resizing, setResizing] = useState(false);
  const workspacePanesRef = useRef(null);

  const selectedPartition = useMemo(
    () => partitions.find((partition) => partition.id === selectedId) || null,
    [partitions, selectedId]
  );

  const dismissToast = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const toast = useCallback((title, message = '', type = 'success') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((current) => [...current, { id, title, message, type }]);
  }, []);

  const refreshPartitions = useCallback(async (credential = auth) => {
    if (demoMode) return;
    if (!credential) return;
    setLoading(true);
    setLoadError(null);
    try {
      const data = await qglsApi.listPartitions(credential);
      setPartitions(data || []);
      setSelectedId((current) => data?.some((partition) => partition.id === current) ? current : data?.[0]?.id || '');
    } catch (error) {
      setLoadError(error);
      if (error.status === 401) {
        setAuth('');
        setUsername('');
      }
    } finally {
      setLoading(false);
    }
  }, [auth, demoMode]);

  useEffect(() => {
    const removeCloseListener = window.electronAPI?.onCloseRequested?.(() => setAppCloseRequested(true));
    if (new URLSearchParams(window.location.search).get('preview') === '1') {
      enterDemo();
    }
    if (window.electronAPI?.getConfig) {
      window.electronAPI.getConfig()
        .then((config) => {
          setDocbases(config.docbases || []);
          setSelectedDocbase(config.selectedDocbase || config.docbases?.[0]?.name || '');
          setConfigurationError(config.configError || '');
          setApiConfigured(true);
        })
        .catch((error) => {
          setConfigurationError(`Unable to load QGLS docbase configuration: ${error.message}`);
          setApiConfigured(true);
        });
    } else {
      setDocbases([{ name: 'Local QGLS', apiBase: getApiBase() }]);
      setSelectedDocbase('Local QGLS');
      setApiConfigured(true);
    }
    return () => removeCloseListener?.();
  }, []);

  async function login(user, password, docbaseName) {
    if (window.electronAPI?.selectDocbase) {
      const selected = await window.electronAPI.selectDocbase(docbaseName);
      qglsApi.configureApiBase(selected.apiBase);
    } else {
      const selected = docbases.find((docbase) => docbase.name === docbaseName);
      if (!selected?.apiBase) throw new Error('The selected QGLS docbase has no API endpoint configured.');
      qglsApi.configureApiBase(selected.apiBase);
    }
    const result = await qglsApi.signIn(user, password);
    setUsername(user);
    setDemoMode(false);
    setPartitions(result.partitions || []);
    setSelectedId(result.partitions?.[0]?.id || '');
    setLoadError(null);
    setAuth(result.auth);
    toast('Signed in', `Authenticated as ${user}.`);
  }

  function enterDemo() {
    setAuth('');
    setDemoMode(true);
    setUsername('sysadmin');
    setPartitions(structuredClone(demoPartitions));
    setSelectedId('part-prod-01');
    setLoadError(null);
  }

  function signOut() {
    setAuth('');
    setDemoMode(false);
    setUsername('');
    setPartitions([]);
    setSelectedId('');
    setSelectedClient(null);
    setOneTime(null);
  }

  function requestSignOut() {
    setConfirmation({
      title: 'Sign out of QGLS?',
      message: 'Are you sure you want to sign out?',
      detail: 'Your current administrator session will be cleared.',
      confirmLabel: 'Sign out',
      action: signOut
    });
  }

  async function confirmAppClose() {
    try {
      const closed = await window.electronAPI?.confirmClose?.();
      if (!closed) setAppCloseRequested(false);
    } catch (error) {
      toast('Unable to close application', error.message, 'error');
    }
  }

  async function cancelAppClose() {
    try {
      await window.electronAPI?.cancelClose?.();
      setAppCloseRequested(false);
    } catch (error) {
      toast('Unable to cancel close request', error.message, 'error');
    }
  }

  function resizeDetailPane(event) {
    if (!workspacePanesRef.current) return;
    const bounds = workspacePanesRef.current.getBoundingClientRect();
    const maxWidth = Math.max(360, Math.min(720, bounds.width - 428));
    setDetailPaneWidth(Math.max(360, Math.min(maxWidth, bounds.right - event.clientX)));
  }

  function adjustDetailPaneWidth(event) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    setDetailPaneWidth((width) => Math.max(360, Math.min(720, width + (event.key === 'ArrowLeft' ? 20 : -20))));
  }

  async function savePartition(data) {
    if (demoMode) {
      const now = new Date().toISOString();
      if (partitionForm === 'create') {
        const created = {
          ...data,
          id: `part-${crypto.randomUUID()}`,
          expiryDate: addDateDays(data.startDate, data.validityDays),
          allocatedCounters: 0,
          availableCounters: data.totalCounters,
          clients: [],
          createdAt: now,
          updatedAt: now
        };
        setPartitions((current) => [created, ...current]);
        setSelectedId(created.id);
      } else {
        setPartitions((current) => current.map((item) => item.id === partitionForm.id
          ? { ...item, ...data, expiryDate: addDateDays(data.startDate, data.validityDays), updatedAt: now }
          : item));
      }
      setPartitionForm(null);
      toast(partitionForm === 'create' ? 'Partition created' : 'Partition updated', data.name);
      return;
    }
    if (partitionForm === 'create') {
      const created = await qglsApi.createPartition(auth, data);
      await refreshPartitions();
      setSelectedId(created.id);
      setPartitionForm(null);
      toast('Partition created', `${created.name} is ready.`);
    } else {
      const updated = await qglsApi.updatePartition(auth, partitionForm.id, data);
      await refreshPartitions();
      setSelectedId(updated.id);
      setPartitionForm(null);
      toast('Partition updated', `${updated.name} was saved.`);
    }
  }

  async function issueClient(data) {
    if (demoMode) {
      const client = {
        ...data,
        id: `lic-${crypto.randomUUID().slice(0, 8)}`,
        licenseKey: makeDemoKey(data.keySize),
        issuedAt: new Date().toISOString().slice(0, 10),
        accessCount: 0,
        lastAccessedAt: null
      };
      const clientSecret = data.keyStandard === 'FLOATING' ? `qgls_sec_${randomHex(16)}` : undefined;
      setPartitions((current) => current.map((item) => item.id === selectedId
        ? updatePartitionAllocation({ ...item, clients: [client, ...item.clients] })
        : item));
      setIssueOpen(false);
      setOneTime({ client, clientSecret, partitionId: selectedId, partition: selectedPartition, regenerated: false });
      return;
    }
    const issued = await qglsApi.createClient(auth, selectedPartition.id, data);
    await refreshPartitions();
    setIssueOpen(false);
    setOneTime({ ...issued, partitionId: selectedPartition.id, partition: selectedPartition, regenerated: false });
  }

  async function download(client) {
    try {
      await downloadLicFile(client, selectedPartition);
      toast('License downloaded', 'querygrid-license.lic saved.');
    } catch (error) {
      toast('Download failed', error.message, 'error');
    }
  }

  function requestDeletePartition() {
    if (!selectedPartition) return;
    setConfirmation({
      title: 'Delete license partition?',
      message: `Delete "${selectedPartition.name}"?`,
      detail: `This permanently deletes the partition and all ${selectedPartition.clients?.length || 0} client license(s) issued from it.`,
      confirmLabel: 'Delete partition',
      destructive: true,
      action: async () => {
        if (demoMode) {
          setPartitions((current) => current.filter((partition) => partition.id !== selectedPartition.id));
          setSelectedId((current) => current === selectedPartition.id ? '' : current);
          toast('Partition deleted', `${selectedPartition.name} was removed from the sample session.`);
          return;
        }
        await qglsApi.deletePartition(auth, selectedPartition.id);
        await refreshPartitions();
        toast('Partition deleted', `${selectedPartition.name} was removed.`);
      }
    });
  }

  function requestDeleteClient(client) {
    setConfirmation({
      title: 'Delete client license?',
      message: `Permanently delete "${client.name}"?`,
      detail: 'This client will no longer be able to use or retrieve its license.',
      confirmLabel: 'Delete client license',
      destructive: true,
      action: async () => {
        if (demoMode) {
          setPartitions((current) => current.map((partition) => partition.id === selectedPartition.id
            ? updatePartitionAllocation({ ...partition, clients: partition.clients.filter((item) => item.id !== client.id) })
            : partition));
          setSelectedClient(null);
          toast('Client license deleted', `${client.name} was removed from the sample session.`);
          return;
        }
        await qglsApi.deleteClient(auth, selectedPartition.id, client.id);
        setSelectedClient(null);
        await refreshPartitions();
        toast('Client license deleted', `${client.name} was removed.`);
      }
    });
  }

  function requestRegenerateSecret(client) {
    if (client.keyStandard !== 'FLOATING') {
      toast('Secret regeneration unavailable', `${client.keyStandard} licenses do not use client secrets.`, 'error');
      return;
    }
    setConfirmation({
      title: 'Regenerate client secret?',
      message: `Generate a new secret for "${client.name}"?`,
      detail: 'The current secret will stop working immediately. The new secret will only be shown once.',
      confirmLabel: 'Regenerate secret',
      action: async () => {
        if (demoMode) {
          const clientSecret = `qgls_sec_${randomHex(16)}`;
          setSelectedClient(null);
          setOneTime({ client, clientSecret, partitionId: selectedPartition.id, partition: selectedPartition, regenerated: true });
          toast('Client secret regenerated', 'Preview only; no backend secret was changed.');
          return;
        }
        const issued = await qglsApi.regenerateSecret(auth, selectedPartition.id, client.id);
        setSelectedClient(null);
        await refreshPartitions();
        setOneTime({ ...issued, partitionId: selectedPartition.id, partition: selectedPartition, regenerated: true });
        toast('Client secret regenerated', 'Copy and store the new secret now.');
      }
    });
  }

  async function confirmAction() {
    const current = confirmation;
    if (!current || confirming) return;
    setConfirming(true);
    try {
      await current.action();
      setConfirmation(null);
    } catch (error) {
      toast('Action failed', error.message, 'error');
    } finally {
      setConfirming(false);
    }
  }

  const appCloseDialog = appCloseRequested && window.electronAPI && <ConfirmDialog
    title="Close QueryGrid License Services?"
    message="Do you want to close the application?"
    detail="Any unsaved work in the current session may be lost."
    confirmLabel="Close application"
    onCancel={cancelAppClose}
    onConfirm={confirmAppClose}
  />;

  if (!auth && !demoMode) return <><SignInScreen
    docbases={docbases}
    selectedDocbase={selectedDocbase}
    onDocbaseChange={setSelectedDocbase}
    configurationError={configurationError}
    onLogin={async (...args) => {
    if (!apiConfigured) throw new Error('QGLS API configuration is still loading.');
    return login(...args);
  }} />{appCloseDialog}<ToastContainer toasts={toasts} dismiss={dismissToast} /></>;

  return (
    <div className={`app-shell min-h-screen font-sans text-qg-text ${resizing ? 'is-resizing' : ''}`}>
      <TopHeader username={username} onSignOut={requestSignOut} onMenu={() => setMobileNavOpen(true)} />
      <div className="workspace">
        <SidebarNav open={mobileNavOpen} onClose={() => setMobileNavOpen(false)} onNavigate={() => setMobileNavOpen(false)} />
        <main className="main-content">
          <div
            ref={workspacePanesRef}
            className="workspace-panes"
            style={{ '--detail-pane-width': `${detailPaneWidth}px` }}
          >
            <PartitionDirectory
              partitions={partitions}
              selectedId={selectedId}
              loading={loading}
              error={loadError}
              onRetry={() => refreshPartitions()}
              onSelect={setSelectedId}
              onCreate={() => setPartitionForm('create')}
            />
            <div
              className="pane-resizer"
              role="separator"
              aria-label="Resize partition directory and details"
              aria-orientation="vertical"
              aria-valuemin={360}
              aria-valuemax={720}
              aria-valuenow={detailPaneWidth}
              tabIndex={0}
              onPointerDown={(event) => {
                event.currentTarget.setPointerCapture(event.pointerId);
                setResizing(true);
              }}
              onPointerMove={(event) => {
                if (event.currentTarget.hasPointerCapture(event.pointerId)) resizeDetailPane(event);
              }}
              onPointerUp={(event) => {
                if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
                setResizing(false);
              }}
              onLostPointerCapture={() => setResizing(false)}
              onKeyDown={adjustDetailPaneWidth}
            />
            <PartitionDetailPane
              partition={selectedPartition}
              onEdit={() => selectedPartition && setPartitionForm(selectedPartition)}
              onDelete={requestDeletePartition}
              onIssue={() => setIssueOpen(true)}
              onOpenClient={setSelectedClient}
              onDownload={download}
              onDeleteClient={requestDeleteClient}
              onRegenerate={requestRegenerateSecret}
              onToast={toast}
            />
          </div>
        </main>
      </div>

      {partitionForm && <PartitionFormModal
        key={partitionForm === 'create' ? 'create' : partitionForm.id}
        partition={partitionForm === 'create' ? null : partitionForm}
        partitions={partitions}
        onClose={() => setPartitionForm(null)}
        onSave={savePartition}
      />}
      {issueOpen && selectedPartition && <IssueClientModal partition={selectedPartition} onClose={() => setIssueOpen(false)} onIssue={issueClient} />}
      {selectedClient && selectedPartition && <ClientDetailsDrawer
        partition={selectedPartition}
        client={selectedClient}
        onClose={() => setSelectedClient(null)}
        onDownload={download}
        onRegenerate={requestRegenerateSecret}
        onDelete={requestDeleteClient}
        onToast={toast}
      />}
      {oneTime && <OneTimeSecretModal issuance={oneTime} onClose={() => setOneTime(null)} onToast={toast} />}
      {confirmation && <ConfirmDialog
        title={confirmation.title}
        message={confirmation.message}
        detail={confirmation.detail}
        confirmLabel={confirmation.confirmLabel}
        destructive={confirmation.destructive}
        busy={confirming}
        onCancel={() => setConfirmation(null)}
        onConfirm={confirmAction}
      />}
      {appCloseDialog}
      <ToastContainer toasts={toasts} dismiss={dismissToast} />
    </div>
  );
}
