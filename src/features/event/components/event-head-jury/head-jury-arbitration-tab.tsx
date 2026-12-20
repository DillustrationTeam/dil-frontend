'use client';

import React, { useEffect, useState } from 'react';
import type { ArbitrationCase, CombinedScoreItem, JuryProgressItem } from '../../types/jury.types';
import { useLanguage } from '@/context/language-context';
import { AdminDrawer, SearchIcon, StatusBadge } from '@/features/admin/components/shared';
import { ComplianceArbitrationForm } from './arbitration/compliance-arbitration-form';
import { ScoreArbitrationForm } from './arbitration/score-arbitration-form';
import {
  getDisputeCategoryLabel,
  getDisputeSource,
  getDisputeSourceLabel,
  isScoreRelatedDispute,
} from '../../utils/dispute-source';

interface HeadJuryArbitrationTabProps {
  arbitrationCasesState: ArbitrationCase[];
  arbitrationCasesList: ArbitrationCase[];
  filteredArbitrationCases: ArbitrationCase[];
  selectedArbitrationCase: ArbitrationCase | null;
  setSelectedArbitrationId: (id: string | null) => void;
  combinedScores?: CombinedScoreItem[];
  juryProgressList?: JuryProgressItem[];
  maxTotalScore?: number;
  arbitrationSearch: string;
  setArbitrationSearch: (s: string) => void;
  arbitrationStatusFilter: 'all' | 'pending' | 'resolved';
  setArbitrationStatusFilter: (val: 'all' | 'pending' | 'resolved') => void;
  arbitrationDecision: string;
  setArbitrationDecision: (d: string) => void;
  arbitrationNotes: string;
  setArbitrationNotes: (n: string) => void;
  tieBreakerWinnerId: string;
  setTieBreakerWinnerId: (id: string) => void;
  handleConfirmArbitration: () => void;
}

export function HeadJuryArbitrationTab({
  arbitrationCasesState,
  arbitrationCasesList,
  filteredArbitrationCases,
  selectedArbitrationCase,
  setSelectedArbitrationId,
  combinedScores = [],
  juryProgressList = [],
  maxTotalScore = 100,
  arbitrationSearch,
  setArbitrationSearch,
  arbitrationStatusFilter,
  setArbitrationStatusFilter,
  arbitrationDecision,
  setArbitrationDecision,
  arbitrationNotes,
  setArbitrationNotes,
  tieBreakerWinnerId,
  setTieBreakerWinnerId,
  handleConfirmArbitration,
}: HeadJuryArbitrationTabProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const currentCases = arbitrationCasesState.length > 0 ? arbitrationCasesState : arbitrationCasesList;
  const pendingCount = currentCases.filter(
    (c) => c.status.toLowerCase() !== 'resolved' && c.status.toLowerCase() !== 'rejected'
  ).length;
  const resolvedCount = currentCases.length - pendingCount;
  const progressPct = currentCases.length > 0 ? Math.round((resolvedCount / currentCases.length) * 100) : 0;

  // Extract the primitive fields of the selected case so the effect below can depend on
  // stable values instead of the object identity (the parent re-creates it on each render).
  const selectedCaseId = selectedArbitrationCase?.id;
  const selectedCaseDecision = selectedArbitrationCase?.decision;

  // Distinguish user-raised disputes from platform auto-generated score variance cases.
  // Only score-related disputes use the score arbitration workflow; every other user
  // category (including "Other") is handled by the compliance workflow.
  const isScoreRelated = isScoreRelatedDispute({
    id: selectedArbitrationCase?.id,
    submissionId: selectedArbitrationCase?.submissionId,
    category: selectedArbitrationCase?.category,
    notes: selectedArbitrationCase?.notes,
    source: selectedArbitrationCase?.source,
  });
  const selectedCaseSource = getDisputeSource({
    id: selectedArbitrationCase?.id,
    submissionId: selectedArbitrationCase?.submissionId,
    category: selectedArbitrationCase?.category,
    notes: selectedArbitrationCase?.notes,
    source: selectedArbitrationCase?.source,
  });

  useEffect(() => {
    if (!selectedCaseId) return;
    const savedDecision = selectedCaseDecision;
    if (savedDecision) {
      if (savedDecision === 'Dismiss' || savedDecision === 'Reject') {
        setArbitrationDecision(isScoreRelated ? 'Maintain Current Median Score' : 'Dismiss');
        return;
      }
      if (savedDecision === 'Disqualify') {
        setArbitrationDecision('Disqualify');
        return;
      }
      if (savedDecision === 'RequestReEvaluation' || savedDecision === 'Re-evaluation') {
        setArbitrationDecision('Request Panel Re-evaluation');
        return;
      }
      if (savedDecision === 'Other') {
        setArbitrationDecision('Cast Head Jury Tie-Breaker');
        return;
      }
    }
    // Fallback: align the current decision with the dispute origin / category.
    if (!isScoreRelated) {
      if (
        arbitrationDecision !== 'Disqualify' &&
        arbitrationDecision !== 'Dismiss' &&
        arbitrationDecision !== 'Request Panel Re-evaluation'
      ) {
        setArbitrationDecision('Disqualify');
      }
    } else {
      if (
        arbitrationDecision === 'Disqualify' ||
        arbitrationDecision === 'Dismiss'
      ) {
        setArbitrationDecision('Maintain Current Median Score');
      }
    }
  }, [selectedCaseId, selectedCaseDecision, isScoreRelated, arbitrationDecision, setArbitrationDecision]);

  const handleInspectCase = (caseId: string) => {
    setSelectedArbitrationId(caseId);
    setIsDrawerOpen(true);
  };

  const selectedClosed =
    selectedArbitrationCase != null &&
    (selectedArbitrationCase.status.toLowerCase() === 'resolved' ||
      selectedArbitrationCase.status.toLowerCase() === 'rejected');
  const selectedDismissed = selectedArbitrationCase?.status.toLowerCase() === 'rejected';

  const getPriorityMeta = (c: ArbitrationCase) => {
    const raw =
      c.priority ||
      (c.deviationPercent > 25 ||
      c.category === 'AiArt' ||
      c.category === 'Copyright' ||
      c.category === 'VoteFraud'
        ? 'High'
        : c.category === 'RuleViolation' || c.category === 'ScoreAppeal'
          ? 'Medium'
          : 'Low');
    const normalized = raw.toLowerCase();
    if (normalized === 'high') {
      return { tone: 'r' as const, label: isVie ? 'Cao' : 'High' };
    }
    if (normalized === 'medium') {
      return { tone: 'o' as const, label: isVie ? 'Trung bình' : 'Medium' };
    }
    return { tone: 'n' as const, label: isVie ? 'Thấp' : 'Low' };
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="m-0 text-xl font-semibold" style={{ color: 'var(--ink)' }}>
          {isVie ? 'Các bài dự thi cần Tái thẩm định' : 'Submissions Requiring Arbitration'}
        </h2>
        <StatusBadge
          tone={pendingCount > 0 ? 'o' : 'g'}
          label={
            <>
              {pendingCount} / {currentCases.length}{' '}
              {isVie ? 'Tranh chấp chờ giải quyết' : 'Disputes Pending'}
            </>
          }
        />
      </div>

      {/* Resolution Progress Bar */}
      <div className="card panel space-y-2" style={{ padding: '14px 18px' }}>
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold" style={{ color: 'var(--ink)' }}>
            {isVie ? 'Tiến độ xử lý tranh chấp' : 'Dispute Resolution Progress'}
          </span>
          <span className="font-mono" style={{ color: 'var(--muted)' }}>
            {resolvedCount} / {currentCases.length} ·{' '}
            <strong style={{ color: 'var(--accent)' }}>{progressPct}%</strong>
          </span>
        </div>
        <div className="w-full h-2 rounded-full overflow-hidden" style={{ background: 'var(--line-soft)' }}>
          <div
            className="h-full rounded-full transition-all"
            style={{ width: `${progressPct}%`, background: 'var(--accent)' }}
          />
        </div>
      </div>

      {/* Full-Width Arbitration Cases Table (matching Admin Disputes Queue) */}
      <section className="card tcard">
        <div className="thead">
          <div className="r">
            <h2>
              {isVie ? 'Danh sách tái thẩm định' : 'Arbitration Queue'}
              <span>
                {filteredArbitrationCases.length} {isVie ? 'kết quả' : 'results'}
              </span>
            </h2>
            <div className="tools">
              <label className="search" style={{ width: 250 }}>
                <SearchIcon />
                <input
                  type="search"
                  value={arbitrationSearch}
                  onChange={(e) => setArbitrationSearch(e.target.value)}
                  placeholder={isVie ? 'Tìm mã hoặc tiêu đề bài thi…' : 'Search entry code or title…'}
                  aria-label={isVie ? 'Tìm kiếm hồ sơ tái thẩm định' : 'Search arbitration cases'}
                />
              </label>
            </div>
          </div>

          <div className="tabs" role="tablist">
            {(
              [
                ['all', isVie ? 'Tất cả' : 'All', currentCases.length],
                ['pending', isVie ? 'Chờ xử lý' : 'Pending', pendingCount],
                ['resolved', isVie ? 'Đã giải quyết' : 'Resolved', resolvedCount],
              ] as const
            ).map(([key, label, count]) => (
              <button
                key={key}
                type="button"
                role="tab"
                className={arbitrationStatusFilter === key ? 'on' : undefined}
                onClick={() => setArbitrationStatusFilter(key)}
              >
                {label}
                <span>{count}</span>
              </button>
            ))}
          </div>
        </div>

        {filteredArbitrationCases.length === 0 ? (
          <div className="empty" style={{ borderTop: '1px solid var(--line)' }}>
            <b>{isVie ? 'Không có trường hợp tái thẩm định nào' : 'No arbitration cases'}</b>
            {isVie
              ? 'Không có trường hợp tái thẩm định nào phù hợp bộ lọc hiện tại.'
              : 'No arbitration cases match the current filter criteria.'}
          </div>
        ) : (
          <div className="tscroll">
            <table>
              <thead>
                <tr>
                  <th>{isVie ? 'ID (Mã bài thi)' : 'ID (Submission ID)'}</th>
                  <th>{isVie ? 'Tiêu đề bài thi' : 'Submission Title'}</th>
                  <th>{isVie ? 'Độ ưu tiên' : 'Priority'}</th>
                  <th>{isVie ? 'Danh mục' : 'Categories'}</th>
                </tr>
              </thead>
              <tbody>
                {filteredArbitrationCases.map((c) => {
                  const isActive = isDrawerOpen && selectedArbitrationCase?.id === c.id;
                  const caseSource = getDisputeSource({
                    id: c.id,
                    submissionId: c.submissionId,
                    category: c.category,
                    notes: c.notes,
                    source: c.source,
                  });
                  const priorityMeta = getPriorityMeta(c);

                  return (
                    <tr
                      key={c.id}
                      onClick={() => handleInspectCase(c.id)}
                      style={{
                        cursor: 'pointer',
                        ...(isActive ? { background: 'var(--accent-soft)' } : {}),
                      }}
                    >
                      <td>
                        <div className="font-mono" style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--ink)' }}>
                          {c.code || c.submissionId}
                        </div>
                        {c.submissionId && (
                          <div className="font-mono" style={{ fontSize: 11, color: 'var(--muted)' }}>
                            {c.submissionId.slice(0, 8).toUpperCase()}
                          </div>
                        )}
                      </td>
                      <td>
                        <div style={{ fontWeight: 600, color: 'var(--ink)' }}>{c.title}</div>
                      </td>
                      <td>
                        <StatusBadge tone={priorityMeta.tone} label={priorityMeta.label} />
                      </td>
                      <td>
                        <div style={{ fontWeight: 500, color: 'var(--ink)', marginBottom: 4 }}>
                          {getDisputeCategoryLabel(c.category, isVie)}
                        </div>
                        <StatusBadge
                          tone={caseSource === 'system' ? 'o' : 'b'}
                          label={getDisputeSourceLabel(caseSource, isVie)}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Right-Side Inspection & Arbitration Ruling Subpanel (matching AdminDrawer) */}
      <AdminDrawer
        open={isDrawerOpen && Boolean(selectedArbitrationCase)}
        onClose={() => setIsDrawerOpen(false)}
        title={selectedArbitrationCase?.title || (isVie ? 'Chi tiết tái thẩm định' : 'Arbitration Details')}
        subtitle={
          selectedArbitrationCase
            ? `${selectedArbitrationCase.code} · ${getDisputeCategoryLabel(selectedArbitrationCase.category, isVie)}`
            : undefined
        }
        badge={
          selectedArbitrationCase ? (
            <StatusBadge
              tone={selectedClosed ? (selectedDismissed ? 'n' : 'g') : 'o'}
              label={
                selectedClosed
                  ? selectedDismissed
                    ? isVie
                      ? 'Đã bác bỏ'
                      : 'Dismissed'
                    : isVie
                      ? 'Đã giải quyết'
                      : 'Resolved'
                  : isVie
                    ? 'Chờ xử lý'
                    : 'Pending'
              }
            />
          ) : undefined
        }
        wide
        closeLabel={isVie ? 'Đóng' : 'Close'}
      >
        {selectedArbitrationCase && (
          <div className="space-y-5">
            {/* Case Summary */}
            <div className="box soft space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge
                  tone="n"
                  label={getDisputeCategoryLabel(selectedArbitrationCase.category, isVie)}
                />
                <StatusBadge
                  tone={selectedCaseSource === 'system' ? 'o' : 'b'}
                  label={getDisputeSourceLabel(selectedCaseSource, isVie)}
                />
              </div>
              {selectedArbitrationCase.notes && (
                <p className="m-0 text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
                  {selectedArbitrationCase.notes}
                </p>
              )}
            </div>

            {/* Select Resolution Action Form */}
            <div className={`space-y-3 ${selectedClosed ? 'opacity-75 pointer-events-none select-none' : ''}`}>
              <label className="flabel block">
                {isVie ? 'Chọn hành động tái thẩm định:' : 'Select Arbitration Action:'}
              </label>

              {isScoreRelated ? (
                <ScoreArbitrationForm
                  decision={arbitrationDecision}
                  onDecisionChange={setArbitrationDecision}
                  selectedCase={selectedArbitrationCase}
                  combinedScores={combinedScores}
                  juryProgressList={juryProgressList}
                  maxTotalScore={maxTotalScore}
                  tieBreakerWinnerId={tieBreakerWinnerId}
                  onTieBreakerWinnerChange={setTieBreakerWinnerId}
                />
              ) : (
                <ComplianceArbitrationForm
                  decision={arbitrationDecision}
                  onDecisionChange={setArbitrationDecision}
                />
              )}
            </div>

            <div className="field">
              <label>
                {isVie ? 'Ghi chú lý do kiểm toán của Trưởng ban GK:' : 'Head Jury Audit Rationale Notes:'}
              </label>
              <textarea
                value={arbitrationNotes}
                onChange={(e) => setArbitrationNotes(e.target.value)}
                disabled={selectedClosed}
                placeholder={
                  isVie
                    ? 'Nêu rõ căn cứ và lý do quyết định kiểm toán…'
                    : 'Provide formal audit rationale for this decision…'
                }
                className="inp"
                rows={3}
              />
            </div>

            <button
              type="button"
              onClick={handleConfirmArbitration}
              disabled={selectedClosed}
              className="btn primary block"
              style={{ height: 42, justifyContent: 'center' }}
            >
              {selectedClosed
                ? isVie
                  ? 'Đã xác nhận Quyết định Tái thẩm định'
                  : 'Arbitration Decision Confirmed'
                : isVie
                  ? 'Xác nhận Quyết định Tái thẩm định'
                  : 'Confirm Arbitration Decision'}
            </button>

            <div className="box soft text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
              {isVie
                ? 'Tất cả các hành động tái thẩm định được ghi nhận vĩnh viễn vào nhật ký kiểm toán. Trưởng ban GK không thể trực tiếp ghi đè điểm số thô của từng giám khảo.'
                : 'All arbitration actions are permanently logged in the audit trail. Head Jury cannot directly override raw individual jury scores.'}
            </div>
          </div>
        )}
      </AdminDrawer>
    </section>
  );
}
