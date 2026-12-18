'use client';

import React from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  ExternalLink,
  Heart,
  Maximize2,
  Share2,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useLanguage } from '@/context/language-context';
import { formatUniformDate } from '@/lib/date-utils';
import type { EventSubmissionDto } from '@/features/event/types/event.types';

interface SubmissionDetailModalProps {
  submission: EventSubmissionDto | null;
  isOpen: boolean;
  onClose: () => void;
  voting?: boolean;
  onVote: (subId: string, hasVoted?: boolean) => void;
  onZoomImage: (url: string, title: string) => void;
}

export function SubmissionDetailModal({
  submission,
  isOpen,
  onClose,
  voting = false,
  onVote,
  onZoomImage,
}: SubmissionDetailModalProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  if (!isOpen || !submission) return null;

  const imageUrl = submission.artworkImageUrl || submission.artworkThumbnailUrl || '';
  const authorHandle = submission.submitterName || submission.submitterUsername || 'Artist';

  const handleShare = async () => {
    const shareUrl = submission.artworkId
      ? `${window.location.origin}/artworks/${submission.artworkId}`
      : window.location.href;
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast.success(isVie ? 'Đã sao chép liên kết tác phẩm!' : 'Artwork link copied!');
    } catch {
      toast.error(isVie ? 'Không thể sao chép liên kết.' : 'Unable to copy link.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={submission.title}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs animate-in fade-in duration-200"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[#E7E9EE] bg-white p-5 sm:p-6 text-[#0B0D12] shadow-2xl"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={isVie ? 'Đóng' : 'Close'}
          className="absolute top-4 right-4 z-10 flex size-8 items-center justify-center rounded-lg border border-[#E7E9EE] bg-white text-[#667085] hover:bg-[#F9FAFB] hover:text-[#0B0D12] transition cursor-pointer"
        >
          <X size={16} />
        </button>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          {/* Left: Artwork Preview */}
          <div className="md:col-span-6">
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-[#E7E9EE] bg-[#F9FAFB]">
              {imageUrl ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={imageUrl}
                    alt={submission.title}
                    className="size-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => onZoomImage(imageUrl, submission.title)}
                    aria-label={isVie ? 'Phóng to tác phẩm' : 'Expand artwork'}
                    className="absolute top-3 right-3 flex size-8 items-center justify-center rounded-full bg-white/90 text-[#0B0D12] border border-[#E7E9EE] shadow-sm hover:bg-white transition cursor-pointer"
                  >
                    <Maximize2 size={14} />
                  </button>
                  <button
                    type="button"
                    disabled={voting}
                    onClick={() => onVote(submission.id, submission.hasVoted)}
                    aria-label={`${submission.voteCount}`}
                    className={`absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold shadow-sm backdrop-blur-xs transition cursor-pointer disabled:opacity-60 ${
                      submission.hasVoted
                        ? 'border-[#882221]/40 bg-[#F7ECEC]/95 text-[#882221]'
                        : 'border-[#E7E9EE] bg-white/90 text-[#0B0D12] hover:border-[#882221]/40 hover:bg-white'
                    }`}
                  >
                    <Heart
                      size={14}
                      className={submission.hasVoted ? 'fill-[#882221] text-[#882221]' : 'text-[#882221]'}
                    />
                    <span>{submission.voteCount}</span>
                  </button>
                </>
              ) : (
                <div className="flex size-full items-center justify-center text-xs text-[#667085]">
                  {isVie ? 'Không có hình ảnh' : 'No image available'}
                </div>
              )}
            </div>
          </div>

          {/* Right: Submission Details & Actions */}
          <div className="md:col-span-6 space-y-4 pr-2">
            {/* Status pills */}
            <div className="flex flex-wrap items-center gap-2 pr-8">
              <span className="inline-flex items-center rounded-full bg-[#ECFDF3] border border-[#ABEFC6] px-2.5 py-0.5 text-[11px] font-semibold text-[#067647]">
                {isVie ? 'Bài dự thi hợp lệ' : 'Active Entry'}
              </span>
              {submission.aiScanPassed && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#F7ECEC] border border-[#882221]/20 px-2.5 py-0.5 text-[11px] font-semibold text-[#882221]">
                  <CheckCircle2 size={11} />
                  {isVie ? 'Nguyên bản đã xác thực' : 'Originality Verified'}
                </span>
              )}
            </div>

            {/* Title, Author & Date */}
            <div>
              <h2 className="m-0 text-xl font-semibold text-[#0B0D12] leading-snug">
                {submission.title}
              </h2>
              <p className="m-0 mt-1 text-xs text-[#667085]">
                {isVie ? 'Nộp bởi' : 'Submitted by'}{' '}
                <span className="font-medium text-[#0B0D12]">@{authorHandle}</span> •{' '}
                {formatUniformDate(submission.submittedAt)}
              </p>
            </div>

            {/* Description */}
            <div className="rounded-xl border border-[#E7E9EE] bg-[#F9FAFB] p-3.5 text-sm text-[#344054] leading-relaxed">
              {submission.description?.trim()
                ? submission.description
                : isVie
                  ? 'Chưa có mô tả cho tác phẩm này.'
                  : 'No description provided for this entry.'}
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {submission.artworkId && (
                <Link
                  href={`/artworks/${submission.artworkId}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#882221] px-4 py-2 text-xs font-semibold text-white hover:bg-[#701B1A] transition"
                >
                  <ExternalLink size={13} />
                  <span>{isVie ? 'Xem trang tác phẩm' : 'View Artwork Page'}</span>
                </Link>
              )}

              <button
                type="button"
                onClick={() => void handleShare()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E9EE] bg-white px-3.5 py-2 text-xs font-semibold text-[#0B0D12] hover:bg-[#F9FAFB] transition cursor-pointer"
              >
                <Share2 size={13} />
                <span>{isVie ? 'Chia sẻ' : 'Share'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
