'use client';

import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import toast from 'react-hot-toast';
import { creatorApplicationReviewService } from '@/features/admin/services/creator-application-review.service';
import { isPortfolioImageUrl } from '@/lib/portfolio-link';
import { EmptyFieldNote } from '@/components/empty-field-note';
import { ImageLightbox, LightboxImage } from '@/components/image-lightbox';
import {
  ApplicationStatusName,
  ApplicationStatusValue,
  CreatorApplicationDto,
  ListApplicationsMeta,
} from '@/features/admin/types/creator-application-review.types';
import { useLanguage } from '@/context/language-context';
import { formatUniformDate, formatUniformDateTime } from '@/lib/date-utils';
import { AdminDataTable, AdminTableColumn } from '@/features/admin/components/shared/admin-data-table';
import { AdminDrawer } from '@/features/admin/components/shared/admin-drawer';
import { StatusBadge, StatusTone } from '@/features/admin/components/shared/status-badge';

const statusTone: Record<ApplicationStatusName, StatusTone> = {
  Pending: 'n',
  Approved: 'g',
  Rejected: 'r',
  AdditionalProofRequested: 'o',
};

const getStatusLabel = (status: ApplicationStatusName, isVie: boolean) => {
  switch (status) {
    case 'Pending':
      return isVie ? 'Chờ duyệt' : 'Pending';
    case 'AdditionalProofRequested':
      return isVie ? 'Cần bổ sung' : 'Additional Proof';
    case 'Approved':
      return isVie ? 'Đã duyệt' : 'Approved';
    case 'Rejected':
      return isVie ? 'Đã từ chối' : 'Rejected';
    default:
      return status;
  }
};

const API_ORIGIN = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1\/?$/, '');
function resolveMediaUrl(url?: string | null): string | null {
  if (!url) return null;
  if (/^https?:\/\//i.test(url) || url.startsWith('data:')) return url;
  return `${API_ORIGIN}${url.startsWith('/') ? '' : '/'}${url}`;
}

function ApplicantAvatar({ name, avatarUrl, size = 32 }: { name: string; avatarUrl?: string | null; size?: number }) {
  const [imgError, setImgError] = useState(false);
  const src = imgError ? null : resolveMediaUrl(avatarUrl);
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

  return (
    <span
      className="av"
      style={{
        width: size,
        height: size,
        background: 'var(--accent)',
        overflow: 'hidden',
        padding: 0,
        fontSize: Math.max(11, Math.round(size * 0.36)),
      }}
    >
      {src ? (
        <Image
          src={src}
          alt={name}
          width={size}
          height={size}
          className="h-full w-full object-cover"
          unoptimized
          onError={() => setImgError(true)}
        />
      ) : (
        initials || '?'
      )}
    </span>
  );
}

function IdProofTile({
  url,
  label,
  onPreview,
}: {
  url?: string | null;
  label: string;
  onPreview: () => void;
}) {
  const [imgError, setImgError] = useState(false);
  const src = imgError ? null : resolveMediaUrl(url);

  if (!src) {
    return (
      <div
        style={{
          aspectRatio: '16/10',
          borderRadius: 12,
          background: 'repeating-linear-gradient(135deg, #F2F4F7 0 10px, #EAECF0 10px 20px)',
          display: 'grid',
          placeItems: 'center',
          color: '#98A2B3',
          fontSize: 13,
          fontWeight: 600,
          textAlign: 'center',
          padding: 12,
        }}
      >
        {label}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onPreview}
      className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-[color:var(--line)] transition hover:opacity-90"
    >
      <Image
        src={src}
        alt={label}
        fill
        unoptimized
        className="object-cover"
        onError={() => setImgError(true)}
      />
    </button>
  );
}

type PendingAction = 'reject' | 'more-proof' | null;

export function CreatorApplicationReviewPanel() {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  const tabs: Array<{ key: ApplicationStatusName | 'All'; label: string }> = [
    { key: 'Pending', label: isVie ? 'Chờ duyệt' : 'Pending' },
    { key: 'AdditionalProofRequested', label: isVie ? 'Cần thêm minh chứng' : 'Additional Proof' },
    { key: 'Approved', label: isVie ? 'Đã duyệt' : 'Approved' },
    { key: 'Rejected', label: isVie ? 'Đã từ chối' : 'Rejected' },
    { key: 'All', label: isVie ? 'Tất cả' : 'All' },
  ];

  const [statusFilter, setStatusFilter] = useState<ApplicationStatusName | 'All'>('Pending');
  const [applications, setApplications] = useState<CreatorApplicationDto[]>([]);
  const [meta, setMeta] = useState<ListApplicationsMeta | null>(null);
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [grantBadge, setGrantBadge] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [tabCounts, setTabCounts] = useState<Partial<Record<ApplicationStatusName | 'All', number>>>({});

  const filteredApplications = useMemo(() => {
    if (!searchQuery.trim()) return applications;
    const q = searchQuery.toLowerCase().trim();
    return applications.filter(
      (app) =>
        app.applicantName.toLowerCase().includes(q) ||
        app.applicantEmail.toLowerCase().includes(q) ||
        (app.applicantUsername && app.applicantUsername.toLowerCase().includes(q)) ||
        (app.primaryStyle && app.primaryStyle.toLowerCase().includes(q))
    );
  }, [applications, searchQuery]);

  const selectedApplication = useMemo(
    () => applications.find((application) => application.id === selectedId) ?? null,
    [applications, selectedId]
  );

  // Gộp tất cả ảnh của đơn (CCCD trước/sau + sản phẩm mẫu upload) thành 1 gallery để
  // moderator bấm xem phóng to và dùng mũi tên duyệt qua hết ảnh của đơn đó.
  const galleryImages = useMemo<LightboxImage[]>(() => {
    if (!selectedApplication) return [];
    return [
      { src: selectedApplication.idProofUrl, alt: 'Mặt trước CCCD' },
      { src: selectedApplication.idProofBackUrl, alt: 'Mặt sau CCCD' },
      ...selectedApplication.portfolioLinks
        .filter((link) => isPortfolioImageUrl(link))
        .map((link) => ({ src: link, alt: 'Portfolio sample' })),
    ];
  }, [selectedApplication]);

  useEffect(() => {
    let ignore = false;
    const keys: Array<ApplicationStatusName | 'All'> = [
      'Pending',
      'AdditionalProofRequested',
      'Approved',
      'Rejected',
      'All',
    ];
    Promise.all(
      keys.map((key) =>
        creatorApplicationReviewService
          .listApplications(key, 1, 1)
          .then((res) => [key, res.meta.totalCount] as const)
          .catch(() => [key, undefined] as const),
      ),
    ).then((entries) => {
      if (ignore) return;
      const next: Partial<Record<ApplicationStatusName | 'All', number>> = {};
      for (const [key, count] of entries) {
        if (count !== undefined) next[key] = count;
      }
      setTabCounts(next);
    });
    return () => {
      ignore = true;
    };
  }, [reloadKey]);

  useEffect(() => {
    const loadApplications = async () => {
      setIsLoading(true);
      try {
        const result = await creatorApplicationReviewService.listApplications(statusFilter, page, 10);
        setApplications(result.items);
        setMeta(result.meta);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Failed to load applications.');
      } finally {
        setIsLoading(false);
      }
    };

    loadApplications();
  }, [statusFilter, page, reloadKey]);

  const resetSelection = () => {
    setSelectedId(null);
    setReviewNote('');
    setPendingAction(null);
    setGrantBadge(true);
    setLightboxIndex(null);
  };

  const handleSelect = (id: string) => {
    setSelectedId(id);
    setReviewNote('');
    setPendingAction(null);
    setGrantBadge(true);
    setLightboxIndex(null);
  };

  const submitReview = async (status: number, note?: string) => {
    if (!selectedApplication) return;
    setIsSubmitting(true);
    try {
      await creatorApplicationReviewService.reviewApplication(selectedApplication.id, {
        status,
        reviewNote: note,
        grantAiVerifiedBadge: grantBadge,
      });
      toast.success(isVie ? 'Đã cập nhật kết quả duyệt đơn.' : 'Application review updated.');
      resetSelection();
      setReloadKey((key) => key + 1);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : isVie ? 'Không thể duyệt đơn.' : 'Failed to review application.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleApprove = () => submitReview(ApplicationStatusValue.Approved);

  const handleConfirmNote = () => {
    if (!reviewNote.trim()) {
      toast.error(isVie ? 'Vui lòng nhập lý do trước khi xác nhận.' : 'Please enter a reason before confirming.');
      return;
    }
    if (pendingAction === 'reject') {
      submitReview(ApplicationStatusValue.Rejected, reviewNote.trim());
    } else if (pendingAction === 'more-proof') {
      submitReview(ApplicationStatusValue.AdditionalProofRequested, reviewNote.trim());
    }
  };

  const canReview =
    selectedApplication?.status === 'Pending' || selectedApplication?.status === 'AdditionalProofRequested';

  const columns: AdminTableColumn<CreatorApplicationDto>[] = [
    {
      key: 'applicant',
      label: isVie ? 'Người nộp' : 'Applicant',
      render: (app) => (
        <div className="who">
          <ApplicantAvatar name={app.applicantName} avatarUrl={app.applicantAvatarUrl} />
          <span>
            <b>{app.applicantName}</b>
            <small>{app.applicantEmail}</small>
          </span>
        </div>
      ),
    },
    {
      key: 'submittedAt',
      label: isVie ? 'Ngày nộp' : 'Submitted',
      render: (app) => <span className="muted">{formatUniformDateTime(app.submittedAt)}</span>,
    },
    {
      key: 'style',
      label: isVie ? 'Thể loại' : 'Style',
      render: (app) => (
        <span className="tag">{app.primaryStyle || (isVie ? 'Chưa ghi phong cách' : 'No style specified')}</span>
      ),
    },
    {
      key: 'samples',
      label: isVie ? 'Tác phẩm mẫu' : 'Samples',
      numeric: true,
      render: (app) => <span>{app.portfolioLinks.length}</span>,
    },
    {
      key: 'idVerify',
      label: isVie ? 'Xác minh CCCD' : 'ID Verification',
      render: (app) => (
        <StatusBadge
          label={app.isNationalIdVerified ? (isVie ? 'Đã duyệt' : 'Verified') : isVie ? 'Chờ duyệt' : 'Pending'}
          tone={app.isNationalIdVerified ? 'g' : 'r'}
        />
      ),
    },
    {
      key: 'status',
      label: isVie ? 'Trạng thái' : 'Status',
      render: (app) => <StatusBadge label={getStatusLabel(app.status, isVie)} tone={statusTone[app.status]} />,
    },
  ];

  return (
    <div className="wrap">
      <div className="head">
        <div>
          <h1>{isVie ? 'Đơn đăng ký Creator' : 'Creator Applications'}</h1>
        </div>
      </div>

      <AdminDataTable<CreatorApplicationDto>
        title={isVie ? 'Đơn đăng ký Creator' : 'Creator applications'}
        rows={filteredApplications}
        rowKey={(app) => app.id}
        columns={columns}
        totalCount={meta?.totalCount ?? filteredApplications.length}
        tabs={tabs.map((tab) => ({ key: tab.key, label: tab.label, count: tabCounts[tab.key] }))}
        activeTab={statusFilter}
        onTabChange={(key) => {
          setStatusFilter(key as ApplicationStatusName | 'All');
          setPage(1);
          resetSelection();
        }}
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder={isVie ? 'Tên, handle, thể loại' : 'Name, handle, style'}
        onRowClick={(app) => handleSelect(app.id)}
        page={Math.max(0, (meta?.page ?? page) - 1)}
        pageSize={10}
        onPageChange={(p) => setPage(p + 1)}
        loading={isLoading}
        emptyTitle={isVie ? 'Không có đơn nào ở trạng thái này' : 'No applications with this status'}
        emptyHint={isVie ? 'Thử chuyển tab trạng thái hoặc xoá từ khoá tìm kiếm.' : 'Try switching tabs or clearing your search.'}
        labels={
          isVie
            ? undefined
            : {
                results: 'results',
                noResults: '0 results',
                selectedPrefix: 'Selected',
                clearSelection: 'Clear',
                loading: 'Loading…',
                prevPage: 'Previous page',
                nextPage: 'Next page',
                selectAll: 'Select all',
                selectRow: 'Select row',
                range: (from, to, total) => `${from}–${to} of ${total.toLocaleString('en-US')}`,
                page: (p, totalPages) => `Page ${p} of ${totalPages}`,
              }
        }
      />

      <AdminDrawer
        open={!!selectedApplication}
        onClose={resetSelection}
        wide
        title={selectedApplication?.applicantName ?? ''}
        subtitle={
          selectedApplication
            ? `${selectedApplication.applicantEmail} · ${selectedApplication.primaryStyle ?? (isVie ? 'Chưa ghi phong cách' : 'No style specified')}`
            : ''
        }
        badge={
          selectedApplication ? (
            <StatusBadge
              label={getStatusLabel(selectedApplication.status, isVie)}
              tone={statusTone[selectedApplication.status]}
            />
          ) : undefined
        }
        actions={
          selectedApplication && canReview
            ? pendingAction
              ? [
                  {
                    label: isVie ? 'Huỷ' : 'Cancel',
                    disabled: isSubmitting,
                    onClick: () => {
                      setPendingAction(null);
                      setReviewNote('');
                    },
                  },
                  {
                    label: isSubmitting ? (isVie ? 'Đang gửi...' : 'Submitting...') : isVie ? 'Xác nhận' : 'Confirm',
                    tone: pendingAction === 'reject' ? 'dangerfill' : 'primary',
                    disabled: isSubmitting,
                    onClick: handleConfirmNote,
                  },
                ]
              : [
                  {
                    label: isVie ? 'Từ chối' : 'Reject',
                    tone: 'danger',
                    disabled: isSubmitting,
                    onClick: () => setPendingAction('reject'),
                  },
                  {
                    label: isVie ? 'Yêu cầu thêm minh chứng' : 'Request Additional Proof',
                    disabled: isSubmitting,
                    onClick: () => setPendingAction('more-proof'),
                  },
                  {
                    label: isVie ? '✓ Phê duyệt & Cấp quyền Họa sĩ' : '✓ Approve & Grant Creator Role',
                    tone: 'primary',
                    disabled: isSubmitting,
                    onClick: handleApprove,
                  },
                ]
            : undefined
        }
      >
        {selectedApplication ? (
          <>
            <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginBottom: 16 }}>
              <ApplicantAvatar
                name={selectedApplication.applicantName}
                avatarUrl={selectedApplication.applicantAvatarUrl}
                size={48}
              />
              <div>
                <b style={{ fontSize: 15 }}>{selectedApplication.applicantName}</b>
                <div className="muted" style={{ fontSize: 13 }}>
                  @{selectedApplication.applicantUsername} · {selectedApplication.applicantEmail}
                </div>
              </div>
            </div>

            <div className="sec">
              <h4>{isVie ? 'Giấy tờ đã tải lên' : 'Uploaded ID Documents'}</h4>
              <div className="grid grid-cols-2 gap-3">
                <IdProofTile
                  key={`front-${selectedApplication.id}-${selectedApplication.idProofUrl}`}
                  url={selectedApplication.idProofUrl}
                  label={isVie ? 'CCCD · mặt trước' : 'National ID · Front'}
                  onPreview={() => setLightboxIndex(0)}
                />
                <IdProofTile
                  key={`back-${selectedApplication.id}-${selectedApplication.idProofBackUrl}`}
                  url={selectedApplication.idProofBackUrl}
                  label={isVie ? 'CCCD · mặt sau' : 'National ID · Back'}
                  onPreview={() => setLightboxIndex(1)}
                />
              </div>
            </div>

            <div className="sec">
              <h4>{isVie ? 'Thông tin khai báo' : 'Declared Information'}</h4>
              <dl className="kv">
                <dt>{isVie ? 'Họ và tên' : 'Full name'}</dt>
                <dd>{selectedApplication.applicantName}</dd>
                <dt>{isVie ? 'Tên tài khoản' : 'Username'}</dt>
                <dd>@{selectedApplication.applicantUsername}</dd>
                <dt>Email</dt>
                <dd>{selectedApplication.applicantEmail}</dd>
                <dt>{isVie ? 'Phong cách chính' : 'Primary style'}</dt>
                <dd>{selectedApplication.primaryStyle || (isVie ? 'Chưa ghi phong cách' : 'No style specified')}</dd>
                <dt>{isVie ? 'Xác minh CCCD' : 'National ID'}</dt>
                <dd>
                  {selectedApplication.isNationalIdVerified
                    ? isVie ? 'Đã xác minh' : 'Verified'
                    : isVie ? 'Chưa xác minh' : 'Unverified'}
                </dd>
                <dt>{isVie ? 'Ngày gửi' : 'Submitted at'}</dt>
                <dd>{formatUniformDateTime(selectedApplication.submittedAt)}</dd>
              </dl>
            </div>

            {selectedApplication.portfolioLinks.some((link) => isPortfolioImageUrl(link)) && (
              <div className="sec">
                <h4>
                  {isVie ? 'Tác phẩm mẫu' : 'Sample Artworks'} (
                  {selectedApplication.portfolioLinks.filter((link) => isPortfolioImageUrl(link)).length})
                </h4>
                <div className="grid grid-cols-4 gap-2">
                  {selectedApplication.portfolioLinks
                    .filter((link) => isPortfolioImageUrl(link))
                    .map((link, sampleIndex) => (
                      <button
                        key={link}
                        type="button"
                        onClick={() => setLightboxIndex(2 + sampleIndex)}
                        className="relative aspect-square overflow-hidden rounded-xl border border-[color:var(--line)] transition hover:opacity-90"
                      >
                        <Image src={link} alt="Portfolio sample" fill unoptimized className="object-cover" />
                      </button>
                    ))}
                </div>
              </div>
            )}

            <div className="sec">
              <h4>{isVie ? 'Liên kết & cam kết' : 'Links & Commitments'}</h4>
              <dl className="kv">
                <dt>{isVie ? 'Hồ sơ tác phẩm' : 'Portfolio links'}</dt>
                <dd>
                  {selectedApplication.portfolioLinks.some((link) => !isPortfolioImageUrl(link)) ? (
                    selectedApplication.portfolioLinks
                      .filter((link) => !isPortfolioImageUrl(link))
                      .map((link) => (
                        <div key={link}>
                          <a href={link} target="_blank" rel="noreferrer" style={{ color: 'var(--accent)' }} className="hover:underline break-all">
                            {link}
                          </a>
                        </div>
                      ))
                  ) : (
                    <EmptyFieldNote />
                  )}
                </dd>
                <dt>{isVie ? 'Mạng xã hội' : 'Social links'}</dt>
                <dd>
                  {selectedApplication.socialLinks && selectedApplication.socialLinks.length > 0 ? (
                    selectedApplication.socialLinks.map((link) => (
                      <div key={link}>
                        <a href={link} target="_blank" rel="noreferrer" style={{ color: 'var(--accent)' }} className="hover:underline break-all">
                          {link}
                        </a>
                      </div>
                    ))
                  ) : (
                    <EmptyFieldNote />
                  )}
                </dd>
                <dt>{isVie ? 'Video Speedpaint' : 'Speedpaint proof'}</dt>
                <dd>
                  {selectedApplication.speedpaintVideoUrls && selectedApplication.speedpaintVideoUrls.length > 0 ? (
                    selectedApplication.speedpaintVideoUrls.map((link) => (
                      <div key={link}>
                        <a href={link} target="_blank" rel="noreferrer" style={{ color: 'var(--accent)' }} className="hover:underline break-all">
                          {link}
                        </a>
                      </div>
                    ))
                  ) : (
                    <EmptyFieldNote />
                  )}
                </dd>
                <dt>{isVie ? 'Điều khoản Creator' : 'Creator terms'}</dt>
                <dd>{isVie ? 'Đã đồng ý' : 'Agreed'}</dd>
                <dt>{isVie ? 'Quy tắc AI' : 'AI policy'}</dt>
                <dd>{isVie ? 'Cam kết không bán tác phẩm AI không khai báo' : 'Committed to no undisclosed AI art'}</dd>
              </dl>
            </div>

            {!canReview && selectedApplication.reviewedByModName && (
              <div className="box soft">
                <p>
                  {isVie ? 'Đã duyệt bởi ' : 'Reviewed by '}
                  <b>{selectedApplication.reviewedByModName}</b>{' '}
                  {isVie ? 'lúc ' : 'at '}
                  {selectedApplication.reviewedAt && formatUniformDateTime(selectedApplication.reviewedAt)}
                </p>
                {selectedApplication.reviewNote && (
                  <p className="muted">
                    {isVie ? 'Ghi chú: ' : 'Note: '}
                    {selectedApplication.reviewNote}
                  </p>
                )}
              </div>
            )}

            {canReview && (
              <div className="sec">
                <label className="chk-row">
                  <input
                    type="checkbox"
                    className="cbx"
                    checked={grantBadge}
                    onChange={(event) => setGrantBadge(event.target.checked)}
                  />
                  {isVie ? 'Cấp huy hiệu xác thực vẽ tay (IsAiVerified) khi duyệt' : 'Grant AI-verified badge on approval'}
                </label>

                {pendingAction && (
                  <div className="field" style={{ marginTop: 12 }}>
                    <label>
                      {isVie
                        ? `Lý do ${pendingAction === 'reject' ? 'từ chối' : 'yêu cầu bổ sung'} (bắt buộc)`
                        : `Reason for ${pendingAction === 'reject' ? 'rejection' : 'additional proof'} (required)`}
                    </label>
                    <textarea
                      className="inp"
                      value={reviewNote}
                      onChange={(event) => setReviewNote(event.target.value)}
                      placeholder={isVie ? 'Nhập lý do...' : 'Enter reason...'}
                    />
                  </div>
                )}
              </div>
            )}
          </>
        ) : null}
      </AdminDrawer>

      {lightboxIndex !== null && galleryImages.length > 0 && (
        <ImageLightbox
          images={galleryImages}
          index={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
          onNavigate={setLightboxIndex}
        />
      )}
    </div>
  );
}
