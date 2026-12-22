import React from 'react';

const CONFIGURE_OPTIONS = [
  { id: 'add', label: 'Add a docbase to the repository.' },
  { id: 'remove', label: 'Remove a docbase from the repository.' },
  { id: 'licensing', label: 'Configure Licensing Service.' },
];

export default function ConfigureOptionsStep({ selectedOption, onSelectOption, docbases }) {
  const hasDocbases = docbases.length > 0;

  return (
    <section className="setup-section">
      <p className="setup-intro">Select a configuration option for your QueryGrid Server.</p>
      <div className="configure-options-list">
        {CONFIGURE_OPTIONS.map((option) => {
          const disabled = (option.id === 'remove' || option.id === 'licensing') && !hasDocbases;
          return (
            <label
              key={option.id}
              className={`configure-option-row${selectedOption === option.id ? ' selected' : ''}${disabled ? ' disabled' : ''}`}
            >
              <input
                type="radio"
                name="configure-option"
                checked={selectedOption === option.id}
                disabled={disabled}
                onChange={() => onSelectOption(option.id)}
              />
              <span>{option.label}{disabled ? ' (No docbases available)' : ''}</span>
            </label>
          );
        })}
      </div>
    </section>
  );
}
