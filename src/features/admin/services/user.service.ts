import { apiClient } from '@/lib/api-client';
import { ApiResponse } from '@/types/api.types';
import {
  ApplyUserSanctionRequest,
  UpdateUserRolesRequest,
  UserAdminDetailDto,
  UserAdminListItemDto,
  UserManagementFilters,
  UserManagementResponse,
} from '@/features/admin/types/user-management.types';

export const adminUserService = {
  /**
   * Lấy danh sách tài khoản người dùng theo bộ lọc và phân trang (SCR-23 / UC31)
   */
  async getUsers(filters: UserManagementFilters): Promise<UserManagementResponse> {
    const response = await apiClient.get<ApiResponse<UserAdminListItemDto[]>>(
      '/admin/users',
      {
        params: {
          search: filters.search.trim() || undefined,
          role: filters.role && filters.role !== 'All' ? filters.role : undefined,
          status: filters.status,
          page: filters.page,
          pageSize: filters.pageSize,
        },
      }
    );

    if (response.data.error) {
      throw new Error(
        response.data.error.details?.join(', ') ||
          response.data.error.title ||
          'Không thể tải danh sách người dùng.'
      );
    }

    const items = Array.isArray(response.data.data) ? response.data.data : [];
    const meta = (response.data.meta || {}) as Partial<UserManagementResponse['meta']>;
    return {
      items,
      meta: {
        page: meta.page ?? filters.page,
        pageSize: meta.pageSize ?? filters.pageSize,
        totalCount: meta.totalCount ?? items.length,
        totalPages: meta.totalPages ?? 1,
        activeCount: meta.activeCount ?? items.filter((u) => !u.isLockedOut).length,
        lockedCount: meta.lockedCount ?? items.filter((u) => u.isLockedOut).length,
      },
    };
  },

  /**
   * Xem chi tiết hồ sơ tài khoản người dùng, số dư ví và lịch sử xử phạt (SCR-23 / UC31)
   */
  async getUserDetail(id: string): Promise<UserAdminDetailDto> {
    const response = await apiClient.get<ApiResponse<UserAdminDetailDto>>(
      `/admin/users/${id}`
    );

    if (response.data.error || !response.data.data) {
      throw new Error(
        response.data.error?.details?.join(', ') ||
          response.data.error?.title ||
          'Không thể tải thông tin chi tiết người dùng.'
      );
    }

    return response.data.data;
  },

  /**
   * Áp dụng chế tài xử phạt (Cảnh cáo, Đình chỉ, Cấm, Mở khóa) cho người dùng (SCR-23 / UC31)
   */
  async applySanction(
    id: string,
    payload: ApplyUserSanctionRequest
  ): Promise<{ message: string }> {
    const response = await apiClient.post<ApiResponse<{ message: string }>>(
      `/admin/users/${id}/sanction`,
      payload
    );

    if (response.data.error) {
      throw new Error(
        response.data.error.details?.join(', ') ||
          response.data.error.title ||
          'Failed to apply user sanction.'
      );
    }

    return response.data.data || { message: 'Sanction applied successfully.' };
  },

  async adjustTrustScore(
    id: string,
    payload: { delta: number; reason: string }
  ): Promise<{ scoreBefore: number; scoreAfter: number; tierLabel: string }> {
    const response = await apiClient.post<
      ApiResponse<{ scoreBefore: number; scoreAfter: number; tierLabel: string }>
    >(`/admin/users/${id}/trust-score`, payload);

    if (response.data.error) {
      throw new Error(
        response.data.error.details?.join(', ') ||
          response.data.error.title ||
          'Failed to adjust trust score.'
      );
    }

    return (
      response.data.data || {
        scoreBefore: 100,
        scoreAfter: 100,
        tierLabel: 'Tốt',
      }
    );
  },

  /**
   * Cập nhật danh sách vai trò phân quyền (Roles) cho người dùng (SCR-23 / UC31)
   */
  async updateUserRoles(
    id: string,
    payload: UpdateUserRolesRequest
  ): Promise<{ message: string }> {
    const response = await apiClient.put<ApiResponse<{ message: string }>>(
      `/admin/users/${id}/roles`,
      payload
    );

    if (response.data.error) {
      throw new Error(
        response.data.error.details?.join(', ') ||
          response.data.error.title ||
          'Failed to update user roles.'
      );
    }

    return response.data.data || { message: 'User roles updated successfully.' };
  },

  /**
   * Backward compatibility alias
   */
  async getUserById(id: string) {
    return this.getUserDetail(id);
  },
};
