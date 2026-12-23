import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import {
	formatNumber,
	formatTime,
	formatVnd,
} from '../utils/format.js';
import {
	IconBank,
	IconCalendar,
	IconCard,
	IconCash,
	IconPrint,
	IconReceipt,
	IconRefresh,
	IconTrend,
	IconWallet,
	IconWarning,
} from './Icons.jsx';

const VN_TZ = 'Asia/Ho_Chi_Minh';

const PAYMENT_METHODS = [
	{ key: 'cash', label: 'Tiền mặt', Icon: IconCash },
	{ key: 'transfer', label: 'Chuyển khoản', Icon: IconBank },
	{ key: 'card', label: 'Thẻ', Icon: IconCard },
	{ key: 'wallet', label: 'Ví điện tử', Icon: IconWallet },
];

function todayDateKey() {
	return new Intl.DateTimeFormat('en-CA', {
		timeZone: VN_TZ,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
	}).format(new Date());
}

function shiftDateKey(key, offsetDays) {
	const date = new Date(`${key}T12:00:00+07:00`);
	if (Number.isNaN(date.getTime())) return key;
	date.setUTCDate(date.getUTCDate() + offsetDays);
	return new Intl.DateTimeFormat('en-CA', {
		timeZone: VN_TZ,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
	}).format(date);
}

function dateLabelVN(key) {
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key || ''));
	if (!match) return String(key || '');
	return `${match[3]}/${match[2]}/${match[1]}`;
}

function weekdayLabelVN(key) {
	const date = new Date(`${key}T12:00:00+07:00`);
	if (Number.isNaN(date.getTime())) return '';
	const text = date.toLocaleDateString('vi-VN', {
		weekday: 'long',
		timeZone: VN_TZ,
	});
	return text ? text.charAt(0).toUpperCase() + text.slice(1) : '';
}

function paymentBucket(report, key) {
	const payment = (report && report.payment) || {};
	const bucket = payment[key];
	return {
		count: Number(bucket && bucket.count) || 0,
		amount: Number(bucket && bucket.amount) || 0,
	};
}

function dateTimeDmyHm(iso) {
	const date = iso ? new Date(iso) : new Date();
	if (Number.isNaN(date.getTime())) return '';
	const parts = {};
	const formatter = new Intl.DateTimeFormat('en-GB', {
		timeZone: VN_TZ,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
		hour12: false,
	});
	for (const part of formatter.formatToParts(date)) {
		if (part.type !== 'literal') parts[part.type] = part.value;
	}
	return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}`;
}

function EodRow({ label, value, strong = false }) {
	return (
		<div className={`eod-row ${strong ? 'is-strong' : ''}`}>
			<span>{label}</span>
			<span>{formatNumber(value)}</span>
		</div>
	);
}

/** Phiếu báo cáo cuối ngày in khổ K80 — bố cục đối soát kiểu KiotViet (dùng chung cho xem trước và lệnh in). */
export function EndOfDayReceipt({ report, shop }) {
	if (!report) return null;
	const printedAt = report.printedAt || report.generatedAt;
	const cash = paymentBucket(report, 'cash');
	const transfer = paymentBucket(report, 'transfer');
	const card = paymentBucket(report, 'card');
	const wallet = paymentBucket(report, 'wallet');
	const branchName =
		report.branchName ||
		(shop && (shop.branchName || shop.shopName)) ||
		'BẢO MINH LEGACY';
	const discountOrders = Number(report.discountedOrders) || 0;
	const discountTotal = Number(report.discountTotal) || 0;
	const revenue = Number(report.revenue) || 0;

	return (
		<div className="receipt eod-receipt eod-classic">
			<div className="eod-doc-meta">
				Ngày tạo: {dateTimeDmyHm(printedAt)}
			</div>
			<div className="eod-doc-meta">
				Người lập: {report.generatedBy || 'Quản trị viên'}
			</div>
			<div className="eod-doc-title">Báo cáo cuối ngày</div>
			<div className="eod-doc-meta">
				Ngày bán: {dateLabelVN(report.date)}
			</div>
			<div className="eod-doc-meta">Chi nhánh: {branchName}</div>

			<div className="eod-block">
				<div className="eod-block-title">Tổng kết thu chi</div>
				<EodRow label="Tổng thu" value={revenue} />
				<EodRow label="Tổng chi" value={0} />
				<EodRow label="Thu - Chi" value={revenue} strong />
			</div>

			<div className="eod-block">
				<div className="eod-block-title">Phương thức thanh toán</div>
				<EodRow label="Tiền mặt" value={cash.amount} />
				<EodRow label="Chuyển khoản" value={transfer.amount} />
				<EodRow label="Thẻ" value={card.amount} />
				<EodRow label="Ví điện tử" value={wallet.amount} />
				<EodRow label="Điểm" value={0} />
			</div>

			<div className="eod-block">
				<div className="eod-block-title">Tổng kết bán hàng</div>
				<EodRow label="Hóa đơn" value={report.orders} />
				<EodRow label="Số lượng sản phẩm" value={report.items} />
				<EodRow label="Tổng tiền hàng" value={report.goodsTotal} />
				<EodRow label="Phí trả hàng" value={0} />
				<EodRow label="Hoàn trả thu khác" value={0} />
				<EodRow label="Thực thu" value={revenue} strong />
			</div>

			<div className="eod-block">
				<div className="eod-block-title">Đơn đang phục vụ</div>
				<EodRow label="Số lượng sản phẩm" value={0} />
				<EodRow label="Số khách" value={0} />
				<EodRow label="Doanh thu ước tính" value={0} />
				<EodRow label="Thu khác" value={0} />
				<EodRow label="Thực thu" value={0} />
			</div>

			<div className="eod-block">
				<div className="eod-block-title">Phiếu trả</div>
				<EodRow label="Số lượng sản phẩm" value={0} />
				<EodRow label="Tổng tiền hàng trả" value={0} />
				<EodRow label="Phí trả hàng" value={0} />
				<EodRow label="Hoàn trả thu khác" value={0} />
				<EodRow label="Thực trả" value={0} />
			</div>

			<div className="eod-block">
				<div className="eod-block-title">Hủy món</div>
				<EodRow label="Số lượng sản phẩm" value={0} />
				<EodRow label="Tổng tiền hàng hủy" value={0} />
				<EodRow label="Phí trả hàng" value={0} />
				<EodRow label="Hoàn trả thu khác" value={0} />
				<EodRow label="Thực trả" value={0} />
			</div>

			<div className="eod-block">
				<div className="eod-block-title">Giảm giá</div>
				<EodRow label="Số lượng hóa đơn giảm giá" value={discountOrders} />
				<EodRow label="Tổng giảm giá" value={discountTotal} />
			</div>

			<div className="eod-block">
				<div className="eod-block-title">Hủy đơn</div>
				<EodRow label="Số lượng hóa đơn hủy" value={report.deletedCount || 0} />
				<EodRow label="Giá trị hủy" value={report.deletedAmount || 0} />
			</div>
		</div>
	);
}

/** Khối in ẩn (.print-root) để gửi lệnh in K80 / hộp thoại in. */
export function EndOfDayPrint({ report, shop }) {
	if (!report) return null;
	return (
		<div className="print-root" aria-hidden="true">
			<EndOfDayReceipt report={report} shop={shop} />
		</div>
	);
}

export default function AdminEndOfDayReport({
	shop,
	onToast,
	onAuthError,
	onPrint,
}) {
	const today = todayDateKey();
	const yesterday = shiftDateKey(today, -1);
	const [date, setDate] = useState(today);
	const [report, setReport] = useState(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState('');
	const [refreshTick, setRefreshTick] = useState(0);

	const load = useCallback(async () => {
		setLoading(true);
		try {
			const result = await api.getEndOfDayReport(date);
			setReport(result && result.report ? result.report : null);
			setError('');
		} catch (err) {
			if (err.status === 401) onAuthError();
			setError(err.message || 'Không tải được báo cáo cuối ngày.');
		} finally {
			setLoading(false);
		}
	}, [date, onAuthError]);

	useEffect(() => {
		load();
	}, [load, refreshTick]);

	const handlePrint = () => {
		if (!report || loading) return;
		const printable = { ...report, printedAt: new Date().toISOString() };
		if (onPrint) onPrint(printable);
	};

	const revenue = report ? Number(report.revenue) || 0 : 0;
	const cash = paymentBucket(report, 'cash');
	const cardWalletAmount =
		paymentBucket(report, 'card').amount + paymentBucket(report, 'wallet').amount;
	const cardWalletCount =
		paymentBucket(report, 'card').count + paymentBucket(report, 'wallet').count;

	return (
		<section className="eod-page">
			<div className="eod-head">
				<div className="eod-title">
					<h1>Báo cáo cuối ngày</h1>
					<p>
						{report
							? `${weekdayLabelVN(report.date)}, ${dateLabelVN(report.date)} · cập nhật ${formatTime(report.generatedAt)}`
							: 'Chọn ngày để xem báo cáo đối soát két.'}
					</p>
				</div>

				<div className="eod-controls">
					<div className="eod-quick" role="group" aria-label="Chọn nhanh ngày">
						<button
							type="button"
							className={`eod-chip ${date === today ? 'is-active' : ''}`}
							onClick={() => setDate(today)}
						>
							Hôm nay
						</button>
						<button
							type="button"
							className={`eod-chip ${date === yesterday ? 'is-active' : ''}`}
							onClick={() => setDate(yesterday)}
						>
							Hôm qua
						</button>
					</div>
					<div className="eod-date-field">
						<IconCalendar size={16} />
						<input
							type="date"
							value={date}
							max={today}
							onChange={event =>
								setDate(event.target.value || today)
							}
							aria-label="Chọn ngày báo cáo cuối ngày"
						/>
					</div>
					<button
						type="button"
						className="btn btn-ghost btn-sm"
						onClick={() => setRefreshTick(value => value + 1)}
						disabled={loading}
					>
						<IconRefresh size={16} className={loading ? 'spin' : ''} />
						{loading ? 'Đang tải...' : 'Làm mới'}
					</button>
					<button
						type="button"
						className="btn btn-primary btn-sm eod-print-btn"
						onClick={handlePrint}
						disabled={!report || loading}
					>
						<IconPrint size={16} />
						In K80
					</button>
				</div>
			</div>

			{error ? (
				<div className="inline-warning" role="alert">
					<IconWarning size={15} />
					<span>{error}</span>
				</div>
			) : null}

			{!report && !loading ? (
				<div className="panel eod-empty">
					<IconReceipt size={34} />
					<strong>Chưa có dữ liệu báo cáo</strong>
					<p>Chọn ngày khác hoặc bấm Làm mới để tải lại.</p>
				</div>
			) : null}

			{report ? (
				<>
					<div className={`eod-kpis ${loading ? 'is-loading' : ''}`}>
						<article className="eod-kpi is-blue">
							<span className="eod-kpi-icon">
								<IconWallet size={20} />
							</span>
							<div>
								<span className="eod-kpi-label">Tổng doanh thu</span>
								<strong>{formatVnd(report.revenue)}</strong>
								<small>
									{formatNumber(report.orders)} đơn · TB{" "}
									{formatVnd(report.averageTicket)}/đơn
								</small>
							</div>
						</article>
						<article className="eod-kpi is-green">
							<span className="eod-kpi-icon">
								<IconCash size={20} />
							</span>
							<div>
								<span className="eod-kpi-label">Tiền mặt thu</span>
								<strong>{formatVnd(cash.amount)}</strong>
								<small>{formatNumber(cash.count)} đơn · đối soát két</small>
							</div>
						</article>
						<article className="eod-kpi is-indigo">
							<span className="eod-kpi-icon">
								<IconBank size={20} />
							</span>
							<div>
								<span className="eod-kpi-label">Chuyển khoản</span>
								<strong>{formatVnd(paymentBucket(report, 'transfer').amount)}</strong>
								<small>
									{formatNumber(paymentBucket(report, 'transfer').count)} đơn
								</small>
							</div>
						</article>
						<article className="eod-kpi is-violet">
							<span className="eod-kpi-icon">
								<IconCard size={20} />
							</span>
							<div>
								<span className="eod-kpi-label">Thẻ &amp; ví điện tử</span>
								<strong>{formatVnd(cardWalletAmount)}</strong>
								<small>{formatNumber(cardWalletCount)} đơn</small>
							</div>
						</article>
						<article className="eod-kpi is-amber">
							<span className="eod-kpi-icon">
								<IconTrend size={20} />
							</span>
							<div>
								<span className="eod-kpi-label">Giảm giá</span>
								<strong>{formatVnd(report.discountTotal)}</strong>
								<small>
									Tay {formatVnd(report.customerDiscount)} · KM{" "}
									{formatVnd(report.promoDiscount)}
								</small>
							</div>
						</article>
						<article className="eod-kpi is-slate">
							<span className="eod-kpi-icon">
								<IconReceipt size={20} />
							</span>
							<div>
								<span className="eod-kpi-label">Chia đối tác</span>
								<strong>{formatVnd(report.partnerShare)}</strong>
								<small>Gốc quán {formatVnd(report.baseRevenue)}</small>
							</div>
						</article>
					</div>

					<div className="eod-grid">
						<section className="panel eod-methods">
							<div className="panel-head">
								<div>
									<h2>Đối soát theo hình thức thanh toán</h2>
									<p>
										{formatNumber(report.orders)} hóa đơn ·{" "}
										{formatNumber(report.items)} món trong ngày{" "}
										{dateLabelVN(report.date)}
									</p>
								</div>
								<span className="eod-methods-tag">
									{report.reportCode || '—'}
								</span>
							</div>

							<div className="eod-method-list">
								{PAYMENT_METHODS.map(method => {
									const bucket = paymentBucket(report, method.key);
									const percent = revenue
										? Math.round((bucket.amount / revenue) * 100)
										: 0;
									const MethodIcon = method.Icon;
									return (
										<div
											className={`eod-method-row is-${method.key}`}
											key={method.key}
										>
											<span className="eod-method-icon">
												<MethodIcon size={18} />
											</span>
											<div className="eod-method-main">
												<div className="eod-method-name">
													<strong>{method.label}</strong>
													<span>{formatNumber(bucket.count)} đơn</span>
												</div>
												<div className="eod-method-bar" aria-hidden="true">
													<span style={{ width: `${percent}%` }} />
												</div>
											</div>
											<div className="eod-method-amount">
												<strong>{formatVnd(bucket.amount)}</strong>
												<span>{percent}%</span>
											</div>
										</div>
									);
								})}
							</div>

							<div className="eod-method-total">
								<span>Tổng doanh thu</span>
								<strong>{formatVnd(report.revenue)}</strong>
							</div>

							<div className="eod-cash-box">
								<div className="eod-cash-box-row">
									<span>Tiền mặt thu trong ngày</span>
									<strong>{formatVnd(cash.amount)}</strong>
								</div>
								{report.cashReceivedTotal > 0 ? (
									<div className="eod-cash-box-sub">
										<span>
											Khách đưa {formatVnd(report.cashReceivedTotal)}
										</span>
										<span>
											Tiền thối {formatVnd(report.changeTotal)}
										</span>
									</div>
								) : null}
								<p>
									Bản in K80 theo mẫu đối soát cuối ngày: Tổng kết thu chi,
									Phương thức thanh toán, Tổng kết bán hàng, Giảm giá và Hủy
									đơn.
								</p>
							</div>

							{report.deletedCount > 0 ? (
								<p className="eod-deleted-note">
									Đã loại {formatNumber(report.deletedCount)} hóa đơn xóa mềm
									trong ngày (tổng giá trị khách trả{" "}
									{formatVnd(report.deletedAmount)}) khỏi báo cáo.
								</p>
							) : null}
						</section>

						<section className="panel eod-paper-panel">
							<div className="panel-head">
								<div>
									<h2>
										<IconPrint size={18} /> Bản in K80
									</h2>
									<p>
										Khổ giấy 80mm · máy in nhiệt · dùng để đối soát két
									</p>
								</div>
								<button
									type="button"
									className="btn btn-primary btn-sm"
									onClick={handlePrint}
									disabled={loading}
								>
									<IconPrint size={16} />
									In K80
								</button>
							</div>
							<div className={`eod-paper-preview ${loading ? 'is-loading' : ''}`}>
								<EndOfDayReceipt report={report} shop={shop} />
							</div>
						</section>
					</div>
				</>
			) : null}

			{report && loading ? (
				<div className="eod-reloading" role="status">
					<span className="spinner spinner-blue" /> Đang tải báo cáo...
				</div>
			) : null}

		</section>
	);
}
