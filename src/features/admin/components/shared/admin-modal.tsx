'use client';

import React, { useEffect } from 'react';

export interface AdminModalProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  children?: React.ReactNode;
  cancelLabel?: string;
  confirmLabel?: string;
  confirmTone?: 'primary' | 'danger' | 'dangerfill';
  onConfirm?: () => void;
  confirmDisabled?: boolean;
  confirmLoading?: boolean;
  loadingLabel?: string;
  wide?: boolean;
}

/**
 * Confirm/prompt dialog shell — `.mbg.open` + `.modal`/`.mh`/`.mb`/`.mf`.
 * React equivalent of admin.html's `modal()`. Pass form fields (still using `.field`/`.inp`/
 * `.frow`, already in artora-admin.css) as `children`; this component only owns the dialog chrome.
 */
export function AdminModal({
  open,
  onClose,
  title,
  description,
  children,
  cancelLabel = 'Hủy',
  confirmLabel = 'Xác nhận',
  confirmTone = 'primary',
  onConfirm,
  confirmDisabled,
  confirmLoading,
  loadingLabel = 'Đang xử lý…',
  wide,
}: AdminModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="mbg open" onClick={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        style={wide ? { width: 'min(580px, 100%)' } : undefined}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mh">
          <h3>{title}</h3>
          {description ? <p>{description}</p> : null}
        </div>
        {children ? <div className="mb">{children}</div> : null}
        <div className="mf">
          <button type="button" className="btn" onClick={onClose}>
            {cancelLabel}
          </button>
          {onConfirm ? (
            <button
              type="button"
              className={`btn ${confirmTone}`}
              onClick={onConfirm}
              disabled={confirmDisabled || confirmLoading}
            >
              {confirmLoading ? loadingLabel : confirmLabel}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
