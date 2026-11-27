import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Coffee,
  Copy,
  Heart,
  Loader2,
  QrCode,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { DONATE_CONFIG, DONATE_TIERS, buildVietQrUrl } from '../config/donateConfig';
import { useAuth } from '../context/AuthContext';
import { pushNotification } from '../utils/notificationStore';

const SLIDER_MIN = 10000;
const SLIDER_MAX = 1000000;
const SLIDER_STEP = 5000;
const QUICK_SLIDER_MARKS = [10000, 100000, 250000, 500000, 1000000];

function formatVnd(amount: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(Math.max(0, Math.round(amount)))}đ`;
}

export const DonateView: React.FC = () => {
  const { user } = useAuth();
  const [selectedTierId, setSelectedTierId] = useState<string>(DONATE_TIERS[0].id);
  const [customAmount, setCustomAmount] = useState<number>(150000);
  const [donorMessage, setDonorMessage] = useState<string>('');
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [qrLoading, setQrLoading] = useState<boolean>(true);
  const [qrError, setQrError] = useState<boolean>(false);
  const [recording, setRecording] = useState<boolean>(false);
  const [thankYouDone, setThankYouDone] = useState<boolean>(false);

  const selectedTier = DONATE_TIERS.find((t) => t.id === selectedTierId) || DONATE_TIERS[0];
  const isCustomMode = selectedTier.id === 'custom';
  const activeAmount = isCustomMode ? customAmount : selectedTier.amount;
  const transferNote = `${DONATE_CONFIG.transferPrefix} ${selectedTier.note}`.trim();

  const [debouncedAmount, setDebouncedAmount] = useState<number>(activeAmount);
  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedAmount(activeAmount);
    }, isCustomMode ? 280 : 0);
    return () => window.clearTimeout(t);
  }, [activeAmount, isCustomMode]);

  const vietQrUrl = buildVietQrUrl({
    amount: debouncedAmount,
    addInfo: transferNote,
  });

  useEffect(() => {
    setQrLoading(true);
    setQrError(false);
  }, [vietQrUrl]);

  const copyText = (field: string, value: string) => {
    navigator.clipboard.writeText(value).catch(() => {});
    setCopiedField(field);
    window.setTimeout(() => setCopiedField((prev) => (prev === field ? null : prev)), 1600);
  };

  // Silently record donation into SQLite database (never listed publicly on the website)
  const handleConfirmDonation = async () => {
    if (recording || activeAmount < 1000) return;
    setRecording(true);
    try {
      const token = localStorage.getItem('azota_auth_token');
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;

      await fetch('/api/donations', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          donorName: user?.fullName || user?.username || 'Người ủng hộ',
          amount: activeAmount,
          tierId: selectedTier.id,
          transferNote,
          bankName: DONATE_CONFIG.bankName,
          message: donorMessage.trim(),
        }),
      });

      setThankYouDone(true);
      setDonorMessage('');
      pushNotification({
        userId: user?.id,
        category: 'donate_qr_updated',
        title: 'Cảm ơn bạn đã ủng hộ Vexa!',
        message: `Đã ghi nhận tấm lòng ủng hộ ${formatVnd(activeAmount)} của bạn.`,
      });
      window.setTimeout(() => setThankYouDone(false), 5000);
    } catch {
      // ignore network error
    } finally {
      setRecording(false);
    }
  };

  const sliderPct = Math.min(
    100,
    Math.max(
      0,
      ((Math.min(SLIDER_MAX, Math.max(SLIDER_MIN, customAmount)) - SLIDER_MIN) /
        (SLIDER_MAX - SLIDER_MIN)) *
        100
    )
  );

  return (
    <div className="space-y-6 pb-8">
      {/* Warm Gradient Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-rose-600 via-pink-600 to-amber-500 p-6 text-white shadow-sm sm:p-8">
        <div className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full bg-white/15 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-12 left-1/4 h-36 w-36 rounded-full bg-amber-300/20 blur-2xl" />

        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-bold backdrop-blur-xs">
              <Heart className="h-3.5 w-3.5 fill-amber-300 text-amber-300" />
              Ủng hộ phát triển Vexa
            </div>
            <h1 className="mt-3 text-2xl font-extrabold sm:text-3xl">
              Tiếp sức cho nền tảng thi trắc nghiệm miễn phí
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-rose-50">
              {DONATE_CONFIG.thankYouMessage}
            </p>
          </div>
          <div className="hidden h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white/20 backdrop-blur-xs sm:flex">
            <Coffee className="h-8 w-8 text-amber-200" />
          </div>
        </div>
      </section>

      {/* Main Donate Grid: Left = Pinned Large VietQR Card, Right = Tiers, Slider & Bank Details */}
      <div className="grid items-start gap-6 lg:grid-cols-12">
        {/* Dynamic VietQR Card — Pinned & Large */}
        <div className="flex flex-col items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-sm lg:sticky lg:top-6 lg:col-span-5">
          <div className="w-full">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1 text-xs font-bold text-rose-600">
              <QrCode className="h-3.5 w-3.5" />
              Quét mã VietQR chuyển khoản nhanh
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              Số tiền:{' '}
              <strong className="text-base font-black text-rose-600">{formatVnd(activeAmount)}</strong>
            </p>
          </div>

          {/* Large, Crisp QR Display Frame (kept bright white even in Dark Mode for instant scanning) */}
          <div className="qr-light-surface relative flex min-h-[280px] w-full max-w-[380px] flex-col items-center justify-center overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-2 shadow-sm sm:min-h-[360px]">
            {qrError ? (
              <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
                <QrCode className="h-12 w-12 text-slate-300" />
                <p className="mt-2 text-xs font-bold text-slate-700">
                  Không thể tải mã QR ngay lúc này
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Vui lòng kiểm tra kết nối mạng hoặc sử dụng thông tin chuyển khoản bên cạnh.
                </p>
              </div>
            ) : (
              <>
                {qrLoading && (
                  <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-white/85 backdrop-blur-[1px]">
                    <Loader2 className="h-6 w-6 animate-spin text-rose-500" />
                    <span className="text-xs font-bold text-slate-600">Đang tạo mã QR...</span>
                  </div>
                )}
                <img
                  key={vietQrUrl}
                  src={vietQrUrl}
                  alt={`VietQR ủng hộ ${formatVnd(debouncedAmount)}`}
                  onLoad={() => setQrLoading(false)}
                  onError={() => {
                    setQrLoading(false);
                    setQrError(true);
                  }}
                  className="h-auto w-full rounded-xl object-contain"
                />
              </>
            )}
          </div>

          <div className="w-full space-y-2.5 pt-1">
            <input
              type="text"
              value={donorMessage}
              onChange={(e) => setDonorMessage(e.target.value)}
              placeholder="Gửi lời nhắn tới đội ngũ Vexa (không bắt buộc)"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs outline-none focus:border-rose-400"
            />
            <button
              type="button"
              onClick={handleConfirmDonation}
              disabled={recording || activeAmount < 1000}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-rose-600 to-pink-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:from-rose-700 hover:to-pink-700 disabled:opacity-60"
            >
              {recording ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Heart className="h-4 w-4 fill-white" />
              )}
              {recording ? 'Đang ghi nhận...' : 'Tôi đã chuyển khoản ủng hộ'}
            </button>
            {thankYouDone && (
              <div className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                Cảm ơn tấm lòng của bạn rất nhiều!
              </div>
            )}
          </div>
        </div>

        {/* Right: Tiers + Custom Amount Slider + Bank Details */}
        <div className="space-y-5 lg:col-span-7">
          {/* Suggested Support Amounts */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-slate-700">
              <Sparkles className="h-4 w-4 text-amber-500" />
              Chọn mức ủng hộ
            </h2>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {DONATE_TIERS.map((tier) => {
                const active = selectedTierId === tier.id;
                return (
                  <button
                    key={tier.id}
                    type="button"
                    onClick={() => setSelectedTierId(tier.id)}
                    className={`rounded-xl border p-3 text-center transition ${
                      active
                        ? 'border-rose-400 bg-rose-50/80 ring-2 ring-rose-500/15'
                        : 'border-slate-200 bg-white hover:border-rose-200 hover:bg-rose-50/30'
                    }`}
                  >
                    <span className="text-xl">{tier.emoji}</span>
                    <p className="mt-1 text-xs font-bold text-slate-800">{tier.label}</p>
                    <p
                      className={`mt-0.5 text-xs font-extrabold ${
                        active ? 'text-rose-600' : 'text-slate-500'
                      }`}
                    >
                      {tier.id === 'custom' && active ? formatVnd(customAmount) : tier.amountText}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Interactive Range Slider + Direct Input for "Tùy tâm" */}
            {isCustomMode && (
              <div className="animate-card-fade mt-5 rounded-2xl border border-rose-200/80 bg-gradient-to-br from-rose-50/70 via-amber-50/40 to-white p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
                      <SlidersHorizontal className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-xs font-extrabold text-slate-800">
                        Kéo thanh chọn số tiền Tùy Tâm
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Mã QR bên trái sẽ tự động cập nhật theo số tiền bạn chọn
                      </p>
                    </div>
                  </div>
                  <span className="rounded-xl bg-rose-600 px-3.5 py-1.5 font-mono text-base font-black text-white shadow-sm">
                    {formatVnd(customAmount)}
                  </span>
                </div>

                {/* Styled Range Slider */}
                <div className="mt-4">
                  <input
                    type="range"
                    min={SLIDER_MIN}
                    max={SLIDER_MAX}
                    step={SLIDER_STEP}
                    value={Math.min(SLIDER_MAX, Math.max(SLIDER_MIN, customAmount))}
                    onChange={(e) => setCustomAmount(Number(e.target.value))}
                    style={{
                      background: `linear-gradient(to right, #e11d48 0%, #f59e0b ${sliderPct}%, #e2e8f0 ${sliderPct}%, #e2e8f0 100%)`,
                    }}
                    className="h-2.5 w-full cursor-pointer appearance-none rounded-full accent-rose-600"
                  />
                  <div className="mt-2 flex items-center justify-between text-[10px] font-bold text-slate-400">
                    {QUICK_SLIDER_MARKS.map((mark) => (
                      <button
                        key={mark}
                        type="button"
                        onClick={() => setCustomAmount(mark)}
                        className={`rounded px-1.5 py-0.5 transition hover:bg-rose-100 hover:text-rose-700 ${
                          customAmount === mark ? 'bg-rose-100 text-rose-700' : ''
                        }`}
                      >
                        {mark >= 1000000 ? '1tr' : `${mark / 1000}k`}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Direct Numeric Input */}
                <div className="mt-4 flex flex-wrap items-center gap-2.5 border-t border-rose-100 pt-3.5">
                  <label className="text-xs font-bold text-slate-600">Hoặc nhập số tiền (VNĐ):</label>
                  <div className="relative flex-1 sm:max-w-[220px]">
                    <input
                      type="number"
                      min={1000}
                      step={1000}
                      value={customAmount}
                      onChange={(e) => setCustomAmount(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full rounded-xl border border-rose-200 bg-white py-2 pl-3.5 pr-10 font-mono text-sm font-extrabold text-slate-900 outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-500/15"
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                      đ
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Bank Transfer Details Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700">
              Thông tin chuyển khoản
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Bạn có thể quét mã QR hoặc sao chép nhanh thông tin chuyển khoản bên dưới.
            </p>

            <div className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-100 bg-slate-50/60">
              {[
                { key: 'bank', label: 'Ngân hàng', value: DONATE_CONFIG.bankName, copyable: false },
                {
                  key: 'account',
                  label: 'Số tài khoản',
                  value: DONATE_CONFIG.accountNumber,
                  copyable: true,
                },
                {
                  key: 'holder',
                  label: 'Chủ tài khoản',
                  value: DONATE_CONFIG.accountHolder,
                  copyable: true,
                },
                {
                  key: 'amount',
                  label: 'Số tiền',
                  value: formatVnd(activeAmount),
                  raw: String(Math.round(activeAmount)),
                  copyable: true,
                },
                {
                  key: 'note',
                  label: 'Nội dung CK',
                  value: transferNote,
                  copyable: true,
                },
              ].map((row) => (
                <div
                  key={row.key}
                  className="flex items-center justify-between gap-3 px-4 py-3 text-xs sm:text-sm"
                >
                  <span className="text-slate-500">{row.label}</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-slate-900">{row.value}</span>
                    {row.copyable && (
                      <button
                        type="button"
                        onClick={() =>
                          copyText(row.key, (row.raw ?? row.value).replace(/\s+/g, ''))
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-600 transition hover:border-azota-300 hover:text-azota-700"
                      >
                        {copiedField === row.key ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-600" />
                            Đã chép
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            Chép
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
