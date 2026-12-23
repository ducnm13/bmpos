import { useMemo, useState } from 'react';
import { formatNumber, formatVariantLabel, formatVnd } from '../utils/format.js';
import { vietQrReady } from '../utils/vietqr.js';
import {
  IconCheck,
  IconClock,
  IconClose,
  IconNote,
  IconPrint,
  IconStore,
  IconUser,
  IconWarning
} from './Icons.jsx';

export const PAYMENT_OPTIONS = [
  { key: 'cash', label: 'Tiền mặt' },
  { key: 'transfer', label: 'Chuyển khoản' },
  { key: 'card', label: 'Thẻ' },
  { key: 'wallet', label: 'Ví' }
];

// Tiền mặt: mặc định thu đúng số tiền cần trả (không cần chọn/ nhập tiền khách đưa).

function formatOpenedAt(date) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function PaymentModal({
  open,
  onClose,
  cart,
  totals,
  promoInfo,
  promoBusy,
  onApplyPromo,
  onRemovePromo,
  paymentMethod,
  setPaymentMethod,
  bank,
  qrUrl,
  transferCode,
  onPrintQr,
  onConfirm,
  submitting,
  tableName,
  tableKind,
  categoryLabel,
  discountInput,
  setDiscountInput,
  scaleDiscount
}) {
  const [promoInput, setPromoInput] = useState('');
  const [localError, setLocalError] = useState('');

  const total = Number(totals.customerTotal) || 0;
  const openedAt = useMemo(() => formatOpenedAt(new Date()), [open]);
  const itemCount = useMemo(
    () => totals.lines.reduce((sum, line) => sum + (Number(line.quantity) || 0), 0),
    [totals.lines]
  );
  const qrReady = vietQrReady(bank);
  const canPay = !submitting && total >= 0;

  if (!open) return null;

  const kindLabel =
    tableKind === 'takeaway'
      ? 'Mang về'
      : tableKind === 'delivery'
        ? 'Giao đi'
        : tableKind === 'table'
          ? 'Tại bàn'
          : '';
  const orderTitle =
    tableKind === 'table' && tableName
      ? `Thanh toán #${tableName}${kindLabel ? ` · ${kindLabel}` : ''}`
      : `Thanh toán · ${tableName || kindLabel || 'Mang về'}`;
  const paidNow = total;

  const handleApply = async () => {
    const code = promoInput.trim();
    if (!code) {
      setLocalError('Nhập mã khuyến mãi trước khi áp dụng.');
      return;
    }
    setLocalError('');
    const result = await onApplyPromo(code);
    if (result && result.ok) setPromoInput('');
    else if (result && result.error) setLocalError(result.error);
  };

  return (
    <div
      className="modal-overlay payment-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Thanh toán đơn hàng"
    >
      <div className="payment-modal">
        {/* ---------- Cột trái: đơn hàng ---------- */}
        <section className="payment-order">
          <header className="payment-order-head">
            <h2>{orderTitle}</h2>
            <span className="payment-order-time">
              <span>{openedAt}</span>
              <IconClock size={16} />
            </span>
          </header>

          <div className="payment-customer-row">
            <span className="payment-customer-name">
              <IconUser size={16} /> Khách lẻ
            </span>
            <span
              className="payment-partial"
              title="Chưa hỗ trợ thanh toán từng phần"
            >
              Thanh toán từng phần
            </span>
          </div>

          <div className="payment-lines-wrap">
            <div className="payment-lines-head">
              <span>{categoryLabel || 'Món'}</span>
              <span>SL</span>
              <span>Đơn giá</span>
              <span>Thành tiền</span>
            </div>
            <ul className="payment-lines">
              {totals.lines.map((item, index) => (
                <li key={item.key}>
                  <div className="payment-line-main">
                    <strong>
                      {index + 1}. {item.name}
                    </strong>
                    {item.variantLabel ? (
                      <span className="payment-line-variant">
                        {formatVariantLabel(item.variantLabel)}
                      </span>
                    ) : null}
                    {item.toppings && item.toppings.length
                      ? item.toppings.map((topping) => (
                          <span
                            className="payment-line-toppings"
                            key={`${item.key}-${topping.productId || topping.id}`}
                          >
                            + {topping.quantity} {topping.name}
                          </span>
                        ))
                      : null}
                    {item.note ? (
                      <span className="payment-line-note">
                        <IconNote size={12} /> {item.note}
                      </span>
                    ) : null}
                  </div>
                  <span className="payment-line-qty">{item.quantity}</span>
                  <span className="payment-line-unit">
                    {formatVnd(item.unitCustomer)}
                  </span>
                  <strong className="payment-line-total">
                    {formatVnd(item.lineCustomer)}
                  </strong>
                </li>
              ))}
            </ul>
          </div>

          <footer className="payment-order-foot">
            <span>
              Tổng tiền hàng
              <em className="payment-count-badge">{itemCount}</em>
            </span>
            <strong>{formatVnd(totals.customerGoods)}</strong>
          </footer>
        </section>

        {/* ---------- Cột phải: chi tiết giao dịch ---------- */}
        <section className="payment-controls">
          <header className="payment-controls-head">
            <h3>Chi tiết giao dịch</h3>
            <button
              type="button"
              className="payment-close"
              onClick={onClose}
              aria-label="Đóng"
            >
              <IconClose size={18} />
            </button>
          </header>

          <div className="payment-controls-scroll">
            <div className="pay-detail-row">
              <span>
                Tổng tiền hàng
                <em className="payment-count-badge">{itemCount}</em>
              </span>
              <strong>{formatVnd(totals.customerGoods)}</strong>
            </div>

            <label className="pay-detail-row pay-detail-input" htmlFor="payment-discount">
              <span>Giảm giá</span>
              <span className="pay-inline-input">
                <input
                  id="payment-discount"
                  type="text"
                  inputMode="numeric"
                  value={discountInput ? formatNumber(discountInput) : ''}
                  onChange={(event) =>
                    setDiscountInput(event.target.value.replace(/[^\d]/g, '').slice(0, 9))
                  }
                  placeholder="0"
                  aria-label="Chiết khấu gốc"
                />
                <em>đ</em>
              </span>
            </label>
            {totals.customerDiscount > 0 ? (
              <p className="pay-detail-hint" title={scaleDiscount ? 'Nhân theo % cộng' : 'Giữ nguyên VNĐ'}>
                Khách được giảm {formatVnd(totals.customerDiscount)}
              </p>
            ) : null}

            <div className="pay-detail-row pay-detail-promo">
              <span>Mã khuyến mại</span>
              {promoInfo.discount > 0 ? (
                <span className="promo-applied-inline">
                  <IconCheck size={14} />
                  <strong>{promoInfo.code}</strong>
                  <span>-{formatVnd(promoInfo.discount)}</span>
                  <button type="button" className="text-btn danger" onClick={onRemovePromo}>
                    Bỏ mã
                  </button>
                </span>
              ) : (
                <span className="pay-promo-input">
                  <input
                    type="text"
                    value={promoInput}
                    placeholder="Thêm mã khuyến mại"
                    aria-label="Mã khuyến mại"
                    onChange={(event) => {
                      setPromoInput(event.target.value.toUpperCase());
                      if (localError) setLocalError('');
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        handleApply();
                      }
                    }}
                  />
                  {promoInput.trim() ? (
                    <button type="button" onClick={handleApply} disabled={promoBusy}>
                      {promoBusy ? 'Đang kiểm tra...' : 'Áp dụng'}
                    </button>
                  ) : null}
                </span>
              )}
            </div>
            {localError ? (
              <p className="field-error pay-inline-error">
                <IconWarning size={13} /> {localError}
              </p>
            ) : null}

            <div className="pay-divider" />

            <div className="pay-detail-row pay-due-row">
              <span>Khách cần trả</span>
              <strong>{formatVnd(total)}</strong>
            </div>
            <div className="pay-detail-row pay-pay-row">
              <span>Khách thanh toán (F8)</span>
              <strong>{formatVnd(paidNow)}</strong>
            </div>

            <div className="pay-method-box">
              <div
                className="payment-methods pay-methods-row"
                role="group"
                aria-label="Phương thức thanh toán"
              >
                {PAYMENT_OPTIONS.map((method) => (
                  <button
                    key={method.key}
                    type="button"
                    className={`payment-btn ${paymentMethod === method.key ? 'is-active' : ''}`}
                    onClick={() => setPaymentMethod(method.key)}
                  >
                    <span className="pay-radio" />
                    <span>{method.label}</span>
                  </button>
                ))}
              </div>

              {paymentMethod === 'cash' ? (
                <div className="payment-cash payment-cash-exact">
                  <div className="cash-exact-row">
                    <span>Khách đưa (mặc định)</span>
                    <strong>{formatVnd(total)}</strong>
                  </div>
                  <div className="cash-exact-row">
                    <span>Tiền thối</span>
                    <strong>0đ</strong>
                  </div>
                  <p className="payment-hint">
                    Tiền mặt mặc định thu đúng số tiền cần trả — không cần chọn
                    hay nhập tiền khách đưa.
                  </p>
                </div>
              ) : null}

              {paymentMethod === 'transfer' ? (
                <div className="payment-transfer">
                  {qrReady ? (
                    <>
                      <div className="vietqr-card">
                        <img src={qrUrl} alt="Mã VietQR" />
                        <div className="vietqr-meta">
                          <strong>{bank.bankName || bank.bankId}</strong>
                          <span>
                            STK: {bank.accountNo} · {bank.accountName || 'Chủ tài khoản'}
                          </span>
                          <span className="vietqr-amount">{formatVnd(total)}</span>
                          <span className="vietqr-content">ND: {transferCode}</span>
                        </div>
                      </div>
                      <p className="payment-hint">
                        In mã QR cho khách quét và chuyển khoản trước. Sau khi nhận đủ tiền,
                        bấm “Thanh toán” để in 3 liên (khách · quầy · bếp).
                      </p>
                      <button
                        type="button"
                        className="btn btn-ghost btn-block vietqr-print-btn"
                        onClick={onPrintQr}
                        disabled={submitting}
                      >
                        <IconPrint size={16} />
                        In mã QR cho khách
                      </button>
                    </>
                  ) : (
                    <div className="inline-warning">
                      <IconWarning size={15} />
                      <span>Chưa cấu hình ngân hàng VietQR trong trang quản trị.</span>
                    </div>
                  )}
                </div>
              ) : null}

              {paymentMethod === 'card' || paymentMethod === 'wallet' ? (
                <p className="payment-hint">
                  {paymentMethod === 'card'
                    ? 'Quẹt thẻ trên máy POS ngân hàng, sau đó xác nhận đã thu tiền.'
                    : 'Khách quét ví điện tử, sau đó xác nhận đã nhận thanh toán.'}
                </p>
              ) : null}
            </div>

            {paymentMethod === 'transfer' && !qrReady ? (
              <p className="field-error pay-inline-error">
                <IconStore size={13} /> Vào Quản trị → Ngân hàng để bật VietQR.
              </p>
            ) : null}
          </div>

          <footer className="payment-foot">
            <button
              type="button"
              className="btn btn-primary payment-confirm"
              onClick={onConfirm}
              disabled={!canPay}
            >
              {submitting ? 'Đang xử lý...' : 'Thanh toán'}
            </button>
          </footer>
        </section>
      </div>
    </div>
  );
}
