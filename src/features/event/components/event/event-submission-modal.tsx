'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { UploadCloud, ShieldAlert, AlertCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import type { EventSubmissionDto } from '@/features/event/types/event.types';
import { eventSubmissionService } from '@/features/event/services/event-submission.service';
import { juryService } from '@/features/event/services/jury.service';
import { creatorProfileService } from '@/features/creator-studio/services/creator-profile.service';
import type { ArtworkDto } from '@/features/creator-studio/types/creator-profile.types';

import { SubmissionModalJuryNotice } from './submission-modal/submission-modal-jury-notice';
import { SubmissionModalHeader } from './submission-modal/submission-modal-header';
import { SubmissionModalNav, SubmissionMode } from './submission-modal/submission-modal-nav';
import { SubmissionModalPortfolioPicker } from './submission-modal/submission-modal-portfolio-picker';
import { SubmissionModalFileUploader } from './submission-modal/submission-modal-file-uploader';
import { useLanguage } from '@/context/language-context';

interface EventSubmissionModalProps {
  isOpen: boolean;
  onClose: () => void;
  eventId: string;
  eventTitle: string;
  onSuccess: (submission: EventSubmissionDto) => void;
  userName?: string;
  userId?: string;
  isCreator?: boolean;
  isJuryMember?: boolean;
  existingSubmission?: EventSubmissionDto | null;
}

const ARTWORKS_PAGE_SIZE = 9;

export function EventSubmissionModal(props: EventSubmissionModalProps) {
  if (!props.isOpen) return null;
  return <EventSubmissionModalInner key={props.existingSubmission?.id || 'new'} {...props} />;
}

function EventSubmissionModalInner({
  onClose,
  eventId,
  eventTitle,
  onSuccess,
  userName,
  isCreator = true,
  isJuryMember,
  userId,
  existingSubmission,
}: EventSubmissionModalProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  const [isJury, setIsJury] = useState(isJuryMember || false);
  const isEditing = Boolean(existingSubmission);
  const [mode, setMode] = useState<SubmissionMode>(
    existingSubmission ? (existingSubmission.artworkId ? 'existing' : 'upload') : 'existing'
  );

  useEffect(() => {
    async function checkJuryStatus() {
      if (isJuryMember !== undefined) {
        setIsJury(isJuryMember);
        return;
      }
      try {
        const juries = await juryService.getEventJuries(eventId);
        if (juries && juries.length > 0) {
          const profile = await creatorProfileService.getMyProfile().catch(() => null);
          const myCreatorId = profile?.id?.toLowerCase();
          const myUserId = userId?.toLowerCase();
          const myName = (userName || '').toLowerCase().trim();

          const match = juries.some((j) => {
            const jCreatorId = j.creatorId?.toLowerCase();
            const jUserId = (j.userId || j.creatorUserId)?.toLowerCase();

            if (myUserId && jUserId && jUserId === myUserId) return true;
            if (myCreatorId && jCreatorId && jCreatorId === myCreatorId) return true;
            if (myUserId && jCreatorId === myUserId) return true;

            return false;
          });
          if (match) setIsJury(true);
        }
      } catch {
        // ignore
      }
    }
    void checkJuryStatus();
  }, [eventId, isJuryMember, userId, userName]);

  // Existing artworks state
  const [myArtworks, setMyArtworks] = useState<ArtworkDto[]>([]);
  const [loadingArtworks, setLoadingArtworks] = useState(false);
  const [selectedArtwork, setSelectedArtwork] = useState<ArtworkDto | null>(null);
  const [artworkSearch, setArtworkSearch] = useState('');
  const [artworksPage, setArtworksPage] = useState(1);

  // Local file upload state
  const [localFile, setLocalFile] = useState<File | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(
    existingSubmission?.artworkImageUrl || existingSubmission?.artworkThumbnailUrl || null
  );
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Shared form fields
  const [title, setTitle] = useState(existingSubmission?.title || '');
  const [description, setDescription] = useState(existingSubmission?.description || '');
  const [agreed, setAgreed] = useState(Boolean(existingSubmission));
  const [submitting, setSubmitting] = useState(false);

  // Fetch user's existing artworks when modal is open
  useEffect(() => {
    async function loadArtworks() {
      setLoadingArtworks(true);
      try {
        const list = await creatorProfileService.getMyArtworks();
        setMyArtworks(list || []);
        if (existingSubmission?.artworkId && list && list.length > 0) {
          const matched = list.find((a) => a.id === existingSubmission.artworkId);
          if (matched) {
            setSelectedArtwork(matched);
            setMode('existing');
          }
        }
      } catch {
        setMyArtworks([]);
      } finally {
        setLoadingArtworks(false);
      }
    }

    void loadArtworks();
  }, [existingSubmission?.artworkId]);

  // Filter artworks by search query
  const filteredArtworks = myArtworks.filter((art) =>
    art.title.toLowerCase().includes(artworkSearch.trim().toLowerCase())
  );

  // Pagination calculations (9 items per page)
  const totalArtworkPages = Math.max(1, Math.ceil(filteredArtworks.length / ARTWORKS_PAGE_SIZE));
  const paginatedArtworks = filteredArtworks.slice(
    (artworksPage - 1) * ARTWORKS_PAGE_SIZE,
    artworksPage * ARTWORKS_PAGE_SIZE
  );

  // Handle local file selection
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error(isVie ? 'Vui lòng chọn một tệp hình ảnh hợp lệ (PNG, JPG, WEBP).' : 'Please select an image file (PNG, JPG, WEBP).');
      return;
    }

    if (file.size > 25 * 1024 * 1024) {
      toast.error(isVie ? 'Dung lượng hình ảnh phải nhỏ hơn 25MB.' : 'Image size must be less than 25MB.');
      return;
    }

    setLocalFile(file);
    const preview = URL.createObjectURL(file);
    setLocalPreviewUrl(preview);

    if (!title.trim()) {
      const cleanName = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ');
      setTitle(cleanName.charAt(0).toUpperCase() + cleanName.slice(1));
    }
  };

  // Handle selecting an existing artwork
  const handleSelectExisting = (art: ArtworkDto) => {
    setSelectedArtwork(art);
    setTitle(art.title);
    setDescription(art.description || '');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!isCreator) {
      toast.error(
        isVie
          ? 'Chỉ có họa sĩ đã đăng ký mới có thể tham gia cuộc thi này. Vui lòng thiết lập hồ sơ họa sĩ của bạn.'
          : 'Only registered creators can participate in this contest. Please set up your creator profile.'
      );
      return;
    }

    if (mode === 'existing') {
      if (!selectedArtwork) {
        toast.error(isVie ? 'Vui lòng chọn một tác phẩm từ bộ sưu tập của bạn.' : 'Please select an artwork from your collection.');
        return;
      }
    } else {
      if (!localFile && !localPreviewUrl) {
        toast.error(isVie ? 'Vui lòng chọn một tệp tác phẩm từ máy tính của bạn.' : 'Please select an artwork file from your PC.');
        return;
      }
    }

    if (!title.trim()) {
      toast.error(isVie ? 'Vui lòng nhập tiêu đề cho tác phẩm.' : 'Please enter an artwork title.');
      return;
    }

    if (!agreed) {
      toast.error(isVie ? 'Bạn phải cam kết tác phẩm này là tác phẩm nguyên bản của mình.' : 'You must confirm that this artwork is your original creation.');
      return;
    }

    setSubmitting(true);
    try {
      let finalArtworkId: string | undefined = undefined;
      let finalImageUrl = '';

      if (mode === 'existing' && selectedArtwork) {
        finalArtworkId = selectedArtwork.id;
        finalImageUrl = selectedArtwork.imageUrl;
      } else if (localFile) {
        finalImageUrl = await creatorProfileService.uploadArtworkImage(
          localFile,
          isVie ? 'Đang tải bài dự thi lên' : 'Uploading contest entry'
        );
      } else if (isEditing && existingSubmission) {
        finalArtworkId = existingSubmission.artworkId;
        finalImageUrl = existingSubmission.artworkImageUrl || '';
      }

      let resultSub: EventSubmissionDto;

      if (isEditing && existingSubmission) {
        resultSub = await eventSubmissionService.updateSubmission(existingSubmission.id, {
          title: title.trim(),
          description: description.trim(),
          artworkId: mode === 'existing' ? finalArtworkId : undefined,
          imageUrl: mode === 'upload' && localFile ? finalImageUrl : undefined,
          thumbnailUrl: mode === 'upload' && localFile ? finalImageUrl : undefined,
          isAiGenerated: false,
        });

        toast.success(
          isVie
            ? 'Bài dự thi của bạn đã được cập nhật thành công!'
            : 'Your contest entry has been updated successfully!'
        );
      } else {
        resultSub = await eventSubmissionService.submitArtwork(eventId, {
          eventId,
          artworkId: finalArtworkId,
          title: title.trim(),
          description: description.trim(),
          imageUrl: finalImageUrl,
          thumbnailUrl: finalImageUrl,
          isAiGenerated: false,
        });

        toast.success(
          isVie
            ? 'Tác phẩm của bạn đã được gửi thành công đến cuộc thi!'
            : 'Your artwork has been submitted successfully to the contest!'
        );
      }

      onSuccess(resultSub);
      onClose();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error
          ? err.message
          : (isVie ? 'Không thể gửi tác phẩm. Vui lòng kiểm tra lại thông tin.' : 'Failed to submit artwork. Please check inputs.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (isJury) {
    return <SubmissionModalJuryNotice onClose={onClose} eventTitle={eventTitle} />;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="relative w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden rounded-2xl border border-[#E7E9EE] bg-white text-[#0B0D12] shadow-2xl">
        {/* Header */}
        <SubmissionModalHeader isEditing={isEditing} eventTitle={eventTitle} onClose={onClose} />

        {/* 2 Choices Navigation Tabs */}
        <SubmissionModalNav mode={mode} setMode={setMode} />

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto flex-1">
          {!isCreator && (
            <div className="rounded-xl border border-[#F79009]/35 bg-[#FEF3C7]/45 p-4 flex items-start gap-3">
              <AlertCircle size={18} className="text-[#B54708] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="m-0 text-xs font-semibold text-[#B54708]">
                  {isVie ? 'Yêu cầu có hồ sơ Họa sĩ' : 'Creator Profile Required'}
                </p>
                <p className="m-0 text-xs text-[#7A2E0E] leading-relaxed">
                  {isVie
                    ? 'Bài dự thi cuộc thi chỉ dành riêng cho các Họa sĩ. Vui lòng hoàn tất hồ sơ họa sĩ để nộp tranh.'
                    : 'Contest submissions are exclusively reserved for verified Creators. Please complete your creator profile to submit artwork.'}
                </p>
                <Link
                  href="/creator-setup"
                  className="inline-block text-xs font-semibold text-[#882221] underline mt-1 hover:text-[#701B1A]"
                >
                  {isVie ? 'Thiết lập hồ sơ Họa sĩ →' : 'Set up Creator Profile →'}
                </Link>
              </div>
            </div>
          )}

          {/* CHOICE 1: SELECT EXISTING ARTWORK */}
          {mode === 'existing' && (
            <SubmissionModalPortfolioPicker
              filteredArtworks={filteredArtworks}
              artworkSearch={artworkSearch}
              setArtworkSearch={setArtworkSearch}
              loadingArtworks={loadingArtworks}
              selectedArtwork={selectedArtwork}
              onSelectArtwork={handleSelectExisting}
              onDeselectArtwork={() => {
                setSelectedArtwork(null);
                setTitle('');
                setDescription('');
              }}
              artworksPage={artworksPage}
              setArtworksPage={setArtworksPage}
              totalArtworkPages={totalArtworkPages}
              paginatedArtworks={paginatedArtworks}
            />
          )}

          {/* CHOICE 2: UPLOAD FROM PC */}
          {mode === 'upload' && (
            <SubmissionModalFileUploader
              localPreviewUrl={localPreviewUrl}
              fileInputRef={fileInputRef}
              onFileChange={handleFileChange}
              onRemoveFile={() => {
                setLocalFile(null);
                setLocalPreviewUrl(null);
              }}
            />
          )}

          {/* Submission Details */}
          <div>
            <label className="block text-xs font-medium text-[#344054] mb-1.5">
              {isVie ? 'Tiêu đề tác phẩm' : 'Artwork Title'} <span className="text-[#F04438]">*</span>
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={isVie ? 'Ví dụ: Hộ Thần Tinh Tú xứ Sài Gòn' : 'e.g. Celestial Guardian of Neo-Saigon'}
              className="w-full rounded-xl border border-[#E7E9EE] bg-white px-3.5 py-2.5 text-sm text-[#0B0D12] placeholder-[#667085] focus:border-[#882221] focus:outline-none focus:ring-2 focus:ring-[#882221]/15"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#344054] mb-1.5">
              {isVie ? 'Tuyên ngôn nghệ thuật / Câu chuyện tác phẩm' : 'Artist Statement / Lore'}
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={isVie ? 'Mô tả quá trình sáng tác, kỹ thuật, thông điệp hoặc công cụ sử dụng…' : 'Describe your creative process, technique, storytelling, or tools used…'}
              className="w-full rounded-xl border border-[#E7E9EE] bg-white px-3.5 py-2.5 text-sm text-[#0B0D12] placeholder-[#667085] focus:border-[#882221] focus:outline-none focus:ring-2 focus:ring-[#882221]/15"
            />
          </div>

          {/* Originality Confirmation */}
          <div className="rounded-xl border border-[#E7E9EE] bg-[#F9FAFB] p-4 space-y-2.5">
            <div className="flex items-start gap-2.5">
              <ShieldAlert size={16} className="text-[#882221] shrink-0 mt-0.5" />
              <div className="text-xs text-[#667085] leading-relaxed">
                {isVie
                  ? 'Khi tham gia cuộc thi này, bạn xác nhận rằng tác phẩm này là tác phẩm nguyên bản 100% do chính bạn tạo ra, tuân thủ nghiêm ngặt thể lệ cuộc thi và các quy định về bản quyền.'
                  : 'By entering this contest, you certify that this artwork is 100% original work created by you, adhering strictly to contest rules and copyright regulations.'}
              </div>
            </div>

            <label className="flex items-center gap-2.5 pt-0.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                style={{ accentColor: '#882221' }}
                className="size-4 rounded border-[#D0D5DD] cursor-pointer"
              />
              <span className="text-xs font-medium text-[#0B0D12]">
                {isVie
                  ? 'Tôi xác nhận đây là tác phẩm nguyên bản của tôi và chấp nhận thể lệ chính thức của cuộc thi.'
                  : 'I verify this is my original work and accept the official competition rules.'}
              </span>
            </label>
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#F0F1F4]">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#E7E9EE] bg-white px-4 py-2.5 text-xs font-semibold text-[#0B0D12] hover:bg-[#F9FAFB] transition cursor-pointer"
            >
              {isVie ? 'Hủy bỏ' : 'Cancel'}
            </button>

            <button
              type="submit"
              disabled={submitting || !isCreator}
              className="inline-flex items-center gap-2 rounded-xl bg-[#882221] px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#701B1A] active:scale-[0.99] disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
            >
              {submitting ? (
                <>
                  <div className="size-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                  <span>
                    {isEditing
                      ? (isVie ? 'Đang cập nhật…' : 'Updating…')
                      : (isVie ? 'Đang gửi…' : 'Submitting…')}
                  </span>
                </>
              ) : (
                <>
                  <UploadCloud size={15} />
                  <span>
                    {isEditing
                      ? (isVie ? 'Cập nhật bài thi' : 'Update Entry')
                      : (isVie ? 'Nộp tác phẩm' : 'Submit Artwork')}
                  </span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
