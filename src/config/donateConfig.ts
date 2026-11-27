/**
 * Cấu hình mục Ủng hộ (Donate) tích hợp VietQR API động.
 *
 * Chỉ cần đổi `vietQrBankId`, `accountNumber`, `accountHolder` bên dưới:
 * - Mã ngân hàng VietQR phổ biến: 'MB', 'VCB', 'TCB', 'ACB', 'BIDV', 'ICB' (VietinBank),
 *   'VPB', 'TPB', 'STB' (Sacombank), 'VIB', 'SHB', 'MSB', 'OCB', 'HDB', 'AGRIBANK'
 * - Template VietQR: 'compact2' (có logo + STK + số tiền), 'compact', 'qr_only', 'print'
 */
export const DONATE_CONFIG = {
  /** Mã ngắn hoặc BIN ngân hàng theo chuẩn VietQR API */
  vietQrBankId: 'MB',
  /** Mẫu hiển thị mã VietQR */
  vietQrTemplate: 'compact2',
  /** Tên ngân hàng hiển thị cho người dùng */
  bankName: 'Ngân hàng TMCP Quân Đội (MB Bank)',
  /** Số tài khoản nhận ủng hộ (không dấu cách khi gọi API) */
  accountNumber: '8858989898989',
  /** Tên chủ tài khoản (in hoa không dấu) */
  accountHolder: 'NGUYEN DUC DUY',
  /** Tiền tố nội dung chuyển khoản */
  transferPrefix: 'UNGHO VEXA',
  /** Lời nhắn cảm ơn hiển thị ở phần ủng hộ */
  thankYouMessage:
    'Mọi đóng góp dù nhỏ đều là nguồn động lực to lớn giúp duy trì máy chủ và phát triển thêm nhiều tính năng miễn phí cho giáo viên và học sinh.',
};

export const DONATE_TIERS = [
  { id: 'coffee', label: '1 ly cà phê', amount: 20000, amountText: '20.000đ', emoji: '☕', note: 'CAFE' },
  { id: 'lunch', label: 'Tiếp sức', amount: 50000, amountText: '50.000đ', emoji: '🍜', note: 'TIEPSUC' },
  { id: 'server', label: 'Duy trì server', amount: 100000, amountText: '100.000đ', emoji: '🚀', note: 'SERVER' },
  { id: 'custom', label: 'Tùy tâm', amount: 150000, amountText: 'Kéo chọn', emoji: '💛', note: 'TUYTAM' },
];

export function buildVietQrUrl(params: {
  bankId?: string;
  accountNumber?: string;
  accountHolder?: string;
  template?: string;
  amount: number;
  addInfo: string;
}): string {
  const bankId = encodeURIComponent((params.bankId || DONATE_CONFIG.vietQrBankId).trim());
  const accNo = encodeURIComponent(
    (params.accountNumber || DONATE_CONFIG.accountNumber).replace(/\s+/g, '')
  );
  const template = encodeURIComponent(params.template || DONATE_CONFIG.vietQrTemplate);
  const query = new URLSearchParams();
  if (Number.isFinite(params.amount) && params.amount > 0) {
    query.set('amount', String(Math.round(params.amount)));
  }
  if (params.addInfo.trim()) {
    query.set('addInfo', params.addInfo.trim());
  }
  const holder = (params.accountHolder || DONATE_CONFIG.accountHolder).trim();
  if (holder) {
    query.set('accountName', holder);
  }
  return `https://img.vietqr.io/image/${bankId}-${accNo}-${template}.png?${query.toString()}`;
}
