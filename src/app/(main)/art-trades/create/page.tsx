'use client';

import React, { useState, useEffect, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import {
  ArrowLeftRight,
  Clock,
  ShieldCheck,
  Search,
  CheckCircle2,
  AlertTriangle,
  Plus,
  X,
  Loader2,
  Calendar,
} from 'lucide-react';
import { artTradeService } from '@/services/art-trade.service';
import { formatNoteWithAttachments } from '@/features/art-trade/utils/trade-attachment.utils';
import { TradeSlotStatusDto, CreatorSearchItemDto } from '@/types/art-trade.types';
import { useAuthStore } from '@/store/use-auth-store';
import { useLanguage } from '@/context/language-context';
import toast from 'react-hot-toast';

function CreateArtTradeContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuthStore();
  const { lang } = useLanguage();
  const isVi = lang === 'VIE';

  const prefilledReceiverId = searchParams.get('receiverId') || searchParams.get('to') || '';
  const prefilledName = searchParams.get('name') || '';

  const [partnerQuery, setPartnerQuery] = useState(prefilledName || prefilledReceiverId);
  const [selectedCreator, setSelectedCreator] = useState<CreatorSearchItemDto | null>(null);
  const [searchResults, setSearchResults] = useState<CreatorSearchItemDto[]>([]);
  const [searching, setSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [initiatorRequestNote, setInitiatorRequestNote] = useState('');
  const [receiverRequestNote, setReceiverRequestNote] = useState('');
  const [initiatorImages, setInitiatorImages] = useState<string[]>([]);
  const [receiverImages, setReceiverImages] = useState<string[]>([]);
  const [uploadingSide, setUploadingSide] = useState<'initiator' | 'receiver' | null>(null);

  const [submissionDeadlineDays, setSubmissionDeadlineDays] = useState<number>(14);
  const [slotStatus, setSlotStatus] = useState<TradeSlotStatusDto | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const deadlineOptions = [
    { days: 7, labelVi: 'Trao đổi nhanh', labelEn: 'Fast Trade' },
    { days: 14, labelVi: 'Tiến độ tiêu chuẩn', labelEn: 'Standard Pace' },
    { days: 21, labelVi: 'Tiến độ thư thả', labelEn: 'Relaxed Pace' },
    { days: 30, labelVi: 'Tác phẩm phức tạp', labelEn: 'Complex Piece' },
  ];

  useEffect(() => {
    const fetchSlots = async () => {
      try {
        const res = await artTradeService.getMySlotStatus();
        setSlotStatus(res);
      } catch (err) {
        console.error('Error fetching slots:', err);
      } finally {
        setLoadingSlots(false);
      }
    };
    if (user) fetchSlots();
  }, [user]);

  useEffect(() => {
    if (prefilledReceiverId || prefilledName) {
      const q = prefilledName || prefilledReceiverId;
      artTradeService.searchCreators(q, 5).then((res) => {
        const match =
          res.find((c) => c.userId === prefilledReceiverId) ||
          res.find((c) => c.displayName.toLowerCase() === q.toLowerCase());
        if (match) {
          setSelectedCreator(match);
          setPartnerQuery(match.displayName);
        }
      });
    }
  }, [prefilledReceiverId, prefilledName]);

  useEffect(() => {
    if (!partnerQuery.trim() || selectedCreator) {
      setSearchResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await artTradeService.searchCreators(partnerQuery.trim(), 10);
        setSearchResults(res.filter((c) => c.userId !== user?.id));
        setShowDropdown(true);
      } catch {
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [partnerQuery, selectedCreator, user?.id]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelectCreator = (creator: CreatorSearchItemDto) => {
    setSelectedCreator(creator);
    setPartnerQuery(creator.displayName);
    setShowDropdown(false);
  };

  const handleClearSelection = () => {
    setSelectedCreator(null);
    setPartnerQuery('');
    setSearchResults([]);
  };

  const handleUploadImage = async (side: 'initiator' | 'receiver', file?: File) => {
    if (!file) return;
    setUploadingSide(side);
    try {
      const url = await artTradeService.uploadAttachment(file);
      if (side === 'initiator') {
        setInitiatorImages((prev) => [...prev, url]);
      } else {
        setReceiverImages((prev) => [...prev, url]);
      }
      toast.success(isVi ? 'Đã tải ảnh đính kèm!' : 'Image attached!');
    } catch {
      toast.error(isVi ? 'Không thể tải ảnh đính kèm.' : 'Upload failed.');
    } finally {
      setUploadingSide(null);
    }
  };

  const removeImage = (side: 'initiator' | 'receiver', idx: number) => {
    if (side === 'initiator') {
      setInitiatorImages((prev) => prev.filter((_, i) => i !== idx));
    } else {
      setReceiverImages((prev) => prev.filter((_, i) => i !== idx));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const isGuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      partnerQuery.trim()
    );
    const finalReceiverId = selectedCreator?.userId || (isGuid ? partnerQuery.trim() : undefined);
    const finalReceiverDisplayName =
      selectedCreator?.displayName || (!isGuid && partnerQuery.trim() ? partnerQuery.trim() : undefined);

    if (!finalReceiverId && !finalReceiverDisplayName) {
      toast.error(isVi ? 'Vui lòng chọn hoặc nhập tên nghệ sĩ đối tác.' : 'Please select or enter partner artist.');
      return;
    }
    if (!title.trim()) {
      toast.error(isVi ? 'Vui lòng nhập tiêu đề đề xuất trao đổi.' : 'Please enter a trade title.');
      return;
    }
    if (slotStatus && !slotStatus.canTrade) {
      toast.error(isVi ? 'Bạn hiện không có slot trao đổi khả dụng.' : 'You have no available trade slots.');
      return;
    }

    setSubmitting(true);
    try {
      const formattedInitiatorNote = formatNoteWithAttachments(initiatorRequestNote, initiatorImages);
      const formattedReceiverNote = formatNoteWithAttachments(receiverRequestNote, receiverImages);
      const combinedNote = `${formattedInitiatorNote ? `Tôi vẽ cho họ: ${formattedInitiatorNote}` : ''} ${
        formattedReceiverNote ? `| Tôi muốn nhận: ${formattedReceiverNote}` : ''
      }`.trim();

      const newTrade = await artTradeService.propose({
        receiverId: finalReceiverId,
        receiverDisplayName: finalReceiverDisplayName,
        title: title.trim(),
        description: description.trim() || undefined,
        requestNote: combinedNote || undefined,
        initiatorRequestNote: formattedInitiatorNote || undefined,
        receiverRequestNote: formattedReceiverNote || undefined,
        durationDays: submissionDeadlineDays,
      });

      toast.success(isVi ? 'Đã gửi đề xuất trao đổi thành công!' : 'Art Trade proposal sent!');
      router.push(`/art-trades/${newTrade.id}`);
    } catch (error: unknown) {
      const err = error as { response?: { data?: { detail?: string; message?: string } } };
      toast.error(
        err?.response?.data?.detail ||
          err?.response?.data?.message ||
          (isVi ? 'Gửi đề xuất thất bại' : 'Failed to send proposal')
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="pagehead">
        <h1>{isVi ? 'Tạo đề nghị trao đổi tranh' : 'Propose Art Trade'}</h1>
        <div className="actions">
          <Link href="/art-trades" className="btn">
            <ArrowLeftRight className="w-4 h-4" />
            {isVi ? 'Trao đổi của tôi' : 'My Art Trades'}
          </Link>
        </div>
      </div>

      <section className="card panel tnew">
        <p className="muted" style={{ margin: '0 0 12px' }}>
          {isVi
            ? 'Gửi lời mời trao đổi tác phẩm 1–1 với họa sĩ khác. Bản xem trước được gắn dấu chìm bảo vệ cho đến khi cả hai bên cùng xác nhận hoàn tất.'
            : 'Initiate a direct 1-on-1 collaboration with another verified artist. Protected by blind escrow preview until mutual completion.'}
        </p>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '20px' }}>
          <span className="chipt">
            <Clock className="w-3.5 h-3.5" />
            {isVi ? 'Lượt khả dụng:' : 'Available Slots:'}{' '}
            <b>
              {loadingSlots
                ? '...'
                : slotStatus
                  ? `${slotStatus.availableSlots} / ${slotStatus.totalSlots}`
                  : '2 / 2'}
            </b>
          </span>
          <span className="chipt on">
            <ShieldCheck className="w-3.5 h-3.5" />
            {isVi ? 'Bảo vệ giao dịch 0% phí' : '0% Fee Protected Trade'}
          </span>
        </div>

        {slotStatus && !slotStatus.canTrade && (
          <div className="box warn" style={{ display: 'flex', gap: '10px', marginBottom: '18px' }}>
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--err)' }} />
            <div style={{ fontSize: '13px' }}>
              <b>{isVi ? 'Không thể tạo thêm đề xuất trao đổi' : 'Cannot Propose More Trades'}</b>
              <div>
                {slotStatus.frozenSlotsCount > 0
                  ? isVi
                    ? `Bạn đang bị đóng băng ${slotStatus.frozenSlotsCount} slot do vi phạm quy định trước đó.`
                    : `You currently have ${slotStatus.frozenSlotsCount} frozen slot(s).`
                  : isVi
                    ? 'Bạn đã sử dụng hết lượt trao đổi hoạt động (tối đa 2). Vui lòng hoàn thành giao dịch cũ trước.'
                    : 'You have reached your active trade slots limit.'}
              </div>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="form">
          <div className="field" ref={dropdownRef} style={{ position: 'relative' }}>
            <label>{isVi ? 'Đối tác trao đổi (Partner họa sĩ) *' : 'Partner Artist *'}</label>

            {selectedCreator ? (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  padding: '10px 14px',
                  borderRadius: '12px',
                  border: '1px solid var(--accent-line)',
                  background: 'var(--accent-soft)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                  {selectedCreator.avatarUrl ? (
                    <Image
                      src={selectedCreator.avatarUrl}
                      alt={selectedCreator.displayName}
                      width={38}
                      height={38}
                      style={{ borderRadius: '10px', objectFit: 'cover', border: '1px solid var(--line)' }}
                    />
                  ) : (
                    <span className="av" style={{ width: '38px', height: '38px', fontSize: '12px' }}>
                      {selectedCreator.displayName.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <b style={{ fontSize: '14px' }}>{selectedCreator.displayName}</b>
                      <CheckCircle2 className="w-4 h-4" style={{ color: 'var(--ok)' }} />
                    </div>
                    <small style={{ color: 'var(--muted)' }}>
                      {selectedCreator.headline || selectedCreator.specialties || 'Creator'} ·{' '}
                      {selectedCreator.availableSlots} {isVi ? 'slot trống' : 'slots free'}
                    </small>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleClearSelection}
                  className="btn sm"
                  title={isVi ? 'Đổi đối tác' : 'Change partner'}
                >
                  <X className="w-3.5 h-3.5" />
                  {isVi ? 'Đổi' : 'Change'}
                </button>
              </div>
            ) : (
              <div>
                <label className="search" style={{ width: '100%' }}>
                  {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                  <input
                    type="text"
                    value={partnerQuery}
                    onChange={(e) => {
                      setPartnerQuery(e.target.value);
                      setShowDropdown(true);
                    }}
                    onFocus={() => partnerQuery.trim() && setShowDropdown(true)}
                    placeholder={
                      isVi
                        ? 'Tìm theo tên hiển thị, phong cách, hoặc nhập tên nghệ sĩ…'
                        : 'Search artist by display name, specialty, or ID…'
                    }
                    required
                  />
                </label>

                {showDropdown && partnerQuery.trim().length > 0 && (
                  <div
                    className="card"
                    style={{
                      position: 'absolute',
                      top: '100%',
                      left: 0,
                      right: 0,
                      marginTop: '6px',
                      zIndex: 50,
                      maxHeight: '260px',
                      overflowY: 'auto',
                    }}
                  >
                    {searching ? (
                      <div className="muted" style={{ padding: '14px', textAlign: 'center', fontSize: '13px' }}>
                        {isVi ? 'Đang tìm kiếm họa sĩ…' : 'Searching verified artists…'}
                      </div>
                    ) : searchResults.length === 0 ? (
                      <div className="muted" style={{ padding: '14px', textAlign: 'center', fontSize: '13px' }}>
                        {isVi
                          ? 'Không tìm thấy họa sĩ khớp. Bạn vẫn có thể giữ nguyên tên để gửi.'
                          : 'No matching creators found.'}
                      </div>
                    ) : (
                      <div className="rows">
                        {searchResults.map((c) => (
                          <button
                            key={c.userId}
                            type="button"
                            onClick={() => handleSelectCreator(c)}
                            className="tg"
                            style={{
                              width: '100%',
                              textAlign: 'left',
                              padding: '10px 14px',
                              border: 'none',
                              background: 'transparent',
                              cursor: 'pointer',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                              {c.avatarUrl ? (
                                <Image
                                  src={c.avatarUrl}
                                  alt={c.displayName}
                                  width={34}
                                  height={34}
                                  style={{ borderRadius: '8px', objectFit: 'cover' }}
                                />
                              ) : (
                                <span className="av" style={{ width: '34px', height: '34px', fontSize: '11px' }}>
                                  {c.displayName.slice(0, 2).toUpperCase()}
                                </span>
                              )}
                              <div style={{ minWidth: 0 }}>
                                <b>{c.displayName}</b>
                                <small>{c.headline || c.specialties || 'Digital Artist'}</small>
                              </div>
                            </div>
                            <span className={`st ${c.availableSlots > 0 ? 'g' : 'r'}`}>
                              {c.availableSlots > 0
                                ? `${c.availableSlots} ${isVi ? 'slot trống' : 'free'}`
                                : isVi
                                  ? 'Hết slot'
                                  : 'Full'}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="field">
            <label>{isVi ? 'Tiêu đề trao đổi *' : 'Trade Title *'}</label>
            <input
              type="text"
              className="inp"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={isVi ? 'Ví dụ: Trao đổi vẽ chân dung OC Fantasy' : 'e.g., Fantasy OC Bust Illustration Swap'}
              required
              maxLength={150}
            />
          </div>

          <div className="field">
            <label>{isVi ? 'Mô tả chung & yêu cầu giao dịch (không bắt buộc)' : 'Overview & Shared Notes (optional)'}</label>
            <textarea
              className="inp"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                isVi
                  ? 'Ghi chú chung về kích thước canvas, phong cách vẽ hoặc yêu cầu nền…'
                  : 'Shared canvas size, art style, or background notes…'
              }
            />
          </div>

          <div className="tcols">
            <div className="tcol mine">
              <h4>{isVi ? 'Bạn sẽ vẽ cho đối tác' : 'What You Will Draw'}</h4>
              <textarea
                className="inp"
                rows={4}
                value={initiatorRequestNote}
                onChange={(e) => setInitiatorRequestNote(e.target.value)}
                placeholder={
                  isVi
                    ? 'Mô tả nhân vật, chủ đề hoặc phong cách bạn cam kết thực hiện cho đối tác…'
                    : 'Describe what you will illustrate for your partner…'
                }
              />
              <div className="lbl" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: 700, marginTop: '4px' }}>
                <span>{isVi ? 'Ảnh mẫu tham khảo' : 'Reference Images'}</span>
                <span className="muted">
                  {initiatorImages.length} {isVi ? 'ảnh' : 'files'}
                </span>
              </div>
              <div className="thumbs">
                {initiatorImages.map((imgUrl, i) => (
                  <div key={i} className="tth" style={{ position: 'relative' }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={imgUrl} alt={`Offer ref ${i + 1}`} />
                    <button
                      type="button"
                      onClick={() => removeImage('initiator', i)}
                      aria-label="Remove image"
                      style={{
                        position: 'absolute',
                        top: '4px',
                        right: '4px',
                        width: '20px',
                        height: '20px',
                        borderRadius: '999px',
                        border: 'none',
                        background: 'rgba(16,24,40,.72)',
                        color: '#fff',
                        display: 'grid',
                        placeItems: 'center',
                        cursor: 'pointer',
                      }}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
                <label className="addimg" style={{ cursor: uploadingSide ? 'wait' : 'pointer' }}>
                  <input
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    disabled={!!uploadingSide}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      handleUploadImage('initiator', file);
                    }}
                  />
                  {uploadingSide === 'initiator' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Plus className="w-4 h-4" />
                  )}
                  <span>{isVi ? 'Thêm ảnh' : 'Add'}</span>
                </label>
              </div>
            </div>

            <div className="tcol">
              <h4>{isVi ? 'Bạn muốn nhận lại' : 'What You Want to Receive'}</h4>
              <textarea
                className="inp"
                rows={4}
                value={receiverRequestNote}
                onChange={(e) => setReceiverRequestNote(e.target.value)}
                placeholder={
                  isVi
                    ? 'Mô tả nhân vật, dáng pose, bối cảnh hoặc sắc thái bạn muốn nhận lại…'
                    : 'Describe your character, pose, background, or mood…'
                }
              />
              <div className="lbl" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: 700, marginTop: '4px' }}>
                <span>{isVi ? 'Ảnh mẫu tham khảo' : 'Reference Images'}</span>
                <span className="muted">
                  {receiverImages.length} {isVi ? 'ảnh' : 'files'}
                </span>
              </div>
              <div className="thumbs">
                {receiverImages.map((imgUrl, i) => (
                  <div key={i} className="tth" style={{ position: 'relative' }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={imgUrl} alt={`Request ref ${i + 1}`} />
                    <button
                      type="button"
                      onClick={() => removeImage('receiver', i)}
                      aria-label="Remove image"
                      style={{
                        position: 'absolute',
                        top: '4px',
                        right: '4px',
                        width: '20px',
                        height: '20px',
                        borderRadius: '999px',
                        border: 'none',
                        background: 'rgba(16,24,40,.72)',
                        color: '#fff',
                        display: 'grid',
                        placeItems: 'center',
                        cursor: 'pointer',
                      }}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
                <label className="addimg" style={{ cursor: uploadingSide ? 'wait' : 'pointer' }}>
                  <input
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    disabled={!!uploadingSide}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      handleUploadImage('receiver', file);
                    }}
                  />
                  {uploadingSide === 'receiver' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Plus className="w-4 h-4" />
                  )}
                  <span>{isVi ? 'Thêm ảnh' : 'Add'}</span>
                </label>
              </div>
            </div>
          </div>

          <div className="field">
            <label>{isVi ? 'Thời hạn nộp bài đề xuất *' : 'Proposed Submission Deadline *'}</label>
            <div className="dlopts">
              {deadlineOptions.map((opt) => (
                <button
                  key={opt.days}
                  type="button"
                  className={submissionDeadlineDays === opt.days ? 'on' : ''}
                  onClick={() => setSubmissionDeadlineDays(opt.days)}
                >
                  <b>
                    {opt.days} {isVi ? 'ngày' : 'days'}
                  </b>
                  <small>{isVi ? opt.labelVi : opt.labelEn}</small>
                  <Calendar className="w-4 h-4" style={{ marginTop: '6px', color: 'var(--muted)' }} />
                </button>
              ))}
            </div>
          </div>

          <div className="box soft" style={{ display: 'flex', gap: '10px', fontSize: '13px' }}>
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
            <span>
              {isVi
                ? 'Sau khi chấp nhận, hai bên bước vào giai đoạn vẽ. Khi cả hai nộp tác phẩm, hệ thống hiển thị bản xem trước có dấu chìm để đối soát trước khi mở khóa đồng thời tệp gốc.'
                : 'Once accepted, both artists draw independently. Upon mutual submission, watermarked previews verify satisfaction before simultaneously unlocking original files.'}
            </span>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <Link href="/art-trades" className="btn">
              {isVi ? 'Hủy' : 'Cancel'}
            </Link>
            <button
              type="submit"
              className="btn primary"
              disabled={submitting || (slotStatus ? !slotStatus.canTrade : false)}
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ArrowLeftRight className="w-4 h-4" />
              )}
              {submitting
                ? isVi
                  ? 'Đang gửi đề nghị…'
                  : 'Sending Proposal…'
                : isVi
                  ? 'Gửi đề nghị trao đổi'
                  : 'Send Trade Proposal'}
            </button>
          </div>
        </form>
      </section>
    </>
  );
}

export default function CreateArtTradePage() {
  return (
    <Suspense
      fallback={
        <div className="card panel" style={{ padding: '48px', textAlign: 'center' }}>
          <Loader2 className="w-6 h-6 animate-spin mx-auto" style={{ color: 'var(--accent)' }} />
        </div>
      }
    >
      <CreateArtTradeContent />
    </Suspense>
  );
}
