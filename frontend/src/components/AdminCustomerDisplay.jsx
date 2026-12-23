import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { getApiBaseUrl, isNativePlatform, resolveApiAssetUrl } from '../utils/native.js';
import {
	IconClose,
	IconDisplay,
	IconPlus,
	IconRefresh,
	IconWarning,
} from './Icons.jsx';

const MAX_IMAGES = 9;
const MAX_BYTES = 8 * 1024 * 1024;
const ACCEPT_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
const ACCEPT_ATTR = 'image/png,image/jpeg,image/webp,image/gif';
const KINDS = ['waiting', 'order'];

const SECTIONS = {
	waiting: {
		title: 'Màn hình chờ',
		desc: 'Hiển thị hình ảnh khi không có đơn hàng. Bạn có thể tải lên tối đa 9 ảnh (kích thước đề xuất 1280 × 730 px, tỷ lệ 16:10).',
		short: 'màn hình chờ',
	},
	order: {
		title: 'Màn hình đơn hàng & thanh toán',
		desc: 'Hiển thị hình ảnh khi đang nhận order. Bạn có thể tải lên tối đa 9 ảnh (kích thước đề xuất 600 × 680 px, tỷ lệ 3:4).',
		short: 'màn hình đơn hàng',
	},
};

function normalizeImages(data) {
	return {
		waiting: Array.isArray(data && data.waiting) ? data.waiting : [],
		order: Array.isArray(data && data.order) ? data.order : [],
	};
}

function imageUrl(item) {
	if (!item || !item.url) return '';
	const version = item.version || item.createdAt || '';
	return `${resolveApiAssetUrl(item.url)}?v=${encodeURIComponent(version)}`;
}

function WaitingPreview({ item }) {
	return (
		<div className="cds-preview cds-preview-waiting">
			<div className="cds-wait-frame">
				{item ? (
					<img
						src={imageUrl(item)}
						alt="Xem trước ảnh màn hình chờ"
						draggable={false}
					/>
				) : (
					<div className="cds-preview-empty">
						<IconDisplay size={38} />
						<strong>Chưa có ảnh chờ</strong>
						<span>
							Màn hình khách sẽ hiện lời chào mặc định khi quầy rảnh.
						</span>
					</div>
				)}
			</div>
		</div>
	);
}

function OrderPreview({ item }) {
	return (
		<div className="cds-preview cds-preview-order">
			<div className="cds-order-preview">
				<div className="cds-order-prev-media">
					{item ? (
						<img
							src={imageUrl(item)}
							alt="Xem trước ảnh màn hình đơn hàng"
							draggable={false}
						/>
					) : (
						<div className="cds-order-prev-fallback">
							<span className="cds-bm-mark">BM</span>
							<strong>BẢO MINH LEGACY</strong>
							<em>COFFEE &amp; F&amp;B</em>
						</div>
					)}
				</div>
				<div className="cds-order-prev-mock" aria-hidden="true">
					<div className="cds-order-prev-head">
						<span>TÊN MÓN</span>
						<span>SỐ LƯỢNG</span>
						<span>THÀNH TIỀN</span>
					</div>
					<div className="cds-order-prev-rows">
						{[78, 62, 84, 70, 56, 74].map((width, index) => (
							<div className="cds-order-prev-row" key={index}>
								<span className="cds-bar" style={{ width: `${width}%` }} />
								<span
									className="cds-bar"
									style={{ width: `${36 + (index % 3) * 12}%` }}
								/>
								<span
									className="cds-bar"
									style={{ width: `${58 + (index % 2) * 16}%` }}
								/>
							</div>
						))}
					</div>
				</div>
			</div>
		</div>
	);
}

function KindSection({
	kind,
	items,
	selectedId,
	busy,
	onSelect,
	onPick,
	onRemove,
}) {
	const config = SECTIONS[kind];
	const selected = items.find(item => item.id === selectedId) || items[0] || null;
	const uploading = busy === `${kind}:upload`;

	return (
		<section className="cds-card">
			<div className="cds-card-head">
				<div className="cds-card-title">
					<h2>{config.title}</h2>
					<p>{config.desc}</p>
				</div>
				<span className={`cds-count ${uploading ? 'is-busy' : ''}`}>
					{uploading ? 'Đang tải ảnh...' : `${items.length}/${MAX_IMAGES} ảnh`}
				</span>
			</div>

			<div className="cds-card-body">
				<div className="cds-grid" role="list" aria-label={config.title}>
					{Array.from({ length: MAX_IMAGES }, (_, index) => {
						const item = items[index];
						if (!item) {
							return (
								<button
									key={`empty-${index}`}
									type="button"
									className="cds-plus-tile"
									onClick={() => onPick(kind)}
									disabled={Boolean(busy)}
									aria-label={`Thêm ảnh ${config.short} (vị trí ${index + 1})`}
									title="Tải ảnh lên"
								>
									<IconPlus size={22} />
								</button>
							);
						}
						const isActive = Boolean(selected && selected.id === item.id);
						return (
							<div
								key={item.id}
								role="listitem"
								className={`cds-tile ${isActive ? 'is-selected' : ''}`}
							>
								<button
									type="button"
									className="cds-tile-pick"
									onClick={() => onSelect(kind, item.id)}
									aria-label={`Xem trước ảnh ${index + 1} của ${config.short}`}
									aria-pressed={isActive}
								>
									<img
										src={imageUrl(item)}
										alt=""
										loading="lazy"
										draggable={false}
									/>
								</button>
								<button
									type="button"
									className="cds-tile-remove"
									onClick={() => onRemove(kind, item, index)}
									disabled={Boolean(busy)}
									aria-label={`Xóa ảnh ${index + 1} của ${config.short}`}
									title="Xóa ảnh"
								>
									<IconClose size={12} />
								</button>
							</div>
						);
					})}
				</div>

				<div className="cds-preview-col">
					{kind === 'waiting' ? (
						<WaitingPreview item={selected} />
					) : (
						<OrderPreview item={selected} />
					)}
				</div>
			</div>
		</section>
	);
}

/**
 * Quản lý màn hình phụ: tối đa 9 ảnh chờ (hiện khi quầy rảnh / sau thanh toán)
 * và 9 ảnh đơn hàng (hiện cạnh danh sách món khi nhận order / thanh toán).
 */
export default function AdminCustomerDisplay({ onToast, onAuthError }) {
	const [images, setImages] = useState({ waiting: [], order: [] });
	const [selected, setSelected] = useState({ waiting: '', order: '' });
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState('');
	const [busyKey, setBusyKey] = useState('');
	const fileInputRef = useRef(null);
	const uploadKindRef = useRef('');
	const native = isNativePlatform();

	const syncSelection = useCallback((next, prefer = {}) => {
		setSelected(previous => {
			const result = {};
			for (const kind of KINDS) {
				const list = next[kind] || [];
				const wanted =
					prefer && Object.prototype.hasOwnProperty.call(prefer, kind)
						? prefer[kind]
						: previous[kind];
				const exists = list.some(item => item.id === wanted);
				result[kind] = exists ? wanted : list[0] ? list[0].id : '';
			}
			return result;
		});
	}, []);

	const load = useCallback(async () => {
		setLoading(true);
		try {
			const result = await api.getCustomerDisplayAdmin();
			const next = normalizeImages(result && result.images);
			setImages(next);
			syncSelection(next);
			setError('');
		} catch (err) {
			if (err.status === 401) onAuthError();
			setError(err.message || 'Không tải được ảnh màn hình phụ.');
		} finally {
			setLoading(false);
		}
	}, [onAuthError, syncSelection]);

	useEffect(() => {
		load();
	}, [load]);

	const pickImage = kind => {
		if (busyKey) return;
		uploadKindRef.current = kind;
		if (fileInputRef.current) {
			fileInputRef.current.value = '';
			fileInputRef.current.click();
		}
	};

	const handleFileChange = async event => {
		const file = event.target.files && event.target.files[0];
		event.target.value = '';
		const kind = uploadKindRef.current;
		uploadKindRef.current = '';
		if (!file || !KINDS.includes(kind)) return;
		if (!ACCEPT_TYPES.includes(file.type)) {
			const message = 'Chỉ nhận ảnh PNG, JPG, WEBP hoặc GIF.';
			setError(message);
			onToast({ type: 'error', title: 'Ảnh không hợp lệ', message });
			return;
		}
		if (file.size > MAX_BYTES) {
			const message = 'Ảnh vượt quá 8MB. Hãy chọn ảnh nhỏ hơn.';
			setError(message);
			onToast({ type: 'error', title: 'Ảnh quá lớn', message });
			return;
		}
		setBusyKey(`${kind}:upload`);
		setError('');
		try {
			const result = await api.uploadCustomerDisplayImage(kind, file);
			const next = normalizeImages(result && result.images);
			setImages(next);
			const list = next[kind] || [];
			const added = list[list.length - 1];
			syncSelection(next, { [kind]: added ? added.id : '' });
			onToast({
				type: 'success',
				title: 'Đã thêm ảnh',
				message: `${SECTIONS[kind].title} · ${list.length}/${MAX_IMAGES} ảnh.`,
			});
		} catch (err) {
			if (err.status === 401) onAuthError();
			const message = err.message || 'Không tải được ảnh lên.';
			setError(message);
			onToast({ type: 'error', title: 'Không tải được ảnh', message });
		} finally {
			setBusyKey('');
		}
	};

	const removeImage = async (kind, item, index) => {
		if (!item || busyKey) return;
		const config = SECTIONS[kind];
		if (
			!window.confirm(
				`Xóa ảnh ${index + 1} khỏi ${config.short}? Ảnh sẽ không còn hiển thị trên màn hình khách.`,
			)
		) {
			return;
		}
		setBusyKey(`${kind}:delete`);
		setError('');
		try {
			const result = await api.deleteCustomerDisplayImage(kind, item.id);
			const next = normalizeImages(result && result.images);
			setImages(next);
			syncSelection(next, { [kind]: '' });
			onToast({
				type: 'success',
				title: 'Đã xóa ảnh',
				message: `${config.title} còn ${(next[kind] || []).length}/${MAX_IMAGES} ảnh.`,
			});
		} catch (err) {
			if (err.status === 401) onAuthError();
			const message = err.message || 'Không xóa được ảnh.';
			setError(message);
			onToast({ type: 'error', title: 'Không xóa được ảnh', message });
		} finally {
			setBusyKey('');
		}
	};

	return (
		<section className="customer-admin cds-page">
			<div className="cds-toolbar">
				<div>
					<h1>Quản lý màn hình phụ</h1>
					<p>
						Tối đa 9 ảnh cho mỗi màn hình. Ảnh tải lên sẽ tự luân phiên hiển
						thị trên màn hình khách: ảnh chờ khi quầy rảnh, ảnh đơn hàng khi
						thu ngân đang nhận order hoặc thanh toán.
					</p>
				</div>
				<div className="cds-toolbar-actions">
					{!native ? (
						<button
							type="button"
							className="btn btn-ghost btn-sm"
							onClick={() =>
								window.open('/customer', '_blank', 'noopener,noreferrer')
							}
						>
							<IconDisplay size={16} />
							Mở màn hình khách
						</button>
					) : null}
					<button
						type="button"
						className="btn btn-ghost btn-sm"
						onClick={load}
						disabled={loading || Boolean(busyKey)}
					>
						<IconRefresh size={16} className={loading ? 'spin' : ''} />
						{loading ? 'Đang tải...' : 'Tải lại'}
					</button>
				</div>
			</div>

			<input
				ref={fileInputRef}
				type="file"
				accept={ACCEPT_ATTR}
				onChange={handleFileChange}
				hidden
			/>

			{error ? (
				<div className="inline-warning cds-error" role="alert">
					<IconWarning size={15} />
					<span>{error}</span>
				</div>
			) : null}

			<KindSection
				kind="waiting"
				items={images.waiting || []}
				selectedId={selected.waiting}
				busy={busyKey}
				onSelect={(kind, id) => setSelected(prev => ({ ...prev, [kind]: id }))}
				onPick={pickImage}
				onRemove={removeImage}
			/>

			<KindSection
				kind="order"
				items={images.order || []}
				selectedId={selected.order}
				busy={busyKey}
				onSelect={(kind, id) => setSelected(prev => ({ ...prev, [kind]: id }))}
				onPick={pickImage}
				onRemove={removeImage}
			/>
		</section>
	);
}
