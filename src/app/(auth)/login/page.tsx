'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';
import { authService } from '@/services/auth.service';
import { useLanguage } from '@/context/language-context';
import { useAuthStore } from '@/store/use-auth-store';
import { useGoogleAuth } from '@/features/auth/hooks/use-google-auth';
import { AccountPasswordSetupForm } from '@/features/auth/components/account-password-setup-form';
import { GoogleAuthButton } from '@/features/auth/components/auth-shell';
import { marketplaceService } from '@/features/marketplace/services/marketplace.service';
import {
  isGoogleRegistrationRequired,
  isPasswordSetupRequired,
  isTwoFactorRequired,
} from '@/types/auth.types';

/** Chỉ dùng khi chưa tải được tác phẩm thật từ marketplace (mất mạng, API lỗi...). */
const FALLBACK_WALL_IMGS = [
  'https://i.pinimg.com/736x/5f/5a/7d/5f5a7dbb5e6ff15a99de43c6a2476c00.jpg',
  'https://i.pinimg.com/736x/63/18/0a/63180ae4ea26794e3047eab348136875.jpg',
  'https://i.pinimg.com/736x/56/60/14/566014bf244ce8e2067fce2d8f56c655.jpg',
  'https://i.pinimg.com/736x/57/cc/43/57cc438cf9de075d1a1af02bdf9b9926.jpg',
  'https://i.pinimg.com/736x/fd/22/7a/fd227a3f80d191c2e828b0147cbe7bf0.jpg',
  'https://i.pinimg.com/736x/2d/85/d7/2d85d71ec023dd2128afa292b4c95b55.jpg',
  'https://i.pinimg.com/736x/c2/22/c9/c222c94b9c0e0d1b1a2fd1d8a963e183.jpg',
  'https://i.pinimg.com/736x/eb/02/b5/eb02b57e277e201c713820be5d16e03b.jpg',
  'https://i.pinimg.com/736x/7f/84/aa/7f84aa4a1be06d45315d937cf75eb927.jpg',
];

/** `.auth .wall .col` scrolls each column via CSS `animation: up`; needs duplicated content to loop seamlessly. */
function buildWallColumns(images: string[]) {
  return [0, 1, 2].map((c) => {
    const col = images.filter((_, i) => i % 3 === c);
    return [...col, ...col];
  });
}

function WaveText({ text }: { text: string }) {
  return (
    <em className="wave" data-no-translate="true">
      {[...text].map((ch, i) =>
        ch === ' ' ? (
          ' '
        ) : (
          <span key={i} className="ch" style={{ ['--i' as string]: i }}>
            {ch}
          </span>
        ),
      )}
    </em>
  );
}

const seedAccounts = [
  { label: 'Client', email: 'client.demo@dillustration.test', password: 'Demo@123456' },
  { label: 'Creator', email: 'creator.demo@dillustration.test', password: 'Demo@123456' },
  { label: 'Admin', email: 'admin.demo@dillustration.local', password: 'Seed123!' },
] as const;

interface LoginFormValues {
  emailOrUsername: string;
  password: string;
  remember?: boolean;
}

export default function LoginPage() {
  const router = useRouter();
  const { lang, setLang } = useLanguage();
  const isEng = lang === 'ENG';
  const setAuth = useAuthStore((state) => state.setAuth);

  const loginSchema = useMemo(
    () =>
      z.object({
        emailOrUsername: z
          .string()
          .min(1, isEng ? 'Email or username is required' : 'Vui lòng nhập email hoặc tên đăng nhập'),
        password: z.string().min(1, isEng ? 'Password is required' : 'Vui lòng nhập mật khẩu'),
        remember: z.boolean().optional(),
      }),
    [isEng],
  );

  const [wallImages, setWallImages] = useState<string[]>(FALLBACK_WALL_IMGS);

  useEffect(() => {
    let active = true;
    marketplaceService
      .getArtworksPage({ page: 1, pageSize: 60 })
      .then((res) => {
        if (!active) return;
        const live = res.items
          .filter((item) => item.moderationStatus === 'Approved' && item.imageUrl)
          .map((item) => item.thumbnailUrl || item.imageUrl);
        if (live.length >= 9) setWallImages(live);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const wallColumns = useMemo(() => buildWallColumns(wallImages), [wallImages]);

  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [formErr, setFormErr] = useState('');
  const [twoFactorTicket, setTwoFactorTicket] = useState<string | null>(null);
  const [pendingEmail, setPendingEmail] = useState('');
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [googleRegistration, setGoogleRegistration] = useState<{
    ticket: string;
    email: string;
    fullName: string | null;
  } | null>(null);
  const [passwordSetup, setPasswordSetup] = useState<{
    ticket: string;
    email: string;
    fullName: string | null;
  } | null>(null);

  const googleLogin = useGoogleAuth(
    (email, ticket) => {
      setPendingEmail(email);
      setTwoFactorTicket(ticket);
    },
    (ticket, email, fullName) => {
      setGoogleRegistration({ ticket, email, fullName });
    },
    (ticket, email, fullName) => {
      setPasswordSetup({ ticket, email, fullName });
    },
  );

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { remember: true },
  });

  const redirectAfterLogin = () => {
    router.push('/');
  };

  const onSubmit = async (data: LoginFormValues) => {
    setIsLoading(true);
    setFormErr('');
    try {
      const response = await authService.login({
        emailOrUsername: data.emailOrUsername,
        password: data.password,
      });
      if (isTwoFactorRequired(response)) {
        setPendingEmail(response.email);
        setTwoFactorTicket(response.twoFactorTicket);
        toast.success(isEng ? 'Enter the 2FA code sent to your email.' : 'Vui lòng nhập mã xác thực 2 bước.');
        return;
      }
      if (isGoogleRegistrationRequired(response)) {
        setGoogleRegistration({
          ticket: response.registrationTicket,
          email: response.suggestedEmail,
          fullName: response.suggestedFullName ?? null,
        });
        return;
      }
      if (isPasswordSetupRequired(response)) {
        setPasswordSetup({
          ticket: response.passwordSetupTicket,
          email: response.email,
          fullName: response.fullName ?? null,
        });
        return;
      }
      setAuth(response);
      toast.success(isEng ? 'Signed in successfully' : 'Đăng nhập thành công');
      redirectAfterLogin();
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : isEng
            ? 'Login failed. Please check your credentials.'
            : 'Đăng nhập thất bại. Vui lòng kiểm tra lại.';
      setFormErr(msg);
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerify2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!twoFactorTicket || !twoFactorCode.trim()) return;
    setIsVerifying(true);
    try {
      const res = await authService.verifyTwoFactorLogin({
        email: pendingEmail,
        twoFactorTicket,
        code: twoFactorCode.trim(),
      });
      if (isPasswordSetupRequired(res)) {
        setTwoFactorTicket(null);
        setPasswordSetup({
          ticket: res.passwordSetupTicket,
          email: res.email,
          fullName: res.fullName ?? null,
        });
        return;
      }
      setAuth(res);
      toast.success(isEng ? 'Verified!' : 'Xác thực thành công!');
      redirectAfterLogin();
    } catch (err: unknown) {
      toast.error(
        err instanceof Error
          ? err.message
          : isEng
            ? 'Invalid verification code.'
            : 'Mã xác thực không hợp lệ.',
      );
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <main className="auth">
      <aside className="art">
        <div className="wall" id="wall">
          {wallColumns.map((col, i) => (
            <div className="col" key={i}>
              {col.map((src, j) => (
                <img key={j} src={src} alt="" />
              ))}
            </div>
          ))}
        </div>
        <Link className="logo" href="/">
          <em>dillustration</em>
          <sup>®</sup>
        </Link>
        <div className="quote intro" style={{ ['--d' as string]: 300 }}>
          <span className="tag">{isEng ? 'Welcome back' : 'Chào mừng trở lại'}</span>
          <h2>
            {isEng ? 'The gallery ' : 'Phòng tranh '}
            <WaveText text={isEng ? 'missed you' : 'nhớ bạn'} />
          </h2>
          <p>
            {isEng
              ? 'New works, open auctions and contests are waiting for you.'
              : 'Những tác phẩm mới, phiên đấu giá và cuộc thi đang mở vẫn đang chờ bạn ghé qua.'}
          </p>
        </div>
      </aside>

      <section className="form-side">
        <Link className="home" href="/">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="m15 6-6 6 6 6" />
          </svg>
          <span>{isEng ? 'Back to home' : 'Về trang chủ'}</span>
        </Link>

        <div className="lang" id="lang" data-l={isEng ? 'en' : 'vi'}>
          <i />
          <button type="button" className={!isEng ? 'on' : undefined} onClick={() => setLang('VIE')}>
            VI
          </button>
          <button type="button" className={isEng ? 'on' : undefined} onClick={() => setLang('ENG')}>
            EN
          </button>
        </div>

        <h1 className="intro" style={{ ['--d' as string]: 120 }}>
          {isEng ? (
            <>
              Log <em>in</em>
            </>
          ) : (
            <>
              Đăng <em>nhập</em>
            </>
          )}
        </h1>
        <p className="lead intro" style={{ ['--d' as string]: 220 }}>
          {isEng
            ? 'Welcome back to the digital art gallery and marketplace.'
            : 'Chào mừng bạn quay lại phòng trưng bày và giao dịch tranh số.'}
        </p>

        {passwordSetup ? (
          <AccountPasswordSetupForm
            introText={
              isEng
                ? `Set up a username and password for ${passwordSetup.email}`
                : `Thiết lập tên đăng nhập và mật khẩu cho tài khoản ${passwordSetup.email}`
            }
            submitLabel={isEng ? 'Complete & Sign In' : 'Hoàn tất & Đăng nhập'}
            submittingLabel={isEng ? 'Saving…' : 'Đang lưu…'}
            onSubmit={(username, password) =>
              authService.completeAccountPasswordSetup({
                email: passwordSetup.email,
                setupTicket: passwordSetup.ticket,
                username,
                password,
              })
            }
            onSuccess={(authRes) => {
              setAuth(authRes);
              redirectAfterLogin();
            }}
            onCancel={() => setPasswordSetup(null)}
          />
        ) : twoFactorTicket ? (
          <form onSubmit={handleVerify2FA} className="intro" style={{ ['--d' as string]: 260 }}>
            <label className="field">
              <span>
                {isEng
                  ? `Two-factor code (sent to ${pendingEmail})`
                  : `Mã xác thực 2 bước (gửi tới ${pendingEmail})`}
              </span>
              <input
                className="input"
                value={twoFactorCode}
                onChange={(e) => setTwoFactorCode(e.target.value)}
                placeholder={isEng ? 'Enter 6-digit OTP code' : 'Nhập mã OTP 6 chữ số'}
              />
            </label>
            <button className="btn block" type="submit" disabled={isVerifying} style={{ marginTop: 14 }}>
              {isVerifying ? (isEng ? 'Verifying…' : 'Đang xác thực…') : isEng ? 'Confirm' : 'Xác nhận'}
            </button>
            <button
              type="button"
              className="btn outline block"
              style={{ marginTop: 10 }}
              onClick={() => setTwoFactorTicket(null)}
            >
              {isEng ? 'Back' : 'Quay lại'}
            </button>
          </form>
        ) : googleRegistration ? (
          <div className="intro" style={{ ['--d' as string]: 260 }}>
            <p className="muted" style={{ marginBottom: 14 }}>
              {isEng ? (
                <>
                  Email <b>{googleRegistration.email}</b> does not have an account yet. Please complete sign-up on the Register page.
                </>
              ) : (
                <>
                  Email <b>{googleRegistration.email}</b> chưa có tài khoản. Vui lòng hoàn tất đăng ký tại trang Đăng ký.
                </>
              )}
            </p>
            <Link className="btn block" href="/register">
              {isEng ? 'Go to Register' : 'Chuyển tới trang Đăng ký'}
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="intro" style={{ ['--d' as string]: 320 }} noValidate>
            <label className="field">
              <span>{isEng ? 'Email or username' : 'Email hoặc Tên đăng nhập'}</span>
              <input
                className="input"
                autoComplete="username"
                placeholder={isEng ? 'you@email.com' : 'ban@email.com'}
                {...register('emailOrUsername')}
              />
              {errors.emailOrUsername && <span className="err">{errors.emailOrUsername.message}</span>}
            </label>

            <label className="field">
              <span>{isEng ? 'Password' : 'Mật khẩu'}</span>
              <div className="pw">
                <input
                  className="input"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  {...register('password')}
                />
                <button
                  type="button"
                  aria-label={isEng ? 'Show password' : 'Hiện mật khẩu'}
                  onClick={() => setShowPassword((v) => !v)}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                </button>
              </div>
              {errors.password && <span className="err">{errors.password.message}</span>}
            </label>

            <div className="row">
              <label className="check">
                <input type="checkbox" {...register('remember')} />
                <span>{isEng ? 'Remember me' : 'Ghi nhớ đăng nhập'}</span>
              </label>
              <Link href="/forgot-password">{isEng ? 'Forgot password?' : 'Quên mật khẩu?'}</Link>
            </div>

            {formErr && (
              <div className="err" aria-live="polite">
                {formErr}
              </div>
            )}

            <button className="btn block" type="submit" disabled={isLoading}>
              <span>
                {isLoading ? (isEng ? 'Signing in…' : 'Đang đăng nhập…') : isEng ? 'Log in' : 'Đăng nhập'}
              </span>
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
                <path d="M3 8h10M9 4l4 4-4 4" />
              </svg>
            </button>

            <div className="or">{isEng ? 'OR CONTINUE WITH' : 'HOẶC TIẾP TỤC VỚI'}</div>

            <GoogleAuthButton onClick={() => googleLogin()} />

            {process.env.NODE_ENV !== 'production' && (
              <div style={{ marginTop: 14, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {seedAccounts.map((acc) => (
                  <button
                    key={acc.label}
                    type="button"
                    className="btn outline sm"
                    onClick={() => {
                      setValue('emailOrUsername', acc.email);
                      setValue('password', acc.password);
                    }}
                  >
                    Demo {acc.label}
                  </button>
                ))}
              </div>
            )}

            <p className="swap">
              <span>{isEng ? 'No account yet?' : 'Chưa có tài khoản?'}</span>{' '}
              <Link href="/register">{isEng ? 'Sign up now' : 'Đăng ký ngay'}</Link>
            </p>
          </form>
        )}

        <p className="legal">
          © 2026 DILLUSTRATION · <Link href="/privacy">{isEng ? 'Privacy' : 'Bảo mật'}</Link> ·{' '}
          <Link href="/guide">{isEng ? 'Guide' : 'Hướng dẫn'}</Link>
        </p>
      </section>
    </main>
  );
}
