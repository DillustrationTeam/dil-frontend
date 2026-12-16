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
import { StatCards } from '@/features/admin/components/shared/stat-cards';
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

function ApplicantAvatar({ name, avatarUrl }: { name: string; avatarUrl?: string | null }) {
  const [imgError, setImgError] = useState(false);
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

  return (
    <span className="av" style={{ background: 'var(--accent)', overflow: 'hidden' }}>
      {avatarUrl && !imgError ? (
        <Image
          src={avatarUrl}
          alt={name}
          width={30}
          height={30}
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
      toast.success('Đã cập nhật kết quả duyệt đơn.');
      resetSelection();
      setReloadKey((key) => key + 1);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to review application.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleApprove = () => submitReview(ApplicationStatusValue.Approved);

  const handleConfirmNote = () => {
    if (!reviewNote.trim()) {
      toast.error('Vui lòng nhập lý do trước khi xác nhận.');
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
      label: isVie ? 'Ứng viên' : 'Applicant',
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
      key: 'style',
      label: isVie ? 'Phong cách' : 'Style',
      render: (app) => app.primaryStyle ?? (isVie ? 'Chưa ghi phong cách' : 'No style specified'),
    },
    {
      key: 'submittedAt',
      label: isVie ? 'Ngày gửi' : 'Submitted',
      render: (app) => <span className="muted">{formatUniformDate(app.submittedAt)}</span>,
    },
    {
      key: 'status',
      label: isVie ? 'Trạng thái' : 'Status',
      render: (app) => <StatusBadge label={getStatusLabel(app.status, isVie)} tone={statusTone[app.status]} />,
    },
  ];

  return (
    <div className="wrap">
      <div className="pagehead">
        <div>
          <h1>{isVie ? 'Kiểm duyệt & Xác minh Hồ sơ Họa sĩ' : 'Creator Verification & Application Queue'}</h1>
        </div>
      </div>

      {meta ? (
        <StatCards
          items={[
            {
              label: isVie ? 'Hồ sơ chờ duyệt' : 'Applicants pending',
              value: meta.pendingCount,
            },
          ]}
        />
      ) : null}

      <AdminDataTable<CreatorApplicationDto>
        title={isVie ? 'Đơn đăng ký Creator' : 'Creator applications'}
        rows={filteredApplications}
        rowKey={(app) => app.id}
        columns={columns}
        totalCount={meta?.totalCount ?? filteredApplications.length}
        tabs={tabs.map((tab) => ({ key: tab.key, label: tab.label }))}
        activeTab={statusFilter}
        onTabChange={(key) => {
          setStatusFilter(key as ApplicationStatusName | 'All');
          setPage(1);
          resetSelection();
        }}
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder={isVie ? 'Tìm theo tên ứng viên...' : 'Search by applicant name...'}
        onRowClick={(app) => handleSelect(app.id)}
        page={Math.max(0, (meta?.page ?? page) - 1)}
        pageSize={10}
        onPageChange={(p) => setPage(p + 1)}
        loading={isLoading}
        emptyTitle={isVie ? 'Không có đơn nào ở trạng thái này' : 'No applications with this status'}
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
      >
        {selectedApplication ? (
          <>
            <div className="sec">
              <h4>{isVie ? 'Ảnh CCCD/CMND' : 'ID Proof Documents'}</h4>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setLightboxIndex(0)}
                  className="relative aspect-[16/10] overflow-hidden rounded-xl border border-[color:var(--line)] transition hover:opacity-90"
                >
                  <Image src={selectedApplication.idProofUrl} alt={isVie ? 'Mặt trước CCCD' : 'ID Front'} fill unoptimized className="object-cover" />
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxIndex(1)}
                  className="relative aspect-[16/10] overflow-hidden rounded-xl border border-[color:var(--line)] transition hover:opacity-90"
                >
                  <Image src={selectedApplication.idProofBackUrl} alt={isVie ? 'Mặt sau CCCD' : 'ID Back'} fill unoptimized className="object-cover" />
                </button>
              </div>
            </div>

            {selectedApplication.portfolioLinks.some((link) => isPortfolioImageUrl(link)) && (
              <div className="sec">
                <h4>{isVie ? 'Sản phẩm mẫu (ảnh upload)' : 'Sample Artworks'}</h4>
                <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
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
              <h4>{isVie ? 'Liên kết hồ sơ tác phẩm (Behance/ArtStation...)' : 'Portfolio Links'}</h4>
              {selectedApplication.portfolioLinks.some((link) => !isPortfolioImageUrl(link)) ? (
                <ul className="space-y-1 text-xs">
                  {selectedApplication.portfolioLinks
                    .filter((link) => !isPortfolioImageUrl(link))
                    .map((link) => (
                      <li key={link}>
                        <a href={link} target="_blank" rel="noreferrer" style={{ color: 'var(--accent)' }} className="hover:underline break-all">
                          {link}
                        </a>
                      </li>
                    ))}
                </ul>
              ) : (
                <EmptyFieldNote />
              )}
            </div>

            <div className="sec">
              <h4>{isVie ? 'Video Speedpaint minh chứng' : 'Speedpaint proof'}</h4>
              {selectedApplication.speedpaintVideoUrls && selectedApplication.speedpaintVideoUrls.length > 0 ? (
                <ul className="space-y-1 text-xs">
                  {selectedApplication.speedpaintVideoUrls.map((link) => (
                    <li key={link}>
                      <a href={link} target="_blank" rel="noreferrer" style={{ color: 'var(--accent)' }} className="hover:underline break-all">
                        {link}
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyFieldNote />
              )}
            </div>

            {selectedApplication.socialLinks && selectedApplication.socialLinks.length > 0 && (
              <div className="sec">
                <h4>{isVie ? 'Mạng xã hội' : 'Social links'}</h4>
                <ul className="space-y-1 text-xs">
                  {selectedApplication.socialLinks.map((link) => (
                    <li key={link}>
                      <a href={link} target="_blank" rel="noreferrer" style={{ color: 'var(--accent)' }} className="hover:underline break-all">
                        {link}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}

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

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 14 }}>
                  {!pendingAction ? (
                    <>
                      <button type="button" className="btn primary" onClick={handleApprove} disabled={isSubmitting}>
                        {isVie ? '✓ Phê duyệt & Cấp quyền Họa sĩ' : '✓ Approve & Grant Creator Role'}
                      </button>
                      <button type="button" className="btn" onClick={() => setPendingAction('more-proof')} disabled={isSubmitting}>
                        {isVie ? 'Yêu cầu thêm minh chứng' : 'Request Additional Proof'}
                      </button>
                      <button type="button" className="btn danger" onClick={() => setPendingAction('reject')} disabled={isSubmitting}>
                        {isVie ? 'Từ chối' : 'Reject'}
                      </button>
                    </>
                  ) : (
                    <>
                      <button type="button" className="btn primary" onClick={handleConfirmNote} disabled={isSubmitting}>
                        {isSubmitting ? (isVie ? 'Đang gửi...' : 'Submitting...') : isVie ? 'Xác nhận' : 'Confirm'}
                      </button>
                      <button
                        type="button"
                        className="btn"
                        onClick={() => {
                          setPendingAction(null);
                          setReviewNote('');
                        }}
                      >
                        {isVie ? 'Huỷ' : 'Cancel'}
                      </button>
                    </>
                  )}
                </div>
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
