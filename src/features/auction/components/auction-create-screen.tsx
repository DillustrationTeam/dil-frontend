'use client';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  CircleAlert,
  FileText,
  Frame,
  Gavel,
  Package,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useAuthStore } from '@/store/use-auth-store';
import { useLanguage } from '@/context/language-context';
import { auctionError, auctionService } from '../services/auction.service';
import { EligibleArtworkSelector } from './eligible-artwork-selector';
import { CommercialRightsModal } from './commercial-rights-modal';
import type { AuctionRequest } from '../types/auction.types';
import { z } from 'zod';

const auctionSchema = z.object({
  artworkId: z.string().uuid('Vui lòng chọn tác phẩm nghệ thuật.'),
  startPrice: z.number().min(10000, 'Giá khởi điểm tối thiểu là 10.000 ₫.'),
  bidStep: z.number().min(1000, 'Bước giá tối thiểu là 1.000 ₫.'),
  buyNowPrice: z.number().nullable(),
  startAt: z.string().min(1),
  endAt: z.string().min(1),
  hasPhysicalCopy: z.boolean().optional(),
  physicalDescription: z.string().max(500, 'Mô tả tranh vật lý không quá 500 ký tự').nullable().optional(),
}).superRefine((value, ctx) => {
  const start = new Date(value.startAt);
  const end = new Date(value.endAt);
  const duration = end.getTime() - start.getTime();
  if (!Number.isFinite(duration) || end <= start) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['endAt'], message: 'Thời gian kết thúc phải sau thời gian bắt đầu.' });
  if (end <= new Date()) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['endAt'], message: 'Thời gian kết thúc phải nằm trong tương lai.' });
  if (start.getTime() < Date.now() - 3600000) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['startAt'], message: 'Thời gian bắt đầu không được ở quá khứ quá 1 giờ.' });
  if (duration < 3600000) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['endAt'], message: 'Phiên đấu giá phải kéo dài ít nhất 1 giờ.' });
  if (duration > 30 * 86400000) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['endAt'], message: 'Phiên đấu giá tối đa 30 ngày.' });
  if (value.buyNowPrice !== null && value.buyNowPrice <= value.startPrice) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['buyNowPrice'], message: 'Giá mua ngay phải cao hơn giá khởi điểm.' });
});

function formatVnd(value: number) {
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(value);
}

/**
 * Định dạng Date thành chuỗi cho <input type="datetime-local">.
 *
 * Ô datetime-local hiểu giá trị theo GIỜ MÁY, không phải UTC. Trước đây form đổ
 * `now.toISOString().slice(0,16)` (giờ UTC) vào đây nên ở UTC+7 mặc định lệch 7 giờ:
 * phiên "hẹn giờ" bị tạo với startAt trong quá khứ và chạy ngay, endAt cũng lệch 7 giờ.
 */
function toLocalDateTimeInput(date: Date) {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function AuctionCreateScreen({ userId }: { userId: string | null }) {
  const { t } = useLanguage();
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialArtworkId = searchParams.get('artworkId') || '';
  const isResellMode = searchParams.get('resell') === 'true' || Boolean(searchParams.get('artworkId'));

  const [form, setForm] = useState<AuctionRequest>(() => {
    const now = new Date();
    return {
      artworkId: initialArtworkId,
      startPrice: 500000,
      bidStep: 50000,
      buyNowPrice: null,
      startAt: toLocalDateTimeInput(now),
      endAt: toLocalDateTimeInput(new Date(now.getTime() + 3 * 86400000)),
      hasPhysicalCopy: false,
      physicalDescription: '',
    };
  });

  const [submitting, setSubmitting] = useState(false);
  // Người dùng đã tự sửa ô thời gian bắt đầu chưa (dùng để tự làm mới mốc mặc định).
  const [startAtTouched, setStartAtTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadTrigger, setReloadTrigger] = useState<number>(0);

  const user = useAuthStore((s) => s.user);
  const [selectedArtworkTitle, setSelectedArtworkTitle] = useState<string>('');
  const [agreedCommercialRights, setAgreedCommercialRights] = useState(false);
  const [showCommercialRightsModal, setShowCommercialRightsModal] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!userId) {
      setError('Vui lòng đăng nhập để mở phiên đấu giá.');
      return;
    }

    if (!agreedCommercialRights) {
      setError('Bạn cần đọc và tích chọn đồng ý với Văn bản bàn giao quyền khai thác thương mại để tạo phiên đấu giá.');
      return;
    }

    // Nếu người dùng KHÔNG sửa ô "bắt đầu", làm mới mốc này về hiện tại trước khi validate.
    // Form có thể mở rất lâu; giữ nguyên mốc cũ sẽ bị luật "không ở quá khứ quá 1 giờ" chặn
    // ở đúng field mà người dùng không hề đụng vào.
    const formToSubmit = startAtTouched
      ? form
      : { ...form, startAt: toLocalDateTimeInput(new Date()) };

    const parsed = auctionSchema.safeParse(formToSubmit);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Thông tin phiên đấu giá không hợp lệ.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const res = await auctionService.create({
        ...parsed.data,
        startAt: new Date(parsed.data.startAt).toISOString(),
        endAt: new Date(parsed.data.endAt).toISOString(),
      });
      router.push(`/auctions/${res.auctionId}`);
    } catch (err: unknown) {
      // FE-07: Handle 409 conflict on creation (artwork already in an active auction)
      // Increment reloadTrigger to refresh eligible artworks list
      setReloadTrigger((prev) => prev + 1);
      setError(auctionError(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 text-[#0B0D12]">
      <div className="mb-5 flex items-center justify-between gap-3">
        <Link href="/auctions" className="inline-flex items-center gap-2 text-sm font-medium text-[#882221] hover:underline">
          <ArrowLeft size={16} /> Quay lại sàn đấu giá
        </Link>
        <span className="flex items-center gap-1.5 text-xs text-[#5C6578]">
          <ShieldCheck size={16} className="text-[#882221]" /> Hợp đồng đấu giá an toàn qua ký quỹ
        </span>
      </div>

      <div className="rounded-xl border border-[#E7E9EE] bg-white p-6 md:p-8">
        <div className="mb-6 border-b border-[#E7E9EE] pb-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#882221]">Đấu giá độc bản</p>
          <h1 className="mt-1.5 text-2xl font-bold text-[#0B0D12]">Mở phiên đấu giá tác phẩm mới</h1>
          <p className="mt-1 text-sm text-[#5C6578]">Thiết lập mức giá và quy tắc trả giá để đưa tác phẩm độc bản của bạn ra công chúng.</p>
        </div>

        {error && (
          <div role="alert" className="mb-6 flex items-center gap-2 rounded-xl border border-[#FECDCA] bg-[#FEF3F2] p-4 text-sm text-[#B42318]">
            <CircleAlert size={18} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {isResellMode && (
          <div className="mb-6 flex items-start gap-3 rounded-xl border border-[#FEDF89] bg-[#FFFAEB] p-4 text-xs text-[#B54708]">
            <RefreshCw size={18} className="mt-0.5 shrink-0 text-[#B54708]" />
            <div>
              <p className="font-bold text-[#B54708]">Niêm yết bán lại trên thị trường thứ cấp</p>
              <p className="mt-0.5 text-[#B54708]">Bạn đang thực hiện quyền tài sản độc bản để mở phiên đấu giá cho tác phẩm thuộc sở hữu của bạn. Khi phiên chốt, quyền sở hữu và chứng chỉ số mới sẽ được chuyển giao toàn bộ cho người thắng tiếp theo.</p>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* FE-07 Eligible Artwork Selector Card/Dropdown */}
          <EligibleArtworkSelector
            selectedArtworkId={form.artworkId}
            onSelect={(id, item) => {
              setForm((prev) => ({ ...prev, artworkId: id }));
              if (item?.title) setSelectedArtworkTitle(item.title);
            }}
            reloadTrigger={reloadTrigger}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="startPrice" className="mb-1.5 block text-xs font-semibold text-[#0B0D12]">
                Giá khởi điểm (₫) <span className="text-[#B42318]">*</span>
              </label>
              <input
                id="startPrice"
                type="number"
                min="10000"
                step="1000"
                required
                value={form.startPrice}
                onChange={(e) => setForm({ ...form, startPrice: Number(e.target.value) || 0 })}
                className="w-full rounded-lg border border-[#E7E9EE] bg-[#F9FAFB] px-3.5 py-2.5 text-sm font-semibold text-[#0B0D12] focus:border-[#882221] focus:bg-white focus:outline-none"
              />
              <span className="mt-1 block text-[11px] text-[#5C6578]">
                {t(`Hiển thị: ${formatVnd(form.startPrice)}`)}
              </span>
            </div>

            <div>
              <label htmlFor="bidStep" className="mb-1.5 block text-xs font-semibold text-[#0B0D12]">
                Bước giá tối thiểu (₫) <span className="text-[#B42318]">*</span>
              </label>
              <input
                id="bidStep"
                type="number"
                min="1000"
                step="1000"
                required
                value={form.bidStep}
                onChange={(e) => setForm({ ...form, bidStep: Number(e.target.value) || 0 })}
                className="w-full rounded-lg border border-[#E7E9EE] bg-[#F9FAFB] px-3.5 py-2.5 text-sm font-semibold text-[#0B0D12] focus:border-[#882221] focus:bg-white focus:outline-none"
              />
              <span className="mt-1 block text-[11px] text-[#5C6578]">
                {t(`Mỗi lần nâng giá tối thiểu: +${formatVnd(form.bidStep)}`)}
              </span>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="buyNowPrice" className="mb-1.5 block text-xs font-semibold text-[#0B0D12]">
                Giá mua ngay (₫) (Tùy chọn)
              </label>
              <input
                id="buyNowPrice"
                type="number"
                min={form.startPrice + form.bidStep}
                step={1}
                value={form.buyNowPrice ?? ''}
                onChange={(e) => setForm({ ...form, buyNowPrice: e.target.value ? Number(e.target.value) : null })}
                placeholder="Để trống nếu không áp dụng"
                className="w-full rounded-lg border border-[#E7E9EE] bg-[#F9FAFB] px-3.5 py-2.5 text-sm text-[#0B0D12] placeholder:text-[#98A2B3] focus:border-[#882221] focus:bg-white focus:outline-none"
              />
              <span className="mt-1 block text-[11px] text-[#5C6578]">Người mua có thể mua ngay lập tức với mức giá này để kết thúc sớm phiên.</span>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="startAt" className="mb-1.5 block text-xs font-semibold text-[#0B0D12]">
                Thời gian mở phiên <span className="text-[#B42318]">*</span>
              </label>
              <input
                id="startAt"
                type="datetime-local"
                required
                value={form.startAt}
                onChange={(e) => {
                  setStartAtTouched(true);
                  setForm({ ...form, startAt: e.target.value });
                }}
                className="w-full rounded-lg border border-[#E7E9EE] bg-[#F9FAFB] px-3.5 py-2.5 text-sm text-[#0B0D12] focus:border-[#882221] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="endAt" className="mb-1.5 block text-xs font-semibold text-[#0B0D12]">
                Thời gian kết thúc <span className="text-[#B42318]">*</span>
              </label>
              <input
                id="endAt"
                type="datetime-local"
                required
                value={form.endAt}
                onChange={(e) => setForm({ ...form, endAt: e.target.value })}
                className="w-full rounded-lg border border-[#E7E9EE] bg-[#F9FAFB] px-3.5 py-2.5 text-sm text-[#0B0D12] focus:border-[#882221] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {/* Bàn giao tranh vật lý (Tùy chọn) */}
          <div className="space-y-3 rounded-xl border border-[#E7E9EE] bg-[#F9FAFB] p-4">
            <div className="flex items-start gap-3">
              <input
                id="hasPhysicalCopy"
                type="checkbox"
                checked={form.hasPhysicalCopy || false}
                onChange={(e) => setForm((prev) => ({ ...prev, hasPhysicalCopy: e.target.checked }))}
                className="mt-1 h-4 w-4 rounded border-[#D0D5DD] accent-[#882221]"
              />
              <div className="space-y-1">
                <label htmlFor="hasPhysicalCopy" className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-[#0B0D12]">
                  <Package size={16} className="text-[#882221]" /> Có thể cung cấp bản tranh vật lý cho người thắng cuộc
                </label>
                <p className="text-xs text-[#5C6578]">
                  {t('Người xem sẽ thấy huy hiệu')}{' '}
                  <span className="inline-flex items-center gap-1 align-middle font-semibold text-[#882221]">
                    <Frame size={11} aria-hidden /> {t('Có bản vật lý')}
                  </span>{' '}
                  {t(
                    'để quyết định đấu giá. Nếu người thắng yêu cầu nhận tranh thật, tiền sẽ được sàn tạm giữ ký quỹ cho đến khi người mua ký nhận PoD từ bưu cục.'
                  )}
                </p>
              </div>
            </div>

            {form.hasPhysicalCopy && (
              <div className="space-y-2 border-t border-[#E7E9EE] pt-3">
                <label className="block text-xs font-medium text-[#0B0D12]">
                  Mô tả bản tranh vật lý (kích thước, chất liệu khung, tình trạng, phương thức đóng gói):
                </label>
                <textarea
                  value={form.physicalDescription || ''}
                  onChange={(e) => setForm((prev) => ({ ...prev, physicalDescription: e.target.value }))}
                  maxLength={500}
                  rows={3}
                  placeholder="Ví dụ: Tranh sơn dầu trên toan hạt mịn 60x80cm, có đóng khung gỗ sồi kèm lót màng xốp khí chống va đập khi gửi bưu điện..."
                  className="w-full rounded-lg border border-[#E7E9EE] bg-white p-3 text-xs text-[#0B0D12] placeholder:text-[#98A2B3] focus:border-[#882221] focus:outline-none"
                />
                <p className="text-right text-[11px] text-[#5C6578]">
                  {(form.physicalDescription || '').length}/500 ký tự
                </p>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-[#E7E9EE] bg-[#F9FAFB] p-4 text-xs text-[#5C6578]">
            <p className="font-semibold text-[#0B0D12]">Quy chế sàn đấu giá:</p>
            <ul className="mt-2 list-inside list-disc space-y-1">
              <li>Khi người mua đặt giá, số tiền cọc tương ứng sẽ được tự động phong tỏa an toàn trong ví của họ.</li>
              <li>Nếu có người trả giá cao hơn, tiền cọc phong tỏa của người trả giá trước sẽ lập tức được hoàn trả 100% vào ví.</li>
              <li>Sau khi phiên kết thúc thành công, người thắng cuộc nhận toàn bộ quyền tài sản, quyền sở hữu độc bản và quyền khai thác thương mại tác phẩm.</li>
              <li><strong className="text-[#882221]">Bảo hộ Quyền nhân thân:</strong> Quyền tác giả gốc vĩnh viễn thuộc về Họa sĩ sáng tác; người mua không được mạo danh tác giả của tác phẩm.</li>
            </ul>
          </div>

          {/* Điều lệ & Cam kết bàn giao quyền thương mại */}
          <div
            className={`rounded-xl border p-4 transition-colors ${
              agreedCommercialRights
                ? 'border-[#ABEFC6] bg-[#ECFDF3]/60'
                : 'border-[#FEDF89] bg-[#FFFAEB]/70'
            }`}
          >
            <div className="flex items-start gap-3">
              <input
                id="agreeCommercialRights"
                type="checkbox"
                checked={agreedCommercialRights}
                onChange={(e) => {
                  setAgreedCommercialRights(e.target.checked);
                  if (e.target.checked && error?.includes('Văn bản bàn giao')) {
                    setError(null);
                  }
                }}
                className="mt-0.5 size-4 shrink-0 cursor-pointer rounded border-[#D0D5DD] accent-[#882221]"
              />
              <div className="flex-1 space-y-2">
                <label
                  htmlFor="agreeCommercialRights"
                  className="block cursor-pointer select-none text-xs leading-relaxed text-[#0B0D12]"
                >
                  Tôi cam kết bàn giao 100% quyền tài sản &amp; quyền khai thác thương mại cho người thắng phiên, đồng thời giữ nguyên vĩnh viễn quyền tác giả sáng tạo gốc (Quyền nhân thân không thể chuyển nhượng) theo quy định trong{' '}
                  <strong className="font-semibold text-[#067647] underline decoration-[#067647] underline-offset-2">
                    Văn bản bàn giao quyền khai thác thương mại
                  </strong>{' '}
                  (người mua toàn quyền sử dụng thương mại nhưng không được mạo danh tác giả).
                </label>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCommercialRightsModal(true)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E7E9EE] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B0D12] transition hover:border-[#882221] hover:text-[#882221]"
                  >
                    <FileText size={14} /> Xem điều lệ bàn giao quyền thương mại
                  </button>

                  {agreedCommercialRights ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#067647]">
                      <CheckCircle2 size={13} /> Đã đồng ý điều lệ
                    </span>
                  ) : (
                    <span className="text-[11px] font-medium text-[#B54708]">
                      * Bắt buộc đồng ý trước khi tạo phiên
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-[#E7E9EE] pt-5">
            <Link
              href="/auctions"
              className="rounded-lg border border-[#E7E9EE] bg-white px-4 py-2 text-xs font-semibold text-[#5C6578] hover:bg-[#F9FAFB] hover:text-[#0B0D12]"
            >
              Hủy
            </Link>
            <button
              type="submit"
              disabled={submitting || !agreedCommercialRights}
              className="inline-flex items-center gap-2 rounded-lg bg-[#882221] px-6 py-2.5 text-xs font-semibold text-white transition hover:bg-[#701A19] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Gavel size={15} /> {submitting ? 'Đang tạo phiên...' : 'Phát hành phiên đấu giá'}
            </button>
          </div>
        </form>
      </div>

      {/* Modal Văn bản bàn giao quyền khai thác thương mại */}
      {showCommercialRightsModal && (
        <CommercialRightsModal
          artworkTitle={selectedArtworkTitle}
          creatorName={user?.fullName || 'Tác giả'}
          onAgree={() => {
            setAgreedCommercialRights(true);
            if (error?.includes('Văn bản bàn giao')) {
              setError(null);
            }
          }}
          onClose={() => setShowCommercialRightsModal(false)}
        />
      )}
    </div>
  );
}
