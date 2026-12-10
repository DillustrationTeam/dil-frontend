'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import {
  Maximize2,
  Tag,
  Bot,
  User,
  Calendar,
  Sparkles,
  X,
  ImageOff,
} from 'lucide-react';
import { ArtworkInspectionDetailDto } from '@/features/admin/types/moderation.types';
import { useLanguage } from '@/context/language-context';
import { formatUniformDate } from '@/lib/date-utils';

interface ArtworkPreviewCardProps {
  artwork: ArtworkInspectionDetailDto;
}

export function ArtworkPreviewCard({ artwork }: ArtworkPreviewCardProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  const [showLightbox, setShowLightbox] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [prevImageUrl, setPrevImageUrl] = useState(artwork.imageUrl);
  const [avatarError, setAvatarError] = useState(false);
  const [prevAvatarUrl, setPrevAvatarUrl] = useState(artwork.creatorAvatarUrl);

  if (artwork.imageUrl !== prevImageUrl) {
    setPrevImageUrl(artwork.imageUrl);
    setImageError(false);
  }
  if (artwork.creatorAvatarUrl !== prevAvatarUrl) {
    setPrevAvatarUrl(artwork.creatorAvatarUrl);
    setAvatarError(false);
  }

  const formatShortId = (id: string) => {
    if (!id) return '#ART-0000';
    const parts = id.split('-');
    const lastPart = parts[parts.length - 1];
    return `#ART-${lastPart.substring(lastPart.length - 4).toUpperCase()}`;
  };

  const formatFileSize = (bytes?: number | null) => {
    if (bytes == null || !Number.isFinite(bytes) || bytes <= 0) return isVie ? 'Chưa có dữ liệu' : 'No data';
    if (bytes >= 1048576) {
      return `${(bytes / 1048576).toFixed(1)}MB`;
    }
    return `${(bytes / 1024).toFixed(0)}KB`;
  };

  return (
    <div className="glass-container bg-[#FFFCF6]/85 backdrop-blur-[32px] border border-[#221E1A]/10 rounded-[28px] p-6 space-y-5">
      {/* Title & Header */}
      <div className="flex items-center justify-between">
        <div>
          <span className="text-[10px] font-mono text-[#6E6459] uppercase font-bold tracking-wider block">
            {isVie ? 'Chi tiết Kiểm tra' : 'Detailed Inspection'}
          </span>
          <h3 className="font-h1 font-bold text-[#241F1A] text-base flex items-center gap-2">
            <span>{isVie ? 'Kiểm tra Tác phẩm' : 'Artwork Inspection'}</span>
            <span className="font-mono text-[#8C3718]">
              {formatShortId(artwork.artworkId)}
            </span>
          </h3>
        </div>

        {artwork.isAiGenerated && (
          <span className="px-2.5 py-1 rounded-full bg-[#5F3F86]/20 text-[#5F3F86] text-[10px] font-bold border border-[#5F3F86]/40 flex items-center gap-1">
            <Bot className="w-3 h-3" />
            <span>{isVie ? 'Được đánh dấu là ảnh AI' : 'Marked as AI Generated'}</span>
          </span>
        )}
      </div>

      {/* Main Image Container */}
      <div className="w-full h-72 sm:h-80 bg-[#E5D8C2] rounded-2xl border border-[#221E1A]/10 relative overflow-hidden group">
        {artwork.imageUrl && !imageError ? (
          <>
            <Image
              src={artwork.imageUrl}
              alt={artwork.title}
              fill
              sizes="(max-width: 768px) 100vw, 50vw"
              className="object-cover transition-transform duration-300 group-hover:scale-105"
              unoptimized
              onError={() => setImageError(true)}
            />
            {/* Hover overlay with zoom button */}
            <div className="absolute inset-0 bg-[#F0E7D8] opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
              <button
                type="button"
                onClick={() => setShowLightbox(true)}
                className="px-4 py-2 rounded-xl bg-[#E5D8C2] backdrop-blur-md text-[#241F1A] font-bold text-xs flex items-center gap-2 border border-[#221E1A]/20 hover:bg-[#F0E7D8]/90 transition-all cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>{isVie ? 'Xem ảnh độ phân giải gốc' : 'View Full Resolution'}</span>
              </button>
            </div>
          </>
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-[#A8321C] space-y-2 p-4 text-center">
            {imageError ? (
              <>
                <ImageOff className="w-8 h-8 opacity-75 text-[#A8321C]" />
                <span className="text-xs font-semibold text-[#A8321C]">
                  {isVie
                    ? 'Hình ảnh bị hỏng hoặc liên kết không truy cập được'
                    : 'Image corrupted or inaccessible URL'}
                </span>
                <span className="text-[10px] text-[#6E6459] max-w-xs truncate">
                  {artwork.imageUrl}
                </span>
              </>
            ) : (
              <>
                <Sparkles className="w-8 h-8 opacity-50 text-[#8C3718]" />
                <span className="text-xs text-[#8C3718]">
                  {isVie ? 'Không có ảnh xem trước' : 'No image preview available'}
                </span>
              </>
            )}
          </div>
        )}

        {/* Resolution & File Size overlay badge */}
        <div className="absolute bottom-3 left-3 px-3 py-1 bg-[#F0E7D8]/75 backdrop-blur-md rounded-full text-[10px] text-[#241F1A] font-mono border border-[#221E1A]/10 flex items-center gap-2 shadow-lg">
          <span>{isVie ? 'Độ phân giải:' : 'Res:'} {artwork.resolution?.trim() || (isVie ? 'Chưa có' : 'N/A')}</span>
          <span>•</span>
          <span>{isVie ? 'Kích thước:' : 'Size:'} {formatFileSize(artwork.fileSizeBytes)}</span>
        </div>
      </div>

      {/* Artwork Meta: Title & Description */}
      <div className="space-y-1">
        <h4 className="font-h1 font-bold text-[#241F1A] text-sm">{artwork.title}</h4>
        {artwork.description && (
          <p className="text-xs text-[#6E6459] leading-relaxed line-clamp-2">
            {artwork.description}
          </p>
        )}
      </div>

      {/* Creator Profile snippet */}
      <div className="flex items-center justify-between p-3 rounded-xl bg-[#F0E7D8] border border-[#221E1A]/10 text-xs">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-[#A8321C]/20 border border-[#A8321C]/40 overflow-hidden relative shrink-0 flex items-center justify-center text-[#A8321C]">
            {artwork.creatorAvatarUrl && !avatarError ? (
              <Image
                src={artwork.creatorAvatarUrl}
                alt={artwork.creatorName}
                fill
                sizes="36px"
                className="object-cover"
                unoptimized
                onError={() => setAvatarError(true)}
              />
            ) : (
              <User className="w-4 h-4" />
            )}
          </div>
          <div>
            <span className="font-bold text-[#241F1A] block font-body">
              {artwork.creatorName}
            </span>
            <span className="text-[10px] text-[#6E6459] block">
              @{artwork.creatorUsername || 'creator'}
            </span>
          </div>
        </div>

        <div className="text-right text-[10px] text-[#6E6459]">
          <span className="flex items-center gap-1 justify-end">
            <Calendar className="w-3 h-3" />
            <span>
              {artwork.createdAt
                ? formatUniformDate(artwork.createdAt)
                : 'Recent'}
            </span>
          </span>
          {(artwork.categoryName || artwork.style) && (
            <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-[#B24A26]/15 border border-[#B24A26]/30 font-semibold text-[#8C3718] text-[10px]">
              {artwork.categoryName || artwork.style}
            </span>
          )}
        </div>
      </div>

      {/* Stored artwork tags do not include AI provenance. */}
      <div className="space-y-2 pt-1 border-t border-[#221E1A]/10">
        <div className="flex items-center gap-1.5 text-[10px] text-[#6E6459] font-bold uppercase tracking-wider">
          <Tag className="w-3 h-3" />
          <span>{isVie ? 'Tags của tác phẩm' : 'Artwork Tags'}</span>
        </div>

        <div className="flex flex-wrap gap-2 text-[11px]">
          {artwork.tags && artwork.tags.length > 0 ? (
            artwork.tags.map((tag) => (
              <span
                key={tag.tagId || tag.name}
                className="px-3 py-1 rounded-full bg-[#8C3718]/15 text-[#8C3718] font-bold border border-[#8C3718]/20 hover:bg-[#8C3718]/25 transition-colors"
              >
                #{tag.name}
              </span>
            ))
          ) : (
            <span className="text-[#6E6459]">{isVie ? 'Chưa gắn tag' : 'No tags assigned'}</span>
          )}

          {/* AI generated status pill */}
          <span
            className={`px-3 py-1 rounded-full font-bold border text-[10px] flex items-center gap-1 ${
              artwork.isAiGenerated
                ? 'bg-[#5F3F86]/20 text-[#5F3F86] border-[#5F3F86]/40'
                : 'bg-[#2F6B63]/20 text-[#2F6B63] border-[#2F6B63]/40'
            }`}
          >
            <Bot className="w-3 h-3" />
            <span>
              {artwork.isAiGenerated
                ? (isVie ? 'Được đánh dấu là ảnh AI' : 'Flagged as AI-generated')
                : (isVie ? 'Chưa đánh dấu là ảnh AI' : 'Not flagged as AI')}
            </span>
          </span>
        </div>
      </div>

      {/* Fullscreen Lightbox Modal */}
      {showLightbox && (
        <div
          className="fixed inset-0 z-50 bg-[#F0E7D8]/90 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => setShowLightbox(false)}
        >
          <button
            type="button"
            onClick={() => setShowLightbox(false)}
            className="absolute top-6 right-6 w-10 h-10 rounded-full bg-[#F0E7D8] hover:bg-[#F0E7D8] text-[#241F1A] flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <div
            className="max-w-5xl max-h-[85vh] w-full h-full relative"
            onClick={(e) => e.stopPropagation()}
          >
            {artwork.imageUrl && (
              <Image
                src={artwork.imageUrl}
                alt={artwork.title}
                fill
                className="object-contain"
                unoptimized
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
