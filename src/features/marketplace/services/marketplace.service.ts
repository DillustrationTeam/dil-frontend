import { apiClient } from '@/lib/api-client';
import { ApiResponse } from '@/types/api.types';
import { ArtworkDto, CreatorProfileDto } from '@/features/creator-studio/types/creator-profile.types';

export interface MarketplaceArtwork extends ArtworkDto {
  creatorName?: string;
  creatorHeadline?: string | null;
  creatorRating?: number;
  availableSlots?: number;
  style?: string | null;
  categoryId?: string | null;
  categoryName?: string | null;
  licenseType?: string;
  startingPrice?: number | null;
  likeCount?: number;
}

export interface BannerDto {
  id: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  ctaLabel?: string;
  ctaUrl?: string;
}

export interface ArtworkCommentDto {
  id: string;
  userId: string;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface MarketplaceHomeFeedDto {
  featuredBanners: BannerDto[];
  recommendedArtworks: MarketplaceArtwork[];
  followingArtworks: MarketplaceArtwork[];
}

export interface ArtworkDetailResponse {
  artwork: MarketplaceArtwork;
  licenseType: string;
  startingPrice: number | null;
  isFavorited: boolean;
  favoriteCount: number;
}

export interface CreatorServiceDto {
  id: string;
  title: string;
  description?: string | null;
  startingPrice: number;
  deliveryDays: number;
  maxRevisions: number;
  isActive: boolean;
}

export interface CreatorReviewDto {
  id: string;
  reviewerUserId: string;
  reviewerName?: string | null;
  rating: number;
  comment?: string | null;
  reviewerReply?: string | null;
  commissionId?: string | null;
  commissionTitle?: string | null;
  source?: string | null;
  createdAt: string;
}

export interface RelatedCreatorDto {
  id: string;
  displayName: string;
  headline?: string | null;
  specialties?: string | null;
  ratingAverage: number;
  ratingCount: number;
  followerCount: number;
  availableSlots: number;
  bannerUrl?: string | null;
  avatarUrl?: string | null;
  categories?: { id: string; name: string; slug: string }[];
}

export interface CollectionDto {
  id: string;
  name: string;
  isPublic: boolean;
  artworkCount: number;
  createdAt: string;
}

export interface ArtworkInteractions {
  isLiked: boolean;
  likeCount: number;
  collectionIds: string[];
}

const getData = <T>(response: { data: ApiResponse<T> }) => {
  if (response.data.error || !response.data.data) {
    throw new Error(response.data.error?.details?.join(', ') || 'Request failed.');
  }
  return response.data.data;
};

export const marketplaceService = {
  async getArtworks(): Promise<MarketplaceArtwork[]> {
    const first = await this.getArtworksPage({ page: 1, pageSize: 60 });
    const all = [...first.items];
    const maxPages = Math.min(first.totalPages, 10);
    if (maxPages > 1) {
      const rest = await Promise.all(
        Array.from({ length: maxPages - 1 }, (_, i) =>
          this.getArtworksPage({ page: i + 2, pageSize: 60 }).catch(() => ({ items: [] as MarketplaceArtwork[] })),
        ),
      );
      for (const pageRes of rest) {
        all.push(...pageRes.items);
      }
    }
    const seen = new Set<string>();
    return all.filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  },

  /**
   * Phân trang THẬT: server cắt dữ liệu và trả `meta.totalCount / totalPages`.
   * Dùng cho /explore — trước đây tải hết rồi tự slice ở client nên phân trang chỉ để trang trí.
   */
  async getArtworksPage(params?: {
    page?: number;
    pageSize?: number;
    search?: string;
    categoryId?: string;
  }): Promise<{
    items: MarketplaceArtwork[];
    page: number;
    pageSize: number;
    totalCount: number;
    totalPages: number;
  }> {
    const pageSize = params?.pageSize ?? 12;
    const page = params?.page ?? 1;
    const response = await apiClient.get<ApiResponse<MarketplaceArtwork[]>>('/artworks', {
      params: {
        page,
        pageSize,
        search: params?.search?.trim() || undefined,
        categoryId: params?.categoryId || undefined,
      },
    });
    const items = getData(response);
    const meta = response.data.meta as
      | { page?: number; pageSize?: number; totalCount?: number; totalPages?: number }
      | undefined;
    const totalCount = meta?.totalCount ?? items.length;
    return {
      items,
      page: meta?.page ?? page,
      pageSize: meta?.pageSize ?? pageSize,
      totalCount,
      totalPages: meta?.totalPages ?? Math.max(1, Math.ceil(totalCount / pageSize)),
    };
  },

  async getArtworkById(id: string): Promise<MarketplaceArtwork> {
    const response = await apiClient.get<ApiResponse<MarketplaceArtwork>>(`/artworks/${id}`);
    return getData(response);
  },

  async getArtworkDetail(id: string): Promise<ArtworkDetailResponse> {
    try {
      const response = await apiClient.get<ApiResponse<ArtworkDetailResponse>>(`/marketplace/artworks/${id}/detail`);
      return getData(response);
    } catch {
      const artwork = await this.getArtworkById(id);
      return {
        artwork,
        licenseType: artwork.licenseType || 'Personal',
        startingPrice: artwork.startingPrice ?? null,
        isFavorited: false,
        favoriteCount: artwork.likeCount ?? 0,
      };
    }
  },

  async getArtworkInteractions(id: string): Promise<ArtworkInteractions> {
    return getData(await apiClient.get<ApiResponse<ArtworkInteractions>>(`/marketplace/artworks/${id}/interactions`));
  },

  async setArtworkLiked(id: string, liked: boolean): Promise<ArtworkInteractions> {
    const url = `/marketplace/artworks/${id}/favorite`;
    return getData(liked
      ? await apiClient.put<ApiResponse<ArtworkInteractions>>(url)
      : await apiClient.delete<ApiResponse<ArtworkInteractions>>(url));
  },

  async getCreatorById(id: string): Promise<CreatorProfileDto> {
    const response = await apiClient.get<ApiResponse<CreatorProfileDto>>(`/creator/${id}`);
    return getData(response);
  },

  async getMarketplaceHome(take = 12): Promise<MarketplaceHomeFeedDto> {
    const response = await apiClient.get<ApiResponse<MarketplaceHomeFeedDto>>('/marketplace/home', { params: { take } });
    return getData(response);
  },

  async getFeaturedBanners(): Promise<BannerDto[]> {
    const response = await apiClient.get<ApiResponse<BannerDto[]>>('/marketplace/banners');
    return getData(response);
  },

  async getFollowingFeed(take = 12): Promise<MarketplaceArtwork[]> {
    const response = await apiClient.get<ApiResponse<MarketplaceArtwork[]>>('/marketplace/following', { params: { take } });
    return getData(response);
  },

  async visualSearch(payload: { referenceImageUrl?: string; tags?: string[]; style?: string; take?: number }): Promise<MarketplaceArtwork[]> {
    const response = await apiClient.post<ApiResponse<MarketplaceArtwork[]>>('/marketplace/visual-search', payload);
    return getData(response);
  },

  async getArtworkComments(id: string): Promise<ArtworkCommentDto[]> {
    const response = await apiClient.get<ApiResponse<ArtworkCommentDto[]>>(`/marketplace/artworks/${id}/comments`);
    return getData(response);
  },

  async createArtworkComment(id: string, body: string): Promise<ArtworkCommentDto> {
    const response = await apiClient.post<ApiResponse<ArtworkCommentDto>>(`/marketplace/artworks/${id}/comments`, { body });
    return getData(response);
  },

  async toggleFavorite(id: string): Promise<{ favorited: boolean }> {
    const response = await apiClient.put<ApiResponse<{ favorited: boolean }>>(`/marketplace/artworks/${id}/favorite`);
    return getData(response);
  },

  async unfavoriteArtwork(id: string): Promise<{ favorited: boolean }> {
    const response = await apiClient.delete<ApiResponse<{ favorited: boolean }>>(`/marketplace/artworks/${id}/favorite`);
    return getData(response);
  },

  async getCreatorServices(id: string): Promise<CreatorServiceDto[]> {
    const response = await apiClient.get<ApiResponse<CreatorServiceDto[]>>(`/marketplace/creators/${id}/services`);
    return getData(response);
  },

  async getCreatorReviews(id: string): Promise<CreatorReviewDto[]> {
    const response = await apiClient.get<ApiResponse<CreatorReviewDto[]>>(`/marketplace/creators/${id}/reviews`);
    return getData(response);
  },

  async getCreators(filters?: { categoryId?: string; search?: string; onlyOpenSlots?: boolean }): Promise<RelatedCreatorDto[]> {
    const response = await apiClient.get<ApiResponse<RelatedCreatorDto[]>>('/marketplace/creators', {
      params: {
        categoryId: filters?.categoryId || undefined,
        search: filters?.search?.trim() || undefined,
        onlyOpenSlots: filters?.onlyOpenSlots ? true : undefined,
      },
    });
    return getData(response);
  },

  async getCreatorFollowStatus(id: string): Promise<boolean> {
    const response = await apiClient.get<ApiResponse<{ following: boolean }>>(`/marketplace/creators/${id}/follow`);
    return getData(response).following;
  },

  async followCreator(id: string): Promise<{ following: boolean }> {
    const response = await apiClient.put<ApiResponse<{ following: boolean }>>(`/marketplace/creators/${id}/follow`);
    return getData(response);
  },

  async unfollowCreator(id: string): Promise<{ following: boolean }> {
    const response = await apiClient.delete<ApiResponse<{ following: boolean }>>(`/marketplace/creators/${id}/follow`);
    return getData(response);
  },

  async createCreatorReview(id: string, payload: { rating: number; comment?: string | null }): Promise<CreatorReviewDto> {
    const response = await apiClient.post<ApiResponse<CreatorReviewDto>>(`/marketplace/creators/${id}/reviews`, payload);
    return getData(response);
  },

  async getMyFavorites(): Promise<MarketplaceArtwork[]> {
    const response = await apiClient.get<ApiResponse<MarketplaceArtwork[]>>('/marketplace/me/favorites');
    return getData(response);
  },

  async getMyCollections(): Promise<CollectionDto[]> {
    const response = await apiClient.get<ApiResponse<CollectionDto[]>>('/marketplace/me/collections');
    return getData(response);
  },

  async createCollection(payload: { name: string; isPublic: boolean }): Promise<CollectionDto> {
    const response = await apiClient.post<ApiResponse<CollectionDto>>('/marketplace/me/collections', payload);
    return getData(response);
  },

  async addArtworkToCollection(collectionId: string, artworkId: string): Promise<ArtworkInteractions> {
    return getData(await apiClient.put<ApiResponse<ArtworkInteractions>>(`/marketplace/me/collections/${collectionId}/artworks/${artworkId}`));
  },

  async removeArtworkFromCollection(collectionId: string, artworkId: string): Promise<ArtworkInteractions> {
    return getData(await apiClient.delete<ApiResponse<ArtworkInteractions>>(`/marketplace/me/collections/${collectionId}/artworks/${artworkId}`));
  },

  async getCollectionArtworks(collectionId: string): Promise<MarketplaceArtwork[]> {
    return getData(await apiClient.get<ApiResponse<MarketplaceArtwork[]>>(`/marketplace/me/collections/${collectionId}/artworks`));
  },
};
