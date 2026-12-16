import { apiClient, extractErrorMessage } from '@/lib/api-client';
import { useAuthStore } from '@/store/use-auth-store';
import type { ApiResponse } from '@/types/api.types';
import type { EventInvitationDto } from '@/features/notification/types/notification.types';
import type {
  JuryCriterion,
  JurySubmissionItem,
  JuryEvaluationDraft,
  JuryStats,
  JuryMemberInfo,
  InvitationCandidateItem,
  SubmitScoreRequest,
  SubmissionScoreResponse,
  HeadJuryWorkspaceData,
} from '../types/jury.types';
import type { EventSubmissionDto } from '../types/event.types';

const DRAFT_STORAGE_PREFIX = 'dil_jury_draft_';

/**
 * Resolve the storage scope of the currently signed-in jury member.
 * Draft scores are persisted per (event, jury member, submission) so that
 * switching accounts inside the same browser never leaks the scores of a
 * previous jury member into the criteria sliders.
 */
function getCurrentJuryScope(): string {
  const userId = useAuthStore.getState().user?.id;
  return userId ? userId.toLowerCase() : 'anonymous';
}

function buildDraftKey(eventId: string, submissionId: string, scope: string): string {
  return `${DRAFT_STORAGE_PREFIX}${eventId}_${scope}_${submissionId}`;
}

function generateShortCode(id: string, index: number, eventTitle?: string): string {
  const prefix = eventTitle
    ? eventTitle
      .split(' ')
      .map((w) => w[0]?.toUpperCase())
      .join('')
      .slice(0, 3) || 'AUR'
    : 'AUR';
  const numPart = id ? parseInt(id.replace(/\D/g, '').slice(-4) || `${index + 1}`, 10) : index + 1;
  return `#${prefix}-${String(numPart).padStart(4, '0')}`;
}

export const juryService = {
  /**
   * Fetch criteria / rubric for an event
   */
  getEventCriteria: async (eventId: string): Promise<JuryCriterion[]> => {
    try {
      const response = await apiClient.get<ApiResponse<JuryCriterion[]>>(`/events/${eventId}/criteria`);
      if (response.data?.data && Array.isArray(response.data.data) && response.data.data.length > 0) {
        return response.data.data;
      }
    } catch {
      // Fallback empty criteria
    }
    return [];
  },

  /**
   * Fetch jury members for an event
   */
  getEventJuries: async (eventId: string): Promise<JuryMemberInfo[]> => {
    try {
      const response = await apiClient.get<ApiResponse<unknown>>(`/juries/by-event/${eventId}`);
      const data = response.data?.data;
      if (Array.isArray(data)) {
        return data as JuryMemberInfo[];
      }
      if (data && typeof data === 'object' && 'items' in data && Array.isArray((data as { items: unknown[] }).items)) {
        return (data as { items: JuryMemberInfo[] }).items;
      }
    } catch {
      // Return empty if endpoint fails or network error
    }
    return [];
  },

  /**
   * Fetch user's jury assignments across all events
   */
  getMyJuryAssignments: async (userId: string, creatorId?: string): Promise<JuryMemberInfo[]> => {
    try {
      const response = await apiClient.get<ApiResponse<unknown>>('/juries', {
        params: { userId, creatorId, pageSize: 100 },
      });
      const data = response.data?.data;
      if (Array.isArray(data)) {
        return data as JuryMemberInfo[];
      }
      if (data && typeof data === 'object' && 'items' in data && Array.isArray((data as { items: unknown[] }).items)) {
        return (data as { items: JuryMemberInfo[] }).items;
      }
    } catch {
      // Fallback
    }
    return [];
  },

  /**
   * Fetch submissions assigned to the jury for the event
   */
  getAssignedSubmissions: async (
    eventId: string,
    eventTitle?: string
  ): Promise<JurySubmissionItem[]> => {
    try {
      const response = await apiClient.get<ApiResponse<EventSubmissionDto[]>>(`/events/${eventId}/submissions`, {
        params: { pageSize: 50, sortBy: 'date' },
      });

      const rawItems = response.data?.data ?? [];
      const scope = getCurrentJuryScope();
      const drafts = juryService.getAllDrafts(eventId);

      if (rawItems.length > 0) {
        return rawItems.map((sub, index) => {
          const draft = drafts[sub.id];
          const hasServerStatus = typeof sub.currentJuryHasGraded === 'boolean';
          const serverHasGraded = hasServerStatus ? Boolean(sub.currentJuryHasGraded) : false;

          // If the server explicitly unlocked this submission (e.g. re-evaluation requested),
          // clear any stale localStorage lock so the jury can edit their scores.
          if (hasServerStatus && !serverHasGraded && draft?.isLocked && typeof window !== 'undefined') {
            try {
              const key = buildDraftKey(eventId, sub.id, scope);
              window.localStorage.setItem(key, JSON.stringify({ ...draft, isLocked: false }));
            } catch {
              // Ignore localStorage errors
            }
          }

          const isGraded = hasServerStatus ? serverHasGraded : Boolean(draft?.isLocked);
          const isLocked = hasServerStatus ? serverHasGraded : Boolean(draft?.isLocked);
          const gradedScore =
            typeof sub.currentJuryScore === 'number'
              ? Number(sub.currentJuryScore)
              : draft?.totalScore ?? null;
          // Only the signed-in jury member's own criteria scores are used as defaults.
          // Local drafts are scoped per jury member, so switching accounts never
          // leaks another jury member's scores into the criteria sliders.
          const criteriaScores = sub.currentJuryCriteriaScores ?? draft?.criteriaScores;

          // Artwork category classification
          const categories = ['Illustration', 'Concept Art', 'Digital Art', 'Mixed Media', 'Character Design'];
          const category = categories[index % categories.length];

          return {
            id: sub.id,
            code: generateShortCode(sub.id, index, eventTitle),
            title: sub.title || `Tác phẩm #${index + 1}`,
            description: sub.description || 'Tác phẩm tham gia vòng chung khảo sự kiện Dillustration.',
            category,
            artworkImageUrl:
              sub.artworkImageUrl ||
              sub.artworkThumbnailUrl ||
              '/seedimg/miyu.png',
            artworkThumbnailUrl: sub.artworkThumbnailUrl || sub.artworkImageUrl,
            submittedAt: sub.submittedAt || new Date().toISOString(),
            aiScanPassed: sub.aiScanPassed ?? true,
            voteCount: sub.voteCount ?? 0,
            score: sub.score,
            isGraded,
            gradedScore,
            notes: draft?.notes || sub.adminNote || '',
            criteriaScores,
            noConflictOfInterest: draft?.noConflictOfInterest ?? true,
            nominateSpecialAward: draft?.nominateSpecialAward ?? false,
            specialAwardCategory: draft?.specialAwardCategory,
            isLocked,
          };
        });
      }
    } catch {
      // Fallthrough to empty list
    }

    return [];
  },

  /**
   * Save draft score in localStorage
   */
  saveDraft: (eventId: string, submissionId: string, draft: JuryEvaluationDraft): void => {
    try {
      if (typeof window === 'undefined') return;
      const key = buildDraftKey(eventId, submissionId, getCurrentJuryScope());
      const existing = juryService.getDraft(eventId, submissionId);
      if (existing?.isLocked && !draft.isLocked) {
        // Prevent unlocking an already locked draft via saveDraft
        return;
      }
      window.localStorage.setItem(key, JSON.stringify(draft));
    } catch {
      // Ignore localStorage errors
    }
  },

  /**
   * Get draft score from localStorage
   */
  getDraft: (eventId: string, submissionId: string): JuryEvaluationDraft | null => {
    try {
      if (typeof window === 'undefined') return null;
      const key = buildDraftKey(eventId, submissionId, getCurrentJuryScope());
      const item = window.localStorage.getItem(key);
      if (item) {
        return JSON.parse(item) as JuryEvaluationDraft;
      }
    } catch {
      // Ignore error
    }
    return null;
  },

  /**
   * Get all drafts for an event, scoped to the signed-in jury member.
   */
  getAllDrafts: (eventId: string): Record<string, JuryEvaluationDraft> => {
    const drafts: Record<string, JuryEvaluationDraft> = {};
    try {
      if (typeof window === 'undefined') return drafts;
      const scope = getCurrentJuryScope();
      const prefix = `${DRAFT_STORAGE_PREFIX}${eventId}_${scope}_`;
      const legacyPrefix = `${DRAFT_STORAGE_PREFIX}${eventId}_`;
      const staleKeys: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const key = window.localStorage.key(i);
        if (!key) continue;
        if (key.startsWith(prefix)) {
          const submissionId = key.slice(prefix.length);
          const val = window.localStorage.getItem(key);
          if (val) {
            drafts[submissionId] = JSON.parse(val) as JuryEvaluationDraft;
          }
        } else if (key.startsWith(legacyPrefix)) {
          // Legacy drafts were not scoped per jury member, so they may belong to a
          // different jury member. Drop them instead of leaking their scores.
          staleKeys.push(key);
        }
      }
      staleKeys.forEach((key) => {
        try {
          window.localStorage.removeItem(key);
        } catch {
          // Ignore localStorage errors
        }
      });
    } catch {
      // Ignore
    }
    return drafts;
  },

  /**
   * Submit score to backend API with local draft persistence
   */
  submitScore: async (
    eventId: string,
    submissionId: string,
    data: SubmitScoreRequest
  ): Promise<SubmissionScoreResponse> => {
    try {
      const response = await apiClient.post<ApiResponse<SubmissionScoreResponse>>(
        `/event-submissions/${submissionId}/score`,
        data
      );

      // Save draft locally as locked only after successful submission
      const draft: JuryEvaluationDraft = {
        submissionId,
        totalScore: data.totalScore,
        criteriaScores: data.criteriaScores.reduce((acc, c) => {
          acc[c.criteriaId] = c.score;
          return acc;
        }, {} as Record<string, number>),
        notes: data.notes || '',
        noConflictOfInterest: data.noConflictOfInterest,
        nominateSpecialAward: data.nominateSpecialAward,
        specialAwardCategory: data.specialAwardCategory,
        updatedAt: new Date().toISOString(),
        isLocked: true,
      };
      juryService.saveDraft(eventId, submissionId, draft);

      if (response.data?.data) {
        return response.data.data;
      }

      return {
        submissionId,
        score: data.totalScore,
        totalAverageScore: data.totalScore,
        notes: data.notes,
        gradedAt: new Date().toISOString(),
        isLocked: true,
      };
    } catch (err) {
      throw new Error(extractErrorMessage(err, 'Không thể gửi điểm đánh giá. Vui lòng thử lại.'));
    }
  },

  /**
   * Calculate summary statistics for the Jury header
   */
  calculateStats: (items: JurySubmissionItem[]): JuryStats => {
    const totalAssigned = items.length;
    const gradedCount = items.filter((item) => item.isGraded).length;
    const remainingCount = Math.max(0, totalAssigned - gradedCount);
    const progressPercent = totalAssigned > 0 ? Math.round((gradedCount / totalAssigned) * 100) : 0;

    return {
      totalAssigned,
      gradedCount,
      remainingCount,
      progressPercent,
    };
  },

  /**
   * Fetch complete Head Jury Workspace data
   */
  getHeadJuryWorkspace: async (eventId: string): Promise<HeadJuryWorkspaceData> => {
    try {
      const response = await apiClient.get<ApiResponse<HeadJuryWorkspaceData>>(`/events/${eventId}/head-jury-workspace`);
      if (response.data?.data) {
        return response.data.data;
      }
    } catch {
      // Fallback empty data structure if endpoint fails
    }

    return {
      totalSubmissions: 0,
      gradedSubmissions: 0,
      completedJuryCount: 0,
      totalJuryCount: 0,
      anomalyFlagsCount: 0,
      overallProgressPercent: 0,
      juryProgressList: [],
      combinedScores: [],
      arbitrationCases: [],
      finalWinners: [],
      allJuryCompleted: false,
      disputesResolved: false,
      winnersConfirmed: false,
      isResultsApproved: false,
    };
  },

  /**
   * Resolve submission dispute by Head Jury
   */
  resolveJuryDispute: async (
    disputeId: string,
    payload: { resolution: 'Dismiss' | 'Disqualify' | 'RequestReEvaluation'; note?: string }
  ): Promise<{ message: string }> => {
    try {
      const response = await apiClient.post<ApiResponse<{ message: string }>>(
        `/jury/disputes/${disputeId}/resolve`,
        payload
      );
      return response.data?.data ?? { message: 'Phân xử khiếu nại thành công.' };
    } catch (err) {
      throw new Error(extractErrorMessage(err, 'Không thể xử lý khiếu nại.'));
    }
  },

  /**
   * Save arbitration decision by Head Jury
   */
  saveArbitrationDecision: async (
    _eventId: string,
    caseId: string,
    decision: string,
    notes: string,
    submissionId?: string
  ): Promise<{ success: boolean; message: string; disputeId?: string }> => {
    const resolutionMap: Record<string, 'Dismiss' | 'Disqualify' | 'RequestReEvaluation' | 'Other'> = {
      'Dismiss': 'Dismiss',
      'Reject': 'Dismiss',
      'Maintain Current Median Score': 'Dismiss',
      'Disqualify': 'Disqualify',
      'RequestReEvaluation': 'RequestReEvaluation',
      'Re-evaluation': 'RequestReEvaluation',
      'Request Panel Re-evaluation': 'RequestReEvaluation',
      'Cast Head Jury Tie-Breaker': 'Other',
      'Other': 'Other',
    };
    const resolution = resolutionMap[decision] || 'RequestReEvaluation';
    const isGuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(caseId);
    const isPersistedDisputeId = isGuid && !/^0+$/.test(caseId.replace(/-/g, '')) && caseId !== submissionId;
    let targetDisputeId: string | undefined = isPersistedDisputeId ? caseId : undefined;

    // Case tự sinh (chênh lệch điểm) không có dispute id riêng — dùng endpoint chuyên biệt
    // để backend tự tìm hồ sơ hệ thống đang mở, tránh tạo thêm hồ sơ trùng lặp.
    if (!targetDisputeId && submissionId) {
      const subGuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(submissionId);
      if (subGuid) {
        try {
          await apiClient.post<ApiResponse<unknown>>(`/jury/disputes/score-variance/${submissionId}/resolve`, {
            resolution,
            note: notes,
          });
          return { success: true, message: 'Xác nhận phân xử thành công.', disputeId: undefined };
        } catch (err) {
          throw new Error(extractErrorMessage(err, 'Không thể lưu quyết định trọng tài.'));
        }
      }
    }

    if (targetDisputeId) {
      try {
        await apiClient.post<ApiResponse<unknown>>(`/jury/disputes/${targetDisputeId}/resolve`, {
          resolution,
          note: notes,
        });
      } catch (err) {
        throw new Error(extractErrorMessage(err, 'Không thể lưu quyết định trọng tài.'));
      }
    }
    return { success: true, message: 'Xác nhận phân xử thành công.', disputeId: targetDisputeId };
  },

  /**
   * Approve / sign-off final event results by Head Jury
   */
  approveFinalResults: async (eventId: string): Promise<{ success: boolean; message: string; signedOffAt?: string }> => {
    const res = await juryService.signOffHeadJury(eventId);
    return {
      success: res.success,
      signedOffAt: res.signedOffAt,
      message: 'Phê duyệt kết quả cuộc thi thành công!',
    };
  },

  /**
   * Send invitation to jury member by email
   */
  sendInvitation: async (eventId: string, email: string, isHeadJury = false): Promise<unknown> => {
    try {
      const response = await apiClient.post<ApiResponse<unknown>>('/invitations', {
        eventId,
        email,
        isHeadJury,
      });
      return response.data?.data;
    } catch (err) {
      throw new Error(extractErrorMessage(err, 'Không thể gửi lời mời giám khảo.'));
    }
  },

  /**
   * Fetch directory of candidate users for jury invitation picker
   */
  getInvitationCandidates: async (
    eventId: string,
    params?: {
      search?: string;
      roleFilter?: 'All' | 'Creator' | 'Eligible' | 'Client';
      page?: number;
      pageSize?: number;
    }
  ): Promise<{ items: InvitationCandidateItem[]; totalCount: number }> => {
    try {
      const response = await apiClient.get<ApiResponse<InvitationCandidateItem[]>>('/invitations/candidates', {
        params: {
          eventId,
          search: params?.search?.trim() || undefined,
          roleFilter: params?.roleFilter || 'All',
          page: params?.page ?? 1,
          pageSize: params?.pageSize ?? 20,
        },
      });
      const rawMeta = (response.data?.meta || {}) as Record<string, unknown>;
      const items = Array.isArray(response.data?.data) ? response.data.data : [];
      return {
        items,
        totalCount: Number(rawMeta.totalCount ?? items.length),
      };
    } catch (err) {
      throw new Error(extractErrorMessage(err, 'Không thể tải danh sách người dùng ứng viên.'));
    }
  },

  /**
   * Remove a jury member from an event
   */
  removeJury: async (juryId: string): Promise<void> => {
    try {
      await apiClient.delete(`/juries/${juryId}`);
    } catch (err) {
      throw new Error(extractErrorMessage(err, 'Không thể xóa thành viên ban giám khảo.'));
    }
  },

  /**
   * Cancel a pending invitation
   */
  cancelInvitation: async (invitationId: string): Promise<void> => {
    try {
      await apiClient.put(`/invitations/${invitationId}/cancel`);
    } catch (err) {
      throw new Error(extractErrorMessage(err, 'Không thể hủy lời mời giám khảo.'));
    }
  },

  /**
   * Accept an invitation (For invited Creator)
   */
  acceptInvitation: async (invitationId: string): Promise<unknown> => {
    try {
      const response = await apiClient.put<ApiResponse<unknown>>(`/invitations/${invitationId}/accept`);
      return response.data?.data;
    } catch (err) {
      throw new Error(extractErrorMessage(err, 'Không thể chấp nhận lời mời giám khảo.'));
    }
  },

  /**
   * Decline an invitation (For invited Creator)
   */
  declineInvitation: async (invitationId: string): Promise<unknown> => {
    try {
      const response = await apiClient.put<ApiResponse<unknown>>(`/invitations/${invitationId}/decline`);
      return response.data?.data;
    } catch (err) {
      throw new Error(extractErrorMessage(err, 'Không thể từ chối lời mời giám khảo.'));
    }
  },

  /**
   * Fetch invitations for an event
   */
  getInvitations: async (eventId: string, status?: string): Promise<EventInvitationDto[]> => {
    try {
      const response = await apiClient.get<ApiResponse<EventInvitationDto[] | { items: EventInvitationDto[] }>>(
        '/invitations',
        {
          params: { eventId, status: status || undefined, pageSize: 50 },
        }
      );
      const data = response.data?.data;
      if (Array.isArray(data)) return data;
      if (data && typeof data === 'object' && 'items' in data && Array.isArray(data.items)) {
        return data.items;
      }
    } catch {
      // Fallback empty
    }
    return [];
  },

  /**
   * Update jury member role
   */
  updateJuryRole: async (eventId: string, juryId: string, role: 'Head Jury' | 'Jury'): Promise<void> => {
    try {
      await apiClient.put(`/juries/${juryId}/role`, {
        eventId,
        isHeadJury: role === 'Head Jury',
      });
    } catch (err) {
      throw new Error(extractErrorMessage(err, 'Không thể cập nhật vai trò giám khảo.'));
    }
  },

  /**
   * Complete Head Jury sign-off for an event
   */
  signOffHeadJury: async (eventId: string): Promise<{ success: boolean; signedOffAt?: string }> => {
    try {
      const response = await apiClient.post<ApiResponse<{ signedOffAt?: string }>>(`/events/${eventId}/head-jury/sign-off`);
      return {
        success: !response.data?.error,
        signedOffAt: response.data?.data?.signedOffAt,
      };
    } catch (err) {
      throw new Error(extractErrorMessage(err, 'Không thể phê duyệt kết quả cuộc thi.'));
    }
  },
};



