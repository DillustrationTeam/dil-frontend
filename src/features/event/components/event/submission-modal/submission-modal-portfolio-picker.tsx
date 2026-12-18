'use client';

import React from 'react';
import { Search, Image as ImageIcon, Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { useLanguage } from '@/context/language-context';
import type { ArtworkDto } from '@/features/creator-studio/types/creator-profile.types';

interface SubmissionModalPortfolioPickerProps {
  filteredArtworks: ArtworkDto[];
  artworkSearch: string;
  setArtworkSearch: (q: string) => void;
  loadingArtworks: boolean;
  selectedArtwork: ArtworkDto | null;
  onSelectArtwork: (art: ArtworkDto) => void;
  onDeselectArtwork: () => void;
  artworksPage: number;
  setArtworksPage: React.Dispatch<React.SetStateAction<number>>;
  totalArtworkPages: number;
  paginatedArtworks: ArtworkDto[];
}

export function SubmissionModalPortfolioPicker({
  filteredArtworks,
  artworkSearch,
  setArtworkSearch,
  loadingArtworks,
  selectedArtwork,
  onSelectArtwork,
  onDeselectArtwork,
  artworksPage,
  setArtworksPage,
  totalArtworkPages,
  paginatedArtworks,
}: SubmissionModalPortfolioPickerProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <label className="text-xs font-medium text-[#344054]">
          {isVie ? 'Chọn một tác phẩm từ bộ sưu tập của bạn' : 'Select an Artwork from Your Portfolio'}{' '}
          <span className="text-[#F04438]">*</span>
        </label>
        {filteredArtworks.length > 0 && (
          <span className="text-xs text-[#667085]">
            {filteredArtworks.length} {isVie ? 'tác phẩm' : (filteredArtworks.length === 1 ? 'artwork' : 'artworks')} {isVie ? 'được tìm thấy' : 'found'}
          </span>
        )}
      </div>

      {/* Search filter for fast navigation */}
      <div className="relative">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#667085]" />
        <input
          type="text"
          value={artworkSearch}
          onChange={(e) => {
            setArtworkSearch(e.target.value);
            setArtworksPage(1);
          }}
          placeholder={isVie ? 'Tìm kiếm tác phẩm theo tiêu đề…' : 'Search artworks by title…'}
          className="w-full rounded-xl border border-[#E7E9EE] bg-white pl-9 pr-3 py-2 text-xs text-[#0B0D12] placeholder-[#667085] focus:border-[#882221] focus:outline-none focus:ring-2 focus:ring-[#882221]/15"
        />
      </div>

      {loadingArtworks ? (
        <div className="flex items-center justify-center p-12 rounded-xl border border-[#E7E9EE] bg-[#F9FAFB]">
          <div className="size-6 animate-spin rounded-full border-2 border-[#882221] border-t-transparent" />
        </div>
      ) : filteredArtworks.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#E7E9EE] p-8 text-center bg-[#F9FAFB]">
          <ImageIcon size={30} className="mx-auto text-[#98A2B3] mb-2" />
          <p className="text-xs text-[#667085] mb-2.5">
            {isVie ? 'Không tìm thấy tác phẩm nào phù hợp.' : 'No matching artworks found.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setArtworkSearch('');
              setArtworksPage(1);
            }}
            className="text-xs font-semibold text-[#882221] hover:underline cursor-pointer"
          >
            {isVie ? 'Xóa bộ lọc tìm kiếm' : 'Clear search filter'}
          </button>
        </div>
      ) : (
        <>
          {/* Grid: 3 columns x 3 rows = 9 artworks per page */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {paginatedArtworks.map((art) => {
              const isSelected = selectedArtwork?.id === art.id;
              return (
                <div
                  key={art.id}
                  onClick={() => onSelectArtwork(art)}
                  className={`group relative aspect-[4/3] rounded-xl overflow-hidden border-2 cursor-pointer transition-all ${
                    isSelected
                      ? 'border-[#882221] shadow-[0_0_0_3px_rgba(136,34,33,0.16)] scale-[0.98]'
                      : 'border-[#E7E9EE] hover:border-[#D0D5DD]'
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={art.imageUrl} alt={art.title} className="size-full object-cover" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />

                  <div className="absolute bottom-2 left-2.5 right-2.5 text-left">
                    <p className="m-0 text-xs font-semibold text-white line-clamp-1 drop-shadow-xs">
                      {art.title}
                    </p>
                  </div>

                  {isSelected && (
                    <div className="absolute top-2 right-2 size-6 rounded-full bg-[#882221] text-white flex items-center justify-center shadow-md">
                      <Check size={14} className="stroke-[3]" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Pagination Controls */}
          {totalArtworkPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E7E9EE] mt-2">
              <span className="text-xs text-[#667085]">
                {isVie
                  ? `Trang ${artworksPage} / ${totalArtworkPages} (${filteredArtworks.length} tác phẩm, 9 mỗi trang)`
                  : `Page ${artworksPage} of ${totalArtworkPages} (${filteredArtworks.length} artworks, 9 per page)`}
              </span>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={artworksPage <= 1}
                  onClick={() => setArtworksPage((p) => Math.max(1, p - 1))}
                  className="flex items-center gap-1 rounded-lg border border-[#E7E9EE] bg-white px-2.5 py-1 text-xs font-medium text-[#0B0D12] hover:bg-[#F9FAFB] disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                >
                  <ChevronLeft size={14} />
                  <span>{isVie ? 'Trước' : 'Prev'}</span>
                </button>

                <div className="flex items-center gap-1">
                  {Array.from({ length: totalArtworkPages }, (_, i) => i + 1).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setArtworksPage(p)}
                      className={`size-6 rounded-md text-xs font-semibold transition cursor-pointer ${
                        artworksPage === p
                          ? 'bg-[#882221] text-white'
                          : 'text-[#667085] hover:bg-[#F9FAFB] hover:text-[#0B0D12]'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={artworksPage >= totalArtworkPages}
                  onClick={() => setArtworksPage((p) => Math.min(totalArtworkPages, p + 1))}
                  className="flex items-center gap-1 rounded-lg border border-[#E7E9EE] bg-white px-2.5 py-1 text-xs font-medium text-[#0B0D12] hover:bg-[#F9FAFB] disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                >
                  <span>{isVie ? 'Tiếp' : 'Next'}</span>
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Selected Artwork Quick Indicator */}
      {selectedArtwork && (
        <div className="flex items-center justify-between rounded-xl border border-[#882221]/25 bg-[#F7ECEC] px-3.5 py-2 text-xs text-[#0B0D12]">
          <div className="flex items-center gap-2.5 min-w-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={selectedArtwork.imageUrl}
              alt={selectedArtwork.title}
              className="size-8 rounded-lg object-cover border border-[#E7E9EE] shrink-0"
            />
            <div className="min-w-0">
              <span className="text-[10px] font-semibold text-[#882221] block">
                {isVie ? 'Tác phẩm đã chọn' : 'Selected Artwork'}
              </span>
              <p className="m-0 font-semibold truncate text-[#0B0D12]">{selectedArtwork.title}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onDeselectArtwork}
            className="text-xs font-medium text-[#667085] hover:text-[#D92D20] transition ml-2 shrink-0 cursor-pointer"
          >
            {isVie ? 'Bỏ chọn' : 'Deselect'}
          </button>
        </div>
      )}
    </div>
  );
}
