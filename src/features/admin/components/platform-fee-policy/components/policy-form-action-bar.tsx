'use client';

import React from 'react';
import { Clock, Save, RefreshCw } from 'lucide-react';
import { useLanguage } from '@/context/language-context';
import { formatUniformDateTime } from '@/lib/date-utils';
import { StatusBadge } from '@/features/admin/components/shared/status-badge';

interface PolicyFormActionBarProps {
  lastUpdated?: string | null;
  isDirty: boolean;
  updating: boolean;
  policyExists: boolean;
}

export function PolicyFormActionBar({
  lastUpdated,
  isDirty,
  updating,
  policyExists,
}: PolicyFormActionBarProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  const formatLastUpdated = (dateString?: string | null) => {
    if (!dateString) return isVie ? 'Khởi tạo mặc định hệ thống' : 'System default initialized';
    return formatUniformDateTime(dateString, { fallback: dateString });
  };

  return (
    <section
      className="card panel"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', fontSize: 12.5 }}>
        <Clock className="w-3.5 h-3.5 muted" />
        <span className="muted">
          {isVie ? 'Sửa đổi lần cuối:' : 'Last modified:'}{' '}
          <b style={{ color: 'var(--ink)' }}>{formatLastUpdated(lastUpdated)}</b>
        </span>
        {isDirty && (
          <StatusBadge
            label={isVie ? 'Chưa lưu' : 'Unsaved changes'}
            tone="o"
          />
        )}
      </div>

      <button
        type="submit"
        className="btn primary"
        disabled={updating || (!isDirty && policyExists)}
      >
        {updating ? (
          <>
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            <span>{isVie ? 'Đang lưu…' : 'Saving…'}</span>
          </>
        ) : (
          <>
            <Save className="w-3.5 h-3.5" />
            <span>{isVie ? 'Lưu thay đổi' : 'Save Changes'}</span>
          </>
        )}
      </button>
    </section>
  );
}
