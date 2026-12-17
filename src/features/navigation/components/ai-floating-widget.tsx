'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLanguage } from '@/context/language-context';
import { ArrowUpRight, CircleAlert, Maximize2, RefreshCw, Send, X } from 'lucide-react';
import { AiMarkdown } from '@/features/ai-assistant/components/ai-markdown';
import { aiService } from '@/features/ai-assistant/services/ai.service';
import type { AiConversationDto, AiMessageDto } from '@/features/ai-assistant/types/ai.types';
import '@/styles/components/ai-assistant-widget.css';

const quickQuestionsByLang = {
  VIE: [
    'Mức phạt giao tranh vật lý tính thế nào?',
    'Vì sao tôi không đặt giá được?',
    'Giá mua ngay khác gì đặt giá thường?',
    'Sau khi thắng phiên, tôi có 48 giờ để làm gì?',
  ],
  ENG: [
    'How is the physical-delivery penalty calculated?',
    'Why can I not place a bid?',
    'How is Buy Now different from a normal bid?',
    'What must I do in the 48 hours after winning?',
  ],
};

/** Palette icon — matches the Artora mockup's art-assistant avatar/FAB glyph. */
function PaletteIcon({ size = 28 }: { size?: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
      <path
        d="M16 3.5C9 3.5 3.5 8.7 3.5 15.2c0 5.9 4.6 10.3 10 10.3 1.7 0 2.6-1 2.6-2.3 0-1.5-1.1-1.9-1.1-3.3 0-1.4 1.1-2.4 2.6-2.4h2.9c4.7 0 8.3-3.2 8.3-7.8C28.8 7 22.9 3.5 16 3.5Z"
        fill="currentColor"
      />
      <circle cx="9.6" cy="14.6" r="2.3" fill="#e9b44c" />
      <circle cx="12.6" cy="9.3" r="2.3" fill="#3f8f8a" />
      <circle cx="18.9" cy="8.4" r="2.3" fill="#7d7ad0" />
      <circle cx="23.4" cy="12.8" r="2.3" fill="#f08a6a" />
    </svg>
  );
}

/**
 * Nút nổi góc phải dưới: mở cửa sổ chat với trợ lý AI ngay tại trang đang xem,
 * kèm lối vào trang đầy đủ /ai.
 *
 * Không hiển thị khi đang ở chính trang /ai (sẽ trùng lặp).
 */
export function AiFloatingWidget({ userId }: { userId: string | null }) {
  const pathname = usePathname() ?? '';
  const { lang } = useLanguage();
  const isEng = lang === 'ENG';
  const quickQuestions = quickQuestionsByLang[lang];
  const [open, setOpen] = useState(false);
  const [conversation, setConversation] = useState<AiConversationDto | null>(null);
  const [messages, setMessages] = useState<AiMessageDto[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const panelRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const loadConversation = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    try {
      const page = await aiService.conversations();
      const latest = page.items[0] ?? null;
      setConversation(latest);
      if (latest) {
        const history = await aiService.messages(latest.aiConversationId);
        // Backend trả mới nhất trước → đảo lại, chỉ giữ 12 tin gần nhất cho gọn.
        setMessages([...history.items].reverse().slice(-12));
      } else {
        setMessages([]);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Không tải được trợ lý AI.');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  // Nạp lần đầu để nút có sẵn nội dung khi người dùng mở.
  useEffect(() => {
    // Chờ 1 microtask: tránh setState đồng bộ trong effect (react-hooks/set-state-in-effect).
    void (async () => {
      await Promise.resolve();
      if (userId) await loadConversation();
    })();
  }, [userId, loadConversation]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, open]);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('dillustration:ai-chat-toggle', { detail: { open } }));
    return () => {
      window.dispatchEvent(new CustomEvent('dillustration:ai-chat-toggle', { detail: { open: false } }));
    };
  }, [open]);

  // Đóng bằng Escape; đóng khi bấm ra ngoài panel.
  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    function onPointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (panelRef.current && !panelRef.current.contains(target)) setOpen(false);
    }
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [open]);

  // Trang chi tiết phiên đấu giá: gắn ngữ cảnh Auction để AI trả lời bằng dữ liệu thật
  // của chính phiên đang xem (giá, hạn 48h, trạng thái bưu phẩm, tiền đang giữ).
  // Trang khác thì hỏi đáp chung.
  const auctionContextId = (() => {
    const match = /^\/auctions\/([0-9a-fA-F-]{36})(?:\/|$)/.exec(pathname);
    return match ? match[1] : null;
  })();

  async function handleSend(prompt?: string) {
    const text = (prompt ?? input).trim();
    if (!text || sending || !userId) return;

    setSending(true);
    setError(null);
    try {
      let current = conversation;
      if (!current) {
        current = auctionContextId
          ? await aiService.create(text.slice(0, 40), 'Auction', auctionContextId)
          : await aiService.create(text.slice(0, 40), 'General');
        setConversation(current);
      }
      setInput('');
      const result = await aiService.send(current.aiConversationId, text);
      setMessages((prev) => [...prev, result.userMessage, result.assistantMessage].slice(-12));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Trợ lý AI chưa phản hồi được. Vui lòng thử lại.');
    } finally {
      setSending(false);
    }
  }

  // Trang /ai đã có sẵn giao diện đầy đủ — không hiện nút nổi ở đó.
  if (pathname === '/ai' || pathname.startsWith('/ai/')) return null;

  return (
    <>
      <div
        ref={panelRef}
        role="dialog"
        aria-hidden={!open}
        aria-label={isEng ? 'Art Assistant window' : 'Cửa sổ trợ lý nghệ thuật'}
        className={`dilw-box${open ? ' open' : ''}`}
      >
          <div className="dilw-hd">
            <div className="av">
              <PaletteIcon size={24} />
            </div>
            <div className="meta">
              <b>{isEng ? 'Art Assistant' : 'Trợ lý nghệ thuật'}</b>
              <span className={userId ? undefined : 'offline'}>
                {userId ? (isEng ? 'Here whenever you are' : 'Luôn sẵn sàng cùng bạn') : isEng ? 'Sign in required' : 'Cần đăng nhập'}
              </span>
            </div>
            <div className="dilw-hd-actions">
              <Link href="/ai" onClick={() => setOpen(false)} title={isEng ? 'Open full assistant page' : 'Mở trang trợ lý đầy đủ'}>
                <Maximize2 size={14} aria-hidden />
              </Link>
              <button type="button" onClick={loadConversation} disabled={loading} title={isEng ? 'Reload conversation' : 'Tải lại hội thoại'}>
                <RefreshCw size={14} className={loading ? 'animate-spin' : ''} aria-hidden />
              </button>
              <button type="button" onClick={() => setOpen(false)} title={isEng ? 'Close' : 'Đóng'}>
                <X size={14} aria-hidden />
              </button>
            </div>
            <svg className="wave" viewBox="0 0 400 18" preserveAspectRatio="none" aria-hidden="true">
              <path d="M0 18V9c40-9 80 6 130 3S220 0 270 4s90 10 130 2v12z" fill="currentColor" />
            </svg>
          </div>

          {error && (
            <div role="alert" className="dilw-error">
              <CircleAlert size={13} className="mt-0.5 shrink-0" aria-hidden />
              <span>{error}</span>
            </div>
          )}

          {!userId ? (
            <div className="dilw-empty">
              <PaletteIcon size={30} />
              <p>{isEng ? 'Please sign in to chat with the AI assistant.' : 'Vui lòng đăng nhập để trò chuyện với trợ lý.'}</p>
              <Link href="/login" onClick={() => setOpen(false)}>
                {isEng ? 'Sign In' : 'Đăng nhập'}
              </Link>
            </div>
          ) : (
            <>
              <div className="dilw-body">
                {loading && messages.length === 0 ? (
                  [1, 2, 3].map((i) => <div key={i} className="dilw-skeleton" />)
                ) : messages.length === 0 ? (
                  <p className="dilw-bub bot">
                    {isEng
                      ? 'Hi! I am the Dillustration art assistant. Looking for a painting, an artist, or want to commission something of your own?'
                      : 'Xin chào! Mình là trợ lý nghệ thuật của dillustration. Bạn đang tìm một bức tranh, một họa sĩ, hay muốn đặt vẽ riêng?'}
                  </p>
                ) : (
                  messages.map((message) => {
                    const isUser = message.role === 'user';
                    return (
                      <div key={message.aiMessageId} className={`dilw-bub ${isUser ? 'me' : 'bot'}`}>
                        {isUser ? <p className="whitespace-pre-wrap">{message.content}</p> : <AiMarkdown content={message.content} />}
                      </div>
                    );
                  })
                )}
                {sending && (
                  <p className="dilw-bub bot">
                    <span className="dilw-typing">
                      <i />
                      <i />
                      <i />
                    </span>
                  </p>
                )}
                <div ref={bottomRef} />
              </div>

              {messages.length === 0 && !loading && (
                <div className="dilw-chips">
                  {quickQuestions.map((question) => (
                    <button key={question} type="button" onClick={() => handleSend(question)}>
                      {question}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}

          <div className="dilw-ft">
            <form
              onSubmit={(event) => {
                event.preventDefault();
                handleSend();
              }}
              className="dilw-in"
            >
              <input
                type="text"
                value={input}
                disabled={!userId}
                onChange={(event) => setInput(event.target.value)}
                placeholder={userId ? (isEng ? 'Ask about art, artists, commissions...' : 'Hỏi về tranh, họa sĩ, đặt vẽ...') : isEng ? 'Sign in required' : 'Cần đăng nhập'}
              />
              <button type="submit" disabled={!input.trim() || sending || !userId} title={isEng ? 'Send' : 'Gửi câu hỏi'}>
                <Send aria-hidden />
              </button>
            </form>

            <p className="dilw-note">
              <Link href="/ai" onClick={() => setOpen(false)}>
                {isEng ? 'Open full assistant page' : 'Mở trang trợ lý đầy đủ'} <ArrowUpRight size={12} aria-hidden />
              </Link>
            </p>
          </div>
        </div>

      {/* Nút nổi */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={open ? (isEng ? 'Close AI assistant' : 'Đóng trợ lý AI') : (isEng ? 'Open AI assistant' : 'Mở trợ lý AI')}
        className={`dilw-fab${open ? ' open' : ''}`}
      >
        {open ? <X size={26} aria-hidden /> : <PaletteIcon />}
        {!open && <span className="badge" aria-hidden="true" />}
      </button>
    </>
  );
}
