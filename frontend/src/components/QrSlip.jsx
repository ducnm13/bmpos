import { formatVnd, formatReceiptDateTime } from "../utils/format.js";

/**
 * Phiếu QR chuyển khoản in riêng trước khi khách quét.
 * Chỉ chứa thông tin nhận tiền: số tiền, nội dung CK, ngân hàng và mã VietQR.
 */
export default function QrSlip({ slip }) {
	if (!slip) return null;
	return (
		<div className="print-root" aria-hidden="true">
			<div className="receipt receipt-qr">
				<div className="r-head">
					<div className="r-brand">{slip.shopName}</div>
					{slip.shopAddress ? (
						<div className="r-address">{slip.shopAddress}</div>
					) : null}
					{slip.shopPhone ? (
						<div className="r-address">ĐT: {slip.shopPhone}</div>
					) : null}
					<div className="r-title">{slip.title || "MÃ QR THANH TOÁN"}</div>
				</div>

				<div className="r-meta">
					{slip.code ? (
						<div className="r-meta-row">
							<span>Số HĐ</span>
							<strong>{slip.code}</strong>
						</div>
					) : null}
					{slip.tableName ? (
						<div className="r-meta-row">
							<span>Bàn / thẻ</span>
							<strong>{slip.tableName}</strong>
						</div>
					) : null}
					<div className="r-meta-row">
						<span>Thời gian</span>
						<span>{formatReceiptDateTime(slip.createdAt)}</span>
					</div>
					<div className="r-meta-row">
						<span>Hình thức</span>
						<span>Chuyển khoản</span>
					</div>
				</div>

				<div className="r-qr r-qr-slip">
					<div className="r-qr-label">
						{slip.qrLabel || "VIETQR · QUÉT ĐỂ THANH TOÁN"}
					</div>
					<img src={slip.qrUrl} alt="VietQR" className="r-qr-img" />
					<div className="r-qr-amount">{formatVnd(slip.amount)}</div>
					{slip.transferContent ? (
						<div className="r-qr-content">ND: {slip.transferContent}</div>
					) : null}
					{slip.bankName || slip.accountNo ? (
						<div className="r-qr-bank">
							{slip.bankName ? <strong>{slip.bankName}</strong> : null}
							{slip.accountNo ? <span>STK: {slip.accountNo}</span> : null}
							{slip.accountName ? <span>{slip.accountName}</span> : null}
						</div>
					) : null}
				</div>

				{slip.note ? <div className="r-note">{slip.note}</div> : null}
				<div className="r-footer">
					{slip.footerText ? `${slip.footerText} · ` : ""}In lúc{" "}
					{formatReceiptDateTime(new Date().toISOString())}
				</div>
			</div>
		</div>
	);
}
