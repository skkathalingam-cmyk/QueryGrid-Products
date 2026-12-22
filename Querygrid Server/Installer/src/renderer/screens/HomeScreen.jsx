import React, { useState } from 'react';
import Sidebar from '../components/Sidebar';
import CancelConfirmDialog from '../components/CancelConfirmDialog';

const OPERATIONS = [
  {
    id: 'install',
    title: 'Install',
    description: "I don't have the application installed on my computer and I want to install it",
  },
  {
    id: 'uninstall',
    title: 'Uninstall',
    description: 'I want to delete the app completely',
  },
  {
    id: 'configure',
    title: 'Configure',
    description: 'I want to change the configuration of my existing installation',
  },
];

export default function HomeScreen({ onNext, onPrevious, isInstalled, detectedVersion }) {
  const availableOperations = OPERATIONS.filter((operation) => (
    isInstalled ? operation.id !== 'install' : operation.id === 'install'
  ));
  const [selectedOperation, setSelectedOperation] = useState(availableOperations[0].id);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);

  const handleNextClick = async () => {
    await window.electronAPI.logInstallerEvent('INFO', `User selected ${selectedOperation} operation.`);
    onNext(selectedOperation);
  };

  const handleCancel = () => {
    setShowCancelConfirm(true);
  };

  return (
    <div className="welcome-license-container">
      {/* Left Sidebar */}
      <Sidebar />

      {/* Right Content */}
      <div className="content">
        {/* Header */}
        <div className="content-header">
          <h2>Choose the Services</h2>
        </div>

        {/* Body */}
        <div className="content-body">
          {isInstalled && (
            <p className="setup-intro">
              QueryGrid Server {detectedVersion ? `v${detectedVersion} ` : ''}is detected on this computer.
            </p>
          )}
          <div className="operation-list">
            {availableOperations.map((operation) => (
              <label
                key={operation.id}
                className={`operation-card${selectedOperation === operation.id ? ' selected' : ''}`}
              >
                <input
                  type="radio"
                  name="operation"
                  checked={selectedOperation === operation.id}
                  onChange={() => setSelectedOperation(operation.id)}
                />
                <div className="operation-card-text">
                  <h3>{operation.title}</h3>
                  <p>{operation.description}</p>
                </div>
              </label>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="content-footer">
          <div className="button-group">
                <button className="btn btn-secondary" onClick={handleCancel}>Cancel</button>
          </div>
          <div className="license-options" />
          
          <div className="button-group">
            {onPrevious && <button className="btn btn-secondary" onClick={onPrevious}>Previous</button>}
            <button className="btn btn-primary" onClick={handleNextClick}>Next</button>
          </div>
        </div>
      </div>
      {showCancelConfirm && (
        <CancelConfirmDialog
          onConfirm={() => window.electronAPI.closeApp()}
          onDismiss={() => setShowCancelConfirm(false)}
        />
      )}
    </div>
  );
}
