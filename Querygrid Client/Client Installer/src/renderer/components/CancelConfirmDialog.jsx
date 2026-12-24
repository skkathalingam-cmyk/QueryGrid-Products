import React from 'react';

export default function CancelConfirmDialog({ onConfirm, onDismiss }) {
  return (
    <div className="modal-overlay">
      <div className="modal-dialog" role="alertdialog" aria-labelledby="cancel-confirm-title">
        <h3 id="cancel-confirm-title">Exit Setup?</h3>
        <p>Setup is not complete. If you exit now, the program will not be installed. Are you sure you want to cancel?</p>
        <div className="modal-actions">
          <button className="btn btn-secondary" onClick={onDismiss}>No</button>
          <button className="btn btn-primary" onClick={onConfirm}>Yes</button>
        </div>
      </div>
    </div>
  );
}
