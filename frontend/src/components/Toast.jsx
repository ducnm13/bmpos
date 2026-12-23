import { useEffect } from 'react';
import { IconCheck, IconClose, IconWarning } from './Icons.jsx';

const ACCENTS = {
  success: { className: 'toast-success', Icon: IconCheck },
  error: { className: 'toast-error', Icon: IconWarning },
  info: { className: 'toast-info', Icon: IconCheck }
};

export default function Toast({ toast, onClose }) {
  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(onClose, toast.duration || 4000);
    return () => clearTimeout(timer);
  }, [toast, onClose]);

  if (!toast) return null;
  const accent = ACCENTS[toast.type] || ACCENTS.success;

  return (
    <div className={`toast ${accent.className}`} role="status" aria-live="polite">
      <span className="toast-icon">
        <accent.Icon size={18} />
      </span>
      <div className="toast-content">
        <strong>{toast.title}</strong>
        {toast.message ? <span>{toast.message}</span> : null}
      </div>
      <button type="button" className="toast-close" onClick={onClose} aria-label="Đóng thông báo">
        <IconClose size={16} />
      </button>
    </div>
  );
}
