'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Gavel,
  CheckCircle2,
  FileText,
  RefreshCw,
  ExternalLink,
  Crown,
  Info,
  Flame,
  Trophy,
  Calendar,
  X,
  Lock,
  Sparkles,
  AlertCircle,
  ChevronLeft,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuthStore } from '@/store/use-auth-store';
import { creatorProfileService } from '@/features/creator-studio/services/creator-profile.service';
import type { CreatorProfileDto } from '@/features/creator-studio/types/creator-profile.types';
import type { EventDetailDto } from '../../types/event.types';
import { eventStatusBadgeStyles, eventStatusLabels, normalizeEventStatus, getEventStatusLabel } from '../../types/event.types';
import { useLanguage } from '@/context/language-context';
import type {
  JuryCriterion,
  JurySubmissionItem,
  JuryEvaluationDraft,
  HeadJuryWorkspaceData,
  ArbitrationCase,
  WinnerApprovalItem,
  JuryMemberInfo,
} from '../../types/jury.types';
import { eventService } from '../../services/event.service';
import { juryService } from '../../services/jury.service';
import { computeIsJudgingPhase, getJudgingLockMessage, getRubricMaxTotal } from '../../utils/jury-phase';
import { JuryArtworkLightbox } from '../event-jury/jury-artwork-lightbox';
import { PrizeList } from '../event/prize-list';
import { HeadJuryScoringTab } from './head-jury-scoring-tab';
import { HeadJuryProgressTab } from './head-jury-progress-tab';
import { HeadJuryLeaderboardTab } from './head-jury-leaderboard-tab';
import { HeadJuryArbitrationTab } from './head-jury-arbitration-tab';
import { HeadJuryApproveTab } from './head-jury-approve-tab';

interface EventHeadJuryScreenProps {
  eventId: string;
}

type HeadJuryTab = 'score' | 'progress' | 'scores' | 'arbitration' | 'approve';

export function EventHeadJuryScreen({ eventId }: EventHeadJuryScreenProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<HeadJuryTab>('score');
  const [event, setEvent] = useState<EventDetailDto | null>(null);
  const [criteria, setCriteria] = useState<JuryCriterion[]>([]);
  const [submissions, setSubmissions] = useState<JurySubmissionItem[]>([]);
  // Scope of the currently loaded submissions, used to detect account switches.
  const [submissionsScope, setSubmissionsScope] = useState<string | null>(null);
  const [selectedSubmissionId, setSelectedSubmissionId] = useState<string | null>(null);
  const [headData, setHeadData] = useState<HeadJuryWorkspaceData | null>(null);
  const [juries, setJuries] = useState<JuryMemberInfo[]>([]);
  const [myCreatorProfile, setMyCreatorProfile] = useState<CreatorProfileDto | null>(null);

  const currentUser = useAuthStore((state) => state.user);
  const effectiveUserId = currentUser?.id ?? null;
  // Scope key for the scoring form: changes whenever the signed-in user changes.
  const juryScope = effectiveUserId ? effectiveUserId.toLowerCase() : 'anonymous';

  // Queue search & filters for Tab 'score'
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState<'all' | 'pending' | 'graded'>('all');

  // Form states for Head Jury evaluation (Tab 'score')
  const [scores, setScores] = useState<Record<string, number>>({});
  const [notes, setNotes] = useState('');
  const [noConflict, setNoConflict] = useState(true);

  // Arbitration tab states
  const [arbitrationDecision, setArbitrationDecision] = useState<string>('Maintain Current Median Score');
  const [arbitrationNotes, setArbitrationNotes] = useState<string>(
    'Score variance stems from different interpretations of technical criteria. Recommended maintaining the panel median score following committee vote.'
  );

  // Jury panel progress (Tab 'progress')
  const [selectedJuryId, setSelectedJuryId] = useState<string | null>(null);
  const [juryScoreFilter, setJuryScoreFilter] = useState<'all' | 'completed' | 'pending'>('all');
  const [juryMemberSearch, setJuryMemberSearch] = useState('');
  const [juryStatusFilter, setJuryStatusFilter] = useState<'all' | 'in_progress' | 'completed'>('all');

  // Arbitration & Approval states
  const [selectedArbitrationId, setSelectedArbitrationId] = useState<string | null>(null);
  const [arbitrationSearch, setArbitrationSearch] = useState('');
  const [arbitrationStatusFilter, setArbitrationStatusFilter] = useState<'all' | 'pending' | 'resolved'>('all');
  const [arbitrationCasesState, setArbitrationCasesState] = useState<ArbitrationCase[]>([]);
  const [tieBreakerWinnerId, setTieBreakerWinnerId] = useState<string>('aur-0088');

  // Independent approval states
  const [isAwardAllocationsConfirmed, setIsAwardAllocationsConfirmed] = useState(false);
  const [isContestResultsApproved, setIsContestResultsApproved] = useState(false);

  // Lightbox state
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [isRulesModalOpen, setIsRulesModalOpen] = useState(false);

  // Load (and reload) workspace data. `isInitial` controls the full-page loading
  // spinner and the default-submission selection, so this can also be called
  // silently to refresh progress numbers after a score is submitted.
  const loadHeadJuryData = useCallback(
    async (isInitial: boolean) => {
      if (isInitial) setLoading(true);
      try {
        const eventData = await eventService.detail(eventId);
        const [criteriaData, headWorkspace, subItems, eventJuries, profileData] = await Promise.all([
          juryService.getEventCriteria(eventId).catch(() => []),
          juryService.getHeadJuryWorkspace(eventId).catch(() => null),
          juryService.getAssignedSubmissions(eventId, eventData?.title).catch(() => []),
          juryService.getEventJuries(eventId).catch(() => []),
          effectiveUserId ? creatorProfileService.getMyProfile().catch(() => null) : Promise.resolve(null),
        ]);

        setJuries(eventJuries || []);
        setMyCreatorProfile(profileData);

        setEvent(eventData);
        if (eventData?.isHeadJurySignedOff) {
          setIsContestResultsApproved(true);
          setIsAwardAllocationsConfirmed(true);
        }

        setCriteria(criteriaData);

        const gradedCount = subItems.filter((s) => s.isGraded).length;
        const finalHeadWorkspace: HeadJuryWorkspaceData = headWorkspace || {
          totalSubmissions: subItems.length,
          gradedSubmissions: gradedCount,
          completedJuryCount: 0,
          totalJuryCount: eventJuries.length,
          anomalyFlagsCount: 0,
          overallProgressPercent: 0,
          juryProgressList: [],
          combinedScores: [],
          arbitrationCases: [],
          finalWinners: [],
          allJuryCompleted: false,
          disputesResolved: false,
          winnersConfirmed: false,
          isResultsApproved: false,
        };

        if (finalHeadWorkspace.juryProgressList.length === 0 && eventJuries.length > 0) {
          finalHeadWorkspace.juryProgressList = eventJuries.map((j) => {
            const isCompleted = subItems.length > 0 && gradedCount >= subItems.length;
            const completedCount = j.isHeadJury ? gradedCount : 0;
            const gradedPercent = subItems.length > 0 ? Math.round((completedCount / subItems.length) * 100) : 0;
            return {
              id: j.id,
              name: (j.creatorDisplayName || j.creatorName || 'Jury Member') + (j.isHeadJury ? ' (Head Jury)' : ''),
              gradedPercent,
              completedCount,
              totalAssigned: subItems.length,
              statusLabel: isCompleted ? 'Completed' : (completedCount > 0 ? 'In Progress' : 'Pending'),
              isCompleted: j.isHeadJury ? isCompleted : false,
              isHeadJury: j.isHeadJury,
            };
          });
          finalHeadWorkspace.totalJuryCount = eventJuries.length;
          finalHeadWorkspace.completedJuryCount = finalHeadWorkspace.juryProgressList.filter((j) => j.isCompleted).length;
          finalHeadWorkspace.allJuryCompleted =
            eventJuries.length > 0 && finalHeadWorkspace.completedJuryCount === eventJuries.length;
        }

        setHeadData(finalHeadWorkspace);

        setSubmissions(subItems);
        setSubmissionsScope(juryScope);
        if (isInitial && subItems.length > 0) {
          setSelectedSubmissionId(subItems[0].id);
        }
        return subItems;
      } catch (err: unknown) {
        toast.error(err instanceof Error ? err.message : 'Failed to load Head Jury Workspace data.');
        return null;
      } finally {
        if (isInitial) setLoading(false);
      }
    },
    [eventId, effectiveUserId, juryScope]
  );

  useEffect(() => {
    void loadHeadJuryData(true);
  }, [loadHeadJuryData]);

  const currentJury = useMemo(() => {
    if (!juries || juries.length === 0 || !effectiveUserId) return null;
    const myCreatorId = myCreatorProfile?.id?.toLowerCase();
    const myUserId = effectiveUserId.toLowerCase();

    return (
      juries.find((j) => {
        const jCreatorId = j.creatorId?.toLowerCase();
        const jUserId = (j.userId || j.creatorUserId)?.toLowerCase();

        if (jUserId && jUserId === myUserId) return true;
        if (myCreatorId && jCreatorId === myCreatorId) return true;
        if (jCreatorId === myUserId) return true;

        return false;
      }) || null
    );
  }, [juries, effectiveUserId, myCreatorProfile]);

  const isHeadJury = Boolean(
    (currentJury && currentJury.isHeadJury) ||
    (event?.createdByAdminId && effectiveUserId === event.createdByAdminId)
  );

  const activeSubmission = useMemo(() => {
    return submissions.find((s) => s.id === selectedSubmissionId) || submissions[0] || null;
  }, [submissions, selectedSubmissionId]);

  const activeIndex = useMemo(() => {
    if (!activeSubmission) return -1;
    return submissions.findIndex((s) => s.id === activeSubmission.id);
  }, [submissions, activeSubmission]);

  const [prevSubmissionId, setPrevSubmissionId] = useState<string | null>(null);
  const [prevJuryScope, setPrevJuryScope] = useState<string | null>(null);

  // The scoring form must be re-initialised whenever the selected submission
  // changes OR the signed-in jury member changes. Otherwise the sliders keep the
  // scores of the previous jury member instead of starting from 0.
  if (
    activeSubmission &&
    submissionsScope === juryScope &&
    (activeSubmission.id !== prevSubmissionId || juryScope !== prevJuryScope)
  ) {
    setPrevSubmissionId(activeSubmission.id);
    setPrevJuryScope(juryScope);
    const draft = juryService.getDraft(eventId, activeSubmission.id);
    const initialScores: Record<string, number> = {};
    criteria.forEach((crit) => {
      if (draft?.criteriaScores && typeof draft.criteriaScores[crit.id] === 'number') {
        initialScores[crit.id] = draft.criteriaScores[crit.id];
      } else if (activeSubmission.criteriaScores && typeof activeSubmission.criteriaScores[crit.id] === 'number') {
        initialScores[crit.id] = activeSubmission.criteriaScores[crit.id];
      } else {
        initialScores[crit.id] = 0;
      }
    });
    setScores(initialScores);
    setNotes(draft?.notes ?? activeSubmission.notes ?? '');
    setNoConflict(draft?.noConflictOfInterest ?? activeSubmission.noConflictOfInterest ?? true);
  }

  const totalScore = useMemo(() => {
    return criteria.reduce((sum, crit) => {
      const val = scores[crit.id];
      return sum + (typeof val === 'number' && !isNaN(val) ? val : 0);
    }, 0);
  }, [scores, criteria]);

  const maxTotalScore = useMemo(() => getRubricMaxTotal(criteria), [criteria]);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);

  const isJudgingPhase = useMemo(() => computeIsJudgingPhase(event, nowMs), [event, nowMs]);
  const judgingLockMessage = useMemo(() => getJudgingLockMessage(event, nowMs), [event, nowMs]);

  const handleScoreChange = (criteriaId: string, val: number, maxScore: number) => {
    if (activeSubmission?.isLocked) {
      toast.error(isVie ? 'Điểm của bài dự thi này đã được khóa và không thể chỉnh sửa.' : 'The score for this submission is locked and cannot be edited.');
      return;
    }
    if (!isJudgingPhase) {
      toast.error(judgingLockMessage);
      return;
    }
    const clamped = Math.max(0, Math.min(maxScore, val));
    setScores((prev) => ({
      ...prev,
      [criteriaId]: clamped,
    }));
  };

  const handleSaveDraft = () => {
    if (!activeSubmission) return;
    if (activeSubmission.isLocked) {
      toast.error(isVie ? 'Điểm của bài dự thi này đã được khóa và không thể chỉnh sửa.' : 'The score for this submission is locked and cannot be edited.');
      return;
    }
    if (!isJudgingPhase) {
      toast.error(judgingLockMessage);
      return;
    }
    const draft: JuryEvaluationDraft = {
      submissionId: activeSubmission.id,
      totalScore,
      criteriaScores: scores,
      notes,
      noConflictOfInterest: noConflict,
      nominateSpecialAward: false,
      updatedAt: new Date().toISOString(),
      isLocked: false,
    };
    juryService.saveDraft(eventId, activeSubmission.id, draft);

    setSubmissions((prev) =>
      prev.map((s) =>
        s.id === activeSubmission.id
          ? {
            ...s,
            gradedScore: totalScore,
            notes,
            criteriaScores: scores,
          }
          : s
      )
    );
    toast.success(isVie ? 'Đã lưu bản nháp đánh giá vào bộ nhớ tạm.' : 'Draft evaluation saved locally.');
  };

  const handleSubmitScore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSubmission) return;

    if (activeSubmission.isLocked) {
      toast.error(isVie ? 'Điểm của bài dự thi này đã được khóa và không thể chỉnh sửa.' : 'The score for this submission is locked and cannot be edited.');
      return;
    }

    if (!isJudgingPhase) {
      toast.error(judgingLockMessage);
      return;
    }

    if (!noConflict) {
      toast.error(isVie ? 'Bạn phải cam kết không có xung đột lợi ích để gửi đánh giá.' : 'You must confirm no conflict of interest to submit evaluation.');
      return;
    }

    try {
      await juryService.submitScore(eventId, activeSubmission.id, {
        submissionId: activeSubmission.id,
        totalScore,
        notes,
        noConflictOfInterest: noConflict,
        nominateSpecialAward: false,
        criteriaScores: criteria.map((c) => ({
          criteriaId: c.id,
          criteriaName: c.name,
          score: scores[c.id] ?? 0,
        })),
      });

      const refreshedSubmissions = await loadHeadJuryData(false);

      toast.success(
        isVie
          ? `Gửi điểm đánh giá của Trưởng ban GK thành công: ${totalScore} / ${maxTotalScore} điểm!`
          : `Head Jury evaluation submitted: ${totalScore} / ${maxTotalScore} pts!`
      );

      const subsForNext = refreshedSubmissions ?? submissions;
      const nextPending = subsForNext.find((s, idx) => idx > activeIndex && !s.isGraded);
      if (nextPending) {
        setSelectedSubmissionId(nextPending.id);
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : (isVie ? 'Lỗi khi gửi đánh giá.' : 'Error submitting evaluation.'));
    }
  };

  // Real Arbitration Cases (Computed from real submissions or backend)
  const arbitrationCasesList = useMemo(() => {
    if (headData?.arbitrationCases && headData.arbitrationCases.length > 0) {
      return headData.arbitrationCases;
    }

    const cases: ArbitrationCase[] = [];
    const gradedSubs = submissions.filter((s) => typeof s.gradedScore === 'number' && (s.gradedScore ?? 0) > 0);
    const scoreGroups: Record<number, JurySubmissionItem[]> = {};

    gradedSubs.forEach((sub) => {
      const val = Number(sub.gradedScore);
      if (!scoreGroups[val]) scoreGroups[val] = [];
      scoreGroups[val].push(sub);
    });

    Object.entries(scoreGroups).forEach(([scoreVal, subs]) => {
      if (subs.length > 1) {
        subs.forEach((sub) => {
          cases.push({
            id: `arb-tie-${sub.id}`,
            submissionId: sub.id,
            title: sub.title,
            code: sub.code,
            category: sub.category,
            artworkImageUrl: sub.artworkImageUrl,
            deviationPercent: 0.0,
            notes: `Phát hiện đồng hạng ${scoreVal} điểm với bài dự thi khác. Cần Head Jury bỏ phiếu quyết định Tie-breaker.`,
            status: 'Pending',
            decision: 'Cast Head Jury Tie-Breaker',
          });
        });
      }
    });

    return cases;
  }, [headData, submissions]);

  useEffect(() => {
    if (arbitrationCasesList.length > 0) {
      setArbitrationCasesState((prevState) => {
        // If state is empty, initialize with new list
        if (prevState.length === 0) {
          return arbitrationCasesList;
        }
        // Merge or append any new cases from arbitrationCasesList
        const existingIds = new Set(prevState.map((c) => c.id));
        const newCases = arbitrationCasesList.filter((c) => !existingIds.has(c.id));
        if (newCases.length === 0) {
          return prevState;
        }
        return [...prevState, ...newCases];
      });
    }
  }, [arbitrationCasesList]);

  const filteredArbitrationCases = useMemo(() => {
    const list = arbitrationCasesState.length > 0 ? arbitrationCasesState : arbitrationCasesList;
    return list.filter((item) => {
      const isClosed = item.status.toLowerCase() === 'resolved' || item.status.toLowerCase() === 'rejected';
      if (arbitrationStatusFilter === 'pending' && isClosed) return false;
      if (arbitrationStatusFilter === 'resolved' && !isClosed) return false;
      if (arbitrationSearch.trim()) {
        const q = arbitrationSearch.toLowerCase();
        return (
          item.title.toLowerCase().includes(q) ||
          item.code.toLowerCase().includes(q) ||
          (item.category || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [arbitrationCasesState, arbitrationCasesList, arbitrationStatusFilter, arbitrationSearch]);

  const selectedArbitrationCase = useMemo(() => {
    const list = arbitrationCasesState.length > 0 ? arbitrationCasesState : arbitrationCasesList;
    return (
      list.find((c) => c.id === selectedArbitrationId) ??
      filteredArbitrationCases[0] ??
      list[0] ??
      null
    );
  }, [arbitrationCasesState, arbitrationCasesList, selectedArbitrationId, filteredArbitrationCases]);

  const handleConfirmArbitration = async () => {
    if (!selectedArbitrationCase) return;
    const statusLower = selectedArbitrationCase.status.toLowerCase();
    if (statusLower === 'resolved' || statusLower === 'rejected') {
      return;
    }

    let effectiveNotes = arbitrationNotes.trim();
    if (arbitrationDecision === 'Cast Head Jury Tie-Breaker' && tieBreakerWinnerId) {
      const winnerItem = headData?.combinedScores?.find((c) => c.submissionId === tieBreakerWinnerId);
      const winnerLabel = winnerItem ? `${winnerItem.title} (${winnerItem.code})` : tieBreakerWinnerId;
      effectiveNotes = effectiveNotes
        ? `${effectiveNotes} [Tie-Breaker Winner: ${winnerLabel}]`
        : `[Tie-Breaker Winner: ${winnerLabel}]`;
    }

    let persistedDisputeId = selectedArbitrationCase.id;
    const isGuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(selectedArbitrationCase.id);
    if (isGuid) {
      try {
        const res = await juryService.saveArbitrationDecision(
          eventId,
          selectedArbitrationCase.id,
          arbitrationDecision,
          effectiveNotes,
          selectedArbitrationCase.submissionId
        );
        if (res.disputeId) {
          persistedDisputeId = res.disputeId;
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Failed to save arbitration decision to backend.';
        toast.error(msg);
        return;
      }
    }
    const caseList = arbitrationCasesState.length > 0 ? arbitrationCasesState : arbitrationCasesList;
    const isDismissDecision =
      arbitrationDecision === 'Dismiss' || arbitrationDecision === 'Maintain Current Median Score';
    setArbitrationCasesState(
      caseList.map((item) =>
        item.id === selectedArbitrationCase.id
          ? {
            ...item,
            id: persistedDisputeId,
            status: isDismissDecision ? 'Rejected' : 'Resolved',
            decision: arbitrationDecision,
            notes: effectiveNotes || item.notes,
          }
          : item
      )
    );
    if (persistedDisputeId !== selectedArbitrationCase.id) {
      setSelectedArbitrationId(persistedDisputeId);
    }
    toast.success(
      isVie
        ? `Đã lưu quyết định tái thẩm định cho ${selectedArbitrationCase.code}. Đã ghi nhận vào nhật ký kiểm toán.`
        : `Arbitration decision saved for ${selectedArbitrationCase.code}. Action recorded in official audit log.`
    );
  };

  const disputesResolved = useMemo(() => {
    const list = arbitrationCasesState.length > 0 ? arbitrationCasesState : arbitrationCasesList;
    if (list.length === 0) return true;
    return list.every((c) => {
      const s = c.status.toLowerCase();
      return s === 'resolved' || s === 'rejected';
    });
  }, [arbitrationCasesState, arbitrationCasesList]);

  const allJuryCompleted = headData?.allJuryCompleted ?? false;

  // INDEPENDENT APPROVAL BUTTON HANDLERS
  const handleApproveAwardAllocations = () => {
    setIsAwardAllocationsConfirmed(true);
    toast.success(isVie ? 'Đã xác nhận phân bổ giải thưởng!' : 'Award Allocations Confirmed!');
  };

  const handleApproveContestResults = async () => {
    try {
      await juryService.signOffHeadJury(eventId);
      setIsContestResultsApproved(true);
      setIsAwardAllocationsConfirmed(true);
      setEvent((prev) =>
        prev
          ? {
            ...prev,
            isHeadJurySignedOff: true,
            headJurySignedOffAt: new Date().toISOString(),
          }
          : prev
      );
      toast.success(
        isVie
          ? 'Đã chính thức ký duyệt kết quả cuộc thi! Quyền công bố được chuyển sang Ban quản trị / Kiểm duyệt.'
          : 'Contest results officially signed off & approved! Release permissions transferred to Moderators.'
      );
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string; errors?: string[] } } })?.response?.data?.message ||
        (err as { response?: { data?: { errors?: string[] } } })?.response?.data?.errors?.[0] ||
        (isVie ? 'Không thể hoàn tất ký duyệt của Trưởng ban GK.' : 'Failed to complete Head Jury sign-off.');
      toast.error(msg);
    }
  };

  // Dynamic winners list computed from real submissions
  const finalWinnersList: WinnerApprovalItem[] = useMemo(() => {
    const statusText = isAwardAllocationsConfirmed
      ? (isVie ? 'Đã xác nhận' : 'Confirmed')
      : (isVie ? 'Chờ phê duyệt' : 'Pending Approval');
    const sorted = [...submissions]
      .filter(
        (s) =>
          (typeof s.gradedScore === 'number' && s.gradedScore > 0) ||
          (typeof s.score === 'number' && s.score > 0)
      )
      .sort((a, b) => (Number(b.gradedScore ?? b.score) || 0) - (Number(a.gradedScore ?? a.score) || 0));

    if (sorted.length === 0) return [];

    const awardNames = isVie
      ? ['Quán quân Grand Prix', 'Giải Nhì', 'Giải Ba']
      : ['Grand Prize', '1st Runner up', '2nd Runner up'];
    return sorted.map((sub, idx) => {
      const awardName = awardNames[idx] || (isVie ? 'Giải Khuyến khích' : 'Honorable Contenders');
      const scoreVal = sub.gradedScore ?? sub.score ?? 0;
      return {
        awardName,
        submissionId: sub.id,
        title: sub.title,
        code: sub.code,
        scoreOrVotes: `${scoreVal} ${isVie ? 'điểm' : 'pts'}`,
        status: statusText,
      };
    });
  }, [submissions, isAwardAllocationsConfirmed, isVie]);

  // Tab 1 Queue Filter
  const filteredSubmissions = useMemo(() => {
    return submissions.filter((item) => {
      if (filterTab === 'pending' && item.isGraded) return false;
      if (filterTab === 'graded' && !item.isGraded) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchTitle = item.title.toLowerCase().includes(q);
        const matchCode = item.code.toLowerCase().includes(q);
        const matchCat = (item.category || '').toLowerCase().includes(q);
        return matchTitle || matchCode || matchCat;
      }
      return true;
    });
  }, [submissions, filterTab, searchQuery]);

  // Jury Panel Progress Tab state
  const juryList = useMemo(() => headData?.juryProgressList ?? [], [headData]);

  const filteredJuryList = useMemo(() => {
    return juryList.filter((j) => {
      if (juryStatusFilter === 'completed' && !j.isCompleted) return false;
      if (juryStatusFilter === 'in_progress' && j.isCompleted) return false;
      if (juryMemberSearch.trim()) {
        const q = juryMemberSearch.toLowerCase();
        return j.name.toLowerCase().includes(q);
      }
      return true;
    });
  }, [juryList, juryStatusFilter, juryMemberSearch]);

  const selectedJury = useMemo(
    () => juryList.find((j) => j.id === selectedJuryId) ?? juryList[0] ?? null,
    [juryList, selectedJuryId]
  );

  const overallJuryProgress = useMemo(() => {
    const completed = juryList.reduce((sum, j) => sum + j.completedCount, 0);
    const total = juryList.reduce((sum, j) => sum + j.totalAssigned, 0);
    return { completed, total, percent: total > 0 ? Math.round((completed / total) * 100) : 0 };
  }, [juryList]);

  const selectedJuryAssignments = useMemo(() => {
    if (!selectedJury) return [];
    if (submissions.length > 0) {
      const gradedSet = new Set(selectedJury.gradedSubmissionIds ?? []);
      return submissions.map((sub, index) => {
        const isCompleted =
          selectedJury.isCompleted ||
          gradedSet.has(sub.id) ||
          (selectedJury.isHeadJury && sub.isGraded) ||
          index < selectedJury.completedCount;
        return {
          id: sub.id,
          code: sub.code,
          title: sub.title,
          category: sub.category ?? 'Illustration',
          isCompleted,
        };
      });
    }
    return [];
  }, [selectedJury, submissions]);

  const filteredJuryAssignments = useMemo(() => {
    if (juryScoreFilter === 'completed') return selectedJuryAssignments.filter((x) => x.isCompleted);
    if (juryScoreFilter === 'pending') return selectedJuryAssignments.filter((x) => !x.isCompleted);
    return selectedJuryAssignments;
  }, [selectedJuryAssignments, juryScoreFilter]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3 text-[#746A5F]">
        <RefreshCw className="w-8 h-8 text-[#B24A26] animate-spin" />
        <p className="text-sm">
          {isVie ? 'Đang tải Phòng điều hành Trưởng ban giám khảo...' : 'Loading Head Jury Control Room...'}
        </p>
      </div>
    );
  }

  if (!isHeadJury) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] px-4 py-12 text-center">
        <div className="size-16 rounded-2xl bg-[#A8321C]/10 border border-[#A8321C]/30 text-[#A8321C] flex items-center justify-center mx-auto mb-5 shadow-inner">
          <Lock className="w-8 h-8" />
        </div>
        <h2 className="font-sora text-xl sm:text-2xl font-bold text-[#241F1A]">
          {isVie ? 'Truy cập bị từ chối' : 'Access Denied'}
        </h2>
        <p className="mt-2 text-sm text-[#746A5F] max-w-md mx-auto leading-relaxed">
          {isVie
            ? 'Bạn không có quyền Trưởng ban giám khảo cho sự kiện này. Chỉ Trưởng ban giám khảo được bổ nhiệm chính thức mới có quyền truy cập không gian này.'
            : 'You do not have Head Jury privileges for this event. Only officially appointed Head Jury members have access to this room.'}
        </p>
        <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            href={`/creator/events/${eventId}/jury`}
            className="commission-primary inline-flex items-center gap-2 rounded-xl px-6 py-2.5 text-xs transition shadow-lg"
          >
            <Gavel size={16} />
            <span>{isVie ? 'Không gian chấm thi thông thường' : 'Standard Jury Workspace'}</span>
          </Link>
          <Link
            href={`/events/${eventId}`}
            className="inline-flex items-center gap-2 rounded-xl border border-[#221E1A]/10 bg-[#FFFCF6] px-6 py-2.5 text-xs font-semibold text-[#746A5F] hover:text-[#241F1A] hover:bg-[#F0E7D8] transition"
          >
            <ChevronLeft size={16} />
            <span>{isVie ? 'Quay lại chi tiết sự kiện' : 'Back to Event Details'}</span>
          </Link>
        </div>
      </div>
    );
  }

  if (!event) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] px-4 py-12 text-center">
        <h2 className="font-sora text-xl sm:text-2xl font-bold text-[#241F1A]">
          {isVie ? 'Không tìm thấy sự kiện' : 'Event Not Found'}
        </h2>
        <p className="mt-2 text-sm text-[#746A5F] max-w-md mx-auto leading-relaxed">
          {isVie
            ? 'Sự kiện này không tồn tại hoặc đã bị xóa khỏi hệ thống.'
            : 'This event does not exist or has been removed from the platform.'}
        </p>
        <div className="mt-6">
          <Link
            href="/events"
            className="inline-flex items-center gap-2 rounded-xl bg-[#F0E7D8] hover:bg-[#F0E7D8] px-6 py-2.5 text-xs font-semibold text-[#241F1A] transition"
          >
            <span>{isVie ? 'Tất cả cuộc thi' : 'All Events'}</span>
          </Link>
        </div>
      </div>
    );
  }

  const eventTitle = event.title;
  const statusStr = event.status != null ? normalizeEventStatus(event.status) : 'Judging';
  const statusLabel = getEventStatusLabel(statusStr, isVie);
  const deadlineFormatted = event.judgingEndAt
    ? new Date(event.judgingEndAt).toLocaleDateString(isVie ? 'vi-VN' : 'en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    : (isVie ? 'Chưa xác định' : 'To be determined');

  return (
    <div className="mx-auto w-full max-w-7xl px-4 pb-20 pt-6 sm:px-6 lg:pt-8 min-h-screen text-[#241F1A] space-y-6">
      {/* Lightbox Modal */}
      {activeSubmission && (
        <JuryArtworkLightbox
          isOpen={isLightboxOpen}
          onClose={() => setIsLightboxOpen(false)}
          imageUrl={activeSubmission.artworkImageUrl}
          title={activeSubmission.title}
          code={activeSubmission.code}
          category={activeSubmission.category}
          aiScanPassed={activeSubmission.aiScanPassed}
        />
      )}

      {/* Top Breadcrumb & Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-xs text-[#746A5F]">
          <Link href="/creator/commissions" className="hover:text-[#241F1A] transition-colors">
            Creator Studio
          </Link>
          <span>/</span>
          <Link href="/creator/events/jury" className="hover:text-[#241F1A] transition-colors">
            Event Jury
          </Link>
          <span>/</span>
          <span className="text-[#B24A26] font-medium">{eventTitle} (Head Jury)</span>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsRulesModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#221E1A]/10 bg-[#FFFCF6] px-3 py-1.5 text-xs font-semibold text-[#B24A26] transition hover:border-[#221E1A]/20 hover:text-[#241F1A] cursor-pointer"
          >
            <FileText size={14} />
            <span>{isVie ? 'Thể lệ & Quy chế' : 'Rules & Guidelines'}</span>
          </button>

          <Link
            href={`/creator/events/${eventId}/jury`}
            className="px-3 py-1.5 rounded-xl border border-[#221E1A]/10 hover:border-[#221E1A]/20 bg-[#FFFCF6] text-xs text-[#241F1A] transition-colors flex items-center gap-1.5"
          >
            <Gavel className="w-3.5 h-3.5 text-[#B24A26]" />
            <span>{isVie ? 'Xem giao diện GK' : 'Standard Jury View'}</span>
          </Link>

          <Link
            href={`/events/${eventId}`}
            className="px-3 py-1.5 rounded-xl border border-[#221E1A]/10 hover:border-[#221E1A]/20 bg-[#FFFCF6] text-xs text-[#241F1A] transition-colors flex items-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5 text-[#B24A26]" />
            <span>{isVie ? 'Trang cuộc thi' : 'Public Event Page'}</span>
          </Link>
        </div>
      </div>

      {/* Hero Banner Section */}
      <section className="relative overflow-hidden rounded-[2.5rem] border border-[#221E1A]/10 bg-[#FFFCF6] shadow-2xl mb-8">
        <div className="relative aspect-[21/9] w-full min-h-[220px] sm:min-h-[260px] max-h-[360px] overflow-hidden bg-[var(--ink-3)]">
          {event?.bannerUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={event.bannerUrl} alt={eventTitle} className="size-full object-cover" />
          ) : (
            <div className="flex size-full items-center justify-center text-[var(--lumen)]/25">
              <Sparkles size={48} aria-hidden />
            </div>
          )}
          <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#FFFCF6]/80 to-transparent [html[data-theme=ink]_&]:hidden" />

          <div className="ev-hero__badges">
            <span
              className={`badge ${
                statusStr === 'Open' ? 'badge--live' : statusStr === 'Judging' ? 'badge--soon' : 'badge--done'
              }`}
            >
              {statusLabel}
            </span>
            {event?.isFeatured && (
              <span className="badge badge--soon">
                <Flame size={12} aria-hidden />
                {isVie ? 'Nổi bật' : 'Featured'}
              </span>
            )}
          </div>
        </div>

        <div className="p-6 sm:p-8 lg:p-10 space-y-6 relative z-10">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#6E6459]">
              <span className="flex items-center gap-1 font-semibold text-[#241F1A]">
                <CheckCircle2 size={15} className="text-[#B24A26]" />
                {event?.createdByAdminName || (isVie ? 'Ban tổ chức Dillustration' : 'Dillustration Committee')}
              </span>
              <span>•</span>
              <span className="flex items-center gap-1">
                <Calendar size={14} /> {isVie ? 'Bắt đầu' : 'Started'}{' '}
                {event?.submissionStartAt
                  ? new Date(event.submissionStartAt).toLocaleDateString(isVie ? 'vi-VN' : 'en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })
                  : '01/10/2026'}
              </span>
              <span>•</span>
              <span className="text-[#8A6A1F] font-medium">
                {isVie ? 'Hạn chót chấm điểm:' : 'Jury Due:'} {deadlineFormatted}
              </span>
            </div>

            <h1 className="font-h1 text-2xl sm:text-3xl lg:text-4xl font-extrabold text-[#241F1A] leading-tight">
              {eventTitle}
            </h1>

            <p className="text-sm text-[#6E6459] leading-relaxed max-w-4xl">
              {event?.description ||
                (isVie
                  ? 'Cuộc thi minh họa và nghệ thuật thị giác thường niên trên Dillustration.'
                  : 'Annual visual arts and illustration competition on Dillustration.')}
            </p>
          </div>

          <div className="rounded-3xl border border-[#8A6A1F]/30 bg-[#8A6A1F]/10 p-5 sm:p-6 [html[data-theme=ink]_&]:border-[#c9a96a]/35 [html[data-theme=ink]_&]:bg-[#c9a96a]/12">
            <div className="flex flex-col sm:flex-row sm:items-start gap-4">
              <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-[#8A6A1F]/18 text-[#8A6A1F] [html[data-theme=ink]_&]:bg-[#c9a96a]/20 [html[data-theme=ink]_&]:text-[#c9a96a]">
                <Trophy size={24} />
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-extrabold uppercase tracking-widest text-[#8A6A1F]">
                    {isVie ? 'Cơ cấu giải thưởng & Vinh danh' : 'Official Prize Pool & Honors'}
                  </span>
                  <span className="size-1.5 rounded-full bg-[#8A6A1F]/40" />
                  <span className="text-[11px] text-[#8A6A1F] font-medium">
                    {isVie ? 'Cam kết trao giải đầy đủ' : 'Guaranteed Distribution'}
                  </span>
                </div>
                {event?.prize ? (
                  <PrizeList prize={event.prize} size="md" />
                ) : (
                  <p className="ev-hero__prize-value">
                    {isVie ? '50.000.000 VNĐ + Kỷ niệm chương vinh danh' : '50,000,000 VND + certified honour trophy'}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Events Head Jury Workspace Section */}
      <section id="head-jury-workspace" className="space-y-6 pt-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#221E1A]/10">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#B24A26]">
              <Crown className="w-4 h-4 text-[#8A6A1F]" />
              <span>{isVie ? 'Phòng điều hành Trưởng ban giám khảo' : 'Events Head Jury Workspace'}</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#241F1A] font-sora mt-1">
              {isVie ? 'Giám sát Hội đồng & Phê duyệt kết quả' : 'Head Jury Control Room & Panel Oversight'}
            </h2>
            <p className="text-xs sm:text-sm text-[#746A5F] mt-0.5">
              {isVie
                ? 'Đánh giá toàn diện, theo dõi tiến độ ban giám khảo, biểu quyết tái thẩm định và phê duyệt kết quả chung cuộc.'
                : 'Comprehensive evaluation, jury panel monitoring, arbitration voting, and final results approval.'}
            </p>
          </div>
        </div>

        <div className="space-y-3">
          {!isJudgingPhase && (
            <div className="p-4 border border-[#8A6A1F]/40 rounded-2xl bg-[#8A6A1F]/10 text-xs sm:text-sm text-[#8A6A1F] flex items-start gap-3">
              <Lock className="w-5 h-5 text-[#8A6A1F] shrink-0 mt-0.5" />
              <div>
                <strong className="text-[#8A6A1F] font-semibold block sm:inline">
                  {isVie ? 'Chấm điểm tạm thời bị khóa: ' : 'Grading Temporarily Locked: '}
                </strong>
                {judgingLockMessage} ({isVie ? 'trạng thái hiện tại' : 'current status'}: <span className="font-semibold text-[#241F1A]">{statusLabel}</span>).
              </div>
            </div>
          )}

          <div className="p-4 border border-[#B24A26]/30 rounded-2xl bg-[#B24A26]/10 text-xs sm:text-sm text-[#241F1A] flex items-start gap-3">
            <Info className="w-5 h-5 text-[#B24A26] shrink-0 mt-0.5" />
            <div>
              <strong>{isVie ? 'Thẩm quyền của Trưởng ban giám khảo:' : 'Head Jury Authority:'}</strong>{' '}
              {isVie
                ? 'Bạn có thẩm quyền giám sát toàn bộ hội đồng bao gồm theo dõi tốc độ chấm bài của từng giám khảo, xử lý sai lệch điểm số qua biểu quyết tái thẩm định và ký duyệt kết quả cuộc thi.'
                : 'You possess panel oversight capabilities including monitoring individual jury grading velocity, resolving score variance via arbitration, and approving final contest results.'}
            </div>
          </div>
        </div>

        {/* Workspace Navigation Tabs */}
        <nav className="flex gap-1.5 overflow-x-auto p-1.5 rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6]/90 backdrop-blur-xl sticky top-20 z-20">
          <button
            type="button"
            onClick={() => setActiveTab('score')}
            className={`px-4 py-2 rounded-xl font-sora font-bold text-xs whitespace-nowrap transition-all cursor-pointer ${activeTab === 'score'
                ? 'bg-[#B24A26] text-[#F7F2E9]'
                : 'text-[#746A5F] hover:text-[#241F1A] hover:bg-[#FFFCF6]'
              }`}
          >
            {isVie ? 'Chấm điểm' : 'Scoring'}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('progress')}
            className={`px-4 py-2 rounded-xl font-sora font-bold text-xs whitespace-nowrap transition-all cursor-pointer ${activeTab === 'progress'
                ? 'bg-[#B24A26] text-[#F7F2E9]'
                : 'text-[#746A5F] hover:text-[#241F1A] hover:bg-[#FFFCF6]'
              }`}
          >
            {isVie ? 'Tiến độ hội đồng' : 'Overall Progress'}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('scores')}
            className={`px-4 py-2 rounded-xl font-sora font-bold text-xs whitespace-nowrap transition-all cursor-pointer ${activeTab === 'scores'
                ? 'bg-[#B24A26] text-[#F7F2E9]'
                : 'text-[#746A5F] hover:text-[#241F1A] hover:bg-[#FFFCF6]'
              }`}
          >
            {isVie ? 'Bảng điểm & Xếp hạng' : 'Leaderboard & Scores'}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('arbitration')}
            className={`px-4 py-2 rounded-xl font-sora font-bold text-xs whitespace-nowrap transition-all cursor-pointer ${activeTab === 'arbitration'
                ? 'bg-[#B24A26] text-[#F7F2E9]'
                : 'text-[#746A5F] hover:text-[#241F1A] hover:bg-[#FFFCF6]'
              }`}
          >
            {isVie ? 'Tái thẩm định & Tranh chấp' : 'Arbitration Voting'}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('approve')}
            className={`px-4 py-2 rounded-xl font-sora font-bold text-xs whitespace-nowrap transition-all cursor-pointer ${activeTab === 'approve'
                ? 'bg-[#B24A26] text-[#F7F2E9]'
                : 'text-[#746A5F] hover:text-[#241F1A] hover:bg-[#FFFCF6]'
              }`}
          >
            {isVie ? 'Phê duyệt kết quả' : 'Approve Results'}
          </button>
        </nav>


        {/* TAB 1: SCORING */}
        {activeTab === 'score' && (
          <HeadJuryScoringTab
            submissions={submissions}
            activeSubmission={activeSubmission}
            selectedSubmissionId={selectedSubmissionId}
            setSelectedSubmissionId={setSelectedSubmissionId}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            filterTab={filterTab}
            setFilterTab={setFilterTab}
            filteredSubmissions={filteredSubmissions}
            criteria={criteria}
            scores={scores}
            handleScoreChange={handleScoreChange}
            totalScore={totalScore}
            notes={notes}
            setNotes={setNotes}
            noConflict={noConflict}
            setNoConflict={setNoConflict}
            handleSaveDraft={handleSaveDraft}
            handleSubmitScore={handleSubmitScore}
            setIsLightboxOpen={setIsLightboxOpen}
            activeIndex={activeIndex}
            isJudgingPhase={isJudgingPhase}
            judgingLockMessage={judgingLockMessage}
          />
        )}

        {/* TAB 2: OVERALL PROGRESS */}
        {activeTab === 'progress' && (
          <HeadJuryProgressTab
            overallJuryProgress={overallJuryProgress}
            totalSubmissions={headData?.totalSubmissions || submissions.length}
            fullyGradedCount={headData?.gradedSubmissions || submissions.filter((s) => s.isGraded).length}
            anomalyFlagsCount={headData?.anomalyFlagsCount || arbitrationCasesList.length}
            juryList={juryList}
            filteredJuryList={filteredJuryList}
            selectedJuryId={selectedJuryId}
            setSelectedJuryId={setSelectedJuryId}
            selectedJury={selectedJury}
            juryMemberSearch={juryMemberSearch}
            setJuryMemberSearch={setJuryMemberSearch}
            juryStatusFilter={juryStatusFilter}
            setJuryStatusFilter={setJuryStatusFilter}
            juryScoreFilter={juryScoreFilter}
            setJuryScoreFilter={setJuryScoreFilter}
            selectedJuryAssignments={selectedJuryAssignments}
            filteredJuryAssignments={filteredJuryAssignments}
          />
        )}

        {/* TAB 3: LEADERBOARD & SCORES */}
        {activeTab === 'scores' && (
          <HeadJuryLeaderboardTab combinedScores={headData?.combinedScores || []} />
        )}

        {/* TAB 4: ARBITRATION VOTING */}
        {activeTab === 'arbitration' && (
          <HeadJuryArbitrationTab
            arbitrationCasesState={arbitrationCasesState}
            arbitrationCasesList={arbitrationCasesList}
            filteredArbitrationCases={filteredArbitrationCases}
            selectedArbitrationCase={selectedArbitrationCase}
            setSelectedArbitrationId={setSelectedArbitrationId}
            combinedScores={headData?.combinedScores || []}
            juryProgressList={headData?.juryProgressList || []}
            maxTotalScore={maxTotalScore}
            arbitrationSearch={arbitrationSearch}
            setArbitrationSearch={setArbitrationSearch}
            arbitrationStatusFilter={arbitrationStatusFilter}
            setArbitrationStatusFilter={setArbitrationStatusFilter}
            arbitrationDecision={arbitrationDecision}
            setArbitrationDecision={setArbitrationDecision}
            arbitrationNotes={arbitrationNotes}
            setArbitrationNotes={setArbitrationNotes}
            tieBreakerWinnerId={tieBreakerWinnerId}
            setTieBreakerWinnerId={setTieBreakerWinnerId}
            handleConfirmArbitration={handleConfirmArbitration}
          />
        )}

        {/* TAB 5: APPROVE RESULTS */}
        {activeTab === 'approve' && (
          <HeadJuryApproveTab
            finalWinnersList={finalWinnersList}
            isAwardAllocationsConfirmed={isAwardAllocationsConfirmed}
            isContestResultsApproved={isContestResultsApproved}
            allJuryCompleted={allJuryCompleted}
            disputesResolved={disputesResolved}
            handleApproveAwardAllocations={handleApproveAwardAllocations}
            handleApproveContestResults={handleApproveContestResults}
          />
        )}
      </section>

      {/* Rules Modal */}
      {isRulesModalOpen && event && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#E5D8C2] backdrop-blur-md animate-in fade-in duration-200">
          <div className="relative w-full max-w-xl rounded-3xl border border-[#221E1A]/10 bg-[#FFFCF6] p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-[#221E1A]/10 pb-4">
              <div className="flex items-center gap-2">
                <FileText className="text-[#B24A26]" size={20} />
                <h3 className="font-sora text-lg font-bold text-[#241F1A]">
                  {isVie ? 'Thể lệ & Quy chế cuộc thi' : 'Contest Rules & Guidelines'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsRulesModalOpen(false)}
                className="flex size-8 items-center justify-center rounded-xl bg-[#FFFCF6] text-[#B24A26] hover:bg-[#F0E7D8] hover:text-[#241F1A] transition cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="rounded-2xl border border-[#8A6A1F]/35 bg-[#8A6A1F]/5 p-5">
              <h4 className="font-sora text-sm font-bold text-[#8A6A1F] mb-2 flex items-center gap-2">
                <Trophy size={16} /> {isVie ? 'Cơ cấu giải thưởng chính thức' : 'Official Prizes & Rewards'}
              </h4>
              <p className="font-sora text-base font-semibold text-[#241F1A] leading-relaxed whitespace-pre-line break-words">
                {event.prize || (isVie ? 'Cơ cấu giải thưởng chi tiết sẽ do ban tổ chức thông báo.' : 'Official prize breakdown will be announced by the organizing committee.')}
              </p>
            </div>

            <div className="rounded-2xl border border-[#221E1A]/10 bg-[#FFFCF6] p-5">
              <h4 className="font-sora text-sm font-bold text-[#B24A26] mb-2 flex items-center gap-2">
                <AlertCircle size={16} /> {isVie ? 'Thể lệ & Quy định chính thức' : 'Official Rules & Guidelines'}
              </h4>
              <p className="text-xs sm:text-sm text-[#B24A26] leading-relaxed whitespace-pre-line break-words">
                {event.rules ||
                  (isVie
                    ? 'Tất cả các tác phẩm tham gia phải là sáng tác nguyên bản của chính thí sinh nộp bài. Đạo nhái, vi phạm bản quyền hoặc sử dụng AI trái phép sẽ bị truất quyền thi đấu ngay lập tức.'
                    : 'All entries must be original works created by the submitter. Plagiarism, copyright infringement, or unauthorized AI generation will lead to immediate disqualification.')}
              </p>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setIsRulesModalOpen(false)}
                className="rounded-xl bg-[#B24A26] px-6 py-2.5 text-xs font-bold text-[#F7F2E9] cursor-pointer hover:brightness-110"
              >
                {isVie ? 'Đã hiểu' : 'Understood'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
