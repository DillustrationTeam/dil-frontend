'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import {
  Save,
  CheckCircle,
  Calendar,
  Sparkles,
  MonitorUp,
  ArrowLeft,
  Image as ImageIcon,
  Lock,
  Clock,
  Plus,
  Trash2,
  ListChecks,
} from 'lucide-react';
import { normalizeEventStatus, toEventStatusEnumValue, type EventStatus, type EventListItemDto } from '../../../types/event.types';
import { eventService } from '../../../services/event.service';
import { eventCriteriaService } from '../../../services/event-criteria.service';
import { creatorProfileService } from '@/features/creator-studio/services/creator-profile.service';
import { useLanguage } from '@/context/language-context';
import { StatusBadge } from '@/features/admin/components/shared';

function formatDateForInput(dateStr?: string | null): string {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    const pad = (n: number) => String(n).padStart(2, '0');
    const year = d.getFullYear();
    const month = pad(d.getMonth() + 1);
    const day = pad(d.getDate());
    const hours = pad(d.getHours());
    const minutes = pad(d.getMinutes());
    return `${year}-${month}-${day}T${hours}:${minutes}`;
  } catch {
    return dateStr;
  }
}

function getDefaultTimelineSchedule(baseTimeMs = Date.now()) {
  const addMinutes = (minutesFromNow: number) =>
    formatDateForInput(new Date(baseTimeMs + minutesFromNow * 60_000).toISOString());

  // Offsets from current time: +3, +3, +1, +5, +1, +3, +1 minutes
  return {
    submissionStartAt: addMinutes(3),
    submissionEndAt: addMinutes(6),
    judgingStartAt: addMinutes(7),
    judgingEndAt: addMinutes(12),
    votingStartAt: addMinutes(13),
    votingEndAt: addMinutes(16),
    resultAnnouncementAt: addMinutes(17),
  };
}

interface EventCreateFormProps {
  selectedEvent: EventListItemDto | null;
  onSaveSuccess: (savedEvent: EventListItemDto) => void;
  onCancelEdit: () => void;
  bannerUrl?: string;
  onBannerUrlChange?: (url: string) => void;
}

export function EventCreateForm({
  selectedEvent,
  onSaveSuccess,
  onCancelEdit,
  bannerUrl,
}: EventCreateFormProps) {
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  const isEditing = Boolean(selectedEvent);

  const [title, setTitle] = useState(selectedEvent?.title || '');
  const [description, setDescription] = useState(selectedEvent?.description || '');
  const [rules, setRules] = useState(selectedEvent?.rules || '');
  const [prize, setPrize] = useState(selectedEvent?.prize || '');
  const [maxVote, setMaxVote] = useState(selectedEvent?.maxVote || 1);
  const [status, setStatus] = useState<EventStatus>((selectedEvent?.status as EventStatus) || 'Draft');
  const [isFeatured, setIsFeatured] = useState(Boolean(selectedEvent?.isFeatured ?? false));

  // Banner image file & preview state
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [bannerPreviewUrl, setBannerPreviewUrl] = useState<string>(
    bannerUrl || selectedEvent?.bannerUrl || ''
  );
  const bannerInputRef = useRef<HTMLInputElement>(null);

  // Timeline dates (default schedule for new event creation)
  const [defaultSchedule] = useState(() => getDefaultTimelineSchedule());
  const [submissionStartAt, setSubmissionStartAt] = useState(() =>
    selectedEvent?.submissionStartAt ? formatDateForInput(selectedEvent.submissionStartAt) : defaultSchedule.submissionStartAt
  );
  const [submissionEndAt, setSubmissionEndAt] = useState(() =>
    selectedEvent?.submissionEndAt ? formatDateForInput(selectedEvent.submissionEndAt) : defaultSchedule.submissionEndAt
  );
  const [judgingStartAt, setJudgingStartAt] = useState(() =>
    selectedEvent?.judgingStartAt ? formatDateForInput(selectedEvent.judgingStartAt) : defaultSchedule.judgingStartAt
  );
  const [judgingEndAt, setJudgingEndAt] = useState(() =>
    selectedEvent?.judgingEndAt ? formatDateForInput(selectedEvent.judgingEndAt) : defaultSchedule.judgingEndAt
  );
  const [votingStartAt, setVotingStartAt] = useState(() =>
    selectedEvent?.votingStartAt ? formatDateForInput(selectedEvent.votingStartAt) : defaultSchedule.votingStartAt
  );
  const [votingEndAt, setVotingEndAt] = useState(() =>
    selectedEvent?.votingEndAt ? formatDateForInput(selectedEvent.votingEndAt) : defaultSchedule.votingEndAt
  );
  const [resultAnnouncementAt, setResultAnnouncementAt] = useState(() =>
    selectedEvent?.resultAnnouncementAt ? formatDateForInput(selectedEvent.resultAnnouncementAt) : defaultSchedule.resultAnnouncementAt
  );

  // Scoring Criteria State
  const [criteriaList, setCriteriaList] = useState<Array<{
    id?: string;
    name: string;
    description: string;
    maxScore: number | string;
    weight: number | string;
    displayOrder: number;
  }>>(() => {
    const existing = selectedEvent?.criteria || selectedEvent?.eventCriteria;
    if (existing && existing.length > 0) {
      return existing.map((c, i) => ({
        id: c.id,
        name: c.name || '',
        description: c.description || '',
        maxScore: c.maxScore ?? 10,
        weight: c.weight ?? 1,
        displayOrder: c.displayOrder ?? i + 1,
      }));
    }
    return [
      { name: '', description: '', maxScore: 10, weight: 1, displayOrder: 1 },
    ];
  });

  const [submitting, setSubmitting] = useState(false);

  // Synchronize state during render if selectedEvent prop changes
  const [prevEventId, setPrevEventId] = useState(selectedEvent?.id);
  if (selectedEvent?.id !== prevEventId) {
    setPrevEventId(selectedEvent?.id);
    setTitle(selectedEvent?.title || '');
    setDescription(selectedEvent?.description || '');
    setRules(selectedEvent?.rules || '');
    setPrize(selectedEvent?.prize || '');
    setMaxVote(selectedEvent?.maxVote || 1);
    setStatus((selectedEvent?.status as EventStatus) || 'Draft');
    setIsFeatured(Boolean(selectedEvent?.isFeatured));
    setBannerPreviewUrl(selectedEvent?.bannerUrl || '');
    setSubmissionStartAt(selectedEvent ? formatDateForInput(selectedEvent.submissionStartAt) : defaultSchedule.submissionStartAt);
    setSubmissionEndAt(selectedEvent ? formatDateForInput(selectedEvent.submissionEndAt) : defaultSchedule.submissionEndAt);
    setJudgingStartAt(selectedEvent ? formatDateForInput(selectedEvent.judgingStartAt) : defaultSchedule.judgingStartAt);
    setJudgingEndAt(selectedEvent ? formatDateForInput(selectedEvent.judgingEndAt) : defaultSchedule.judgingEndAt);
    setVotingStartAt(selectedEvent ? formatDateForInput(selectedEvent.votingStartAt) : defaultSchedule.votingStartAt);
    setVotingEndAt(selectedEvent ? formatDateForInput(selectedEvent.votingEndAt) : defaultSchedule.votingEndAt);
    setResultAnnouncementAt(selectedEvent ? formatDateForInput(selectedEvent.resultAnnouncementAt) : defaultSchedule.resultAnnouncementAt);

    const existing = selectedEvent?.criteria || selectedEvent?.eventCriteria;
    if (existing && existing.length > 0) {
      setCriteriaList(existing.map((c, i) => ({
        id: c.id,
        name: c.name || '',
        description: c.description || '',
        maxScore: c.maxScore ?? 10,
        weight: c.weight ?? 1,
        displayOrder: c.displayOrder ?? i + 1,
      })));
    }
  }

  // Whether the parent already preloaded the criteria, so we skip the extra fetch.
  // Derived as a boolean (not the array itself) to keep the effect stable when the
  // parent re-creates the criteria arrays on every render.
  const hasPreloadedCriteria = Boolean(selectedEvent?.criteria?.length || selectedEvent?.eventCriteria?.length);

  // Fetch criteria from backend if editing and criteria not preloaded
  useEffect(() => {
    if (selectedEvent?.id && !hasPreloadedCriteria) {
      eventCriteriaService.getEventCriteria(selectedEvent.id)
        .then((data) => {
          if (data && data.length > 0) {
            setCriteriaList(data.map((c, i) => ({
              id: c.id,
              name: c.name || '',
              description: c.description || '',
              maxScore: c.maxScore ?? 10,
              weight: c.weight ?? 1,
              displayOrder: c.displayOrder ?? i + 1,
            })));
          }
        })
        .catch(() => {});
    }
  }, [selectedEvent?.id, hasPreloadedCriteria]);

  // Calculate backend milestone locks and active stages matching UpdateEventCommandValidator.cs
  const now = new Date();
  const nowTime = now.getTime();

  // Helper to parse ISO or input string to getTime()
  const getTime = (dStr?: string | null) => (dStr ? new Date(dStr).getTime() : 0);

  // Original existing event dates if editing
  const origSubmissionStart = selectedEvent ? getTime(selectedEvent.submissionStartAt) : 0;
  const origSubmissionEnd = selectedEvent ? getTime(selectedEvent.submissionEndAt) : 0;
  const origJudgingStart = selectedEvent ? getTime(selectedEvent.judgingStartAt) : 0;
  const origJudgingEnd = selectedEvent ? getTime(selectedEvent.judgingEndAt) : 0;
  const origVotingStart = selectedEvent ? getTime(selectedEvent.votingStartAt) : 0;
  const origVotingEnd = selectedEvent ? getTime(selectedEvent.votingEndAt) : 0;
  const origResultAnnouncement = selectedEvent ? getTime(selectedEvent.resultAnnouncementAt) : 0;

  // Milestone passed locks (<= now)
  const isSubmissionStartPassed = isEditing && origSubmissionStart > 0 && origSubmissionStart <= nowTime;
  const isSubmissionEndPassed = isEditing && origSubmissionEnd > 0 && origSubmissionEnd <= nowTime;
  const isJudgingStartPassed = isEditing && origJudgingStart > 0 && origJudgingStart <= nowTime;
  const isJudgingEndPassed = isEditing && origJudgingEnd > 0 && origJudgingEnd <= nowTime;
  const isVotingStartPassed = isEditing && origVotingStart > 0 && origVotingStart <= nowTime;
  const isVotingEndPassed = isEditing && origVotingEnd > 0 && origVotingEnd <= nowTime;
  const isResultAnnouncementPassed = isEditing && origResultAnnouncement > 0 && origResultAnnouncement <= nowTime;

  // Active stage flags (start <= now < end)
  const isSubmissionActive = isEditing && origSubmissionStart > 0 && origSubmissionStart <= nowTime && nowTime < origSubmissionEnd;
  const isJudgingActive = isEditing && origJudgingStart > 0 && origJudgingStart <= nowTime && nowTime < origJudgingEnd;
  const isVotingActive = isEditing && origVotingStart > 0 && origVotingStart <= nowTime && nowTime < origVotingEnd;
  const isResultAnnouncementPending = isEditing && origVotingEnd > 0 && origVotingEnd <= nowTime && nowTime < origResultAnnouncement;

  const isEventEnded = isEditing && (status === 'Ended' || isResultAnnouncementPassed);

  // Criteria can only be edited before judging starts
  const isCriteriaLocked = useMemo(() => {
    if (!isEditing || !selectedEvent) return false;
    const normalizedStatus = normalizeEventStatus(status);
    const normalizedOrigStatus = normalizeEventStatus(selectedEvent.status);
    const isJudgingOrLaterStatus =
      normalizedStatus === 'Judging' ||
      normalizedStatus === 'Ended' ||
      normalizedOrigStatus === 'Judging' ||
      normalizedOrigStatus === 'Ended';

    return Boolean(isJudgingStartPassed || isJudgingActive || isJudgingEndPassed || isJudgingOrLaterStatus);
  }, [isEditing, selectedEvent, status, isJudgingStartPassed, isJudgingActive, isJudgingEndPassed]);

  const handleAddCriterion = () => {
    if (isCriteriaLocked) {
      toast.error(
        isVie
          ? 'Không thể thêm tiêu chí chấm điểm sau khi giai đoạn chấm thi đã bắt đầu.'
          : 'Scoring criteria cannot be added after the judging stage has started.'
      );
      return;
    }
    setCriteriaList((prev) => [
      ...prev,
      {
        name: '',
        description: '',
        maxScore: 10,
        weight: 1,
        displayOrder: prev.length + 1,
      },
    ]);
  };

  const handleRemoveCriterion = (index: number) => {
    if (isCriteriaLocked) {
      toast.error(
        isVie
          ? 'Không thể xóa tiêu chí chấm điểm sau khi giai đoạn chấm thi đã bắt đầu.'
          : 'Scoring criteria cannot be removed after the judging stage has started.'
      );
      return;
    }
    if (criteriaList.length <= 1) {
      toast.error(
        isVie
          ? 'Sự kiện phải có ít nhất một tiêu chí chấm điểm.'
          : 'Event must have at least one scoring criterion.'
      );
      return;
    }
    setCriteriaList((prev) => prev.filter((_, i) => i !== index));
  };

  const handleCriterionChange = (
    index: number,
    field: 'name' | 'description' | 'maxScore' | 'weight',
    value: string | number
  ) => {
    if (isCriteriaLocked) return;
    setCriteriaList((prev) =>
      prev.map((c, i) => (i === index ? { ...c, [field]: value } : c))
    );
  };

  const handleBannerFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error(
        isVie
          ? 'Vui lòng chọn tệp hình ảnh (PNG, JPG, WEBP).'
          : 'Please select an image file (PNG, JPG, WEBP).'
      );
      return;
    }

    if (file.size > 25 * 1024 * 1024) {
      toast.error(
        isVie
          ? 'Kích thước hình ảnh phải nhỏ hơn 25MB.'
          : 'Image size must be less than 25MB.'
      );
      return;
    }

    setBannerFile(file);
    const preview = URL.createObjectURL(file);
    setBannerPreviewUrl(preview);
  };

  const handleSaveDraft = async () => {
    await performSave(true);
  };

  // Helper to check if an input field value was actually modified by the user compared to original formatted date
  const isFieldChanged = (currentInputStr: string, origIsoStr?: string | null): boolean => {
    if (!origIsoStr) return false;
    const origFormatted = formatDateForInput(origIsoStr);
    return currentInputStr.trim() !== origFormatted.trim();
  };

  // Validate timeline transitions matching 1:1 backend UpdateEventCommandValidator.cs & CreateEventCommandValidator.cs
  const validateTimelineTransitions = (): string[] => {
    const errors: string[] = [];

    const subStart = getTime(submissionStartAt);
    const subEnd = getTime(submissionEndAt);
    const judgStart = getTime(judgingStartAt);
    const judgEnd = getTime(judgingEndAt);
    const votStart = getTime(votingStartAt);
    const votEnd = getTime(votingEndAt);
    const resAnn = getTime(resultAnnouncementAt);

    if (isEditing && selectedEvent) {
      // 1. Milestones that have already started or passed cannot be modified
      if (origSubmissionStart <= nowTime && isFieldChanged(submissionStartAt, selectedEvent.submissionStartAt)) {
        errors.push(
          isVie
            ? 'Thời gian bắt đầu nộp bài đã bắt đầu hoặc trôi qua nên không thể chỉnh sửa.'
            : 'Submission start time has already started or passed and cannot be modified.'
        );
      }
      if (origSubmissionEnd <= nowTime && isFieldChanged(submissionEndAt, selectedEvent.submissionEndAt)) {
        errors.push(
          isVie
            ? 'Hạn nộp bài đã trôi qua nên không thể chỉnh sửa.'
            : 'Submission end time has already passed and cannot be modified.'
        );
      }
      if (origJudgingStart <= nowTime && isFieldChanged(judgingStartAt, selectedEvent.judgingStartAt)) {
        errors.push(
          isVie
            ? 'Thời gian bắt đầu chấm điểm đã bắt đầu hoặc trôi qua nên không thể chỉnh sửa.'
            : 'Judging start time has already started or passed and cannot be modified.'
        );
      }
      if (origJudgingEnd <= nowTime && isFieldChanged(judgingEndAt, selectedEvent.judgingEndAt)) {
        errors.push(
          isVie
            ? 'Hạn chấm điểm đã trôi qua nên không thể chỉnh sửa.'
            : 'Judging end time has already passed and cannot be modified.'
        );
      }
      if (origVotingStart <= nowTime && isFieldChanged(votingStartAt, selectedEvent.votingStartAt)) {
        errors.push(
          isVie
            ? 'Thời gian bắt đầu bình chọn đã bắt đầu hoặc trôi qua nên không thể chỉnh sửa.'
            : 'Voting start time has already started or passed and cannot be modified.'
        );
      }
      if (origVotingEnd <= nowTime && isFieldChanged(votingEndAt, selectedEvent.votingEndAt)) {
        errors.push(
          isVie
            ? 'Hạn bình chọn đã trôi qua nên không thể chỉnh sửa.'
            : 'Voting end time has already passed and cannot be modified.'
        );
      }
      if (origResultAnnouncement <= nowTime && isFieldChanged(resultAnnouncementAt, selectedEvent.resultAnnouncementAt)) {
        errors.push(
          isVie
            ? 'Thời gian công bố kết quả đã trôi qua nên không thể chỉnh sửa.'
            : 'Result announcement time has already passed and cannot be modified.'
        );
      }

      // 2. Active phase end times can only be extended, not shortened
      if (isSubmissionActive && isFieldChanged(submissionEndAt, selectedEvent.submissionEndAt) && subEnd < origSubmissionEnd) {
        errors.push(
          isVie
            ? 'Giai đoạn nộp bài đang diễn ra; chỉ có thể gia hạn thêm thời gian kết thúc, không thể rút ngắn.'
            : 'The submission phase is currently active; its end time can only be extended, not shortened.'
        );
      }
      if (isJudgingActive && isFieldChanged(judgingEndAt, selectedEvent.judgingEndAt) && judgEnd < origJudgingEnd) {
        errors.push(
          isVie
            ? 'Giai đoạn chấm điểm đang diễn ra; chỉ có thể gia hạn thêm thời gian kết thúc, không thể rút ngắn.'
            : 'The judging phase is currently active; its end time can only be extended, not shortened.'
        );
      }
      if (isVotingActive && isFieldChanged(votingEndAt, selectedEvent.votingEndAt) && votEnd < origVotingEnd) {
        errors.push(
          isVie
            ? 'Giai đoạn bình chọn đang diễn ra; chỉ có thể gia hạn thêm thời gian kết thúc, không thể rút ngắn.'
            : 'The voting phase is currently active; its end time can only be extended, not shortened.'
        );
      }
      if (isResultAnnouncementPending && isFieldChanged(resultAnnouncementAt, selectedEvent.resultAnnouncementAt) && resAnn < origResultAnnouncement) {
        errors.push(
          isVie
            ? 'Giai đoạn công bố kết quả đang chờ; chỉ có thể dời lùi thời gian công bố, không thể rút ngắn.'
            : 'The result announcement phase is currently pending; announcement time can only be extended or postponed, not shortened.'
        );
      }

      // 3. Future stage dates must stay in the future
      if (origSubmissionStart > nowTime && subStart <= nowTime) {
        errors.push(
          isVie
            ? 'Thời gian bắt đầu nộp bài mới phải nằm ở tương lai.'
            : 'The new submission start time must be in the future.'
        );
      }
      if (origSubmissionEnd > nowTime && subEnd <= nowTime) {
        errors.push(
          isVie
            ? 'Hạn nộp bài mới phải nằm ở tương lai.'
            : 'The new submission end time must be in the future.'
        );
      }
      if (origJudgingStart > nowTime && judgStart <= nowTime) {
        errors.push(
          isVie
            ? 'Thời gian bắt đầu chấm điểm mới phải nằm ở tương lai.'
            : 'The new judging start time must be in the future.'
        );
      }
      if (origJudgingEnd > nowTime && judgEnd <= nowTime) {
        errors.push(
          isVie
            ? 'Hạn chấm điểm mới phải nằm ở tương lai.'
            : 'The new judging end time must be in the future.'
        );
      }
      if (origVotingStart > nowTime && votStart <= nowTime) {
        errors.push(
          isVie
            ? 'Thời gian bắt đầu bình chọn mới phải nằm ở tương lai.'
            : 'The new voting start time must be in the future.'
        );
      }
      if (origVotingEnd > nowTime && votEnd <= nowTime) {
        errors.push(
          isVie
            ? 'Hạn bình chọn mới phải nằm ở tương lai.'
            : 'The new voting end time must be in the future.'
        );
      }
      if (origResultAnnouncement > nowTime && resAnn <= nowTime) {
        errors.push(
          isVie
            ? 'Thời gian công bố kết quả mới phải nằm ở tương lai.'
            : 'The new result announcement time must be in the future.'
        );
      }
    }

    // 4. Strict sequential ordering (Create & Update)
    if (subEnd <= subStart) {
      errors.push(
        isVie
          ? 'Hạn nộp bài phải diễn ra sau thời gian bắt đầu nộp bài.'
          : 'Submission end time must be after submission start time.'
      );
    }
    if (judgStart <= subEnd) {
      errors.push(
        isVie
          ? 'Thời gian bắt đầu chấm điểm phải diễn ra sau hạn nộp bài.'
          : 'Judging start time must be after submission end time.'
      );
    }
    if (judgEnd <= judgStart) {
      errors.push(
        isVie
          ? 'Hạn chấm điểm phải diễn ra sau thời gian bắt đầu chấm điểm.'
          : 'Judging end time must be after judging start time.'
      );
    }
    if (votStart <= judgEnd) {
      errors.push(
        isVie
          ? 'Thời gian bắt đầu bình chọn phải diễn ra sau hạn chấm điểm.'
          : 'Voting start time must be after judging end time.'
      );
    }
    if (votEnd <= votStart) {
      errors.push(
        isVie
          ? 'Hạn bình chọn phải diễn ra sau thời gian bắt đầu bình chọn.'
          : 'Voting end time must be after voting start time.'
      );
    }
    if (resAnn <= votEnd) {
      errors.push(
        isVie
          ? 'Thời gian công bố kết quả phải diễn ra sau hạn bình chọn.'
          : 'Result announcement time must be after voting end time.'
      );
    }

    return errors;
  };

  const performSave = async (isDraft = false) => {
    if (!title.trim()) {
      toast.error(isVie ? 'Tiêu đề sự kiện không được để trống!' : 'Event title is required!');
      return;
    }

    if (!isDraft) {
      if (maxVote <= 0) {
        toast.error(isVie ? 'Số lượt bình chọn tối đa phải lớn hơn 0.' : 'Max vote must be greater than 0.');
        return;
      }

      // Run backend validation checks
      const validationErrors = validateTimelineTransitions();
      if (validationErrors.length > 0) {
        toast.error(validationErrors[0]);
        return;
      }
    }

    setSubmitting(true);

    try {
      let finalBannerUrl = bannerPreviewUrl;
      if (bannerFile) {
        try {
          finalBannerUrl = await creatorProfileService.uploadArtworkImage(
            bannerFile,
            isVie ? 'Đang tải ảnh bìa sự kiện lên' : 'Uploading event banner image'
          );
        } catch {
          // Keep bannerPreviewUrl if upload endpoint fails in dev
        }
      }

      const formatIsoUtc = (inputStr: string, origIsoStr?: string | null): string => {
        if (origIsoStr && !isFieldChanged(inputStr, origIsoStr)) {
          return origIsoStr;
        }
        const d = new Date(inputStr);
        return isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
      };

      const currentStatus = normalizeEventStatus(status);
      const isCurrentDraft = currentStatus === 'Draft';
      const subStartMs = new Date(submissionStartAt).getTime();
      const publishedStatus = !isNaN(subStartMs) && subStartMs > Date.now() ? 2 : 3;
      const resolvedStatus = isDraft
        ? 1
        : !isEditing || isCurrentDraft || currentStatus === 'Open' || currentStatus === 'Upcoming'
          ? publishedStatus
          : toEventStatusEnumValue(currentStatus);

      const payload = {
        title: title.trim(),
        description: description.trim(),
        bannerUrl: finalBannerUrl || null,
        rules: rules.trim() || null,
        prize: prize.trim() || null,
        maxVote: Number(maxVote) > 0 ? Number(maxVote) : 1,
        status: resolvedStatus,
        isFeatured,
        submissionStartAt: formatIsoUtc(submissionStartAt, selectedEvent?.submissionStartAt),
        submissionEndAt: formatIsoUtc(submissionEndAt, selectedEvent?.submissionEndAt),
        judgingStartAt: formatIsoUtc(judgingStartAt, selectedEvent?.judgingStartAt),
        judgingEndAt: formatIsoUtc(judgingEndAt, selectedEvent?.judgingEndAt),
        votingStartAt: formatIsoUtc(votingStartAt, selectedEvent?.votingStartAt),
        votingEndAt: formatIsoUtc(votingEndAt, selectedEvent?.votingEndAt),
        resultAnnouncementAt: formatIsoUtc(resultAnnouncementAt, selectedEvent?.resultAnnouncementAt),
        criteria: criteriaList
          .filter((c) => c.name.trim().length > 0)
          .map((c, i) => ({
            id: c.id,
            name: c.name.trim(),
            description: c.description.trim() || undefined,
            maxScore: Number(c.maxScore) > 0 ? Number(c.maxScore) : 10,
            weight: Number(c.weight) > 0 ? Number(c.weight) : 1,
            displayOrder: i + 1,
          })),
        eventCriteria: criteriaList
          .filter((c) => c.name.trim().length > 0)
          .map((c, i) => ({
            id: c.id,
            name: c.name.trim(),
            description: c.description.trim() || undefined,
            maxScore: Number(c.maxScore) > 0 ? Number(c.maxScore) : 10,
            weight: Number(c.weight) > 0 ? Number(c.weight) : 1,
            displayOrder: i + 1,
          })),
      };

      let savedData: EventListItemDto;
      if (isEditing && selectedEvent) {
        const updated = await eventService.update(selectedEvent.id, payload as unknown as Record<string, unknown>);
        if (!updated || !updated.id) {
          throw new Error('Failed to update event: backend returned invalid response.');
        }
        savedData = {
          id: updated.id,
          title: updated.title,
          description: updated.description,
          bannerUrl: updated.bannerUrl ?? null,
          rules: updated.rules ?? null,
          prize: updated.prize ?? null,
          maxVote: updated.maxVote,
          status: updated.status,
          isFeatured: updated.isFeatured,
          submissionStartAt: updated.submissionStartAt,
          submissionEndAt: updated.submissionEndAt,
          judgingStartAt: updated.judgingStartAt,
          judgingEndAt: updated.judgingEndAt,
          votingStartAt: updated.votingStartAt,
          votingEndAt: updated.votingEndAt,
          resultAnnouncementAt: updated.resultAnnouncementAt,
          submissionCount: updated.submissionCount ?? selectedEvent.submissionCount ?? 0,
          totalVoteCount: updated.totalVoteCount ?? selectedEvent.totalVoteCount ?? 0,
          createdAt: updated.createdAt || selectedEvent.createdAt,
          updatedAt: updated.updatedAt || new Date().toISOString(),
        };
        toast.success(
          isDraft
            ? (isVie ? `Đã lưu bản nháp "${title}" thành công!` : `Draft "${title}" saved successfully!`)
            : (isVie ? `Đã cập nhật sự kiện "${title}" thành công!` : `Event "${title}" updated successfully!`)
        );
      } else {
        const created = await eventService.create(payload as unknown as Record<string, unknown>);
        if (!created || !created.id) {
          throw new Error('Failed to create event: backend returned invalid response.');
        }
        savedData = {
          id: created.id,
          title: created.title,
          description: created.description,
          bannerUrl: created.bannerUrl ?? null,
          rules: created.rules ?? null,
          prize: created.prize ?? null,
          maxVote: created.maxVote,
          status: created.status,
          isFeatured: created.isFeatured,
          submissionStartAt: created.submissionStartAt,
          submissionEndAt: created.submissionEndAt,
          judgingStartAt: created.judgingStartAt,
          judgingEndAt: created.judgingEndAt,
          votingStartAt: created.votingStartAt,
          votingEndAt: created.votingEndAt,
          resultAnnouncementAt: created.resultAnnouncementAt,
          submissionCount: created.submissionCount ?? 0,
          totalVoteCount: created.totalVoteCount ?? 0,
          createdAt: created.createdAt || new Date().toISOString(),
          updatedAt: created.updatedAt,
        };
        toast.success(
          isDraft
            ? (isVie ? `Đã lưu bản nháp "${title}" thành công!` : `Draft "${title}" saved to backend!`)
            : (isVie ? `Đã tạo sự kiện mới "${title}" thành công!` : `New event "${title}" created successfully!`)
        );
      }

      onSaveSuccess(savedData);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : (isVie ? 'Không thể lưu sự kiện.' : 'Failed to save event.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await performSave(false);
  };

  const timelineFields = [
    {
      key: 'submissionStartAt',
      label: isVie ? 'Bắt đầu nộp bài' : 'Submission Start',
      value: submissionStartAt,
      onChange: setSubmissionStartAt,
      passed: isSubmissionStartPassed,
      active: isSubmissionActive,
      extendable: false,
      extendLabel: '',
      disabled: isSubmissionStartPassed || isEventEnded,
      min: undefined,
      fullWidth: false,
    },
    {
      key: 'submissionEndAt',
      label: isVie ? 'Hạn nộp bài' : 'Submission Deadline',
      value: submissionEndAt,
      onChange: setSubmissionEndAt,
      passed: isSubmissionEndPassed,
      active: isSubmissionActive,
      extendable: isSubmissionActive,
      extendLabel: isVie ? 'Chỉ gia hạn thêm' : 'Extendable Only',
      disabled: isSubmissionEndPassed || isEventEnded,
      min: isSubmissionActive ? formatDateForInput(selectedEvent?.submissionEndAt) : undefined,
      fullWidth: false,
    },
    {
      key: 'judgingStartAt',
      label: isVie ? 'Bắt đầu chấm điểm' : 'Judging Start',
      value: judgingStartAt,
      onChange: setJudgingStartAt,
      passed: isJudgingStartPassed,
      active: isJudgingActive,
      extendable: false,
      extendLabel: '',
      disabled: isJudgingStartPassed || isEventEnded,
      min: undefined,
      fullWidth: false,
    },
    {
      key: 'judgingEndAt',
      label: isVie ? 'Hạn chấm điểm' : 'Judging Deadline',
      value: judgingEndAt,
      onChange: setJudgingEndAt,
      passed: isJudgingEndPassed,
      active: isJudgingActive,
      extendable: isJudgingActive,
      extendLabel: isVie ? 'Chỉ gia hạn thêm' : 'Extendable Only',
      disabled: isJudgingEndPassed || isEventEnded,
      min: isJudgingActive ? formatDateForInput(selectedEvent?.judgingEndAt) : undefined,
      fullWidth: false,
    },
    {
      key: 'votingStartAt',
      label: isVie ? 'Bắt đầu bình chọn' : 'Public Voting Start',
      value: votingStartAt,
      onChange: setVotingStartAt,
      passed: isVotingStartPassed,
      active: isVotingActive,
      extendable: false,
      extendLabel: '',
      disabled: isVotingStartPassed || isEventEnded,
      min: undefined,
      fullWidth: false,
    },
    {
      key: 'votingEndAt',
      label: isVie ? 'Kết thúc bình chọn' : 'Public Voting End',
      value: votingEndAt,
      onChange: setVotingEndAt,
      passed: isVotingEndPassed,
      active: isVotingActive,
      extendable: isVotingActive,
      extendLabel: isVie ? 'Chỉ gia hạn thêm' : 'Extendable Only',
      disabled: isVotingEndPassed || isEventEnded,
      min: isVotingActive ? formatDateForInput(selectedEvent?.votingEndAt) : undefined,
      fullWidth: false,
    },
    {
      key: 'resultAnnouncementAt',
      label: isVie ? 'Ngày công bố kết quả' : 'Result Announcement Date',
      value: resultAnnouncementAt,
      onChange: setResultAnnouncementAt,
      passed: isResultAnnouncementPassed || isEventEnded,
      active: false,
      extendable: isResultAnnouncementPending,
      extendLabel: isVie ? 'Chỉ dời lùi lịch' : 'Postponable Only',
      disabled: isResultAnnouncementPassed || isEventEnded,
      min: isResultAnnouncementPending ? formatDateForInput(selectedEvent?.resultAnnouncementAt) : undefined,
      fullWidth: true,
    },
  ];

  return (
    <form onSubmit={handleSubmit} className="w-full max-w-4xl mx-auto space-y-5">
      {/* Form Header Card */}
      <div className="card panel space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="m-0 text-xl font-semibold tracking-tight" style={{ color: 'var(--ink)' }}>
                {isEditing
                  ? isVie
                    ? 'Cập nhật chi tiết cuộc thi'
                    : 'Update Contest Details'
                  : isVie
                    ? 'Tạo cuộc thi minh họa mới'
                    : 'Create New Illustration Contest'}
              </h2>
              {isEditing && (
                <StatusBadge
                  tone="n"
                  label={<span className="font-mono text-[11px]">ID: {selectedEvent?.id}</span>}
                />
              )}
            </div>
            <p className="mt-1 mb-0 text-[13px]" style={{ color: 'var(--muted)' }}>
              {isVie
                ? 'Thiết lập thông tin cuộc thi, cơ cấu giải thưởng, thời hạn nộp bài và ảnh bìa.'
                : 'Configure contest overview, prize structure, submission deadlines, and banner image.'}
            </p>
          </div>

          <button type="button" onClick={onCancelEdit} className="btn sm">
            <ArrowLeft size={14} />
            <span>{isVie ? 'Quay lại' : 'Back'}</span>
          </button>
        </div>

        {/* Stage / Ended Warning Banner */}
        {isEventEnded && (
          <div
            className="box flex items-start gap-3 text-xs"
            style={{
              background: 'var(--orange-soft)',
              borderColor: 'rgba(247, 144, 9, 0.35)',
              color: '#B54708',
            }}
          >
            <Lock size={16} className="shrink-0 mt-0.5" />
            <div>
              <strong className="font-semibold block mb-0.5">
                {isVie ? 'Cuộc thi đã hoàn thành / kết thúc' : 'Contest Completed / Ended'}
              </strong>
              <span style={{ color: '#7A2E0E' }}>
                {isVie
                  ? 'Cuộc thi này đã kết thúc hoặc đến giai đoạn công bố kết quả. Các mốc thời gian đã qua được khóa theo quy định hệ thống.'
                  : 'This contest has ended or reached the result announcement phase. Past stage dates are locked in accordance with backend constraints.'}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Section 1: Contest Banner & Core Fields */}
      <div className="card panel form">
        <div className="ph">
          <div>
            <h2 className="strong">{isVie ? 'Thông tin cơ bản & Ảnh bìa' : 'Basic Details & Banner'}</h2>
            <p className="sub m-0 mt-0.5">
              {isVie
                ? 'Tải ảnh bìa, nhập tiêu đề, mô tả, thể lệ và giải thưởng.'
                : 'Upload the contest banner, title, overview, rules, and prize structure.'}
            </p>
          </div>
        </div>

        {/* 1. Contest Banner Image */}
        <div className="field">
          <label>
            {isVie ? 'Ảnh bìa cuộc thi' : 'Contest Banner Image'} <span style={{ color: 'var(--red)' }}>*</span>
          </label>
          <input
            type="file"
            ref={bannerInputRef}
            onChange={handleBannerFileChange}
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="hidden"
          />

          {bannerPreviewUrl ? (
            <div
              className="relative aspect-[21/9] sm:aspect-[24/9] w-full rounded-xl overflow-hidden group"
              style={{ border: '1px solid var(--line)', background: '#F9FAFB' }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={bannerPreviewUrl}
                alt={isVie ? 'Xem trước ảnh bìa cuộc thi' : 'Contest Banner Preview'}
                className="size-full object-cover"
              />
              <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition flex items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => bannerInputRef.current?.click()}
                  className="btn primary sm"
                >
                  <ImageIcon size={14} />
                  <span>{isVie ? 'Đổi ảnh bìa' : 'Change Banner'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBannerFile(null);
                    setBannerPreviewUrl('');
                  }}
                  className="btn sm dangerfill"
                >
                  {isVie ? 'Xóa' : 'Remove'}
                </button>
              </div>
            </div>
          ) : (
            <div
              onClick={() => bannerInputRef.current?.click()}
              className="flex flex-col items-center justify-center py-9 px-6 rounded-xl border-2 border-dashed transition cursor-pointer hover:border-[var(--accent)]"
              style={{ borderColor: 'var(--line)', background: '#F9FAFB' }}
            >
              <div
                className="flex size-12 items-center justify-center rounded-full mb-3"
                style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                <MonitorUp size={22} />
              </div>
              <p className="m-0 text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                {isVie
                  ? 'Nhấn hoặc kéo thả ảnh bìa cuộc thi từ máy tính'
                  : 'Click or drag & drop contest banner from your PC'}
              </p>
              <p className="m-0 text-xs mt-1" style={{ color: 'var(--muted)' }}>
                {isVie
                  ? 'Kích thước khuyên dùng: 1920x800px (PNG, JPG, WEBP tối đa 25MB)'
                  : 'Recommended size: 1920x800px (PNG, JPG, WEBP up to 25MB)'}
              </p>
            </div>
          )}
        </div>

        {/* 2. Core Contest Fields */}
        <div className="field">
          <label>
            {isVie ? 'Tiêu đề sự kiện' : 'Event Title'} <span style={{ color: 'var(--red)' }}>*</span>
          </label>
          <input
            type="text"
            required
            maxLength={200}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={isVie ? 'VD: AURA 2026: Vượt qua giới hạn thị giác' : 'e.g. AURA 2026: Beyond the Visible'}
            className="inp"
          />
        </div>

        <div className="field">
          <label>
            {isVie ? 'Tổng quan & Mô tả sự kiện' : 'Event Overview & Description'}{' '}
            <span style={{ color: 'var(--red)' }}>*</span>
          </label>
          <textarea
            rows={4}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={
              isVie
                ? 'Mô tả chủ đề cuộc thi, định hướng sáng tạo và thông tin tổng quan…'
                : 'Describe the contest theme, creative guidelines, and overview…'
            }
            className="inp"
          />
        </div>

        <div className="field">
          <label>{isVie ? 'Thể lệ & Hướng dẫn nộp bài' : 'Contest Rules & Submission Guidelines'}</label>
          <textarea
            rows={4}
            value={rules}
            onChange={(e) => setRules(e.target.value)}
            placeholder={
              isVie
                ? 'Nêu rõ điều kiện tham gia, giới hạn bài dự thi và quy định bản quyền…'
                : 'Specify eligibility criteria, submission limits, and copyright rules…'
            }
            className="inp"
          />
        </div>

        <div className="field">
          <label>{isVie ? 'Cơ cấu giải thưởng & Vinh danh' : 'Prize Pool & Honors Structure'}</label>
          <input
            type="text"
            maxLength={1000}
            value={prize}
            onChange={(e) => setPrize(e.target.value)}
            placeholder={isVie ? 'VD: 120.000.000 VND · 6 Hạng mục' : 'e.g. 120,000,000 VND · 6 Categories'}
            className="inp"
          />
        </div>

        {/* 3. Configuration Settings */}
        <div className="frow items-end">
          <div className="field">
            <label>{isVie ? 'Số lượt bình chọn tối đa / người' : 'Max Votes Per User'}</label>
            <input
              type="number"
              min={1}
              max={100}
              value={maxVote}
              onChange={(e) => setMaxVote(Number(e.target.value))}
              className="inp"
            />
          </div>

          <label
            className="box soft flex items-center gap-2.5 cursor-pointer select-none mb-0"
            style={{ minHeight: 38, padding: '8px 12px' }}
          >
            <input
              type="checkbox"
              checked={isFeatured}
              onChange={(e) => setIsFeatured(e.target.checked)}
              className="size-4 rounded cursor-pointer"
              style={{ accentColor: 'var(--accent)' }}
            />
            <Sparkles size={15} style={{ color: 'var(--accent)' }} />
            <span className="text-[13px] font-medium" style={{ color: 'var(--ink)' }}>
              {isVie ? 'Ghim sự kiện nổi bật trên trang chủ' : 'Mark as Featured Contest on Homepage Carousel'}
            </span>
          </label>
        </div>
      </div>

      {/* Section 2: Event Stages & Timeline Schedules */}
      <div className="card panel space-y-4">
        <div className="ph">
          <div>
            <h2 className="strong flex items-center gap-2">
              <Calendar size={16} style={{ color: 'var(--accent)' }} />
              <span>{isVie ? 'Các giai đoạn & Lịch trình sự kiện' : 'Event Stages & Timeline Schedules'}</span>
            </h2>
            <p className="sub m-0 mt-0.5">
              {isVie
                ? 'Thứ tự bắt buộc: Bắt đầu nộp < Hạn nộp < Bắt đầu chấm < Hạn chấm < Bắt đầu bình chọn < Kết thúc bình chọn < Công bố kết quả.'
                : 'Sequential ordering enforced: Submission Start < Submission End < Judging Start < Judging End < Voting Start < Voting End < Result Announcement.'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {timelineFields.map((tf) => (
            <div key={tf.key} className={`field${tf.fullWidth ? ' sm:col-span-2' : ''}`}>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <label className="m-0">{tf.label}</label>
                {tf.passed ? (
                  <StatusBadge
                    tone="o"
                    label={
                      <span className="inline-flex items-center gap-1">
                        <Lock size={10} />
                        {isVie ? 'Đã qua (Khóa)' : 'Passed (Locked)'}
                      </span>
                    }
                  />
                ) : tf.extendable ? (
                  <StatusBadge
                    tone="b"
                    label={
                      <span className="inline-flex items-center gap-1">
                        <Clock size={10} />
                        {tf.extendLabel}
                      </span>
                    }
                  />
                ) : tf.active ? (
                  <StatusBadge
                    tone="g"
                    label={
                      <span className="inline-flex items-center gap-1">
                        <Clock size={10} />
                        {isVie ? 'Đang diễn ra' : 'Active Phase'}
                      </span>
                    }
                  />
                ) : null}
              </div>
              <input
                type="datetime-local"
                disabled={tf.disabled}
                min={tf.min}
                value={tf.value}
                onChange={(e) => tf.onChange(e.target.value)}
                className="inp"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Section 3: Scoring Criteria & Rubrics */}
      <div className="card panel space-y-4">
        <div className="ph">
          <div>
            <h2 className="strong flex items-center gap-2">
              <ListChecks size={16} style={{ color: 'var(--accent)' }} />
              <span>{isVie ? 'Tiêu chí chấm điểm & Thang đánh giá' : 'Event Scoring Criteria & Rubrics'}</span>
            </h2>
            <p className="sub m-0 mt-0.5">
              {isVie
                ? 'Thiết lập tiêu chí đánh giá và thang điểm cho Ban Giám Khảo trong giai đoạn chấm điểm.'
                : 'Configure evaluation criteria and rubrics for the Jury during the judging stage.'}
            </p>
          </div>

          {isCriteriaLocked ? (
            <StatusBadge
              tone="o"
              label={
                <span className="inline-flex items-center gap-1">
                  <Lock size={11} />
                  {isVie ? 'Đã khóa tiêu chí' : 'Criteria Locked'}
                </span>
              }
            />
          ) : (
            <button type="button" onClick={handleAddCriterion} className="btn sm">
              <Plus size={14} />
              <span>{isVie ? 'Thêm tiêu chí' : 'Add Criterion'}</span>
            </button>
          )}
        </div>

        {/* Warning if criteria is locked */}
        {isCriteriaLocked && (
          <div
            className="box flex items-start gap-2.5 text-xs"
            style={{
              background: 'var(--orange-soft)',
              borderColor: 'rgba(247, 144, 9, 0.35)',
              color: '#B54708',
            }}
          >
            <Lock size={15} className="shrink-0 mt-0.5" />
            <div>
              <p className="m-0 font-semibold">
                {isVie ? 'Đã khóa chỉnh sửa tiêu chí' : 'Criteria editing is locked'}
              </p>
              <p className="m-0 mt-0.5 text-[11px]" style={{ color: '#7A2E0E' }}>
                {isVie
                  ? 'Tiêu chí chấm điểm chỉ có thể chỉnh sửa trước khi giai đoạn chấm điểm bắt đầu để đảm bảo tính nhất quán khi chấm bài.'
                  : 'Evaluation criteria can only be modified before the judging stage begins. Once judging is active or has concluded, scoring criteria are read-only to ensure grading consistency.'}
              </p>
            </div>
          </div>
        )}

        {/* Summary pill */}
        <div className="box soft flex flex-wrap items-center gap-3 text-xs" style={{ padding: '10px 14px', color: 'var(--muted)' }}>
          <span>
            {isVie ? 'Tổng số tiêu chí:' : 'Total Criteria:'}{' '}
            <strong style={{ color: 'var(--ink)' }}>{criteriaList.length}</strong>
          </span>
          <span>·</span>
          <span>
            {isVie ? 'Tổng điểm tối đa:' : 'Max Score Total:'}{' '}
            <strong style={{ color: 'var(--ink)' }}>
              {criteriaList.reduce((sum, c) => sum + (Number(c.maxScore) || 0), 0)}
            </strong>
          </span>
          <span>·</span>
          <span>
            {isVie ? 'Tổng trọng số:' : 'Total Weight:'}{' '}
            <strong style={{ color: 'var(--accent)' }}>
              {criteriaList.reduce((sum, c) => sum + (Number(c.weight) || 0), 0).toFixed(2)}
            </strong>
          </span>
        </div>

        {/* Criteria items list */}
        <div className="space-y-3">
          {criteriaList.map((crit, idx) => (
            <div key={crit.id || `crit-${idx}`} className="box soft space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold flex items-center gap-2" style={{ color: 'var(--ink)' }}>
                  <span
                    className="size-5 rounded-full text-[11px] flex items-center justify-center font-mono font-semibold"
                    style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                  >
                    {idx + 1}
                  </span>
                  {isVie ? `Tiêu chí #${idx + 1}` : `Criterion #${idx + 1}`}
                </span>
                {criteriaList.length > 1 && !isCriteriaLocked && (
                  <button
                    type="button"
                    onClick={() => handleRemoveCriterion(idx)}
                    className="btn sm danger"
                    title={isVie ? 'Xóa tiêu chí này' : 'Remove this criterion'}
                  >
                    <Trash2 size={13} />
                    <span>{isVie ? 'Xóa' : 'Remove'}</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="field sm:col-span-6">
                  <label>
                    {isVie ? 'Tên tiêu chí' : 'Criterion Name'} <span style={{ color: 'var(--red)' }}>*</span>
                  </label>
                  <input
                    type="text"
                    required
                    disabled={isCriteriaLocked}
                    value={crit.name}
                    onChange={(e) => handleCriterionChange(idx, 'name', e.target.value)}
                    placeholder={isVie ? 'VD: Sáng tạo & Ý tưởng' : 'e.g. Creativity & Concept'}
                    className="inp"
                  />
                </div>

                <div className="field sm:col-span-3">
                  <label>{isVie ? 'Điểm tối đa' : 'Max Score'}</label>
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    step="any"
                    disabled={isCriteriaLocked}
                    value={crit.maxScore}
                    onChange={(e) => handleCriterionChange(idx, 'maxScore', e.target.value)}
                    className="inp"
                  />
                </div>

                <div className="field sm:col-span-3">
                  <label>{isVie ? 'Trọng số' : 'Weight'}</label>
                  <input
                    type="number"
                    min={0.01}
                    max={100}
                    step="any"
                    disabled={isCriteriaLocked}
                    value={crit.weight}
                    onChange={(e) => handleCriterionChange(idx, 'weight', e.target.value)}
                    className="inp"
                  />
                </div>

                <div className="field sm:col-span-12">
                  <label>{isVie ? 'Hướng dẫn chấm điểm & Mô tả' : 'Scoring Guide & Description'}</label>
                  <input
                    type="text"
                    disabled={isCriteriaLocked}
                    value={crit.description}
                    onChange={(e) => handleCriterionChange(idx, 'description', e.target.value)}
                    placeholder={
                      isVie
                        ? 'VD: Tính nguyên bản, kể chuyện bằng hình ảnh và mức độ bám sát chủ đề cuộc thi…'
                        : 'e.g. Originality, visual storytelling, and adherence to the contest theme…'
                    }
                    className="inp"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Footer Actions */}
      <div className="card panel flex flex-wrap items-center justify-end gap-2.5">
        {(!isEditing || String(status).toLowerCase() === 'draft' || String(status) === '1') && (
          <button
            type="button"
            onClick={handleSaveDraft}
            disabled={submitting}
            className="btn"
          >
            <Save size={14} />
            <span>{isVie ? 'Lưu bản nháp' : 'Save Draft'}</span>
          </button>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="btn primary"
        >
          <CheckCircle size={15} />
          <span>
            {submitting
              ? isVie
                ? 'Đang lưu…'
                : 'Saving…'
              : isEditing
                ? String(status).toLowerCase() === 'draft' || String(status) === '1'
                  ? isVie
                    ? 'Xuất bản cuộc thi'
                    : 'Publish Event'
                  : isVie
                    ? 'Cập nhật cuộc thi'
                    : 'Update Event'
                : isVie
                  ? 'Tạo cuộc thi'
                  : 'Create Event'}
          </span>
        </button>
      </div>
    </form>
  );
}
