import { useEffect, useState } from 'react';
import { ThermalPrinter } from '@devlas/capacitor-thermal-printer';
import {
	PRINTER_TRANSPORTS,
	clearPrinterConfig,
	describePrinter,
	describeThermalError,
	getPrinterConfig,
	isNativePrinterAvailable,
	normalizePrinterConfig,
	printTestPage,
	savePrinterConfig,
} from '../utils/thermalPrinter.js';
import { getServerUrl, isNativePlatform } from '../utils/native.js';
import {
	IconCheck,
	IconClose,
	IconPrint,
	IconRefresh,
	IconWarning,
} from './Icons.jsx';

function btKindLabel(kind) {
	if (kind === 'classic') return 'Bluetooth cổ điển (SPP)';
	if (kind === 'dual') return 'SPP + BLE';
	if (kind === 'le') return 'Chỉ BLE — dùng tab Bluetooth BLE';
	return 'Bluetooth';
}

function invalidDraftMessage(draft) {
	if (draft.transport === 'usb') {
		return 'Chọn máy in USB trong danh sách (bấm “Tìm máy in USB” nếu chưa thấy).';
	}
	if (draft.transport === 'tcp') {
		return 'Nhập địa chỉ IP (hoặc tên máy chủ) của máy in Wi-Fi/LAN.';
	}
	return 'Chọn máy in K80 trong danh sách (bấm nút tìm thiết bị nếu chưa thấy).';
}

/**
 * Native (Android) printer setup for the K80 80mm thermal printer.
 * Supports Bluetooth SPP, Bluetooth BLE, USB OTG and Wi-Fi/LAN (TCP 9100).
 */
export default function PrinterSettings({
	open,
	onClose,
	onToast,
	onChangeServer,
}) {
	const [saved, setSaved] = useState(null);
	const [draft, setDraft] = useState({ transport: 'bluetooth', cutPaper: true, label: '' });
	const [devices, setDevices] = useState([]);
	const [scanning, setScanning] = useState(false);
	const [usbBusyId, setUsbBusyId] = useState('');
	const [testing, setTesting] = useState(false);
	const [saving, setSaving] = useState(false);
	const [message, setMessage] = useState(null);

	const busy = scanning || testing || saving || Boolean(usbBusyId);

	useEffect(() => {
		if (!open) return;
		const current = getPrinterConfig();
		setSaved(current);
		setDraft(
			current ? { ...current } : { transport: 'bluetooth', cutPaper: true, label: '' },
		);
		setDevices([]);
		setMessage(null);
		setScanning(false);
		setTesting(false);
		setSaving(false);
		setUsbBusyId('');
	}, [open]);

	useEffect(() => {
		if (!open) return undefined;
		const onKeyDown = event => {
			if (event.key === 'Escape' && !busy) onClose();
		};
		window.addEventListener('keydown', onKeyDown);
		return () => window.removeEventListener('keydown', onKeyDown);
	}, [open, busy, onClose]);

	if (!open) return null;

	const active = draft.transport || 'bluetooth';
	const normalizedDraft = normalizePrinterConfig(draft);
	const serverUrl = isNativePlatform() ? getServerUrl() : '';

	const switchTransport = key => {
		if (key === active || busy) return;
		setDevices([]);
		setMessage(null);
		const base =
			saved && saved.transport === key
				? { ...saved }
				: {
						transport: key,
						label: saved ? saved.label || '' : draft.label || '',
						cutPaper: saved ? saved.cutPaper !== false : draft.cutPaper !== false,
					};
		if (key === 'tcp') {
			if (!base.host) base.host = '';
			if (!base.port) base.port = 9100;
		}
		setDraft(base);
	};

	const loadBluetooth = async () => {
		setScanning(true);
		setMessage(null);
		setDevices([]);
		try {
			const result = await ThermalPrinter.list({ transport: 'bluetooth' });
			const list = Array.isArray(result && result.devices) ? result.devices : [];
			setDevices(list);
			if (!list.length) {
				setMessage({
					type: 'info',
					text: 'Chưa có thiết bị nào được ghép đôi. Vào Cài đặt Android → Bluetooth để ghép đôi máy in K80, sau đó bấm tìm lại.',
				});
			}
		} catch (error) {
			setMessage({ type: 'error', text: describeThermalError(error) });
		} finally {
			setScanning(false);
		}
	};

	const scanBle = async () => {
		setScanning(true);
		setMessage(null);
		setDevices([]);
		try {
			const result = await ThermalPrinter.scan({ transport: 'ble', timeoutMs: 6000 });
			const list = Array.isArray(result && result.devices) ? result.devices : [];
			setDevices(list);
			if (!list.length) {
				setMessage({
					type: 'info',
					text: 'Không tìm thấy máy in BLE nào. Giữ máy in K80 gần thiết bị, bật nguồn rồi quét lại.',
				});
			}
		} catch (error) {
			setMessage({ type: 'error', text: describeThermalError(error) });
		} finally {
			setScanning(false);
		}
	};

	const loadUsb = async () => {
		setScanning(true);
		setMessage(null);
		setDevices([]);
		try {
			const result = await ThermalPrinter.list({ transport: 'usb' });
			const list = Array.isArray(result && result.devices) ? result.devices : [];
			setDevices(list);
			if (!list.length) {
				setMessage({
					type: 'info',
					text: 'Chưa thấy thiết bị USB nào. Kiểm tra cáp USB OTG và nguồn máy in K80 rồi bấm tìm lại.',
				});
			}
		} catch (error) {
			setMessage({ type: 'error', text: describeThermalError(error) });
		} finally {
			setScanning(false);
		}
	};

	const selectBluetooth = device => {
		if (!device || !device.address) return;
		if (device.kind === 'le') {
			setMessage({
				type: 'info',
				text: 'Thiết bị này chỉ hỗ trợ BLE — chuyển sang tab Bluetooth BLE để quét và chọn.',
			});
			return;
		}
		setMessage(null);
		setDraft(previous => ({
			...previous,
			transport: 'bluetooth',
			address: device.address,
			name: device.name || device.address,
		}));
	};

	const selectBle = device => {
		if (!device || !device.address) return;
		setMessage(null);
		setDraft(previous => ({
			...previous,
			transport: 'ble',
			address: device.address,
			name: device.name || device.address,
		}));
	};

	const selectUsb = async device => {
		if (!device || usbBusyId) return;
		const busyKey = String(device.deviceId ?? `${device.vendorId}:${device.productId}`);
		setUsbBusyId(busyKey);
		setMessage(null);
		try {
			const result = await ThermalPrinter.requestPermission({
				transport: 'usb',
				vendorId: device.vendorId,
				productId: device.productId,
			});
			if (!result || !result.granted) {
				setMessage({
					type: 'error',
					text: 'Bạn chưa đồng ý cấp quyền truy cập máy in USB. Bấm chọn lại và đồng ý trong hộp thoại của Android.',
				});
				return;
			}
			setDraft(previous => ({
				...previous,
				transport: 'usb',
				vendorId: device.vendorId,
				productId: device.productId,
				name: device.name || `USB ${device.vendorId}:${device.productId}`,
			}));
		} catch (error) {
			setMessage({ type: 'error', text: describeThermalError(error) });
		} finally {
			setUsbBusyId('');
		}
	};

	const handleTest = async () => {
		if (!normalizedDraft) {
			setMessage({ type: 'error', text: invalidDraftMessage(draft) });
			return;
		}
		setTesting(true);
		setMessage({ type: 'info', text: 'Đang gửi phiếu in thử tới máy in K80...' });
		try {
			await printTestPage(normalizedDraft);
			setMessage({
				type: 'success',
				text: 'Đã gửi phiếu in thử. Kiểm tra chữ tiếng Việt trên giấy in.',
			});
			if (onToast) {
				onToast({
					type: 'success',
					title: 'Đã in thử',
					message: describePrinter(normalizedDraft),
				});
			}
		} catch (error) {
			const text = describeThermalError(error);
			setMessage({ type: 'error', text });
			if (onToast) {
				onToast({
					type: 'error',
					title: 'In thử thất bại',
					message: text,
					duration: 6000,
				});
			}
		} finally {
			setTesting(false);
		}
	};

	const handleSave = () => {
		if (!normalizedDraft) {
			setMessage({ type: 'error', text: invalidDraftMessage(draft) });
			return;
		}
		setSaving(true);
		const stored = savePrinterConfig(normalizedDraft);
		setSaved(stored);
		setSaving(false);
		if (onToast) {
			onToast({
				type: 'success',
				title: 'Đã lưu máy in',
				message: `${describePrinter(stored)} — các lần in sau dùng ngay, không cần cấu hình lại.`,
			});
		}
		onClose();
	};

	const handleClear = () => {
		clearPrinterConfig();
		setSaved(null);
		setDraft({
			transport: active === 'tcp' ? 'tcp' : active,
			...(active === 'tcp' ? { host: '', port: 9100 } : {}),
			cutPaper: true,
			label: '',
		});
		setDevices([]);
		setMessage({ type: 'info', text: 'Đã xóa cấu hình máy in.' });
	};

	const selectedBluetooth =
		active === 'bluetooth' && draft.address ? draft.address : '';

	return (
		<div
			className="modal-overlay printer-overlay"
			role="dialog"
			aria-modal="true"
			aria-label="Cài đặt máy in nhiệt K80"
			onMouseDown={event => {
				if (event.target === event.currentTarget && !busy) onClose();
			}}
		>
			<div className="printer-modal">
				<header className="printer-head">
					<div className="printer-head-icon">
						<IconPrint size={22} />
					</div>
					<div className="printer-head-text">
						<span className="printer-eyebrow">MÁY IN NHIỆT K80 · KHỔ 80MM</span>
						<h2>Cài đặt máy in</h2>
						<p>
							Chọn cách kết nối máy in K80 (Bluetooth hoặc USB OTG) và đặt tên
							dễ nhớ. Cấu hình được lưu trên thiết bị — lần in sau dùng ngay,
							không cần chọn lại; hóa đơn 3 liên, phiếu bếp và phiếu QR in
							trực tiếp, không qua hộp thoại trình duyệt.
						</p>
					</div>
					<button
						type="button"
						className="modal-close printer-close"
						onClick={onClose}
						disabled={busy}
						aria-label="Đóng"
					>
						<IconClose size={18} />
					</button>
				</header>

				<div className="printer-body">
					<div className="printer-tabs" role="tablist" aria-label="Kiểu kết nối máy in">
						{PRINTER_TRANSPORTS.map(item => (
							<button
								key={item.key}
								type="button"
								role="tab"
								aria-selected={active === item.key}
								className={`printer-tab ${active === item.key ? 'is-active' : ''}`}
								onClick={() => switchTransport(item.key)}
								disabled={busy}
							>
								{item.label}
							</button>
						))}
					</div>

					<div className="printer-name-field">
						<label htmlFor="printer-label">Tên máy in</label>
						<input
							id="printer-label"
							type="text"
							className="text-input"
							maxLength={48}
							value={draft.label || ''}
							onChange={event =>
								setDraft(previous => ({
									...previous,
									label: event.target.value,
								}))
							}
							placeholder={
								draft.name ||
								(draft.transport === 'tcp' && draft.host
									? `${draft.host}:${draft.port || 9100}`
									: 'Ví dụ: Máy in quầy K80')
							}
							disabled={busy}
							autoComplete="off"
						/>
						<p className="printer-name-hint">
							Đổi tên để dễ nhận biết (ví dụ “Máy in quầy”). Tên và kết nối
							được lưu cùng cấu hình, dùng ngay cho các lần in sau.
						</p>
					</div>

					<label className="printer-cut-row">
						<input
							type="checkbox"
							checked={draft.cutPaper !== false}
							onChange={event =>
								setDraft(prev => ({ ...prev, cutPaper: event.target.checked }))
							}
							disabled={busy}
						/>
						<span className="printer-cut-text">
							<strong>Tự cắt giấy sau mỗi liên</strong>
							<em>
								Bật cho máy có dao cắt (như Xprinter XP-V230N). Hóa đơn 3 liên
								khách · quầy · bếp sẽ được cắt rời từng liên. Tắt nếu máy in
								không có dao cắt.
							</em>
						</span>
					</label>

					{active === 'bluetooth' ? (
						<section className="printer-panel">
							<p className="printer-hint">
								Bật Bluetooth trên máy tính bảng, bật nguồn máy in K80 và{' '}
								<strong>ghép đôi trong Cài đặt Android → Bluetooth</strong>. Sau đó bấm
								“Tìm máy in đã ghép đôi”.
							</p>
							<div className="printer-toolbar">
								<button
									type="button"
									className="btn btn-ghost btn-sm"
									onClick={loadBluetooth}
									disabled={scanning}
								>
									<IconRefresh size={16} className={scanning ? 'spin' : ''} />
									{scanning ? 'Đang tìm...' : 'Tìm máy in đã ghép đôi'}
								</button>
							</div>
							{devices.length ? (
								<div className="printer-devices">
									{devices.map(device => {
										const selected = selectedBluetooth === device.address;
										const bleOnly = device.kind === 'le';
										return (
											<button
												key={device.address}
												type="button"
												className={`printer-device ${selected ? 'is-selected' : ''} ${bleOnly ? 'is-disabled' : ''}`}
												onClick={() => selectBluetooth(device)}
												disabled={busy || bleOnly}
											>
												<span className="printer-device-name">
													{device.name || device.address}
												</span>
												<span className="printer-device-meta">
													{device.address} · {btKindLabel(device.kind)}
												</span>
												{selected ? (
													<span className="printer-device-check">
														<IconCheck size={16} />
													</span>
												) : null}
											</button>
										);
									})}
								</div>
							) : (
								<div className="printer-empty">
									{scanning
										? 'Đang tìm máy in Bluetooth...'
										: 'Chưa tải danh sách thiết bị Bluetooth.'}
								</div>
							)}
						</section>
					) : null}

					{active === 'ble' ? (
						<section className="printer-panel">
							<p className="printer-hint">
								Dùng cho máy in chỉ phát Bluetooth BLE (không ghép đôi trong Cài đặt).
								Giữ máy in K80 ở gần thiết bị rồi bấm quét.
							</p>
							<div className="printer-toolbar">
								<button
									type="button"
									className="btn btn-ghost btn-sm"
									onClick={scanBle}
									disabled={scanning}
								>
									<IconRefresh size={16} className={scanning ? 'spin' : ''} />
									{scanning ? 'Đang quét BLE...' : 'Quét Bluetooth BLE (6 giây)'}
								</button>
							</div>
							{devices.length ? (
								<div className="printer-devices">
									{devices.map(device => {
										const selected =
											active === 'ble' && draft.address === device.address;
										return (
											<button
												key={device.address}
												type="button"
												className={`printer-device ${selected ? 'is-selected' : ''}`}
												onClick={() => selectBle(device)}
												disabled={busy}
											>
												<span className="printer-device-name">
													{device.name || device.address}
												</span>
												<span className="printer-device-meta">
													{device.address}
													{typeof device.rssi === 'number'
														? ` · tín hiệu ${device.rssi} dBm`
														: ''}
												</span>
												{selected ? (
													<span className="printer-device-check">
														<IconCheck size={16} />
													</span>
												) : null}
											</button>
										);
									})}
								</div>
							) : (
								<div className="printer-empty">
									{scanning
										? 'Đang quét thiết bị BLE...'
										: 'Chưa quét thiết bị BLE nào.'}
								</div>
							)}
						</section>
					) : null}

					{active === 'usb' ? (
						<section className="printer-panel">
							<p className="printer-hint">
								Cắm cáp USB OTG từ máy in K80 vào máy tính bảng/điện thoại. Android sẽ
								hỏi cho phép truy cập máy in USB — chọn OK.
							</p>
							<div className="printer-toolbar">
								<button
									type="button"
									className="btn btn-ghost btn-sm"
									onClick={loadUsb}
									disabled={scanning || Boolean(usbBusyId)}
								>
									<IconRefresh size={16} className={scanning ? 'spin' : ''} />
									{scanning ? 'Đang tìm...' : 'Tìm máy in USB'}
								</button>
							</div>
							{devices.length ? (
								<div className="printer-devices">
									{devices.map(device => {
										const key = String(
											device.deviceId ?? `${device.vendorId}:${device.productId}`,
										);
										const selected =
											draft.transport === 'usb' &&
											draft.vendorId === device.vendorId &&
											draft.productId === device.productId;
										const busyThis = usbBusyId === key;
										return (
											<button
												key={key}
												type="button"
												className={`printer-device ${selected ? 'is-selected' : ''} ${!device.canPrint ? 'is-disabled' : ''}`}
												onClick={() => selectUsb(device)}
												disabled={busy || !device.canPrint}
											>
												<span className="printer-device-name">
													{device.name || `USB ${device.vendorId}:${device.productId}`}
												</span>
												<span className="printer-device-meta">
													ID {device.vendorId}:{device.productId} ·{' '}
													{device.canPrint
														? busyThis
															? 'Đang xin quyền...'
															: device.hasPermission
																? 'Đã cấp quyền USB'
																: 'Chạm để cấp quyền & chọn'
														: 'Không có cổng in'}
												</span>
												{selected ? (
													<span className="printer-device-check">
														<IconCheck size={16} />
													</span>
												) : null}
											</button>
										);
									})}
								</div>
							) : (
								<div className="printer-empty">
									{scanning
										? 'Đang tìm thiết bị USB...'
										: 'Chưa tải danh sách thiết bị USB.'}
								</div>
							)}
						</section>
					) : null}

					{active === 'tcp' ? (
						<section className="printer-panel">
							<p className="printer-hint">
								Máy in K80 có cổng mạng/Wi-Fi (RAW 9100). Nhập địa chỉ IP của máy in
								trong cùng mạng Wi-Fi với máy tính bảng.
							</p>
							<div className="printer-tcp">
								<label className="printer-field">
									<span>Địa chỉ IP / máy chủ</span>
									<input
										type="text"
										inputMode="url"
										autoCapitalize="none"
										autoCorrect="off"
										spellCheck={false}
										placeholder="192.168.1.50"
										value={draft.host || ''}
										onChange={event =>
											setDraft(prev => ({ ...prev, host: event.target.value }))
										}
										disabled={busy}
									/>
								</label>
								<label className="printer-field printer-field-port">
									<span>Cổng</span>
									<input
										type="number"
										inputMode="numeric"
										min="1"
										max="65535"
										placeholder="9100"
										value={draft.port ?? 9100}
										onChange={event =>
											setDraft(prev => ({ ...prev, port: event.target.value }))
										}
										disabled={busy}
									/>
								</label>
							</div>
						</section>
					) : null}

					{message ? (
						<div
							className={`printer-banner is-${message.type}`}
							role={message.type === 'error' ? 'alert' : 'status'}
						>
							{message.type === 'error' ? (
								<IconWarning size={16} />
							) : message.type === 'success' ? (
								<IconCheck size={16} />
							) : (
								<IconPrint size={16} />
							)}
							<span>{message.text}</span>
						</div>
					) : null}

					<div className="printer-summary">
						<div>
							<span>Máy in đang chọn</span>
							<strong>
								{normalizedDraft
									? describePrinter(normalizedDraft)
									: 'Chưa chọn máy in'}
							</strong>
						</div>
						<div>
							<span>Đã lưu</span>
							<strong>
								{saved
									? `${describePrinter(saved)} · dùng ngay, không cần cấu hình lại`
									: 'Chưa cấu hình'}
							</strong>
						</div>
					</div>
				</div>

				<footer className="printer-foot">
					<div className="printer-foot-left">
						{serverUrl ? (
							<span className="printer-server" title={serverUrl}>
								Máy chủ: <strong>{serverUrl}</strong>
							</span>
						) : null}
						{onChangeServer && isNativePlatform() ? (
							<button
								type="button"
								className="printer-link"
								onClick={onChangeServer}
								disabled={busy}
							>
								Đổi máy chủ POS
							</button>
						) : null}
					</div>
					<div className="printer-foot-actions">
						{saved && isNativePrinterAvailable() ? (
							<button
								type="button"
								className="btn btn-ghost btn-sm"
								onClick={handleClear}
								disabled={busy}
							>
								Xóa cấu hình
							</button>
						) : null}
						<button
							type="button"
							className="btn btn-ghost btn-sm"
							onClick={handleTest}
							disabled={busy || !normalizedDraft}
						>
							{testing ? 'Đang in thử...' : 'In thử'}
						</button>
						<button
							type="button"
							className="btn btn-primary btn-sm"
							onClick={handleSave}
							disabled={busy || !normalizedDraft}
						>
							{saving ? 'Đang lưu...' : 'Lưu cấu hình'}
						</button>
					</div>
				</footer>
			</div>
		</div>
	);
}
