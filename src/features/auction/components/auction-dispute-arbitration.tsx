'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import toast from 'react-hot-toast';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Gavel,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { formatUniformDateTime } from '@/lib/date-utils';
import { auctionError, auctionService } from '../services/auction.service';
import type { AuctionDetailDto, PhysicalDeliveryListItemDto } from '../types/auction.types';
import { auctionStatusLabels } from '../types/auction.types';

type Decision = 'release' | 'refund' | 'close';

function formatVnd(value: number | null | undefined): string {
  return `${Math.round(value ?? 0).toLocaleString('vi-VN')} ₫`;
}

const ESCROW_LABEL: Record<string, string> = {
  Deposited: 'Đang giữ ký quỹ',
  Disputed: 'Đóng băng do khiếu nại',
  Released: 'Đã giải ngân cho người bán',
  Refunded: 'Đã hoàn tiền cho người mua',
  PartialReleased: 'Giải ngân một phần',
  Split: 'Chia cho hai bên',
  BiddingHold: 'Đang giữ cọc đặt giá',
  None: 'Không có ký quỹ',
};

const DELIVERY_STATUS_LABEL: Record<string, string> = {
  AwaitingShipment: 'Chờ người bán gửi hàng',
  InTransit: 'Đang vận chuyển',
  Delivered: 'Đã giao thành công',
  Disputed: 'Đang khiếu nại (đóng băng ký quỹ)',
  Resolved: 'Khiếu nại đã đóng',
  Cancelled: 'Đã huỷ',
};

const RESOLUTION_LABEL: Record<string, string> = {
  release: 'Bác khiếu nại — đã giải ngân cho người bán',
  refund: 'Chấp nhận khiếu nại — đã hoàn tiền cho người mua',
  'paid-out': 'Đóng hồ sơ — không hoàn tiền (ký quỹ đã giải ngân trước đó)',
};

interface DecisionOption {
  key: Decision;
  title: string;
  desc: string;
}

/**
 * Trang phân xử tranh chấp giao nhận của MỘT phiên đấu giá (admin).
 * Route: /admin/deliveries/[auctionId]/dispute
 *
 * Dữ liệu: GET /auctions/deliveries (tìm đúng phiên — có escrowStatus) +
 * GET /auctions/{id} (chi tiết phiên/đơn/biên lai). Quyết định:
 *   release — bác khiếu nại, giải ngân cho người bán;
 *   refund  — chấp nhận khiếu nại, hoàn tiền người mua (chỉ khi ký quỹ chưa giải ngân);
 *   close   — đóng hồ sơ, không hoàn tiền (chỉ khi ký quỹ đã giải ngân).
 * Quy ước khớp backend `ResolveDeliveryDisputeCommand`.
 */
export function AuctionDisputeArbitration({ auctionId }: { auctionId: string }) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [item, setItem] = useState<PhysicalDeliveryListItemDto | null>(null);
  const [detail, setDetail] = useState<AuctionDetailDto | null>(null);

  const [decision, setDecision] = useState<Decision | null>(null);
  const [note, setNote] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  // Kháng cáo của người bán
  const [appealDecision, setAppealDecision] = useState<'accept' | 'reject' | null>(null);
  const [appealNote, setAppealNote] = useState('');
  const [appealSubmitting, setAppealSubmitting] = useState(false);
  const [appealError, setAppealError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [list, detailRes] = await Promise.all([
        auctionService.getPhysicalDeliveries(),
        auctionService.detail(auctionId).catch(() => null),
      ]);
      const found = list.find((x) => x.auctionId === auctionId) ?? null;
      setItem(found);
      setDetail(detailRes?.auction ?? null);
      if (!found) setLoadError('Không tìm thấy thông tin giao nhận của phiên này.');
    } catch (err) {
      setLoadError(auctionError(err) || 'Không tải được hồ sơ phân xử.');
    } finally {
      setLoading(false);
    }
  }, [auctionId]);

  useEffect(() => {
    void load();
  }, [load]);

  const delivery = item?.delivery ?? detail?.delivery ?? null;
  const isDisputed = delivery?.status === 'Disputed' || item?.auctionStatus === 'Disputed';
  const escrowReleased = item?.escrowStatus === 'Released';
  const isPostPayout = escrowReleased || Boolean(delivery?.isPostPayoutDispute);
  const resolvedDecision = delivery?.disputeResolution ?? null;
  const isResolved = !isDisputed && Boolean(resolvedDecision);

  const evidenceImages = useMemo(() => {
    const legacy = delivery?.disputeEvidenceUrl
      ? delivery.disputeEvidenceUrl
          .split(',')
          .map((u) => u.trim())
          .filter(Boolean)
      : [];
    return Array.from(new Set([...(delivery?.disputeImageUrls ?? []), ...legacy].filter(Boolean)));
  }, [delivery]);

  /** Các quyết định hợp lệ theo trạng thái ký quỹ (khớp ResolveDeliveryDisputeCommand). */
  const options: DecisionOption[] = [];
  if (isDisputed) {
    options.push({
      key: 'release',
      title: 'Bác khiếu nại — giải ngân cho người bán',
      desc: 'Đơn chuyển “Đã giao thành công”, phiên hoàn tất và toàn bộ ký quỹ về ví người bán.',
    });
    if (escrowReleased) {
      options.push({
        key: 'close',
        title: 'Đóng hồ sơ — không hoàn tiền',
        desc: 'Ký quỹ đã về ví người bán nên không thu hồi được; đơn chuyển “Khiếu nại đã đóng”, phiên hoàn tất, người mua vẫn được đánh giá người bán.',
      });
    } else {
      options.push({
        key: 'refund',
        title: 'Chấp nhận khiếu nại — hoàn tiền cho người mua',
        desc: 'Hoàn ký quỹ về ví người mua, phiên và đơn bị huỷ, tranh trả về quyền sở hữu người bán; người bán nhận 1 mức phạt theo thang 5 mức.',
      });
    }
  }
  const selectedOption = options.find((o) => o.key === decision) ?? null;

  const resolvedLabel = resolvedDecision
    ? RESOLUTION_LABEL[resolvedDecision] ?? resolvedDecision
    : null;

  const handleSubmit = async () => {
    if (!decision) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await auctionService.resolveDeliveryDispute(auctionId, decision, note.trim() || null);
      toast.success('Đã lưu quyết định phân xử.');
      setConfirming(false);
      setDecision(null);
      setNote('');
      await load();
    } catch (err) {
      setSubmitError(auctionError(err) || 'Không gửi được quyết định phân xử.');
    } finally {
      setSubmitting(false);
    }
  };

  const appealImages = delivery?.sellerAppealImageUrls ?? [];

  const submitAppealDecision = async () => {
    if (!appealDecision) return;
    if (appealNote.trim().length < 10) {
      setAppealError('Ghi chú xử lý kháng cáo phải có ít nhất 10 ký tự.');
      return;
    }
    setAppealSubmitting(true);
    setAppealError(null);
    try {
      await auctionService.resolveDeliveryAppeal(auctionId, appealDecision, appealNote.trim());
      toast.success('Đã lưu quyết định xử lý kháng cáo.');
      setAppealDecision(null);
      setAppealNote('');
      await load();
    } catch (err) {
      setAppealError(auctionError(err) || 'Không gửi được quyết định xử lý kháng cáo.');
    } finally {
      setAppealSubmitting(false);
    }
  };

  const shortId = auctionId.slice(0, 8).toUpperCase();

  const timeline: { title: string; sub?: string; state: 'ok' | 'cur' | 'bad' }[] = [];
  if (delivery) {
    if (delivery.shippedAt) {
      timeline.push({
        title: 'Người bán gửi bưu phẩm',
        sub: formatUniformDateTime(delivery.shippedAt),
        state: 'ok',
      });
    }
    if (delivery.sellerReportedDeliveredAt) {
      timeline.push({
        title: 'Người bán báo đã giao tới nơi',
        sub: formatUniformDateTime(delivery.sellerReportedDeliveredAt),
        state: 'ok',
      });
    }
    if (delivery.autoConfirmAt) {
      timeline.push({
        title: 'Hạn tự động xác nhận đã nhận (48 giờ)',
        sub: formatUniformDateTime(delivery.autoConfirmAt),
        state: 'cur',
      });
    }
    if (delivery.confirmedAt) {
      timeline.push({
        title: 'Người mua xác nhận đã nhận tranh',
        sub: formatUniformDateTime(delivery.confirmedAt),
        state: 'ok',
      });
    }
    if (delivery.disputeReason) {
      timeline.push({
        title: `Người mua mở khiếu nại${delivery.isPostPayoutDispute ? ' (sau khi đã giải ngân)' : ''}`,
        state: 'bad',
      });
    }
    if (delivery.disputeResolvedAt && resolvedLabel) {
      timeline.push({
        title: `Ban quản trị đã phân xử: ${resolvedLabel}`,
        sub: delivery.disputeResolvedNote
          ? `${formatUniformDateTime(delivery.disputeResolvedAt)} · ${delivery.disputeResolvedNote}`
          : formatUniformDateTime(delivery.disputeResolvedAt),
        state: 'ok',
      });
    }
  }

  const kvRows: [string, React.ReactNode][] = item
    ? [
        ['Người bán', item.sellerName || '—'],
        ['Người thắng', item.winnerName || '—'],
        ['Giá chốt', item.finalPrice ? formatVnd(item.finalPrice) : formatVnd(item.currentPrice)],
        ['Trạng thái phiên', auctionStatusLabels[item.auctionStatus] ?? item.auctionStatus],
        [
          'Trạng thái đơn giao',
          delivery?.status
            ? DELIVERY_STATUS_LABEL[delivery.status] ?? delivery.status
            : 'Chưa có đơn giao',
        ],
        ['Ký quỹ', ESCROW_LABEL[item.escrowStatus ?? ''] ?? item.escrowStatus ?? '—'],
      ]
    : [];

  return (
    <div className="wrap">
      <div className="head">
        <div>
          <div className="crumb">Giao nhận &amp; ký quỹ · Phân xử tranh chấp</div>
          <h1>Phân xử tranh chấp phiên #{shortId}</h1>
        </div>
        <div className="tools">
          <Link className="btn" href="/admin/deliveries">
            <ArrowLeft size={14} /> Danh sách giao nhận
          </Link>
          <Link className="btn" href={`/auctions/${auctionId}`} target="_blank">
            <ExternalLink size={14} /> Mở trang đấu giá
          </Link>
          <button type="button" className="btn" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={14} /> Tải lại
          </button>
        </div>
      </div>

      {loading ? (
        <div className="card panel" style={{ marginTop: 16 }}>
          Đang tải hồ sơ phân xử…
        </div>
      ) : loadError ? (
        <div className="card panel" style={{ marginTop: 16, color: '#A8321C' }}>
          <AlertTriangle size={15} /> {loadError}
        </div>
      ) : item ? (
        <div
          style={{
            display: 'grid',
            gap: 18,
            gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))',
            alignItems: 'start',
            marginTop: 16,
          }}
        >
          {/* CỘT TRÁI: hồ sơ */}
          <div style={{ display: 'grid', gap: 18 }}>
            <section className="card panel">
              <div className="sec">
                <h4>Tóm tắt phiên đấu giá</h4>
                <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
                  <div
                    style={{
                      position: 'relative',
                      width: 132,
                      height: 96,
                      borderRadius: 10,
                      overflow: 'hidden',
                      border: '1px solid var(--line)',
                      flexShrink: 0,
                    }}
                  >
                    <Image
                      src={item.artworkImageUrl || '/weblogo.png'}
                      alt={item.artworkTitle}
                      fill
                      unoptimized
                      className="object-cover"
                    />
                  </div>
                  <dl className="kv" style={{ flex: 1, minWidth: 0 }}>
                    {kvRows.map(([k, v]) => (
                      <React.Fragment key={k}>
                        <dt>{k}</dt>
                        <dd>{v}</dd>
                      </React.Fragment>
                    ))}
                  </dl>
                </div>
              </div>
            </section>

            <section className="card panel">
              <div className="sec">
                <h4>Hồ sơ khiếu nại của người mua</h4>
                {!delivery?.disputeReason && !isDisputed ? (
                  <p className="muted" style={{ margin: 0 }}>
                    Phiên này chưa có khiếu nại nào.
                  </p>
                ) : (
                  <>
                    {delivery?.disputeReason && (
                      <div className="box soft" style={{ marginBottom: 10 }}>
                        <b>{delivery.disputeReason}</b>
                      </div>
                    )}

                    {evidenceImages.length > 0 && (
                      <>
                        <p style={{ fontWeight: 600, margin: '0 0 6px' }}>
                          Ảnh bằng chứng ({evidenceImages.length})
                        </p>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                          {evidenceImages.map((url, idx) => (
                            <button
                              key={url}
                              type="button"
                              onClick={() => setPreviewImage(url)}
                              style={{
                                position: 'relative',
                                width: 84,
                                height: 84,
                                borderRadius: 10,
                                overflow: 'hidden',
                                border: '1px solid var(--line)',
                                cursor: 'zoom-in',
                              }}
                            >
                              <Image
                                src={url}
                                alt={`Ảnh bằng chứng ${idx + 1}`}
                                fill
                                unoptimized
                                className="object-cover"
                              />
                            </button>
                          ))}
                        </div>
                      </>
                    )}

                    {delivery?.disputeVideoUrl && (
                      <div style={{ marginTop: 10 }}>
                        <p style={{ fontWeight: 600, margin: '0 0 6px' }}>Video bằng chứng</p>
                        <video
                          src={delivery.disputeVideoUrl}
                          controls
                          style={{
                            maxHeight: 220,
                            width: '100%',
                            borderRadius: 10,
                            border: '1px solid var(--line)',
                          }}
                        />
                      </div>
                    )}

                    {!delivery?.disputeVideoUrl &&
                      evidenceImages.length === 0 &&
                      delivery?.disputeReason && (
                        <p className="muted" style={{ margin: 0 }}>
                          Người mua không đính kèm ảnh/video bằng chứng.
                        </p>
                      )}
                  </>
                )}
              </div>
            </section>

            {timeline.length > 0 && (
              <section className="card panel">
                <div className="sec">
                  <h4>Diễn biến giao nhận</h4>
                  <div className="tl">
                    {timeline.map((step, idx) => (
                      <div key={idx} className="it">
                        <span className={`dot ${step.state}`} />
                        <b style={{ fontSize: 13 }}>{step.title}</b>
                        {step.sub ? (
                          <div className="muted" style={{ fontSize: 12 }}>
                            {step.sub}
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            )}

            {delivery && (
              <section className="card panel">
                <div className="sec">
                  <h4>Thông tin nhận hàng</h4>
                  <dl className="kv">
                    <dt>Người nhận</dt>
                    <dd>
                      {delivery.recipientName} · {delivery.recipientPhone}
                    </dd>
                    <dt>Địa chỉ</dt>
                    <dd>{delivery.shippingAddress}</dd>
                    {delivery.noteToSeller && (
                      <>
                        <dt>Ghi chú người mua</dt>
                        <dd>{delivery.noteToSeller}</dd>
                      </>
                    )}
                    {delivery.carrierName && (
                      <>
                        <dt>Hãng vận chuyển</dt>
                        <dd>{delivery.carrierName}</dd>
                      </>
                    )}
                    {delivery.trackingCode && (
                      <>
                        <dt>Mã vận đơn</dt>
                        <dd style={{ fontFamily: 'monospace' }}>{delivery.trackingCode}</dd>
                      </>
                    )}
                    {delivery.trackingUrl && (
                      <>
                        <dt>Tra cứu hành trình</dt>
                        <dd>
                          <a
                            href={delivery.trackingUrl}
                            target="_blank"
                            rel="noreferrer"
                            style={{
                              color: 'var(--accent)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                            }}
                          >
                            Mở liên kết <ExternalLink size={12} />
                          </a>
                        </dd>
                      </>
                    )}
                  </dl>

                  {(delivery.shippingReceiptUrl ||
                    delivery.packageImageUrl ||
                    delivery.arrivalProofUrl ||
                    delivery.deliveryReceiptUrl) && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                      {[
                        ['Biên lai bưu cục', delivery.shippingReceiptUrl],
                        ['Ảnh kiện hàng', delivery.packageImageUrl],
                        ['Ảnh đến nơi', delivery.arrivalProofUrl],
                        ['Ảnh nhận hàng', delivery.deliveryReceiptUrl],
                      ]
                        .filter(([, url]) => Boolean(url))
                        .map(([label, url]) => (
                          <button
                            key={label}
                            type="button"
                            className="btn sm"
                            onClick={() => setPreviewImage(url as string)}
                          >
                            {label}
                          </button>
                        ))}
                    </div>
                  )}
                </div>
              </section>
            )}
          </div>

          {/* CỘT PHẢI: quyết định */}
          <div style={{ display: 'grid', gap: 18 }}>
            <section className="card panel">
              <div className="sec">
                <h4>Quyết định phân xử</h4>

                {isDisputed ? (
                  <>
                    {isPostPayout && (
                      <div className="box soft" style={{ color: '#B54708', marginBottom: 10 }}>
                        <b>Ký quỹ đã giải ngân cho người bán.</b> Sàn không thu hồi được khoản tiền
                        này nữa, nên chỉ có thể bác khiếu nại hoặc đóng hồ sơ.
                      </div>
                    )}

                    <div style={{ display: 'grid', gap: 10 }}>
                      {options.map((opt) => {
                        const active = decision === opt.key;
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() => setDecision(opt.key)}
                            aria-pressed={active}
                            style={{
                              display: 'flex',
                              gap: 10,
                              alignItems: 'flex-start',
                              textAlign: 'left',
                              padding: '12px 14px',
                              borderRadius: 12,
                              border: `1px solid ${active ? 'var(--accent)' : 'var(--line)'}`,
                              background: active ? 'var(--accent-soft, #FDF3F1)' : '#fff',
                              cursor: 'pointer',
                            }}
                          >
                            <span
                              style={{
                                width: 16,
                                height: 16,
                                marginTop: 2,
                                borderRadius: '50%',
                                border: `2px solid ${active ? 'var(--accent)' : 'var(--line)'}`,
                                display: 'grid',
                                placeItems: 'center',
                                flexShrink: 0,
                              }}
                            >
                              {active && (
                                <span
                                  style={{
                                    width: 8,
                                    height: 8,
                                    borderRadius: '50%',
                                    background: 'var(--accent)',
                                  }}
                                />
                              )}
                            </span>
                            <span style={{ minWidth: 0 }}>
                              <b style={{ display: 'block', fontSize: 13.5 }}>{opt.title}</b>
                              <span className="muted" style={{ fontSize: 12 }}>
                                {opt.desc}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="field" style={{ marginTop: 12 }}>
                      <label htmlFor="arbitration-note">Ghi chú phân xử (lưu vào nhật ký)</label>
                      <textarea
                        id="arbitration-note"
                        className="inp"
                        rows={3}
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder="Ví dụ: Ảnh biên lai thể hiện tranh nguyên vẹn, bác khiếu nại."
                      />
                    </div>

                    {submitError && (
                      <div
                        className="box soft"
                        style={{ color: '#A8321C', marginTop: 8 }}
                        role="alert"
                      >
                        <AlertTriangle size={14} /> {submitError}
                      </div>
                    )}

                    <button
                      type="button"
                      className="btn primary block"
                      style={{ marginTop: 12 }}
                      disabled={!decision || submitting}
                      onClick={() => setConfirming(true)}
                    >
                      <Gavel size={14} /> Xác nhận phân xử
                    </button>
                  </>
                ) : isResolved ? (
                  <>
                    <div className="box soft" style={{ marginBottom: 10 }}>
                      <CheckCircle2 size={14} /> <b>{resolvedLabel}</b>
                    </div>
                    <dl className="kv">
                      <dt>Thời điểm phân xử</dt>
                      <dd>
                        {delivery?.disputeResolvedAt
                          ? formatUniformDateTime(delivery.disputeResolvedAt)
                          : '—'}
                      </dd>
                      <dt>Ghi chú phân xử</dt>
                      <dd>{delivery?.disputeResolvedNote || '—'}</dd>
                    </dl>
                  </>
                ) : (
                  <p className="muted" style={{ margin: 0 }}>
                    <ShieldCheck size={14} /> Phiên này không ở trạng thái khiếu nại nên không cần
                    phân xử.
                  </p>
                )}
              </div>
            </section>

            <section className="card panel">
              <div className="sec">
                <h4>Bằng chứng kháng cáo của người bán</h4>
                {!delivery?.sellerAppealStatus ? (
                  <p className="muted" style={{ margin: 0 }}>
                    {isDisputed
                      ? 'Người bán chưa gửi bằng chứng kháng cáo (có 24 giờ kể từ lúc người mua khiếu nại; quá hạn, quyền quyết định hoàn toàn thuộc về bạn).'
                      : 'Người bán không gửi bằng chứng kháng cáo cho khiếu nại này.'}
                  </p>
                ) : (
                  <>
                    <div className="box soft" style={{ marginBottom: 10 }}>
                      <b>
                        {delivery.sellerAppealStatus === 'Pending'
                          ? 'Đang chờ xử lý'
                          : delivery.sellerAppealStatus === 'Accepted'
                            ? 'Đã chấp nhận kháng cáo'
                            : 'Đã bác kháng cáo'}
                      </b>
                      {delivery.sellerAppealAt
                        ? ` · gửi lúc ${formatUniformDateTime(delivery.sellerAppealAt)}`
                        : ''}
                    </div>

                    <dl className="kv">
                      <dt>Lý do kháng cáo</dt>
                      <dd style={{ whiteSpace: 'pre-wrap' }}>
                        {delivery.sellerAppealReason || '—'}
                      </dd>
                    </dl>

                    {appealImages.length > 0 && (
                      <>
                        <p style={{ fontWeight: 600, margin: '10px 0 6px' }}>
                          Ảnh bằng chứng ({appealImages.length})
                        </p>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                          {appealImages.map((url, idx) => (
                            <button
                              key={url}
                              type="button"
                              onClick={() => setPreviewImage(url)}
                              style={{
                                position: 'relative',
                                width: 84,
                                height: 84,
                                borderRadius: 10,
                                overflow: 'hidden',
                                border: '1px solid var(--line)',
                                cursor: 'zoom-in',
                              }}
                            >
                              <Image
                                src={url}
                                alt={`Ảnh kháng cáo ${idx + 1}`}
                                fill
                                unoptimized
                                className="object-cover"
                              />
                            </button>
                          ))}
                        </div>
                      </>
                    )}

                    {delivery.sellerAppealVideoUrl && (
                      <div style={{ marginTop: 10 }}>
                        <p style={{ fontWeight: 600, margin: '0 0 6px' }}>Video bằng chứng</p>
                        <video
                          src={delivery.sellerAppealVideoUrl}
                          controls
                          style={{
                            maxHeight: 220,
                            width: '100%',
                            borderRadius: 10,
                            border: '1px solid var(--line)',
                          }}
                        />
                      </div>
                    )}

                    {delivery.sellerAppealStatus === 'Pending' ? (
                      isDisputed ? (
                        <div className="box soft" style={{ marginTop: 10, fontSize: 12.5 }}>
                          Người bán đã gửi bằng chứng trong hạn 24 giờ. Kết quả phân xử bạn chọn bên
                          trên cũng chính là kết quả kháng cáo — hãy cân nhắc trước khi xác nhận.
                        </div>
                      ) : (
                      <>
                        <div style={{ display: 'grid', gap: 10, marginTop: 12 }}>
                          <button
                            type="button"
                            onClick={() => setAppealDecision('accept')}
                            aria-pressed={appealDecision === 'accept'}
                            style={{
                              display: 'flex',
                              gap: 10,
                              alignItems: 'flex-start',
                              textAlign: 'left',
                              padding: '12px 14px',
                              borderRadius: 12,
                              border: `1px solid ${appealDecision === 'accept' ? 'var(--accent)' : 'var(--line)'}`,
                              background: appealDecision === 'accept' ? 'var(--accent-soft, #FDF3F1)' : '#fff',
                              cursor: 'pointer',
                            }}
                          >
                            <span style={{ minWidth: 0 }}>
                              <b style={{ display: 'block', fontSize: 13.5 }}>Chấp nhận kháng cáo</b>
                              <span className="muted" style={{ fontSize: 12 }}>
                                Thu hồi án phạt liên quan tới phiên này (nếu còn hiệu lực); tiền/ký quỹ đã
                                phân xử trước đó không tự hoàn tác.
                              </span>
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setAppealDecision('reject')}
                            aria-pressed={appealDecision === 'reject'}
                            style={{
                              display: 'flex',
                              gap: 10,
                              alignItems: 'flex-start',
                              textAlign: 'left',
                              padding: '12px 14px',
                              borderRadius: 12,
                              border: `1px solid ${appealDecision === 'reject' ? 'var(--accent)' : 'var(--line)'}`,
                              background: appealDecision === 'reject' ? 'var(--accent-soft, #FDF3F1)' : '#fff',
                              cursor: 'pointer',
                            }}
                          >
                            <span style={{ minWidth: 0 }}>
                              <b style={{ display: 'block', fontSize: 13.5 }}>Bác kháng cáo</b>
                              <span className="muted" style={{ fontSize: 12 }}>
                                Giữ nguyên quyết định phân xử ban đầu.
                              </span>
                            </span>
                          </button>
                        </div>

                        <div className="field" style={{ marginTop: 10 }}>
                          <label htmlFor="appeal-note">
                            Ghi chú xử lý kháng cáo (≥ 10 ký tự, lưu nhật ký)
                          </label>
                          <textarea
                            id="appeal-note"
                            className="inp"
                            rows={3}
                            value={appealNote}
                            onChange={(e) => setAppealNote(e.target.value)}
                            placeholder="Ví dụ: Bằng chứng người bán cung cấp cho thấy tranh được đóng gói đúng; thu hồi án phạt."
                          />
                        </div>

                        {appealError && (
                          <div
                            className="box soft"
                            style={{ color: '#A8321C', marginTop: 8 }}
                            role="alert"
                          >
                            <AlertTriangle size={14} /> {appealError}
                          </div>
                        )}

                        <button
                          type="button"
                          className="btn primary block"
                          style={{ marginTop: 12 }}
                          disabled={
                            !appealDecision ||
                            appealNote.trim().length < 10 ||
                            appealSubmitting
                          }
                          onClick={() => void submitAppealDecision()}
                        >
                          <Gavel size={14} />{' '}
                          {appealSubmitting ? 'Đang lưu…' : 'Xử lý kháng cáo'}
                        </button>
                      </>
                      )
                    ) : (
                      <dl className="kv" style={{ marginTop: 8 }}>
                        <dt>Thời điểm xử lý</dt>
                        <dd>
                          {delivery.sellerAppealResolvedAt
                            ? formatUniformDateTime(delivery.sellerAppealResolvedAt)
                            : '—'}
                        </dd>
                        <dt>Ghi chú xử lý</dt>
                        <dd>{delivery.sellerAppealResolvedNote || '—'}</dd>
                      </dl>
                    )}
                  </>
                )}
              </div>
            </section>
          </div>
        </div>
      ) : null}

      {/* Xác nhận quyết định */}
      {confirming && selectedOption && (
        <div className="mbg open" onClick={() => !submitting && setConfirming(false)}>
          <div
            className="modal"
            style={{ width: 'min(520px, 100%)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mh">
              <h3>Xác nhận quyết định phân xử</h3>
              <p>
                Phiên <b>#{shortId}</b> · {item?.artworkTitle}
              </p>
            </div>
            <div className="mb">
              <b>{selectedOption.title}</b>
              <p className="muted" style={{ marginTop: 6 }}>
                {selectedOption.desc}
              </p>
              {note.trim() && (
                <div className="box soft" style={{ marginTop: 10 }}>
                  Ghi chú: {note.trim()}
                </div>
              )}
            </div>
            <div className="mf">
              <button
                type="button"
                className="btn"
                onClick={() => setConfirming(false)}
                disabled={submitting}
              >
                Huỷ
              </button>
              <button
                type="button"
                className="btn dangerfill"
                onClick={() => void handleSubmit()}
                disabled={submitting}
              >
                {submitting ? 'Đang lưu…' : 'Phân xử'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Xem ảnh bằng chứng */}
      {previewImage && (
        <div className="mbg open" onClick={() => setPreviewImage(null)}>
          <div
            className="modal"
            style={{ width: 'min(760px, 100%)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mh">
              <h3>Ảnh bằng chứng</h3>
              <button type="button" className="iconbtn" onClick={() => setPreviewImage(null)}>
                Đóng
              </button>
            </div>
            <div className="mb">
              <div
                style={{
                  position: 'relative',
                  width: '100%',
                  aspectRatio: '4 / 3',
                  borderRadius: 12,
                  overflow: 'hidden',
                  border: '1px solid var(--line)',
                }}
              >
                <Image src={previewImage} alt="Ảnh bằng chứng" fill unoptimized className="object-contain" />
              </div>
            </div>
            <div className="mf">
              <a
                href={previewImage}
                target="_blank"
                rel="noreferrer"
                style={{ color: 'var(--accent)' }}
                className="inline-flex items-center gap-1.5"
              >
                Mở ảnh gốc trong tab mới <ExternalLink size={12} />
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
