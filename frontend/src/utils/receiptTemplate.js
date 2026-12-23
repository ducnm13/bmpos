export const DEFAULT_RECEIPT_TEMPLATE = Object.freeze({
	showCopyLabel: true,
	showAddress: true,
	showPhone: true,
	showCashier: true,
	showPayment: true,
	showKiotVietCode: true,
	showUnit: true,
	showItemNote: true,
	showToppings: true,
	showPartnerBlock: true,
	showSignatures: true,
	showKitchen: true,
	showTable: true,
	showPromo: true,
	customerTitle: "PHIẾU THANH TOÁN",
	customerNote:
		"Giá hiển thị đã bao gồm thuế. Quý khách vui lòng kiểm tra kỹ hóa đơn trước khi rời quầy.",
	customerThanks: "CẢM ƠN QUÝ KHÁCH & HẸN GẶP LẠI!",
	shopTitle: "PHIẾU ĐỐI SOÁT",
	shopSubtitle: "Giá bán · Liên nội bộ",
	shopNote:
		"Liên nội bộ dùng để đối soát doanh thu và phần chênh lệch đối tác. Không giao cho khách.",
	kitchenTitle: "PHIẾU BẾP",
	kitchenNote:
		"Món làm theo thứ tự trên phiếu. Vui lòng xác nhận khi nhận món.",
	transferNote:
		"Quét mã VietQR để thanh toán. Nội dung chuyển khoản ghi mã đơn hàng.",
	qrLabel: "VIETQR · QUÉT ĐỂ THANH TOÁN",
	footerText: "BẢO MINH LEGACY",
	customHtml: "",
	showShopQr: true,
	shopQrImage: "/shop-qr.png",
	shopQrTitle: "CHÍNH THỨC",
	shopQrSubtitle: "Đại Lý Ủy Quyền Chính Hãng Của Bảo Minh Đã Có Trên Shopee",
	shopQrCaption1: "shopee: baominhcoffee",
	shopQrCaption2: "(mua hàng chính hãng - an tâm chất lượng)",
});

export const RECEIPT_TEXT_LIMITS = {
	customerTitle: 80,
	customerNote: 320,
	customerThanks: 120,
	shopTitle: 80,
	shopSubtitle: 120,
	shopNote: 320,
	kitchenTitle: 80,
	kitchenNote: 320,
	transferNote: 320,
	qrLabel: 120,
	footerText: 120,
	customHtml: 30000,
	shopQrImage: 500000,
	shopQrTitle: 80,
	shopQrSubtitle: 200,
	shopQrCaption1: 100,
	shopQrCaption2: 160,
};

export function isValidReceiptImageRef(value) {
	const text = String(value || "").trim();
	if (!text) return false;
	if (/^data:image\/(png|jpe?g|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(text)) {
		return true;
	}
	return /^\/[A-Za-z0-9_./-]+$/.test(text) && !text.includes("..");
}

export function normalizeReceiptTemplate(raw) {
	const source = raw && typeof raw === "object" ? raw : {};
	const template = {};

	for (const key of Object.keys(DEFAULT_RECEIPT_TEMPLATE)) {
		const fallback = DEFAULT_RECEIPT_TEMPLATE[key];
		if (typeof fallback === "boolean") {
			template[key] =
				source[key] === undefined ? fallback : Boolean(source[key]);
			continue;
		}
		if (key === "customHtml") {
			template.customHtml =
				typeof source.customHtml === "string"
					? source.customHtml.trim().slice(0, RECEIPT_TEXT_LIMITS.customHtml)
					: "";
			continue;
		}
		if (key === "shopQrImage") {
			const value = typeof source[key] === "string" ? source[key].trim() : "";
			template.shopQrImage = isValidReceiptImageRef(value)
				? value.slice(0, RECEIPT_TEXT_LIMITS.shopQrImage)
				: fallback;
			continue;
		}
		const limit = RECEIPT_TEXT_LIMITS[key] || 200;
		template[key] =
			typeof source[key] === "string"
				? source[key].replace(/\s+/g, " ").trim().slice(0, limit)
				: fallback;
	}

	return template;
}

export const SAMPLE_RECEIPT_INVOICE = {
	code: "BM20261207-123456",
	kiotvietCode: "1150-17",
	createdAt: new Date().toISOString(),
	cashierName: "Thu ngân",
	paymentMethod: "transfer",
	paymentStatus: "paid",
	tableName: "THẺ 08",
	promoCode: "KHAITRUONG",
	promoDiscount: 10000,
	cashReceived: 0,
	changeDue: 0,
	transferContent: "BML BM20261207-123456",
	bankQrUrl: "",
	markupPercent: 10,
	shopSnapshot: {
		name: "BẢO MINH LEGACY",
		address: "123 Nguyễn Văn Linh, Quận 7, TP. Hồ Chí Minh",
		phone: "0909 123 456",
	},
	items: [
		{
			productId: "sample-1",
			name: "Americano",
			unit: "Ly",
			quantity: 1,
			basePrice: 48000,
			mainCustomer: 52800,
			toppings: [
				{
					productId: "sample-topping-1",
					name: "Thêm Đào Miếng",
					quantity: 1,
					basePrice: 12000,
					customerPrice: 13200,
				},
			],
			note: "Ít đá",
		},
		{
			productId: "sample-2",
			name: "Trà Đào Cam Sả",
			unit: "Ly",
			quantity: 2,
			basePrice: 39000,
			mainCustomer: 42900,
			toppings: [],
			note: "",
		},
	],
	customerGoods: 138600,
	customerDiscount: 0,
	customerTotal: 128600,
	baseTotal: 126000,
	discountBase: 0,
	baseAfterDiscount: 126000,
	partnerShare: 2600,
};
