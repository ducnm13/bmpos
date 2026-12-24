/**
 * In hóa đơn / báo cáo bằng hộp thoại trình duyệt (bản web).
 *
 * Chrome bỏ qua `@page { size: 80mm auto }` (không phải cú pháp hợp lệ), nên sẽ
 * lấy khổ giấy mặc định của máy in (thường 80 × 210 mm). Phiếu báo cáo cuối
 * ngày dài ~230 mm vì vậy bị ngắt trang đúng sau tiêu đề "Hủy đơn", hai dòng
 * "Số lượng hóa đơn hủy / Giá trị hủy" rơi sang trang 2 và bị bỏ sót.
 *
 * Trước khi mở hộp thoại in, đo chiều cao thực của từng liên (kèm lề in
 * 7mm/2mm/20mm) rồi chèn `@page { size: 80mm <cao>mm; margin: 0 }` để mỗi liên
 * gọn trong đúng một trang, không bị cắt cuối phiếu.
 */
const PRINT_PAGE_STYLE_ID = 'bm-print-page-size';
const RECEIPT_PRINT_PADDING = '7mm 2mm 20mm';
const PAGE_WIDTH_MM = 80;
const PAGE_MIN_HEIGHT_MM = 30;
const PAGE_MAX_HEIGHT_MM = 500;
const PAGE_SAFETY_MM = 1.5;
const CSS_PX_PER_MM = 96 / 25.4;

function collectReceipts(root) {
	if (!root) return [];
	if (root.classList && root.classList.contains('receipt')) return [root];
	return Array.from(root.querySelectorAll('.receipt'));
}

function removePrintPageStyle() {
	const style = document.getElementById(PRINT_PAGE_STYLE_ID);
	if (style) style.remove();
}

/** Đo chiều cao in thực tế và chèn khổ trang vừa đúng nội dung. */
export function prepareBrowserPrintPage() {
	if (typeof document === 'undefined') return null;
	removePrintPageStyle();
	const root = document.querySelector('.print-root');
	if (!root) return null;
	const receipts = collectReceipts(root);
	if (!receipts.length) return null;

	const previousRootStyle = root.getAttribute('style');
	const previousReceiptStyles = receipts.map(item => item.getAttribute('style'));

	// .print-root đang display:none trên màn hình: tạm dựng ngoài khung nhìn
	// với đúng khổ + padding của chế độ in để đo chiều cao thật.
	root.style.setProperty('display', 'block', 'important');
	root.style.setProperty('position', 'absolute', 'important');
	root.style.setProperty('left', '-10000px', 'important');
	root.style.setProperty('top', '0', 'important');
	root.style.setProperty('width', '72mm', 'important');
	root.style.setProperty('visibility', 'hidden', 'important');
	root.style.setProperty('pointer-events', 'none', 'important');
	for (const receipt of receipts) {
		receipt.style.setProperty('width', '72mm', 'important');
		receipt.style.setProperty('padding', RECEIPT_PRINT_PADDING, 'important');
	}

	let maxHeightPx = 0;
	try {
		for (const receipt of receipts) {
			const height = receipt.getBoundingClientRect().height;
			if (Number.isFinite(height) && height > maxHeightPx) {
				maxHeightPx = height;
			}
		}
	} finally {
		receipts.forEach((receipt, index) => {
			const saved = previousReceiptStyles[index];
			if (saved === null) receipt.removeAttribute('style');
			else receipt.setAttribute('style', saved);
		});
		if (previousRootStyle === null) root.removeAttribute('style');
		else root.setAttribute('style', previousRootStyle);
	}

	if (!maxHeightPx) return null;
	// Mỗi .receipt + .receipt bắt đầu trang mới (xem @media print) nên khổ trang
	// chỉ cần bằng liên cao nhất, cộng thêm 1.5mm chống làm tròn điểm ảnh.
	const heightMm = Math.min(
		PAGE_MAX_HEIGHT_MM,
		Math.max(
			PAGE_MIN_HEIGHT_MM,
			Math.ceil(maxHeightPx / CSS_PX_PER_MM + PAGE_SAFETY_MM),
		),
	);
	const style = document.createElement('style');
	style.id = PRINT_PAGE_STYLE_ID;
	style.textContent = `@page { size: ${PAGE_WIDTH_MM}mm ${heightMm}mm; margin: 0; }`;
	document.head.appendChild(style);
	return { heightMm };
}

/** Gọi hộp thoại in của trình duyệt với khổ trang vừa đúng phiếu hiện tại. */
export function printInBrowser() {
	try {
		prepareBrowserPrintPage();
	} catch (_error) {
		/* giữ khổ trang dự phòng trong CSS */
	}
	const cleanup = () => {
		window.removeEventListener('afterprint', cleanup);
		removePrintPageStyle();
	};
	window.addEventListener('afterprint', cleanup, { once: true });
	try {
		window.print();
	} catch (_error) {
		cleanup();
	}
}
