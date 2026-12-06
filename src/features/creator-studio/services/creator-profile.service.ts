import { apiClient } from '@/lib/api-client';
import { ApiResponse } from '@/types/api.types';
import {
  ArtworkDto,
  AutoReplySettingDto,
  CreateArtworkRequest,
  CreateCreatorAssetRequest,
  CreateCreatorProfileRequest,
  CreateWorkItemRequest,
  CreatorAssetDto,
  CreatorFaqDto,
  CreatorProfileDto,
  CreatorTermsDto,
  CreatorWorkItemDto,
  CreatorWorkstationState,
  UpdateAutoReplySettingRequest,
  UpdateCreatorTermsRequest,
  UpsertCreatorFaqRequest,
} from '@/features/creator-studio/types/creator-profile.types';

export const creatorProfileService = {
  async getMyProfile(): Promise<CreatorProfileDto> {
    const response = await apiClient.get<ApiResponse<CreatorProfileDto>>('/creator/me');
    if (response.data.error || !response.data.data) {
      throw new Error(response.data.error?.details?.join(', ') || 'Failed to load creator profile.');
    }
    return response.data.data;
  },

  async createProfile(data: CreateCreatorProfileRequest): Promise<CreatorProfileDto> {
    const response = await apiClient.post<ApiResponse<CreatorProfileDto>>('/profile/setup', data);
    if (response.data.error || !response.data.data) {
      throw new Error(response.data.error?.details?.join(', ') || 'Failed to create creator profile.');
    }
    return response.data.data;
  },

  async updateMyProfile(data: Partial<CreateCreatorProfileRequest>): Promise<CreatorProfileDto> {
    const response = await apiClient.put<ApiResponse<CreatorProfileDto>>('/creator/me', data);
    if (response.data.error || !response.data.data) {
      throw new Error(response.data.error?.details?.join(', ') || 'Failed to update creator profile.');
    }
    return response.data.data;
  },

  async uploadArtwork(data: CreateArtworkRequest): Promise<ArtworkDto> {
    const response = await apiClient.post<ApiResponse<ArtworkDto>>('/artworks', data);
    if (response.data.error || !response.data.data) {
      throw new Error(response.data.error?.details?.join(', ') || 'Failed to upload artwork.');
    }
    return response.data.data;
  },

  async uploadArtworkImage(file: File, uploadLabel?: string): Promise<string> {
    const formData = new FormData();
    formData.append('file', file);
    const config = uploadLabel ? ({ __uploadLabel: uploadLabel } as Record<string, unknown>) : undefined;
    const response = await apiClient.post<ApiResponse<{ imageUrl: string }>>('/artworks/image', formData, config);
    if (response.data.error || !response.data.data?.imageUrl) {
      throw new Error(response.data.error?.details?.join(', ') || 'Failed to upload artwork image.');
    }
    return response.data.data.imageUrl;
  },

  async getMyArtworks(search?: string, status?: string): Promise<ArtworkDto[]> {
    const response = await apiClient.get<ApiResponse<ArtworkDto[]>>('/creator/me/artworks', {
      params: { search, status },
    });
    if (response.data.error || !response.data.data) {
      throw new Error(response.data.error?.details?.join(', ') || 'Failed to load artworks.');
    }
    return response.data.data;
  },

  async updateArtwork(
    id: string,
    data: Pick<CreateArtworkRequest, 'title'> & Partial<Pick<CreateArtworkRequest, 'description' | 'tags' | 'imageUrl' | 'thumbnailUrl' | 'categoryId'>>
  ): Promise<ArtworkDto> {
    const response = await apiClient.put<ApiResponse<ArtworkDto>>(`/artworks/${id}`, data);
    if (response.data.error || !response.data.data) {
      throw new Error(response.data.error?.details?.join(', ') || 'Failed to update artwork.');
    }
    return response.data.data;
  },

  async deleteArtwork(id: string): Promise<void> {
    const response = await apiClient.delete<ApiResponse<{ deleted: boolean }>>(`/artworks/${id}`);
    if (response.data.error) {
      throw new Error(response.data.error.details?.join(', ') || 'Failed to delete artwork.');
    }
  },

  async getWorkstationState(): Promise<CreatorWorkstationState> {
    const response = await apiClient.get<ApiResponse<CreatorWorkstationState>>('/creator/workstation');
    if (response.data.error || !response.data.data) {
      throw new Error(response.data.error?.details?.join(', ') || 'Failed to load creator workstation.');
    }
    return response.data.data;
  },

  async saveTerms(data: UpdateCreatorTermsRequest): Promise<CreatorTermsDto> {
    const response = await apiClient.post<ApiResponse<CreatorTermsDto>>('/creator/workstation/terms', data);
    if (response.data.error || !response.data.data) {
      throw new Error(response.data.error?.details?.join(', ') || 'Failed to save terms.');
    }
    return response.data.data;
  },

  async getTerms(creatorId: string): Promise<CreatorTermsDto> {
    const response = await apiClient.get<ApiResponse<CreatorTermsDto>>(`/creator/${creatorId}/terms`);
    if (response.data.error || !response.data.data) {
      throw new Error(response.data.error?.details?.join(', ') || 'Failed to load creator terms.');
    }
    return response.data.data;
  },

  async saveAutoReply(data: UpdateAutoReplySettingRequest): Promise<AutoReplySettingDto> {
    const response = await apiClient.post<ApiResponse<AutoReplySettingDto>>('/creator/workstation/auto-reply', data);
    if (response.data.error || !response.data.data) {
      throw new Error(response.data.error?.details?.join(', ') || 'Failed to save auto-reply settings.');
    }
    return response.data.data;
  },

  async saveFaq(data: UpsertCreatorFaqRequest): Promise<CreatorFaqDto> {
    const response = await apiClient.post<ApiResponse<CreatorFaqDto>>('/creator/workstation/faqs', data);
    if (response.data.error || !response.data.data) {
      throw new Error(response.data.error?.details?.join(', ') || 'Failed to save FAQ.');
    }
    return response.data.data;
  },

  async updateFaq(id: string, data: UpsertCreatorFaqRequest): Promise<CreatorFaqDto> {
    const response = await apiClient.put<ApiResponse<CreatorFaqDto>>(`/creator/workstation/faqs/${id}`, data);
    if (response.data.error || !response.data.data) {
      throw new Error(response.data.error?.details?.join(', ') || 'Failed to update FAQ.');
    }
    return response.data.data;
  },

  async deleteFaq(id: string): Promise<void> {
    const response = await apiClient.delete<ApiResponse<void>>(`/creator/workstation/faqs/${id}`);
    if (response.data.error) {
      throw new Error(response.data.error?.details?.join(', ') || 'Failed to delete FAQ.');
    }
  },

  async saveWorkItem(data: CreateWorkItemRequest): Promise<CreatorWorkItemDto> {
    const response = await apiClient.post<ApiResponse<CreatorWorkItemDto>>('/creator/workstation/work-items', data);
    if (response.data.error || !response.data.data) {
      throw new Error(response.data.error?.details?.join(', ') || 'Failed to save work item.');
    }
    return response.data.data;
  },

  async updateWorkItemStage(id: string, stage: string): Promise<CreatorWorkItemDto> {
    const response = await apiClient.put<ApiResponse<CreatorWorkItemDto>>(`/creator/workstation/work-items/${id}/stage`, { stage });
    if (response.data.error || !response.data.data) {
      throw new Error(response.data.error?.details?.join(', ') || 'Failed to update work item stage.');
    }
    return response.data.data;
  },

  async getAssets(): Promise<CreatorAssetDto[]> {
    const response = await apiClient.get<ApiResponse<CreatorAssetDto[]>>('/creator/workstation/assets');
    if (response.data.error || !response.data.data) throw new Error(response.data.error?.detail || 'Không thể tải thư viện.');
    return response.data.data;
  },

  async updateAsset(id: string, data: CreateCreatorAssetRequest): Promise<CreatorAssetDto> {
    const response = await apiClient.put<ApiResponse<CreatorAssetDto>>(`/creator/workstation/assets/${id}`, data);
    if (response.data.error || !response.data.data) throw new Error(response.data.error?.detail || 'Không thể cập nhật tài nguyên.');
    return response.data.data;
  },

  async saveAsset(data: CreateCreatorAssetRequest): Promise<CreatorAssetDto> {
    const response = await apiClient.post<ApiResponse<CreatorAssetDto>>('/creator/workstation/assets', data);
    if (response.data.error || !response.data.data) {
      throw new Error(response.data.error?.details?.join(', ') || 'Failed to save asset.');
    }
    return response.data.data;
  },

  async deleteAsset(id: string): Promise<void> {
    const response = await apiClient.delete<ApiResponse<void>>(`/creator/workstation/assets/${id}`);
    if (response.data.error) {
      throw new Error(response.data.error?.details?.join(', ') || 'Failed to delete asset.');
    }
  },
};
