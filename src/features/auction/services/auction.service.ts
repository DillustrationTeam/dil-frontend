import { apiClient } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api.types';
import type {
  AuctionBidConflictDto,
  AuctionCertificateDto,
  AuctionDeliveryDto,
  AuctionDetailDto,
  AuctionFilters,
  AuctionListItemDto,
  AuctionPage,
  AuctionPenaltyAdminDto,
  AuctionPenaltyFilters,
  AuctionPenaltyRevokeResultDto,
  AuctionReceiptDto,
  AuctionRequest,
  AuctionSettlementDto,
  AuctionUpdatePayload,
  BidDto,
  CancelAutoBidResult,
  CommercialRightsDeedDto,
  DeliverableDownloadDto,
  DisputeMediaUploadResult,
  EligibleArtworkDto,
  MyActiveBidDto,
  MyActiveBidsMeta,
  MyCollectionItemDto,
  MyAuctionPenaltyDto,
  MyPenaltiesResult,
  MyPenaltySummary,
  ArtworkProvenanceDto,
  PhysicalDeliveryListItemDto,
  RequestPhysicalDeliveryPayload,
  SellerRatingResult,
  SellerRatingDto,
  SellerStatisticsDto,
  UpdateShippingPayload,
  WalletOverviewDto,
} from '../types/auction.types';

export class AuctionConflictError extends Error {
  conflictData: AuctionBidConflictDto;

  constructor(message: string, conflictData: AuctionBidConflictDto) {
    super(message);
    this.name = 'AuctionConflictError';
    this.conflictData = conflictData;
  }
}

type ErrorBody = {
  detail?: string;
  title?: string;
  message?: string;
  details?: string[];
  code?: string;
  errors?: Record<string, string[]> | string[];
};

export function auctionError(error: unknown): string {
  const responseData = (error as { response?: { data?: unknown } })?.response?.data;
  const body = (responseData as { error?: ErrorBody } & ErrorBody) ?? null;
  const info = body?.error ?? body;

  if (info?.errors) {
    if (Array.isArray(info.errors) && info.errors.length > 0) {
      return info.errors.join(' · ');
    }
    if (typeof info.errors === 'object' && info.errors !== null) {
      const messages = Object.values(info.errors).flat();
      if (messages.length > 0) return messages.join(' · ');
    }
  }

  if (Array.isArray(info?.details) && info.details.length > 0) {
    return info.details.join(' · ');
  }

  return (
    info?.detail ||
    info?.message ||
    info?.title ||
    (error instanceof Error && error.message !== 'Network Error'
      ? error.message
      : 'Không kết nối được với máy chủ hoặc phiên đấu giá bị gián đoạn. Vui lòng thử lại.')
  );
}

export function extractAuctionFieldErrors(error: unknown): Record<string, string> {
  const responseData = (error as { response?: { data?: unknown } })?.response?.data;
  const body = (responseData as { error?: ErrorBody } & ErrorBody) ?? null;
  const info = body?.error ?? body;
  const result: Record<string, string> = {};

  if (info?.errors && typeof info.errors === 'object' && !Array.isArray(info.errors)) {
    for (const [key, msgs] of Object.entries(info.errors)) {
      if (Array.isArray(msgs) && msgs.length > 0) {
        const normalizedKey = key.charAt(0).toLowerCase() + key.slice(1);
        result[normalizedKey] = msgs[0];
      }
    }
  }
  return result;
}

async function call<T>(
  method: 'get' | 'post' | 'put' | 'delete',
  url: string,
  data?: unknown,
  params?: object,
  signal?: AbortSignal,
): Promise<{ data: T; meta: Record<string, unknown> | null; serverTime?: string }> {
  try {
    const response = await apiClient.request<ApiResponse<T>>({ method, url, data, params, signal, timeout: 30000 });
    const dateHeader = response.headers?.date;
    const serverTime = dateHeader ? new Date(dateHeader).toISOString() : undefined;

    if (response.data.error) throw { response: { data: response.data } };
    if (response.data.data === null) throw new Error('Máy chủ chưa trả dữ liệu đấu giá.');

    return {
      data: response.data.data,
      meta: (response.data.meta as Record<string, unknown>) ?? null,
      serverTime,
    };
  } catch (error: unknown) {
    const errObj = error as { response?: { status?: number; data?: { data?: AuctionBidConflictDto; error?: ErrorBody } } };
    if (errObj?.response?.status === 409 && errObj?.response?.data?.data) {
      const conflictData = errObj.response.data.data;
      const msg = auctionError(error);
      throw new AuctionConflictError(msg, conflictData);
    }
    throw new Error(auctionError(error));
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

async function list<T>(url: string, params: object, signal?: AbortSignal): Promise<AuctionPage<T>> {
  const r = await call<unknown>('get', url, undefined, params, signal);
  const raw = r.data;
  const items: T[] = Array.isArray(raw)
    ? (raw as T[])
    : isRecord(raw) && Array.isArray(raw.items)
      ? (raw.items as T[])
      : [];
  const nextCursor =
    typeof r.meta?.nextCursor === 'string'
      ? r.meta.nextCursor
      : isRecord(raw) && typeof raw.nextCursor === 'string'
        ? raw.nextCursor
        : null;
  const total =
    typeof r.meta?.total === 'number'
      ? r.meta.total
      : isRecord(raw) && typeof raw.total === 'number'
        ? raw.total
        : null;
  return { items, nextCursor, total };
}

export const auctionService = {
  /**
   * Danh sách phiên. `limit` cho phép trang quản trị tải nhiều hơn 12 dòng mặc định —
   * trước đây hardcode 12 nên admin chỉ thấy 12 phiên đầu và không chốt/huỷ được phiên 13+.
   */
  list: (filters: AuctionFilters, cursor?: string, signal?: AbortSignal, limit = 12) =>
    list<AuctionListItemDto>('/auctions', { ...filters, cursor, limit }, signal),

  detail: async (id: string, signal?: AbortSignal): Promise<{ auction: AuctionDetailDto; recentBids: BidDto[] }> => {
    const res = await call<{ auction: AuctionDetailDto; recentBids: BidDto[] }>('get', `/auctions/${id}`, undefined, { recentBids: 10 }, signal);
    return {
      ...res.data,
      auction: {
        ...res.data.auction,
        serverTime: res.serverTime,
      },
    };
  },

  bids: (id: string, cursor?: string, signal?: AbortSignal, limit = 10) =>
    list<BidDto>(`/auctions/${id}/bids`, { cursor, limit }, signal),

  /** `bid` null khi chỉ đăng ký auto-bid (backend không tạo lượt đặt giá nào). */
  bid: (id: string, amount: number, isAuto: boolean, maxAutoBid?: number) =>
    call<{ bid: BidDto | null; wallet: { balance: number; lockedBalance: number }; autoBidMax?: number | null }>(
      'post',
      `/auctions/${id}/bids`,
      { amount, isAuto, maxAutoBid },
    ).then((r) => r.data),

  watch: (id: string, watching: boolean) => call<{ isWatching: boolean }>(watching ? 'post' : 'delete', `/auctions/${id}/watch`).then((r) => r.data),

  buyNow: (id: string) =>
    call<{ auction: { auctionId: string; auctionStatus: string }; paymentOrderId: string | null; paymentDeadline: string | null }>(
      'post',
      `/auctions/${id}/buy-now`,
    ).then((r) => r.data),

  create: (values: AuctionRequest) => call<{ auctionId: string }>('post', '/auctions', values).then((r) => r.data),

  update: (id: string, values: AuctionUpdatePayload) => call<{ auctionId: string }>('put', `/auctions/${id}`, values).then((r) => r.data),

  cancel: (id: string, reason: string) => call<{ message: string }>('delete', `/auctions/${id}`, undefined, { reason }).then((r) => r.data),

  settlement: (id: string, signal?: AbortSignal) => call<AuctionSettlementDto>('get', `/auctions/${id}/settlement`, undefined, undefined, signal).then((r) => r.data),

  settle: (id: string, force = false) => call<AuctionSettlementDto>('post', `/auctions/${id}/settle`, { force }).then((r) => r.data),

  download: (id: string) => call<DeliverableDownloadDto>('post', `/auctions/${id}/settlement/download-url`).then((r) => r.data),

  getCertificate: (id: string, signal?: AbortSignal) =>
    call<AuctionCertificateDto>('get', `/auctions/${id}/certificate`, undefined, undefined, signal).then((r) => r.data),

  getMyCollection: (signal?: AbortSignal): Promise<MyCollectionItemDto[]> =>
    call<MyCollectionItemDto[]>('get', '/auctions/my-collection', undefined, undefined, signal).then((r) => r.data),

  getProvenance: (artworkId: string, signal?: AbortSignal): Promise<ArtworkProvenanceDto> =>
    call<ArtworkProvenanceDto>('get', `/auctions/artworks/${artworkId}/provenance`, undefined, undefined, signal).then((r) => r.data),

  getCommercialRights: (auctionId: string, signal?: AbortSignal): Promise<CommercialRightsDeedDto> =>
    call<CommercialRightsDeedDto>('get', `/auctions/${auctionId}/commercial-rights`, undefined, undefined, signal).then((r) => r.data),

  getMyActiveBids: async (
    cursor?: string,
    limit = 12,
    signal?: AbortSignal,
  ): Promise<{ items: MyActiveBidDto[]; meta: MyActiveBidsMeta }> => {
    const res = await call<MyActiveBidDto[]>('get', '/auctions/my-active-bids', undefined, { cursor, limit }, signal);
    const meta: MyActiveBidsMeta = {
      nextCursor: typeof res.meta?.nextCursor === 'string' ? res.meta.nextCursor : null,
      count: typeof res.meta?.count === 'number' ? res.meta.count : 0,
      totalLockedAmount: typeof res.meta?.totalLockedAmount === 'number' ? res.meta.totalLockedAmount : 0,
    };
    return { items: res.data ?? [], meta };
  },

  getEligibleArtworks: async (
    cursor?: string,
    limit = 12,
    signal?: AbortSignal,
  ): Promise<{ items: EligibleArtworkDto[]; nextCursor: string | null }> => {
    const res = await call<EligibleArtworkDto[]>('get', '/auctions/eligible-artworks', undefined, { cursor, limit }, signal);
    const nextCursor = typeof res.meta?.nextCursor === 'string' ? res.meta.nextCursor : null;
    return { items: res.data ?? [], nextCursor };
  },

  getSellerStatistics: (creatorId: string, signal?: AbortSignal): Promise<SellerStatisticsDto> =>
    call<SellerStatisticsDto>('get', `/creator-profiles/${creatorId}/statistics`, undefined, undefined, signal).then((r) => r.data),

  /** Điểm đánh giá người bán theo userId — dùng cho người bán không có hồ sơ nghệ sĩ. */
  getSellerRating: (sellerId: string, signal?: AbortSignal): Promise<SellerRatingDto> =>
    call<SellerRatingDto>('get', `/auctions/sellers/${sellerId}/rating`, undefined, undefined, signal).then((r) => r.data),

  getWallet: (signal?: AbortSignal): Promise<WalletOverviewDto> =>
    call<WalletOverviewDto>('get', '/wallets/me', undefined, undefined, signal).then((r) => r.data),

  requestPhysicalDelivery: (auctionId: string, payload: RequestPhysicalDeliveryPayload): Promise<AuctionDeliveryDto> =>
    call<AuctionDeliveryDto>('post', `/auctions/${auctionId}/delivery/request-physical`, payload).then((r) => r.data),

  declinePhysicalDelivery: (auctionId: string): Promise<{ message: string }> =>
    call<{ message: string }>('post', `/auctions/${auctionId}/delivery/decline-physical`).then((r) => r.data),

  /**
   * Người thắng bỏ bước giao nhận bưu cục, nhận tranh điện tử ngay.
   * Ký quỹ giải ngân tức thì cho người bán — chỉ gọi sau khi người dùng đã xác nhận cảnh báo.
   */
  acceptDigitalDelivery: (auctionId: string): Promise<AuctionDeliveryDto> =>
    call<AuctionDeliveryDto>('post', `/auctions/${auctionId}/delivery/accept-digital`).then((r) => r.data),

  /**
   * Admin phân xử khiếu nại giao nhận:
   * 'release' giải ngân cho seller, 'refund' hoàn tiền cho buyer,
   * 'close' đóng hồ sơ khi ký quỹ đã giải ngân (không thể hoàn tiền).
   */
  resolveDeliveryDispute: (
    auctionId: string,
    decision: 'release' | 'refund' | 'close',
    note?: string | null,
  ): Promise<AuctionDeliveryDto> =>
    call<AuctionDeliveryDto>('post', `/auctions/${auctionId}/delivery/resolve`, { decision, note }).then((r) => r.data),

  /** Người mua đánh giá người bán sau khi giao dịch khép lại (1–5 sao). */
  rateAuctionSeller: (
    auctionId: string,
    payload: { rating: number; comment?: string | null },
  ): Promise<SellerRatingResult> =>
    call<SellerRatingResult>('post', `/auctions/${auctionId}/rate-seller`, payload).then((r) => r.data),

  /** Tải ảnh bằng chứng khiếu nại trực tiếp từ máy người dùng. */
  uploadDisputeEvidence: async (
    auctionId: string,
    file: File,
  ): Promise<{ fileUrl: string; fileName: string; fileSizeBytes: number }> => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiClient.post<
      ApiResponse<{ fileUrl: string; fileName: string; fileSizeBytes: number }>
    >(`/auctions/${auctionId}/delivery/dispute-evidence`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    if (!res.data.data) {
      throw new Error(res.data.error?.detail || 'Không tải được ảnh bằng chứng.');
    }
    return res.data.data;
  },

  /**
   * Người bán tải ảnh biên lai bưu cục / ảnh kiện hàng trực tiếp từ máy.
   * `kind = receipt | package`; trả URL tuyệt đối để truyền vào `updateShipping`.
   */
  uploadShippingEvidence: async (
    auctionId: string,
    file: File,
    kind: 'receipt' | 'package',
  ): Promise<{ fileUrl: string; fileName: string; fileSizeBytes: number }> => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiClient.post<
      ApiResponse<{ fileUrl: string; fileName: string; fileSizeBytes: number }>
    >(`/auctions/${auctionId}/delivery/ship-evidence?kind=${kind}`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    if (!res.data.data) {
      throw new Error(res.data.error?.detail || 'Không tải được ảnh.');
    }
    return res.data.data;
  },

  updateShipping: (auctionId: string, payload: UpdateShippingPayload): Promise<AuctionDeliveryDto> =>
    call<AuctionDeliveryDto>('post', `/auctions/${auctionId}/delivery/ship`, payload).then((r) => r.data),

  /**
   * Người bán báo bưu phẩm đã đến nơi. KHÔNG giải ngân, KHÔNG đổi trạng thái đơn —
   * chỉ ghi nhận để người mua / Admin đối soát. Đơn phải đang InTransit; nếu lúc gửi hàng
   * không khai link tra cứu hành trình thì backend bắt buộc `arrivalProofUrl`.
   */
  reportDeliveryArrival: (
    auctionId: string,
    payload?: { arrivalProofUrl?: string | null },
  ): Promise<AuctionDeliveryDto> =>
    call<AuctionDeliveryDto>('post', `/auctions/${auctionId}/delivery/report-arrival`, payload ?? {})
      .then((r) => r.data),

  /** Tải ảnh bưu kiện đã đến nơi (dùng chung endpoint ship-evidence với `kind=arrival`). */
  uploadArrivalProof: async (
    auctionId: string,
    file: File,
  ): Promise<{ fileUrl: string; fileName: string; fileSizeBytes: number }> => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiClient.post<
      ApiResponse<{ fileUrl: string; fileName: string; fileSizeBytes: number }>
    >(`/auctions/${auctionId}/delivery/ship-evidence?kind=arrival`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    if (!res.data.data) {
      throw new Error(res.data.error?.detail || 'Không tải được ảnh.');
    }
    return res.data.data;
  },

  confirmDelivery: (auctionId: string, payload?: { deliveryReceiptUrl?: string }): Promise<AuctionDeliveryDto> =>
    call<AuctionDeliveryDto>('post', `/auctions/${auctionId}/delivery/confirm`, payload).then((r) => r.data),

  disputeDelivery: (
    auctionId: string,
    payload: {
      reason: string;
      evidenceUrl?: string;
      evidenceImageUrls?: string[];
      evidenceVideoUrl?: string | null;
    },
  ): Promise<AuctionDeliveryDto> =>
    call<AuctionDeliveryDto>('post', `/auctions/${auctionId}/delivery/dispute`, payload).then((r) => r.data),

  /** Người bán kháng cáo quyết định phân xử, kèm bằng chứng (URL đã tải qua `uploadDisputeMedia`). */
  submitDeliveryAppeal: (
    auctionId: string,
    payload: { reason: string; imageUrls?: string[]; videoUrl?: string | null },
  ): Promise<AuctionDeliveryDto> =>
    call<AuctionDeliveryDto>('post', `/auctions/${auctionId}/delivery/appeal`, payload).then((r) => r.data),

  /** Ban quản trị chấp nhận (accept) hoặc bác (reject) kháng cáo của người bán. */
  resolveDeliveryAppeal: (
    auctionId: string,
    decision: 'accept' | 'reject',
    note: string,
  ): Promise<AuctionDeliveryDto> =>
    call<AuctionDeliveryDto>('post', `/auctions/${auctionId}/delivery/appeal/resolve`, {
      decision,
      note,
    }).then((r) => r.data),

  /**
   * Tải NHIỀU bằng chứng khiếu nại trong một lần: tối đa 5 ảnh (8MB/ảnh) + 1 video (80MB).
   * Trả URL để truyền vào `disputeDelivery`.
   */
  uploadDisputeMedia: async (
    auctionId: string,
    files: { images?: File[]; video?: File | null },
  ): Promise<DisputeMediaUploadResult> => {
    const formData = new FormData();
    for (const image of files.images ?? []) formData.append('files', image);
    if (files.video) formData.append('files', files.video);

    const res = await apiClient.post<ApiResponse<DisputeMediaUploadResult>>(
      `/auctions/${auctionId}/delivery/dispute-media`,
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 120000 },
    );
    if (!res.data.data) throw new Error(res.data.error?.detail || 'Không tải được bằng chứng khiếu nại.');
    return res.data.data;
  },

  /**
   * Huỷ đăng ký Auto-bid của chính người dùng. Lượt đặt giá đang dẫn đầu vẫn giữ nguyên —
   * chỉ dừng việc tự động nâng giá khi bị đè.
   */
  cancelAutoBid: (auctionId: string): Promise<CancelAutoBidResult> =>
    call<CancelAutoBidResult>('delete', `/auctions/${auctionId}/auto-bid`).then((r) => r.data),

  /** Danh sách phiên người dùng đang theo dõi ("Phiên tôi đang theo dõi"). */
  getMyWatched: async (
    cursor?: string,
    limit = 12,
    signal?: AbortSignal,
  ): Promise<{ items: AuctionListItemDto[]; nextCursor: string | null }> => {
    const page = await list<AuctionListItemDto>('/auctions/my-watches', { cursor, limit }, signal);
    return { items: page.items, nextCursor: page.nextCursor };
  },

  /** Ban quản trị: danh sách án phạt giao hàng của người bán. */
  getPenalties: async (
    filters: AuctionPenaltyFilters = {},
    cursor?: string,
    limit = 20,
    signal?: AbortSignal,
  ): Promise<{ items: AuctionPenaltyAdminDto[]; nextCursor: string | null }> => {
    const page = await list<AuctionPenaltyAdminDto>('/auctions/penalties', { ...filters, cursor, limit }, signal);
    return { items: page.items, nextCursor: page.nextCursor };
  },

  /** Ban quản trị: thu hồi một án phạt (bắt buộc nêu lý do, tối đa 500 ký tự). */
  revokePenalty: (penaltyId: string, reason: string): Promise<AuctionPenaltyRevokeResultDto> =>
    call<AuctionPenaltyRevokeResultDto>('post', `/auctions/penalties/${penaltyId}/revoke`, { reason }).then((r) => r.data),

  /**
   * Người bán tự đọc lịch sử bị báo cáo: lý do người mua nêu, kết luận của Ban quản trị,
   * mức phạt, số phiên còn bị trừ và tình trạng khoá bán.
   */
  getMyPenalties: async (
    cursor?: string,
    limit = 10,
    signal?: AbortSignal,
  ): Promise<MyPenaltiesResult> => {
    const res = await call<MyAuctionPenaltyDto[]>('get', '/auctions/my-penalties', undefined, { cursor, limit }, signal);
    const meta = res.meta ?? {};
    const rawSummary = (meta.summary ?? null) as Partial<MyPenaltySummary> | null;
    return {
      items: res.data ?? [],
      nextCursor: typeof meta.nextCursor === 'string' ? meta.nextCursor : null,
      total: typeof meta.total === 'number' ? meta.total : (res.data ?? []).length,
      summary: {
        currentLevel: rawSummary?.currentLevel ?? 0,
        activeSurchargePercent: rawSummary?.activeSurchargePercent ?? 0,
        surchargeSessionsRemaining: rawSummary?.surchargeSessionsRemaining ?? 0,
        bannedUntil: rawSummary?.bannedUntil ?? null,
        activePenaltyCount: rawSummary?.activePenaltyCount ?? 0,
        consumedPenaltyCount: rawSummary?.consumedPenaltyCount ?? 0,
        revokedPenaltyCount: rawSummary?.revokedPenaltyCount ?? 0,
      },
    };
  },

  getReceipts: (auctionId: string, signal?: AbortSignal): Promise<AuctionReceiptDto[]> =>
    call<AuctionReceiptDto[]>('get', `/auctions/${auctionId}/receipts`, undefined, undefined, signal).then((r) => r.data),

  getPhysicalDeliveries: (params?: { role?: string; status?: string }, signal?: AbortSignal): Promise<PhysicalDeliveryListItemDto[]> =>
    call<PhysicalDeliveryListItemDto[]>('get', '/auctions/deliveries', undefined, params, signal).then((r) => r.data),

  /** Admin: nhờ AI tóm tắt & nhận xét bảng số liệu đấu giá (client gọi tối đa 1 lần/ngày). */
  summarizeAdminAuctionStats: (
    statsText: string,
    signal?: AbortSignal,
  ): Promise<{ summary: string; modelVersion?: string | null; generatedAt: string }> =>
    call<{ summary: string; modelVersion?: string | null; generatedAt: string }>(
      'post',
      '/admin/dashboard/auction-ai-summary',
      { statsText },
      undefined,
      signal,
    ).then((r) => r.data),
};

