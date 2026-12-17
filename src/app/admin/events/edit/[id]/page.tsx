'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { AlertTriangle, ArrowLeft, RefreshCw, Trophy } from 'lucide-react';
import { CreateTab } from '@/features/event/components/event-admin/create-tab/create-tab';
import { eventService } from '@/features/event/services/event.service';
import type { EventListItemDto } from '@/features/event/types/event.types';
import { useLanguage } from '@/context/language-context';
import toast from 'react-hot-toast';

export default function AdminEditEventPage() {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [event, setEvent] = useState<EventListItemDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadEvent = useCallback(async () => {
    if (!params?.id) return;
    setLoading(true);
    setLoadError(null);
    try {
      const detail = await eventService.detail(params.id);
      if (detail) {
        setEvent(detail as unknown as EventListItemDto);
      } else {
        const message = 'Không tìm thấy sự kiện yêu cầu.';
        setEvent(null);
        setLoadError(message);
        toast.error(message);
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error && err.message.trim()
          ? err.message
          : 'Không thể tải thông tin chi tiết sự kiện.';
      setEvent(null);
      setLoadError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [params?.id]);

  useEffect(() => {
    void loadEvent();
  }, [loadEvent]);

  const handleSaveSuccess = () => {
    router.push('/admin/events');
  };

  const handleCancel = () => {
    router.push('/admin/events');
  };

  if (loading) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-4xl items-center justify-center">
        <div
          className="h-9 w-9 animate-spin rounded-full border-3 border-t-transparent"
          style={{ borderColor: 'var(--accent)', borderTopColor: 'transparent' }}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-4xl pb-16 space-y-5">
      {/* Header & Back Button */}
      <div className="pagehead" style={{ marginBottom: 4 }}>
        <div>
          <div className="crumb flex items-center gap-1.5">
            <Trophy size={12} style={{ color: 'var(--accent)' }} />
            <span>{isVie ? 'Sự kiện · Chỉnh sửa' : 'Events · Edit'}</span>
          </div>
          <h1>
            {isVie ? 'Cập nhật cuộc thi: ' : 'Update Contest: '}
            {event?.title || params?.id}
          </h1>
          <p className="mt-1.5 mb-0 text-[13px] max-w-2xl" style={{ color: 'var(--muted)' }}>
            {isVie
              ? 'Điều chỉnh thông tin cuộc thi, cơ cấu giải thưởng, thời hạn nộp bài và cấu hình ban giám khảo.'
              : 'Modify contest overview, prize structure, submission deadlines, and jury configuration.'}
          </p>
        </div>

        <div className="tools">
          <Link href="/admin/events" className="btn sm">
            <ArrowLeft size={14} />
            <span>{isVie ? 'Quay lại Quản lý sự kiện' : 'Back to Event Operations'}</span>
          </Link>
        </div>
      </div>

      {loadError || !event ? (
        <div
          role="alert"
          className="card panel"
          style={{
            borderColor: 'rgba(240, 68, 56, 0.35)',
            background: 'var(--red-soft)',
          }}
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" style={{ color: 'var(--red)' }} />
            <div className="space-y-3">
              <div>
                <h2 className="m-0 text-base font-semibold" style={{ color: 'var(--ink)' }}>
                  {isVie ? 'Không thể tải dữ liệu sự kiện để chỉnh sửa' : 'Unable to load event data for editing'}
                </h2>
                <p className="mt-1 mb-0 text-sm" style={{ color: 'var(--red)' }}>
                  {loadError || (isVie ? 'Dữ liệu sự kiện không tồn tại hoặc máy chủ không phản hồi.' : 'Event data does not exist or server did not respond.')}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => void loadEvent()}
                  className="btn sm"
                >
                  <RefreshCw size={14} />
                  <span>{isVie ? 'Thử lại' : 'Retry'}</span>
                </button>
                <Link href="/admin/events" className="btn sm">
                  <ArrowLeft size={14} />
                  <span>{isVie ? 'Quay lại danh sách sự kiện' : 'Back to Events List'}</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <CreateTab
          selectedEvent={event}
          onSaveSuccess={handleSaveSuccess}
          onCancelEdit={handleCancel}
        />
      )}
    </div>
  );
}
