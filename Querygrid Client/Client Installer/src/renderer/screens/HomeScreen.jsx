import React, { useState } from 'react';
import WizardLayout from '../components/WizardLayout';

// TODO: filter by detected installation (install vs uninstall/configure) once detection exists.
const OPERATIONS = [
  {
    id: 'install',
    title: 'Install',
    description: "I don't have the QueryGrid Client installed on my computer and I want to install it",
  },
  {
    id: 'uninstall',
    title: 'Uninstall',
    description: 'I want to delete the QueryGrid Client completely',
  },
];

export default function HomeScreen({ onNext, onPrevious }) {
  const [selectedOperation, setSelectedOperation] = useState(OPERATIONS[0].id);

  const handleNextClick = async () => {
    await window.electronAPI.logInstallerEvent('INFO', `User selected ${selectedOperation} operation.`);
    onNext(selectedOperation);
  };

  return (
    <WizardLayout
      title="Choose the Services"
      footerActions={(
        <>
          <button className="btn btn-secondary" onClick={onPrevious}>Previous</button>
          <button className="btn btn-primary" onClick={handleNextClick}>Next</button>
        </>
      )}
    >
      <div className="operation-list">
        {OPERATIONS.map((operation) => (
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
    </WizardLayout>
  );
}
