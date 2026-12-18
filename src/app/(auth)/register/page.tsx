'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';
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

interface RegisterFormValues {
  fullName: string;
  email: string;
  password: string;
  terms: boolean;
}

type VerifyState = 'idle' | 'sending' | 'sent' | 'confirming' | 'verified';

function passwordScore(pw: string) {
  let s = 0;
  if (pw.length >= 6) s++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++;
  if (/\d/.test(pw)) s++;
  if (/[^A-Za-z0-9]/.test(pw) || pw.length >= 10) s++;
  return s;
}

export default function RegisterPage() {
  const router = useRouter();
  const { lang, setLang } = useLanguage();
  const isEng = lang === 'ENG';
  const setAuth = useAuthStore((state) => state.setAuth);

  const registerSchema = useMemo(
    () =>
      z.object({
        fullName: z
          .string()
          .min(2, isEng ? 'Full name must be at least 2 characters' : 'Họ tên phải có ít nhất 2 ký tự'),
        email: z
          .string()
          .min(1, isEng ? 'Email address is required' : 'Vui lòng nhập địa chỉ email')
          .email(isEng ? 'Invalid email address' : 'Địa chỉ email không hợp lệ'),
        password: z
          .string()
          .min(6, isEng ? 'Password must be at least 6 characters' : 'Mật khẩu phải có ít nhất 6 ký tự'),
        terms: z.boolean().refine((val) => val === true, {
          message: isEng
            ? 'Please agree to the Platform Rules & Personal Data Policy'
            : 'Vui lòng đồng ý với Quy chế nền tảng & Chính sách bảo vệ dữ liệu cá nhân',
        }),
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

  const [roleChoice, setRoleChoice] = useState<'buyer' | 'artist'>('buyer');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [formErr, setFormErr] = useState('');
  const [verifyState, setVerifyState] = useState<VerifyState>('idle');
  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(null);
  const [verificationCode, setVerificationCode] = useState('');
  const [verificationTicket, setVerificationTicket] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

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
    undefined,
    (registrationTicket, suggestedEmail, suggestedFullName) => {
      setGoogleRegistration({
        ticket: registrationTicket,
        email: suggestedEmail,
        fullName: suggestedFullName,
      });
    },
    (passwordSetupTicket, email, fullName) => {
      setPasswordSetup({ ticket: passwordSetupTicket, email, fullName });
    },
  );

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => setResendCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { terms: false },
  });

  const emailValue = useWatch({ control, name: 'email' });
  const passwordValue = useWatch({ control, name: 'password' }) || '';
  const pwScore = passwordScore(passwordValue);

  const emailRegistration = register('email');
  const handleEmailChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    void emailRegistration.onChange(event);
    if (verifiedEmail && event.target.value !== verifiedEmail) {
      setVerifyState('idle');
      setVerificationTicket(null);
      setVerificationCode('');
    }
  };

  const handleSendCode = async () => {
    if (!emailValue || !emailValue.includes('@')) {
      toast.error(isEng ? 'Please enter a valid email address first.' : 'Vui lòng nhập email hợp lệ trước.');
      return;
    }
    setVerifyState('sending');
    try {
      await authService.sendVerificationCode(emailValue);
      setVerifyState('sent');
      setResendCooldown(60);
      toast.success(
        isEng ? 'Verification code sent, please check your inbox.' : 'Đã gửi mã xác minh, vui lòng kiểm tra hộp thư.',
      );
    } catch (err) {
      setVerifyState('idle');
      toast.error(
        err instanceof Error
          ? err.message
          : isEng
            ? 'Failed to send verification code.'
            : 'Gửi mã xác minh thất bại.',
      );
    }
  };

  const handleConfirmCode = async () => {
    if (!verificationCode.trim()) {
      toast.error(isEng ? 'Please enter the verification code.' : 'Vui lòng nhập mã xác minh.');
      return;
    }
    setVerifyState('confirming');
    try {
      const result = await authService.confirmVerificationCode(emailValue, verificationCode.trim());
      setVerificationTicket(result.verificationTicket);
      setVerifiedEmail(emailValue);
      setVerifyState('verified');
      toast.success(isEng ? 'Email verified!' : 'Xác thực email thành công!');
    } catch (err) {
      setVerifyState('sent');
      toast.error(
        err instanceof Error
          ? err.message
          : isEng
            ? 'Verification code is invalid or expired.'
            : 'Mã xác minh không đúng hoặc đã hết hạn.',
      );
    }
  };

  const onSubmit = async (data: RegisterFormValues) => {
    setFormErr('');
    if (verifyState !== 'verified' || !verificationTicket) {
      const msg = isEng ? 'Please verify your email before registering.' : 'Vui lòng xác thực email trước khi đăng ký.';
      setFormErr(msg);
      toast.error(msg);
      return;
    }

    setIsLoading(true);
    try {
      const res = await authService.register({
        fullName: data.fullName,
        email: data.email,
        password: data.password,
        verificationTicket,
      });
      setAuth(res);
      toast.success(isEng ? 'Account created!' : 'Đăng ký tài khoản thành công!');
      router.push(roleChoice === 'artist' ? '/become-creator' : '/');
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : isEng
            ? 'Registration failed. Please try again.'
            : 'Đăng ký thất bại. Vui lòng thử lại.';
      setFormErr(msg);
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const meterColors = ['', '#d9453a', '#e08b26', '#2a7b4f', '#23663a'];
  const meterLabels = isEng ? ['', 'Weak', 'Fair', 'Good', 'Strong'] : ['', 'Yếu', 'Trung bình', 'Khá mạnh', 'Mạnh'];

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
          <span className="tag">{isEng ? 'An invitation for you' : 'Lời mời dành cho bạn'}</span>
          <h2>
            {isEng ? 'Let your art be ' : 'Để tranh của bạn được '}
            <WaveText text={isEng ? 'found' : 'tìm thấy'} />
          </h2>
          <p>
            {isEng
              ? 'Join the dillustration Collective — commission, bid and share your work with people who truly love art.'
              : 'Gia nhập dillustration Collective — đặt vẽ, đấu giá và giao lưu tác phẩm cùng những người thật sự yêu tranh.'}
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
              Create an <em>account</em>
            </>
          ) : (
            <>
              Tạo <em>tài khoản</em>
            </>
          )}
        </h1>
        <p className="lead intro" style={{ ['--d' as string]: 220 }}>
          {isEng
            ? 'Join DILLUSTRATION to commission art, bid in auctions and share your work.'
            : 'Tham gia DILLUSTRATION để đặt vẽ tranh, đấu giá và giao lưu tác phẩm.'}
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
              router.push('/');
            }}
            onCancel={() => setPasswordSetup(null)}
          />
        ) : googleRegistration ? (
          <AccountPasswordSetupForm
            introText={
              isEng
                ? `Complete Google sign-up for ${googleRegistration.email}`
                : `Hoàn tất đăng ký Google cho ${googleRegistration.email}`
            }
            submitLabel={isEng ? 'Complete Sign Up' : 'Hoàn tất đăng ký'}
            submittingLabel={isEng ? 'Creating account…' : 'Đang tạo tài khoản…'}
            onSubmit={(username, password) =>
              authService.completeGoogleRegistration({
                registrationTicket: googleRegistration.ticket,
                username,
                password,
              })
            }
            onSuccess={(authRes) => {
              setAuth(authRes);
              router.push('/');
            }}
            onCancel={() => setGoogleRegistration(null)}
          />
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="intro" style={{ ['--d' as string]: 320 }} noValidate>
            <div className="role">
              <label>
                <input
                  type="radio"
                  name="roleChoice"
                  checked={roleChoice === 'buyer'}
                  onChange={() => setRoleChoice('buyer')}
                />
                <span>
                  <b>{isEng ? 'Collector' : 'Người yêu tranh'}</b>
                  <small>{isEng ? 'Commission, buy, bid' : 'Đặt vẽ, mua, đấu giá'}</small>
                </span>
              </label>
              <label>
                <input
                  type="radio"
                  name="roleChoice"
                  checked={roleChoice === 'artist'}
                  onChange={() => setRoleChoice('artist')}
                />
                <span>
                  <b>{isEng ? 'Artist' : 'Họa sĩ'}</b>
                  <small>{isEng ? 'Open a shop, take orders' : 'Mở gian hàng, nhận đơn'}</small>
                </span>
              </label>
            </div>

            <label className="field">
              <span>{isEng ? 'Full name' : 'Họ và tên'}</span>
              <input
                className="input"
                autoComplete="name"
                placeholder={isEng ? 'Jane Doe' : 'Nguyễn Văn A'}
                {...register('fullName')}
              />
              {errors.fullName && <span className="err">{errors.fullName.message}</span>}
            </label>

            <div className="field">
              <label htmlFor="m">{isEng ? 'Email address' : 'Địa chỉ Email'}</label>
              <div className="with-btn">
                <input
                  className="input"
                  id="m"
                  type="email"
                  autoComplete="email"
                  placeholder={isEng ? 'you@email.com' : 'ban@email.com'}
                  {...emailRegistration}
                  onChange={handleEmailChange}
                />
                <button
                  className="btn outline"
                  type="button"
                  disabled={verifyState === 'sending' || resendCooldown > 0 || verifyState === 'verified'}
                  onClick={handleSendCode}
                >
                  {verifyState === 'verified'
                    ? isEng
                      ? 'Verified'
                      : 'Đã xác thực'
                    : verifyState === 'sending'
                      ? isEng
                        ? 'Sending…'
                        : 'Đang gửi…'
                      : resendCooldown > 0
                        ? isEng
                          ? `Resend (${resendCooldown}s)`
                          : `Gửi lại (${resendCooldown}s)`
                        : isEng
                          ? 'Send code'
                          : 'Gửi mã'}
                </button>
              </div>
              {errors.email && <span className="err">{errors.email.message}</span>}

              {(verifyState === 'sent' || verifyState === 'confirming') && (
                <div className="otp" style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                  <input
                    className="input"
                    placeholder={isEng ? 'Enter OTP code from email' : 'Nhập mã OTP từ email'}
                    value={verificationCode}
                    onChange={(e) => setVerificationCode(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn sm"
                    disabled={verifyState === 'confirming'}
                    onClick={handleConfirmCode}
                  >
                    {verifyState === 'confirming'
                      ? isEng
                        ? 'Checking…'
                        : 'Đang kiểm…'
                      : isEng
                        ? 'Confirm'
                        : 'Xác nhận'}
                  </button>
                </div>
              )}
            </div>

            <label className="field">
              <span>{isEng ? 'Password' : 'Mật khẩu'}</span>
              <div className="pw">
                <input
                  className="input"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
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
              <div className="meter">
                {[1, 2, 3, 4].map((idx) => (
                  <i
                    key={idx}
                    style={{
                      background: pwScore >= idx ? meterColors[pwScore] : undefined,
                    }}
                  />
                ))}
              </div>
              {passwordValue && (
                <span className="meter-l" style={{ color: meterColors[pwScore] }}>
                  {isEng ? `Password strength: ${meterLabels[pwScore]}` : `Độ mạnh mật khẩu: ${meterLabels[pwScore]}`}
                </span>
              )}
              {errors.password && <span className="err">{errors.password.message}</span>}
            </label>

            <label className="check">
              <input type="checkbox" {...register('terms')} />
              <span>
                {isEng ? (
                  <>
                    I agree to the <Link href="/guide">Platform Rules</Link> and account data processing under the{' '}
                    <Link href="/privacy">Personal Data Protection Policy</Link>.
                  </>
                ) : (
                  <>
                    Tôi đồng ý với <Link href="/guide">Quy chế nền tảng</Link> và việc xử lý thông tin tài khoản theo{' '}
                    <Link href="/privacy">Chính sách bảo vệ dữ liệu cá nhân</Link>.
                  </>
                )}
              </span>
            </label>
            {errors.terms && <span className="err">{errors.terms.message}</span>}

            {formErr && (
              <div className="err" aria-live="polite">
                {formErr}
              </div>
            )}

            <button className="btn block" type="submit" disabled={isLoading}>
              <span>
                {isLoading
                  ? isEng
                    ? 'Creating account…'
                    : 'Đang tạo tài khoản…'
                  : isEng
                    ? 'Create account'
                    : 'Đăng ký tài khoản'}
              </span>
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
                <path d="M3 8h10M9 4l4 4-4 4" />
              </svg>
            </button>

            <div className="or">{isEng ? 'OR CONTINUE WITH' : 'HOẶC TIẾP TỤC VỚI'}</div>

            <GoogleAuthButton onClick={() => googleLogin()} />

            <p className="swap">
              <span>{isEng ? 'Already have an account?' : 'Đã có tài khoản?'}</span>{' '}
              <Link href="/login">{isEng ? 'Log in' : 'Đăng nhập'}</Link>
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
