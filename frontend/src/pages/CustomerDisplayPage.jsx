import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { formatVnd } from '../utils/format.js';
import { getApiBaseUrl, resolveApiAssetUrl } from '../utils/native.js';
import {
	IconBag,
	IconBank,
	IconChair,
	IconCheck,
	IconDish,
	IconScooter,
} from '../components/Icons.jsx';

const POLL_MS = 600;
const SLIDE_INTERVAL_MS = 6500;

function formatClock(date) {
	const pad = value => String(value).padStart(2, '0');
	return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function imageSrc(image) {
	if (!image || !image.url) return '';
	const version = image.version || image.createdAt || '';
	return `${resolveApiAssetUrl(image.url)}?v=${encodeURIComponent(version)}`;
}

function TableBadge({ tableName, tableKind }) {
	if (!tableName) return null;
	const KindIcon =
		tableKind === 'takeaway'
			? IconBag
			: tableKind === 'delivery'
				? IconScooter
				: IconChair;
	return (
		<span className="cd-table-badge">
			<KindIcon size={20} />
			{tableName}
		</span>
	);
}

function CustomerTopbar({ state, clock }) {
	return (
		<header className="cd-topbar">
			<div className="cd-brand">
				<div className="cd-logo cd-logo-img">
					<img src="/logo-bm.png" alt="Bảo Minh" />
				</div>
				<div>
					<h1>BẢO MINH LEGACY</h1>
					<p>COFFEE &amp; F&amp;B</p>
				</div>
			</div>
			<div className="cd-topbar-right">
				<TableBadge
					tableName={state && state.tableName}
					tableKind={state && state.tableKind}
				/>
				<span className="cd-clock">{clock}</span>
			</div>
		</header>
	);
}

function OrderTable({ state }) {
	const items = Array.isArray(state.items) ? state.items : [];
	const goods = Number(state.goodsTotal) || 0;
	const discount = Number(state.customerDiscount) || 0;
	const promo = Number(state.promoDiscount) || 0;
	const total = Number(state.total) || 0;
	const showBreakdown = goods > 0 && (discount > 0 || promo > 0 || goods !== total);

	return (
		<div className="cd-order-table-wrap">
			<div className="cd-order-cols" aria-hidden="true">
				<span>Tên món</span>
				<span>Số lượng</span>
				<span>Thành tiền</span>
			</div>
			<ul className="cd-order-list">
				{items.map((item, index) => {
					const toppings = Array.isArray(item.toppings) ? item.toppings : [];
					return (
						<li className="cd-order-row" key={`${item.name}-${index}`}>
							<div className="cd-order-name">
								<strong>{item.name}</strong>
								{item.variant ? (
									<span className="cd-order-sub">{item.variant}</span>
								) : null}
								{toppings.map((topping, toppingIndex) => (
									<span
										className="cd-order-sub"
										key={`${topping.name}-${toppingIndex}`}
									>
										+ {topping.quantity} {topping.name}
									</span>
								))}
								{item.note ? (
									<span className="cd-order-note">Ghi chú: {item.note}</span>
								) : null}
							</div>
							<span className="cd-order-qty">×{item.quantity}</span>
							<strong className="cd-order-amount">
								{formatVnd(item.lineTotal)}
							</strong>
						</li>
					);
				})}
			</ul>

			<div className="cd-order-summary">
				{showBreakdown ? (
					<>
						<div className="cd-order-sum-row">
							<span>Tạm tính</span>
							<strong>{formatVnd(goods)}</strong>
						</div>
						{discount > 0 ? (
							<div className="cd-order-sum-row is-discount">
								<span>Giảm giá</span>
								<strong>-{formatVnd(discount)}</strong>
							</div>
						) : null}
						{promo > 0 ? (
							<div className="cd-order-sum-row is-discount">
								<span>Khuyến mãi</span>
								<strong>-{formatVnd(promo)}</strong>
							</div>
						) : null}
					</>
				) : null}
				<div className="cd-order-total">
					<span>Tổng cộng</span>
					<strong>{formatVnd(total)}</strong>
				</div>
			</div>
		</div>
	);
}

function QrCard({ state, qr }) {
	const amount = Number(qr.amount) || Number(state.total) || 0;
	const qrSrc = qr.url
		? `${getApiBaseUrl()}/vietqr-image?url=${encodeURIComponent(qr.url)}`
		: '';
	return (
		<aside className="cd-qr-card">
			<span className="cd-qr-eyebrow">
				{qr.label || 'QUÉT MÃ VIETQR ĐỂ THANH TOÁN'}
			</span>
			<div className="cd-qr-image-wrap">
				{qrSrc ? (
					<img src={qrSrc} alt="Mã VietQR thanh toán" />
				) : (
					<span className="cd-qr-fallback">
						<IconBank size={48} />
					</span>
				)}
			</div>
			<div className="cd-qr-amount">{formatVnd(amount)}</div>
			<div className="cd-qr-info">
				<div>
					<span>Ngân hàng</span>
					<strong>{qr.bankName || '—'}</strong>
				</div>
				<div>
					<span>Số tài khoản</span>
					<strong>{qr.accountNo || '—'}</strong>
				</div>
				{qr.accountName ? (
					<div>
						<span>Chủ tài khoản</span>
						<strong>{qr.accountName}</strong>
					</div>
				) : null}
				{qr.content ? (
					<div className="cd-qr-content">
						<span>Nội dung chuyển khoản</span>
						<strong>{qr.content}</strong>
					</div>
				) : null}
			</div>
			{qr.note ? <p className="cd-qr-note">{qr.note}</p> : null}
		</aside>
	);
}

function WaitingView({ tableName }) {
	return (
		<section className="cd-waiting">
			<div className="cd-waiting-icon">
				<IconDish size={64} />
			</div>
			<h2>Chào mừng quý khách</h2>
			<p>
				Quý khách vui lòng chọn món tại quầy.
				<br />
				Món đã chọn sẽ hiển thị tại đây.
			</p>
			{tableName ? <span className="cd-waiting-table">{tableName}</span> : null}
		</section>
	);
}

function SuccessView({ state }) {
	return (
		<section className="cd-success">
			<div className="cd-success-icon">
				<IconCheck size={64} />
			</div>
			<span className="cd-success-eyebrow">THANH TOÁN THÀNH CÔNG</span>
			<h2>Cảm ơn quý khách!</h2>
			<div className="cd-success-amount">
				{formatVnd(state.paidTotal || state.total)}
			</div>
			{state.orderCode ? (
				<span className="cd-success-code">Mã đơn: {state.orderCode}</span>
			) : null}
			<p>Hẹn gặp lại quý khách lần sau.</p>
		</section>
	);
}

export default function CustomerDisplayPage() {
	const [state, setState] = useState(null);
	const [images, setImages] = useState({ waiting: [], order: [] });
	const [polled, setPolled] = useState(false);
	const [connected, setConnected] = useState(true);
	const [clock, setClock] = useState(() => formatClock(new Date()));
	const [frame, setFrame] = useState(0);
	const [failedIds, setFailedIds] = useState({});
	const stateRef = useRef(null);
	const holdActiveUntilRef = useRef(0);
	const imagesSignatureRef = useRef('');

	useEffect(() => {
		const previousTitle = document.title;
		document.title = 'BẢO MINH LEGACY · Màn hình khách';
		return () => {
			document.title = previousTitle;
		};
	}, []);

	useEffect(() => {
		const timer = setInterval(() => setClock(formatClock(new Date())), 20000);
		return () => clearInterval(timer);
	}, []);

	useEffect(() => {
		let alive = true;
		let timer = null;
		const poll = async () => {
			try {
				const response = await api.getCustomerDisplayState();
				if (!alive) return;
				const incomingImages =
					response && response.images && typeof response.images === 'object'
						? response.images
						: null;
				if (incomingImages) {
					const nextImages = {
						waiting: Array.isArray(incomingImages.waiting)
							? incomingImages.waiting
							: [],
						order: Array.isArray(incomingImages.order)
							? incomingImages.order
							: [],
					};
					const signature = JSON.stringify(
						['waiting', 'order'].map(kind =>
							nextImages[kind].map(item => [item.id, item.version]),
						),
					);
					if (signature !== imagesSignatureRef.current) {
						imagesSignatureRef.current = signature;
						setImages(nextImages);
						setFailedIds({});
					}
				}
				const incoming = response && response.state ? response.state : null;
				if (incoming) {
					holdActiveUntilRef.current = 0;
					stateRef.current = incoming;
					setState(incoming);
				} else {
					// Máy chủ vừa khởi động lại / chưa nhận heartbeat: giữ màn hình thanh toán
					// đang hiển thị thêm 15 giây để không nháy sang ảnh chờ giữa lúc thu tiền.
					const previous = stateRef.current;
					if (
						previous &&
						(previous.mode === 'cart' || previous.mode === 'qr')
					) {
						if (!holdActiveUntilRef.current) {
							holdActiveUntilRef.current = Date.now() + 15000;
						}
						if (Date.now() >= holdActiveUntilRef.current) {
							holdActiveUntilRef.current = 0;
							stateRef.current = null;
							setState(null);
						}
					} else if (previous) {
						stateRef.current = null;
						setState(null);
					}
				}
				setConnected(true);
			} catch (_error) {
				if (alive) setConnected(false);
			} finally {
				if (alive) {
					setPolled(true);
					timer = setTimeout(poll, POLL_MS);
				}
			}
		};
		poll();
		return () => {
			alive = false;
			if (timer) clearTimeout(timer);
		};
	}, []);

	let mode = 'idle';
	if (state) {
		if (state.mode === 'success') mode = 'success';
		else if (state.mode === 'qr' && state.qr) mode = 'qr';
		else if (Array.isArray(state.items) && state.items.length) mode = 'cart';
	}

	const waitingSlides = (images.waiting || []).filter(
		image => image && image.id && image.url && !failedIds[image.id],
	);
	const orderSlides = (images.order || []).filter(
		image => image && image.id && image.url && !failedIds[image.id],
	);
	const waitingMode = mode === 'idle' || mode === 'success';
	const orderMode = mode === 'cart' || mode === 'qr';
	const slideCount = waitingMode ? waitingSlides.length : orderSlides.length;

	// Đổi trạng thái thì quay lại ảnh đầu tiên; nhiều ảnh thì luân phiên nhẹ nhàng.
	useEffect(() => {
		setFrame(0);
	}, [mode]);

	useEffect(() => {
		if (slideCount <= 1) return undefined;
		const timer = setInterval(() => {
			setFrame(value => value + 1);
		}, SLIDE_INTERVAL_MS);
		return () => clearInterval(timer);
	}, [slideCount, waitingMode, orderMode]);

	const markFailed = id => {
		setFailedIds(previous => (previous[id] ? previous : { ...previous, [id]: true }));
	};

	if (!polled) {
		return <div className="customer-display cd-mode-loading" aria-hidden="true" />;
	}

	// Màn hình chờ / sau thanh toán: ảnh chờ toàn màn hình (luân phiên nếu có nhiều ảnh).
	if (waitingMode && waitingSlides.length) {
		const activeIndex = frame % waitingSlides.length;
		return (
			<div className="customer-display cd-image-mode">
				{waitingSlides.map((image, index) => (
					<img
						key={image.id}
						className={`cd-waiting-image ${index === activeIndex ? 'is-active' : ''}`}
						src={imageSrc(image)}
						alt="Bảo Minh Legacy"
						draggable={false}
						onError={() => markFailed(image.id)}
					/>
				))}
				{waitingSlides.length > 1 ? (
					<div className="cd-slides-dots" aria-hidden="true">
						{waitingSlides.map((image, index) => (
							<span
								key={image.id}
								className={index === activeIndex ? 'is-active' : ''}
							/>
						))}
					</div>
				) : null}
				{!connected ? (
					<div className="cd-offline" role="status">
						Đang kết nối lại máy chủ...
					</div>
				) : null}
			</div>
		);
	}

	// Đang nhận order / thanh toán: ảnh đơn hàng (3:4) bên trái + bảng món bên phải.
	if (orderMode && state) {
		const count =
			Number(state.itemCount) ||
			(state.items || []).reduce(
				(sum, item) => sum + (Number(item.quantity) || 0),
				0,
			);
		const activeIndex = orderSlides.length ? frame % orderSlides.length : -1;
		return (
			<div className={`customer-display cd-order-mode cd-mode-${mode}`}>
				<CustomerTopbar state={state} clock={clock} />
				<main className="cd-main cd-order-main">
					<div className={`cd-order-layout ${mode === 'qr' ? 'is-qr' : ''}`}>
						<aside
							className={`cd-order-media ${orderSlides.length ? '' : 'is-fallback'}`}
							aria-hidden="true"
						>
							{orderSlides.length ? (
								orderSlides.map((image, index) => (
									<img
										key={image.id}
										className={`cd-order-image ${index === activeIndex ? 'is-active' : ''}`}
										src={imageSrc(image)}
										alt=""
										draggable={false}
										onError={() => markFailed(image.id)}
									/>
								))
							) : (
								<div className="cd-order-media-fallback">
									<span className="cd-order-bm">BM</span>
									<strong>BẢO MINH LEGACY</strong>
									<span>COFFEE &amp; F&amp;B</span>
								</div>
							)}
						</aside>

						<section className="cd-order-panel">
							<div className="cd-order-head">
								<div>
									<span className="cd-order-eyebrow">
										{mode === 'qr' ? 'THANH TOÁN' : 'ĐƠN HÀNG'}
									</span>
									<h2>
										{mode === 'qr'
											? 'Đơn hàng & thanh toán'
											: 'Món đã chọn'}
									</h2>
								</div>
								<span className="cd-count">{count} món</span>
							</div>
							<div
								className={`cd-order-body ${mode === 'qr' ? 'has-qr' : ''}`}
							>
								<OrderTable state={state} />
								{mode === 'qr' ? <QrCard state={state} qr={state.qr} /> : null}
							</div>
						</section>
					</div>
				</main>
				{!connected ? (
					<div className="cd-offline" role="status">
						Đang kết nối lại máy chủ...
					</div>
				) : null}
			</div>
		);
	}

	// Chưa có ảnh chờ (hoặc ảnh lỗi): dùng màn hình mặc định.
	return (
		<div className={`customer-display cd-mode-${mode}`}>
			<CustomerTopbar state={state} clock={clock} />
			<main className="cd-main">
				{mode === 'success' ? (
					<SuccessView state={state} />
				) : (
					<WaitingView tableName={state && state.tableName} />
				)}
			</main>
			{!connected ? (
				<div className="cd-offline" role="status">
					Đang kết nối lại máy chủ...
				</div>
			) : null}
		</div>
	);
}
