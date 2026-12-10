import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

import { AlertTriangle } from "lucide-react";

import "./ConfirmationModal.css";

function ConfirmationModal({
  open,
  title,
  message,
  confirmLabel = "Confirmer",
  loading = false,
  onConfirm,
  onCancel,
}) {
  const cancelButtonRef = useRef(null);

  useEffect(() => {
    if (!open) return;

    cancelButtonRef.current?.focus();

    function handleKeyDown(event) {
      if (event.key === "Escape" && !loading) {
        onCancel?.();
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, loading, onCancel]);

  if (!open) return null;

  return createPortal(
    <div
      className="confirmation-modal-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !loading) {
          onCancel?.();
        }
      }}
    >
      <section
        className="confirmation-modal"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirmation-modal-title"
        aria-describedby="confirmation-modal-description"
      >
        <div className="confirmation-modal__icon">
          <AlertTriangle size={23} />
        </div>

        <h2 id="confirmation-modal-title">{title}</h2>

        <p id="confirmation-modal-description">{message}</p>

        <div className="confirmation-modal__actions">
          <button
            ref={cancelButtonRef}
            type="button"
            className="confirmation-modal__button confirmation-modal__button--cancel"
            onClick={onCancel}
            disabled={loading}
          >
            Annuler
          </button>

          <button
            type="button"
            className="confirmation-modal__button confirmation-modal__button--confirm"
            onClick={onConfirm}
            disabled={loading}
          >
            {loading ? "Suppression..." : confirmLabel}
          </button>
        </div>
      </section>
    </div>,
    document.body,
  );
}

export default ConfirmationModal;
