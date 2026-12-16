'use client';

import React from 'react';
import { Trophy, Award, Medal, HeartHandshake, Check, CheckCircle2, Clock } from 'lucide-react';
import { useLanguage } from '@/context/language-context';
import { StatusBadge, type StatusTone } from '@/features/admin/components/shared';

export interface WinnerApprovalItem {
  awardName: string;
  submissionId: string;
  title: string;
  code?: string;
  submitterName?: string;
  artworkImageUrl?: string;
  scoreOrVotes: string;
  status: string;
  badgeType: 'gold' | 'silver' | 'bronze' | 'community' | 'standard';
}

interface PublishResultsTableProps {
  eventTitle: string;
  finalWinnersList: WinnerApprovalItem[];
  isAwardAllocationsConfirmed: boolean;
  isContestResultsPublished: boolean;
  handleApproveAwardAllocations: () => void;
  isLoading?: boolean;
}

export function PublishResultsTable({
  eventTitle,
  finalWinnersList,
  isAwardAllocationsConfirmed,
  isContestResultsPublished,
  handleApproveAwardAllocations,
  isLoading = false,
}: PublishResultsTableProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  const getAwardLabel = (awardName: string) => {
    if (!isVie) return awardName;
    switch (awardName) {
      case 'Grand Prize':
        return 'Giải Đặc biệt';
      case '1st Runner up':
        return 'Giải Nhì';
      case '2nd Runner up':
        return 'Giải Ba';
      case 'Community Choice':
        return 'Bình chọn Cộng đồng';
      case 'Honorable Contender':
        return 'Giải Khuyến khích';
      default:
        return awardName;
    }
  };

  const getAwardTone = (badgeType: WinnerApprovalItem['badgeType']): StatusTone => {
    switch (badgeType) {
      case 'gold':
      case 'bronze':
        return 'o';
      case 'community':
        return 'b';
      case 'silver':
      case 'standard':
      default:
        return 'n';
    }
  };

  return (
    <div className="card tcard">
      <div className="thead">
        <div className="r" style={{ alignItems: 'flex-start' }}>
          <div className="min-w-0 flex-1">
            <h2 style={{ margin: 0, fontWeight: 700 }}>{isVie ? 'Kết quả chung cuộc' : 'Final Contest Results'}</h2>
            <p className="text-xs mt-1 mb-0" style={{ color: 'var(--muted)' }}>
              {isVie ? (
                <>
                  Bảng xếp hạng và giải thưởng chính thức cho <strong style={{ color: 'var(--ink)' }}>{eventTitle}</strong>.
                </>
              ) : (
                <>
                  Official ranking and award allocations for <strong style={{ color: 'var(--ink)' }}>{eventTitle}</strong>.
                </>
              )}
            </p>
          </div>

          <StatusBadge
            className="shrink-0"
            tone={isContestResultsPublished ? 'g' : isAwardAllocationsConfirmed ? 'b' : 'o'}
            label={
              isContestResultsPublished
                ? isVie
                  ? 'Kết quả đã công bố chính thức'
                  : 'Results Officially Published'
                : isAwardAllocationsConfirmed
                  ? isVie
                    ? 'Đã xác nhận phân bổ giải thưởng'
                    : 'Award Allocations Confirmed'
                  : isVie
                    ? 'Chờ phê duyệt giải thưởng'
                    : 'Pending Award Approval'
            }
          />
        </div>
      </div>

      <div className="tscroll">
        <table className="dash-t">
          <thead>
            <tr>
              <th>{isVie ? 'Hạng mục giải thưởng' : 'Award Category'}</th>
              <th>{isVie ? 'Tác phẩm đạt giải' : 'Winning Entry'}</th>
              <th>{isVie ? 'Điểm / Bình chọn' : 'Score / Votes'}</th>
              <th style={{ textAlign: 'right' }}>{isVie ? 'Trạng thái' : 'Status'}</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={4} className="py-10 text-center text-xs" style={{ color: 'var(--muted)' }}>
                  <div className="flex items-center justify-center gap-2">
                    <div
                      className="size-4 animate-spin rounded-full border-2 border-t-transparent"
                      style={{ borderColor: 'var(--accent)', borderTopColor: 'transparent' }}
                    />
                    <span>{isVie ? 'Đang tải kết quả chung cuộc…' : 'Loading final contest results…'}</span>
                  </div>
                </td>
              </tr>
            ) : finalWinnersList.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-10 text-center text-xs" style={{ color: 'var(--muted)' }}>
                  {isVie
                    ? 'Chưa có bài thi hoặc dữ liệu bảng xếp hạng nào cho cuộc thi này.'
                    : 'No submissions or leaderboard data found for this event yet.'}
                </td>
              </tr>
            ) : (
              finalWinnersList.map((item, idx) => (
                <tr key={item.submissionId || idx}>
                  <td>
                    <StatusBadge
                      tone={getAwardTone(item.badgeType)}
                      label={
                        <span className="inline-flex items-center gap-1.5">
                          {item.badgeType === 'gold' ? (
                            <Trophy size={12} />
                          ) : item.badgeType === 'silver' ? (
                            <Award size={12} />
                          ) : item.badgeType === 'bronze' ? (
                            <Medal size={12} />
                          ) : item.badgeType === 'community' ? (
                            <HeartHandshake size={12} />
                          ) : (
                            <Trophy size={12} />
                          )}
                          <span>{getAwardLabel(item.awardName)}</span>
                        </span>
                      }
                    />
                  </td>
                  <td>
                    <div className="flex items-center" style={{ gap: 10 }}>
                      {item.artworkImageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.artworkImageUrl}
                          alt={item.title}
                          className="size-9 rounded-lg object-cover shrink-0"
                          style={{ border: '1px solid var(--line)' }}
                        />
                      ) : null}
                      <div>
                        <div className="t-main">{item.title}</div>
                        <div className="t-sub">
                          {item.submitterName ? `${isVie ? 'bởi' : 'by'} @${item.submitterName}` : ''}
                          {item.code ? ` • ${item.code}` : ''}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <strong style={{ color: 'var(--ink)' }}>{item.scoreOrVotes}</strong>
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <StatusBadge
                      tone={isContestResultsPublished || isAwardAllocationsConfirmed ? 'g' : 'o'}
                      label={
                        <span className="inline-flex items-center gap-1">
                          {isContestResultsPublished ? (
                            <>
                              <Check size={11} />
                              {isVie ? 'Đã công bố' : 'Published'}
                            </>
                          ) : isAwardAllocationsConfirmed ? (
                            <>
                              <Check size={11} />
                              {isVie ? 'Đã chốt' : 'Finalized'}
                            </>
                          ) : (
                            <>
                              <Clock size={11} />
                              {isVie ? 'Chờ duyệt' : 'Pending'}
                            </>
                          )}
                        </span>
                      }
                    />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Action Bar under Final Results Table */}
      <div className="tfoot" style={{ flexWrap: 'wrap', gap: 12 }}>
        <span className="text-xs" style={{ color: 'var(--muted)' }}>
          {isContestResultsPublished
            ? isVie
              ? 'Kết quả chung cuộc đã được công bố chính thức trên Bảng vinh danh công khai.'
              : 'Final results officially published and visible on public Wall of Fame.'
            : isAwardAllocationsConfirmed
              ? isVie
                ? 'Phân bổ giải thưởng đã được ban giám khảo xác nhận và khóa chính thức.'
                : 'Award allocations confirmed and officially locked by jury panel.'
              : isVie
                ? 'Bấm Phê duyệt kết quả để xác nhận phân bổ giải thưởng.'
                : 'Click Approve Results to confirm award allocations.'}
        </span>

        <button
          type="button"
          onClick={handleApproveAwardAllocations}
          disabled={isAwardAllocationsConfirmed || isContestResultsPublished || finalWinnersList.length === 0}
          className="btn primary sm"
        >
          <CheckCircle2 size={14} />
          <span>
            {isContestResultsPublished
              ? isVie
                ? 'Đã công bố'
                : 'Published'
              : isAwardAllocationsConfirmed
                ? isVie
                  ? 'Đã phê duyệt kết quả'
                  : 'Results Approved'
                : isVie
                  ? 'Phê duyệt kết quả'
                  : 'Approve Results'}
          </span>
        </button>
      </div>
    </div>
  );
}
