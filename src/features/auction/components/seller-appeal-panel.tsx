'use client';

import React, { useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { AlertTriangle, CheckCircle2, Clock3, ImagePlus, Send, Video, X } from 'lucide-react';
import { formatUniformDateTime } from '@/lib/date-utils';
import { auctionError, auctionService } from '../services/auction.service';
import type { AuctionDeliveryDto } from '../types/auction.types';

const MAX_APPEAL_IMAGES = 5;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_VIDEO_BYTES = 80 * 1024 * 1024;
const MIN_REASON_LENGTH = 10;
/** Hạn người bán được gửi bằng chứng kháng cáo, tính từ lúc người mua mở khiếu nại. */
const APPEAL_WINDOW_HOURS = 24;

const STATUS_LABEL: Record<string, string> = {
  Pending: 'Đã gửi · đang chờ Ban quản trị phân xử',
  Accepted: 'Bằng chứng kháng cáo được chấp nhận',
  Rejected: 'Bằng chứng kháng cáo không được chấp nhận',
};

interface PickedImage {
  url: string;
  name: string;
  preview: string;
}

/**
 * Khối kháng cáo dành cho NGƯỜI BÁN ngay khi người mua mở khiếu nại giao nhận.
 * - Khiếu nại đang mở: gửi lý do + tối đa 5 ảnh + 1 video (POST /auctions/{id}/delivery/appeal)
 *   trong hạn 24 giờ kể từ lúc khiếu nại được mở.
 * - Quá 24 giờ mà chưa gửi: quyền quyết định hoàn toàn thuộc về Ban quản trị.
 * - Đã gửi: hiện trạng thái + bằng chứng đã gửi; Admin phân xử xong sẽ có kết luận.
 * - Mỗi đơn chỉ kháng cáo 1 lần (backend chặn).
 */
export function SellerDisputeAppealPanel({
  auctionId,
  delivery,
  onUpdated,
}: {
  auctionId: string;
  delivery: AuctionDeliveryDto;
  onUpdated?: () => void;
}) {
  const status = delivery.sellerAppealStatus ?? null;
  const disputeOpen = delivery.status === 'Disputed' && !delivery.disputeResolvedAt;
  const openedAtMs = delivery.disputeOpenedAt ? new Date(delivery.disputeOpenedAt).getTime() : null;
  const deadlineMs = openedAtMs != null ? openedAtMs + APPEAL_WINDOW_HOURS * 3600 * 1000 : null;
  const expired = deadlineMs != null && Date.now() > deadlineMs;
  const hoursLeft = deadlineMs != null ? Math.max(0, Math.ceil((deadlineMs - Date.now()) / 3600000)) : null;
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [images, setImages] = useState<PickedImage[]>([]);
  const [video, setVideo] = useState<{ url: string; name: string } | null>(null);
  const [uploading, setUploading] = useState<'image' | 'video' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);

  // Không có khiếu nại đang mở và cũng chưa từng gửi kháng cáo → không có gì để hiển thị.
  if (!status && !disputeOpen) return null;

  const handleImagesPicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (picked.length === 0) return;

    const room = MAX_APPEAL_IMAGES - images.length;
    if (room <= 0) {
      setError(`Chỉ được đính kèm tối đa ${MAX_APPEAL_IMAGES} ảnh bằng chứng.`);
      return;
    }
    const accepted = picked.slice(0, room);
    for (const file of accepted) {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        setError('Chỉ nhận ảnh JPG, PNG hoặc WebP.');
        return;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        setError('Mỗi ảnh bằng chứng tối đa 8MB.');
        return;
      }
    }

    try {
      setUploading('image');
      setError(null);
      const res = await auctionService.uploadDisputeMedia(auctionId, { images: accepted });
      setImages((prev) => [
        ...prev,
        ...res.images.map((img, index) => ({
          url: img.fileUrl,
          name: img.fileName,
          preview: URL.createObjectURL(accepted[index] ?? accepted[0]),
        })),
      ]);
    } catch (err) {
      setError(auctionError(err) || 'Không tải được ảnh bằng chứng.');
    } finally {
      setUploading(null);
    }
  };

  const handleVideoPicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (video) {
      setError('Chỉ đính kèm được 1 video bằng chứng.');
      return;
    }
    if (file.size > MAX_VIDEO_BYTES) {
      setError('Video bằng chứng tối đa 80MB.');
      return;
    }

    try {
      setUploading('video');
      setError(null);
      const res = await auctionService.uploadDisputeMedia(auctionId, { video: file });
      if (!res.videoUrl) {
        setError('Không tải được video bằng chứng.');
        return;
      }
      setVideo({ url: res.videoUrl, name: file.name });
    } catch (err) {
      setError(auctionError(err) || 'Không tải được video bằng chứng.');
    } finally {
      setUploading(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < MIN_REASON_LENGTH) {
      setError(`Lý do kháng cáo phải có ít nhất ${MIN_REASON_LENGTH} ký tự.`);
      return;
    }

    try {
      setSubmitting(true);
      setError(null);
      await auctionService.submitDeliveryAppeal(auctionId, {
        reason: reason.trim(),
        imageUrls: images.map((img) => img.url),
        videoUrl: video?.url ?? null,
      });
      toast.success('Đã gửi kháng cáo tới Ban quản trị.');
      setOpen(false);
      setReason('');
      setImages([]);
      setVideo(null);
      onUpdated?.();
    } catch (err) {
      setError(auctionError(err) || 'Không gửi được kháng cáo.');
    } finally {
      setSubmitting(false);
    }
  };

  const sentImages = delivery.sellerAppealImageUrls ?? [];

  return (
    <div className="reveal mt-[18px] space-y-3 rounded-3xl border border-[#8A6A1F]/35 bg-[#8A6A1F]/5 p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-h1 text-sm font-bold text-[#241F1A]">
            Kháng cáo khiếu nại giao nhận
          </h3>
          <p className="text-xs text-outline">
            Dành cho người bán · gửi lý do kèm bằng chứng trong {APPEAL_WINDOW_HOURS} giờ kể từ khi
            người mua khiếu nại để Ban quản trị xem xét khi phân xử.
          </p>
        </div>
        {status ? (
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold ${
              status === 'Accepted'
                ? 'bg-[#2F6B63]/15 text-[#2F6B63]'
                : status === 'Rejected'
                  ? 'bg-[#A8321C]/15 text-[#A8321C]'
                  : 'bg-[#8A6A1F]/15 text-[#8A6A1F]'
            }`}
          >
            {status === 'Accepted' ? (
              <CheckCircle2 size={14} />
            ) : status === 'Rejected' ? (
              <AlertTriangle size={14} />
            ) : (
              <Clock3 size={14} />
            )}
            {STATUS_LABEL[status] ?? status}
          </span>
        ) : null}
      </div>

      {status ? (
        <div className="space-y-2 rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] p-3.5 text-xs">
          <p className="text-[#241F1A]">
            <span className="text-outline">Lý do: </span>
            {delivery.sellerAppealReason}
          </p>
          {delivery.sellerAppealAt ? (
            <p className="text-outline">
              Gửi lúc {formatUniformDateTime(delivery.sellerAppealAt)}
            </p>
          ) : null}

          {sentImages.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {sentImages.map((url, idx) => (
                <a
                  key={url}
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className="relative block h-16 w-16 overflow-hidden rounded-lg border border-[#221E1A]/10"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt={`Bằng chứng kháng cáo ${idx + 1}`} className="h-full w-full object-cover" />
                </a>
              ))}
            </div>
          )}
          {delivery.sellerAppealVideoUrl && (
            <a
              href={delivery.sellerAppealVideoUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[#8A6A1F] underline"
            >
              <Video size={13} /> Video bằng chứng
            </a>
          )}

          {delivery.sellerAppealResolvedAt && delivery.sellerAppealResolvedNote ? (
            <div className="border-t border-[#221E1A]/10 pt-2">
              <p className="font-semibold text-[#241F1A]">
                Kết luận của Ban quản trị ·{' '}
                {formatUniformDateTime(delivery.sellerAppealResolvedAt)}
              </p>
              <p className="mt-1 whitespace-pre-wrap text-[#241F1A]">
                {delivery.sellerAppealResolvedNote}
              </p>
              {status === 'Accepted' && (
                <p className="mt-1 text-[#2F6B63]">
                  Án phạt liên quan tới phiên này (nếu có) đã được thu hồi.
                </p>
              )}
            </div>
          ) : null}
        </div>
      ) : expired ? (
        <div className="rounded-2xl border border-[#A8321C]/30 bg-[#A8321C]/5 p-3.5 text-xs text-[#241F1A]">
          <p className="flex items-center gap-1.5 font-semibold text-[#A8321C]">
            <AlertTriangle size={14} /> Đã quá {APPEAL_WINDOW_HOURS} giờ kể từ khi người mua khiếu nại
          </p>
          <p className="mt-1 text-outline">
            Bạn chưa gửi bằng chứng kháng cáo trong thời hạn nên quyền quyết định hoàn toàn thuộc về
            Ban quản trị. Kết quả phân xử sẽ hiện tại đây.
          </p>
        </div>
      ) : !open ? (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#8A6A1F]/40 bg-[#8A6A1F]/10 px-4 py-2 text-xs font-semibold text-[#8A6A1F] transition hover:bg-[#8A6A1F]/20"
          >
            <Send size={14} /> Gửi kháng cáo
          </button>
          {deadlineMs != null ? (
            <span className="text-[11.5px] text-outline">
              Còn {hoursLeft} giờ để gửi bằng chứng (hạn {formatUniformDateTime(new Date(deadlineMs).toISOString())})
            </span>
          ) : null}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3 rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] p-3.5">
          <div>
            <label htmlFor="appeal-reason" className="mb-1 block text-xs font-semibold text-[#241F1A]">
              Lý do kháng cáo <span className="text-[#A8321C]">*</span>
            </label>
            <textarea
              id="appeal-reason"
              rows={3}
              maxLength={1000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ví dụ: Ảnh biên lai và video đóng gói cho thấy tranh nguyên vẹn; người mua nhận sai thời điểm…"
              className="w-full rounded-xl border border-[#221E1A]/10 bg-[#F0E7D8] p-2.5 text-xs text-[#241F1A] placeholder:text-[#746A5F] focus:border-[#8A6A1F]/30 focus:outline-none"
            />
            <p className="mt-1 text-right text-[11px] text-outline">{reason.length}/1000 ký tự</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={imageInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              className="hidden"
              onChange={(e) => void handleImagesPicked(e)}
            />
            <button
              type="button"
              disabled={uploading !== null || images.length >= MAX_APPEAL_IMAGES}
              onClick={() => imageInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-[#8A6A1F]/40 bg-[#8A6A1F]/5 px-3 py-2 text-[11.5px] font-semibold text-[#8A6A1F] transition hover:bg-[#8A6A1F]/10 disabled:opacity-50"
            >
              <ImagePlus size={14} />
              {uploading === 'image'
                ? 'Đang tải ảnh…'
                : `Thêm ảnh (${images.length}/${MAX_APPEAL_IMAGES})`}
            </button>

            <input
              ref={videoInputRef}
              type="file"
              accept="video/mp4,video/webm,video/quicktime,video/x-m4v"
              className="hidden"
              onChange={(e) => void handleVideoPicked(e)}
            />
            <button
              type="button"
              disabled={uploading !== null || Boolean(video)}
              onClick={() => videoInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-[#8A6A1F]/40 bg-[#8A6A1F]/5 px-3 py-2 text-[11.5px] font-semibold text-[#8A6A1F] transition hover:bg-[#8A6A1F]/10 disabled:opacity-50"
            >
              <Video size={14} />
              {uploading === 'video' ? 'Đang tải video…' : video ? 'Đã chọn video' : 'Thêm video'}
            </button>
          </div>

          {(images.length > 0 || video) && (
            <div className="flex flex-wrap items-center gap-2">
              {images.map((img) => (
                <span key={img.url} className="relative block h-16 w-16 overflow-hidden rounded-lg border border-[#221E1A]/10">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img.preview} alt={img.name} className="h-full w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setImages((prev) => prev.filter((x) => x.url !== img.url))}
                    aria-label="Xoá ảnh"
                    className="absolute right-0.5 top-0.5 rounded-full bg-[#241F1A]/70 p-0.5 text-white"
                  >
                    <X size={11} />
                  </button>
                </span>
              ))}
              {video && (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#221E1A]/10 bg-[#F0E7D8] px-2 py-1.5 text-[11.5px] text-[#241F1A]">
                  <Video size={12} /> {video.name}
                  <button type="button" onClick={() => setVideo(null)} aria-label="Xoá video">
                    <X size={12} />
                  </button>
                </span>
              )}
            </div>
          )}

          {error && (
            <p className="rounded-lg border border-[#A8321C]/40 bg-[#A8321C]/10 px-2.5 py-2 text-[11.5px] text-[#A8321C]">
              {error}
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={submitting || uploading !== null}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#8A6A1F]/15 px-4 py-2 text-xs font-bold text-[#241F1A] transition hover:brightness-110 disabled:opacity-50"
            >
              <Send size={14} /> {submitting ? 'Đang gửi…' : 'Gửi kháng cáo'}
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                setOpen(false);
                setError(null);
              }}
              className="rounded-xl border border-[#221E1A]/10 px-3 py-2 text-xs text-outline transition hover:text-[#241F1A]"
            >
              Huỷ
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
