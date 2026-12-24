import {
	formatNumber,
	formatReceiptDateTime,
	formatVnd,
	paymentLabel,
} from './format.js';
import { normalizeReceiptTemplate } from './receiptTemplate.js';

const MAX_HTML_LENGTH = 30000;

export const CUSTOM_TEMPLATE_TOKEN_GROUPS = [
	{
		label: 'Cửa hàng',
		tokens: ['shopName', 'shopAddress', 'shopPhone'],
	},
	{
		label: 'Hóa đơn',
		tokens: [
			'copyLabel',
			'title',
			'code',
			'kiotvietCode',
			'tableName',
			'time',
			'printTime',
			'cashier',
			'paymentMethod',
		],
	},
	{
		label: 'Món / thanh toán',
		tokens: [
			'itemsTable',
			'itemsList',
			'itemsCount',
			'goodsTotal',
			'customerDiscount',
			'promoCode',
			'promoDiscount',
			'total',
			'cashReceived',
			'changeDue',
			'partnerShare',
			'baseAfterDiscount',
		],
	},
	{
		label: 'QR trong hóa đơn',
		tokens: ['shopQr', 'shopQrOnly'],
	},
	{
		label: 'Lời nhắn',
		tokens: [
			'customerNote',
			'customerThanks',
			'shopSubtitle',
			'shopNote',
			'kitchenNote',
			'note',
			'footer',
		],
	},
];

export const CUSTOM_TEMPLATE_TOKENS = CUSTOM_TEMPLATE_TOKEN_GROUPS.reduce(
	(list, group) => [
			...list,
			...group.tokens.map(key => ({ key, group: group.label })),
		],
	[],
);

export const CUSTOM_TEMPLATE_TOKEN_LABELS = {
	shopName: 'Tên quán',
	shopAddress: 'Địa chỉ quán',
	shopPhone: 'Hotline',
	copyLabel: 'Nhãn liên in',
	title: 'Tiêu đề bill',
	code: 'Mã hóa đơn',
	kiotvietCode: 'Mã KiotViet',
	tableName: 'Bàn / thẻ',
	time: 'Thời gian',
	printTime: 'Giờ in',
	cashier: 'Thu ngân',
	paymentMethod: 'Hình thức TT',
	itemsTable: 'Bảng món chi tiết',
	itemsList: 'Danh sách món gọn',
	itemsCount: 'Tổng số lượng món',
	goodsTotal: 'Tổng tiền hàng',
	customerDiscount: 'Chiết khấu tay',
	promoCode: 'Mã khuyến mãi',
	promoDiscount: 'Giảm giá KM',
	total: 'Tổng cộng',
	cashReceived: 'Tiền khách đưa',
	changeDue: 'Tiền thối',
	partnerShare: 'Chia đối tác',
	baseAfterDiscount: 'Doanh thu gốc quán',
	customerNote: 'Ghi chú cuối bill',
	customerThanks: 'Lời cảm ơn',
	shopSubtitle: 'Dòng phụ liên quầy',
	shopNote: 'Ghi chú nội bộ',
	kitchenNote: 'Ghi chú cho bếp',
	note: 'Ghi chú đơn',
	footer: 'Chân trang + giờ in',
	shopQr: 'Khối QR Shopee (ảnh + chữ)',
	shopQrOnly: 'Chỉ ảnh QR',
};

function tokenChip(key) {
	const label = CUSTOM_TEMPLATE_TOKEN_LABELS[key] || key;
	return `<span class="tpl-token" contenteditable="false" data-token="${key}">${label}</span>`;
}

export const CUSTOM_TEMPLATE_SAMPLES = [
	{
		key: 'legacy',
		label: 'Mẫu Bảo Minh Legacy (đầy đủ)',
		html: `
<div style="text-align:center">
  <div style="font-size:20px;font-weight:700;letter-spacing:.5px">${tokenChip('shopName')}</div>
  <div style="font-size:10px;margin-top:3px">ĐC: ${tokenChip('shopAddress')}</div>
  <div style="font-size:10px">ĐT: ${tokenChip('shopPhone')}</div>
</div>
<div style="margin:8px 0 6px;padding:6px 0;border-top:1px dashed #111;border-bottom:1px dashed #111;text-align:center">
  <div style="font-size:17px;font-weight:700;letter-spacing:.5px">${tokenChip('title')}</div>
  <div style="font-size:10px;margin-top:2px">${tokenChip('copyLabel')}</div>
</div>
<table style="width:100%;border-collapse:collapse;font-size:11px">
  <tbody>
    <tr><td style="padding:1px 0">Số HĐ: <b>${tokenChip('code')}</b></td><td style="text-align:right;padding:1px 0">Bàn / thẻ: <b>${tokenChip('tableName')}</b></td></tr>
    <tr><td style="padding:1px 0">Thời gian: ${tokenChip('time')}</td><td style="text-align:right;padding:1px 0">Thu ngân: ${tokenChip('cashier')}</td></tr>
    <tr><td style="padding:1px 0" colspan="2">Hình thức: ${tokenChip('paymentMethod')} · Mã KiotViet: ${tokenChip('kiotvietCode')}</td></tr>
  </tbody>
</table>
<div style="margin-top:6px">${tokenChip('itemsTable')}</div>
<table style="width:100%;border-collapse:collapse;font-size:11.5px;margin-top:6px">
  <tbody>
    <tr><td style="padding:2px 0">Tổng tiền hàng (${tokenChip('itemsCount')})</td><td style="text-align:right;padding:2px 0"><b>${tokenChip('goodsTotal')}</b></td></tr>
    <tr><td style="padding:2px 0">Chiết khấu tay</td><td style="text-align:right;padding:2px 0"><b>${tokenChip('customerDiscount')}</b></td></tr>
    <tr><td style="padding:2px 0">Khuyến mãi (${tokenChip('promoCode')})</td><td style="text-align:right;padding:2px 0"><b>${tokenChip('promoDiscount')}</b></td></tr>
    <tr><td style="padding:6px 0 2px;border-top:1px solid #111;font-size:15px;font-weight:700">TỔNG CỘNG</td><td style="text-align:right;padding:6px 0 2px;border-top:1px solid #111;font-size:15px;font-weight:700">${tokenChip('total')}</td></tr>
    <tr><td style="padding:2px 0">Khách đưa / Tiền thối</td><td style="text-align:right;padding:2px 0">${tokenChip('cashReceived')} / ${tokenChip('changeDue')}</td></tr>
  </tbody>
</table>
<div style="text-align:center;font-size:11px;font-weight:700;margin-top:9px">${tokenChip('customerThanks')}</div>
<div style="text-align:center;font-size:9.5px;color:#333;margin-top:4px">${tokenChip('customerNote')}</div>
${tokenChip('shopQr')}
<div style="text-align:center;font-size:8.5px;color:#555;border-top:1px dashed #bbb;margin-top:7px;padding-top:5px">${tokenChip('footer')}</div>
`.trim(),
	},
	{
		key: 'ticket',
		label: 'Mẫu Phiếu tính tiền',
		html: `
<div style="text-align:center;font-size:19px;font-weight:700;letter-spacing:.5px">${tokenChip('shopName')}</div>
<div style="text-align:center;font-size:9.5px;margin-top:2px">${tokenChip('shopAddress')} · ĐT: ${tokenChip('shopPhone')}</div>
<div style="text-align:center;font-size:18px;font-weight:700;margin:10px 0 2px;letter-spacing:.5px">${tokenChip('title')}</div>
<div style="text-align:center;font-size:10px;margin-bottom:8px">${tokenChip('copyLabel')} · ${tokenChip('paymentMethod')}</div>
<table style="width:100%;border-collapse:collapse;font-size:11px;border-top:1px dashed #111;border-bottom:1px dashed #111">
  <tbody>
    <tr><td style="padding:4px 0">Mã đơn: <b>${tokenChip('code')}</b></td><td style="padding:4px 0;text-align:right">Bàn / thẻ: <b>${tokenChip('tableName')}</b></td></tr>
    <tr><td style="padding:0 0 4px">Giờ in: ${tokenChip('time')}</td><td style="padding:0 0 4px;text-align:right">Thu ngân: ${tokenChip('cashier')}</td></tr>
  </tbody>
</table>
<div style="margin-top:8px">${tokenChip('itemsList')}</div>
<table style="width:100%;border-collapse:collapse;font-size:11.5px;margin-top:8px">
  <tbody>
    <tr><td style="padding:2px 0">Tạm tính</td><td style="text-align:right;padding:2px 0">${tokenChip('goodsTotal')}</td></tr>
    <tr><td style="padding:2px 0">Giảm giá tay</td><td style="text-align:right;padding:2px 0">-${tokenChip('customerDiscount')}</td></tr>
    <tr><td style="padding:2px 0">Khuyến mãi (${tokenChip('promoCode')})</td><td style="text-align:right;padding:2px 0">-${tokenChip('promoDiscount')}</td></tr>
    <tr><td style="padding:7px 0 3px;border-top:2px solid #111;font-size:16px;font-weight:700">TỔNG CỘNG</td><td style="text-align:right;padding:7px 0 3px;border-top:2px solid #111;font-size:16px;font-weight:700">${tokenChip('total')}</td></tr>
  </tbody>
</table>
<div style="text-align:center;font-size:11px;margin-top:10px;font-weight:700">${tokenChip('customerThanks')}</div>
<div style="text-align:center;font-size:9.5px;margin-top:4px;color:#333">${tokenChip('customerNote')}</div>
${tokenChip('shopQr')}
<div style="text-align:center;font-size:8.5px;margin-top:8px;color:#555">${tokenChip('footer')}</div>
`.trim(),
	},
	{
		key: 'compact',
		label: 'Mẫu gọn K80',
		html: `
<div style="text-align:center;font-size:18px;font-weight:700">${tokenChip('shopName')}</div>
<div style="text-align:center;font-size:15px;font-weight:700;margin:4px 0">${tokenChip('title')}</div>
<div style="font-size:10.5px">Số HĐ: <b>${tokenChip('code')}</b> · Bàn: <b>${tokenChip('tableName')}</b></div>
<div style="font-size:10.5px">${tokenChip('time')} · ${tokenChip('cashier')} · ${tokenChip('paymentMethod')}</div>
<div style="border-top:1px dashed #111;margin:6px 0 2px"></div>
<div>${tokenChip('itemsList')}</div>
<div style="border-top:1px dashed #111;margin:4px 0 6px"></div>
<div style="font-size:14px;font-weight:700">TỔNG CỘNG: ${tokenChip('total')}</div>
<div style="font-size:9.5px;margin-top:3px">${tokenChip('customerNote')}</div>
<div style="text-align:center;font-size:10px;font-weight:700;margin-top:8px">${tokenChip('customerThanks')}</div>
${tokenChip('shopQr')}
`.trim(),
	},
];

/**
 * Editable HTML version of the default (standard) K80 receipt for one copy.
 * Used as the starting content in the WYSIWYG/Source editor when a copy has no
 * custom template yet, so the default bill can be edited directly in the UI.
 */
export function getDefaultCustomTemplateHtml(copy = 'customer', template = {}) {
	const tpl = normalizeReceiptTemplate(template);
	if (copy === 'kitchen') {
		return `
<div style="text-align:center;font-size:18px;font-weight:700;letter-spacing:.5px">${tokenChip('shopName')}</div>
<div style="text-align:center;font-size:16px;font-weight:700;margin:6px 0 2px">${tokenChip('title')}</div>
<div style="text-align:center;font-size:10px;margin-bottom:6px">${tokenChip('copyLabel')}</div>
<table style="width:100%;border-collapse:collapse;font-size:11px;border-top:1px dashed #111;border-bottom:1px dashed #111">
  <tbody>
    <tr><td style="padding:3px 0">Số đơn: <b>${tokenChip('code')}</b></td><td style="padding:3px 0;text-align:right">Bàn / thẻ: <b>${tokenChip('tableName')}</b></td></tr>
    <tr><td style="padding:0 0 3px">Thời gian: ${tokenChip('time')}</td><td style="padding:0 0 3px;text-align:right">Thu ngân: ${tokenChip('cashier')}</td></tr>
  </tbody>
</table>
<div style="margin-top:6px;font-size:12px">${tokenChip('itemsList')}</div>
<div style="margin-top:6px;font-size:10px;color:#333">${tokenChip('kitchenNote')}</div>
<div style="text-align:center;font-size:9px;color:#555;margin-top:8px;border-top:1px dashed #bbb;padding-top:4px">${tokenChip('footer')}</div>
`.trim();
	}
	if (copy === 'shop') {
		return `
<div style="text-align:center">
  <div style="font-size:20px;font-weight:700;letter-spacing:.5px">${tokenChip('shopName')}</div>
  <div style="font-size:10px;margin-top:3px">ĐC: ${tokenChip('shopAddress')}</div>
  <div style="font-size:10px">ĐT: ${tokenChip('shopPhone')}</div>
</div>
<div style="margin:8px 0 6px;padding:6px 0;border-top:1px dashed #111;border-bottom:1px dashed #111;text-align:center">
  <div style="font-size:17px;font-weight:700;letter-spacing:.5px">${tokenChip('title')}</div>
  <div style="font-size:10px;margin-top:2px">${tokenChip('copyLabel')} · ${tokenChip('shopSubtitle')}</div>
</div>
<table style="width:100%;border-collapse:collapse;font-size:11px">
  <tbody>
    <tr><td style="padding:1px 0">Số HĐ: <b>${tokenChip('code')}</b></td><td style="text-align:right;padding:1px 0">Bàn / thẻ: <b>${tokenChip('tableName')}</b></td></tr>
    <tr><td style="padding:1px 0">Thời gian: ${tokenChip('time')}</td><td style="text-align:right;padding:1px 0">Thu ngân: ${tokenChip('cashier')}</td></tr>
    <tr><td style="padding:1px 0" colspan="2">Hình thức: ${tokenChip('paymentMethod')} · Mã KiotViet: ${tokenChip('kiotvietCode')}</td></tr>
  </tbody>
</table>
<div style="margin-top:6px">${tokenChip('itemsTable')}</div>
<table style="width:100%;border-collapse:collapse;font-size:11.5px;margin-top:6px">
  <tbody>
    <tr><td style="padding:2px 0">Tổng tiền hàng (${tokenChip('itemsCount')})</td><td style="text-align:right;padding:2px 0"><b>${tokenChip('goodsTotal')}</b></td></tr>
    <tr><td style="padding:2px 0">Khuyến mãi (${tokenChip('promoCode')})</td><td style="text-align:right;padding:2px 0"><b>-${tokenChip('promoDiscount')}</b></td></tr>
    <tr><td style="padding:6px 0 2px;border-top:1px solid #111;font-size:15px;font-weight:700">KHÁCH THANH TOÁN</td><td style="text-align:right;padding:6px 0 2px;border-top:1px solid #111;font-size:15px;font-weight:700">${tokenChip('total')}</td></tr>
    <tr><td style="padding:2px 0">Phí đối tác</td><td style="text-align:right;padding:2px 0"><b>${tokenChip('partnerShare')}</b></td></tr>
    <tr><td style="padding:2px 0">Doanh thu gốc quán</td><td style="text-align:right;padding:2px 0">${tokenChip('baseAfterDiscount')}</td></tr>
  </tbody>
</table>
<div style="font-size:9.5px;color:#333;margin-top:6px">${tokenChip('shopNote')}</div>
${tokenChip('shopQr')}
<div style="text-align:center;font-size:8.5px;color:#555;border-top:1px dashed #bbb;margin-top:7px;padding-top:5px">${tokenChip('footer')}</div>
`.trim();
	}
	return `
<div style="text-align:center">
  <div style="font-size:20px;font-weight:700;letter-spacing:.5px">${tokenChip('shopName')}</div>
  <div style="font-size:10px;margin-top:3px">ĐC: ${tokenChip('shopAddress')}</div>
  <div style="font-size:10px">ĐT: ${tokenChip('shopPhone')}</div>
</div>
<div style="margin:8px 0 6px;padding:6px 0;border-top:1px dashed #111;border-bottom:1px dashed #111;text-align:center">
  <div style="font-size:17px;font-weight:700;letter-spacing:.5px">${tokenChip('title')}</div>
  <div style="font-size:10px;margin-top:2px">${tokenChip('copyLabel')}</div>
</div>
<table style="width:100%;border-collapse:collapse;font-size:11px">
  <tbody>
    <tr><td style="padding:1px 0">Số HĐ: <b>${tokenChip('code')}</b></td><td style="text-align:right;padding:1px 0">Bàn / thẻ: <b>${tokenChip('tableName')}</b></td></tr>
    <tr><td style="padding:1px 0">Thời gian: ${tokenChip('time')}</td><td style="text-align:right;padding:1px 0">Thu ngân: ${tokenChip('cashier')}</td></tr>
    <tr><td style="padding:1px 0" colspan="2">Hình thức: ${tokenChip('paymentMethod')} · Mã KiotViet: ${tokenChip('kiotvietCode')}</td></tr>
  </tbody>
</table>
<div style="margin-top:6px">${tokenChip('itemsTable')}</div>
<table style="width:100%;border-collapse:collapse;font-size:11.5px;margin-top:6px">
  <tbody>
    <tr><td style="padding:2px 0">Tổng tiền hàng (${tokenChip('itemsCount')})</td><td style="text-align:right;padding:2px 0"><b>${tokenChip('goodsTotal')}</b></td></tr>
    <tr><td style="padding:2px 0">Chiết khấu tay</td><td style="text-align:right;padding:2px 0"><b>${tokenChip('customerDiscount')}</b></td></tr>
    <tr><td style="padding:2px 0">Khuyến mãi (${tokenChip('promoCode')})</td><td style="text-align:right;padding:2px 0"><b>${tokenChip('promoDiscount')}</b></td></tr>
    <tr><td style="padding:6px 0 2px;border-top:1px solid #111;font-size:15px;font-weight:700">TỔNG CỘNG</td><td style="text-align:right;padding:6px 0 2px;border-top:1px solid #111;font-size:15px;font-weight:700">${tokenChip('total')}</td></tr>
    <tr><td style="padding:2px 0">Khách đưa / Tiền thối</td><td style="text-align:right;padding:2px 0">${tokenChip('cashReceived')} / ${tokenChip('changeDue')}</td></tr>
  </tbody>
</table>
<div style="text-align:center;font-size:11px;font-weight:700;margin-top:9px">${tokenChip('customerThanks')}</div>
<div style="text-align:center;font-size:9.5px;color:#333;margin-top:4px">${tokenChip('customerNote')}</div>
${tokenChip('shopQr')}
<div style="text-align:center;font-size:8.5px;color:#555;border-top:1px dashed #bbb;margin-top:7px;padding-top:5px">${tokenChip('footer')}</div>
`.trim();
}

const DISALLOWED_TAGS = new Set([
	'SCRIPT',
	'STYLE',
	'IFRAME',
	'FRAME',
	'FRAMESET',
	'OBJECT',
	'EMBED',
	'LINK',
	'META',
	'BASE',
	'FORM',
	'INPUT',
	'BUTTON',
	'TEXTAREA',
	'SELECT',
	'OPTION',
	'VIDEO',
	'AUDIO',
	'SOURCE',
	'TRACK',
	'CANVAS',
	'SVG',
	'MATH',
	'LINK',
	'TITLE',
	'HEAD',
]);

const ALLOWED_TAGS = new Set([
	'DIV',
	'P',
	'SPAN',
	'BR',
	'HR',
	'STRONG',
	'B',
	'EM',
	'I',
	'U',
	'S',
	'STRIKE',
	'SUB',
	'SUP',
	'FONT',
	'UL',
	'OL',
	'LI',
	'TABLE',
	'THEAD',
	'TBODY',
	'TFOOT',
	'TR',
	'TD',
	'TH',
	'H1',
	'H2',
	'H3',
	'H4',
	'H5',
	'H6',
	'BLOCKQUOTE',
	'PRE',
	'CODE',
	'SMALL',
	'BIG',
	'CENTER',
	'IMG',
]);

const ALLOWED_ATTRS = new Set([
	'style',
	'align',
	'colspan',
	'rowspan',
	'width',
	'height',
	'valign',
	'color',
	'size',
	'face',
	'data-token',
	'class',
	'src',
	'alt',
]);

const ALLOWED_STYLE_PROPS = new Set([
	'color',
	'background-color',
	'font-size',
	'font-family',
	'font-weight',
	'font-style',
	'text-decoration',
	'text-align',
	'line-height',
	'letter-spacing',
	'margin',
	'margin-top',
	'margin-bottom',
	'margin-left',
	'margin-right',
	'padding',
	'padding-top',
	'padding-bottom',
	'padding-left',
	'padding-right',
	'border',
	'border-top',
	'border-bottom',
	'border-left',
	'border-right',
	'border-radius',
	'border-collapse',
	'border-spacing',
	'width',
	'max-width',
	'height',
	'vertical-align',
	'white-space',
	'text-transform',
	'list-style-type',
]);

function cleanStyleValue(styleText) {
	const kept = [];
	for (const part of String(styleText || '').split(';')) {
		const idx = part.indexOf(':');
		if (idx <= 0) continue;
		const prop = part.slice(0, idx).trim().toLowerCase();
		const value = part.slice(idx + 1).trim();
		if (!value || !ALLOWED_STYLE_PROPS.has(prop)) continue;
		if (/url\s*\(|expression\s*\(|javascript:|@import|behavior\s*:|position\s*:/i.test(value)) {
			continue;
		}
		kept.push(`${prop}: ${value}`);
	}
	return kept.join('; ');
}

/** Whitelist-based sanitizer for admin-authored receipt HTML (keeps token chips). */
export function sanitizeCustomTemplateHtml(html) {
	const raw = String(html == null ? '' : html).slice(0, MAX_HTML_LENGTH);
	if (!raw.trim() || typeof DOMParser === 'undefined') return '';
	let doc;
	try {
		doc = new DOMParser().parseFromString(
			`<div id="tpl-sanitize-root">${raw}</div>`,
			'text/html',
		);
	} catch (_error) {
		return '';
	}
	const root = doc.getElementById('tpl-sanitize-root');
	if (!root) return '';

	const cleanElement = element => {
		const tag = element.tagName.toUpperCase();
		for (const attr of Array.from(element.attributes)) {
			const name = attr.name.toLowerCase();
			const value = attr.value;
			if (name === 'contenteditable' || name.startsWith('on')) {
				element.removeAttribute(attr.name);
				continue;
			}
			if (!ALLOWED_ATTRS.has(name)) {
				element.removeAttribute(attr.name);
				continue;
			}
			if (name === 'class') {
				if (element.classList.contains('tpl-token')) {
					element.setAttribute('class', 'tpl-token');
				} else {
					element.removeAttribute('class');
				}
				continue;
			}
			if (name === 'style') {
				const cleaned = cleanStyleValue(value);
				if (cleaned) element.setAttribute('style', cleaned);
				else element.removeAttribute('style');
				continue;
			}
			if (name === 'data-token') continue;
			if (name === 'src') {
				const okSrc =
					/^data:image\/(png|jpe?g|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(value) ||
					(/^\/[A-Za-z0-9_./-]+(?:\?[^"'<>]*)?$/i.test(value) && !value.includes('..'));
				if (!okSrc) element.removeAttribute(attr.name);
				continue;
			}
			if (/javascript:|expression\s*\(|url\s*\(/i.test(value)) {
				element.removeAttribute(attr.name);
			}
		}
		if (tag === 'SPAN' && !element.classList.contains('tpl-token')) {
			element.removeAttribute('data-token');
		}
		if (tag === 'IMG' && !element.getAttribute('src')) {
			element.remove();
		}
	};

	const cleanNode = node => {
		if (node.nodeType === 3) return; // text
		if (node.nodeType !== 1) {
			node.remove();
			return;
		}
		const tag = node.tagName.toUpperCase();
		if (DISALLOWED_TAGS.has(tag)) {
			node.remove();
			return;
		}
		if (!ALLOWED_TAGS.has(tag)) {
			const parent = node.parentNode;
			const children = Array.from(node.childNodes);
			for (const child of children) parent.insertBefore(child, node);
			node.remove();
			for (const child of children) cleanNode(child);
			return;
		}
		cleanElement(node);
		for (const child of Array.from(node.childNodes)) cleanNode(child);
	};

	for (const child of Array.from(root.childNodes)) cleanNode(child);
	return root.innerHTML;
}

const FORMAT_VOID_TAGS = new Set([
	'AREA',
	'BASE',
	'BR',
	'COL',
	'EMBED',
	'HR',
	'IMG',
	'INPUT',
	'LINK',
	'META',
	'PARAM',
	'SOURCE',
	'TRACK',
	'WBR',
]);

const FORMAT_INLINE_TAGS = new Set([
	'SPAN',
	'STRONG',
	'B',
	'EM',
	'I',
	'U',
	'S',
	'STRIKE',
	'SUB',
	'SUP',
	'FONT',
	'SMALL',
	'BIG',
	'CODE',
	'A',
]);

function formatAttributes(element) {
	return Array.from(element.attributes)
		.map(attr => ` ${attr.name}="${escapeHtml(attr.value)}"`)
		.join('');
}

function formatInlineNode(node) {
	if (node.nodeType === 3) return escapeHtml(node.nodeValue || '');
	if (node.nodeType !== 1) return '';
	const element = node;
	const tag = element.tagName.toLowerCase();
	if (element.classList && element.classList.contains('tpl-token')) {
		const key = element.getAttribute('data-token') || '';
		const label = element.textContent || key;
		return `<span class="tpl-token" contenteditable="false" data-token="${escapeHtml(key)}">${escapeHtml(label)}</span>`;
	}
	const attrs = formatAttributes(element);
	if (FORMAT_VOID_TAGS.has(element.tagName.toUpperCase())) {
		return `<${tag}${attrs}>`;
	}
	const inner = Array.from(element.childNodes)
		.map(formatInlineNode)
		.join('');
	return `<${tag}${attrs}>${inner}</${tag}>`;
}

function formatBlockNode(node, level) {
	const pad = '  '.repeat(level);
	if (node.nodeType === 3) {
		const text = String(node.nodeValue || '')
			.replace(/\s+/g, ' ')
			.trim();
		return text ? pad + escapeHtml(text) : '';
	}
	if (node.nodeType !== 1) return '';
	const element = node;
	if (element.classList && element.classList.contains('tpl-token')) {
		return pad + formatInlineNode(element);
	}
	const tagName = element.tagName.toUpperCase();
	const tag = tagName.toLowerCase();
	const attrs = formatAttributes(element);
	if (FORMAT_VOID_TAGS.has(tagName)) return pad + `<${tag}${attrs}>`;
	const meaningful = Array.from(element.childNodes).filter(
		child =>
			child.nodeType === 1 ||
			(child.nodeType === 3 && String(child.nodeValue || '').trim() !== ''),
	);
	if (!meaningful.length) return pad + `<${tag}${attrs}></${tag}>`;
	const inlineOnly = meaningful.every(
		child =>
			child.nodeType === 3 ||
			FORMAT_INLINE_TAGS.has(child.tagName.toUpperCase()),
	);
	if (inlineOnly) {
		const inner = meaningful
			.map(child =>
				child.nodeType === 3
					? escapeHtml(String(child.nodeValue || '').replace(/\s+/g, ' '))
					: formatInlineNode(child),
			)
			.join('')
			.trim();
		return pad + `<${tag}${attrs}>${inner}</${tag}>`;
	}
	const lines = [`${pad}<${tag}${attrs}>`];
	for (const child of meaningful) {
		if (child.nodeType === 1) {
			const formatted = formatBlockNode(child, level + 1);
			if (formatted) lines.push(formatted);
		} else if (child.nodeType === 3) {
			const text = String(child.nodeValue || '')
				.replace(/\s+/g, ' ')
				.trim();
			if (text) lines.push(`${pad}  ${escapeHtml(text)}`);
		}
	}
	lines.push(`${pad}</${tag}>`);
	return lines.join('\n');
}

/** Pretty-print custom receipt HTML (2-space indentation, one block tag per line) for the Source editor. */
export function formatCustomTemplateHtml(html) {
	const raw = String(html == null ? '' : html).trim();
	if (!raw) return '';
	if (typeof DOMParser === 'undefined') {
		return raw.replace(/>\s*</g, '>\n<');
	}
	let doc;
	try {
		doc = new DOMParser().parseFromString(
			`<div id="tpl-format-root">${raw}</div>`,
			'text/html',
		);
	} catch (_error) {
		return raw;
	}
	const root = doc.getElementById('tpl-format-root');
	if (!root) return raw;
	return Array.from(root.childNodes)
		.map(node => formatBlockNode(node, 0))
		.filter(Boolean)
		.join('\n')
		.trim();
}

function escapeHtml(value) {
	return String(value == null ? '' : value)
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');
}

function copyLabelFor(copy) {
	if (copy === 'kitchen') return 'LIÊN 3 · PHIẾU BẾP';
	if (copy === 'shop') return 'LIÊN 2 · LƯU QUẦY';
	return 'LIÊN 1 · GIAO KHÁCH';
}

function buildKitchenItemsTableHtml(invoice, tpl) {
	const items = Array.isArray(invoice.items) ? invoice.items : [];
	if (!items.length) {
		return '<div class="r-row"><span>Chưa có món</span><span></span></div>';
	}
	const rows = [];
	for (const item of items) {
		const qty = Math.max(1, Number(item.quantity) || 1);
		const note =
			tpl.showItemNote && item.note
				? `<span class="r-item-note"> · Ghi chú: ${escapeHtml(item.note)}</span>`
				: '';
		rows.push(
			`<tr>` +
				`<td class="r-item-name"><strong>${escapeHtml(item.name)}${
					item.variantLabel ? ` · ${escapeHtml(item.variantLabel)}` : ''
				}</strong>${note}</td>` +
				`<td class="r-c"><strong>×${qty}</strong></td>` +
				`</tr>`,
		);
		const toppings =
			tpl.showToppings && Array.isArray(item.toppings) ? item.toppings : [];
		for (const topping of toppings) {
			const toppingQty = Math.max(1, Number(topping.quantity) || 1);
			rows.push(
				`<tr class="r-topping-row"><td class="r-item-name r-topping-name">+ ${escapeHtml(topping.name)}${
					toppingQty > 1 ? ` ×${toppingQty}` : ''
				}</td><td class="r-c"></td></tr>`,
			);
		}
	}
	return (
		`<table class="r-items"><thead><tr>` +
		`<th class="r-item-name">Tên món</th><th class="r-c">SL</th>` +
		`</tr></thead><tbody>${rows.join('')}</tbody></table>`
	);
}

function buildItemsTableHtml(invoice, tpl, copy = 'customer') {
	if (copy === 'kitchen') return buildKitchenItemsTableHtml(invoice, tpl);
	const items = Array.isArray(invoice.items) ? invoice.items : [];
	if (!items.length) {
		return '<div class="r-row"><span>Chưa có món</span><span></span></div>';
	}
	const rows = [];
	for (let index = 0; index < items.length; index++) {
		const item = items[index];
		const mainCustomer =
			item.mainCustomer != null ? item.mainCustomer : item.unitCustomer || 0;
		const qty = Math.max(1, Number(item.quantity) || 1);
		rows.push(
			`<tr>` +
				`<td class="r-item-name">${escapeHtml(item.name)}${
					item.variantLabel
						? `<span class="r-variant"> · ${escapeHtml(item.variantLabel)}</span>`
						: ''
				}${
					tpl.showUnit && item.unit
						? `<span class="r-unit"> (${escapeHtml(item.unit)})</span>`
						: ''
				}${
					tpl.showItemNote && item.note
						? `<span class="r-item-note"> · ${escapeHtml(item.note)}</span>`
						: ''
				}</td>` +
				`<td class="r-c">${qty}</td>` +
				`<td class="r-r">${formatNumber(mainCustomer)}</td>` +
				`<td class="r-r">${formatNumber(mainCustomer * qty)}</td>` +
				`</tr>`,
		);
		const toppings =
			tpl.showToppings && Array.isArray(item.toppings) ? item.toppings : [];
		for (const topping of toppings) {
			const toppingQty = Math.max(1, Number(topping.quantity) || 1);
			const toppingPrice = Number(topping.customerPrice) || 0;
			rows.push(
				`<tr class="r-topping-row">` +
					`<td class="r-item-name r-topping-name">↳ ${escapeHtml(topping.name)}</td>` +
					`<td class="r-c">${qty * toppingQty}</td>` +
					`<td class="r-r">${formatNumber(toppingPrice)}</td>` +
					`<td class="r-r">${formatNumber(toppingPrice * qty * toppingQty)}</td>` +
					`</tr>`,
			);
		}
	}
	return (
		`<table class="r-items"><thead><tr>` +
		`<th class="r-item-name">Tên món</th><th class="r-c">SL</th>` +
		`<th class="r-r">Đ.Giá</th><th class="r-r">T.Tiền</th>` +
		`</tr></thead><tbody>${rows.join('')}</tbody></table>`
	);
}

function buildItemsListHtml(invoice, tpl, copy = 'customer') {
	const items = Array.isArray(invoice.items) ? invoice.items : [];
	if (!items.length) {
		return '<div class="r-row"><span>Chưa có món</span><span></span></div>';
	}
	const lines = [];
	for (const item of items) {
		const qty = Math.max(1, Number(item.quantity) || 1);
		const mainCustomer =
			item.mainCustomer != null ? item.mainCustomer : item.unitCustomer || 0;
		const subParts = [];
		if (item.variantLabel) subParts.push(item.variantLabel);
		if (copy !== 'kitchen' && tpl.showUnit && item.unit) subParts.push(item.unit);
		if (tpl.showItemNote && item.note) subParts.push(item.note);
		const sub = subParts.length
			? `<div style="font-size:9px;color:#444">${escapeHtml(copy === 'kitchen' ? `Ghi chú: ${subParts.join(' · ')}` : subParts.join(' · '))}</div>`
			: '';
		const toppings =
			tpl.showToppings && Array.isArray(item.toppings) ? item.toppings : [];
		const toppingLines = toppings
			.map(
				topping =>
					`<div style="font-size:9px;color:#444">+ ${escapeHtml(topping.name)} ×${Math.max(1, Number(topping.quantity) || 1)}</div>`,
			)
			.join('');
		if (copy === 'kitchen') {
			lines.push(
				`<div style="padding:2px 0"><div class="r-row" style="padding:0"><span><b>${escapeHtml(item.name)}</b> ×${qty}</span></div>${sub}${toppingLines}</div>`,
			);
		} else {
			lines.push(
				`<div style="padding:2px 0"><div class="r-row" style="padding:0"><span><b>${escapeHtml(item.name)}</b> ×${qty}</span><b>${formatVnd(mainCustomer * qty)}</b></div>${sub}${toppingLines}</div>`,
			);
		}
	}
	return `<div class="tpl-items-list">${lines.join('')}</div>`;
}

function buildShopQrBlockHtml(tpl, imageOnly = false) {
	if (!tpl || !tpl.showShopQr || !tpl.shopQrImage) return '';
	const src = escapeHtml(tpl.shopQrImage);
	if (imageOnly) {
		return `<div class="r-shop-qr"><img class="r-shop-qr-img" src="${src}" alt="QR Shopee Bảo Minh" /></div>`;
	}
	const parts = ['<div class="r-shop-qr">'];
	if (tpl.shopQrTitle) {
		parts.push(`<div class="r-shop-qr-title">${escapeHtml(tpl.shopQrTitle)}</div>`);
	}
	if (tpl.shopQrSubtitle) {
		parts.push(`<div class="r-shop-qr-sub">${escapeHtml(tpl.shopQrSubtitle)}</div>`);
	}
	parts.push(
		`<img class="r-shop-qr-img" src="${src}" alt="QR Shopee Bảo Minh" />`,
	);
	if (tpl.shopQrCaption1) {
		parts.push(`<div class="r-shop-qr-cap">${escapeHtml(tpl.shopQrCaption1)}</div>`);
	}
	if (tpl.shopQrCaption2) {
		parts.push(
			`<div class="r-shop-qr-cap r-shop-qr-cap-sub">${escapeHtml(tpl.shopQrCaption2)}</div>`,
		);
	}
	parts.push('</div>');
	return parts.join('');
}

function buildTokenValues(template, invoice, copy) {
	const tpl = normalizeReceiptTemplate(template);
	const shop = invoice.shopSnapshot || {};
	const isCustomer = copy === 'customer';
	const isKitchen = copy === 'kitchen';
	const printTime = formatReceiptDateTime(new Date().toISOString());
	const items = Array.isArray(invoice.items) ? invoice.items : [];
	const totalQuantity = items.reduce(
		(sum, item) => sum + (Number(item.quantity) || 0),
		0,
	);
	const kiotvietCode =
		invoice.kiotvietCode && invoice.kiotvietCode !== invoice.code
			? invoice.kiotvietCode
			: '';
	return {
		shopName: shop.name || invoice.shopName || 'BẢO MINH LEGACY',
		shopAddress: shop.address || invoice.shopAddress || '',
		shopPhone: shop.phone || invoice.shopPhone || '',
		copyLabel: copyLabelFor(copy),
		title: isKitchen
			? tpl.kitchenTitle
			: isCustomer
				? tpl.customerTitle
				: tpl.shopTitle,
		code: invoice.code || invoice.localCode || '—',
		kiotvietCode: kiotvietCode || '—',
		tableName: invoice.tableName || '—',
		time: formatReceiptDateTime(invoice.createdAt),
		printTime,
		cashier: invoice.cashierName || 'Thu ngân',
		paymentMethod: paymentLabel(invoice.paymentMethod),
		itemsCount: `${formatNumber(totalQuantity)} món`,
		goodsTotal: formatVnd(invoice.customerGoods),
		customerDiscount: formatVnd(invoice.customerDiscount || 0),
		promoCode: invoice.promoCode || '—',
		promoDiscount: formatVnd(invoice.promoDiscount || 0),
		total: formatVnd(invoice.customerTotal),
		cashReceived: formatVnd(invoice.cashReceived || 0),
		changeDue: formatVnd(invoice.changeDue || 0),
		partnerShare: formatVnd(invoice.partnerShare || 0),
		baseAfterDiscount: formatVnd(invoice.baseAfterDiscount || 0),
		customerNote: tpl.customerNote,
		customerThanks: tpl.customerThanks,
		shopSubtitle: tpl.shopSubtitle,
		shopNote: tpl.shopNote,
		kitchenNote: tpl.kitchenNote,
		note: invoice.note || '',
		footer: `${tpl.footerText ? `${tpl.footerText} · ` : ''}In lúc ${printTime}`,
	};
}

export function customHtmlFieldForCopy(copy) {
	if (copy === 'kitchen') return 'customHtmlKitchen';
	if (copy === 'shop') return 'customHtmlShop';
	return 'customHtmlCustomer';
}

/**
 * Return the admin-defined HTML for one copy (customer / shop / kitchen).
 * Empty string means that copy uses the standard K80 React template.
 */
export function customHtmlForCopy(template, copy = 'customer') {
	const source = template && typeof template === 'object' ? template : {};
	const field = customHtmlFieldForCopy(copy);
	const limit = MAX_HTML_LENGTH;
	if (typeof source[field] === 'string') {
		return source[field].trim().slice(0, limit);
	}
	// Tương thích cấu hình cũ: customHtml dùng chung cho liên khách & liên quầy.
	if (copy !== 'kitchen' && typeof source.customHtml === 'string') {
		return source.customHtml.trim().slice(0, limit);
	}
	return '';
}

/**
 * Render admin-defined HTML receipt for a given invoice/copy.
 * Returns "" when no custom template is configured for that copy or sanitization yields nothing.
 */
export function renderCustomReceiptHtml(template, invoice, copy = 'customer') {
	const tpl = normalizeReceiptTemplate(template);
	const customHtml = customHtmlForCopy(tpl, copy);
	if (!customHtml || !invoice) return '';
	const clean = sanitizeCustomTemplateHtml(customHtml);
	if (!clean.trim()) return '';

	let doc;
	try {
		doc = new DOMParser().parseFromString(
			`<div id="tpl-render-root">${clean}</div>`,
			'text/html',
		);
	} catch (_error) {
		return '';
	}
	const root = doc.getElementById('tpl-render-root');
	if (!root) return '';
	const values = buildTokenValues(tpl, invoice, copy);
	const tokens = Array.from(root.querySelectorAll('.tpl-token[data-token]'));
	for (const token of tokens) {
		const key = token.getAttribute('data-token') || '';
		const parent = token.parentNode;
		if (!parent) continue;
		if (key === 'itemsTable' || key === 'itemsList') {
			const holder = doc.createElement('div');
			holder.innerHTML =
				key === 'itemsTable'
					? buildItemsTableHtml(invoice, tpl, copy)
					: buildItemsListHtml(invoice, tpl, copy);
			while (holder.firstChild) parent.insertBefore(holder.firstChild, token);
			parent.removeChild(token);
		} else if (key === 'shopQr' || key === 'shopQrOnly') {
			const html = buildShopQrBlockHtml(tpl, key === 'shopQrOnly');
			if (!html) {
				parent.removeChild(token);
				continue;
			}
			const holder = doc.createElement('div');
			holder.innerHTML = html;
			while (holder.firstChild) parent.insertBefore(holder.firstChild, token);
			parent.removeChild(token);
		} else {
			const value = Object.prototype.hasOwnProperty.call(values, key)
				? values[key]
				: '';
			parent.replaceChild(doc.createTextNode(String(value)), token);
		}
	}

	// Mẫu HTML tùy chỉnh chưa có token QR (hoặc ảnh QR): tự chèn QR Shopee theo cấu hình
	// "Hiển thị QR trên hóa đơn" để mọi mẫu đã lưu trước đây cũng có QR khi in.
	// Phiếu bếp không tự chèn QR (chỉ chèn khi mẫu có token shopQr/shopQrOnly).
	if (
		copy !== 'kitchen' &&
		tpl.showShopQr &&
		tpl.shopQrImage &&
		!root.querySelector('.r-shop-qr, img')
	) {
		const qrSrc = escapeHtml(tpl.shopQrImage);
		const qrInlineHtml = `<div class="r-shop-qr r-shop-qr-inline"><img class="r-shop-qr-img" src="${qrSrc}" alt="QR Shopee Bảo Minh" /></div>`;
		const candidates = Array.from(
			root.querySelectorAll('p, div, td, li, span, strong, b'),
		).filter(el => /shopee:\s*baominhcoffee/i.test(el.textContent || ''));
		const captionNode = candidates[candidates.length - 1] || null;
		if (captionNode) {
			const block =
				captionNode.closest('p, div, td, li') || captionNode;
			const parent = block.parentNode;
			if (parent) {
				const holder = doc.createElement('div');
				holder.innerHTML = qrInlineHtml;
				while (holder.firstChild) parent.insertBefore(holder.firstChild, block);
			}
		} else if (/shopee|chính thức/i.test(root.textContent || '')) {
			const holder = doc.createElement('div');
			holder.innerHTML = qrInlineHtml;
			while (holder.firstChild) root.appendChild(holder.firstChild);
		} else {
			const holder = doc.createElement('div');
			holder.innerHTML = buildShopQrBlockHtml(tpl);
			while (holder.firstChild) root.appendChild(holder.firstChild);
		}
	}

	// Bỏ thẻ <br> thừa ở cuối khối (một số mẫu soạn tay để lại).
	for (const br of Array.from(root.querySelectorAll('br'))) {
		let foundContent = false;
		for (let node = br.nextSibling; node; node = node.nextSibling) {
			if (node.nodeType === 3 && node.textContent.trim()) {
				foundContent = true;
				break;
			}
			if (node.nodeType === 1 && node.textContent.trim()) {
				foundContent = true;
				break;
			}
		}
		if (!foundContent) br.remove();
	}

	// html2canvas hay vẽ border-bottom của <td> lệch lên khi trong ô có <p> (margin).
	// Chuyển border-bottom inline của ô thành một div kẻ ngay sau nội dung để in đúng vị trí.
	for (const cell of Array.from(root.querySelectorAll('td, th'))) {
		const style = cell.getAttribute('style') || '';
		const decls = style
			.split(';')
			.map(part => part.trim())
			.filter(Boolean);
		const borderDecl = decls.find(part => /^border-bottom\s*:/i.test(part));
		if (!borderDecl) continue;
		const value = borderDecl.slice(borderDecl.indexOf(':') + 1).trim();
		if (!value || /^(none|0)(\s|$)/i.test(value)) continue;
		const remaining = decls.filter(part => part !== borderDecl);
		if (remaining.length) cell.setAttribute('style', remaining.join('; '));
		else cell.removeAttribute('style');
		const line = doc.createElement('div');
		line.setAttribute(
			'style',
			`border-top: ${value}; height: 0; line-height: 0; font-size: 0; margin-top: 3px;`,
		);
		cell.appendChild(line);
	}

	return root.innerHTML.trim();
}
