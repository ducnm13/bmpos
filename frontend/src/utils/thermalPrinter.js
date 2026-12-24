import { Capacitor } from '@capacitor/core';
import html2canvas from 'html2canvas';
import { ThermalPrinter, bytesToBase64 } from '@devlas/capacitor-thermal-printer';
import { getApiBaseUrl, isNativePlatform } from './native.js';
import { formatReceiptDateTime } from './format.js';

const PRINTER_KEY = 'bm_printer_config';
const PRINT_STYLE_ID = 'bm-thermal-capture-style';

/** 80mm thermal paper @ 203 dpi → 576 printable dots (72mm). */
export const PRINT_WIDTH_DOTS = 576;
export const RASTER_MAX_ROWS_PER_BAND = 128;
/** Lề trên/dưới (mm) của mỗi liên in; đẩy thêm 6 dòng trước khi cắt. */
export const RECEIPT_TOP_MARGIN_MM = 7;
export const RECEIPT_BOTTOM_MARGIN_MM = 20;
const RECEIPT_FEED_LINES = 6;
// Lề trên 7mm + lề trái/phải 2mm để chữ không dính mép giấy; lề dưới 20mm + 6 dòng đẩy giấy trước dao cắt
// để báo cáo cuối ngày / hóa đơn dài không bị dao cắt vào phần cuối.
const RECEIPT_CAPTURE_PADDING = `${RECEIPT_TOP_MARGIN_MM}mm 2mm ${RECEIPT_BOTTOM_MARGIN_MM}mm`;
// Báo cáo cuối ngày: chụp dư phía dưới phòng khi bản clone html2canvas cao hơn
// lúc đo (font/line-wrap khác trên WebView), rồi cắt canvas về đúng đáy nội dung
// + lề dưới 20mm để không mất các dòng cuối (Hủy đơn / Giá trị hủy).
const EOD_CAPTURE_EXTRA_MM = 60;
const RECEIPT_BOTTOM_PAD_DOTS = Math.round(
	(RECEIPT_BOTTOM_MARGIN_MM * PRINT_WIDTH_DOTS) / 72,
);
// Tránh chờ font mạng quá lâu và chỉ chờ một lần cho các lần in sau.
let fontsWaitPromise = null;
const imageDataUrlCache = new Map();

export const PRINTER_TRANSPORTS = [
	{ key: 'bluetooth', label: 'Bluetooth' },
	{ key: 'ble', label: 'Bluetooth BLE' },
	{ key: 'usb', label: 'USB (OTG)' },
	{ key: 'tcp', label: 'Wi-Fi / LAN' },
];

const TRANSPORT_LABELS = {
	bluetooth: 'Bluetooth',
	ble: 'Bluetooth BLE',
	usb: 'USB OTG',
	tcp: 'Wi-Fi / LAN',
};

export function isNativePrinterAvailable() {
	try {
		return isNativePlatform() && Capacitor.isPluginAvailable('ThermalPrinter');
	} catch (_error) {
		return false;
	}
}

/** Validate + normalize a saved printer selection. Returns null when incomplete. */
export function normalizePrinterConfig(raw) {
	if (!raw || typeof raw !== 'object') return null;
	const transport = PRINTER_TRANSPORTS.some(item => item.key === raw.transport)
		? raw.transport
		: '';
	if (!transport) return null;
	const config = {
		transport,
		name: String(raw.name || '').trim().slice(0, 80),
		// Tên gợi nhớ do quản trị viên đặt (đổi tên máy in), lưu cùng cấu hình.
		label: String(raw.label || '').trim().slice(0, 48),
		// Tự cắt giấy sau mỗi liên (máy có dao cắt như Xprinter XP-V230N). Mặc định bật.
		cutPaper: raw.cutPaper !== false,
	};
	if (transport === 'bluetooth' || transport === 'ble') {
		const address = String(raw.address || '').trim();
		if (!address) return null;
		config.address = address;
	} else if (transport === 'usb') {
		const vendorId = Number(raw.vendorId);
		const productId = Number(raw.productId);
		if (!Number.isFinite(vendorId) || !Number.isFinite(productId)) return null;
		config.vendorId = vendorId;
		config.productId = productId;
	} else if (transport === 'tcp') {
		const host = String(raw.host || '').trim();
		if (!host) return null;
		const port = Math.min(65535, Math.max(1, Math.round(Number(raw.port) || 9100)));
		config.host = host;
		config.port = port;
	}
	return config;
}

export function getPrinterConfig() {
	try {
		const text = localStorage.getItem(PRINTER_KEY);
		if (!text) return null;
		return normalizePrinterConfig(JSON.parse(text));
	} catch (_error) {
		return null;
	}
}

export function savePrinterConfig(config) {
	const normalized = normalizePrinterConfig(config);
	try {
		if (normalized) localStorage.setItem(PRINTER_KEY, JSON.stringify(normalized));
		else localStorage.removeItem(PRINTER_KEY);
	} catch (_error) {
		/* storage might be unavailable */
	}
	return normalized;
}

export function clearPrinterConfig() {
	try {
		localStorage.removeItem(PRINTER_KEY);
	} catch (_error) {
		/* ignore */
	}
}

/** Target descriptor consumed by @devlas/capacitor-thermal-printer. */
export function getPrinterTarget(config) {
	const printer = normalizePrinterConfig(config);
	if (!printer) return null;
	if (printer.transport === 'bluetooth' || printer.transport === 'ble') {
		return { transport: printer.transport, address: printer.address };
	}
	if (printer.transport === 'usb') {
		return {
			transport: 'usb',
			vendorId: printer.vendorId,
			productId: printer.productId,
		};
	}
	return { transport: 'tcp', host: printer.host, port: printer.port || 9100 };
}

export function describePrinter(config) {
	const printer = normalizePrinterConfig(config);
	if (!printer) return '';
	const label = TRANSPORT_LABELS[printer.transport] || printer.transport;
	const displayName =
		printer.label ||
		printer.name ||
		(printer.transport === 'usb'
			? `USB ${printer.vendorId}:${printer.productId}`
			: printer.transport === 'tcp'
				? `${printer.host}:${printer.port || 9100}`
				: printer.address);
	if (printer.transport === 'tcp') {
		const target = `${printer.host}:${printer.port || 9100}`;
		return printer.label
			? `${printer.label} · ${target} · ${label}`
			: `${target} · ${label}`;
	}
	return `${displayName} · ${label}`;
}

/* ------------------------------------------------------------------ */
/* ESC/POS raster encoder (1-bit bitmap → GS v 0 bands)                */
/* ------------------------------------------------------------------ */

/**
 * Convert RGBA pixels from a white-background canvas into ESC/POS raster bits.
 * Bit set = black dot. Width does not need to be a multiple of 8.
 */
export function rgbaToRaster(imageData, width, height, threshold = 176) {
	const safeWidth = Math.max(1, Math.floor(width));
	const safeHeight = Math.max(1, Math.floor(height));
	const widthBytes = Math.ceil(safeWidth / 8);
	const data = new Uint8Array(widthBytes * safeHeight);
	const src = imageData && imageData.data ? imageData.data : null;
	if (!src) return { widthBytes, height: safeHeight, data };
	const maxY = Math.min(safeHeight, Math.floor(src.length / (safeWidth * 4)));
	for (let y = 0; y < maxY; y++) {
		const rowOffset = y * safeWidth * 4;
		const outOffset = y * widthBytes;
		for (let x = 0; x < safeWidth; x++) {
			const i = rowOffset + x * 4;
			const alpha = src[i + 3];
			if (alpha < 128) continue;
			const luminance =
				0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2];
			if (luminance < threshold) {
				data[outOffset + (x >> 3)] |= 0x80 >> (x & 7);
			}
		}
	}
	return { widthBytes, height: safeHeight, data };
}

/**
 * Build a raw ESC/POS job for a raster bitmap.
 * Each band uses GS v 0 (raster bit image) to stay below printer buffer limits.
 */
export function buildRasterJob(
	raster,
	{ init = true, feedLines = 4, maxRows = RASTER_MAX_ROWS_PER_BAND, cut = false } = {},
) {
	const widthBytes = Math.max(1, Math.floor(raster.widthBytes));
	const data = raster.data || new Uint8Array(0);
	const maxDataRows = Math.floor(data.length / widthBytes);
	const rows = Math.max(1, Math.min(Math.floor(raster.height) || 1, Math.max(1, maxDataRows)));
	const bandRows = Math.max(1, Math.floor(maxRows));
	const bands = Math.ceil(rows / bandRows);
	const feed = Math.min(255, Math.max(0, Math.floor(feedLines)));
	const initBytes = init ? 2 : 0;
	const cutBytes = cut ? 3 : 0;
	const total = initBytes + rows * widthBytes + bands * 8 + (feed > 0 ? 3 : 0) + cutBytes;
	const out = new Uint8Array(total);
	let o = 0;
	if (init) {
		out[o++] = 0x1b;
		out[o++] = 0x40;
	}
	for (let band = 0; band < bands; band++) {
		const y0 = band * bandRows;
		const yLen = Math.min(bandRows, rows - y0);
		out[o++] = 0x1d; // GS
		out[o++] = 0x76; // v
		out[o++] = 0x30; // 0
		out[o++] = 0x00; // normal density
		out[o++] = widthBytes & 0xff;
		out[o++] = (widthBytes >> 8) & 0xff;
		out[o++] = yLen & 0xff;
		out[o++] = (yLen >> 8) & 0xff;
		const slice = data.subarray(y0 * widthBytes, y0 * widthBytes + yLen * widthBytes);
		out.set(slice, o);
		o += yLen * widthBytes;
	}
	if (feed > 0) {
		out[o++] = 0x1b;
		out[o++] = 0x64;
		out[o++] = feed;
	}
	if (cut) {
		// GS V 0: full cut sau khi đã đẩy giấy (ESC d n) qua vị trí dao cắt.
		out[o++] = 0x1d;
		out[o++] = 0x56;
		out[o++] = 0x00;
	}
	return out;
}

/** Các tờ/liên cần in tách biệt để cắt rời (receipt con trong print-root). */
function receiptCopies(el) {
	if (!el || !el.classList) return [];
	if (el.classList.contains('receipt')) return [el];
	return Array.from(el.children || []).filter(
		child => child.classList && child.classList.contains('receipt'),
	);
}

function cloneStandaloneReceipt(receipt) {
	const clone = receipt.cloneNode(true);
	clone.setAttribute('aria-hidden', 'true');
	document.body.appendChild(clone);
	return clone;
}

function concatBytes(parts) {
	const total = parts.reduce((sum, part) => sum + part.length, 0);
	const out = new Uint8Array(total);
	let offset = 0;
	for (const part of parts) {
		out.set(part, offset);
		offset += part.length;
	}
	return out;
}

function waitForFonts(timeoutMs = 650) {
	if (
		typeof document === 'undefined' ||
		!document.fonts ||
		!document.fonts.ready
	) {
		return Promise.resolve();
	}
	if (!fontsWaitPromise) {
		fontsWaitPromise = Promise.race([
			Promise.resolve(document.fonts.ready).catch(() => {}),
			new Promise(resolve => setTimeout(resolve, timeoutMs)),
		]);
	}
	return fontsWaitPromise;
}

function nextPaint() {
	return new Promise(resolve => {
		if (typeof requestAnimationFrame === 'function') {
			requestAnimationFrame(() => resolve());
		} else {
			setTimeout(resolve, 16);
		}
	});
}

async function captureRaster(el) {
	const canvas = await captureElement(el);
	const ctx = canvas.getContext('2d', { willReadFrequently: true });
	const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
	return rgbaToRaster(imageData, canvas.width, canvas.height);
}

function canvasSliceToRaster(sourceCanvas, y0, sliceHeight) {
	const height = Math.max(1, sliceHeight);
	const piece = document.createElement('canvas');
	piece.width = PRINT_WIDTH_DOTS;
	piece.height = height;
	const ctx = piece.getContext('2d', { willReadFrequently: true });
	ctx.fillStyle = '#ffffff';
	ctx.fillRect(0, 0, piece.width, height);
	ctx.drawImage(
		sourceCanvas,
		0,
		y0,
		PRINT_WIDTH_DOTS,
		height,
		0,
		0,
		PRINT_WIDTH_DOTS,
		height,
	);
	const imageData = ctx.getImageData(0, 0, piece.width, height);
	return rgbaToRaster(imageData, piece.width, height);
}

/* ------------------------------------------------------------------ */
/* DOM → canvas → raster                                               */
/* ------------------------------------------------------------------ */

function ensureCaptureStyle() {
	if (typeof document === 'undefined' || document.getElementById(PRINT_STYLE_ID)) {
		return;
	}
	const style = document.createElement('style');
	style.id = PRINT_STYLE_ID;
	style.textContent = `
.thermal-capture .receipt + .receipt {
  margin-top: 8mm !important;
  padding-top: 7mm !important;
  border-top: 1px dashed #111111 !important;
}
.thermal-capture .receipt {
  box-shadow: none !important;
  break-inside: auto !important;
  page-break-inside: auto !important;
}
`;
	document.head.appendChild(style);
}

function waitForImage(img, timeoutMs = 6000) {
	if (img.complete && img.naturalWidth > 0) return Promise.resolve();
	return new Promise(resolve => {
		let settled = false;
		const done = () => {
			if (settled) return;
			settled = true;
			resolve();
		};
		img.addEventListener('load', done, { once: true });
		img.addEventListener('error', done, { once: true });
		setTimeout(done, timeoutMs);
	});
}

function blobToDataUrl(blob) {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(String(reader.result || ''));
		reader.onerror = () => reject(new Error('Không đọc được ảnh'));
		reader.readAsDataURL(blob);
	});
}

async function rasterizeSvgBlob(blob, size = 720) {
	const objectUrl = URL.createObjectURL(blob);
	try {
		const img = new Image();
		await new Promise((resolve, reject) => {
			img.onload = resolve;
			img.onerror = () => reject(new Error('Không đọc được ảnh SVG'));
			img.src = objectUrl;
		});
		const canvas = document.createElement('canvas');
		canvas.width = size;
		canvas.height = size;
		const ctx = canvas.getContext('2d');
		ctx.fillStyle = '#ffffff';
		ctx.fillRect(0, 0, size, size);
		ctx.drawImage(img, 0, 0, size, size);
		return canvas.toDataURL('image/png');
	} finally {
		URL.revokeObjectURL(objectUrl);
	}
}

/**
 * Replace remote images (VietQR SVG/PNG) with local data URLs before capture so
 * html2canvas can draw them without tainting or SVG quirks.
 */
async function fetchImageBlob(original) {
	try {
		const response = await fetch(original, { mode: 'cors', cache: 'force-cache' });
		if (!response.ok) throw new Error(`HTTP ${response.status}`);
		return await response.blob();
	} catch (directError) {
		if (!/^https?:\/\//i.test(original)) throw directError;
		// Fallback: tải ảnh qua backend POS (cùng origin trên web / CORS trên app).
		const response = await fetch(
			`${getApiBaseUrl()}/vietqr-image?url=${encodeURIComponent(original)}`,
			{ cache: 'force-cache' },
		);
		if (!response.ok) throw new Error(`HTTP ${response.status}`);
		return await response.blob();
	}
}

async function prepareImages(root) {
	const images = Array.from(root.querySelectorAll('img'));
	const restores = [];
	for (const img of images) {
		const original = img.getAttribute('src') || '';
		if (!original) continue;
		if (original.startsWith('data:')) {
			await waitForImage(img);
			continue;
		}
		try {
			let dataUrl = imageDataUrlCache.get(original);
			if (!dataUrl) {
				const blob = await fetchImageBlob(original);
				const isSvg =
					/svg/i.test(blob.type || '') || /\.svg(\?|$)/i.test(original);
				dataUrl = isSvg
					? await rasterizeSvgBlob(blob, 720)
					: await blobToDataUrl(blob);
				if (dataUrl) imageDataUrlCache.set(original, dataUrl);
			}
			img.setAttribute('src', dataUrl);
			restores.push(() => img.setAttribute('src', original));
			await waitForImage(img);
		} catch (_error) {
			await waitForImage(img);
		}
	}
	return () => {
		for (const restore of restores) {
			try {
				restore();
			} catch (_error) {
				/* ignore */
			}
		}
	};
}

async function html2canvasToPrintCanvas(el, cssWidth, cssHeight) {
	const safeWidth = Math.max(1, Number(cssWidth) || 1);
	const safeHeight = Math.max(1, Number(cssHeight) || 1);
	const rendered = await html2canvas(el, {
		backgroundColor: '#ffffff',
		scale: PRINT_WIDTH_DOTS / safeWidth,
		width: safeWidth,
		height: safeHeight,
		scrollX: 0,
		scrollY: 0,
		// Khung clone của html2canvas mặc định cao bằng window.innerHeight; trên
		// WebView/điện thoại màn hình thấp, phiếu dài (báo cáo cuối ngày) có thể
		// bị cắt mất phần dưới. Mở rộng viewport clone tối thiểu bằng chính phiếu.
		windowWidth: Math.max(
			typeof window !== 'undefined' && window.innerWidth ? window.innerWidth : 0,
			safeWidth,
		),
		windowHeight: Math.max(
			typeof window !== 'undefined' && window.innerHeight ? window.innerHeight : 0,
			safeHeight,
		),
		useCORS: true,
		allowTaint: false,
		logging: false,
		imageTimeout: 5000,
		removeContainer: true,
	});
	const output = document.createElement('canvas');
	output.width = PRINT_WIDTH_DOTS;
	output.height = Math.max(1, Math.round((safeHeight * PRINT_WIDTH_DOTS) / safeWidth));
	const ctx = output.getContext('2d', { willReadFrequently: true });
	ctx.fillStyle = '#ffffff';
	ctx.fillRect(0, 0, output.width, output.height);
	ctx.imageSmoothingEnabled = true;
	ctx.drawImage(rendered, 0, 0, output.width, output.height);
	return output;
}

/** Render a `.print-root` (or `.receipt`) node into a 576-dot wide canvas. */
export async function captureElement(el) {
	if (!el) throw new Error('Không có nội dung để in.');
	await waitForFonts();
	ensureCaptureStyle();
	const previousStyle = el.getAttribute('style');
	const hadClass = el.classList.contains('thermal-capture');
	el.classList.add('thermal-capture');
	el.style.setProperty('display', 'block', 'important');
	el.style.setProperty('position', 'absolute', 'important');
	el.style.setProperty('left', '-10000px', 'important');
	el.style.setProperty('top', '0', 'important');
	el.style.setProperty('width', '72mm', 'important');
	el.style.setProperty('min-width', '0', 'important');
	el.style.setProperty('margin', '0', 'important');
	el.style.setProperty('padding', RECEIPT_CAPTURE_PADDING, 'important');
	el.style.setProperty('background', '#ffffff', 'important');
	el.style.setProperty('z-index', '-1', 'important');
	el.style.setProperty('pointer-events', 'none', 'important');
	el.style.setProperty('overflow', 'visible', 'important');
	let restoreImages = () => {};
	try {
		restoreImages = await prepareImages(el);
		await nextPaint();
		const rect = el.getBoundingClientRect();
		const guardTail = el.classList.contains('eod-receipt');
		const extraCssPx = guardTail
			? (EOD_CAPTURE_EXTRA_MM * 96) / 25.4
			: 0;
		const canvas = await html2canvasToPrintCanvas(
			el,
			rect.width,
			rect.height + extraCssPx,
		);
		return guardTail ? trimCanvasToReceiptEnd(canvas) : canvas;
	} finally {
		restoreImages();
		if (previousStyle === null) el.removeAttribute('style');
		else el.setAttribute('style', previousStyle);
		if (!hadClass) el.classList.remove('thermal-capture');
	}
}

/** Cắt phần trắng dư phía dưới, chừa đúng lề dưới 20mm sau dòng mực cuối. */
function trimCanvasToReceiptEnd(canvas) {
	const width = canvas.width;
	const height = canvas.height;
	const ctx = canvas.getContext('2d', { willReadFrequently: true });
	let data;
	try {
		data = ctx.getImageData(0, 0, width, height).data;
	} catch (_error) {
		return canvas;
	}
	let lastInkY = -1;
	for (let y = height - 1; y >= 0 && lastInkY < 0; y--) {
		const rowOffset = y * width * 4;
		for (let x = 0; x < width; x++) {
			const i = rowOffset + x * 4;
			if (data[i + 3] < 128) continue;
			const luminance =
				0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
			if (luminance < 176) {
				lastInkY = y;
				break;
			}
		}
	}
	if (lastInkY < 0) return canvas;
	const keepHeight = Math.min(
		height,
		lastInkY + 1 + RECEIPT_BOTTOM_PAD_DOTS,
	);
	if (height - keepHeight < 4) return canvas;
	const trimmed = document.createElement('canvas');
	trimmed.width = width;
	trimmed.height = keepHeight;
	const trimmedCtx = trimmed.getContext('2d');
	trimmedCtx.fillStyle = '#ffffff';
	trimmedCtx.fillRect(0, 0, width, keepHeight);
	trimmedCtx.drawImage(
		canvas,
		0,
		0,
		width,
		keepHeight,
		0,
		0,
		width,
		keepHeight,
	);
	return trimmed;
}

/**
 * Cắt rời từng liên (khách · quầy · bếp) mà chỉ gọi html2canvas MỘT lần:
 * xếp các bản sao theo chiều dọc trong một host ẩn, chụp chung rồi cắt canvas
 * theo đúng chiều cao từng liên (mỗi liên đã có lề 5mm trên/dưới).
 * Giúp giảm đáng kể thời gian chờ trước khi gửi lệnh in (thay vì 3 lần html2canvas).
 */
async function captureCopiesToRasters(copies) {
	await waitForFonts();
	ensureCaptureStyle();
	const host = document.createElement('div');
	host.setAttribute('aria-hidden', 'true');
	host.style.cssText =
		'position:absolute;left:-10000px;top:0;width:72mm;min-width:0;margin:0;padding:0;background:#ffffff;z-index:-1;pointer-events:none;overflow:visible;display:block;';
	const clones = [];
	for (const copy of copies) {
		const clone = copy.cloneNode(true);
		clone.setAttribute('aria-hidden', 'true');
		clone.style.setProperty('display', 'block', 'important');
		clone.style.setProperty('width', '72mm', 'important');
		clone.style.setProperty('min-width', '0', 'important');
		clone.style.setProperty('margin', '0', 'important');
		clone.style.setProperty('padding', RECEIPT_CAPTURE_PADDING, 'important');
		clone.style.setProperty('background', '#ffffff', 'important');
		clone.style.setProperty('box-shadow', 'none', 'important');
		clone.style.setProperty('break-inside', 'auto', 'important');
		clone.style.setProperty('page-break-inside', 'auto', 'important');
		host.appendChild(clone);
		clones.push(clone);
	}
	document.body.appendChild(host);
	let restoreImages = () => {};
	try {
		restoreImages = await prepareImages(host);
		await nextPaint();
		const hostRect = host.getBoundingClientRect();
		const cssWidth = Math.max(1, hostRect.width);
		const cssHeight = Math.max(1, hostRect.height);
		const scale = PRINT_WIDTH_DOTS / cssWidth;
		const fullCanvas = await html2canvasToPrintCanvas(host, cssWidth, cssHeight);
		const rasters = [];
		for (const clone of clones) {
			const y0 = Math.max(
				0,
				Math.min(fullCanvas.height - 1, Math.floor(clone.offsetTop * scale)),
			);
			const rawHeight = Math.max(1, Math.ceil(clone.offsetHeight * scale));
			const sliceHeight = Math.max(
				1,
				Math.min(fullCanvas.height - y0, rawHeight),
			);
			rasters.push(canvasSliceToRaster(fullCanvas, y0, sliceHeight));
		}
		return rasters;
	} finally {
		restoreImages();
		host.remove();
	}
}

/* ------------------------------------------------------------------ */
/* Native printing                                                     */
/* ------------------------------------------------------------------ */

let printQueue = Promise.resolve();

function enqueuePrint(task) {
	const run = printQueue.then(task, task);
	printQueue = run.catch(() => {});
	return run;
}

export function describeThermalError(error) {
	const code = error && error.code;
	const raw = String((error && error.message) || '');
	const byCode = {
		unavailable:
			'Thiết bị không hỗ trợ kiểu kết nối này (hoặc Bluetooth/USB đang tắt).',
		not_found:
			'Không tìm thấy máy in. Kiểm tra máy in K80 đã bật, đúng thiết bị và còn kết nối.',
		permission_denied:
			'Chưa được cấp quyền Bluetooth/USB. Vào Cài đặt Android → Ứng dụng → Bảo Minh POS để bật quyền.',
		connect_failed:
			'Không kết nối được máy in K80. Kiểm tra máy in đang bật, còn pin/cáp và ở gần thiết bị.',
		write_failed:
			'Máy in mất kết nối giữa chừng. Kiểm tra giấy và kết nối rồi in lại.',
		invalid_data: 'Dữ liệu in không hợp lệ.',
		invalid_transport: 'Kiểu kết nối máy in không hợp lệ.',
	};
	if (code && byCode[code]) return byCode[code];
	if (/permission|permiso|BLUETOOTH_CONNECT/i.test(raw)) return byCode.permission_denied;
	if (/not_found|no se encontr|no encontrada|inválida/i.test(raw)) return byCode.not_found;
	if (/unavailable|no disponible/i.test(raw)) return byCode.unavailable;
	if (/write|bulkTransfer|escribir/i.test(raw)) return byCode.write_failed;
	if (/connect|conectar|no se pudo abrir|reclamar/i.test(raw)) return byCode.connect_failed;
	if (/captur|canvas|html2canvas|Không có nội dung|Không tạo được/i.test(raw)) {
		return `Không tạo được ảnh hóa đơn để in: ${raw || 'lỗi không xác định'}`;
	}
	return raw || 'Không in được. Kiểm tra kết nối máy in K80 rồi thử lại.';
}

/** Print a DOM element natively (queued so two tickets never interleave). */
export async function printElement(el, config) {
	if (!isNativePrinterAvailable()) {
		throw new Error('In nhiệt chỉ hoạt động trong ứng dụng Android của POS.');
	}
	const printer = normalizePrinterConfig(config);
	const target = getPrinterTarget(printer);
	if (!printer || !target) throw new Error('Chưa chọn máy in K80.');
	return enqueuePrint(async () => {
		const permission = await ThermalPrinter.requestPermission(target);
		if (!permission || !permission.granted) {
			const denied = new Error('Chưa được cấp quyền sử dụng máy in.');
			denied.code = 'permission_denied';
			throw denied;
		}
		const cutPaper = printer.cutPaper !== false;
		const parts = [];
		const copies = receiptCopies(el);
		if (copies.length > 1) {
			// Mỗi liên (khách · quầy · bếp) in riêng rồi cắt rời bằng dao cắt.
			// Chụp tất cả liên trong MỘT lần html2canvas rồi tách raster theo từng liên.
			const rasters = await captureCopiesToRasters(copies);
			if (cutPaper) {
				for (const raster of rasters) {
					parts.push(
						buildRasterJob(raster, {
							init: true,
							feedLines: RECEIPT_FEED_LINES,
							cut: true,
						}),
					);
				}
			} else {
				const widthBytes = rasters[0].widthBytes;
				const totalHeight = rasters.reduce((sum, r) => sum + r.height, 0);
				const data = new Uint8Array(widthBytes * totalHeight);
				let offsetRows = 0;
				for (const raster of rasters) {
					data.set(raster.data, widthBytes * offsetRows);
					offsetRows += raster.height;
				}
				parts.push(
					buildRasterJob(
						{ widthBytes, height: totalHeight, data },
						{ init: true, feedLines: RECEIPT_FEED_LINES, cut: false },
					),
				);
			}
		} else {
			// .print-root đang display:none: với phiếu đơn (EOD, QR, bếp) phải tách .receipt
			// ra khỏi .print-root để chụp được (và padding lề áp đúng, không tràn mép phải).
			const fromHiddenRoot =
				copies.length === 1 &&
				el &&
				el.classList &&
				el.classList.contains('print-root');
			let targetEl = fromHiddenRoot ? copies[0] : el;
			let cloned = null;
			if (fromHiddenRoot) {
				cloned = cloneStandaloneReceipt(copies[0]);
				targetEl = cloned;
			}
			try {
				const raster = await captureRaster(targetEl);
				parts.push(
					buildRasterJob(raster, {
						init: true,
						feedLines: RECEIPT_FEED_LINES,
						cut: cutPaper,
					}),
				);
			} finally {
				if (cloned) cloned.remove();
			}
		}
		const bytes = parts.length === 1 ? parts[0] : concatBytes(parts);
		await ThermalPrinter.print({ ...target, data: bytesToBase64(bytes) });
	});
}

function escapeHtml(value) {
	return String(value || '')
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');
}

/** Print a small Vietnamese test slip to verify the K80 connection. */
export async function printTestPage(config) {
	const printer = normalizePrinterConfig(config);
	if (!printer) throw new Error('Chọn máy in trước khi in thử.');
	const host = document.createElement('div');
	host.setAttribute('aria-hidden', 'true');
	const receipt = document.createElement('div');
	receipt.className = 'receipt';
	receipt.innerHTML = `
<div class="r-head">
  <div class="r-brand">BẢO MINH LEGACY</div>
  <div class="r-title">PHIẾU IN THỬ K80</div>
</div>
<div class="r-meta">
  <div class="r-meta-row"><span>Máy in</span><strong>${escapeHtml(describePrinter(printer))}</strong></div>
  <div class="r-meta-row"><span>Thời gian</span><span>${escapeHtml(formatReceiptDateTime(new Date().toISOString()))}</span></div>
</div>
<div class="r-divider"></div>
<div class="r-row"><span>Trà Đào Cam Sả · size L</span><b>55.000đ</b></div>
<div class="r-row"><span>Americano · ít đá</span><b>52.800đ</b></div>
<div class="r-total"><span>TỔNG THỬ</span><strong>107.800đ</strong></div>
<div class="r-note">Nếu phiếu này rõ chữ tiếng Việt (ă â ê ô ơ ư đ), máy in K80 đã sẵn sàng.<br>Bảo Minh Legacy POS · 27.500đ</div>
`;
	host.appendChild(receipt);
	document.body.appendChild(host);
	try {
		await printElement(receipt, printer);
	} finally {
		host.remove();
	}
}
