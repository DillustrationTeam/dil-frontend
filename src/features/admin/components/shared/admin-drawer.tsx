'use client';

import React, { useEffect, useRef } from 'react';
import { CloseIcon } from './admin-icons';

export interface AdminDrawerAction {
  label: React.ReactNode;
  tone?: 'primary' | 'danger' | 'dangerfill';
  icon?: React.ReactNode;
  disabled?: boolean;
  onClick: () => void;
}

export interface AdminDrawerProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  badge?: React.ReactNode;
  wide?: boolean;
  actions?: AdminDrawerAction[];
  closeLabel?: string;
  children: React.ReactNode;
}

/**
 * Right-side slide-over for row detail — `.dbg` scrim + `.drawer`/`.dh`/`.db`/`.df`.
 * React equivalent of admin.html's `openDrawer`/`openRow`. Stays mounted while closed so the
 * CSS transform transition plays; `.drawer:not(.open)` in artora-admin.css hides it from
 * layout/a11y between transitions.
 */
export function AdminDrawer({
  open,
  onClose,
  title,
  subtitle,
  badge,
  wide,
  actions,
  closeLabel = 'Đóng',
  children,
}: AdminDrawerProps) {
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  return (
    <>
      <div className={`dbg${open ? ' open' : ''}`} onClick={onClose} aria-hidden="true" />
      <aside
        className={`drawer${wide ? ' wide' : ''}${open ? ' open' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-hidden={!open}
      >
        <div className="dh">
          <div style={{ minWidth: 0, flex: 1 }}>
            <h3>{title}</h3>
            {subtitle ? <div className="sub">{subtitle}</div> : null}
          </div>
          {badge}
          <button
            ref={closeRef}
            type="button"
            className="iconbtn"
            aria-label={closeLabel}
            onClick={onClose}
            tabIndex={open ? 0 : -1}
          >
            <CloseIcon />
          </button>
        </div>
        <div className="db">{open ? children : null}</div>
        {actions && actions.length > 0 ? (
          <div className="df">
            {actions.map((action, i) => (
              <button
                key={i}
                type="button"
                className={`btn${action.tone ? ` ${action.tone}` : ''}`}
                disabled={action.disabled}
                onClick={action.onClick}
                tabIndex={open ? 0 : -1}
              >
                {action.icon}
                {action.label}
              </button>
            ))}
          </div>
        ) : null}
      </aside>
    </>
  );
}
