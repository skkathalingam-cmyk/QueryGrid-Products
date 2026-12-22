import React from 'react';

export default function JavaLocationStep({ javaPath, onJavaPathChange, onBrowse }) {
  return (
    <section className="setup-section">
      <p className="setup-intro">Select the folder where a supported Java Development Kit (JDK) is installed.</p>
      <div className="form-field">
        <label htmlFor="java-path">JDK location</label>
        <div className="input-action">
          <input
            id="java-path"
            type="text"
            value={javaPath}
            onChange={(event) => onJavaPathChange(event.target.value)}
            placeholder="C:\\Program Files\\Java\\jdk-21"
          />
          <button className="btn btn-secondary" type="button" onClick={onBrowse}>Browse</button>
        </div>
        <p className="field-hint">Choose the JDK home folder, not the bin folder.</p>
      </div>
    </section>
  );
}
