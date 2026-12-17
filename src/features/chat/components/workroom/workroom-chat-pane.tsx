'use client';

import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileText,
  FolderKanban,
  Languages,
  Lock,
  PanelLeftClose,
  Paperclip,
  Plus,
  Send,
  ShieldAlert,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import type { Commission } from '@/types/commission.types';
import type { ChatMessageDto, ChatRoomDto } from '../../types/chat.types';
import { WorkroomAddons } from '../workroom-addons';
import { RefreshCw } from 'lucide-react';
import { formatUniformDateTime } from '@/lib/date-utils';
import {
  formatShortTime,
  formatVnd,
  isImageUrl,
  isPdfUrl,
  isRenderableImageUrl,
  resolveAttachmentUrl,
} from './workroom-utils';

export interface PendingMessage {
  tempId: string;
  body: string;
}

interface WorkroomChatPaneProps {
  room: ChatRoomDto;
  commission: Commission | null;
  userId?: string | null;
  isCreator: boolean;
  partnerDisplayName: string;
  messages: ChatMessageDto[];
  pending: PendingMessage[];
  partnerTyping: boolean;
  partnerReadMine: boolean;
  lastMineId: string | null;
  autoTranslate: boolean;
  onToggleAutoTranslate: () => void;
  translatingIds: string[];
  failedTranslationIds: string[];
  onTranslateMessage: (messageId: string, force?: boolean) => void;
  draft: string;
  onDraftChange: (text: string) => void;
  selectedFile: File | null;
  selectedFilePreview: string | null;
  onSelectFile: (file: File) => void;
  onClearSelectedFile: () => void;
  onSendMessage: (e: React.FormEvent) => void;
  onOpenAssetPicker: () => void;
  sending: boolean;
  uploading: boolean;
  isChatDisabled: boolean;
  error: string | null;
  depositingEscrow: boolean;
  onDepositEscrow: () => void;
  onOpenDisputeDetails: () => void;
  onOpenCancelModal: () => void;
  onCommissionUpdated: (next: Commission) => void;
  onOpenLightbox: (url: string, caption?: string) => void;
  noticeFolded: boolean;
  onToggleNoticeFolded: () => void;
  onTyping: () => void;
  bottomRef: React.RefObject<HTMLDivElement | null>;
  showCollapseBtn?: boolean;
  onCollapseLeft?: () => void;
  hidePaneHead?: boolean;
  onRefresh?: () => void;
}

function renderLinkifiedText(
  body: string,
  onOpenLightbox: (url: string, caption?: string) => void,
) {
  const urlRegex = /(https?:\/\/[^\s<]+)/g;
  const parts = body.split(urlRegex);
  return parts.map((part, idx) => {
    if (!/^https?:\/\//i.test(part)) {
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    }
    if (isRenderableImageUrl(part)) {
      return (
        <button
          key={`${idx}-${part.slice(0, 12)}`}
          type="button"
          className="att-img-btn"
          style={{ marginTop: 6 }}
          onClick={() => onOpenLightbox(part, 'Hình ảnh từ liên kết')}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={part} alt="Hình ảnh chia sẻ" />
          <div className="att-img-cap">
            <span>Xem ảnh gốc</span>
            <ExternalLink className="ico xs" />
          </div>
        </button>
      );
    }
    if (isPdfUrl(part)) {
      return (
        <a
          key={`${idx}-${part.slice(0, 12)}`}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="att-card"
          style={{ marginTop: 6, textDecoration: 'none', color: 'inherit' }}
        >
          <div className="att-ico">
            <FileText className="ico sm" />
          </div>
          <div className="att-info">
            <b>Tài liệu PDF đính kèm</b>
            <small>{part}</small>
          </div>
          <ExternalLink className="ico xs" />
        </a>
      );
    }
    return (
      <a
        key={`${idx}-${part.slice(0, 12)}`}
        href={part}
        target="_blank"
        rel="noopener noreferrer"
        style={{
          color: 'var(--accent)',
          textDecoration: 'underline',
          wordBreak: 'break-all',
        }}
      >
        {part}
      </a>
    );
  });
}

export function WorkroomChatPane({
  room,
  commission,
  userId,
  isCreator,
  partnerDisplayName,
  messages,
  pending,
  partnerTyping,
  partnerReadMine,
  lastMineId,
  autoTranslate,
  onToggleAutoTranslate,
  translatingIds,
  failedTranslationIds,
  onTranslateMessage,
  draft,
  onDraftChange,
  selectedFile,
  selectedFilePreview,
  onSelectFile,
  onClearSelectedFile,
  onSendMessage,
  onOpenAssetPicker,
  sending,
  uploading,
  isChatDisabled,
  error,
  depositingEscrow,
  onDepositEscrow,
  onOpenDisputeDetails,
  onOpenCancelModal,
  onCommissionUpdated,
  onOpenLightbox,
  noticeFolded,
  onToggleNoticeFolded,
  onTyping,
  bottomRef,
  showCollapseBtn = false,
  onCollapseLeft,
  hidePaneHead = false,
  onRefresh,
}: WorkroomChatPaneProps) {
  const [hasAddonMessages, setHasAddonMessages] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const addonOpenRef = useRef<(() => void) | null>(null);

  const disputeResolved =
    commission?.dispute?.status === 'Resolved' ||
    commission?.dispute?.status === 'Closed';
  const showDisputeBanner = Boolean(
    commission && (commission.status === 'Disputed' || commission.dispute),
  );
  const showCancelRequestBanner =
    commission?.cancellationRequestStatus === 'Pending';
  const showPendingEscrowBanner =
    commission?.status === 'InProgress' && commission?.escrowStatus === 'Pending';
  const canOpenAddonDialog = Boolean(
    commission &&
      commission.status === 'InProgress' &&
      (commission.escrowHeldAmount ?? 0) > 0,
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!isChatDisabled && !sending && !uploading && (draft.trim() || selectedFile)) {
        const fakeEvent = { preventDefault: () => undefined } as React.FormEvent;
        onSendMessage(fakeEvent);
      }
    }
  };

  return (
    <>
      {!hidePaneHead && (
        <div className="pane-head">
          <h2>Trao đổi với {partnerDisplayName}</h2>
          <div className="pane-tools">
            {onRefresh && (
              <button
                type="button"
                className="iconbtn"
                onClick={onRefresh}
                title="Làm mới tin nhắn & trạng thái"
                aria-label="Làm mới"
              >
                <RefreshCw className="ico xs" />
              </button>
            )}
            <button
              type="button"
              className={`chipt ${autoTranslate ? 'on' : ''}`}
              onClick={onToggleAutoTranslate}
              title="Tự động dịch tin nhắn đối tác sang tiếng Việt"
            >
              <Languages className="ico xs" />
              Dịch AI
            </button>
            {showCollapseBtn && onCollapseLeft && (
              <button
                type="button"
                className="iconbtn pane-collapse-btn"
                onClick={onCollapseLeft}
                title="Thu gọn cột chat"
                aria-label="Thu gọn cột chat"
              >
                <PanelLeftClose className="ico sm" />
              </button>
            )}
          </div>
        </div>
      )}

      <div className="pane-notices">
        {hidePaneHead && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
            {onRefresh && (
              <button
                type="button"
                className="iconbtn"
                onClick={onRefresh}
                title="Làm mới tin nhắn & trạng thái"
                aria-label="Làm mới"
              >
                <RefreshCw className="ico xs" />
              </button>
            )}
            <button
              type="button"
              className={`chipt ${autoTranslate ? 'on' : ''}`}
              onClick={onToggleAutoTranslate}
            >
              <Languages className="ico xs" />
              Dịch AI {autoTranslate ? '(Bật)' : ''}
            </button>
          </div>
        )}

        {showDisputeBanner && (
          <div className={`alert-card ${disputeResolved ? 'resolved' : ''} ${noticeFolded ? 'folded' : ''}`}>
            <div className="alert-head">
              <ShieldAlert className="ico sm" />
              <b>
                {disputeResolved
                  ? 'Tranh chấp đã được trọng tài xử lý'
                  : 'Đơn hàng đang ở trạng thái tranh chấp'}
              </b>
              <button type="button" className="btn xs" onClick={onOpenDisputeDetails}>
                Chi tiết
              </button>
              <button
                type="button"
                className="iconbtn"
                style={{ width: 22, height: 22 }}
                onClick={onToggleNoticeFolded}
                aria-label="Thu gọn / mở thông báo"
              >
                {noticeFolded ? <ChevronDown className="ico xs" /> : <ChevronUp className="ico xs" />}
              </button>
            </div>
            <div className="alert-body" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
              {disputeResolved && commission?.dispute ? (
                <>
                  <span>
                    <strong>Trọng tài đã giải quyết khiếu nại</strong>
                    {commission.dispute.resolvedAt
                      ? ` (${formatUniformDateTime(commission.dispute.resolvedAt)})`
                      : ''}
                  </span>
                  {commission.dispute.resolution && (
                    <span>Phương án: {commission.dispute.resolution}</span>
                  )}
                  {(commission.dispute.clientRefundAmount || commission.dispute.artistPayAmount) ? (
                    <span className="tnum">
                      Hoàn khách: {formatVnd(commission.dispute.clientRefundAmount ?? 0)} · Trả họa sĩ:{' '}
                      {formatVnd(commission.dispute.artistPayAmount ?? 0)}
                    </span>
                  ) : null}
                  {commission.dispute.adminNote && (
                    <span>Ghi chú trọng tài: {commission.dispute.adminNote}</span>
                  )}
                </>
              ) : (
                <>
                  <span>
                    Trò chuyện &amp; bàn giao tạm thời bị giám sát cho đến khi trọng tài ra quyết định.
                  </span>
                  {commission?.dispute?.reason && (
                    <span>
                      Lý do: {commission.dispute.reason}
                      {commission.dispute.createdAt
                        ? ` · Mở lúc ${formatUniformDateTime(commission.dispute.createdAt)}`
                        : ''}
                    </span>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {showCancelRequestBanner && (
          <div className={`alert-card ${noticeFolded ? 'folded' : ''}`}>
            <div className="alert-head">
              <AlertTriangle className="ico sm" />
              <b>Có yêu cầu hủy đơn đang chờ phản hồi</b>
              <button type="button" className="btn xs warn" onClick={onOpenCancelModal}>
                Xem yêu cầu
              </button>
              <button
                type="button"
                className="iconbtn"
                style={{ width: 22, height: 22 }}
                onClick={onToggleNoticeFolded}
                aria-label="Thu gọn / mở thông báo"
              >
                {noticeFolded ? <ChevronDown className="ico xs" /> : <ChevronUp className="ico xs" />}
              </button>
            </div>
            <div className="alert-body">
              <span>Vui lòng phản hồi trong vòng 48 giờ theo chính sách hủy đơn.</span>
            </div>
          </div>
        )}

        {showPendingEscrowBanner && (
          <div className={`alert-card pending ${noticeFolded ? 'folded' : ''}`}>
            <div className="alert-head">
              <Wallet className="ico sm" style={{ color: 'var(--accent)' }} />
              <b>
                {commission?.isStagedEscrow
                  ? `Cần nạp ký quỹ Mốc #${commission.currentStage ?? 1}`
                  : 'Đơn hàng đang chờ nạp ký quỹ Escrow'}
              </b>
              {!isCreator && (
                <button
                  type="button"
                  className="btn xs primary"
                  disabled={depositingEscrow}
                  onClick={onDepositEscrow}
                >
                  {depositingEscrow ? 'Đang nạp...' : 'Nạp ký quỹ'}
                </button>
              )}
              <button
                type="button"
                className="iconbtn"
                style={{ width: 22, height: 22 }}
                onClick={onToggleNoticeFolded}
                aria-label="Thu gọn / mở thông báo"
              >
                {noticeFolded ? <ChevronDown className="ico xs" /> : <ChevronUp className="ico xs" />}
              </button>
            </div>
            <div className="alert-body">
              <span>
                {isCreator
                  ? 'Khách hàng đang chuẩn bị nạp ký quỹ vào ví tạm giữ để bạn bắt đầu giai đoạn này.'
                  : 'Nạp ký quỹ an toàn để kích hoạt mốc thực hiện tiếp theo.'}
              </span>
            </div>
          </div>
        )}

        {error && (
          <div role="alert" className="alert-card err">
            <div className="alert-head">
              <AlertTriangle className="ico sm" />
              <b>Thông báo</b>
            </div>
            <div style={{ marginTop: 3 }}>{error}</div>
          </div>
        )}
      </div>

      <div className="chat">
        {commission && (
          <WorkroomAddons
            commission={commission}
            isCreator={isCreator}
            onUpdated={onCommissionUpdated}
            onPresenceChanged={setHasAddonMessages}
            hideTriggerButton
            openTriggerRef={addonOpenRef}
          />
        )}

        {messages.length === 0 && pending.length === 0 && !hasAddonMessages ? (
          <div className="empty-wip" style={{ margin: 'auto 0' }}>
            <Sparkles className="ico lg" style={{ color: 'var(--accent)' }} />
            <b>Chưa có tin nhắn nào</b>
            <p>Hãy gửi lời chào hoặc đính kèm tài liệu để bắt đầu trao đổi chi tiết đơn vẽ.</p>
          </div>
        ) : (
          messages.map((msg) => {
            if (msg.messageType === 'SystemEvent') {
              return (
                <div key={msg.messageId} className="sys-pill">
                  <Sparkles className="ico xs" />
                  <span>{msg.body}</span>
                </div>
              );
            }

            const isMe = Boolean(userId && msg.senderId === userId);
            const isTranslating = translatingIds.includes(msg.messageId);
            const isFailed = failedTranslationIds.includes(msg.messageId);
            const hasTranslation = Boolean(
              msg.translatedBody && msg.translatedBody.trim() !== msg.body.trim(),
            );
            const isLastMineRead = Boolean(isMe && lastMineId === msg.messageId && partnerReadMine);

            return (
              <div key={msg.messageId} className={`msg ${isMe ? 'mine' : ''}`}>
                <small className="mhead">
                  <span>{isMe ? 'Bạn' : msg.senderFullName || partnerDisplayName}</span>
                  <span>·</span>
                  <span>{formatShortTime(msg.sentAt)}</span>
                </small>

                {msg.body && (
                  <div style={{ whiteSpace: 'pre-wrap' }}>
                    {renderLinkifiedText(msg.body, onOpenLightbox)}
                  </div>
                )}

                {hasTranslation && (
                  <div className="msg-trans">
                    <Languages className="ico xs" style={{ flex: 'none', marginTop: 2 }} />
                    <span>{msg.translatedBody}</span>
                  </div>
                )}

                {msg.attachments &&
                  msg.attachments.length > 0 &&
                  msg.attachments.map((att) => {
                    const fullUrl = resolveAttachmentUrl(att.fileUrl);
                    const isImg =
                      Boolean(att.mimeType?.startsWith('image/')) ||
                      isImageUrl(att.fileUrl, att.fileName);

                    if (isImg) {
                      return (
                        <button
                          key={att.messageAttachmentId}
                          type="button"
                          className="att-img-btn"
                          onClick={() => onOpenLightbox(fullUrl, att.fileName || undefined)}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={fullUrl} alt={att.fileName || 'Ảnh đính kèm'} />
                          <div className="att-img-cap">
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {att.fileName || 'Xem ảnh gốc'}
                            </span>
                            <ExternalLink className="ico xs" />
                          </div>
                        </button>
                      );
                    }

                    return (
                      <div key={att.messageAttachmentId} className="att-card">
                        <div className="att-ico">
                          <FileText className="ico sm" />
                        </div>
                        <div className="att-info">
                          <b>{att.fileName || 'Tệp đính kèm'}</b>
                          <small>{att.mimeType || 'Tệp tin'}</small>
                        </div>
                        <a
                          href={fullUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn xs"
                        >
                          Tải về
                        </a>
                      </div>
                    );
                  })}

                <div className="msg-meta-foot">
                  {!isMe && msg.body.trim().length > 0 && (
                    <button
                      type="button"
                      className="msg-link-btn"
                      disabled={isTranslating}
                      onClick={() => onTranslateMessage(msg.messageId, hasTranslation || isFailed)}
                    >
                      <Languages className="ico xs" />
                      {isTranslating
                        ? 'Đang dịch...'
                        : hasTranslation
                          ? 'Dịch lại'
                          : isFailed
                            ? 'Thử dịch lại'
                            : 'Dịch'}
                    </button>
                  )}

                  {isLastMineRead && (
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 3,
                        color: 'var(--accent)',
                        fontWeight: 500,
                      }}
                    >
                      <CheckCheck className="ico xs" /> Đã xem
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}

        {pending.map((item) => (
          <div key={item.tempId} className="msg mine" style={{ opacity: 0.72 }}>
            <small className="mhead">
              <span>Bạn</span>
              <span>·</span>
              <span>Đang gửi...</span>
            </small>
            <div style={{ whiteSpace: 'pre-wrap' }}>{item.body}</div>
            <div className="msg-meta-foot">
              <Check className="ico xs" />
            </div>
          </div>
        ))}

        {partnerTyping && (
          <div className="typing-row">
            <div className="dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </div>
            <span>{partnerDisplayName} đang nhập tin nhắn...</span>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      <div className="composer-wrap">
        {isChatDisabled ? (
          <div className="archived-bar">
            <Lock className="ico xs" />
            <span>Phòng trao đổi đã khóa lưu trữ sau khi đơn hàng kết thúc.</span>
          </div>
        ) : (
          <form onSubmit={onSendMessage}>
            {selectedFile && (
              <div className="file-chip">
                <div className="file-chip-main">
                  {selectedFilePreview ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={selectedFilePreview}
                      alt={selectedFile.name}
                      style={{ width: 26, height: 26, borderRadius: 5, objectFit: 'cover' }}
                    />
                  ) : (
                    <FileText className="ico sm" style={{ color: 'var(--accent)' }} />
                  )}
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {selectedFile.name}
                  </span>
                </div>
                <button
                  type="button"
                  className="iconbtn"
                  style={{ width: 22, height: 22 }}
                  onClick={onClearSelectedFile}
                  aria-label="Bỏ tệp đã chọn"
                >
                  <X className="ico xs" />
                </button>
              </div>
            )}

            <div className="composer-row">
              <textarea
                rows={1}
                className="composer-inp"
                style={{ height: draft ? undefined : '40px' }}
                placeholder={`Nhắn tin cho ${partnerDisplayName}...`}
                value={draft}
                onChange={(e) => {
                  onDraftChange(e.target.value);
                  onTyping();
                  e.currentTarget.style.height = 'auto';
                  e.currentTarget.style.height = `${Math.min(e.currentTarget.scrollHeight, 112)}px`;
                }}
                onKeyDown={handleKeyDown}
                disabled={sending || uploading}
              />
              <button
                type="submit"
                className="send-sq"
                disabled={sending || uploading || (!draft.trim() && !selectedFile)}
                aria-label="Gửi tin nhắn"
                title="Gửi tin nhắn"
              >
                <Send className="ico sm" />
              </button>
            </div>

            <div className="composer-meta-bar">
              <div className="composer-tools">
                <input
                  ref={fileInputRef}
                  type="file"
                  hidden
                  accept="image/*,.pdf,.zip,.rar,.psd,.clip"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onSelectFile(file);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  className="btn xs ghost"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Paperclip className="ico xs" />
                  {uploading ? 'Đang tải tệp...' : 'Đính kèm'}
                </button>

                {isCreator && (
                  <button
                    type="button"
                    className="btn xs ghost"
                    onClick={onOpenAssetPicker}
                  >
                    <FolderKanban className="ico xs" />
                    Thư viện
                  </button>
                )}

                {canOpenAddonDialog && (
                  <button
                    type="button"
                    className="btn xs ghost"
                    onClick={() => addonOpenRef.current?.()}
                  >
                    <Plus className="ico xs" />
                    Phụ phí
                  </button>
                )}
              </div>

              <span
                className="composer-legal-note"
                title={room.isLocked ? 'Phòng đã khóa lưu trữ' : 'Trò chuyện được lưu làm chứng từ'}
              >
                {room.isLocked ? 'Đã khóa' : 'Lưu làm chứng từ'}
              </span>
            </div>
          </form>
        )}
      </div>
    </>
  );
}
