'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
  Send,
  Search,
  UserPlus,
  Users,
  Crown,
  UserCheck,
  AlertCircle,
  CheckCircle2,
  Clock,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useLanguage } from '@/context/language-context';
import { StatusBadge } from '@/features/admin/components/shared';
import { juryService } from '../../../services/jury.service';
import type { InvitationCandidateItem } from '../../../types/jury.types';

interface InviteJuryCardProps {
  eventId: string;
  onInviteSent?: (email: string, isHeadJury?: boolean) => Promise<boolean> | boolean | void;
  isJudgingPhaseActive?: boolean;
  refreshKey?: number;
  hasHeadJury?: boolean;
}

export function InviteJuryCard({
  eventId,
  onInviteSent,
  isJudgingPhaseActive = false,
  refreshKey = 0,
  hasHeadJury = false,
}: InviteJuryCardProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  const [candidates, setCandidates] = useState<InvitationCandidateItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [inviteAsHeadJury, setInviteAsHeadJury] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [invitingUserId, setInvitingUserId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const pageSize = 8;

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [eventId]);

  const fetchCandidates = useCallback(async () => {
    if (!eventId) {
      setCandidates([]);
      setTotalCount(0);
      return;
    }
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await juryService.getInvitationCandidates(eventId, {
        search: debouncedSearch,
        roleFilter: 'Creator',
        page,
        pageSize,
      });
      setCandidates(res.items);
      setTotalCount(res.totalCount);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : (isVie ? 'Không thể tải danh sách người dùng.' : 'Unable to load candidate users.');
      setLoadError(msg);
      setCandidates([]);
    } finally {
      setIsLoading(false);
    }
  }, [eventId, debouncedSearch, page, isVie]);

  useEffect(() => {
    void fetchCandidates();
  }, [fetchCandidates, refreshKey]);

  useEffect(() => {
    if (hasHeadJury && inviteAsHeadJury) {
      setInviteAsHeadJury(false);
    }
  }, [hasHeadJury, inviteAsHeadJury]);

  const handleInviteCandidate = async (candidate: InvitationCandidateItem) => {
    if (isJudgingPhaseActive) {
      toast.error(isVie ? 'Không thể gửi lời mời khi giai đoạn chấm thi đã bắt đầu.' : 'Cannot send jury invitation once the judging phase has started.');
      return;
    }
    if (!candidate.email) {
      toast.error(isVie ? 'Tài khoản người dùng này không có địa chỉ email.' : 'This user account does not have an email address.');
      return;
    }

    setInvitingUserId(candidate.userId);
    try {
      if (onInviteSent) {
        const result = await onInviteSent(candidate.email, inviteAsHeadJury);
        if (result !== false) {
          await fetchCandidates();
        }
      }
    } finally {
      setInvitingUserId(null);
    }
  };

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  return (
    <aside className="card panel flex flex-col gap-4 h-fit">
      <div>
        <div className="flex items-center" style={{ gap: 8, marginBottom: 4 }}>
          <UserPlus size={16} style={{ color: 'var(--accent)' }} />
          <h3 style={{ margin: 0 }}>{isVie ? 'Mời Ban giám khảo' : 'Invite Jury Member'}</h3>
        </div>
        <p className="text-xs" style={{ color: 'var(--muted)', lineHeight: 1.5, margin: 0 }}>
          {isVie
            ? 'Duyệt các Tác giả đã xác minh hoặc tìm kiếm tài khoản theo tên/email để gửi lời mời trực tiếp.'
            : 'Browse verified Creators or search platform accounts by name or email to send an invitation directly.'}
        </p>
      </div>

      {/* Role to Invite Toggle */}
      <div className="box soft" style={{ padding: '10px 12px' }}>
        <div className="text-xs font-semibold mb-2" style={{ color: 'var(--ink)' }}>
          {isVie ? 'Vai trò mời' : 'Invitation Role'}
        </div>
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => setInviteAsHeadJury(false)}
            className={`btn sm ${!inviteAsHeadJury ? 'primary' : ''}`}
            style={{ height: 31, padding: '0 14px', fontSize: 12 }}
          >
            <UserCheck size={13} />
            {isVie ? 'Giám khảo' : 'Jury'}
          </button>
          <button
            type="button"
            disabled={hasHeadJury}
            onClick={() => setInviteAsHeadJury(true)}
            title={
              hasHeadJury
                ? (isVie ? 'Cuộc thi này đã có Trưởng ban giám khảo' : 'This event already has a Head Jury')
                : (isVie ? 'Mời làm Trưởng ban giám khảo' : 'Invite as Head Jury')
            }
            className={`btn sm ${inviteAsHeadJury && !hasHeadJury ? 'primary' : ''}`}
            style={{ height: 31, padding: '0 14px', fontSize: 12 }}
          >
            <Crown size={13} />
            {isVie ? 'Trưởng ban' : 'Head Jury'}
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="relative">
        <Search
          size={14}
          style={{
            position: 'absolute',
            left: 11,
            top: '50%',
            transform: 'translateY(-50%)',
            color: 'var(--muted)',
            pointerEvents: 'none',
          }}
        />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={isVie ? 'Tìm theo tên, username hoặc email…' : 'Search name, username or email…'}
          className="inp"
          style={{ paddingLeft: 32, paddingRight: search ? 30 : 12, width: '100%' }}
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch('')}
            style={{
              position: 'absolute',
              right: 8,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--muted)',
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              padding: 2,
            }}
            title={isVie ? 'Xóa tìm kiếm' : 'Clear search'}
          >
            <X size={13} />
          </button>
        )}
      </div>

      {/* Candidate Directory List */}
      <div className="space-y-2 max-h-[420px] overflow-y-auto pr-0.5">
        {isLoading ? (
          <div className="py-10 text-center text-xs flex flex-col items-center gap-2" style={{ color: 'var(--muted)' }}>
            <Users size={18} style={{ color: 'var(--accent)' }} />
            <span>{isVie ? 'Đang tải người dùng…' : 'Loading platform users…'}</span>
          </div>
        ) : loadError ? (
          <div className="box soft text-xs flex items-start gap-2" style={{ color: 'var(--red)', borderColor: 'color-mix(in srgb, var(--red) 35%, transparent)' }}>
            <AlertCircle size={14} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>{loadError}</span>
          </div>
        ) : candidates.length === 0 ? (
          <div className="box soft py-8 text-center text-xs" style={{ color: 'var(--muted)' }}>
            {isVie ? 'Không tìm thấy tác giả phù hợp.' : 'No matching creators found.'}
          </div>
        ) : (
          candidates.map((candidate) => {
            const isCreator = candidate.roles.some((r) => r.toLowerCase() === 'creator') && candidate.hasCreatorProfile;
            const isInviting = invitingUserId === candidate.userId;

            return (
              <div
                key={candidate.userId}
                className="box soft flex flex-col gap-1.5"
                style={{ padding: '10px 12px' }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-semibold truncate" style={{ color: 'var(--ink)' }}>
                        {candidate.displayName}
                      </span>
                      <StatusBadge
                        tone={isCreator ? 'b' : 'n'}
                        label={isCreator ? (isVie ? 'Tác giả' : 'Creator') : candidate.roles[0] || (isVie ? 'Khách hàng' : 'Client')}
                      />
                    </div>
                    {candidate.email && (
                      <p className="text-[11px] truncate mt-0.5 mb-0" style={{ color: 'var(--muted)' }}>
                        {candidate.email}
                      </p>
                    )}
                  </div>

                  {candidate.isAlreadyJury ? (
                    <StatusBadge
                      tone="g"
                      label={
                        <span className="inline-flex items-center gap-1">
                          <CheckCircle2 size={11} />
                          {isVie ? 'Giám khảo' : 'Jury'}
                        </span>
                      }
                    />
                  ) : candidate.hasPendingInvitation ? (
                    <StatusBadge
                      tone="o"
                      label={
                        <span className="inline-flex items-center gap-1">
                          <Clock size={11} />
                          {isVie ? 'Chờ xác nhận' : 'Pending'}
                        </span>
                      }
                    />
                  ) : (
                    <button
                      type="button"
                      disabled={isJudgingPhaseActive || isInviting || !eventId || !candidate.canInvite}
                      onClick={() => void handleInviteCandidate(candidate)}
                      title={candidate.ineligibleReason || (isVie ? 'Gửi lời mời tham gia Ban giám khảo' : 'Send jury invitation')}
                      className={`btn sm ${candidate.canInvite ? 'primary' : ''}`}
                      style={{ flexShrink: 0 }}
                    >
                      <Send size={11} className={isInviting ? 'animate-spin' : ''} />
                      <span>{isInviting ? (isVie ? 'Đang gửi…' : 'Sending…') : (isVie ? 'Mời' : 'Invite')}</span>
                    </button>
                  )}
                </div>

                {candidate.ineligibleReason && !candidate.isAlreadyJury && !candidate.hasPendingInvitation && (
                  <p className="text-[11px] leading-snug mb-0" style={{ color: 'var(--orange)' }}>
                    {candidate.ineligibleReason}
                  </p>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Pagination Footer */}
      {totalCount > pageSize && (
        <div
          className="pt-2.5 flex items-center justify-between text-xs"
          style={{ borderTop: '1px solid var(--line)', color: 'var(--muted)' }}
        >
          <span>
            {isVie ? 'Trang' : 'Page'} <strong style={{ color: 'var(--ink)' }}>{page}</strong> / {totalPages} ({totalCount})
          </span>
          <div className="flex items-center" style={{ gap: 6 }}>
            <button
              type="button"
              disabled={page <= 1 || isLoading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="btn sm"
              aria-label={isVie ? 'Trang trước' : 'Previous page'}
            >
              <ChevronLeft size={13} />
            </button>
            <button
              type="button"
              disabled={page >= totalPages || isLoading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="btn sm"
              aria-label={isVie ? 'Trang sau' : 'Next page'}
            >
              <ChevronRight size={13} />
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}
