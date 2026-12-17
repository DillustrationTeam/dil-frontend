'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import {
  Maximize2,
  Tag,
  Bot,
  User,
  Sparkles,
  X,
  ImageOff,
} from 'lucide-react';
import { ArtworkInspectionDetailDto } from '@/features/admin/types/moderation.types';
import { useLanguage } from '@/context/language-context';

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
    <div className="sec">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 10 }}>
        <h4 style={{ margin: 0 }}>
          {isVie ? 'Xem trước tác phẩm' : 'Artwork Preview'} · <span className="mono">{formatShortId(artwork.artworkId)}</span>
        </h4>
        {artwork.isAiGenerated && (
          <span className="st o" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <Bot className="w-3 h-3" />
            {isVie ? 'Ảnh AI' : 'AI Generated'}
          </span>
        )}
      </div>

      {/* Main Image Container */}
      <div
        className="art md group"
        style={{ maxWidth: 440, borderRadius: 12, border: '1px solid var(--line)' }}
      >
        {artwork.imageUrl && !imageError ? (
          <>
            <Image
              src={artwork.imageUrl}
              alt={artwork.title}
              fill
              sizes="(max-width: 768px) 100vw, 440px"
              className="object-cover transition-transform duration-300 group-hover:scale-105"
              unoptimized
              onError={() => setImageError(true)}
            />
            <div className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
              <button
                type="button"
                onClick={() => setShowLightbox(true)}
                className="btn sm"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>{isVie ? 'Xem độ phân giải gốc' : 'View Full Resolution'}</span>
              </button>
            </div>
          </>
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-center p-4" style={{ color: 'var(--red)' }}>
            {imageError ? (
              <>
                <ImageOff className="w-7 h-7 opacity-75" />
                <span style={{ fontSize: 12.5, fontWeight: 600, marginTop: 6 }}>
                  {isVie ? 'Hình ảnh bị hỏng hoặc không truy cập được' : 'Image corrupted or inaccessible URL'}
                </span>
              </>
            ) : (
              <>
                <Sparkles className="w-7 h-7 opacity-50" style={{ color: 'var(--accent)' }} />
                <span className="muted" style={{ fontSize: 12.5, marginTop: 6 }}>
                  {isVie ? 'Không có hình ảnh xem trước' : 'No preview image'}
                </span>
              </>
            )}
          </div>
        )}

        {/* Resolution & File Size overlay badge */}
        <div className="aib" style={{ top: 'auto', bottom: 8, left: 8 }}>
          <span>{isVie ? 'Độ phân giải:' : 'Res:'} {artwork.resolution?.trim() || (isVie ? 'Chưa có' : 'N/A')}</span>
          <span> · </span>
          <span>{isVie ? 'Kích thước:' : 'Size:'} {formatFileSize(artwork.fileSizeBytes)}</span>
        </div>
      </div>

      {/* Artwork Meta: Title & Description */}
      <div className="space-y-1">
        <h4 style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink)', margin: 0 }}>{artwork.title}</h4>
        {artwork.description && (
          <p className="text-xs text-[#6E6459] leading-relaxed line-clamp-2">
            {artwork.description}
          </p>
        )}
      </div>

      {/* Creator identity — icon + name only */}
      <div className="flex items-center gap-3 p-3 rounded-xl bg-white border border-[#221E1A]/10 text-xs">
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
        <span style={{ fontWeight: 600, color: 'var(--ink)' }}>{artwork.creatorName}</span>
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
