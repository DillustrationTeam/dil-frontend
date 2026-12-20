'use client';

import React, { useMemo, useState } from 'react';
import { Scale, Lock, UserCheck, Award, Check } from 'lucide-react';
import { useLanguage } from '@/context/language-context';
import type { ArbitrationCase, CombinedScoreItem, JuryProgressItem } from '../../../types/jury.types';

interface ScoreArbitrationFormProps {
  decision: string;
  onDecisionChange: (d: string) => void;
  selectedCase: ArbitrationCase;
  combinedScores?: CombinedScoreItem[];
  juryProgressList?: JuryProgressItem[];
  maxTotalScore?: number;
  tieBreakerWinnerId: string;
  onTieBreakerWinnerChange: (id: string) => void;
}

export function ScoreArbitrationForm({
  decision,
  onDecisionChange,
  selectedCase,
  combinedScores = [],
  juryProgressList = [],
  maxTotalScore = 100,
  tieBreakerWinnerId,
  onTieBreakerWinnerChange,
}: ScoreArbitrationFormProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const [selectedOpponentId, setSelectedOpponentId] = useState<string>('');

  const currentCandidate: CombinedScoreItem = useMemo(() => {
    const found = combinedScores.find((c) => c.submissionId === selectedCase.submissionId);
    if (found) return found;
    return {
      rank: 0,
      submissionId: selectedCase.submissionId,
      title: selectedCase.title,
      code: selectedCase.code,
      category: selectedCase.category,
      artworkImageUrl: selectedCase.artworkImageUrl,
      juryScoreAvg: 0,
      headJuryScore: 0,
      deviationPercent: selectedCase.deviationPercent,
    };
  }, [combinedScores, selectedCase]);

  const otherCandidates = useMemo(() => {
    const primaryScore = currentCandidate.headJuryScore || currentCandidate.juryScoreAvg;
    return combinedScores
      .filter((c) => c.submissionId !== selectedCase.submissionId)
      .sort((a, b) => {
        const diffA = Math.abs((a.headJuryScore || a.juryScoreAvg) - primaryScore);
        const diffB = Math.abs((b.headJuryScore || b.juryScoreAvg) - primaryScore);
        return diffA - diffB;
      });
  }, [combinedScores, selectedCase.submissionId, currentCandidate]);

  const opponentCandidate = useMemo(() => {
    if (otherCandidates.length === 0) return null;
    if (selectedOpponentId) {
      const explicit = otherCandidates.find((c) => c.submissionId === selectedOpponentId);
      if (explicit) return explicit;
    }
    return otherCandidates[0];
  }, [otherCandidates, selectedOpponentId]);

  const primaryScore = currentCandidate.headJuryScore || currentCandidate.juryScoreAvg;
  const opponentScore = opponentCandidate
    ? (opponentCandidate.headJuryScore || opponentCandidate.juryScoreAvg)
    : 0;
  const scoreDiff = Math.abs(primaryScore - opponentScore);
  const isTied = opponentCandidate !== null && scoreDiff < 0.05;
  const effectiveMax = maxTotalScore > 0 ? maxTotalScore : 100;

  return (
    <div className="space-y-4">
      {/* 3 Action Buttons for Score Variance & Tie-Breaker */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => onDecisionChange('Maintain Current Median Score')}
          className={`p-3.5 rounded-xl border text-left transition-all flex flex-col justify-between cursor-pointer ${
            decision === 'Maintain Current Median Score'
              ? 'border-[#B24A26] bg-[#B24A26]/20 text-[#241F1A] shadow-lg shadow-[#B24A26]/10'
              : 'border-[#221E1A]/10 bg-[#FFFCF6] text-[#6E6459] hover:bg-[#F0E7D8] hover:border-[#221E1A]/20'
          }`}
        >
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 font-sora text-xs font-bold">
              <Scale className="w-4 h-4 text-[#2F6B63] shrink-0" />
              <span>{isVie ? 'Giữ điểm trung vị' : 'Maintain Median'}</span>
            </div>
            <p className="text-[11px] text-[#746A5F] leading-normal">
              {isVie
                ? 'Khóa điểm trung vị hiện tại. Loại trừ các điểm lệch bất thường.'
                : 'Lock current median score. Suppress outlier variance.'}
            </p>
          </div>
          <span
            className={`mt-2 text-[10px] font-bold ${
              decision === 'Maintain Current Median Score' ? 'text-[#2F6B63]' : 'text-[#746A5F]'
            }`}
          >
            {decision === 'Maintain Current Median Score'
              ? (isVie ? '✓ Đã chọn' : '✓ Selected')
              : (isVie ? 'Nhấp để chọn' : 'Click to select')}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onDecisionChange('Request Panel Re-evaluation')}
          className={`p-3.5 rounded-xl border text-left transition-all flex flex-col justify-between cursor-pointer ${
            decision === 'Request Panel Re-evaluation'
              ? 'border-[#8A6A1F]/30 bg-[#8A6A1F]/20 text-[#241F1A] shadow-lg shadow-[#8A6A1F]'
              : 'border-[#221E1A]/10 bg-[#FFFCF6] text-[#6E6459] hover:bg-[#F0E7D8] hover:border-[#221E1A]/20'
          }`}
        >
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 font-sora text-xs font-bold text-[#8A6A1F]">
              <UserCheck className="w-4 h-4 text-[#8A6A1F] shrink-0" />
              <span>{isVie ? 'Yêu cầu chấm lại' : 'Request Re-evaluation'}</span>
            </div>
            <p className="text-[11px] text-[#746A5F] leading-normal">
              {isVie
                ? 'Mở khóa bảng điểm cho các giám khảo cụ thể để đánh giá lại.'
                : 'Unlock scoresheet for specific jury members to re-review.'}
            </p>
          </div>
          <span
            className={`mt-2 text-[10px] font-bold ${
              decision === 'Request Panel Re-evaluation' ? 'text-[#8A6A1F]' : 'text-[#746A5F]'
            }`}
          >
            {decision === 'Request Panel Re-evaluation'
              ? (isVie ? '✓ Đã chọn' : '✓ Selected')
              : (isVie ? 'Nhấp để chọn' : 'Click to select')}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onDecisionChange('Cast Head Jury Tie-Breaker')}
          className={`p-3.5 rounded-xl border text-left transition-all flex flex-col justify-between cursor-pointer ${
            decision === 'Cast Head Jury Tie-Breaker'
              ? 'border-brand-periwinkle bg-brand-periwinkle/20 text-[#241F1A] shadow-lg shadow-brand-periwinkle/10'
              : 'border-[#221E1A]/10 bg-[#FFFCF6] text-[#6E6459] hover:bg-[#F0E7D8] hover:border-[#221E1A]/20'
          }`}
        >
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 font-sora text-xs font-bold text-brand-periwinkle">
              <Award className="w-4 h-4 text-brand-periwinkle shrink-0" />
              <span>{isVie ? 'Bỏ phiếu Tie-Breaker' : 'Tie-Breaker Vote'}</span>
            </div>
            <p className="text-[11px] text-[#746A5F] leading-normal">
              {isVie
                ? 'Bỏ phiếu quyết định của Trưởng ban GK đối với các bài đồng hạng.'
                : 'Cast decisive Head Jury vote for tied placements.'}
            </p>
          </div>
          <span
            className={`mt-2 text-[10px] font-bold ${
              decision === 'Cast Head Jury Tie-Breaker' ? 'text-brand-periwinkle' : 'text-[#746A5F]'
            }`}
          >
            {decision === 'Cast Head Jury Tie-Breaker'
              ? (isVie ? '✓ Đã chọn' : '✓ Selected')
              : (isVie ? 'Nhấp để chọn' : 'Click to select')}
          </span>
        </button>
      </div>

      {/* Sub-Panel 1: Maintain Median Score */}
      {decision === 'Maintain Current Median Score' && (
        <div className="p-4 rounded-xl border border-[#2F6B63]/30 bg-[#2F6B63]/10 space-y-2 text-xs">
          <div className="flex items-center gap-2 font-sora font-bold text-[#241F1A]">
            <Lock className="w-4 h-4 text-[#2F6B63]" />
            <span>{isVie ? 'Xác nhận khóa điểm trung vị' : 'Lock Median Score Confirmation'}</span>
          </div>
          <p className="text-[#6E6459] leading-relaxed">
            {isVie
              ? 'Việc giữ điểm trung vị của hội đồng sẽ tự động bỏ qua các điểm số ngoại lai bất thường mà không cần mở khóa bảng điểm.'
              : 'Maintaining the panel median score will automatically disregard extreme score outliers without unlocking scoresheets.'}
          </p>
        </div>
      )}

      {/* Sub-Panel 2: Request Panel Re-evaluation */}
      {decision === 'Request Panel Re-evaluation' && (
        <div className="p-4 rounded-xl border border-[#8A6A1F]/40 bg-[#8A6A1F]/10 space-y-3 text-xs">
          <div className="flex items-center gap-2 font-sora font-bold text-[#8A6A1F]">
            <UserCheck className="w-4 h-4 text-[#8A6A1F]" />
            <span>
              {isVie ? 'Mở khóa bảng điểm để chấm lại' : 'Unlock Scoresheet for Re-evaluation'}
            </span>
          </div>
          <p className="text-[#6E6459] leading-relaxed">
            {isVie
              ? 'Khi xác nhận, bảng điểm của bài dự thi này sẽ được mở khóa lại để các giám khảo chỉnh sửa điểm số:'
              : 'Upon confirmation, the scoresheet for this submission will be unlocked for jury members to revise their scores:'}
          </p>
          {(() => {
            const gradedJuries = juryProgressList.filter(
              (j) => !j.gradedSubmissionIds || j.gradedSubmissionIds.includes(selectedCase.submissionId)
            );
            const displayJuries = gradedJuries.length > 0 ? gradedJuries : juryProgressList;
            if (displayJuries.length === 0) {
              return (
                <div className="p-2.5 rounded-lg bg-[#F0E7D8] border border-[#221E1A]/10 text-[#746A5F]">
                  {isVie ? 'Chưa có giám khảo nào chấm bài dự thi này.' : 'No jury members have graded this submission yet.'}
                </div>
              );
            }
            return (
              <div className="space-y-2">
                {displayJuries.map((jury) => (
                  <div
                    key={jury.id}
                    className="flex items-center justify-between p-2.5 rounded-lg bg-[#F0E7D8] border border-[#221E1A]/10 text-[#241F1A]"
                  >
                    <span className="font-semibold">
                      {jury.name.replace(/\s*\((?:Head Jury|Trưởng ban GK)\)\s*$/i, '')}
                      {jury.isHeadJury ? (isVie ? ' (Trưởng ban GK)' : ' (Head Jury)') : ''}
                    </span>
                    <span className="font-mono text-[11px] text-[#8A6A1F] font-bold">
                      {jury.gradedSubmissionIds?.includes(selectedCase.submissionId)
                        ? (isVie ? 'Sẽ mở khóa chấm lại' : 'Will unlock for re-grade')
                        : (isVie ? 'Chờ chấm' : 'Pending')}
                    </span>
                  </div>
                ))}
              </div>
            );
          })()}
        </div>
      )}

      {/* Sub-Panel 3: Cast Head Jury Tie-Breaker */}
      {decision === 'Cast Head Jury Tie-Breaker' && (
        <div className="p-4 rounded-xl border border-brand-periwinkle/30 bg-brand-periwinkle/10 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-sora font-bold text-[#241F1A]">
              <Award className="w-4 h-4 text-brand-periwinkle" />
              <span>{isVie ? 'So sánh đối đầu trực tiếp' : 'Interactive Head-to-Head Comparison'}</span>
            </div>
            {opponentCandidate && (
              <span className="px-2 py-0.5 rounded bg-brand-periwinkle/20 text-brand-periwinkle text-[10px] font-bold">
                {isTied
                  ? (isVie ? `Đồng hạng ${primaryScore.toFixed(1)} điểm` : `Tied at ${primaryScore.toFixed(1)} pts`)
                  : (isVie ? `Chênh lệch ${scoreDiff.toFixed(1)} điểm` : `${scoreDiff.toFixed(1)} pt difference`)}
              </span>
            )}
          </div>

          {!opponentCandidate ? (
            <div className="p-3 rounded-lg border border-[#221E1A]/10 bg-[#FFFCF6] text-[#746A5F] text-xs">
              {isVie
                ? 'Chưa có bài dự thi khác trong bảng điểm để so sánh đối đầu.'
                : 'No other scored submission is available for head-to-head comparison.'}
            </div>
          ) : (
            <>
              {otherCandidates.length > 1 && (
                <div className="flex items-center gap-2">
                  <label className="text-[11px] font-semibold text-[#6E6459] shrink-0">
                    {isVie ? 'Đối thủ so sánh:' : 'Compare against:'}
                  </label>
                  <select
                    value={opponentCandidate.submissionId}
                    onChange={(e) => setSelectedOpponentId(e.target.value)}
                    className="flex-1 px-2.5 py-1.5 rounded-lg border border-[#221E1A]/15 bg-[#FFFCF6] text-xs text-[#241F1A] focus:outline-none"
                  >
                    {otherCandidates.map((cand) => (
                      <option key={cand.submissionId} value={cand.submissionId}>
                        {cand.title} ({cand.code}) — {(cand.headJuryScore || cand.juryScoreAvg).toFixed(1)} / {effectiveMax}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="overflow-x-auto rounded-lg border border-[#221E1A]/10 bg-[#F0E7D8]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#221E1A]/10 bg-[#FFFCF6] text-[#746A5F] uppercase font-semibold text-[10px]">
                      <th className="py-2 px-3">{isVie ? 'Tiêu chí / Ứng viên' : 'Metric / Candidate'}</th>
                      <th className="py-2 px-3 text-center border-l border-[#221E1A]/10 text-[#241F1A] font-bold">
                        {currentCandidate.title} ({currentCandidate.code})
                      </th>
                      <th className="py-2 px-3 text-center border-l border-[#221E1A]/10 text-[#241F1A] font-bold">
                        {opponentCandidate.title} ({opponentCandidate.code})
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#221E1A]/10 text-[#6E6459]">
                    <tr>
                      <td className="py-2 px-3 text-[#746A5F] font-medium">
                        {isVie ? 'Điểm TB Hội đồng' : 'Panel Avg Score'}
                      </td>
                      <td className="py-2 px-3 text-center font-mono font-bold text-[#B24A26] border-l border-[#221E1A]/10">
                        {currentCandidate.juryScoreAvg.toFixed(1)} / {effectiveMax}
                      </td>
                      <td className="py-2 px-3 text-center font-mono font-bold text-[#B24A26] border-l border-[#221E1A]/10">
                        {opponentCandidate.juryScoreAvg.toFixed(1)} / {effectiveMax}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 text-[#746A5F] font-medium">
                        {isVie ? 'Điểm Trưởng ban GK' : 'Head Jury Score'}
                      </td>
                      <td className="py-2 px-3 text-center font-mono font-bold text-[#8A6A1F] border-l border-[#221E1A]/10">
                        {currentCandidate.headJuryScore.toFixed(1)} / {effectiveMax}
                      </td>
                      <td className="py-2 px-3 text-center font-mono font-bold text-[#8A6A1F] border-l border-[#221E1A]/10">
                        {opponentCandidate.headJuryScore.toFixed(1)} / {effectiveMax}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2 px-3 text-[#746A5F] font-medium">
                        {isVie ? 'Độ lệch điểm' : 'Score Deviation'}
                      </td>
                      <td className="py-2 px-3 text-center font-mono text-[#2F6B63] border-l border-[#221E1A]/10">
                        {currentCandidate.deviationPercent.toFixed(1)}%
                      </td>
                      <td className="py-2 px-3 text-center font-mono text-[#2F6B63] border-l border-[#221E1A]/10">
                        {opponentCandidate.deviationPercent.toFixed(1)}%
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Interactive Winner Selector */}
              <div className="space-y-2 pt-1">
                <label className="text-xs font-semibold text-[#241F1A] block">
                  {isVie ? 'Tuyên bố ứng viên thắng Tie-Breaker:' : 'Declare Official Tie-Breaker Winner:'}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onTieBreakerWinnerChange(currentCandidate.submissionId)}
                    className={`p-3 rounded-xl border text-left transition-all flex items-center justify-between cursor-pointer ${
                      tieBreakerWinnerId === currentCandidate.submissionId
                        ? 'border-[#2F6B63]/30 bg-[#2F6B63]/20 text-[#241F1A] shadow-md shadow-[#2F6B63]'
                        : 'border-[#221E1A]/10 bg-[#FFFCF6] text-[#6E6459] hover:bg-[#F0E7D8]'
                    }`}
                  >
                    <div>
                      <span className="block text-xs font-bold">{currentCandidate.title}</span>
                      <span className="block text-[10px] text-[#746A5F] font-mono">
                        {currentCandidate.code}
                      </span>
                    </div>
                    {tieBreakerWinnerId === currentCandidate.submissionId && (
                      <Check className="w-4 h-4 text-[#2F6B63] shrink-0" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onTieBreakerWinnerChange(opponentCandidate.submissionId)}
                    className={`p-3 rounded-xl border text-left transition-all flex items-center justify-between cursor-pointer ${
                      tieBreakerWinnerId === opponentCandidate.submissionId
                        ? 'border-[#2F6B63]/30 bg-[#2F6B63]/20 text-[#241F1A] shadow-md shadow-[#2F6B63]'
                        : 'border-[#221E1A]/10 bg-[#FFFCF6] text-[#6E6459] hover:bg-[#F0E7D8]'
                    }`}
                  >
                    <div>
                      <span className="block text-xs font-bold">{opponentCandidate.title}</span>
                      <span className="block text-[10px] text-[#746A5F] font-mono">{opponentCandidate.code}</span>
                    </div>
                    {tieBreakerWinnerId === opponentCandidate.submissionId && (
                      <Check className="w-4 h-4 text-[#2F6B63] shrink-0" />
                    )}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
