import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import { Wordmark } from '@/components/brand/wordmark';

export type StateAction = {
  label: string;
  /** Điều hướng bằng `Link`. Bỏ trống nếu dùng `onClick`. */
  href?: string;
  /** Hành động tại chỗ (retry, mở modal…). Chỉ dùng được từ client component. */
  onClick?: () => void;
  variant?: 'primary' | 'ghost';
};

interface StateScreenProps {
  icon: LucideIcon;
  /** Nhãn nhỏ phía trên tiêu đề: "404", "403", "Lỗi 500"… */
  code?: string;
  title: string;
  description?: React.ReactNode;
  actions?: StateAction[];
  /** Ghi chú nhỏ dưới nút, ví dụ mã lỗi để báo cho hỗ trợ. */
  footnote?: React.ReactNode;
  /** Hiện logo ở trên khung (dùng cho trang đứng một mình, không có header). */
  showBrand?: boolean;
  /** `false` khi đặt trong một khung đã có layout riêng (admin, workspace…). */
  fullPage?: boolean;
  children?: React.ReactNode;
}

const PRIMARY =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#882221] px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#701B1A] active:scale-[0.99]';
const GHOST =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-[#E7E9EE] bg-white px-5 text-sm font-medium text-[#0B0D12] shadow-xs transition-colors hover:bg-[#F9FAFB] hover:border-[#D0D5DD]';

/**
 * Khung báo trạng thái dùng chung: 404, 403, lỗi runtime, "cần đăng nhập", "chưa có dữ liệu".
 *
 * Một hình thức duy nhất cho mọi trang báo lỗi để người dùng không gặp ba kiểu thông báo
 * khác nhau ở ba chỗ khác nhau. Không dùng hook nên render được cả ở server component.
 */
export function StateScreen({
  icon: Icon,
  code,
  title,
  description,
  actions = [],
  footnote,
  showBrand = false,
  fullPage = true,
  children,
}: StateScreenProps) {
  return (
    <div
      className={`flex w-full flex-col items-center justify-center px-4 py-16 ${
        fullPage
          ? showBrand
            ? 'min-h-[100dvh] bg-[#FFFCF1]'
            : 'min-h-[calc(100vh-var(--nav-h,4.5rem))] bg-[#FFFCF1]'
          : ''
      }`}
    >
      {showBrand ? (
        <div className="mb-8">
          <Wordmark size="lg" />
        </div>
      ) : null}

      <div className="w-full max-w-lg rounded-2xl border border-[#E7E9EE] bg-white px-6 py-10 text-center shadow-[0_12px_36px_-20px_rgba(16,24,40,0.18)] sm:px-10">
        <span className="mx-auto mb-5 flex size-14 items-center justify-center rounded-full bg-[#F7ECEC] text-[#882221]">
          <Icon size={26} aria-hidden="true" />
        </span>

        {code ? (
          <p className="inline-flex items-center rounded-full border border-[#882221]/20 bg-[#F7ECEC] px-3 py-0.5 text-[11px] font-semibold tracking-wide text-[#882221]">
            {code}
          </p>
        ) : null}

        <h1 className="mt-3 text-xl font-semibold tracking-tight leading-snug text-[#0B0D12] sm:text-2xl">
          {title}
        </h1>

        {description ? (
          <p className="mx-auto mt-2.5 max-w-md text-sm leading-6 text-[#667085]">{description}</p>
        ) : null}

        {children}

        {actions.length > 0 ? (
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            {actions.map((action) =>
              action.href ? (
                <Link
                  key={action.label}
                  href={action.href}
                  className={action.variant === 'ghost' ? GHOST : PRIMARY}
                >
                  {action.label}
                </Link>
              ) : (
                <button
                  key={action.label}
                  type="button"
                  onClick={action.onClick}
                  className={action.variant === 'ghost' ? GHOST : PRIMARY}
                >
                  {action.label}
                </button>
              )
            )}
          </div>
        ) : null}

        {footnote ? <p className="mt-6 text-xs leading-5 text-[#667085]">{footnote}</p> : null}
      </div>
    </div>
  );
}

export default StateScreen;
