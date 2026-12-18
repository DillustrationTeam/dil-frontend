'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Trophy } from 'lucide-react';
import { CreateTab } from '@/features/event/components/event-admin/create-tab/create-tab';
import { useLanguage } from '@/context/language-context';

export default function AdminCreateEventPage() {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const router = useRouter();

  const handleSaveSuccess = () => {
    router.push('/admin/events');
  };

  const handleCancel = () => {
    router.push('/admin/events');
  };

  return (
    <div className="mx-auto w-full max-w-4xl pb-16 space-y-5">
      {/* Header & Back Button */}
      <div className="pagehead" style={{ marginBottom: 4 }}>
        <div>
          <div className="crumb flex items-center gap-1.5">
            <Trophy size={12} style={{ color: 'var(--accent)' }} />
            <span>{isVie ? 'Sự kiện · Tạo mới' : 'Events · Create'}</span>
          </div>
          <h1>{isVie ? 'Tạo cuộc thi minh họa mới' : 'Create New Illustration Contest'}</h1>
          <p className="mt-1.5 mb-0 text-[13px] max-w-2xl" style={{ color: 'var(--muted)' }}>
            {isVie
              ? 'Điền thông tin chi tiết cuộc thi, ảnh bìa, cơ cấu giải thưởng, giới hạn bình chọn và các mốc thời gian để xuất bản cuộc thi.'
              : 'Fill in contest details, banner image, prize structure, max votes, and timeline stages to publish a new contest.'}
          </p>
        </div>

        <div className="tools">
          <Link href="/admin/events" className="btn sm">
            <ArrowLeft size={14} />
            <span>{isVie ? 'Quay lại Quản lý sự kiện' : 'Back to Event Operations'}</span>
          </Link>
        </div>
      </div>

      {/* Create Event Form Component */}
      <CreateTab
        selectedEvent={null}
        onSaveSuccess={handleSaveSuccess}
        onCancelEdit={handleCancel}
      />
    </div>
  );
}
