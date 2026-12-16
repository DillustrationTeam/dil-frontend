'use client';

import { addonService, addonAllows, addonStage, addonMoney, type CreatorAddon } from '@/services/addon.service';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { HubConnectionBuilder } from '@microsoft/signalr';
import { signalRLogger } from '@/lib/signalr-logger';
import { X, AlertCircle, Sparkles, Loader2, Check, RefreshCw, Dice5, UploadCloud, Link2, Plus, FolderOpen, Maximize2 } from 'lucide-react';
import ReferenceLightboxModal from '@/components/modals/ReferenceLightboxModal';
import { aiService } from '@/features/ai-assistant/services/ai.service';
import { commissionService } from '@/services/commission.service';
import { validateReferenceFile, validateReferenceLink, type ReferenceType } from '@/lib/validation/link-validator';
import { creatorRateCardService, getPackageSlotInfo, RateCardPackage } from '@/features/creator-studio/services/creator-rate-card.service';
import { creatorProfileService } from '@/features/creator-studio/services/creator-profile.service';
import { CreatorTermsOverview } from '@/components/terms/CreatorTermsOverview';
import { useLanguage } from '@/context/language-context';
import { CreatorTermsDto } from '@/features/creator-studio/types/creator-profile.types';
import { aiReferenceSketchService } from '@/features/commission/services/ai-reference-sketch.service';
import type { LayoutHintDto, ReferenceSketchGenerationDto, ReferenceSketchImageDto, ReferenceSketchProgressEvent, ReferenceSketchQuotaDto, ReferenceSketchStatus } from '@/features/commission/types/ai-reference-sketch.types';
import { notificationHubUrl } from '@/features/notification/services/notification-hub';
import { extractErrorMessage, ensureFreshAccessToken } from '@/lib/api-client';
import { acquireBodyScrollLock } from '@/lib/body-scroll-lock';

const AI_SKETCH_STAGE_LABELS: Record<string, { vi: string; en: string }> = {
  policy_check: { vi: 'Đang kiểm tra yêu cầu…', en: 'Checking your request…' },
  writing_prompt: { vi: 'Đang lên phương án bố cục…', en: 'Planning layout options…' },
  generating: { vi: 'Đang phác thảo…', en: 'Sketching…' },
  done: { vi: 'Hoàn tất', en: 'Done' },
};
const aiSketchStageLabel = (stage: string | null, isVie: boolean) => {
  const entry = stage ? AI_SKETCH_STAGE_LABELS[stage] : undefined;
  if (entry) return isVie ? entry.vi : entry.en;
  return isVie ? 'Đang xử lý…' : 'Processing…';
};

const buildSchema = (isVie: boolean) => z.object({
  title: z.string().trim()
    .min(1, isVie ? 'Nhập tên dự án.' : 'Enter a project name.')
    .max(200, isVie ? 'Tên dự án quá dài (tối đa 200 ký tự).' : 'Project name is too long (max 200 characters).'),
  description: z.string().trim().min(1, isVie ? 'Vui lòng nhập mô tả chi tiết yêu cầu đặt vẽ.' : 'Please describe your commission request.'),
  deadlineAt: z.string().optional(),
  voucherCode: z.string().trim().max(50, isVie ? 'Mã giảm giá quá dài.' : 'Voucher code is too long.').optional(),
});
type Form = z.infer<ReturnType<typeof buildSchema>>;

const money = (value: number) => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(value);
const field = 'w-full px-3.5 py-2.5 bg-[#F9FAFB] rounded-lg border border-[#E7E9EE] text-[#0B0D12] text-xs font-medium placeholder:text-[#98A2B3] focus:outline-none focus:border-[#882221] focus:bg-white transition-colors';
const label = 'block text-[11px] uppercase font-semibold tracking-wider text-[#5C6578]';
// Minimum description length before the AI sketch and layout-hint buttons can run.
const MIN_AI_BRIEF_LENGTH = 30;

export default function CreateCommissionModal({ creatorId, creatorName, onClose, initialPackageId, initialTerms }: { creatorId: string; creatorName: string; onClose: () => void; initialPackageId?: string; initialTerms?: CreatorTermsDto | null }) {
  const router = useRouter();
  const { lang } = useLanguage();
  const isVie = lang === 'VIE';
  /** Chọn chuỗi theo ngôn ngữ đang bật (VIE/ENG). */
  const tx = useCallback((vi: string, en: string) => (isVie ? vi : en), [isVie]);
  const dialogRef = useRef<HTMLDivElement>(null);
  const [packages, setPackages] = useState<RateCardPackage[]>([]);
  const [loadingPackages, setLoadingPackages] = useState(true);
  const [selectedPackageId, setSelectedPackageId] = useState(initialPackageId || '');
  const [licenseType, setLicenseType] = useState<'Personal' | 'Commercial'>('Personal');
  const [terms, setTerms] = useState<CreatorTermsDto | null>(initialTerms ?? null);
  const [step, setStep] = useState<1 | 2>(1);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const [acceptedCreatorTerms, setAcceptedCreatorTerms] = useState(false);
  const [termsError, setTermsError] = useState<string | null>(null);
  const [packageError, setPackageError] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [aiBriefing, setAiBriefing] = useState(false);
  const [aiSuggestion, setAiSuggestion] = useState<string | null>(null);
  const [isRandomIdea, setIsRandomIdea] = useState(false);

  // AI phác thảo bố cục reference (AI Reference Sketch) — docs/ai-reference/PLAN.md
  const [layoutHint, setLayoutHint] = useState('');
  // Ô "Để creator tự freestyle" đã bỏ khỏi form; đơn mới luôn gửi isFreestyle = false.
  const isFreestyle = false;
  const [quota, setQuota] = useState<ReferenceSketchQuotaDto | null>(null);
  const [quotaError, setQuotaError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [generationId, setGenerationId] = useState<string | null>(null);
  const [genStatus, setGenStatus] = useState<ReferenceSketchStatus | null>(null);
  const [genStage, setGenStage] = useState<string | null>(null);
  const [genPercent, setGenPercent] = useState(0);
  const [genError, setGenError] = useState<string | null>(null);
  const [genBlockReason, setGenBlockReason] = useState<{ vi: string; en: string } | null>(null);
  const [aiImages, setAiImages] = useState<ReferenceSketchImageDto[]>([]);
  const [aiPreview, setAiPreview] = useState<{ url: string; label: string } | null>(null);
  const [selectedAiImageIds, setSelectedAiImageIds] = useState<string[]>([]);
  const [layoutHints, setLayoutHints] = useState<LayoutHintDto[] | null>(null);
  const [hintsLoading, setHintsLoading] = useState(false);
  const [hintsError, setHintsError] = useState<string | null>(null);
  const generationIdRef = useRef<string | null>(null);
  const lastAiEventAtRef = useRef(0);
  const aiPollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // Set when an AI button sends the user to the description field because it is too short.
  const [briefNudge, setBriefNudge] = useState(false);
  const [briefHighlight, setBriefHighlight] = useState(false);
  const briefHighlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (briefHighlightTimerRef.current) clearTimeout(briefHighlightTimerRef.current);
  }, []);

  // States & handlers cho Tệp & Liên kết tham khảo (Reference Materials / Ref)
  interface ReferenceItem {
    id: string;
    url: string;
    name: string;
    size?: number;
    type: ReferenceType;
    isUploading?: boolean;
  }
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [referenceItems, setReferenceItems] = useState<ReferenceItem[]>([]);
  const [linkInput, setLinkInput] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);
  const [isUploadingFile, setIsUploadingFile] = useState(false);

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    if (referenceItems.length + selectedAiImageIds.length + files.length > 10) {
      setLinkError(tx('Chỉ được đính kèm tối đa 10 tệp/liên kết tham chiếu (kể cả ảnh AI đã chọn) cho một đơn vẽ.', 'You can attach up to 10 reference files/links per commission (including selected AI images).'));
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    for (const file of files) {
      const val = validateReferenceFile(file);
      if (!val.isValid) {
        setLinkError(val.error || tx('Tệp không hợp lệ.', 'Invalid file.'));
        if (fileInputRef.current) fileInputRef.current.value = '';
        return;
      }
    }

    setIsUploadingFile(true);
    setLinkError(null);

    try {
      for (const file of files) {
        const tempId = `${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
        const ext = file.name.split('.').pop()?.toLowerCase();
        const type: ReferenceType = ext === 'pdf' ? 'pdf' : 'image';

        const uploaded = await commissionService.uploadAttachment(file);
        setReferenceItems((prev) => [
          ...prev,
          {
            id: tempId,
            url: uploaded.url,
            name: file.name,
            size: file.size,
            type,
            isUploading: false,
          },
        ]);
      }
    } catch (err: unknown) {
      setLinkError(extractErrorMessage(err, tx('Tải tệp đính kèm thất bại. Vui lòng thử lại.', 'Upload failed. Please try again.')));
    } finally {
      setIsUploadingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAddLink = () => {
    setLinkError(null);
    const trimmed = linkInput.trim();
    if (!trimmed) return;

    if (referenceItems.length + selectedAiImageIds.length >= 10) {
      setLinkError(tx('Chỉ được đính kèm tối đa 10 tệp/liên kết tham chiếu (kể cả ảnh AI đã chọn).', 'You can attach up to 10 reference files/links (including selected AI images).'));
      return;
    }

    const val = validateReferenceLink(trimmed);
    if (!val.isValid || !val.normalizedUrl) {
      setLinkError(val.error || tx('Liên kết không hợp lệ.', 'Invalid link.'));
      return;
    }

    if (referenceItems.some((i) => i.url.toLowerCase() === val.normalizedUrl!.toLowerCase())) {
      setLinkError(tx('Liên kết này đã có trong danh sách đính kèm.', 'This link is already attached.'));
      return;
    }

    setReferenceItems((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        url: val.normalizedUrl!,
        name: val.domain ? `${val.domain} (${(val.type || 'LINK').toUpperCase()})` : trimmed,
        type: val.type || 'link',
        isUploading: false,
      },
    ]);
    setLinkInput('');
  };

  const handleRemoveItem = (id: string) => {
    setReferenceItems((prev) => prev.filter((item) => item.id !== id));
  };

  const { register, handleSubmit, setValue, getValues, watch, formState: { errors } } = useForm<Form>({
    resolver: zodResolver(buildSchema(isVie)),
    defaultValues: { title: '', description: '', deadlineAt: '', voucherCode: '' },
  });
  const selectedPackage = packages.find(item => item.id === selectedPackageId);
  const multiplier = licenseType === 'Commercial' ? terms?.commercialLicenseMultiplier ?? 1.5 : 1;
  const [addons, setAddons] = useState<CreatorAddon[]>([]);
  const [addonIds, setAddonIds] = useState<string[]>([]);
  const availableAddons = addons.filter(a => a.isActive && (!a.packageId || a.packageId === selectedPackageId) && selectedPackage?.milestones.some(m => addonAllows(a.allowedMilestone, addonStage(m.sequence, selectedPackage.milestones.length))));
  const selectedAddons = availableAddons.filter(a => addonIds.includes(a.id));
  // Giảm giá AI phác thảo (docs/ai-reference/PLAN.md T12) — chỉ áp dụng khi không freestyle và đã
  // chọn ≥1 ảnh AI, khớp đúng điều kiện server dùng ở CommissionService.CreateCommissionAsync.
  // Addon KHÔNG bị giảm (cộng sau, giống cách server xử lý) nên không nhân aiDiscountFactor vào đó.
  const aiDiscountApplies = !isFreestyle && selectedAiImageIds.length > 0 && (quota?.discountPercent ?? 0) > 0;
  const aiDiscountFactor = aiDiscountApplies ? 1 - (quota!.discountPercent / 100) : 1;
  const estimatedTotal = (selectedPackage?.price ?? 0) * multiplier * aiDiscountFactor + selectedAddons.reduce((sum, a) => sum + a.price, 0);
  const milestoneEstimate = (stage: RateCardPackage['milestones'][number]) => stage.price * multiplier * aiDiscountFactor + selectedAddons
    .filter(addon => selectedPackage?.milestones.find(m => addonAllows(addon.allowedMilestone, addonStage(m.sequence, selectedPackage.milestones.length)))?.sequence === stage.sequence)
    .reduce((sum, addon) => sum + addon.price, 0);

  const refreshAiQuota = useCallback(() => {
    aiReferenceSketchService.getQuota(creatorId)
      .then((data) => { setQuota(data); setQuotaError(null); })
      .catch((cause) => setQuotaError(cause instanceof Error ? cause.message : tx('Không tải được lượt AI phác thảo bố cục.', 'Could not load your AI sketch quota.')));
  }, [creatorId, tx]);

  useEffect(() => {
    addonService.creator(creatorId).then(items => { setAddons(items); setAddonIds([]); }).catch(() => setError(tx('Không tải được phụ phí của họa sĩ.', 'Could not load the creator\'s add-ons.')));
    creatorRateCardService.get(creatorId).then(setPackages)
      .catch(() => setError(tx('Không tải được bảng giá họa sĩ.', 'Could not load the creator\'s rate card.')))
      .finally(() => setLoadingPackages(false));
    creatorProfileService.getTerms(creatorId).then((data) => { setTerms(data); setError((prev) => prev.includes('điều khoản') || prev.includes('Terms') ? '' : prev); })
      .catch((cause) => setError(extractErrorMessage(cause, tx('Không tải được điều khoản của họa sĩ.', 'Could not load the creator\'s Terms of Service.'))));
    refreshAiQuota();
  }, [creatorId, tx, refreshAiQuota]);

  useEffect(() => { generationIdRef.current = generationId; }, [generationId]);

  const stopAiPolling = useCallback(() => {
    if (aiPollRef.current) { clearInterval(aiPollRef.current); aiPollRef.current = null; }
  }, []);

  const mergeAiImages = (prev: ReferenceSketchImageDto[], incoming: ReferenceSketchImageDto[]) => {
    const byId = new Map(prev.map((img) => [img.id, img]));
    for (const img of incoming) byId.set(img.id, img);
    return Array.from(byId.values());
  };

  const applyAiProgress = useCallback((
    status: ReferenceSketchStatus,
    stage: string | null,
    percent: number,
    images: ReferenceSketchImageDto[] | null,
    error: string | null,
    blockReasonVi: string | null,
    blockReasonEn: string | null,
  ) => {
    setGenStatus(status);
    setGenStage(stage);
    setGenPercent(percent);
    if (status === 'Blocked') {
      setGenBlockReason({ vi: blockReasonVi || '', en: blockReasonEn || '' });
      stopAiPolling();
    } else if (status === 'Failed') {
      setGenError(error || tx('Không sinh được ảnh phác thảo. Vui lòng thử lại.', 'Could not generate the sketch. Please try again.'));
      stopAiPolling();
    } else if (status === 'Succeeded') {
      if (images) setAiImages((prev) => mergeAiImages(prev, images));
      stopAiPolling();
      refreshAiQuota();
    }
  }, [stopAiPolling, tx, refreshAiQuota]);

  const startAiPolling = (id: string) => {
    stopAiPolling();
    aiPollRef.current = setInterval(() => {
      if (Date.now() - lastAiEventAtRef.current < 5000) return;
      aiReferenceSketchService.getGeneration(id)
        .then((dto: ReferenceSketchGenerationDto) => {
          lastAiEventAtRef.current = Date.now();
          applyAiProgress(dto.status, null, dto.percent, dto.images, dto.error, dto.blockReasonVi, dto.blockReasonEn);
        })
        .catch(() => undefined);
    }, 3000);
  };

  // Latest-value refs: the SignalR / keyboard effects below subscribe once on mount,
  // so they read the current callbacks through refs instead of re-subscribing.
  const applyAiProgressRef = useRef(applyAiProgress);
  useEffect(() => {
    applyAiProgressRef.current = applyAiProgress;
  }, [applyAiProgress]);

  useEffect(() => {
    const hubUrl = notificationHubUrl();
    if (!hubUrl) return;

    const connection = new HubConnectionBuilder()
      .withUrl(hubUrl, { accessTokenFactory: () => ensureFreshAccessToken() })
      .withAutomaticReconnect()
      .configureLogging(signalRLogger)
      .build();

    connection.on('AiReferenceSketchProgress', (evt: ReferenceSketchProgressEvent) => {
      if (evt.generationId !== generationIdRef.current) return;
      lastAiEventAtRef.current = Date.now();
      const status: ReferenceSketchStatus = evt.stage === 'blocked' ? 'Blocked' : evt.stage === 'failed' ? 'Failed' : evt.stage === 'done' ? 'Succeeded' : 'Running';
      applyAiProgressRef.current(status, evt.stage, evt.percent, evt.images, evt.error, evt.blockReasonVi, evt.blockReasonEn);
    });

    const startPromise = connection.start().then(() => connection.invoke('Subscribe')).catch(() => undefined);

    return () => {
      void startPromise.finally(() => connection.stop().catch(() => undefined));
      stopAiPolling();
    };
  }, [stopAiPolling]);

  // Escape while the AI sketch preview is open only closes the preview, not the whole form.
  const closeDialogRef = useRef<() => void>(() => {});
  useEffect(() => {
    closeDialogRef.current = () => { if (!busy && !aiPreview) onClose(); };
  }, [busy, aiPreview, onClose]);

  useEffect(() => {
    const releaseScrollLock = acquireBodyScrollLock();
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); closeDialogRef.current(); }
      if (event.key !== 'Tab') return;
      const controls = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), a[href]') ?? []).filter(item => item.getClientRects().length > 0);
      const first = controls[0];
      const last = controls.at(-1);
      const outside = !dialogRef.current?.contains(document.activeElement);
      if (event.shiftKey && (document.activeElement === first || outside)) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || outside)) { event.preventDefault(); first?.focus(); }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => { releaseScrollLock(); window.removeEventListener('keydown', onKeyDown); if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true }); };
  }, []);

  const briefValue = watch('description') ?? '';
  const briefLength = briefValue.trim().length;
  const quotaRemaining = quota ? Math.max(quota.limit - quota.used, 0) : 0;
  const aiGenerationInFlight = genStatus === 'Pending' || genStatus === 'Running';
  const briefCharsMissing = Math.max(MIN_AI_BRIEF_LENGTH - briefLength, 0);
  const briefTooShort = briefCharsMissing > 0;
  // Reasons that really block the AI button. A brief that is too short is not one of them:
  // the button stays clickable and takes the user to the description field instead.
  const aiBlockingReason: string | null = isFreestyle
    ? null
    : aiGenerationInFlight
      ? tx('Đang sinh ảnh, vui lòng đợi hoàn tất.', 'Generating images, please wait until it finishes.')
      : !quota
        ? (quotaError ?? tx('Đang tải thông tin lượt AI phác thảo…', 'Loading your AI sketch quota…'))
        : !quota.enabled
          ? tx('Họa sĩ chưa cho phép dùng AI phác thảo bố cục cho đơn này.', 'This creator has not enabled AI layout sketches for commissions.')
          : quotaRemaining <= 0
            ? tx('Đã dùng hết lượt AI phác thảo trong 24 giờ. Vui lòng thử lại sau.', 'You have used all AI sketches for the last 24 hours. Please try again later.')
            : null;
  const aiNeedsLongerBrief = !isFreestyle && !aiBlockingReason && briefTooShort;
  const aiBriefHint = isVie
    ? `Viết thêm ${briefCharsMissing} ký tự mô tả yêu cầu để dùng AI phác thảo.`
    : `Add ${briefCharsMissing} more characters to the description to use AI sketching.`;
  const aiDisabledReason: string | null = aiBlockingReason ?? (aiNeedsLongerBrief ? aiBriefHint : null);
  const canUseAi = !aiDisabledReason;

  // Nút "🎲 Gợi ý bố cục độc đáo" — điều kiện bật giống nút ✨ nhưng KHÔNG tính lượt sinh ảnh
  // (3 lượt/24h chỉ tính cho sinh ảnh), nên không gate theo quotaRemaining/aiGenerationInFlight.
  const hintsBlockingReason: string | null = isFreestyle
    ? null
    : !quota
      ? (quotaError ?? tx('Đang tải thông tin lượt AI phác thảo…', 'Loading your AI sketch quota…'))
      : !quota.enabled
        ? tx('Họa sĩ chưa cho phép dùng AI phác thảo bố cục cho đơn này.', 'This creator has not enabled AI layout sketches for commissions.')
        : null;
  const hintsNeedLongerBrief = !isFreestyle && !hintsBlockingReason && briefTooShort;
  const hintsDisabledReason: string | null =
    hintsBlockingReason
    ?? (hintsNeedLongerBrief ? (isVie ? `Viết thêm ${briefCharsMissing} ký tự mô tả yêu cầu để dùng gợi ý bố cục.` : `Add ${briefCharsMissing} more characters to the description to get layout hints.`) : null);
  const canUseHints = !hintsDisabledReason;

  // Take the user to the description field when an AI button needs a longer brief.
  const focusBriefField = () => {
    const el = document.getElementById('commission-brief') as HTMLTextAreaElement | null;
    if (!el) return;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.focus({ preventScroll: true });
    const end = el.value.length;
    el.setSelectionRange(end, end);
    el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
    setBriefNudge(true);
    if (reduceMotion) return;
    setBriefHighlight(true);
    if (briefHighlightTimerRef.current) clearTimeout(briefHighlightTimerRef.current);
    briefHighlightTimerRef.current = setTimeout(() => setBriefHighlight(false), 1500);
  };

  const handleSuggestLayoutHints = async () => {
    if (!canUseHints || hintsLoading) return;
    setHintsLoading(true);
    setHintsError(null);
    try {
      const { hints } = await aiReferenceSketchService.suggestLayoutHints({
        creatorProfileId: creatorId,
        brief: briefValue.trim(),
        currentHint: layoutHint.trim() || undefined,
      });
      setLayoutHints(hints);
    } catch (err) {
      setHintsError(err instanceof Error ? err.message : tx('Không tạo được gợi ý bố cục.', 'Could not generate layout hints.'));
    } finally {
      setHintsLoading(false);
    }
  };

  const handleStartAiGeneration = async () => {
    if (!canUseAi || starting) return;
    setStarting(true);
    setGenError(null);
    setGenBlockReason(null);
    try {
      const { generationId: newId } = await aiReferenceSketchService.startGeneration({
        creatorProfileId: creatorId,
        brief: briefValue.trim(),
        layoutHint: layoutHint.trim() || undefined,
      });
      generationIdRef.current = newId;
      lastAiEventAtRef.current = Date.now();
      setGenerationId(newId);
      setGenStatus('Pending');
      setGenStage('policy_check');
      setGenPercent(0);
      startAiPolling(newId);
    } catch (cause) {
      setGenError(cause instanceof Error ? cause.message : tx('Không khởi tạo được lượt sinh ảnh phác thảo.', 'Could not start the sketch generation.'));
    } finally {
      setStarting(false);
    }
  };

  const toggleAiImage = (id: string) => {
    setSelectedAiImageIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (referenceItems.length + prev.length >= 10) {
        setLinkError(tx('Tổng ảnh tham khảo (tải lên + AI) tối đa 10 mục.', 'Total references (uploads + AI) are limited to 10 items.'));
        return prev;
      }
      return [...prev, id];
    });
  };

  const handleAiBriefHelper = async (random: boolean = false) => {
    const currentTitle = getValues('title');
    const currentDesc = getValues('description');
    if (!currentTitle?.trim() && !currentDesc?.trim()) {
      setError(tx('Vui lòng nhập ít nhất tên dự án hoặc vài từ khóa ý tưởng để AI gợi ý đề bài.', 'Enter at least a project name or a few idea keywords so the AI can suggest a brief.'));
      return;
    }
    setAiBriefing(true);
    setIsRandomIdea(random);
    setError('');
    try {
      const res = await aiService.briefHelper({
        title: currentTitle,
        description: currentDesc,
        style: selectedPackage?.name,
        budget: estimatedTotal,
        surpriseMe: random,
      });
      if (res?.content) {
        setAiSuggestion(res.content);
      }
    } catch (cause) {
      setError(extractErrorMessage(cause, tx('Không thể gọi AI hỗ trợ đề bài lúc này.', 'The AI brief helper is unavailable right now.')));
    } finally {
      setAiBriefing(false);
    }
  };

  const goToStep = (next: 1 | 2) => {
    setStep(next);
    bodyRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  };

  const submit = async (values: Form) => {
    setError('');
    setPackageError(null);
    setTermsError(null);

    if (!selectedPackage) {
      setPackageError(tx('Vui lòng chọn 1 gói vẽ trong bảng giá của họa sĩ.', 'Please choose a package from the creator\'s rate card.'));
      return;
    }

    setBusy(true);
    try {
      const refUrls = referenceItems.filter((i) => !i.isUploading && i.url).map((i) => i.url);
      const created = await commissionService.create({
        creatorId,
        packageId: selectedPackage.id,
        addonIds: selectedAddons.map(a => a.id),
        licenseType,
        title: values.title?.trim() || (isVie ? `Đặt vẽ gói ${selectedPackage.name}` : `Commission: ${selectedPackage.name}`),
        description: values.description,
        voucherCode: values.voucherCode || undefined,
        deadlineAt: values.deadlineAt ? new Date(values.deadlineAt).toISOString() : undefined,
        referenceImages: refUrls,
        aiReferenceImageIds: isFreestyle ? undefined : selectedAiImageIds,
        isFreestyle,
        layoutHint: layoutHint.trim() || undefined,
      });
      onClose();
      router.push(`/client/requests/${created.id}`);
    } catch (cause) {
      setError(extractErrorMessage(cause, tx('Không tạo được đơn đặt vẽ. Vui lòng kiểm tra lại thông tin.', 'Could not create the commission. Please check your details.')));
    }
    finally { setBusy(false); }
  };

  return (
    <div className="overlay-scrim" onMouseDown={event => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="commission-modal-title" className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-[#E7E9EE] bg-white shadow-2xl shadow-black/20">
        <header className="border-b border-[#E7E9EE] bg-[#F9FAFB] px-5 py-4 sm:px-7">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#882221]">YÊU CẦU ĐẶT VẼ · {isVie ? 'BƯỚC' : 'STEP'} {step} / 2</p>
              <h2 id="commission-modal-title" className="mt-1 text-xl font-bold text-[#0B0D12]">{isVie ? `Đặt vẽ với ${creatorName}` : `Commission Request for ${creatorName}`}</h2>
              <p className="mt-1 text-xs text-[#5C6578]">
                {isVie
                  ? 'Creator xác nhận trước; Client ký quỹ sau khi thống nhất giá.'
                  : 'Creator confirms first; client funds escrow after agreeing on the price.'}
              </p>
            </div>
            <button type="button" onClick={onClose} disabled={busy} aria-label={isVie ? 'Đóng biểu mẫu' : 'Close commission form'} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E7E9EE] bg-white text-[#5C6578] hover:text-[#0B0D12] disabled:opacity-50"><X className="h-4 w-4" /></button>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
            <button
              type="button"
              onClick={() => goToStep(1)}
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left font-semibold transition ${step === 1 ? "border-[#882221] bg-[#FDF2F2] text-[#0B0D12]" : "border-[#E7E9EE] bg-white text-[#5C6578] hover:bg-[#F9FAFB]"}`}
            >
              <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${step === 1 ? "bg-[#882221] text-white" : "bg-[#ECFDF3] text-[#067647]"}`}>{acceptedCreatorTerms ? "✓" : "1"}</span>
              <span className="truncate">{isVie ? '1. Đọc điều khoản (ToS)' : '1. Read Terms of Service'}</span>
            </button>
            <button
              type="button"
              disabled={!terms || !acceptedCreatorTerms}
              onClick={() => goToStep(2)}
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${step === 2 ? "border-[#882221] bg-[#FDF2F2] text-[#0B0D12]" : "border-[#E7E9EE] bg-white text-[#5C6578] hover:bg-[#F9FAFB]"}`}
            >
              <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${step === 2 ? "bg-[#882221] text-white" : "bg-[#F9FAFB] border border-[#E7E9EE] text-[#5C6578]"}`}>2</span>
              <span className="truncate">{isVie ? '2. Chọn gói vẽ & gửi yêu cầu' : '2. Select Package & Send Request'}</span>
            </button>
          </div>
        </header>

        <div ref={bodyRef} className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-7">
          {step === 1 ? (
            <div className="space-y-5">
              {terms ? (
                <CreatorTermsOverview terms={terms} creatorName={creatorName} />
              ) : error ? (
                <div role="alert" className="rounded-lg border border-[#FECDCA] bg-[#FEF3F2] px-4 py-3 text-xs text-[#B42318] flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2"><AlertCircle className="w-4 h-4 shrink-0" /><span>{error}</span></span>
                  <button type="button" onClick={() => void creatorProfileService.getTerms(creatorId).then((data) => { setTerms(data); setError(""); }).catch((cause) => setError(extractErrorMessage(cause, tx('Không tải được điều khoản của họa sĩ.', 'Could not load the creator\'s Terms of Service.'))))} className="shrink-0 rounded-lg border border-[#FECDCA] bg-white px-2.5 py-1 font-semibold text-[#0B0D12] hover:bg-[#F9FAFB]">{tx('Thử tải lại', 'Retry')}</button>
                </div>
              ) : (
                <p className="py-8 text-center text-xs text-[#5C6578]">{isVie ? 'Đang tải điều khoản dịch vụ của họa sĩ…' : "Loading the creator's Terms of Service…"}</p>
              )}

              <div className="space-y-2 rounded-xl border border-[#E7E9EE] bg-[#F9FAFB] p-4">
                <label className="flex cursor-pointer items-start gap-3 text-xs leading-5 text-[#5C6578]">
                  <input
                    type="checkbox"
                    checked={acceptedCreatorTerms}
                    disabled={!terms || busy}
                    onChange={(e) => { setAcceptedCreatorTerms(e.target.checked); if (e.target.checked) setTermsError(null); }}
                    className="mt-0.5 size-4 accent-[#882221]"
                  />
                  <span>
                    {isVie ? 'Tôi đã đọc, hiểu và đồng ý với phạm vi nhận vẽ, bản quyền sử dụng và các điều khoản riêng trong Điều khoản dịch vụ (ToS) của ' : 'I have read, understood, and agree to the scope, usage rights, and custom Terms of Service (ToS) of '}
                    <strong className="text-[#0B0D12]">{creatorName}</strong>.
                  </span>
                </label>
                {termsError && <p role="alert" className="text-xs font-medium text-[#B42318]">{termsError}</p>}
              </div>

              <div className="flex justify-end border-t border-[#E7E9EE] pt-5">
                <button
                  type="button"
                  disabled={!terms}
                  onClick={() => {
                    if (!acceptedCreatorTerms) {
                      setTermsError(isVie ? "Vui lòng xác nhận đã đọc và đồng ý với Điều khoản dịch vụ (ToS) của họa sĩ trước khi tiếp tục." : "Please confirm you have read and agreed to the creator's Terms of Service (ToS) before continuing.");
                      return;
                    }
                    goToStep(2);
                  }}
                  className="rounded-lg bg-[#882221] px-6 py-2.5 text-xs font-semibold text-white transition hover:bg-[#701A19] disabled:opacity-45"
                >
                  {isVie ? 'Tiếp tục chọn gói vẽ →' : 'Continue to Select Package →'}
                </button>
              </div>
            </div>
          ) : (
        <form onSubmit={handleSubmit(submit)} className="space-y-6">
          <div className="flex items-center justify-between gap-3 rounded-lg border border-[#ABEFC6] bg-[#ECFDF3] px-3.5 py-2.5 text-xs">
            <span className="text-[#067647]">✓ {isVie ? 'Đã đọc & đồng ý ToS của' : 'Read & agreed to the ToS of'} <strong>{creatorName}</strong> (v{terms?.extended?.version ?? 1})</span>
            <button type="button" onClick={() => goToStep(1)} className="shrink-0 font-semibold text-[#882221] underline-offset-4 hover:underline">{isVie ? 'Xem lại ToS' : 'Review ToS'}</button>
          </div>
          <div className="space-y-2">
            <label className={label} htmlFor="commission-title">{isVie ? 'TÊN DỰ ÁN' : 'PROJECT NAME'}</label>
            <input id="commission-title" className={`${field} ${errors.title ? 'border-[#A8321C]/40' : ''}`} placeholder={isVie ? 'Ví dụ: Minh họa nhân vật Game' : 'e.g. Game character illustration'} {...register('title')} />
            {errors.title && <p role="alert" className="mt-1 flex items-center gap-1.5 text-xs text-[#A8321C]"><AlertCircle className="w-3.5 h-3.5 shrink-0" /> {errors.title.message}</p>}
          </div>

          <div className="space-y-2">
            <label className={label} htmlFor="commission-deadline">{isVie ? 'HẠN DỰ KIẾN (DELIVERY TARGET)' : 'ESTIMATED DELIVERY DATE'}</label>
            <input id="commission-deadline" type="date" className={field} {...register('deadlineAt')} />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className={label} htmlFor="commission-brief">{isVie ? 'MÔ TẢ YÊU CẦU CHI TIẾT' : 'DETAILED PROJECT DESCRIPTION'} <span className="text-[#B42318]">*</span></label>
              <button
                type="button"
                disabled={aiBriefing}
                onClick={() => handleAiBriefHelper(false)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#882221]/25 bg-[#FDF2F2] hover:bg-[#882221]/15 text-[#882221] px-3 py-1 text-[11px] font-semibold transition-all disabled:opacity-50 cursor-pointer"
                title={tx('Gợi ý đề bài chuẩn họa sĩ từ ý tưởng thô', 'Turn a rough idea into an artist-ready brief')}
              >
                {aiBriefing && !isRandomIdea ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#882221]" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 text-[#882221]" />
                )}
                <span>AI Brief Helper</span>
              </button>
            </div>
            <div className="relative">
              <textarea
                id="commission-brief"
                rows={4}
                aria-describedby={briefNudge && briefTooShort ? 'commission-brief-bubble' : undefined}
                className={`${field.replace('transition-colors', 'transition-[border-color,box-shadow] duration-300')} ${errors.description ? 'border-[#D92D20]' : ''} ${briefHighlight ? 'border-[#882221] ring-2 ring-[#882221]/20' : ''}`}
                placeholder={tx('Mô tả chi tiết phong cách, màu sắc, kích thước và yêu cầu nhân vật…', 'Describe the style, colors, size and character requirements in detail…')}
                {...register('description', { onChange: () => setBriefNudge(false), onBlur: () => setBriefNudge(false) })}
              />
              {briefNudge && briefTooShort && (
                <div
                  id="commission-brief-bubble"
                  role="status"
                  aria-live="polite"
                  className="pointer-events-none absolute left-3 top-full z-20 mt-2 animate-fadeIn"
                >
                  <span aria-hidden className="absolute -top-1.5 left-4 h-3 w-3 rotate-45 border-l border-t border-[#E7E9EE] bg-white" />
                  <div className="relative flex items-center gap-2 rounded-lg border border-[#E7E9EE] bg-white px-3 py-2 shadow-lg">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[#B54708] text-[11px] font-bold text-white">!</span>
                    <span className="whitespace-nowrap text-xs font-medium text-[#0B0D12]">
                      {isVie
                        ? `Viết thêm ${briefCharsMissing} ký tự mô tả để dùng AI phác thảo`
                        : `Add ${briefCharsMissing} more characters to use AI sketching`}
                    </span>
                  </div>
                </div>
              )}
            </div>
            {errors.description && <p role="alert" className="mt-1 flex items-center gap-1.5 text-xs text-[#B42318]"><AlertCircle className="w-3.5 h-3.5 shrink-0" /> {errors.description.message}</p>}

            {aiSuggestion && (
              <div className="mt-3 rounded-xl border border-[#E7E9EE] bg-white p-4 space-y-3 shadow-lg animate-fadeIn">
                <div className="flex items-center justify-between border-b border-[#E7E9EE] pb-2.5">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-lg bg-[#FDF2F2] border border-[#882221]/20 flex items-center justify-center">
                      <Sparkles className="w-3.5 h-3.5 text-[#882221]" />
                    </div>
                    <span className="text-xs font-bold text-[#0B0D12] tracking-wide">{tx('Gợi ý đề bài từ AI', 'AI brief suggestion')}</span>
                    {isRandomIdea && (
                      <span className="rounded-full bg-[#FDF2F2] px-2 py-0.5 text-[10px] font-medium text-[#882221] border border-[#882221]/20">{tx('Ý tưởng ngẫu nhiên', 'Random idea')}</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setAiSuggestion(null)}
                    className="w-6 h-6 rounded-lg bg-[#F9FAFB] hover:bg-[#E7E9EE] text-[#5C6578] hover:text-[#0B0D12] flex items-center justify-center text-xs transition-colors"
                    title={tx('Đóng xem trước', 'Close preview')}
                  >
                    ✕
                  </button>
                </div>

                <div className="max-h-56 overflow-y-auto whitespace-pre-wrap rounded-lg bg-[#F9FAFB] p-3.5 font-body text-xs leading-relaxed text-[#0B0D12] border border-[#E7E9EE]">
                  {aiSuggestion}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={aiBriefing}
                    onClick={() => {
                      setValue('description', aiSuggestion, { shouldValidate: true });
                      setAiSuggestion(null);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#882221] hover:bg-[#701A19] px-3.5 py-1.5 text-xs font-semibold text-white transition-all disabled:opacity-50 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{tx('Áp dụng gợi ý này', 'Apply this suggestion')}</span>
                  </button>

                  <button
                    type="button"
                    disabled={aiBriefing}
                    onClick={() => handleAiBriefHelper(false)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E7E9EE] bg-white hover:bg-[#F9FAFB] px-3 py-1.5 text-xs font-semibold text-[#5C6578] hover:text-[#0B0D12] transition-all disabled:opacity-50 cursor-pointer"
                  >
                    {aiBriefing && !isRandomIdea ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    <span>{tx('Tạo lại', 'Regenerate')}</span>
                  </button>

                  <button
                    type="button"
                    disabled={aiBriefing}
                    onClick={() => handleAiBriefHelper(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#882221]/25 bg-[#FDF2F2] hover:bg-[#882221]/15 px-3 py-1.5 text-xs font-semibold text-[#882221] transition-all disabled:opacity-50 cursor-pointer"
                  >
                    {aiBriefing && isRandomIdea ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Dice5 className="w-3.5 h-3.5 text-[#882221]" />
                    )}
                    <span>{tx('Gợi ý ngẫu nhiên', 'Random suggestion')}</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* AI PHÁC THẢO BỐ CỤC REFERENCE (AI REFERENCE SKETCH) */}
          {!isFreestyle && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-2">
                <label className={label} htmlFor="commission-layout-hint">{tx('GỢI Ý BỐ CỤC', 'LAYOUT HINT')}</label>
                <button
                  type="button"
                  disabled={!!hintsBlockingReason || hintsLoading}
                  onClick={() => (hintsNeedLongerBrief ? focusBriefField() : void handleSuggestLayoutHints())}
                  title={hintsDisabledReason ?? tx('Sinh 3 gợi ý bố cục độc đáo bằng AI', 'Generate 3 unique layout hints with AI')}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#882221]/25 bg-white hover:bg-[#FDF2F2] px-2.5 py-1 text-[11px] font-semibold text-[#882221] transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {hintsLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <span>🎲</span>}
                  <span>{tx('Gợi ý bố cục độc đáo', 'Unique layout ideas')}</span>
                </button>
              </div>
              <div className="space-y-3 rounded-xl border border-[#E7E9EE] bg-[#F9FAFB] p-4">
                <div>
                  <textarea
                    id="commission-layout-hint"
                    rows={2}
                    maxLength={300}
                    value={layoutHint}
                    onChange={(e) => setLayoutHint(e.target.value)}
                    placeholder={tx('VD: nhân vật đứng nghiêng 3/4, cận mặt, phông nền đơn giản…', 'e.g. character in 3/4 view, close-up, simple background…')}
                    className={field}
                  />

                  {hintsError && (
                    <p role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs text-[#B42318]"><AlertCircle className="w-3.5 h-3.5 shrink-0" /> {hintsError}</p>
                  )}

                  {layoutHints && layoutHints.length > 0 && (
                    <div className="mt-2 space-y-2">
                      <div className="grid gap-2 sm:grid-cols-3">
                        {layoutHints.map((hint, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setLayoutHint(hint.textVi.slice(0, 300))}
                            title={tx('Dùng gợi ý này cho ô Gợi ý bố cục', 'Use this hint for the layout hint field')}
                            className="rounded-lg border border-[#E7E9EE] bg-white hover:border-[#882221]/40 hover:bg-[#FDF2F2]/40 p-2.5 text-left transition-all cursor-pointer"
                          >
                            <span className="block text-[10px] font-bold uppercase tracking-wide text-[#882221]">{hint.technique}</span>
                            <span className="mt-1 block text-[11px] leading-relaxed text-[#0B0D12]">{hint.textVi}</span>
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        disabled={!canUseHints || hintsLoading}
                        onClick={() => void handleSuggestLayoutHints()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E7E9EE] bg-white hover:bg-[#F9FAFB] px-3 py-1.5 text-xs font-semibold text-[#5C6578] hover:text-[#0B0D12] transition-all disabled:opacity-50 cursor-pointer"
                      >
                        {hintsLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                        <span>{tx('Gợi ý khác', 'More ideas')}</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={!!aiBlockingReason || starting}
                    onClick={() => (aiNeedsLongerBrief ? focusBriefField() : void handleStartAiGeneration())}
                    title={aiDisabledReason ?? tx('Sinh 2 phương án phác thảo bố cục bằng AI', 'Generate 2 layout sketch options with AI')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#882221] hover:bg-[#701A19] px-4 py-2 text-xs font-semibold text-white transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {starting || aiGenerationInFlight ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <span>✨</span>}
                    <span>{tx('AI phác thảo bố cục', 'AI layout sketch')}</span>
                  </button>
                  <span className="text-[11px] font-semibold text-[#5C6578]">
                    {quota
                      ? (isVie ? `Còn ${quotaRemaining}/${quota.limit} lượt` : `${quotaRemaining}/${quota.limit} left`)
                      : tx('Đang tải lượt…', 'Loading quota…')}
                  </span>
                  {aiBlockingReason && <span className="text-[11px] text-[#B42318]">{aiBlockingReason}</span>}
                </div>

                {aiGenerationInFlight && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {[0, 1].map((idx) => (
                      <div key={idx} className="rounded-lg border border-[#E7E9EE] bg-white p-3">
                        <div className="h-24 animate-pulse rounded-lg bg-[#E7E9EE]" />
                        <p className="mt-2 text-[11px] font-semibold text-[#5C6578]">{aiSketchStageLabel(genStage, isVie)}</p>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#E7E9EE]">
                          <div className="h-full bg-[#882221] transition-all" style={{ width: `${genPercent}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {genStatus === 'Blocked' && genBlockReason && (
                  <p role="alert" className="flex items-center gap-1.5 rounded-lg border border-[#FECDCA] bg-[#FEF3F2] px-3 py-2 text-xs text-[#B42318]">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" /> {genBlockReason.vi || genBlockReason.en}
                  </p>
                )}

                {genStatus === 'Failed' && genError && (
                  <p role="alert" className="flex items-center gap-1.5 rounded-lg border border-[#FECDCA] bg-[#FEF3F2] px-3 py-2 text-xs text-[#B42318]">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" /> {genError}
                  </p>
                )}

                {aiImages.length > 0 && (
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <label className={label}>{tx('ẢNH AI ĐÃ SINH — CHỌN ĐỂ DÙNG LÀM REFERENCE', 'GENERATED AI IMAGES — PICK TO USE AS REFERENCE')}</label>
                      <span className="shrink-0 text-[10px] font-mono font-bold text-[#5C6578]">{selectedAiImageIds.length} {tx('đã chọn', 'selected')}</span>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                      {aiImages.map((img) => {
                        const selected = selectedAiImageIds.includes(img.id);
                        return (
                          <div key={img.id} className="relative">
                            <button
                              type="button"
                              onClick={() => toggleAiImage(img.id)}
                              aria-pressed={selected}
                              className={`group relative w-full overflow-hidden rounded-lg border p-1 text-left transition cursor-pointer ${selected ? 'border-[#882221] ring-2 ring-[#882221]/25 bg-white' : 'border-[#E7E9EE] bg-white hover:border-[#882221]/40'}`}
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={img.url}
                                alt={isVie ? img.labelVi : img.labelEn}
                                draggable={false}
                                onContextMenu={(e) => e.preventDefault()}
                                className="h-24 w-full rounded-md object-cover"
                              />
                              <span className={`absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full border ${selected ? 'border-[#882221] bg-[#882221] text-white' : 'border-[#D0D5DD] bg-white/90 text-transparent'}`}>
                                <Check className="h-3 w-3" />
                              </span>
                              <p className="mt-1 truncate px-1 text-[10px] font-semibold text-[#0B0D12]">{isVie ? img.labelVi : img.labelEn}</p>
                            </button>
                            <button
                              type="button"
                              onClick={() => setAiPreview({ url: img.url, label: isVie ? img.labelVi : img.labelEn })}
                              aria-label={isVie ? `Xem ảnh lớn: ${img.labelVi}` : `View full size: ${img.labelEn}`}
                              title={tx('Xem ảnh lớn', 'View full size')}
                              className="absolute left-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-full border border-[#E7E9EE] bg-white/90 text-[#0B0D12] shadow-sm transition hover:bg-white"
                            >
                              <Maximize2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TÀI LIỆU & HÌNH ẢNH THAM KHẢO (REFERENCE / REF) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div>
                <label className={label}>{isVie ? 'ẢNH / TÀI LIỆU THAM KHẢO' : 'REFERENCE IMAGES / MATERIALS'}</label>
                <p className="mt-0.5 text-[11px] text-[#5C6578]"> {isVie ? 'Đính kèm ảnh mẫu hoặc liên kết tham khảo cho họa sĩ.' : 'Attach sample images or reference links for the creator.'} </p>
              </div>
              <span className="shrink-0 whitespace-nowrap text-[10px] font-mono font-bold text-[#5C6578]">
                {referenceItems.length + selectedAiImageIds.length}/10 {isVie ? 'tệp' : 'files'}
              </span>
            </div>
            <div className="space-y-3 rounded-xl border border-[#E7E9EE] bg-[#F9FAFB] p-4">

            <div className="grid gap-3 sm:grid-cols-2">
              {/* Tải tệp lên */}
              <div>
                <input
                  type="file"
                  ref={fileInputRef}
                  multiple
                  accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,.pdf"
                  className="hidden"
                  onChange={(e) => void handleFilesSelected(e)}
                />
                <button
                  type="button"
                  disabled={busy || isUploadingFile || referenceItems.length + selectedAiImageIds.length >= 10}
                  onClick={() => fileInputRef.current?.click()}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-[#D0D5DD] bg-white px-4 py-2.5 text-xs font-semibold text-[#5C6578] transition hover:border-[#882221] hover:text-[#882221] disabled:opacity-45"
                >
                  {isUploadingFile ? (
                    <Loader2 className="h-4 w-4 animate-spin text-[#882221]" />
                  ) : (
                    <UploadCloud className="h-4 w-4 text-[#882221]" />
                  )}
                  <span>{isUploadingFile ? tx('Đang tải tệp lên…', 'Uploading…') : tx('Tải ảnh mẫu (PNG, JPG, PDF ≤ 10MB)', 'Upload samples (PNG, JPG, PDF ≤ 10MB)')}</span>
                </button>
              </div>

              {/* Dán link */}
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <input
                    type="url"
                    value={linkInput}
                    onChange={(e) => {
                      setLinkInput(e.target.value);
                      if (linkError) setLinkError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddLink();
                      }
                    }}
                    placeholder={tx('Dán liên kết Drive, Pinterest, Imgur…', 'Paste a Drive, Pinterest or Imgur link…')}
                    className="w-full rounded-lg border border-[#E7E9EE] bg-white px-3.5 py-2.5 text-xs text-[#0B0D12] placeholder:text-[#98A2B3] focus:border-[#882221] focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  disabled={busy || !linkInput.trim() || referenceItems.length + selectedAiImageIds.length >= 10}
                  onClick={handleAddLink}
                  title={tx('Thêm liên kết', 'Add link')}
                  className="shrink-0 rounded-lg border border-[#E7E9EE] bg-white px-3.5 py-2.5 text-xs font-bold text-[#0B0D12] transition hover:bg-[#F9FAFB] disabled:opacity-40"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>

            {linkError && (
              <p role="alert" className="flex items-center gap-1.5 text-xs text-[#B42318]">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" /> {linkError}
              </p>
            )}

            {/* Danh sách tệp/link đã thêm */}
            {referenceItems.length > 0 && (
              <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-3">
                {referenceItems.map((item) => (
                  <div
                    key={item.id}
                    className="group relative flex items-center gap-2.5 overflow-hidden rounded-lg border border-[#E7E9EE] bg-white p-2 pr-7 text-xs transition hover:border-[#D0D5DD]"
                  >
                    {item.type === 'image' && item.url ? (
                      <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-md bg-[#F9FAFB]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={item.url} alt={item.name} className="h-full w-full object-cover" />
                      </div>
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[#FDF2F2] text-[#882221]">
                        {item.type === 'drive' ? <FolderOpen className="h-5 w-5" /> : <Link2 className="h-5 w-5" />}
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11px] font-semibold text-[#0B0D12]">{item.name}</p>
                      <p className="text-[10px] text-[#5C6578]">
                        {item.isUploading
                          ? tx('Đang tải lên…', 'Uploading…')
                          : item.size
                            ? `${(item.size / (1024 * 1024)).toFixed(1)} MB`
                            : item.type === 'drive'
                              ? 'Google Drive'
                              : item.type === 'pinterest'
                                ? 'Pinterest'
                                : tx('Liên kết web', 'Web link')}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemoveItem(item.id)}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#746A5F] transition hover:bg-[#A8321C]/20 hover:text-[#A8321C]"
                      title={tx('Xóa tệp tham khảo này', 'Remove this reference')}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            </div>
          </div>

          <fieldset className="space-y-4 border-t border-[#E7E9EE] pt-5">
            <div>
              <legend className={label}>{tx('BẢNG GIÁ DỊCH VỤ CREATOR (RATE CARD)', 'CREATOR RATE CARD')}</legend>
              <p className="mt-1 text-xs text-[#5C6578]">{tx('Chọn gói vẽ do họa sĩ cấu hình. Giá và các mốc thanh toán do họa sĩ quyết định.', 'Choose a package set up by the creator. The creator sets prices and payment milestones.')}</p>
            </div>
            {loadingPackages ? (
              <p className="text-xs text-[#5C6578]">{tx('Đang tải bảng giá…', 'Loading rate card…')}</p>
            ) : packages.length === 0 ? (
              <p className="text-xs text-[#B54708]">{tx('Họa sĩ chưa cấu hình bảng giá nên chưa thể nhận yêu cầu mới.', 'This creator has no rate card yet, so they cannot take new requests.')}</p>
            ) : (
              <div className="space-y-2.5">
                {packages.map(item => {
                  const slot = getPackageSlotInfo(item);
                  return (
                    <label key={item.id} className={`block rounded-xl border p-4 text-xs transition ${slot.isFull ? 'cursor-not-allowed opacity-55 border-[#E7E9EE] bg-[#F9FAFB]' : selectedPackageId === item.id ? 'cursor-pointer border-[#882221] bg-[#FDF2F2]/60' : 'cursor-pointer border-[#E7E9EE] bg-white hover:border-[#D0D5DD]'}`}>
                      <span className="flex flex-wrap items-center gap-2.5">
                        <input type="radio" name="rate-package" disabled={slot.isFull} checked={selectedPackageId === item.id && !slot.isFull} onChange={() => { setSelectedPackageId(item.id); if (packageError) setPackageError(null); }} className="accent-[#882221]" />
                        <strong className="text-[13px] text-[#0B0D12]">{item.name}</strong>
                        {item.categoryName && (
                          <span className="rounded-md border border-[#882221]/20 bg-[#FDF2F2] px-2 py-0.5 text-[10px] font-semibold text-[#882221]">
                            {item.categoryName}
                          </span>
                        )}
                        <span className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                          !slot.isLimited
                            ? 'border-[#E7E9EE] bg-[#F9FAFB] text-[#5C6578]'
                            : slot.isFull
                              ? 'border-[#FECDCA] bg-[#FEF3F2] text-[#B42318]'
                              : 'border-[#ABEFC6] bg-[#ECFDF3] text-[#067647]'
                        }`}>
                          {!slot.isLimited
                            ? tx('∞ Không giới hạn', '∞ Unlimited')
                            : isVie
                              ? slot.label
                              : slot.isFull
                                ? `Full (${slot.activeCount}/${slot.maxSlots})`
                                : `${slot.remaining}/${slot.maxSlots} slots left`}
                        </span>
                        <span className="ml-auto text-[13px] font-bold text-[#882221]">{money(item.price)}</span>
                      </span>
                      {item.description && <span className="mt-2 block text-[#5C6578] whitespace-pre-line">{item.description}</span>}
                      {(item.milestones?.length ?? 0) > 0 && (
                        <ul className="mt-3 space-y-1 rounded-lg border border-[#E7E9EE] bg-[#F9FAFB] p-2.5 text-[11px]">
                          {[...item.milestones].sort((a, b) => a.sequence - b.sequence).map((m) => (
                            <li key={m.sequence} className="flex items-center justify-between gap-2 text-[#5C6578]">
                              <span><strong className="text-[#0B0D12]">{tx('Mốc', 'Milestone')} #{m.sequence}:</strong> {m.title}</span>
                              <span className="shrink-0 text-[#5C6578]">
                                {money(m.price)} · {m.maxRevisions ?? item.maxRevisions ?? 3} {tx('lần sửa', 'revisions')}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </label>
                  );
                })}
              </div>
            )}

            {packageError && <p role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs text-[#B42318] font-medium"><AlertCircle className="w-3.5 h-3.5 shrink-0" /> {packageError}</p>}

            {selectedPackage && availableAddons.length > 0 && (
              <div className="space-y-2.5 border-t border-[#E7E9EE] pt-5">
                <div>
                  <span className={label}>{tx('PHỤ PHÍ TÙY CHỌN', 'OPTIONAL ADD-ONS')}</span>
                  <p className="mt-1 text-xs text-[#5C6578]">{tx('Phụ phí được ký quỹ cùng đơn hàng và thực hiện tại mốc đã ghi.', 'Add-ons are held in escrow with the order and delivered at the listed milestone.')}</p>
                </div>
                <div className="space-y-2">
                  {availableAddons.map(a => {
                    const checked = addonIds.includes(a.id);
                    return (
                      <label
                        key={a.id}
                        className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-xs transition ${
                          checked ? 'border-[#882221] bg-[#FDF2F2]/60' : 'border-[#E7E9EE] bg-[#F9FAFB] hover:bg-white'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 text-[#0B0D12]">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={busy}
                            onChange={e => setAddonIds(ids => e.target.checked ? [...ids, a.id] : ids.filter(id => id !== a.id))}
                            className="accent-[#882221]"
                          />
                          <span className="font-semibold">{a.title}</span>
                          <span className="text-[#5C6578]">· {a.allowedMilestone}</span>
                        </span>
                        <span className="shrink-0 font-semibold text-[#882221]">
                          +{addonMoney(a.price)} · +{a.extendDays} {tx('ngày', 'days')}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-2.5 border-t border-[#E7E9EE] pt-5">
              <span className={label}>{tx('MỤC ĐÍCH SỬ DỤNG', 'USAGE PURPOSE')}</span>
              <div className="grid gap-3 sm:grid-cols-2">
                {(['Personal', 'Commercial'] as const).map(value => (
                  <label key={value} className={`cursor-pointer rounded-xl border p-4 text-xs transition ${licenseType === value ? 'border-[#882221] bg-[#FDF2F2]/60' : 'border-[#E7E9EE] bg-[#F9FAFB] hover:bg-white'}`}>
                    <span className="flex items-center gap-2">
                      <input type="radio" name="license-type" checked={licenseType === value} onChange={() => setLicenseType(value)} className="accent-[#882221]" />
                      <strong className="text-[#0B0D12]">{value === 'Personal' ? tx('Cá nhân', 'Personal') : tx('Thương mại', 'Commercial')}</strong>
                    </span>
                    <span className="mt-2 block text-[#5C6578]">{value === 'Personal'
                        ? tx('Không sử dụng để kinh doanh.', 'Not used for business purposes.')
                        : isVie
                          ? `Áp dụng hệ số ${terms?.commercialLicenseMultiplier ?? 1.5}×.`
                          : `A ${terms?.commercialLicenseMultiplier ?? 1.5}× multiplier applies.`}</span>
                  </label>
                ))}
              </div>
            </div>

            {selectedPackage && (
              <div className="space-y-4 border-t border-[#E7E9EE] pt-5">
                <div className="space-y-2">
                  <span className={label}>{isVie ? 'KẾ HOẠCH CÁC MỐC VẼ & DỰ TOÁN' : 'MILESTONE PLAN & ESTIMATE'}</span>
                  <div className="overflow-hidden rounded-xl border border-[#E7E9EE] bg-[#F9FAFB] divide-y divide-[#E7E9EE]">
                    <div className="p-4">
                      <ol className="space-y-2">
                        {selectedPackage.milestones.map(stage => (
                          <li key={stage.sequence} className="flex justify-between gap-3 text-xs text-[#5C6578]">
                            <span>{stage.sequence}. {stage.title}<span className="ml-2 text-[#98A2B3]">· {stage.maxRevisions ?? 3} {isVie ? 'lần sửa' : 'revisions'}</span></span>
                            <span className="font-semibold text-[#0B0D12]">{money(milestoneEstimate(stage))}</span>
                          </li>
                        ))}
                      </ol>
                      <p className="mt-3 text-xs text-[#5C6578]">{isVie ? 'Tệp gốc HD được bàn giao sau khi duyệt xong tất cả các bản phác thảo.' : 'HD original files are delivered after all sketches are approved.'}</p>
                    </div>
                    <div className="space-y-1.5 bg-white p-4 text-xs">
                      <p className="flex justify-between text-[#5C6578]"><span>{isVie ? 'Giá gói' : 'Package price'}</span><span>{money(selectedPackage.price)}</span></p>
                      <p className="flex justify-between text-[#5C6578]"><span>{isVie ? 'Hệ số bản quyền' : 'License multiplier'}</span><span>× {multiplier}</span></p>
                      {aiDiscountApplies && (
                        <p className="flex justify-between text-[#067647]"><span>{tx('Giảm giá ảnh AI phác thảo', 'AI sketch discount')}</span><span>-{quota!.discountPercent}%</span></p>
                      )}
                      <p className="flex justify-between pt-1 text-[13px] font-bold text-[#0B0D12]"><span>{isVie ? 'Tổng dự kiến' : 'Estimated total'}</span><span className="text-[#882221]">{money(estimatedTotal)}</span></p>
                      {estimatedTotal >= 2_000_000 && <p className="pt-1 text-[11px] text-[#882221]">{isVie ? `Đơn từ 2.000.000đ chỉ cần ký quỹ trước Mốc #1 (${money(milestoneEstimate(selectedPackage.milestones[0]))}) khi bắt đầu.` : `Orders from 2,000,000đ only require milestone #1 escrow (${money(milestoneEstimate(selectedPackage.milestones[0]))}) up front.`}</p>}
                    </div>
                  </div>
                </div>

                <div>
                  <label className={label} htmlFor="commission-voucher">{isVie ? 'MÃ GIẢM GIÁ (KHÔNG BẮT BUỘC)' : 'VOUCHER CODE (OPTIONAL)'}</label>
                  <input id="commission-voucher" className={`${field} mt-1.5`} placeholder={isVie ? 'Nhập mã giảm giá' : 'Enter voucher code'} {...register('voucherCode')} />
                  {errors.voucherCode && <p role="alert" className="mt-1 text-xs text-[#B42318]">{errors.voucherCode.message}</p>}
                  <p className="mt-1.5 text-xs text-[#5C6578]">{isVie ? 'Hệ thống kiểm tra mã khi tạo yêu cầu và chỉ sử dụng lượt khi ký quỹ.' : 'The code is validated when the request is created and only redeemed on escrow funding.'}</p>
                </div>
              </div>
            )}
          </fieldset>


          {error && <div role="alert" className="rounded-lg border border-[#FECDCA] bg-[#FEF3F2] px-4 py-3 text-xs text-[#B42318] flex items-center justify-between gap-2"><span className="flex items-center gap-2"><AlertCircle className="w-4 h-4 shrink-0" /><span>{error}</span></span>{!terms && <button type="button" onClick={() => void creatorProfileService.getTerms(creatorId).then((data) => { setTerms(data); setError(''); }).catch((cause) => setError(extractErrorMessage(cause, tx('Không tải được điều khoản của họa sĩ.', 'Could not load the creator\'s Terms of Service.'))))} className="shrink-0 rounded-lg border border-[#FECDCA] bg-white px-2.5 py-1 font-semibold text-[#0B0D12] hover:bg-[#F9FAFB]">{tx('Thử tải lại', 'Retry')}</button>}</div>}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E7E9EE] pt-5">
            <button type="button" disabled={busy} onClick={() => goToStep(1)} className="rounded-lg border border-[#E7E9EE] bg-white px-4 py-2.5 text-xs font-semibold text-[#5C6578] transition hover:bg-[#F9FAFB] hover:text-[#0B0D12] disabled:opacity-50">
              {isVie ? '← Quay lại đọc ToS' : '← Back to Terms of Service'}
            </button>
            <button disabled={busy || !selectedPackage || !terms} className="rounded-lg bg-[#882221] px-6 py-2.5 text-xs font-semibold text-white transition hover:bg-[#701A19] disabled:cursor-not-allowed disabled:opacity-50">
              {busy ? (isVie ? "Đang gửi…" : "Sending…") : (isVie ? "Gửi yêu cầu đặt vẽ" : "Send commission request")}
            </button>
          </div>
        </form>
          )}
        </div>
      </div>
      <ReferenceLightboxModal
        url={aiPreview?.url ?? null}
        title={aiPreview ? `${tx('AI phác thảo', 'AI sketch')} · ${aiPreview.label}` : undefined}
        allowDownload={false}
        elevated
        onClose={() => setAiPreview(null)}
      />
    </div>
  );
}
