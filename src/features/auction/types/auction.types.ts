export const auctionStatusLabels: Record<string, string> = {
  Scheduled: 'Sắp diễn ra',
  Active: 'Đang diễn ra',
  Ended: 'Đã kết thúc',
  Settled: 'Đã chốt (tệp số)',
  Cancelled: 'Đã hủy',
  Expired: 'Hết hạn thanh toán',
  AwaitingPhysical: 'Chờ xác nhận tranh vật lý',
  InTransit: 'Đang giao tranh vật lý',
  Completed: 'Hoàn tất giao dịch',
  Disputed: 'Đang khiếu nại (đóng băng ký quỹ)',
};

export interface AuctionArtworkDto {
  artworkId: string;
  artworkTitle: string;
  thumbnailUrl: string | null;
  imageUrl: string | null;
  style: string | null;
  createdAt?: string | null;
  resolution?: string | null;
  fileSizeBytes?: number | null;
  fileFormat?: string | null;
  deliverableCount?: number;
}

export interface AuctionListItemDto {
  auctionId: string;
  artwork: AuctionArtworkDto | null;
  currentPrice: number;
  bidCount: number;
  startAt: string;
  endAt: string;
  auctionStatus: string;
  watchCount: number;
  hasPhysicalCopy?: boolean;
  physicalDescription?: string | null;
  /** Giá chốt cuối cùng — null khi phiên chưa settle. */
  finalPrice?: number | null;
}

export interface AuctionDetailDto extends AuctionListItemDto {
  seller: {
    userId: string;
    fullName: string | null;
    creatorProfileId?: string | null;
  } | null;
  startPrice: number;
  bidStep: number;
  buyNowPrice: number | null;
  winnerId: string | null;
  leadingBidderId: string | null;
  startAt: string;
  paymentDeadline: string | null;
  isWatching: boolean;
  serverTime?: string;
  participants: AuctionParticipantDto[];
  requiresPhysicalDelivery?: boolean | null;
  /** Kiểm duyệt đã xác nhận gian lận: chặn nhận giá mới, hiện banner cho mọi người. */
  biddingBlocked?: boolean;
  biddingBlockedReason?: string | null;
  physicalChoiceDeadline?: string | null;
  delivery?: AuctionDeliveryDto | null;
  receipts?: AuctionReceiptDto[] | null;
  /** Mức phạt hiện tại của người bán trên thang 5 mức (0 = chưa bị phạt). */
  sellerPenaltyLevel?: number;
  /** Giá trần auto-bid của chính người đang xem (null nếu chưa đăng ký). */
  myAutoBidMax?: number | null;
}

/** Payload của SignalR event `DeliveryUpdated` (BE phát khi thông tin giao nhận thay đổi). */
export interface DeliveryUpdatedPayload {
  auctionId: string;
  auctionStatus?: string | null;
  delivery?: AuctionDeliveryDto | null;
}

export interface AuctionDeliveryDto {
  id: string;
  auctionId: string;
  recipientId: string;
  recipientName: string;
  recipientPhone: string;
  shippingAddress: string;
  noteToSeller?: string | null;
  carrierName?: string | null;
  trackingCode?: string | null;
  trackingUrl?: string | null;
  shippingReceiptUrl?: string | null;
  packageImageUrl?: string | null;
  deliveryReceiptUrl?: string | null;
  status: 'AwaitingShipment' | 'InTransit' | 'Delivered' | 'Disputed' | 'Cancelled' | 'Resolved' | string;
  shippedAt?: string | null;
  deliveredAt?: string | null;
  confirmedAt?: string | null;
  disputeReason?: string | null;
  disputeEvidenceUrl?: string | null;
  /** Danh sách ảnh bằng chứng khiếu nại (tối đa 5) — gộp cả ảnh cũ lẫn ảnh tải lên nhiều. */
  disputeImageUrls?: string[] | null;
  /** Video bằng chứng khiếu nại (tối đa 1). */
  disputeVideoUrl?: string | null;
  /** Moc he thong tu dong xac nhan da nhan hang (shippedAt + 48h). */
  autoConfirmAt?: string | null;
  /** Khieu nai gui sau khi ky quy da giai ngan — khong con quy de dong bang/hoan. */
  isPostPayoutDispute?: boolean;
  /** Ket qua phan xu: release | refund | paid-out. Null khi chua xu ly. */
  disputeResolution?: 'release' | 'refund' | 'paid-out' | string | null;
  disputeResolvedAt?: string | null;
  disputeResolvedNote?: string | null;
  /** Thoi diem nguoi mua mo khieu nai — han 24h nguoi ban gui bang chung khang cao. */
  disputeOpenedAt?: string | null;
  /** Nguoi mua duoc phep danh gia nguoi ban cho phien nay. */
  canRateSeller?: boolean;
  /** Nguoi mua da danh gia nguoi ban cho phien nay roi. */
  hasRatedSeller?: boolean;
  /** Nguoi ban bao buu pham da den noi (chi doi soat — khong giai ngan). */
  sellerReportedDeliveredAt?: string | null;
  /** Anh buu kien da den noi — bat buoc khi don gui hang khong co link tra cuu hanh trinh. */
  arrivalProofUrl?: string | null;
  /** Kháng cáo của người bán sau khi Admin phân xử khiếu nại. */
  sellerAppealReason?: string | null;
  sellerAppealImageUrls?: string[] | null;
  sellerAppealVideoUrl?: string | null;
  sellerAppealAt?: string | null;
  /** Pending | Accepted | Rejected. Null = chưa kháng cáo. */
  sellerAppealStatus?: 'Pending' | 'Accepted' | 'Rejected' | string | null;
  sellerAppealResolvedAt?: string | null;
  sellerAppealResolvedNote?: string | null;
}

/** Kết quả đánh giá người bán sau khi giao dịch đấu giá khép lại. */
export interface SellerRatingResult {
  reviewId: string;
  auctionId: string;
  sellerId: string;
  creatorProfileId: string | null;
  rating: number;
  comment?: string | null;
  createdAt: string;
  sellerRatingAverage: number;
  sellerRatingCount: number;
}

export interface PhysicalDeliveryListItemDto {  auctionId: string;
  artworkId: string;
  artworkTitle: string;
  artworkImageUrl?: string | null;
  artworkStyle?: string | null;
  sellerId: string;
  sellerName: string;
  winnerId?: string | null;
  winnerName?: string | null;
  auctionStatus: string;
  currentPrice: number;
  finalPrice?: number | null;
  hasPhysicalCopy: boolean;
  physicalDescription?: string | null;
  physicalChoiceDeadline?: string | null;
  requiresPhysicalDelivery?: boolean | null;
  /** Kiểm duyệt đã xác nhận gian lận: chặn nhận giá mới, hiện banner cho mọi người. */
  biddingBlocked?: boolean;
  biddingBlockedReason?: string | null;
  delivery?: AuctionDeliveryDto | null;
  escrowStatus: string;
  /** Ho so nghe si cua nguoi ban — dung cho form danh gia sau khieu nai. */
  sellerCreatorProfileId?: string | null;
}

export interface AuctionReceiptDto {
  receiptType: 'EscrowDeposit' | 'CarrierShipping' | 'ProofOfDelivery' | 'SettlementPayout' | string;
  receiptNumber: string;
  issuedAt: string;
  amount: number;
  feeAmount?: number | null;
  netAmount?: number | null;
  title: string;
  proofImageUrl?: string | null;
  description?: string | null;
  payerId?: string | null;
  payeeId?: string | null;
}

export interface RequestPhysicalDeliveryPayload {
  recipientName: string;
  recipientPhone: string;
  shippingAddress: string;
  noteToSeller?: string | null;
}

export interface UpdateShippingPayload {
  carrierName: string;
  trackingCode: string;
  trackingUrl?: string | null;
  shippingReceiptUrl?: string | null;
  packageImageUrl?: string | null;
}

export interface AuctionParticipantDto {
  userId: string;
  fullName: string | null;
  role: 'Seller' | 'Bidder' | string;
  highestBid: number | null;
  bidCount: number;
}

export interface BidDto {
  bidId: string;
  bidderId: string;
  bidderFullName?: string | null;
  bidder: { userId: string; fullName: string | null; avatarUrl?: string | null } | null;
  amount: number;
  holdAmount: number;
  bidStatus: string;
  placedAt: string;
}

export interface AuctionRequest {
  artworkId: string;
  startPrice: number;
  bidStep: number;
  buyNowPrice?: number | null;
  startAt: string;
  endAt: string;
  hasPhysicalCopy?: boolean;
  physicalDescription?: string | null;
}

export interface AuctionFilters {
  status?: string;
  minPrice?: number;
  maxPrice?: number;
  sort?: string;
  sellerId?: string;
}

export interface AuctionSettlementDto {
  auctionId: string;
  winnerId: string | null;
  finalPrice: number;
  settledAt: string | null;
  paymentOrderStatus: string | null;
  artworkOwnershipId: string | null;
  paymentDeadline: string | null;
  escrowHeldAmount: number | null;
}

export interface AuctionPage<T> {
  items: T[];
  nextCursor: string | null;
  total: number | null;
}

/** Payload trả về khi API đặt giá / auto-bid gặp lỗi 409 Conflict */
export interface AuctionBidConflictDto {
  currentPrice: number;
  minimumNextBid: number;
  endAt: string;
}

export interface EligibleArtworkDto {
  artworkId: string;
  title: string;
  thumbnailUrl: string | null;
  imageUrl: string;
  style: string | null;
}

export interface MyActiveBidDto {
  auctionId: string;
  artworkId: string;
  artworkTitle: string;
  participationStatus: 'Leading' | 'Outbid' | string;
  currentPrice: number;
  minimumNextBid: number;
  endAt: string;
  lockedAmount: number;
  lastBidAt: string;
  lastBidId: string;
}

export interface MyActiveBidsMeta {
  nextCursor: string | null;
  count: number;
  totalLockedAmount: number;
}

export interface SellerStatisticsDto {
  commissionCompletionRate: number;
  successfulAuctionCount: number;
  averageRating: number;
  reviewCount: number;
}

/** Điểm đánh giá công khai của người bán (kể cả người bán không có hồ sơ nghệ sĩ). */
export interface SellerRatingDto {
  sellerId: string;
  averageRating: number;
  reviewCount: number;
}

export interface WalletDto {
  walletId: string;
  balance: number;
  lockedBalance: number;
  currency: string;
  walletStatus: string;
}

export interface WalletOverviewDto {
  wallet: WalletDto;
  summary: {
    escrowHeld: number;
    totalWithdrawn: number;
    pendingPayout: number;
  };
}

/** Realtime SignalR Event Payloads */
export interface BidPlacedPayload {
  auctionId: string;
  bid: BidDto;
  currentPrice: number;
  minimumNextBid: number;
  endAt: string;
  auctionStatus: string;
}

export interface AuctionExtendedPayload {
  auctionId: string;
  bidId: string;
  oldEndAt: string;
  endAt: string;
}

export interface AuctionStatusChangedPayload {
  auctionId: string;
  status: string;
  currentPrice: number;
  endAt: string;
}

export interface DeliverableDownloadDto {
  downloadUrl: string;
  expiresAt: string;
  fileName: string;
  mimeType?: string | null;
  fileSizeBytes?: number | null;
  certificateNumber?: string | null;
  licenseType?: string | null;
  artworkImageUrl?: string | null;
  artworkImageDownloadUrl?: string | null;
  artworkTitle?: string | null;
}

export interface AuctionCertificateDto {
  certificateNumber: string;
  auctionId: string;
  artworkId: string;
  artworkTitle: string;
  artworkImageUrl?: string | null;
  style?: string | null;
  creatorId: string;
  creatorName?: string | null;
  ownerId: string;
  ownerName?: string | null;
  finalPrice: number;
  issuedAt: string;
  verificationCode: string;
  digitalSignature: string;
  licenseType: string;
}

export interface MyCollectionItemDto {
  artworkId: string;
  title: string;
  thumbnailUrl: string | null;
  imageUrl: string;
  style: string | null;
  creatorId: string;
  creatorName: string;
  acquiredAt: string;
  auctionId: string | null;
  finalPrice: number | null;
  certificateNumber: string | null;
  exclusiveBadge: string;
}

export interface ArtworkProvenanceHistoryItemDto {
  ownerId: string;
  ownerName: string;
  acquiredAt: string;
  releasedAt: string | null;
  transferReason: string;
  auctionId: string | null;
  price: number | null;
  isCurrent: boolean;
}

export interface ArtworkProvenanceDto {
  artworkId: string;
  artworkTitle: string;
  imageUrl: string | null;
  creatorId: string;
  creatorName: string;
  createdAt: string;
  currentOwnerId: string | null;
  currentOwnerName: string | null;
  isCurrentOwnerCollector: boolean;
  exclusiveBadge: string;
  history: ArtworkProvenanceHistoryItemDto[];
}

/** Payload sửa phiên (AUCT-04) — người bán chỉ sửa được phiên Scheduled chưa có bid. */
export interface AuctionUpdatePayload {
  startPrice?: number;
  bidStep?: number;
  buyNowPrice?: number | null;
  startAt?: string;
  endAt?: string;
  /** Xoá giá mua ngay (buyNowPrice = null) — cần cờ riêng vì null = "không đổi". */
  clearBuyNowPrice?: boolean;
}

/** Kết quả huỷ đăng ký Auto-bid của chính người dùng. */
export interface CancelAutoBidResult {
  message: string;
}

/** Kết quả tải nhiều bằng chứng khiếu nại (tối đa 5 ảnh + 1 video). */
export interface DisputeMediaUploadResult {
  images: { fileUrl: string; fileName: string; fileSizeBytes: number; kind: string }[];
  videoUrl: string | null;
  imageCount: number;
  hasVideo: boolean;
}

/** Một án phạt giao hàng nhìn từ phía Ban quản trị. */
export interface AuctionPenaltyAdminDto {
  penaltyId: string;
  sellerId: string;
  sellerName: string | null;
  sellerEmail: string | null;
  strikeLevel: number;
  status: 'Active' | 'Revoked' | 'Expired' | string;
  surchargePercent: number | null;
  sessionsTotal: number;
  sessionsUsed: number;
  banUntil: string | null;
  escrowReleasedAtStrike: boolean;
  sourceAuctionId: string;
  sourceDeliveryId: string | null;
  reason: string | null;
  revokedAt: string | null;
  revokedByAdminName: string | null;
  revokeReason: string | null;
  createdAt: string;
}

export interface AuctionPenaltyRevokeResultDto {
  penaltyId: string;
  sellerId: string;
  strikeLevel: number;
  status: string;
  revokedAt: string;
  revokeReason: string | null;
}

/** Một lần bị báo cáo / bị phạt, nhìn từ phía chính người bán. */
export interface MyAuctionPenaltyDto {
  penaltyId: string;
  strikeLevel: number;
  status: 'Active' | 'Consumed' | 'Revoked' | string;
  surchargePercent: number | null;
  sessionsTotal: number;
  sessionsUsed: number;
  banUntil: string | null;
  escrowReleasedAtStrike: boolean;
  /** Kết luận của Ban quản trị cho án phạt này. */
  reason: string | null;
  /** Lý do người mua nêu khi gửi khiếu nại. */
  buyerComplaint: string | null;
  /** Ghi chú phân xử của Ban quản trị. */
  adminNote: string | null;
  /** refund = người mua được hoàn tiền; paid-out = tiền đã về ví người bán. */
  disputeResolution: 'refund' | 'paid-out' | 'release' | string | null;
  evidenceImageCount: number;
  hasEvidenceVideo: boolean;
  sourceAuctionId: string;
  sourceDeliveryId: string | null;
  artworkTitle: string | null;
  artworkThumbnailUrl: string | null;
  revokedAt: string | null;
  revokeReason: string | null;
  createdAt: string;
}

/** Tình trạng bán hiện tại của người bán. */
export interface MyPenaltySummary {
  currentLevel: number;
  activeSurchargePercent: number;
  surchargeSessionsRemaining: number;
  bannedUntil: string | null;
  /** Án đang phải chịu ngay lúc này (còn phụ phí hoặc còn khoá bán). */
  activePenaltyCount: number;
  /** Án đã trừ hết số phiên phụ phí — không còn hiệu lực nhưng không bị thu hồi. */
  consumedPenaltyCount: number;
  revokedPenaltyCount: number;
}

export interface MyPenaltiesResult {
  items: MyAuctionPenaltyDto[];
  nextCursor: string | null;
  total: number;
  summary: MyPenaltySummary;
}

export interface AuctionPenaltyFilters {
  status?: string;
  sellerId?: string;
  minLevel?: number;
}

export interface CommercialRightsDeedDto {
  auctionId: string;
  artworkId: string;
  artworkTitle: string;
  artworkImageUrl?: string | null;
  certificateNumber: string;
  verificationCode: string;
  digitalSignature: string;
  creatorId: string;
  creatorName: string;
  ownerId: string;
  ownerName: string;
  finalPrice: number;
  settledAt: string;
  scopeOfRights: string;
  commercialExploitationAllowed: boolean;
  vtuberAndGameDevAllowed: boolean;
  resellAllowed: boolean;
  moralRightsRetainedByArtist: boolean;
  termsAndConditions: string;
}



