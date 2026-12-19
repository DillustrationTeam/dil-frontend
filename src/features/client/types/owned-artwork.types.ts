export type OwnedArtworkSourceType = 'Auction' | 'Commission' | 'Trade';

export interface OwnedMilestonePreviewDto {
  id: string;
  sequence: number;
  title: string;
  status: string;
  previewUrl?: string | null;
}

export interface OwnedArtworkDto {
  id: string;
  title: string;
  thumbnailUrl: string;
  imageUrl: string;
  sourceType: OwnedArtworkSourceType;
  sourceId?: string | null;
  sourceDetailUrl?: string | null;
  creatorId?: string | null;
  creatorName: string;
  creatorAvatarUrl?: string | null;
  acquiredAt: string;
  price?: number | null;
  certificateNumber?: string | null;
  downloadUrl?: string | null;
  exclusiveBadge?: string | null;
  milestonePreviews?: OwnedMilestonePreviewDto[] | null;
}

export type OwnedArtworkFilterType = 'ALL' | 'Auction' | 'Commission' | 'Trade';

export type OwnedArtworkSortType =
  | 'NEWEST'
  | 'OLDEST'
  | 'PRICE_HIGH'
  | 'PRICE_LOW'
  | 'TITLE_AZ';

