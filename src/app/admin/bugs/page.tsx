'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { supportService, BugReportDto, BugReportStatus } from '@/services/support.service';
import { useLanguage } from '@/context/language-context';
import { formatUniformDateTime } from '@/lib/date-utils';
import { Bug, CheckCircle2, ChevronLeft, ChevronRight, ExternalLink, Loader2, Mail, MessageSquareReply, RefreshCw, Send } from 'lucide-react';
import toast from 'react-hot-toast';
import { StatusBadge, StatusTone } from '@/features/admin/components/shared/status-badge';

const STATUS_BADGE: Record<BugReportStatus, { vie: string; eng: string; tone: StatusTone }> = {
  0: { vie: 'Chờ khắc phục', eng: 'Pending Fix', tone: 'r' },
  1: { vie: 'Đang xử lý', eng: 'In Progress', tone: 'o' },
  2: { vie: 'Đã xử lý', eng: 'Resolved', tone: 'g' },
};

export default function AdminBugReportsPage() {
  const { lang } = useLanguage();
  const isEng = lang === 'ENG';

  const [reports, setReports] = useState<BugReportDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<string>('all');
  const [page, setPage] = useState(1);
  const pageSize = 6;
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const [replyingId, setReplyingId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [replyStatus, setReplyStatus] = useState<BugReportStatus>(2);
  const [sendingReply, setSendingReply] = useState(false);

  const toStatusParam = (value: string): BugReportStatus | undefined => {
    if (value === 'open') return 0;
    if (value === 'inprogress') return 1;
    if (value === 'resolved') return 2;
    return undefined;
  };

  const fetchReports = useCallback(async (currentFilter: string) => {
    setLoading(true);
    try {
      const data = await supportService.getBugReports(toStatusParam(currentFilter));
      setReports(data);
    } catch {
      toast.error(isEng ? 'Failed to load bug reports.' : 'Không thể tải danh sách báo lỗi.');
    } finally {
      setLoading(false);
    }
  }, [isEng]);

  useEffect(() => {
    let ignore = false;
    const run = async () => {
      setLoading(true);
      try {
        const data = await supportService.getBugReports(toStatusParam(filter));
        if (!ignore) setReports(data);
      } catch {
        if (!ignore) {
          toast.error(isEng ? 'Failed to load bug reports.' : 'Không thể tải danh sách báo lỗi.');
        }
      } finally {
        if (!ignore) setLoading(false);
      }
    };
    run();
    return () => {
      ignore = true;
    };
  }, [filter, isEng]);

  const handleResolve = async (id: string) => {
    setUpdatingId(id);
    try {
      const updated = await supportService.updateBugStatus(id, 2, 'Đã xử lý bởi quản trị viên');
      toast.success(
        isEng ? 'Marked status as Resolved.' : 'Đã cập nhật trạng thái thành Đã xử lý.'
      );
      setReports((prev) => prev.map((r) => (r.id === id ? updated : r)));
    } catch {
      toast.error(isEng ? 'Failed to update status.' : 'Cập nhật trạng thái thất bại.');
    } finally {
      setUpdatingId(null);
    }
  };

  const openReplyBox = (report: BugReportDto) => {
    if (replyingId === report.id) {
      setReplyingId(null);
      return;
    }
    setReplyingId(report.id);
    setReplyText(report.adminNote || '');
    setReplyStatus(report.status === 0 ? 2 : report.status);
  };

  const handleSendReply = async (e: React.FormEvent, report: BugReportDto) => {
    e.preventDefault();
    if (!replyText.trim()) {
      toast.error(
        isEng
          ? 'Please enter a reply message for the user.'
          : 'Vui lòng nhập nội dung phản hồi cho người dùng.'
      );
      return;
    }

    setSendingReply(true);
    try {
      const result = await supportService.replyBugReport(report.id, replyText.trim(), replyStatus);
      setReports((prev) => prev.map((r) => (r.id === report.id ? result.report : r)));
      setReplyingId(null);
      setReplyText('');

      const channels: string[] = [];
      if (result.notifiedInApp) {
        channels.push(isEng ? 'in-app notification' : 'thông báo trong app');
      }
      if (result.emailedTo) channels.push(`email (${result.emailedTo})`);

      toast.success(
        channels.length > 0
          ? isEng
            ? `Replied via ${channels.join(' & ')}.`
            : `Đã phản hồi qua ${channels.join(' & ')}.`
          : isEng
            ? 'Reply saved to the bug report.'
            : 'Đã lưu phản hồi vào báo cáo sự cố.'
      );
    } catch {
      toast.error(
        isEng
          ? 'Unable to send reply right now. Please try again.'
          : 'Không thể gửi phản hồi lúc này. Vui lòng thử lại.'
      );
    } finally {
      setSendingReply(false);
    }
  };

  return (
    <div className="wrap" data-no-translate="true">
      <div className="pagehead">
        <div>
          <h1>
            <Bug className="h-5 w-5" style={{ display: 'inline', marginRight: 8, verticalAlign: -3 }} />
            {isEng ? 'Bug Reports Management' : 'Quản lý Báo cáo Sự cố'}
          </h1>
          <p className="desc">
            {isEng
              ? 'Track and respond directly to users via in-app notifications or email.'
              : 'Theo dõi và phản hồi trực tiếp tới người dùng qua thông báo hệ thống hoặc email.'}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <select
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              setPage(1);
            }}
            className="inp"
            style={{ width: 'auto' }}
          >
            <option value="all">{isEng ? 'All statuses' : 'Tất cả trạng thái'}</option>
            <option value="open">{isEng ? 'Open' : 'Chờ xử lý'}</option>
            <option value="inprogress">{isEng ? 'In Progress' : 'Đang xử lý'}</option>
            <option value="resolved">{isEng ? 'Resolved' : 'Đã xử lý'}</option>
          </select>

          <button type="button" className="btn" onClick={() => fetchReports(filter)}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            {isEng ? 'Refresh' : 'Làm mới'}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="empty card">{isEng ? 'Loading bug reports...' : 'Đang tải danh sách báo cáo...'}</div>
      ) : reports.length === 0 ? (
        <div className="empty card">
          <CheckCircle2 className="w-8 h-8" style={{ margin: '0 auto 12px', color: 'var(--green)' }} />
          <b>{isEng ? 'No bug reports right now!' : 'Hiện không có báo cáo sự cố nào!'}</b>
          {isEng ? 'All systems are running smoothly.' : 'Hệ thống đang hoạt động ổn định.'}
        </div>
      ) : (
        <div className="space-y-4">
          {reports
            .slice((page - 1) * pageSize, page * pageSize)
            .map((report) => {
            const badge = STATUS_BADGE[report.status] ?? STATUS_BADGE[0];
            const hasEmail = Boolean(report.reporterEmail && report.reporterEmail.includes('@'));
            const isReplying = replyingId === report.id;

            return (
              <div key={report.id} className="card panel">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <StatusBadge label={isEng ? badge.eng : badge.vie} tone={badge.tone} />
                      <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>{report.title}</h3>
                    </div>

                    <p className="whitespace-pre-wrap" style={{ fontSize: 13.5, color: 'var(--muted)' }}>{report.description}</p>

                    <div className="flex flex-wrap items-center gap-4 pt-1" style={{ fontSize: 12.5, color: 'var(--muted)' }}>
                      <span>
                        {isEng ? 'Reporter:' : 'Người gửi:'}{' '}
                        <b>{report.reporterEmail || (isEng ? 'Anonymous' : 'Ẩn danh')}</b>
                      </span>
                      <span>
                        {isEng ? 'Reported at:' : 'Ngày báo:'} {formatUniformDateTime(report.createdAt)}
                      </span>
                      {report.pageUrl && (
                        <a href={report.pageUrl} target="_blank" rel="noreferrer" style={{ color: 'var(--accent)' }} className="inline-flex items-center gap-1 hover:underline">
                          <ExternalLink className="h-3 w-3" />
                          {isEng ? 'Open affected page' : 'Xem trang bị lỗi'}
                        </a>
                      )}
                    </div>

                    {report.adminNote && (
                      <div className="box soft">
                        <b style={{ color: 'var(--accent)' }}>{isEng ? 'Admin reply:' : 'Phản hồi từ quản trị viên:'}</b>{' '}
                        <span className="whitespace-pre-wrap">{report.adminNote}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button type="button" className="btn sm" onClick={() => openReplyBox(report)}>
                      <MessageSquareReply className="h-4 w-4" />
                      {report.adminNote ? (isEng ? 'Edit Reply' : 'Sửa phản hồi') : isEng ? 'Reply' : 'Phản hồi'}
                    </button>

                    {report.status !== 2 && (
                      <button type="button" className="btn sm primary" disabled={updatingId === report.id} onClick={() => handleResolve(report.id)}>
                        <CheckCircle2 className="h-4 w-4" />
                        {isEng ? 'Mark Resolved' : 'Xong (Đã sửa)'}
                      </button>
                    )}
                  </div>
                </div>

                {isReplying && (
                  <form onSubmit={(e) => handleSendReply(e, report)} className="box soft" style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div className="flex flex-wrap items-center justify-between gap-2" style={{ fontSize: 12.5, color: 'var(--muted)' }}>
                      <div className="flex flex-wrap items-center gap-2">
                        <span>{isEng ? 'Delivery channels:' : 'Kênh gửi phản hồi:'}</span>
                        {report.reporterId ? <span className="tag">{isEng ? 'In-app notification' : 'Thông báo trong app'}</span> : null}
                        {hasEmail ? (
                          <span className="tag">
                            <Mail className="h-3 w-3" style={{ display: 'inline', marginRight: 3 }} />
                            Email: {report.reporterEmail}
                          </span>
                        ) : null}
                        {!report.reporterId && !hasEmail ? (
                          <span style={{ color: '#B54708' }}>
                            {isEng
                              ? 'Anonymous reporter (reply saved on system only)'
                              : 'Người gửi ẩn danh (chỉ lưu nội dung phản hồi trên hệ thống)'}
                          </span>
                        ) : null}
                      </div>

                      <select value={replyStatus} onChange={(e) => setReplyStatus(Number(e.target.value) as BugReportStatus)} className="inp" style={{ width: 'auto' }}>
                        <option value={1}>{isEng ? 'In Progress' : 'Đang xử lý'}</option>
                        <option value={2}>{isEng ? 'Resolved' : 'Đã xử lý'}</option>
                      </select>
                    </div>

                    <textarea
                      required
                      rows={3}
                      className="inp"
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder={isEng ? 'Enter reply message for the user...' : 'Nhập nội dung phản hồi gửi tới người dùng...'}
                    />

                    <div className="flex justify-end gap-2">
                      <button type="button" className="btn sm" onClick={() => setReplyingId(null)}>
                        {isEng ? 'Cancel' : 'Hủy'}
                      </button>
                      <button type="submit" className="btn sm primary" disabled={sendingReply}>
                        {sendingReply ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                        {isEng ? 'Send Reply' : 'Gửi phản hồi'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            );
          })}

          {(() => {
            const totalCount = reports.length;
            const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
            const currentPage = Math.min(page, totalPages);
            const from = (currentPage - 1) * pageSize + 1;
            const to = Math.min(currentPage * pageSize, totalCount);

            return (
              <div className="card">
                <div className="tfoot" style={{ borderTop: 'none' }}>
                  <span>
                    {isEng
                      ? `${from}–${to} of ${totalCount.toLocaleString('en-US')}`
                      : `${from}–${to} trên ${totalCount.toLocaleString('vi-VN')}`}
                  </span>
                  <div className="pg">
                    <button
                      type="button"
                      className="btn sm"
                      disabled={currentPage <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      aria-label={isEng ? 'Previous' : 'Trang trước'}
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <span>
                      {isEng ? `Page ${currentPage} of ${totalPages}` : `Trang ${currentPage} / ${totalPages}`}
                    </span>
                    <button
                      type="button"
                      className="btn sm"
                      disabled={currentPage >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      aria-label={isEng ? 'Next' : 'Trang sau'}
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}
