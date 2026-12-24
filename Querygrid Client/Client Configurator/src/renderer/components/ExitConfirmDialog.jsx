import React from 'react';

export default function ExitConfirmDialog({ onConfirm, onDismiss }) {
  return (
    <div className="modal-overlay" role="presentation">
      <div className="modal-dialog" role="alertdialog" aria-modal="true" aria-labelledby="exit-dialog-title">
        <h3 id="exit-dialog-title">Exit Setup?</h3>
        <p>Setup is not complete. Are you sure you want to quit QueryGrid Client Configurator?</p>
        <div className="modal-actions">
          <button className="btn btn-secondary" onClick={onDismiss}>No</button>
          <button className="btn btn-primary" onClick={onConfirm}>Yes</button>
        </div>
      </div>
    </div>
  );
}
