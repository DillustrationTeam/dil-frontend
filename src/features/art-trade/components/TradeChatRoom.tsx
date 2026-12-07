'use client';

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Send,
  Paperclip,
  Image as ImageIcon,
  X,
  Download,
  Eye,
  Globe,
  RefreshCw,
  Lock,
  Gavel,
  ChevronDown,
  User,
  Sparkles,
  CheckCheck,
  AlertCircle,
} from 'lucide-react';
import type { ArtTradeDto, TradeStatus } from '@/types/art-trade.types';
import { chatService } from '@/features/chat/services/chat.service';
import { useChatHub } from '@/features/chat/hooks/use-chat-hub';
import { useAutoTranslate } from '@/features/chat/hooks/use-auto-translate';
import type { ChatMessageDto, ChatRoomDto } from '@/features/chat/types/chat.types';
import { useLanguage } from '@/context/language-context';
import toast from 'react-hot-toast';

interface TradeChatRoomProps {
  trade: ArtTradeDto;
  currentUser?: { id?: string; fullName?: string; email?: string } | null;
  onOpenDispute?: () => void;
}

function resolveAttachmentUrl(url?: string | null): string {
  if (!url) return '';
  if (
    url.startsWith('http://') ||
    url.startsWith('https://') ||
    url.startsWith('blob:') ||
    url.startsWith('data:')
  ) {
    return url;
  }
  const baseUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5075/api/v1').trim();
  const origin = baseUrl.replace(/\/api\/v1\/?$/, '');
  return `${origin}${url.startsWith('/') ? '' : '/'}${url}`;
}

export function TradeChatRoom({ trade, currentUser, onOpenDispute }: TradeChatRoomProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  const [room, setRoom] = useState<ChatRoomDto | null>(null);
  const [messages, setMessages] = useState<ChatMessageDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [inputBody, setInputBody] = useState('');
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedFilePreview, setSelectedFilePreview] = useState<string | null>(null);

  const [partnerTyping, setPartnerTyping] = useState(false);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [autoTranslate, toggleAutoTranslate] = useAutoTranslate();
  const [translatingIds, setTranslatingIds] = useState<string[]>([]);

  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const userId = currentUser?.id ?? null;
  const isInitiator = userId ? trade.initiator.id.toLowerCase() === userId.toLowerCase() : false;
  const isReceiver = userId ? trade.receiver.id.toLowerCase() === userId.toLowerCase() : false;

  const partnerName = useMemo(() => {
    if (isInitiator) {
      return trade.receiver?.fullName || (isVie ? 'Đối tác nhận' : 'Receiver (Side B)');
    }
    return trade.initiator?.fullName || (isVie ? 'Người khởi tạo' : 'Initiator (Side A)');
  }, [isInitiator, trade.receiver, trade.initiator, isVie]);

  const partnerRole = useMemo(() => {
    if (isInitiator) {
      return isVie ? 'Người nhận đề nghị' : 'Partner / Receiver (Side B)';
    }
    return isVie ? 'Người đề nghị' : 'Initiator (Side A)';
  }, [isInitiator, isVie]);

  const isTradeEnded = useMemo(() => {
    return (
      trade.status === 'Completed' ||
      trade.status === 'Cancelled' ||
      trade.status === 'Rejected'
    );
  }, [trade.status]);

  const isChatDisabled = Boolean(room?.isLocked || isTradeEnded);

  // Auto scroll to bottom without affecting window scroll
  const scrollToBottom = useCallback((smooth = true) => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({
        top: scrollContainerRef.current.scrollHeight,
        behavior: smooth ? 'smooth' : 'auto',
      });
    }
  }, []);

  // Monitor scroll for "Scroll to bottom" button
  const handleScroll = () => {
    if (!scrollContainerRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollContainerRef.current;
    const isNearBottom = scrollHeight - scrollTop - clientHeight < 100;
    setShowScrollBottom(!isNearBottom);
  };

  // SignalR Callbacks
  const handleNewMessage = useCallback(
    (newMsg: ChatMessageDto) => {
      setMessages((prev) => {
        if (prev.some((m) => m.messageId === newMsg.messageId)) {
          return prev.map((m) => (m.messageId === newMsg.messageId ? newMsg : m));
        }
        return [...prev, newMsg];
      });

      // Auto translate if enabled and message is from partner
      if (
        autoTranslate &&
        userId &&
        newMsg.senderId !== userId &&
        newMsg.body &&
        !newMsg.translatedBody
      ) {
        void (async () => {
          try {
            const targetLang = isVie ? 'vi' : 'en';
            const translated = await chatService.translateMessage(newMsg.messageId, targetLang);
            setMessages((prev) =>
              prev.map((m) =>
                m.messageId === newMsg.messageId
                  ? { ...m, translatedBody: translated.translatedBody }
                  : m
              )
            );
          } catch {
            // Ignore auto-translate failure
          }
        })();
      }

      // Check if user is scrolled near bottom
      if (scrollContainerRef.current) {
        const { scrollTop, scrollHeight, clientHeight } = scrollContainerRef.current;
        if (scrollHeight - scrollTop - clientHeight < 180) {
          setTimeout(() => scrollToBottom(true), 60);
        }
      }
    },
    [autoTranslate, userId, isVie, scrollToBottom]
  );

  const handlePartnerTyping = useCallback(() => {
    setPartnerTyping(true);
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      setPartnerTyping(false);
    }, 2800);
  }, []);

  const handleFailure = useCallback((reason: string) => {
    toast.error(reason || 'Lỗi kết nối phòng trò chuyện.');
  }, []);

  const chat = useChatHub(trade.id, {
    onMessage: handleNewMessage,
    onTyping: handlePartnerTyping,
    onFailure: handleFailure,
  });

  // Initial Room & Messages Load
  const fetchRoomData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [roomData, messagesData] = await Promise.all([
        chatService.getRoom(trade.id),
        chatService.getMessages(trade.id, undefined, 50),
      ]);
      setRoom(roomData);
      // Backend returns messages in reverse order (newest first); reverse to chronological
      const sorted = [...messagesData.items].reverse();
      setMessages(sorted);
      setTimeout(() => scrollToBottom(false), 80);

      // Mark read
      void chatService.markRead(trade.id).catch(() => undefined);
    } catch (err: unknown) {
      console.error('Failed to load trade chat room:', err);
      setError(isVie ? 'Không thể tải phòng trò chuyện.' : 'Failed to load trade chat room.');
    } finally {
      setLoading(false);
    }
  }, [trade.id, isVie, scrollToBottom]);

  useEffect(() => {
    void fetchRoomData();
    return () => {
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    };
  }, [fetchRoomData]);

  // Translate a single message
  const handleTranslateOne = async (messageId: string, force = false) => {
    if (translatingIds.includes(messageId)) return;
    setTranslatingIds((prev) => [...prev, messageId]);
    try {
      const targetLang = isVie ? 'vi' : 'en';
      const result = await chatService.translateMessage(messageId, targetLang, force);
      setMessages((prev) =>
        prev.map((m) =>
          m.messageId === messageId ? { ...m, translatedBody: result.translatedBody } : m
        )
      );
    } catch (err: unknown) {
      console.error('Translation error:', err);
      toast.error(isVie ? 'Dịch tin nhắn thất bại.' : 'Failed to translate message.');
    } finally {
      setTranslatingIds((prev) => prev.filter((id) => id !== messageId));
    }
  };

  // Attachment Selection
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 20 * 1024 * 1024) {
      toast.error(isVie ? 'Tệp đính kèm không được vượt quá 20MB.' : 'File size must not exceed 20MB.');
      return;
    }

    setSelectedFile(file);
    if (file.type.startsWith('image/')) {
      const url = URL.createObjectURL(file);
      setSelectedFilePreview(url);
    } else {
      setSelectedFilePreview(null);
    }
  };

  const handleClearSelectedFile = () => {
    setSelectedFile(null);
    if (selectedFilePreview) {
      URL.revokeObjectURL(selectedFilePreview);
      setSelectedFilePreview(null);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // Send Message
  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (isChatDisabled || sending || uploading || !userId) return;

    const trimmed = inputBody.trim();
    if (!trimmed && !selectedFile) return;

    try {
      setSending(true);

      if (selectedFile) {
        setUploading(true);
        // Upload attachment
        const att = await chatService.uploadAttachment(trade.id, selectedFile);
        if (att) {
          await chat.publishStoredMessage(att.messageId);
        }
        handleClearSelectedFile();
      }

      if (trimmed) {
        setInputBody('');
        await chat.sendMessage(trimmed);
      }

      setTimeout(() => scrollToBottom(true), 60);
    } catch (err: unknown) {
      console.error('Send message failed:', err);
      toast.error(isVie ? 'Không thể gửi tin nhắn.' : 'Failed to send message.');
    } finally {
      setSending(false);
      setUploading(false);
    }
  };

  return (
    <div className="glass-container relative flex flex-col rounded-3xl shadow-2xl overflow-hidden h-[560px] md:h-[640px] max-h-[calc(100vh-210px)] min-h-[420px] border border-[#221E1A]/10 bg-[#FFFCF6]/90 backdrop-blur-xl">
      {/* 1. CHAT HEADER */}
      <div className="flex-none flex items-center justify-between px-6 py-4 border-b border-[#221E1A]/10 bg-[#FFFCF6]/90 backdrop-blur-md z-10">
        <div className="flex items-center gap-3">
          <div className="relative">
            <div className="size-11 rounded-2xl bg-brand-navy border border-brand-periwinkle/35 flex items-center justify-center text-brand-periwinkle font-bold text-sm shadow-md">
              {partnerName.slice(0, 2).toUpperCase()}
            </div>
            <span
              className={`absolute -bottom-0.5 -right-0.5 size-3.5 rounded-full border-2 border-[#F7F2E9] ${
                chat.status === 'connected' ? 'bg-[#2F6B63]/10' : 'bg-[#8A6A1F]/10'
              }`}
              title={chat.status === 'connected' ? 'Live SignalR Connected' : 'Connecting...'}
            />
          </div>

          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-sm text-[#241F1A]">{partnerName}</h3>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-brand-periwinkle/15 border border-brand-periwinkle/30 text-brand-periwinkle">
                {partnerRole}
              </span>
            </div>
            <p className="text-xs text-[#746A5F] flex items-center gap-1.5 mt-0.5">
              {partnerTyping ? (
                <span className="text-brand-periwinkle font-medium animate-pulse flex items-center gap-1">
                  <span className="size-1.5 rounded-full bg-brand-periwinkle animate-bounce" />
                  {isVie ? 'Đang soạn tin nhắn…' : 'Typing a message…'}
                </span>
              ) : (
                <span>
                  {chat.status === 'connected'
                    ? isVie
                      ? 'Trực tuyến · Phòng trao đổi bảo mật'
                      : 'Online · Secure Trade Room'
                    : isVie
                    ? 'Đang kết nối lại…'
                    : 'Connecting…'}
                </span>
              )}
            </p>
          </div>
        </div>

        {/* Header Actions */}
        <div className="flex items-center gap-2">
          {/* Auto Translate Toggle */}
          <button
            type="button"
            onClick={toggleAutoTranslate}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
              autoTranslate
                ? 'bg-brand-periwinkle/15 text-brand-periwinkle border-brand-periwinkle/40 shadow-sm'
                : 'bg-[#FFFCF6] text-[#746A5F] border-[#221E1A]/10 hover:text-[#241F1A] hover:bg-[#F0E7D8]'
            }`}
            title={
              autoTranslate
                ? isVie
                  ? 'Tắt dịch tự động tin nhắn đối tác'
                  : 'Disable AI auto-translation'
                : isVie
                ? 'Bật dịch tự động tin nhắn đối tác'
                : 'Enable AI auto-translation'
            }
          >
            <Sparkles className="size-3.5 text-brand-periwinkle" />
            <span className="hidden sm:inline">
              {autoTranslate
                ? isVie
                  ? 'AI Dịch: Bật'
                  : 'AI Translate: On'
                : isVie
                ? 'AI Dịch'
                : 'AI Translate'}
            </span>
          </button>

          {/* Refresh Messages */}
          <button
            type="button"
            onClick={() => void fetchRoomData()}
            className="p-2 rounded-xl bg-[#FFFCF6] border border-[#221E1A]/10 text-[#746A5F] hover:text-[#241F1A] hover:bg-[#F0E7D8] transition cursor-pointer"
            title={isVie ? 'Tải lại tin nhắn' : 'Reload messages'}
          >
            <RefreshCw className="size-4" />
          </button>

          {/* Quick Dispute Action */}
          {onOpenDispute && !isTradeEnded && (
            <button
              type="button"
              onClick={onOpenDispute}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#8A6A1F]/10 border border-[#8A6A1F]/40 text-[#8A6A1F] hover:bg-[#8A6A1F]/20 transition cursor-pointer"
              title={isVie ? 'Khiếu nại / Báo cáo sự cố' : 'Raise Dispute / Report'}
            >
              <Gavel className="size-3.5 text-[#8A6A1F]" />
              <span className="hidden sm:inline">{isVie ? 'Khiếu nại' : 'Dispute'}</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. NOTICE BANNER IF TRADE IS CLOSED / LOCKED */}
      {isChatDisabled && (
        <div className="flex-none flex items-center gap-3 px-6 py-2.5 bg-[#8A6A1F]/10 border-b border-[#8A6A1F]/30 text-xs text-[#8A6A1F]">
          <Lock className="size-4 text-[#8A6A1F] shrink-0" />
          <span>
            {isVie
              ? 'Giao dịch trao đổi này đã kết thúc. Phòng trò chuyện được chuyển sang chế độ chỉ đọc lưu trữ.'
              : 'This art trade has ended. The chat room is now in read-only archive mode.'}
          </span>
        </div>
      )}

      {/* 3. MESSAGE LIST CONTAINER */}
      <div className="relative flex-1 min-h-0 overflow-hidden flex flex-col">
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto px-4 sm:px-6 py-6 space-y-4 custom-scrollbar overscroll-contain"
        >
        {loading && (
          <div className="flex flex-col items-center justify-center py-20 text-[#746A5F]">
            <RefreshCw className="size-8 animate-spin text-brand-periwinkle mb-3" />
            <p className="text-xs">{isVie ? 'Đang tải tin nhắn…' : 'Loading messages…'}</p>
          </div>
        )}

        {error && !loading && (
          <div className="p-4 rounded-2xl bg-[#A8321C]/10 border border-[#A8321C]/30 text-[#A8321C] text-xs text-center">
            <AlertCircle className="size-5 mx-auto mb-1 text-[#A8321C]" />
            {error}
          </div>
        )}

        {!loading && messages.length === 0 && (
          <div className="flex flex-col items-center justify-center py-24 text-center px-4">
            <div className="size-14 rounded-2xl bg-brand-periwinkle/10 border border-brand-periwinkle/25 flex items-center justify-center text-brand-periwinkle mb-3">
              <Sparkles className="size-6" />
            </div>
            <h4 className="font-bold text-[#241F1A] text-sm mb-1 font-h1">
              {isVie ? 'Chào mừng đến phòng trao đổi tác phẩm!' : 'Welcome to the Trade Room!'}
            </h4>
            <p className="text-xs text-[#746A5F] max-w-md">
              {isVie
                ? 'Hãy bắt đầu trò chuyện, trao đổi ý tưởng vẽ và cập nhật tiến độ nộp tranh cùng đối tác của bạn tại đây.'
                : 'Start chatting, exchanging artistic references, and keeping each other updated on artwork progress right here.'}
            </p>
          </div>
        )}

        {/* Message items */}
        {messages.map((msg) => {
          const isMe = userId && msg.senderId.toLowerCase() === userId.toLowerCase();
          const isTranslating = translatingIds.includes(msg.messageId);

          return (
            <div
              key={msg.messageId}
              className={`flex flex-col ${isMe ? 'items-end' : 'items-start'} group`}
            >
              {/* Sender & timestamp header */}
              <div className="mb-1 flex items-center gap-2 text-[10px] text-[#746A5F] px-1">
                <span className="font-semibold text-[#6E6459]">
                  {isMe ? (isVie ? 'Bạn' : 'You') : msg.senderFullName || partnerName}
                </span>
                <span>
                  {new Date(msg.sentAt).toLocaleTimeString(isVie ? 'vi-VN' : 'en-US', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
                {isMe && (
                  <span title={msg.isRead ? (isVie ? 'Đã xem' : 'Read') : (isVie ? 'Đã gửi' : 'Sent')}>
                    <CheckCheck
                      className={`size-3.5 ${msg.isRead ? 'text-brand-periwinkle' : 'text-[#746A5F]'}`}
                    />
                  </span>
                )}
              </div>

              {/* Message Bubble */}
              <div
                className={`relative max-w-[85%] md:max-w-[75%] p-3.5 text-xs leading-relaxed shadow-lg ${
                  isMe
                    ? 'bg-brand-periwinkle text-[#FFFCF6] font-medium rounded-2xl rounded-tr-none'
                    : 'border border-[#221E1A]/10 bg-[#FFFCF6] text-[#241F1A] rounded-2xl rounded-tl-none'
                }`}
              >
                {/* Body Text */}
                {msg.body && <p className="whitespace-pre-wrap break-words">{msg.body}</p>}

                {/* Translated Body */}
                {msg.translatedBody && msg.translatedBody.trim() !== msg.body.trim() && (
                  <div
                    className={`mt-2.5 pt-2 border-t text-[11px] leading-relaxed ${
                      isMe ? 'border-brand-navy/20 text-[#241F1A]/90' : 'border-[#221E1A]/10 text-[#6E6459]'
                    }`}
                  >
                    <p className="flex items-center gap-1 font-semibold text-[10px] uppercase tracking-wider mb-1">
                      <Globe className={`size-3 ${isMe ? 'text-[#241F1A]' : 'text-brand-periwinkle'}`} />
                      {isVie ? 'Bản dịch AI' : 'AI Translation'}
                    </p>
                    <p className="italic">{msg.translatedBody}</p>
                  </div>
                )}

                {/* Attachments */}
                {msg.attachments && msg.attachments.length > 0 && (
                  <div className="mt-2.5 space-y-2">
                    {msg.attachments.map((att) => {
                      const ext = att.fileName ? att.fileName.split('.').pop()?.toLowerCase() : '';
                      const isImg =
                        (att.mimeType && att.mimeType.startsWith('image/')) ||
                        ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg'].includes(ext || '');
                      const fullUrl = resolveAttachmentUrl(att.fileUrl);

                      return (
                        <div
                          key={att.messageAttachmentId}
                          className="overflow-hidden rounded-xl border border-[#221E1A]/10 bg-[#F0E7D8]"
                        >
                          {isImg ? (
                            <a
                              href={fullUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="group/img relative block overflow-hidden"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={fullUrl}
                                alt={att.fileName || 'Attachment'}
                                className="max-h-60 w-full object-contain rounded-xl transition duration-200 group-hover/img:scale-[1.02]"
                              />
                              <div className="absolute inset-0 flex items-center justify-center bg-[#F0E7D8] opacity-0 group-hover/img:opacity-100 transition duration-200 text-[#241F1A] text-xs font-semibold gap-1.5">
                                <Eye className="size-4" /> {isVie ? 'Xem ảnh gốc' : 'View Full Image'}
                              </div>
                            </a>
                          ) : (
                            <div className="flex items-center justify-between p-2.5 text-[11px]">
                              <span className={`truncate font-medium ${isMe ? 'text-[#241F1A]' : 'text-[#241F1A]'}`}>
                                {att.fileName || (isVie ? 'Tệp đính kèm' : 'Attachment')}
                              </span>
                              <a
                                href={fullUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="ml-2 inline-flex items-center gap-1 rounded-lg bg-brand-periwinkle/20 px-2.5 py-1 font-semibold text-brand-periwinkle hover:bg-brand-periwinkle hover:text-[#FFFCF6] transition"
                              >
                                <Download className="size-3" /> {isVie ? 'Tải về' : 'Download'}
                              </a>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Translate button for partner messages */}
              {!isMe && (
                <div className="mt-1 flex items-center gap-2 text-[10px] text-[#746A5F] px-1">
                  {isTranslating ? (
                    <span className="inline-flex items-center gap-1 text-brand-periwinkle">
                      <RefreshCw className="size-2.5 animate-spin" />
                      {isVie ? 'Đang dịch…' : 'Translating…'}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleTranslateOne(msg.messageId, !!msg.translatedBody)}
                      className="inline-flex items-center gap-1 text-[#746A5F] hover:text-brand-periwinkle transition cursor-pointer"
                    >
                      <Globe className="size-2.5" />
                      {msg.translatedBody
                        ? isVie
                          ? 'Dịch lại'
                          : 'Translate again'
                        : isVie
                        ? 'Dịch tin nhắn'
                        : 'Translate'}
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}

        <div ref={messagesEndRef} className="h-1" />
        </div>

        {/* Scroll to bottom button */}
        {showScrollBottom && (
          <button
            type="button"
            onClick={() => scrollToBottom(true)}
            className="commission-primary absolute bottom-4 right-6 z-20 flex size-9 items-center justify-center rounded-full shadow-2xl transition hover:scale-105 cursor-pointer animate-in fade-in"
            title={isVie ? 'Cuộn xuống tin mới nhất' : 'Scroll to latest messages'}
          >
            <ChevronDown className="size-5" />
          </button>
        )}
      </div>

      {/* 4. CHAT INPUT BAR */}
      <div className="flex-none border-t border-[#221E1A]/10 bg-[#FFFCF6]/90 backdrop-blur-md p-3 sm:p-4 z-10">
        {/* Selected File Preview */}
        {selectedFile && (
          <div className="mb-3 flex items-center gap-3 rounded-2xl border border-brand-periwinkle/30 bg-brand-periwinkle/10 p-2.5">
            {selectedFilePreview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={selectedFilePreview}
                alt="Upload preview"
                className="size-12 rounded-xl object-cover border border-[#221E1A]/20"
              />
            ) : (
              <div className="size-12 rounded-xl bg-[#F0E7D8] flex items-center justify-center text-brand-periwinkle">
                <Paperclip className="size-6" />
              </div>
            )}
            <div className="flex-1 min-w-0 text-xs">
              <p className="font-semibold text-[#241F1A] truncate">{selectedFile.name}</p>
              <p className="text-[10px] text-[#746A5F]">
                {(selectedFile.size / 1024 / 1024).toFixed(2)} MB
              </p>
            </div>
            <button
              type="button"
              onClick={handleClearSelectedFile}
              className="p-1.5 rounded-lg text-[#746A5F] hover:text-[#241F1A] hover:bg-[#F0E7D8] transition cursor-pointer"
            >
              <X className="size-4" />
            </button>
          </div>
        )}

        <form onSubmit={handleSendMessage} className="flex items-center gap-2">
          {/* File input */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,application/pdf,.zip,.psd,.clip"
            onChange={handleFileChange}
            disabled={isChatDisabled}
            className="hidden"
          />

          {/* Attach file button */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isChatDisabled}
            className="flex size-11 shrink-0 items-center justify-center rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] text-[#746A5F] hover:text-[#241F1A] hover:bg-[#F0E7D8] disabled:opacity-40 transition cursor-pointer"
            title={isVie ? 'Đính kèm tệp/ảnh' : 'Attach file/image'}
          >
            <Paperclip className="size-4" />
          </button>

          {/* Input text */}
          <input
            type="text"
            value={inputBody}
            onChange={(e) => {
              setInputBody(e.target.value);
              chat.notifyTyping();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                e.stopPropagation();
                void handleSendMessage();
              }
            }}
            disabled={isChatDisabled}
            placeholder={
              isChatDisabled
                ? isVie
                  ? 'Phòng trò chuyện đã kết thúc…'
                  : 'Chat room is closed…'
                : isVie
                ? 'Nhập tin nhắn trao đổi tranh… (Enter để gửi)'
                : 'Type a message… (Enter to send)'
            }
            className="flex-1 rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] px-4 py-3 text-xs text-[#241F1A] placeholder-[#746A5F] focus:border-brand-periwinkle focus:outline-none focus:ring-1 focus:ring-brand-periwinkle disabled:opacity-50 transition"
          />

          {/* Send button */}
          <button
            type="submit"
            disabled={(!inputBody.trim() && !selectedFile) || sending || uploading || isChatDisabled}
            className="commission-primary flex size-11 shrink-0 items-center justify-center rounded-2xl shadow-lg disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
            title={isVie ? 'Gửi tin nhắn' : 'Send message'}
          >
            {sending || uploading ? (
              <RefreshCw className="size-4 animate-spin" />
            ) : (
              <Send className="size-4" />
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
