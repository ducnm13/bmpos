"use strict";

/**
 * BẢO MINH LEGACY — Web POS & Remote Admin backend
 * -------------------------------------------------
 * - Express REST API + MySQL (hóa đơn, bàn/thẻ, khuyến mãi, cấu hình VietQR).
 * - Invoices are also backed up per month at: backend/data/YYYY_MM/invoices.json + invoices.csv
 * - KiotViet Public API (OAuth2 client_credentials) integration with token caching.
 * - Authoritative pricing: markupPercent + scaleDiscount live in config.json.
 *
 * Node.js >= 18 (uses global fetch)
 */

const express = require("express");
const cors = require("cors");
const fs = require("fs");
const fsp = fs.promises;
const path = require("path");
const crypto = require("crypto");
const db = require("./db.js");

/* ------------------------------------------------------------------ */
/* Paths & constants                                                   */
/* ------------------------------------------------------------------ */

const ROOT_DIR = __dirname;
const CONFIG_PATH = path.join(ROOT_DIR, "config.json");
const DATA_DIR = path.join(ROOT_DIR, "data");
const MONTH_RE = /^\d{4}_\d{2}$/;
const VN_TZ = "Asia/Ho_Chi_Minh";
const KIOTVIET_TOKEN_URL = "https://api.fnb.kiotviet.vn/identity/connect/token";
const KIOTVIET_API_URL = "https://publicfnb.kiotapi.com";
const KIOTVIET_API_LABEL = "KiotViet FNB (Bar – Cafe – Nhà hàng)";

const DEFAULT_CONFIG = {
	shopName: "BẢO MINH LEGACY",
	shopAddress: "",
	shopPhone: "",
	currency: "VND",
	markupPercent: 10,
	// Tỷ lệ cộng thêm riêng theo danh mục KiotViet: { [categoryId]: percent }.
	// Danh mục không có trong đây (và không có danh mục cha được đặt) dùng markupPercent chung.
	markupByCategory: {},
	scaleDiscount: true,
	demoMode: true,
	kiotviet: {
		retailer: "",
		clientId: "",
		clientSecret: "",
		branchId: null,
		branchName: "",
		soldById: null,
	},
	receipt: {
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
		shopTitle: "PHIẾU ĐỐI SOÁT NỘI BỘ",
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
		// Mẫu HTML tùy chỉnh theo từng liên (soạn trong trình chỉnh sửa mẫu in).
		// customHtml giữ lại để tương thích cũ (phản chiếu mẫu liên khách).
		customHtml: "",
		customHtmlCustomer: "",
		customHtmlShop: "",
		customHtmlKitchen: "",
		// QR Shopee / QR bán hàng in trong hóa đơn (liên khách & liên quầy).
		showShopQr: true,
		showShopQrCustomer: true,
		showShopQrShop: true,
		showShopQrKitchen: false,
		shopQrImage: "/shop-qr.png",
		shopQrTitle: "CHÍNH THỨC",
		shopQrSubtitle: "Đại Lý Ủy Quyền Chính Hãng Của Bảo Minh Đã Có Trên Shopee",
		shopQrCaption1: "shopee: baominhcoffee",
		shopQrCaption2: "(mua hàng chính hãng - an tâm chất lượng)",
	},
	bank: {
		enabled: false,
		bankId: "",
		bankName: "",
		accountNo: "",
		accountName: "",
		template: "compact2",
		addInfoPrefix: "BML",
	},
	// Lọc món hiển thị trên quầy theo nhóm KiotViet: "all" = tất cả, "selected" = chỉ các categoryId trong danh sách.
	posMenuMode: "all",
	posVisibleCategoryIds: [],
	menuRevision: 0,
	server: {
		port: 4000,
	},
};

const DEFAULT_BANK_CONFIG = DEFAULT_CONFIG.bank;
const VIETQR_IMAGE_BASE = "https://img.vietqr.io/image";

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const toNumber = (value, fallback = 0) => {
	if (typeof value === "number" && Number.isFinite(value)) return value;
	if (typeof value === "string") {
		const cleaned = value.replace(/[^\d.-]/g, "");
		const parsed = Number(cleaned);
		if (Number.isFinite(parsed)) return parsed;
	}
	return fallback;
};

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const roundVnd = value => Math.round(toNumber(value, 0));

const formatVnd = value => `${roundVnd(value).toLocaleString("vi-VN")}đ`;

const normalizeText = value =>
	String(value == null ? "" : value)
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.replace(/đ/gi, "d")
		.toLowerCase()
		.trim();

function datePartsVN(date = new Date()) {
	const formatter = new Intl.DateTimeFormat("en-CA", {
		timeZone: VN_TZ,
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
		hour: "2-digit",
		minute: "2-digit",
		second: "2-digit",
		hour12: false,
	});
	const parts = {};
	for (const part of formatter.formatToParts(date)) {
		if (part.type !== "literal") parts[part.type] = part.value;
	}
	return {
		year: parts.year,
		month: parts.month,
		day: parts.day,
		hour: parts.hour,
		minute: parts.minute,
		second: parts.second,
	};
}

function monthKey(date = new Date()) {
	const p = datePartsVN(date);
	return `${p.year}_${p.month}`;
}

function formatDateTimeVN(iso) {
	const d = iso ? new Date(iso) : new Date();
	if (Number.isNaN(d.getTime())) return "";
	const p = datePartsVN(d);
	return `${p.hour}:${p.minute}:${p.second} ${p.day}/${p.month}/${p.year}`;
}

function formatDateVN(iso) {
	const d = iso ? new Date(iso) : new Date();
	if (Number.isNaN(d.getTime())) return "";
	const p = datePartsVN(d);
	return `${p.day}/${p.month}/${p.year}`;
}

function formatTimeVN(iso) {
	const d = iso ? new Date(iso) : new Date();
	if (Number.isNaN(d.getTime())) return "";
	const p = datePartsVN(d);
	return `${p.hour}:${p.minute}`;
}

function dateKeyVN(date = new Date()) {
	const p = datePartsVN(date);
	return `${p.year}-${p.month}-${p.day}`;
}

function monthLabel(key) {
	if (!MONTH_RE.test(String(key))) return String(key || "");
	const [year, month] = String(key).split("_");
	return `Tháng ${month}/${year}`;
}

function csvEscape(value) {
	const text = value == null ? "" : String(value);
	if (/[",\r\n]/.test(text)) {
		return `"${text.replace(/"/g, '""')}"`;
	}
	return text;
}

function buildCsv(headers, rows) {
	const lines = [headers.map(csvEscape).join(",")];
	for (const row of rows) lines.push(row.map(csvEscape).join(","));
	return lines.join("\r\n");
}

async function ensureDir(dir) {
	await fsp.mkdir(dir, { recursive: true });
}

async function readJsonFile(file, fallback) {
	try {
		const raw = await fsp.readFile(file, "utf8");
		if (!raw.trim()) return fallback;
		return JSON.parse(raw);
	} catch (error) {
		if (error.code === "ENOENT") return fallback;
		console.error(`[storage] Cannot read ${file}:`, error.message);
		return fallback;
	}
}

async function writeJsonAtomic(file, data) {
	await ensureDir(path.dirname(file));
	const temp = `${file}.${process.pid}.${Date.now()}.tmp`;
	await fsp.writeFile(temp, JSON.stringify(data, null, 2), "utf8");
	await fsp.rename(temp, file);
}

/* ------------------------------------------------------------------ */
/* Config store                                                        */
/* ------------------------------------------------------------------ */

function deepMergeConfig(base, incoming) {
	const source = incoming && typeof incoming === "object" ? incoming : {};
	return {
		...base,
		...source,
		kiotviet: {
			...base.kiotviet,
			...(source.kiotviet && typeof source.kiotviet === "object"
				? source.kiotviet
				: {}),
		},
		server: {
			...base.server,
			...(source.server && typeof source.server === "object"
				? source.server
				: {}),
		},
		receipt: {
			...base.receipt,
			...(source.receipt && typeof source.receipt === "object"
				? source.receipt
				: {}),
		},
		bank: {
			...base.bank,
			...(source.bank && typeof source.bank === "object" ? source.bank : {}),
		},
	};
}

const RECEIPT_TEXT_FIELDS = {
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
	customHtmlCustomer: 30000,
	customHtmlShop: 30000,
	customHtmlKitchen: 30000,
	shopQrImage: 500000,
	shopQrTitle: 80,
	shopQrSubtitle: 200,
	shopQrCaption1: 100,
	shopQrCaption2: 160,
};

function isValidReceiptImageRef(value) {
	const text = String(value || "").trim();
	if (!text) return false;
	if (/^data:image\/(png|jpe?g|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(text)) {
		return true;
	}
	return /^\/[A-Za-z0-9_./-]+$/.test(text) && !text.includes("..");
}

function normalizeReceiptTemplate(raw) {
	const source = raw && typeof raw === "object" ? raw : {};
	const base = DEFAULT_CONFIG.receipt;
	const receipt = {};
	const htmlLimit = RECEIPT_TEXT_FIELDS.customHtml;
	const legacyHtml =
		typeof source.customHtml === "string"
			? source.customHtml.trim().slice(0, htmlLimit)
			: "";
	const readHtml = (key, fallback) => {
		const value = source[key];
		if (typeof value !== "string") return fallback;
		return value.trim().slice(0, RECEIPT_TEXT_FIELDS[key] || htmlLimit);
	};
	const legacyShowShopQr =
		typeof source.showShopQr === "boolean" ? source.showShopQr : true;

	for (const key of Object.keys(base)) {
		if (key === "showShopQr") {
			receipt.showShopQr = legacyShowShopQr;
			continue;
		}
		if (key === "showShopQrCustomer" || key === "showShopQrShop") {
			receipt[key] =
				typeof source[key] === "boolean" ? source[key] : legacyShowShopQr;
			continue;
		}
		if (key === "showShopQrKitchen") {
			receipt[key] = typeof source[key] === "boolean" ? source[key] : false;
			continue;
		}
		if (typeof base[key] === "boolean") {
			receipt[key] =
				source[key] === undefined ? base[key] : Boolean(source[key]);
			continue;
		}
		if (
			key === "customHtml" ||
			key === "customHtmlCustomer" ||
			key === "customHtmlShop" ||
			key === "customHtmlKitchen"
		) {
			// Giữ nguyên HTML (không gộp khoảng trắng) để trình soạn mẫu in hoạt động đúng.
			if (key === "customHtmlCustomer") {
				receipt.customHtmlCustomer = readHtml(key, legacyHtml);
			} else if (key === "customHtmlShop") {
				receipt.customHtmlShop = readHtml(key, legacyHtml);
			} else if (key === "customHtmlKitchen") {
				receipt.customHtmlKitchen = readHtml(key, "");
			} else {
				receipt.customHtml = legacyHtml;
			}
			continue;
		}
		if (key === "shopQrImage") {
			const limit = RECEIPT_TEXT_FIELDS.shopQrImage;
			const value = typeof source[key] === "string" ? source[key].trim() : "";
			receipt.shopQrImage = isValidReceiptImageRef(value)
				? value.slice(0, limit)
				: base.shopQrImage;
			continue;
		}
		const limit = RECEIPT_TEXT_FIELDS[key] || 200;
		const value = source[key];
		receipt[key] =
			typeof value === "string"
				? value.replace(/\s+/g, " ").trim().slice(0, limit)
				: base[key];
	}

	// Tương thích cũ: customHtml phản chiếu mẫu liên khách; showShopQr phản chiếu QR liên khách.
	receipt.customHtml = receipt.customHtmlCustomer || "";
	receipt.showShopQr = receipt.showShopQrCustomer;

	return receipt;
}

function normalizeBankConfig(raw) {
	const source = raw && typeof raw === "object" ? raw : {};
	const template = ["compact", "compact2", "qr_only", "print"].includes(
		String(source.template || ""),
	)
		? String(source.template)
		: DEFAULT_BANK_CONFIG.template;
	return {
		enabled: Boolean(source.enabled),
		bankId: String(source.bankId || "")
			.trim()
			.slice(0, 40),
		bankName: String(source.bankName || "")
			.trim()
			.slice(0, 120),
		accountNo: String(source.accountNo || "")
			.replace(/\s+/g, "")
			.slice(0, 40),
		accountName: String(source.accountName || "")
			.trim()
			.slice(0, 120),
		template,
		addInfoPrefix: String(
			source.addInfoPrefix || DEFAULT_BANK_CONFIG.addInfoPrefix,
		)
			.trim()
			.slice(0, 20),
	};
}

function normalizeMarkupByCategory(raw) {
	const result = {};
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return result;
	let count = 0;
	for (const [rawKey, rawValue] of Object.entries(raw)) {
		if (count >= 500) break;
		const key = String(rawKey || "")
			.trim()
			.slice(0, 64);
		if (!key) continue;
		if (rawValue === "" || rawValue === null || rawValue === undefined)
			continue;
		const value = toNumber(rawValue, NaN);
		if (!Number.isFinite(value)) continue;
		result[key] = Math.round(clamp(value, 0, 200) * 100) / 100;
		count += 1;
	}
	return result;
}

function normalizeConfig(raw) {
	const rawSource = raw && typeof raw === "object" ? raw : {};
	const rawReceipt =
		rawSource.receipt && typeof rawSource.receipt === "object"
			? rawSource.receipt
			: {};
	const config = deepMergeConfig(DEFAULT_CONFIG, rawSource);
	config.markupPercent = clamp(toNumber(config.markupPercent, 10), 0, 200);
	config.markupByCategory = normalizeMarkupByCategory(config.markupByCategory);
	config.scaleDiscount = Boolean(config.scaleDiscount);
	config.demoMode = Boolean(config.demoMode);
	// Tài khoản/mật khẩu lưu trong MySQL (bảng app_users), không bao giờ lưu vào config.
	delete config.adminPassword;
	delete config.managerPassword;
	config.shopName = String(config.shopName || DEFAULT_CONFIG.shopName);
	config.kiotviet.retailer = String(config.kiotviet.retailer || "");
	config.kiotviet.clientId = String(config.kiotviet.clientId || "");
	config.kiotviet.clientSecret = String(config.kiotviet.clientSecret || "");
	config.kiotviet.branchId =
		config.kiotviet.branchId == null
			? null
			: toNumber(config.kiotviet.branchId, 0) || null;
	config.kiotviet.branchName = String(config.kiotviet.branchName || "");
	config.kiotviet.soldById =
		config.kiotviet.soldById == null
			? null
			: toNumber(config.kiotviet.soldById, 0) || null;
	config.receipt = normalizeReceiptTemplate(rawReceipt);
	config.bank = normalizeBankConfig(config.bank);
	config.posMenuMode = config.posMenuMode === "selected" ? "selected" : "all";
	config.posVisibleCategoryIds = [
		...new Set(
			(Array.isArray(config.posVisibleCategoryIds)
				? config.posVisibleCategoryIds
				: []
			)
				.map(id => String(id).trim())
				.filter(Boolean),
		),
	].slice(0, 1000);
	config.menuRevision = Math.max(
		0,
		Math.round(toNumber(config.menuRevision, 0)),
	);
	config.server.port = toNumber(config.server.port, 4000);
	return config;
}

const CONFIG_SETTING_KEY = "config";
const DEFAULT_LEGACY_ADMIN_PASSWORD = "baominh@2026";
const DEFAULT_LEGACY_MANAGER_PASSWORD = "quanly@2026";

function readConfigSeedFromFile() {
	try {
		const parsed = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
		return parsed && typeof parsed === "object" && !Array.isArray(parsed)
			? parsed
			: {};
	} catch (_error) {
		return {};
	}
}

const RAW_SEED_CONFIG = readConfigSeedFromFile();
// Mật khẩu cũ trong config.json chỉ dùng một lần để tạo tài khoản admin/manager trong DB.
const LEGACY_SEED_PASSWORDS = {
	admin: String(RAW_SEED_CONFIG.adminPassword || DEFAULT_LEGACY_ADMIN_PASSWORD),
	manager: String(
		RAW_SEED_CONFIG.managerPassword || DEFAULT_LEGACY_MANAGER_PASSWORD,
	),
};
let config = normalizeConfig(RAW_SEED_CONFIG);
let authSecret = "";
let bankConfig = normalizeBankConfig(config.bank);

async function loadConfigFromDatabase() {
	if (!db.isAvailable()) return { stored: false, migrated: false };
	try {
		const stored = await db.getSetting(CONFIG_SETTING_KEY, null);
		if (stored && typeof stored === "object" && !Array.isArray(stored)) {
			config = normalizeConfig({ ...RAW_SEED_CONFIG, ...stored });
			return { stored: true, migrated: false };
		}
		config = normalizeConfig(config);
		await db.setSetting(CONFIG_SETTING_KEY, config);
		// Đã chuyển cấu hình sang MySQL: xoá dữ liệu trong config.json để không dùng file JSON nữa.
		try {
			await writeJsonAtomic(CONFIG_PATH, {});
		} catch (error) {
			console.warn("[config] Không thể xoá config.json:", error.message);
		}
		return { stored: true, migrated: true };
	} catch (error) {
		console.warn("[config] Không tải được cấu hình từ MySQL:", error.message);
		return { stored: false, migrated: false };
	}
}

async function loadBankConfig() {
	const stored = await db.getSetting("bank", null);
	if (stored && typeof stored === "object") {
		bankConfig = normalizeBankConfig({ ...bankConfig, ...stored });
	}
	return bankConfig;
}

async function saveBankConfig(raw) {
	bankConfig = normalizeBankConfig({ ...bankConfig, ...(raw || {}) });
	await db.setSetting("bank", bankConfig);
	return bankConfig;
}

function vietQrEnabled() {
	return Boolean(
		bankConfig.enabled && bankConfig.bankId && bankConfig.accountNo,
	);
}

function buildVietQrUrl(amount, addInfo, templateOverride) {
	if (!vietQrEnabled()) return "";
	const template = templateOverride || bankConfig.template || "compact2";
	const base = `${VIETQR_IMAGE_BASE}/${encodeURIComponent(bankConfig.bankId)}-${encodeURIComponent(
		bankConfig.accountNo,
	)}-${template}.png`;
	const params = new URLSearchParams();
	params.set("amount", String(Math.max(0, roundVnd(amount))));
	params.set("addInfo", String(addInfo || "").slice(0, 120));
	if (bankConfig.accountName) params.set("accountName", bankConfig.accountName);
	return `${base}?${params.toString()}`;
}

function publicBankConfig() {
	return {
		enabled: vietQrEnabled(),
		bankId: bankConfig.bankId,
		bankName: bankConfig.bankName,
		accountNo: bankConfig.accountNo,
		accountName: bankConfig.accountName,
		template: bankConfig.template,
		addInfoPrefix: bankConfig.addInfoPrefix,
	};
}

async function saveConfig(patch) {
	const next = normalizeConfig(deepMergeConfig(config, patch));
	config = next;
	if (db.isAvailable()) {
		await db.setSetting(CONFIG_SETTING_KEY, config);
	}
	return config;
}

/* ------------------------------------------------------------------ */
/* KiotViet Public API client                                          */
/* ------------------------------------------------------------------ */

const tokenCache = {
	accessToken: "",
	expiresAt: 0,
	scope: "",
};

const branchCache = {
	data: null,
	fetchedAt: 0,
};

const catalogCache = {
	data: null,
	fetchedAt: 0,
	source: "demo",
	error: "",
	productMap: new Map(),
	rawProducts: [],
};

// Cache danh sách món thêm theo từng sản phẩm. FNB chỉ trả `toppings` trong
// API chi tiết sản phẩm nên phải gọi lazy (khi thu ngân chạm món) để tránh
// quét chi tiết toàn bộ 400+ sản phẩm mỗi lần đồng bộ.
const toppingsCache = new Map();
const TOPPINGS_TTL_MS = 10 * 60_000;

function kiotvietConfigured() {
	const kv = config.kiotviet;
	return Boolean(
		kv.retailer &&
		kv.clientId &&
		kv.clientSecret &&
		!/^your[-_]/i.test(kv.retailer) &&
		!/^your[-_]/i.test(kv.clientId),
	);
}

function kiotvietEnabled() {
	return kiotvietConfigured() && !config.demoMode;
}

async function getKiotVietToken(force = false) {
	if (!kiotvietConfigured()) {
		throw new Error(
			"Chưa cấu hình thông tin KiotViet (retailer / clientId / clientSecret).",
		);
	}
	const now = Date.now();
	if (!force && tokenCache.accessToken && now < tokenCache.expiresAt - 60_000) {
		return tokenCache.accessToken;
	}

	const body = new URLSearchParams({
		scope: "PublicApi.Access.FNB",
		grant_type: "client_credentials",
		client_id: config.kiotviet.clientId,
		client_secret: config.kiotviet.clientSecret,
	});

	const response = await fetch(KIOTVIET_TOKEN_URL, {
		method: "POST",
		headers: {
			"Content-Type": "application/x-www-form-urlencoded",
		},
		body: body.toString(),
	});

	const text = await response.text();
	let payload = null;
	try {
		payload = text ? JSON.parse(text) : null;
	} catch (_error) {
		payload = null;
	}

	if (!response.ok || !payload || !payload.access_token) {
		const reason =
			(payload && (payload.error_description || payload.error)) ||
			text ||
			`HTTP ${response.status}`;
		if (payload && payload.error === "invalid_client") {
			throw new Error(
				"KiotViet từ chối client_id/client_secret (invalid_client). " +
					"Hãy kiểm tra lại cặp khóa tại KiotViet FNB → Thiết lập cửa hàng → Thiết lập kết nối API. " +
					"Lưu ý: khóa của KiotViet Retail và KiotViet FNB không dùng chung; " +
					"các giá trị client_id/client_secret trong tài liệu chỉ là ví dụ, không phải khóa thật.",
			);
		}
		throw new Error(`Không lấy được access token KiotViet FNB: ${reason}`);
	}

	tokenCache.accessToken = payload.access_token;
	tokenCache.scope = payload.scope || "";
	const expiresIn = toNumber(payload.expires_in, 3600);
	tokenCache.expiresAt = Date.now() + expiresIn * 1000;
	return tokenCache.accessToken;
}

async function kiotvietFetch(pathname, options = {}, retried = false) {
	const token = await getKiotVietToken(retried);
	const url = pathname.startsWith("http")
		? pathname
		: `${KIOTVIET_API_URL}${pathname}`;
	const headers = {
		Accept: "application/json",
		Retailer: config.kiotviet.retailer,
		Authorization: `Bearer ${token}`,
		...(options.headers || {}),
	};

	const response = await fetch(url, { ...options, headers });
	const text = await response.text();

	if (response.status === 401 && !retried) {
		tokenCache.accessToken = "";
		tokenCache.expiresAt = 0;
		return kiotvietFetch(pathname, options, true);
	}

	let payload = null;
	try {
		payload = text ? JSON.parse(text) : null;
	} catch (_error) {
		payload = text;
	}

	if (!response.ok) {
		const message =
			(payload && payload.responseStatus && payload.responseStatus.message) ||
			(payload && payload.message) ||
			(typeof payload === "string" && payload) ||
			`HTTP ${response.status}`;
		const error = new Error(
			`KiotViet API lỗi (${response.status}): ${message}`,
		);
		error.status = response.status;
		error.payload = payload;
		throw error;
	}

	return payload;
}

async function kiotvietPaged(pathname, params = {}, maxPages = 30) {
	const collected = [];
	let page = 1;
	let totalPages = 1;
	do {
		const query = new URLSearchParams({
			...params,
			pageSize: String(params.pageSize || 100),
			currentItem: String((page - 1) * (params.pageSize || 100)),
		});
		const payload = await kiotvietFetch(`${pathname}?${query.toString()}`);
		const data = Array.isArray(payload)
			? payload
			: payload && Array.isArray(payload.data)
				? payload.data
				: [];
		collected.push(...data);
		const meta = payload && !Array.isArray(payload) ? payload : {};
		const pageSize = toNumber(meta.pageSize, 0) || params.pageSize || 100;
		const total = toNumber(meta.total, 0);
		totalPages =
			toNumber(meta.totalPages, 0) ||
			(total > 0 ? Math.ceil(total / pageSize) : 1);
		page += 1;
	} while (page <= totalPages && page <= maxPages);
	return collected;
}

function pickImageUrl(product) {
	const images = Array.isArray(product.images) ? product.images : [];
	for (const image of images) {
		if (typeof image === "string" && image.trim()) return image.trim();
		if (image && typeof image === "object") {
			const url = image.url || image.imageUrl || image.Image || image.image;
			if (typeof url === "string" && url.trim()) return url.trim();
		}
	}
	if (typeof product.image === "string" && product.image.trim())
		return product.image.trim();
	if (Array.isArray(product.imageUrls) && product.imageUrls[0])
		return String(product.imageUrls[0]);
	return "";
}

function mapKiotVietProduct(product) {
	const firstUnit = Array.isArray(product.units) ? product.units[0] : null;
	const price =
		product.basePrice != null && toNumber(product.basePrice, 0) > 0
			? product.basePrice
			: firstUnit && firstUnit.basePrice != null
				? firstUnit.basePrice
				: product.price;

	return {
		id: String(product.id),
		code: String(product.code || product.productCode || ""),
		name: String(product.name || product.fullName || "Món chưa đặt tên"),
		fullName: String(product.fullName || product.name || ""),
		categoryId: product.categoryId == null ? "" : String(product.categoryId),
		categoryName: String(product.categoryName || ""),
		basePrice: roundVnd(price),
		unit: String(product.unit || "Phần"),
		image: pickImageUrl(product),
		allowsSale: product.allowsSale !== false,
		isActive: product.isActive !== false,
		isTopping: product.isTopping === true,
		hasVariants: product.hasVariants === true,
		masterProductId:
			product.masterProductId == null ? null : String(product.masterProductId),
		attributes: (Array.isArray(product.attributes) ? product.attributes : [])
			.filter(attribute => attribute && attribute.attributeName)
			.map(attribute => ({
				name: String(attribute.attributeName || ""),
				value: String(attribute.attributeValue || ""),
			})),
		toppings: (Array.isArray(product.toppings) ? product.toppings : [])
			.filter(topping => topping && topping.id != null)
			.map(mapKiotVietTopping)
			.filter(topping => topping.basePrice > 0),
	};
}

function mapKiotVietTopping(topping) {
	return {
		id: String(topping.id),
		code: String(topping.code || ""),
		name: String(topping.name || topping.fullName || "Món thêm"),
		fullName: String(topping.fullName || topping.name || "Món thêm"),
		unit: String(topping.unit || "Phần"),
		groupName: String(topping.categoryName || topping.groupName || ""),
		categoryId: topping.categoryId == null ? "" : String(topping.categoryId),
		basePrice: roundVnd(topping.basePrice),
	};
}

async function fetchKiotVietCategories() {
	const rows = await kiotvietPaged(
		"/categories",
		{ orderBy: "categoryName", orderDirection: "ASC" },
		10,
	);
	return rows
		.filter(
			row =>
				row &&
				(row.categoryId != null || row.id != null) &&
				row.isActive !== false,
		)
		.map(row => ({
			id: String(row.categoryId != null ? row.categoryId : row.id),
			name: String(row.categoryName || row.name || "Nhóm hàng"),
			parentId: row.parentId == null ? null : String(row.parentId),
		}));
}

async function fetchKiotVietProducts() {
	const rows = await kiotvietPaged(
		"/products",
		{ orderBy: "fullName", orderDirection: "ASC" },
		30,
	);
	const seen = new Set();
	const products = [];
	for (const row of rows) {
		if (!row || row.id == null) continue;
		if (row.isActive === false || row.allowsSale === false) continue;
		// Món thêm (TP_BML...) là sản phẩm phụ, không bán độc lập trên lưới
		// món chính; chúng được chọn qua hộp thoại món thêm của từng món.
		if (row.isTopping === true) continue;
		const product = mapKiotVietProduct(row);
		if (product.basePrice <= 0) continue;
		if (seen.has(product.id)) continue;
		seen.add(product.id);
		products.push(product);
	}
	return products;
}

async function fetchKiotVietToppings(productId, force = false) {
	if (!kiotvietEnabled() || productId == null || productId === "") return [];
	const key = String(productId);
	const now = Date.now();
	const cached = toppingsCache.get(key);
	if (!force && cached && now - cached.fetchedAt < TOPPINGS_TTL_MS) {
		return cached.data;
	}

	try {
		const detail = await kiotvietFetch(`/products/${encodeURIComponent(key)}`);
		const rows = Array.isArray(detail && detail.toppings)
			? detail.toppings
			: [];
		const toppings = rows
			.filter(topping => topping && topping.id != null)
			.map(mapKiotVietTopping)
			.filter(topping => topping.basePrice > 0);
		toppingsCache.set(key, { data: toppings, fetchedAt: now });
		return toppings;
	} catch (error) {
		// Giữ dữ liệu cũ nếu có, tránh làm hỏng thao tác bán khi API tạm lỗi.
		if (cached) return cached.data;
		throw error;
	}
}

async function fetchKiotVietBranches(force = false) {
	const now = Date.now();
	if (!force && branchCache.data && now - branchCache.fetchedAt < 5 * 60_000) {
		return branchCache.data;
	}
	const payload = await kiotvietFetch("/branches?pageSize=100&currentItem=0");
	const rows = Array.isArray(payload)
		? payload
		: payload && Array.isArray(payload.data)
			? payload.data
			: [];
	const branches = rows
		.filter(row => row && row.id != null)
		.map(row => ({
			id: toNumber(row.id, 0),
			name: String(row.branchName || row.name || `Chi nhánh ${row.id}`),
			address: String(row.address || ""),
			phone: String(row.contactNumber || row.phone || ""),
		}));
	branchCache.data = branches;
	branchCache.fetchedAt = now;
	return branches;
}

async function ensureKiotVietBranchAndSeller() {
	const branches = await fetchKiotVietBranches();
	const patch = { kiotviet: {} };
	let changed = false;

	// Chỉ tự chọn khi cửa hàng có duy nhất 1 chi nhánh.
	// Nhiều chi nhánh thì bắt buộc quản trị viên chọn để tránh ghi nhầm doanh thu.
	if (!config.kiotviet.branchId && branches.length === 1) {
		patch.kiotviet.branchId = branches[0].id;
		changed = true;
	}

	const selected = branches.find(
		branch => String(branch.id) === String(config.kiotviet.branchId),
	);
	if (selected && selected.name !== config.kiotviet.branchName) {
		patch.kiotviet.branchName = selected.name;
		changed = true;
	}
	if (!config.kiotviet.branchId && config.kiotviet.branchName) {
		patch.kiotviet.branchName = "";
		changed = true;
	}

	if (changed) await saveConfig(patch);

	return {
		branchId: config.kiotviet.branchId,
		branchName: config.kiotviet.branchName,
		soldById: config.kiotviet.soldById,
		branches,
		needsBranchSelection: !config.kiotviet.branchId && branches.length > 1,
	};
}

function extractOrderUuid(created) {
	if (typeof created === "string") return created.trim();
	if (!created) return "";
	if (typeof created.uuid === "string") return created.uuid.trim();
	if (typeof created.data === "string") return created.data.trim();
	if (created.data && typeof created.data.uuid === "string") {
		return created.data.uuid.trim();
	}
	return "";
}

function delay(ms) {
	return new Promise(resolve => setTimeout(resolve, ms));
}

async function fetchKiotVietOrderDetail(uuid) {
	// FNB trả uuid ngay sau khi tạo nhưng bản ghi có thể chưa sẵn sàng
	// trong vài giây (eventual consistency) → 420/404 tạm thời.
	let lastError = null;
	for (let attempt = 1; attempt <= 8; attempt += 1) {
		try {
			return await kiotvietFetch(`/orders/uuid/${encodeURIComponent(uuid)}`);
		} catch (error) {
			lastError = error;
			const retryable = error.status === 420 || error.status === 404;
			if (!retryable || attempt === 8) throw error;
			await delay(1200);
		}
	}
	throw lastError || new Error("Không đọc được chi tiết đơn KiotViet.");
}

async function fetchKiotVietInvoiceCode(invoice) {
	const branchInfo = await ensureKiotVietBranchAndSeller();
	const branchId = branchInfo.branchId;

	if (!branchId) {
		throw new Error(
			"Chưa chọn chi nhánh KiotViet áp dụng. Vào Quản trị → Kết nối KiotViet để chọn chi nhánh trước khi bán.",
		);
	}

	const localRefCode = String(invoice.localCode || invoice.code || "").trim();
	const descriptionParts = [
		...(localRefCode ? [`Ma BM ${localRefCode} ·`] : []),
		`Khach tra ${formatVnd(invoice.customerTotal)}`,
		`(da cong ${invoice.markupPercent}% = ${formatVnd(invoice.partnerShare)} chia doi tac)`,
	];
	if (invoice.discountBase > 0) {
		descriptionParts.push(`Chiet khau goc ${formatVnd(invoice.discountBase)}`);
	}
	const partnerNote = descriptionParts.join(" ");

	// FNB không có trường description/discount trong tài liệu đơn hàng, nhưng
	// orderDetails có `note`. Gắn ghi chú đối soát vào dòng đầu để thông tin
	// chênh lệch đối tác vẫn hiển thị được trên KiotViet.
	//
	// FNB Public API không nhận món thêm lồng trong một dòng (đã thử
	// `toppings` / `toppingParentId` đều bị bỏ qua), nên mỗi món thêm được
	// gửi thành một dòng orderDetails riêng với productId của món thêm.
	const orderDetails = [];
	let partnerNoteAssigned = false;
	for (const item of invoice.items) {
		const productId = toNumber(item.productId, 0);
		if (productId <= 0) continue;

		const noteParts = [];
		if (!partnerNoteAssigned) {
			noteParts.push(partnerNote);
			partnerNoteAssigned = true;
		}
		if (item.note) noteParts.push(item.note);

		orderDetails.push({
			productId,
			quantity: item.quantity,
			price: item.basePrice,
			...(noteParts.length ? { note: noteParts.join(" · ") } : {}),
		});

		for (const topping of item.toppings || []) {
			const toppingId = toNumber(topping.productId, 0);
			if (toppingId <= 0) continue;
			orderDetails.push({
				productId: toppingId,
				quantity: item.quantity * topping.quantity,
				price: topping.basePrice,
				note: `Món thêm cho ${item.name}`.slice(0, 200),
			});
		}
	}

	if (!orderDetails.length) {
		throw new Error(
			"Không có món nào khớp productId của KiotViet FNB để tạo đơn.",
		);
	}

	const payload = {
		branchId: toNumber(branchId, 0),
		orderDetails,
		description: partnerNote,
	};
	// FNB không có trường chiết khấu trong tài liệu; gửi kèm để API tự bỏ qua
	// nếu không hỗ trợ, còn nếu hỗ trợ thì đơn KiotViet khớp đúng doanh thu.
	if (invoice.discountBase > 0) payload.discount = invoice.discountBase;

	const created = await kiotvietFetch("/orders/create", {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(payload),
	});

	const uuid = extractOrderUuid(created);
	if (!uuid) {
		throw new Error("KiotViet FNB không trả về mã đơn hàng (uuid).");
	}

	const detail = await fetchKiotVietOrderDetail(uuid);
	const code =
		detail && (detail.code || detail.orderCode)
			? String(detail.code || detail.orderCode)
			: "";
	const id = detail && detail.id != null ? String(detail.id) : "";

	return {
		code: code || uuid,
		id: id || uuid,
		uuid,
		raw: detail || created,
	};
}

/* ------------------------------------------------------------------ */
/* Demo catalog (used when demoMode = true or KiotViet is unreachable) */
/* ------------------------------------------------------------------ */

const DEMO_CATEGORIES = [
	{ id: "cat-cafe", name: "Cà phê" },
	{ id: "cat-tea", name: "Trà & Matcha" },
	{ id: "cat-bakery", name: "Bánh ngọt" },
	{ id: "cat-food", name: "Món ăn" },
	{ id: "cat-other", name: "Khác" },
];

const DEMO_TRADAO_TOPPINGS = [
	"Trân Châu Trắng",
	"Thêm Đào Miếng",
	"Thêm Trái Vải",
	"Kem Tươi",
	"Ngũ Cốc Granola",
	"Hạt Lựu",
	"Thạch Đào",
	"Thêm Hạt Sen",
	"Thêm Milk Foam",
	"Hạt Thủy Tinh Dưa Lưới",
].map((name, index) => ({
	id: `demo-tp-${index + 1}`,
	code: `TP${String(index + 1).padStart(2, "0")}`,
	name,
	fullName: name,
	unit: "phần",
	groupName: "TP_BML",
	basePrice: 12000,
}));

const DEMO_PRODUCTS = [
	{
		id: "demo-cf-den",
		code: "CF01",
		name: "Cà phê đen đá",
		categoryId: "cat-cafe",
		basePrice: 25000,
		unit: "Ly",
		image: "",
		emoji: "☕",
	},
	{
		id: "demo-cf-sua",
		code: "CF02",
		name: "Cà phê sữa đá",
		categoryId: "cat-cafe",
		basePrice: 29000,
		unit: "Ly",
		image: "",
		emoji: "🥛",
	},
	{
		id: "demo-bac-xiu",
		code: "CF03",
		name: "Bạc xỉu",
		categoryId: "cat-cafe",
		basePrice: 32000,
		unit: "Ly",
		image: "",
		emoji: "🍶",
	},
	{
		id: "demo-espresso",
		code: "CF04",
		name: "Espresso",
		categoryId: "cat-cafe",
		basePrice: 35000,
		unit: "Ly",
		image: "",
		emoji: "☕",
	},
	{
		id: "demo-capu",
		code: "CF05",
		name: "Cappuccino",
		categoryId: "cat-cafe",
		basePrice: 45000,
		unit: "Ly",
		image: "",
		emoji: "☕",
	},
	{
		id: "demo-latte",
		code: "CF06",
		name: "Latte",
		categoryId: "cat-cafe",
		basePrice: 45000,
		unit: "Ly",
		image: "",
		emoji: "🥛",
	},
	{
		id: "demo-coldbrew",
		code: "CF07",
		name: "Cold Brew",
		categoryId: "cat-cafe",
		basePrice: 45000,
		unit: "Ly",
		image: "",
		emoji: "🧊",
	},
	{
		id: "demo-tradao-m",
		code: "TE01M",
		name: "Trà đào cam sả",
		fullName: "Trà đào cam sả M",
		categoryId: "cat-tea",
		categoryName: "Trà & Matcha",
		basePrice: 49000,
		unit: "Ly",
		image: "",
		emoji: "🍑",
		attributes: [
			{ name: "SIZE", value: "M" },
			{ name: "Đơn vị tính", value: "Ly" },
		],
		toppings: DEMO_TRADAO_TOPPINGS,
	},
	{
		id: "demo-tradao-l",
		code: "TE01L",
		name: "Trà đào cam sả",
		fullName: "Trà đào cam sả L",
		categoryId: "cat-tea",
		categoryName: "Trà & Matcha",
		basePrice: 59000,
		unit: "Ly",
		image: "",
		emoji: "🍑",
		attributes: [
			{ name: "SIZE", value: "L" },
			{ name: "Đơn vị tính", value: "Ly" },
		],
		toppings: DEMO_TRADAO_TOPPINGS,
	},
	{
		id: "demo-trasen",
		code: "TE02",
		name: "Trà sen vàng",
		categoryId: "cat-tea",
		basePrice: 45000,
		unit: "Ly",
		image: "",
		emoji: "🌺",
	},
	{
		id: "demo-matcha",
		code: "TE03",
		name: "Trà xanh Matcha",
		categoryId: "cat-tea",
		basePrice: 45000,
		unit: "Ly",
		image: "",
		emoji: "🍵",
	},
	{
		id: "demo-trachanh",
		code: "TE04",
		name: "Trà chanh",
		categoryId: "cat-tea",
		basePrice: 29000,
		unit: "Ly",
		image: "",
		emoji: "🍋",
	},
	{
		id: "demo-tramangcau",
		code: "TE05",
		name: "Trà mãng cầu",
		categoryId: "cat-tea",
		basePrice: 45000,
		unit: "Ly",
		image: "",
		emoji: "🍈",
	},
	{
		id: "demo-croissant",
		code: "BA01",
		name: "Croissant bơ Pháp",
		categoryId: "cat-bakery",
		basePrice: 35000,
		unit: "Cái",
		image: "",
		emoji: "🥐",
	},
	{
		id: "demo-tiramisu",
		code: "BA02",
		name: "Tiramisu",
		categoryId: "cat-bakery",
		basePrice: 45000,
		unit: "Phần",
		image: "",
		emoji: "🍰",
	},
	{
		id: "demo-cheesecake",
		code: "BA03",
		name: "Cheesecake chanh dây",
		categoryId: "cat-bakery",
		basePrice: 45000,
		unit: "Phần",
		image: "",
		emoji: "🧀",
	},
	{
		id: "demo-banhmi",
		code: "FO01",
		name: "Bánh mì chảo",
		categoryId: "cat-food",
		basePrice: 55000,
		unit: "Phần",
		image: "",
		emoji: "🍳",
	},
	{
		id: "demo-comga",
		code: "FO02",
		name: "Cơm gà Hội An",
		categoryId: "cat-food",
		basePrice: 65000,
		unit: "Phần",
		image: "",
		emoji: "🍗",
	},
	{
		id: "demo-miy",
		code: "FO03",
		name: "Mì Ý sốt bò băm",
		categoryId: "cat-food",
		basePrice: 65000,
		unit: "Phần",
		image: "",
		emoji: "🍝",
	},
	{
		id: "demo-suoi",
		code: "OT01",
		name: "Nước suối",
		categoryId: "cat-other",
		basePrice: 15000,
		unit: "Chai",
		image: "",
		emoji: "💧",
	},
	{
		id: "demo-khancu",
		code: "OT02",
		name: "Khăn lạnh",
		categoryId: "cat-other",
		basePrice: 5000,
		unit: "Cái",
		image: "",
		emoji: "🧻",
	},
];

/* ------------------------------------------------------------------ */
/* Catalog service                                                     */
/* ------------------------------------------------------------------ */

function buildProductMap(products) {
	const map = new Map();
	for (const product of products) {
		map.set(String(product.id), product);
		if (product.code) map.set(String(product.code), product);
	}
	return map;
}

function variantLabel(product) {
	const attributes = (product.attributes || [])
		.map(attribute => attribute.value)
		.filter(Boolean);
	if (attributes.length) return attributes.join(" · ");
	if (product.fullName && product.fullName !== product.name) {
		return product.fullName;
	}
	return product.code || product.name;
}

// Bảng giá suy ra từ tên danh mục lá, ví dụ T_BML / CF_BML → BML.
function priceBookName(category) {
	if (!category) return "";
	const name = String(category.name || "").trim();
	const match = name.match(/^[A-Z0-9]+_([A-Z0-9]+)$/i);
	return match ? match[1].toUpperCase() : name;
}

/**
 * Tên "họ món" để gộp các cách viết khác nhau của cùng một món:
 * Americano / Americano Nóng / Hot Americano → americano;
 * Bạc Sỉu / Bạc Xỉu → bac xiu.
 */
function productFamilyKey(name) {
	return normalizeText(name)
		.replace(/\bsiu\b/g, "xiu")
		.replace(/^hot\s+/, "")
		.replace(/\s+nong$/, "")
		.replace(/\s+/g, " ")
		.trim();
}

// Phiên bản nóng hay đá của món, dùng làm thuộc tính khi gộp 2 phiên bản.
function temperatureOf(name) {
	const value = String(name || "").trim();
	if (/^hot\s+/i.test(value) || /\s+nóng$/i.test(value)) return "Nóng";
	return "Đá";
}

/**
 * Gộp các sản phẩm KiotViet trùng tên (kể cả khác danh mục / bảng giá)
 * thành một ô món duy nhất trên lưới POS. Mỗi biến thể vẫn giữ productId
 * riêng để gửi đơn sang FNB đúng giá gốc.
 */
function groupCatalogProducts(products, categories = []) {
	const categoryById = new Map(
		categories.map(category => [String(category.id), category]),
	);
	const groups = new Map();
	for (const product of products) {
		const key = productFamilyKey(product.name);
		if (!groups.has(key)) groups.set(key, []);
		groups.get(key).push(product);
	}

	const grouped = [];
	for (const list of groups.values()) {
		const sorted = [...list].sort((a, b) => a.basePrice - b.basePrice);
		const base = sorted[0];
		if (!base) continue;
		const image =
			sorted.map(variant => variant.image).find(url => Boolean(url)) || "";
		const categoryIds = [
			...new Set(sorted.map(variant => String(variant.categoryId))),
		];
		// Có cả bản nóng và bản đá → gộp chung một ô, thêm thuộc tính Nhiệt độ.
		const mergedTemperature =
			sorted.some(product => temperatureOf(product.name) === "Nóng") &&
			sorted.some(product => temperatureOf(product.name) === "Đá");

		let displayName = base.name;
		if (mergedTemperature) {
			const iced = sorted.find(product => temperatureOf(product.name) === "Đá");
			if (iced) displayName = iced.name;
		} else {
			const preferred = sorted.find(product => !/^hot\s+/i.test(product.name));
			if (preferred) displayName = preferred.name;
		}

		// Nhãn chỉ hiển thị phân loại (S/M/L, Nóng/Đá…). Cùng nhãn + cùng giá
		// là trùng hoàn toàn nên chỉ giữ một; cùng nhãn khác giá (khác bảng
		// giá) vẫn giữ để chọn đúng mặt hàng, giá đã hiển thị riêng trên món.
		const seenVariants = new Set();
		const variants = [];
		for (const variant of sorted) {
			const attributes = Array.isArray(variant.attributes)
				? [...variant.attributes]
				: [];
			if (mergedTemperature) {
				attributes.push({
					name: "Nhiệt độ",
					value: temperatureOf(variant.name),
				});
			}
			const label = attributes.length
				? attributes
						.map(attribute => attribute.value)
						.filter(Boolean)
						.join(" · ")
				: variantLabel(variant);
			const dedupeKey = `${label}|${Math.round(Number(variant.basePrice) || 0)}`;
			if (seenVariants.has(dedupeKey)) continue;
			seenVariants.add(dedupeKey);
			variants.push({
				id: variant.id,
				code: variant.code,
				name: variant.name,
				fullName: variant.fullName,
				basePrice: variant.basePrice,
				unit: variant.unit,
				categoryId: variant.categoryId,
				image: variant.image || image,
				attributes,
				label,
				toppings: variant.toppings || [],
			});
		}

		// Cùng nhãn phân loại nhưng khác bảng giá (S · BMC và S · CT) thì thêm
		// tên bảng giá vào nhãn để giỏ/bill phân biệt được, không lộ giá gốc.
		const labelCounts = new Map();
		for (const variant of variants) {
			labelCounts.set(variant.label, (labelCounts.get(variant.label) || 0) + 1);
		}
		for (const variant of variants) {
			if ((labelCounts.get(variant.label) || 0) < 2) continue;
			const book = priceBookName(categoryById.get(String(variant.categoryId)));
			if (book) variant.label = `${variant.label} · ${book}`;
		}

		grouped.push({
			...base,
			name: displayName,
			image,
			basePrice: variants[0].basePrice,
			maxPrice: variants[variants.length - 1].basePrice,
			variantCount: variants.length,
			hasVariants: variants.length > 1,
			categoryIds,
			variants,
		});
	}
	return grouped;
}

async function getCatalog(force = false) {
	const now = Date.now();
	if (
		!force &&
		catalogCache.data &&
		now - catalogCache.fetchedAt < 5 * 60_000
	) {
		return catalogCache.data;
	}

	let source = "demo";
	let categories = DEMO_CATEGORIES;
	let products = DEMO_PRODUCTS;
	let error = "";

	if (kiotvietEnabled()) {
		try {
			const [fetchedCategories, fetchedProducts] = await Promise.all([
				fetchKiotVietCategories(),
				fetchKiotVietProducts(),
			]);
			if (fetchedProducts.length) {
				categories = fetchedCategories.length
					? fetchedCategories
					: DEMO_CATEGORIES;
				products = fetchedProducts;
				source = "kiotviet";
				error = "";
			} else {
				error = "KiotViet không trả về sản phẩm nào.";
			}
		} catch (err) {
			error = err.message;
			console.warn("[catalog] Fallback demo:", err.message);
			// Giữ danh mục KiotViet đã tải trước đó để giá gốc vẫn là nguồn
			// xác thực khi API tạm thời lỗi, tránh rơi về giá do client gửi.
			if (catalogCache.data && catalogCache.source === "kiotviet") {
				catalogCache.error = error;
				return { ...catalogCache.data, error };
			}
		}
	}

	const groupedProducts = groupCatalogProducts(products, categories);
	const data = {
		categories,
		products: groupedProducts,
		rawProductCount: products.length,
		source,
		fetchedAt: new Date().toISOString(),
		error,
	};

	catalogCache.data = data;
	catalogCache.fetchedAt = now;
	catalogCache.source = source;
	catalogCache.error = error;
	// productMap giữ toàn bộ biến thể gốc để checkout xác thực giá theo productId.
	catalogCache.productMap = buildProductMap(products);
	catalogCache.rawProducts = products;

	return data;
}

/* ------------------------------------------------------------------ */
/* Hiển thị món trên quầy — lọc theo nhóm KiotViet (cấu hình ở Admin) */
/* ------------------------------------------------------------------ */

/**
 * Trả về Set categoryId được phép hiển thị (đã gồm mọi danh mục con),
 * hoặc null khi đang ở chế độ hiển thị tất cả.
 */
function resolveVisibleCategoryIds(
	categories = [],
	mode = config.posMenuMode,
	ids = config.posVisibleCategoryIds,
) {
	if (mode !== "selected") return null;
	const list = Array.isArray(categories) ? categories : [];
	const knownIds = new Set(list.map(category => String(category.id)));
	const childrenByParent = new Map();
	for (const category of list) {
		const parentId = category.parentId == null ? "" : String(category.parentId);
		if (!childrenByParent.has(parentId)) childrenByParent.set(parentId, []);
		childrenByParent.get(parentId).push(String(category.id));
	}
	const visible = new Set();
	const addBranch = id => {
		if (visible.has(id)) return;
		visible.add(id);
		for (const childId of childrenByParent.get(id) || []) addBranch(childId);
	};
	for (const rawId of Array.isArray(ids) ? ids : []) {
		const id = String(rawId);
		if (knownIds.has(id)) addBranch(id);
		else visible.add(id); // giữ id cấu hình cũ nếu danh mục chưa có trong catalog tạm thời
	}
	return visible;
}

/** Catalog đã lọc theo cấu hình hiển thị món (dùng cho /api/catalog). */
function getVisibleCatalog(data) {
	const sourceData =
		data && typeof data === "object" ? data : { categories: [], products: [] };
	const categories = Array.isArray(sourceData.categories)
		? sourceData.categories
		: [];
	const visibleIds = resolveVisibleCategoryIds(categories);
	if (!visibleIds) {
		return { ...sourceData, filteredByMenu: false };
	}
	const rawProducts = Array.isArray(catalogCache.rawProducts)
		? catalogCache.rawProducts
		: null;
	let products;
	if (rawProducts) {
		const visibleRaw = rawProducts.filter(product =>
			visibleIds.has(String(product.categoryId || "")),
		);
		products = groupCatalogProducts(visibleRaw, categories);
	} else {
		products = (sourceData.products || []).filter(product =>
			(product.categoryIds || [product.categoryId]).some(id =>
				visibleIds.has(String(id)),
			),
		);
	}
	return {
		...sourceData,
		products,
		filteredByMenu: true,
	};
}

/** Dữ liệu cho trang Admin chọn nhóm/món hiển thị trên quầy. */
async function buildMenuVisibilityView() {
	const data = await getCatalog(false);
	const categories = Array.isArray(data.categories) ? data.categories : [];
	const rawProducts = Array.isArray(catalogCache.rawProducts)
		? catalogCache.rawProducts
		: [];
	const byId = new Map(
		categories.map(category => [String(category.id), category]),
	);
	const childrenByParent = new Map();
	for (const category of categories) {
		const parentId = category.parentId == null ? "" : String(category.parentId);
		if (!childrenByParent.has(parentId)) childrenByParent.set(parentId, []);
		childrenByParent.get(parentId).push(String(category.id));
	}
	const collectBranch = (categoryId, acc = new Set()) => {
		const key = String(categoryId);
		if (!acc.has(key)) {
			acc.add(key);
			for (const childId of childrenByParent.get(key) || [])
				collectBranch(childId, acc);
		}
		return acc;
	};
	const productIdsByCategory = new Map();
	for (const product of rawProducts) {
		const cid = String(product.categoryId || "");
		if (!productIdsByCategory.has(cid))
			productIdsByCategory.set(cid, new Set());
		productIdsByCategory.get(cid).add(String(product.id));
	}
	const countFor = ids => {
		const set = new Set();
		for (const id of ids) {
			for (const pid of productIdsByCategory.get(String(id)) || [])
				set.add(pid);
		}
		return set.size;
	};
	const roots = categories.filter(category => {
		const parentId = category.parentId == null ? "" : String(category.parentId);
		return !parentId || !byId.has(parentId);
	});
	const groupMap = new Map();
	for (const root of roots) {
		const key = normalizeText(root.name) || String(root.id);
		if (!groupMap.has(key))
			groupMap.set(key, { key, name: root.name, rootIds: [] });
		groupMap.get(key).rootIds.push(String(root.id));
	}
	const groups = [];
	for (const group of groupMap.values()) {
		const allIds = new Set();
		for (const rootId of group.rootIds) collectBranch(rootId, allIds);
		const productCount = countFor(allIds);
		if (!productCount) continue;
		const subMap = new Map();
		for (const rootId of group.rootIds) {
			for (const childId of childrenByParent.get(rootId) || []) {
				const child = byId.get(childId);
				if (!child) continue;
				const subKey = normalizeText(child.name) || childId;
				if (!subMap.has(subKey)) {
					subMap.set(subKey, {
						key: `${group.key}::${subKey}`,
						name: child.name,
						categoryIds: new Set(),
					});
				}
				collectBranch(childId, subMap.get(subKey).categoryIds);
			}
		}
		const subs = [...subMap.values()]
			.map(sub => ({
				key: sub.key,
				name: sub.name,
				categoryIds: [...sub.categoryIds],
				productCount: countFor(sub.categoryIds),
			}))
			.filter(sub => sub.productCount > 0)
			.sort((a, b) => a.name.localeCompare(b.name, "vi"));
		groups.push({
			key: group.key,
			name: group.name,
			categoryIds: [...allIds],
			productCount,
			subs,
		});
	}
	groups.sort((a, b) => a.name.localeCompare(b.name, "vi"));
	const visibleIds = resolveVisibleCategoryIds(categories);
	const visibleProducts = visibleIds
		? rawProducts.filter(product =>
				visibleIds.has(String(product.categoryId || "")),
			).length
		: rawProducts.length;
	return {
		mode: config.posMenuMode === "selected" ? "selected" : "all",
		visibleCategoryIds:
			config.posMenuMode === "selected"
				? [...(visibleIds || [])]
				: [...(config.posVisibleCategoryIds || [])],
		menuRevision: Number(config.menuRevision) || 0,
		source: data.source,
		catalogError: data.error || "",
		totalProducts: rawProducts.length,
		visibleProducts,
		groups,
	};
}

const INVENTORY_BACKUP_PATH = path.join(DATA_DIR, "inventory.json");
const INVENTORY_MAX_QTY = 1000000;

function inventoryInfo(row) {
	if (!row) return { tracked: false, stockQty: null, minStock: 0 };
	return {
		tracked: Boolean(row.trackStock),
		stockQty: row.trackStock ? Number(row.stockQty) || 0 : null,
		minStock: Number(row.minStock) || 0,
	};
}

function decorateCatalogWithInventory(data, rows) {
	const byId = new Map((rows || []).map(row => [String(row.productId), row]));
	const decorateTopping = topping => {
		if (!topping || typeof topping !== "object") return topping;
		const id = String(topping.id || topping.productId || "");
		return { ...topping, inventory: inventoryInfo(byId.get(id)) };
	};
	const products = (data.products || []).map(product => {
		const variants = (product.variants || []).map(variant => ({
			...variant,
			toppings: Array.isArray(variant.toppings)
				? variant.toppings.map(decorateTopping)
				: variant.toppings,
			inventory: inventoryInfo(byId.get(String(variant.id))),
		}));
		return {
			...product,
			variants,
			inventory: variants[0]?.inventory || inventoryInfo(null),
		};
	});
	return { ...data, products };
}

async function readInventoryRows() {
	if (!db.isAvailable()) return [];
	try {
		return await db.listInventory();
	} catch (error) {
		console.warn("[inventory] list failed:", error.message);
		return [];
	}
}

async function writeInventoryBackup() {
	// Tồn kho lưu trong MySQL (bảng product_inventory); không ghi file JSON dự phòng nữa.
}

function inventorySkusFromCatalog(data) {
	const skus = [];
	const resolveCategoryMarkup = buildCategoryMarkupResolver(data.categories);
	for (const product of data.products || []) {
		const rawVariants =
			Array.isArray(product.variants) && product.variants.length
				? product.variants
				: [
						{
							id: product.id,
							code: product.code,
							name: product.name,
							basePrice: product.basePrice,
							unit: product.unit,
							label: product.name,
							image: product.image,
						},
					];
		for (const variant of rawVariants) {
			const id = String(variant.id || "");
			if (!id) continue;
			const basePrice = Number(variant.basePrice) || 0;
			const categoryId = String(
				variant.categoryId ||
					product.categoryId ||
					(product.categoryIds && product.categoryIds[0]) ||
					"",
			);
			const markupPercent = resolveCategoryMarkup(categoryId);
			skus.push({
				productId: id,
				familyId: String(product.id),
				familyName: product.name,
				name: variant.name || product.name,
				label: variant.label || "",
				variantCount: rawVariants.length,
				code: variant.code || product.code || "",
				unit: variant.unit || product.unit || "",
				image: variant.image || product.image || "",
				categoryIds: Array.isArray(product.categoryIds)
					? product.categoryIds
					: [product.categoryId].filter(Boolean),
				categoryId,
				basePrice,
				markupPercent,
				customerPrice: roundVnd(
					basePrice * markupFactorForPercent(markupPercent),
				),
			});
		}
	}
	return skus;
}

async function buildInventoryView() {
	const catalog = await getCatalog(false);
	const rows = await readInventoryRows();
	const rowMap = new Map(rows.map(row => [String(row.productId), row]));
	const items = [];
	const seen = new Set();
	for (const sku of inventorySkusFromCatalog(catalog)) {
		if (seen.has(sku.productId)) continue;
		seen.add(sku.productId);
		const row = rowMap.get(sku.productId);
		items.push({
			...sku,
			tracked: Boolean(row && row.trackStock),
			hasRecord: Boolean(row),
			stockQty: row ? Number(row.stockQty) || 0 : 0,
			minStock: row ? Number(row.minStock) || 0 : 5,
			updatedAt: row ? row.updatedAt : null,
			updatedBy: row ? row.updatedBy : "",
			inCatalog: true,
		});
	}
	for (const row of rows) {
		if (seen.has(String(row.productId))) continue;
		items.push({
			productId: String(row.productId),
			familyId: String(row.productId),
			familyName: row.productName || row.productId,
			name: row.productName || row.productId,
			label: "",
			variantCount: 1,
			code: row.productCode || "",
			unit: row.unit || "",
			image: "",
			categoryIds: [],
			basePrice: null,
			customerPrice: null,
			tracked: Boolean(row.trackStock),
			hasRecord: true,
			stockQty: Number(row.stockQty) || 0,
			minStock: Number(row.minStock) || 0,
			updatedAt: row.updatedAt,
			updatedBy: row.updatedBy,
			inCatalog: false,
		});
	}
	items.sort(
		(a, b) =>
			a.familyName.localeCompare(b.familyName, "vi") ||
			a.name.localeCompare(b.name, "vi") ||
			a.label.localeCompare(b.label, "vi"),
	);

	const summary = {
		totalSkus: items.length,
		trackedSkus: 0,
		untrackedSkus: 0,
		outOfStock: 0,
		lowStock: 0,
		inStock: 0,
		totalUnits: 0,
	};
	for (const item of items) {
		if (!item.tracked) {
			summary.untrackedSkus += 1;
			continue;
		}
		summary.trackedSkus += 1;
		const qty = Number(item.stockQty) || 0;
		summary.totalUnits += Math.max(0, qty);
		if (qty <= 0) summary.outOfStock += 1;
		else if (qty <= (Number(item.minStock) || 0)) summary.lowStock += 1;
		else summary.inStock += 1;
	}

	return {
		ok: true,
		source: catalog.source,
		fetchedAt: catalog.fetchedAt,
		catalogError: catalog.error || "",
		database: db.status(),
		items,
		summary,
	};
}

/* ------------------------------------------------------------------ */
/* Invoice storage (per month JSON + CSV)                              */
/* ------------------------------------------------------------------ */

let storageQueue = Promise.resolve();

function enqueueStorage(task) {
	const run = storageQueue.then(task, task);
	storageQueue = run.catch(() => {});
	return run;
}

function monthDir(key) {
	return path.join(DATA_DIR, key);
}

function invoicesJsonPath(key) {
	return path.join(monthDir(key), "invoices.json");
}

function invoicesCsvPath(key) {
	return path.join(monthDir(key), "invoices.csv");
}

async function readMonthInvoices(key, { includeDeleted = false } = {}) {
	if (!MONTH_RE.test(String(key || ""))) return [];
	let rows = [];
	if (db.isAvailable()) {
		try {
			rows = await db.listInvoicesByMonth(key);
			return includeDeleted ? rows : rows.filter(row => !row.deletedAt);
		} catch (error) {
			console.warn("[db] read invoices:", error.message);
		}
	}
	// Chỉ đọc file JSON cũ khi MySQL không khả dụng (không ghi file nữa).
	const fromJson = await readJsonFile(invoicesJsonPath(key), []);
	rows = Array.isArray(fromJson)
		? fromJson
				.filter(row => row && typeof row === "object")
				.map(row => db.normalizeInvoiceCodes(row))
		: [];
	return includeDeleted ? rows : rows.filter(row => !row.deletedAt);
}

const CSV_HEADERS = [
	"Mã hóa đơn",
	"Mã KiotViet",
	"Trạng thái",
	"Thời gian",
	"Tháng",
	"Chi nhánh",
	"Phương thức",
	"Số món",
	"Danh sách món",
	"Tổng tiền gốc",
	"Chiết khấu gốc",
	"Doanh thu gốc quán",
	"Tỷ lệ cộng (%)",
	"Tổng khách trả",
	"Tiền chia đối tác",
	"Ghi chú",
	"Nguồn",
	"Thời gian hủy",
	"Người hủy",
	"Lý do hủy",
];

function invoiceToCsvRow(invoice) {
	const itemsText = (invoice.items || [])
		.map(item => {
			const toppings = (item.toppings || [])
				.map(topping => `+${topping.name} x${topping.quantity * item.quantity}`)
				.join(", ");
			const note = item.note ? ` [${item.note}]` : "";
			return `${item.name} x${item.quantity}${toppings ? ` (${toppings})` : ""}${note}`;
		})
		.join("; ");
	const deletedByLabel =
		invoice.deletedByName ||
		(invoice.deletedBy ? roleLabel(invoice.deletedBy) : "");
	return [
		invoice.code,
		invoice.kiotvietCode || "",
		invoice.deletedAt ? "Đã hủy" : "Đang tính doanh thu",
		formatDateTimeVN(invoice.createdAt),
		invoice.month,
		invoice.branchName || "",
		invoice.paymentMethod === "cash" ? "Tiền mặt" : "Chuyển khoản",
		(invoice.items || []).reduce((sum, item) => sum + item.quantity, 0),
		itemsText,
		invoice.baseTotal,
		invoice.discountBase,
		invoice.baseAfterDiscount,
		invoice.markupPercent,
		invoice.customerTotal,
		invoice.partnerShare,
		invoice.note || invoice.kiotvietDescription || "",
		invoice.source === "kiotviet"
			? "KiotViet"
			: invoice.kiotvietSyncStatus === "error"
				? "Nội bộ (lỗi đồng bộ KiotViet)"
				: "Nội bộ (chờ đồng bộ KiotViet)",
		invoice.deletedAt ? formatDateTimeVN(invoice.deletedAt) : "",
		invoice.deletedAt ? deletedByLabel : "",
		invoice.deletedAt ? invoice.deleteReason || "" : "",
	];
}

async function writeMonthCsv(key, invoices) {
	// CSV/Excel đối soát gồm cả hóa đơn đang tính doanh thu và hóa đơn đã hủy (cột Trạng thái).
	const rows = (invoices || []).slice();
	const csv = buildCsv(CSV_HEADERS, rows.map(invoiceToCsvRow));
	await ensureDir(monthDir(key));
	await fsp.writeFile(invoicesCsvPath(key), `\uFEFF${csv}`, "utf8");
}

async function saveInvoice(invoice) {
	if (!db.isAvailable()) {
		throw new Error(
			"MySQL chưa sẵn sàng để lưu hóa đơn (hệ thống không còn lưu bằng file JSON).",
		);
	}
	await db.saveInvoiceRecord(invoice);
	return invoice;
}

async function listAvailableMonths() {
	const current = monthKey();
	const months = new Set([current]);
	if (db.isAvailable()) {
		try {
			for (const key of await db.listInvoiceMonths()) months.add(key);
		} catch (error) {
			console.warn("[db] list months:", error.message);
		}
	}
	try {
		const entries = await fsp.readdir(DATA_DIR, { withFileTypes: true });
		for (const entry of entries) {
			if (entry.isDirectory() && MONTH_RE.test(entry.name))
				months.add(entry.name);
		}
	} catch (error) {
		if (error.code !== "ENOENT")
			console.warn("[storage] list months:", error.message);
	}
	return Array.from(months).sort((a, b) => (a < b ? 1 : -1));
}

async function findInvoiceById(id, key) {
	if (!id) return null;
	if (db.isAvailable()) {
		try {
			const found = await db.findInvoiceRecord(id);
			if (found) return found;
		} catch (error) {
			console.warn("[db] find invoice:", error.message);
		}
	}
	if (key && MONTH_RE.test(String(key))) {
		const rows = await readMonthInvoices(key, { includeDeleted: true });
		const found = rows.find(row => String(row.id) === String(id));
		if (found) return found;
	}
	const months = await listAvailableMonths();
	for (const month of months) {
		const rows = await readMonthInvoices(month, { includeDeleted: true });
		const found = rows.find(row => String(row.id) === String(id));
		if (found) return found;
	}
	return null;
}

/* ------------------------------------------------------------------ */
/* Pricing engine (single source of truth)                             */
/* ------------------------------------------------------------------ */

function markupFactorForPercent(percent) {
	const markup = clamp(toNumber(percent, 0), 0, 200);
	return 1 + markup / 100;
}

/**
 * Trả về hàm tra tỷ lệ cộng thêm theo categoryId (danh mục KiotViet):
 * ưu tiên chính danh mục → danh mục cha → markupPercent chung.
 */
function buildCategoryMarkupResolver(
	categories = [],
	markupByCategory = config.markupByCategory,
	fallbackPercent = config.markupPercent,
) {
	const categoryMap = new Map(
		(Array.isArray(categories) ? categories : []).map(category => [
			String(category.id),
			category,
		]),
	);
	const overrides =
		markupByCategory && typeof markupByCategory === "object"
			? markupByCategory
			: {};
	const globalMarkup = clamp(toNumber(fallbackPercent, 0), 0, 200);
	return function resolveCategoryMarkup(categoryId) {
		let current = categoryId == null ? "" : String(categoryId).trim();
		const seen = new Set();
		while (current && !seen.has(current)) {
			seen.add(current);
			if (Object.prototype.hasOwnProperty.call(overrides, current)) {
				const value = Number(overrides[current]);
				if (Number.isFinite(value)) return clamp(value, 0, 200);
			}
			const category = categoryMap.get(current);
			const parentId =
				category && category.parentId != null ? String(category.parentId) : "";
			current = parentId;
		}
		return globalMarkup;
	};
}

/**
 * - baseTotal: tổng theo giá gốc của quán.
 * - customerGoods: tổng theo giá đã cộng markup (làm tròn từng đơn giá).
 * - markupPercent: tỷ lệ chung; từng dòng/món thêm có thể dùng tỷ lệ danh mục riêng
 *   (lưu `markupPercent` trên từng item/topping).
 * - customerDiscount: scaleDiscount = true => chiết khấu gốc được nhân cùng tỷ lệ
 *   (nếu mọi dòng cùng tỷ lệ thì đúng factor; nếu khác nhau thì theo hệ số bình quân).
 * - customerTotal: khách thực trả.
 * - partnerShare: phần chênh lệch đối tác hưởng.
 */
function computeInvoiceTotals(
	items,
	discountBaseInput,
	markupPercent,
	scaleDiscount,
	resolveCategoryMarkup,
) {
	const markup = clamp(toNumber(markupPercent, 0), 0, 200);
	const resolveMarkup =
		typeof resolveCategoryMarkup === "function"
			? resolveCategoryMarkup
			: () => markup;

	let baseTotal = 0;
	let customerGoods = 0;

	const lines = items.map(item => {
		const quantity = Math.max(1, Math.round(toNumber(item.quantity, 1)));
		const basePrice = Math.max(0, roundVnd(item.basePrice));
		const itemCategoryId =
			item.categoryId == null ? "" : String(item.categoryId);
		const itemMarkup = clamp(
			toNumber(resolveMarkup(itemCategoryId), markup),
			0,
			200,
		);
		const itemFactor = 1 + itemMarkup / 100;
		const mainCustomer = Math.max(0, Math.round(basePrice * itemFactor));

		const toppings = (Array.isArray(item.toppings) ? item.toppings : []).map(
			topping => {
				const toppingQuantity = Math.max(
					1,
					Math.round(toNumber(topping.quantity, 1)),
				);
				const toppingBasePrice = Math.max(0, roundVnd(topping.basePrice));
				const toppingCategoryId = topping.categoryId
					? String(topping.categoryId)
					: itemCategoryId;
				const toppingMarkup = clamp(
					toNumber(resolveMarkup(toppingCategoryId), markup),
					0,
					200,
				);
				const toppingFactor = 1 + toppingMarkup / 100;
				const customerPrice = Math.max(
					0,
					Math.round(toppingBasePrice * toppingFactor),
				);
				return {
					...topping,
					quantity: toppingQuantity,
					basePrice: toppingBasePrice,
					customerPrice,
					markupPercent: toppingMarkup,
				};
			},
		);

		const toppingBasePerUnit = toppings.reduce(
			(sum, topping) => sum + topping.basePrice * topping.quantity,
			0,
		);
		const toppingCustomerPerUnit = toppings.reduce(
			(sum, topping) => sum + topping.customerPrice * topping.quantity,
			0,
		);

		const unitBase = basePrice + toppingBasePerUnit;
		const unitCustomer = mainCustomer + toppingCustomerPerUnit;
		const lineBase = unitBase * quantity;
		const lineCustomer = unitCustomer * quantity;
		baseTotal += lineBase;
		customerGoods += lineCustomer;
		return {
			...item,
			quantity,
			categoryId: itemCategoryId,
			basePrice,
			markupPercent: itemMarkup,
			mainCustomer,
			toppings,
			unitBase,
			unitCustomer,
			lineBase,
			lineCustomer,
		};
	});

	const discountBase = clamp(roundVnd(discountBaseInput), 0, baseTotal);
	const baseAfterDiscount = baseTotal - discountBase;
	let discountFactor = 1 + markup / 100;
	const usedMarkups = [...new Set(lines.map(line => line.markupPercent))];
	if (usedMarkups.length === 1) {
		discountFactor = 1 + usedMarkups[0] / 100;
	} else if (baseTotal > 0) {
		discountFactor = customerGoods / baseTotal;
	}
	const customerDiscount = scaleDiscount
		? Math.min(customerGoods, Math.round(discountBase * discountFactor))
		: Math.min(customerGoods, discountBase);
	const customerTotal = Math.max(0, customerGoods - customerDiscount);
	const partnerShare = Math.max(0, customerTotal - baseAfterDiscount);

	return {
		lines,
		markupPercent: markup,
		scaleDiscount: Boolean(scaleDiscount),
		baseTotal,
		discountBase,
		baseAfterDiscount,
		customerGoods,
		customerDiscount,
		customerTotal,
		partnerShare,
	};
}

/* ------------------------------------------------------------------ */
/* Admin auth                                                          */
/* ------------------------------------------------------------------ */

const loginAttempts = new Map();
const TOKEN_TTL_MS = 8 * 60 * 60 * 1000;
// "Ghi nhớ đăng nhập" trên thiết bị POS/quản trị: 30 ngày; vẫn bị vô hiệu khi đổi mật khẩu/khóa/xóa tài khoản.
const REMEMBER_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const AUTH_ROLES = ["admin", "manager", "staff"];
const USER_ROLE_LABELS = {
	admin: "Quản trị viên",
	manager: "Quản lý",
	staff: "Nhân viên ca",
};
const AUTH_SECRET_SETTING_KEY = "auth_secret";

// Danh sách chức năng có thể bật/tắt theo từng tài khoản (admin luôn có toàn quyền).
// defaultRoles: vai trò mặc định được bật chức năng đó khi chưa có tùy chỉnh riêng.
const PERMISSION_DEFS = [
	{
		key: "overview.view",
		group: "Tổng quan & hóa đơn",
		label: "Xem tổng quan kinh doanh",
		description:
			"Trang Tổng quan: KPI doanh thu, hóa đơn trong tháng và cấu hình nhanh.",
		defaultRoles: [],
	},
	{
		key: "invoices.view",
		group: "Tổng quan & hóa đơn",
		label: "Xem hóa đơn & xuất báo cáo",
		description:
			"Mở trang Quản lý hóa đơn, xem thống kê tháng và xuất file CSV.",
		defaultRoles: ["manager"],
	},
	{
		key: "invoices.delete",
		group: "Tổng quan & hóa đơn",
		label: "Hủy hóa đơn",
		description:
			"Hủy hóa đơn khỏi doanh thu nhưng vẫn giữ dữ liệu để đối soát (cần quyền xem hóa đơn).",
		defaultRoles: ["manager"],
	},
	{
		key: "invoices.edit_payment",
		group: "Tổng quan & hóa đơn",
		label: "Sửa phương thức thanh toán",
		description:
			"Đổi Tiền mặt ↔ Chuyển khoản sau khi thanh toán; lưu lịch sử người sửa, thời gian và lý do (cần quyền xem hóa đơn).",
		defaultRoles: ["manager"],
	},
	{
		key: "invoices.push",
		group: "Tổng quan & hóa đơn",
		label: "Đẩy hóa đơn lên KiotViet",
		description:
			"Đẩy thủ công hóa đơn đang chờ đồng bộ lên KiotViet FNB (cần quyền xem hóa đơn).",
		defaultRoles: ["manager"],
	},
	{
		key: "invoices.restore",
		group: "Tổng quan & hóa đơn",
		label: "Khôi phục hóa đơn đã hủy",
		description:
			"Khôi phục hóa đơn đã xóa mềm trở lại báo cáo doanh thu (cần quyền xem hóa đơn).",
		defaultRoles: [],
	},
	{
		key: "inventory.view",
		group: "Vận hành",
		label: "Xem tồn kho",
		description: "Xem danh sách món và tình trạng tồn kho hiện tại.",
		defaultRoles: [],
	},
	{
		key: "inventory.edit",
		group: "Vận hành",
		label: "Cập nhật tồn kho",
		description: "Theo dõi, sửa số lượng tồn kho và ngừng theo dõi món.",
		defaultRoles: [],
	},
	{
		key: "customer_display.manage",
		group: "Vận hành",
		label: "Quản lý màn hình khách",
		description:
			"Xem, tải lên và xóa ảnh chờ / ảnh đơn hàng trên màn hình phụ.",
		defaultRoles: [],
	},
	{
		key: "settings.operations",
		group: "Cấu hình & máy in",
		label: "Thiết lập vận hành",
		description:
			"Thông tin quán, bàn/thẻ, khuyến mãi, ngân hàng VietQR và món hiển thị (không gồm cấu hình giá và KiotViet).",
		defaultRoles: ["manager"],
	},
	{
		key: "settings.manage",
		group: "Cấu hình & máy in",
		label: "Thiết lập chung (đầy đủ)",
		description:
			"Cấu hình giá, KiotViet, thông tin quán, bàn/thẻ, khuyến mãi, ngân hàng, món hiển thị và cơ sở dữ liệu.",
		defaultRoles: [],
	},
	{
		key: "templates.manage",
		group: "Cấu hình & máy in",
		label: "Chỉnh sửa mẫu in K80",
		description: "Mở trình chỉnh sửa mẫu in và báo cáo cuối ngày.",
		defaultRoles: [],
	},
	{
		key: "printer.manage",
		group: "Cấu hình & máy in",
		label: "Cài đặt máy in K80",
		description:
			"Mở Cài đặt máy in trên quầy thu ngân / trang quản trị và đổi máy chủ POS.",
		defaultRoles: [],
	},
	{
		key: "users.manage",
		group: "Quản trị hệ thống",
		label: "Quản lý người dùng",
		description:
			"Thêm, sửa, khóa/mở khóa hoặc xóa tài khoản (không quản lý tài khoản quản trị viên).",
		defaultRoles: [],
	},
	{
		key: "permissions.manage",
		group: "Quản trị hệ thống",
		label: "Phân quyền người dùng",
		description:
			"Bật/tắt quyền từng chức năng cho tài khoản. Chỉ quản trị viên mới có quyền này.",
		defaultRoles: [],
		adminOnly: true,
	},
];
const ALL_PERMISSION_KEYS = PERMISSION_DEFS.map(def => def.key);
const PERMISSION_DEF_BY_KEY = new Map(
	PERMISSION_DEFS.map(def => [def.key, def]),
);

function roleDefaultPermissions(role) {
	const result = {};
	const safeRole = AUTH_ROLES.includes(role) ? role : "staff";
	for (const def of PERMISSION_DEFS) {
		if (safeRole === "admin") result[def.key] = true;
		else if (def.adminOnly) result[def.key] = false;
		else result[def.key] = (def.defaultRoles || []).includes(safeRole);
	}
	return result;
}

function normalizePermissionOverrides(raw) {
	let source = raw;
	if (typeof source === "string") {
		try {
			source = JSON.parse(source);
		} catch (_error) {
			source = null;
		}
	}
	const result = {};
	if (!source || typeof source !== "object" || Array.isArray(source)) {
		return result;
	}
	for (const def of PERMISSION_DEFS) {
		if (def.adminOnly) continue;
		if (typeof source[def.key] === "boolean") {
			result[def.key] = source[def.key];
		}
	}
	return result;
}

function effectivePermissionsForUser(user) {
	const defaults = roleDefaultPermissions(user && user.role);
	if (user && user.role === "admin") return defaults;
	const overrides = normalizePermissionOverrides(user && user.permissions);
	const result = {};
	for (const def of PERMISSION_DEFS) {
		if (def.adminOnly) {
			result[def.key] = false;
			continue;
		}
		result[def.key] = Object.prototype.hasOwnProperty.call(overrides, def.key)
			? overrides[def.key]
			: defaults[def.key];
	}
	return result;
}

function roleLabel(role) {
	return USER_ROLE_LABELS[role] || "Người dùng";
}

function publicUser(user) {
	if (!user) return null;
	return {
		id: Number(user.id),
		username: String(user.username || ""),
		displayName: String(user.displayName || ""),
		role: user.role,
		roleLabel: roleLabel(user.role),
		isActive: Boolean(user.isActive),
		note: String(user.note || ""),
		permissions: effectivePermissionsForUser(user),
		permissionOverrides:
			user.role === "admin"
				? {}
				: normalizePermissionOverrides(user.permissions),
		lastLoginAt: user.lastLoginAt || null,
		createdAt: user.createdAt || null,
		updatedAt: user.updatedAt || null,
	};
}

function hashPassword(password) {
	const salt = crypto.randomBytes(16).toString("hex");
	const hash = crypto.scryptSync(String(password), salt, 64).toString("hex");
	return `scrypt$${salt}$${hash}`;
}

function verifyPassword(password, stored) {
	const parts = String(stored || "").split("$");
	if (parts.length !== 3 || parts[0] !== "scrypt") return false;
	try {
		const salt = parts[1];
		const expected = Buffer.from(parts[2], "hex");
		if (!salt || !expected.length) return false;
		const actual = crypto.scryptSync(String(password), salt, expected.length);
		return (
			actual.length === expected.length &&
			crypto.timingSafeEqual(actual, expected)
		);
	} catch (_error) {
		return false;
	}
}

function passwordVersion(user) {
	return crypto
		.createHash("sha256")
		.update(String((user && user.passwordHash) || ""))
		.digest("hex")
		.slice(0, 16);
}

async function initAuth() {
	if (!db.isAvailable()) return;
	const storedSecret = await db.getSetting(AUTH_SECRET_SETTING_KEY, null);
	if (typeof storedSecret === "string" && storedSecret.length >= 32) {
		authSecret = storedSecret;
	} else {
		authSecret = crypto.randomBytes(48).toString("hex");
		await db.setSetting(AUTH_SECRET_SETTING_KEY, authSecret);
	}

	const users = await db.listUsers({ includeSecret: true });
	if (!users.length) {
		await db.createUser({
			username: "admin",
			displayName: "Quản trị viên",
			passwordHash: hashPassword(LEGACY_SEED_PASSWORDS.admin),
			role: "admin",
			isActive: true,
			note: "Tài khoản quản trị (tạo từ mật khẩu cũ)",
		});
		await db.createUser({
			username: "manager",
			displayName: "Quản lý",
			passwordHash: hashPassword(LEGACY_SEED_PASSWORDS.manager),
			role: "manager",
			isActive: true,
			note: "Tài khoản quản lý (tạo từ mật khẩu cũ)",
		});
		appendAdminAudit({
			action: "users.migrate",
			role: "system",
			note: "Khởi tạo tài khoản admin/manager trong MySQL từ mật khẩu cũ",
		});
	} else {
		const byName = new Map(users.map(user => [user.username, user]));
		if (!byName.has("admin")) {
			await db.createUser({
				username: "admin",
				displayName: "Quản trị viên",
				passwordHash: hashPassword(LEGACY_SEED_PASSWORDS.admin),
				role: "admin",
				isActive: true,
				note: "Tài khoản quản trị",
			});
		}
		if (!byName.has("manager")) {
			await db.createUser({
				username: "manager",
				displayName: "Quản lý",
				passwordHash: hashPassword(LEGACY_SEED_PASSWORDS.manager),
				role: "manager",
				isActive: true,
				note: "Tài khoản quản lý",
			});
		}
	}
}

function signAuthToken(user, remember = false) {
	if (!user || user.id == null) {
		throw new Error("Thiếu tài khoản để tạo phiên đăng nhập.");
	}
	const safeRole = AUTH_ROLES.includes(user.role) ? user.role : "staff";
	const remembered = remember === true;
	const payload = {
		sub: Number(user.id),
		role: safeRole,
		username: String(user.username || ""),
		ver: passwordVersion(user),
		exp: Date.now() + (remembered ? REMEMBER_TOKEN_TTL_MS : TOKEN_TTL_MS),
		...(remembered ? { remember: true } : {}),
		nonce: crypto.randomBytes(10).toString("hex"),
	};
	const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
		"base64url",
	);
	const signature = crypto
		.createHmac("sha256", authSecret)
		.update(encoded)
		.digest("base64url");
	return `${encoded}.${signature}`;
}

function verifyAuthToken(token) {
	if (!token || typeof token !== "string") return null;
	if (!authSecret) return null;
	const parts = token.split(".");
	if (parts.length !== 2) return null;
	const [encoded, signature] = parts;
	const expected = crypto
		.createHmac("sha256", authSecret)
		.update(encoded)
		.digest("base64url");
	const a = Buffer.from(signature);
	const b = Buffer.from(expected);
	if (a.length !== b.length) return null;
	if (!crypto.timingSafeEqual(a, b)) return null;
	try {
		const payload = JSON.parse(
			Buffer.from(encoded, "base64url").toString("utf8"),
		);
		if (
			!payload ||
			payload.sub == null ||
			!AUTH_ROLES.includes(payload.role) ||
			!payload.username ||
			!payload.ver ||
			toNumber(payload.exp, 0) <= Date.now()
		) {
			return null;
		}
		return payload;
	} catch (_error) {
		return null;
	}
}

function authTokenFromRequest(req) {
	const header = (req && req.headers && req.headers.authorization) || "";
	return header.startsWith("Bearer ") ? header.slice(7).trim() : "";
}

async function authenticateRequest(req) {
	const payload = verifyAuthToken(authTokenFromRequest(req));
	if (!payload || !db.isAvailable()) return null;
	const user = await db.getUserById(payload.sub, { includeSecret: true });
	if (!user || !user.isActive) return null;
	if (user.role !== payload.role || user.username !== payload.username) {
		return null;
	}
	if (passwordVersion(user) !== payload.ver) return null;
	return { user, remember: payload.remember === true };
}

function attachAuth(req, user, remember = false) {
	req.auth = {
		id: Number(user.id),
		role: user.role,
		username: user.username,
		displayName: user.displayName,
		roleLabel: roleLabel(user.role),
		permissions: effectivePermissionsForUser(user),
		remember: remember === true,
	};
	req.authUser = user;
}

async function requireAuth(req, res, next) {
	try {
		const session = await authenticateRequest(req);
		if (!session) {
			return res.status(401).json({
				error:
					"Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.",
			});
		}
		attachAuth(req, session.user, session.remember);
		next();
	} catch (error) {
		console.warn("[auth] verify failed:", error.message);
		return res
			.status(401)
			.json({ error: "Không xác thực được phiên đăng nhập." });
	}
}

async function optionalAuth(req, _res, next) {
	try {
		const session = await authenticateRequest(req);
		if (session) attachAuth(req, session.user, session.remember);
	} catch (_error) {
		/* bỏ qua token lỗi */
	}
	next();
}

function hasPermission(req, key) {
	if (!req || !req.auth) return false;
	if (req.auth.role === "admin") return true;
	if (String(key || "").startsWith("permissions.")) return false;
	return Boolean(req.auth.permissions && req.auth.permissions[key]);
}

function hasAnyPermission(req, keys) {
	return (keys || []).some(key => hasPermission(req, key));
}

function requireRoles(...roles) {
	return (req, res, next) => {
		requireAuth(req, res, () => {
			if (!roles.includes(req.auth.role)) {
				const onlyAdmin = roles.length === 1 && roles[0] === "admin";
				return res.status(403).json({
					error: onlyAdmin
						? "Chức năng này chỉ dành cho quản trị viên (admin)."
						: "Chức năng này chỉ dành cho quản trị viên hoặc quản lý.",
				});
			}
			next();
		});
	};
}

function requirePermission(...keys) {
	return (req, res, next) => {
		requireAuth(req, res, () => {
			if (!hasAnyPermission(req, keys)) {
				return res.status(403).json({
					error: "Tài khoản chưa được cấp quyền sử dụng chức năng này.",
				});
			}
			next();
		});
	};
}

const requireAdmin = requirePermission("permissions.manage");

function auditActor(req) {
	const auth = req && req.auth;
	if (!auth) return {};
	return {
		actorId: auth.id,
		username: auth.username,
		displayName: auth.displayName,
	};
}

const ADMIN_AUDIT_PATH = path.join(DATA_DIR, "admin-audit.log");

// Nhật ký thao tác quản trị (JSONL) để đối soát: ai đăng nhập/xóa mềm/khôi phục/đổi cấu hình.
function appendAdminAudit(entry) {
	const line = `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`;
	fsp.appendFile(ADMIN_AUDIT_PATH, line, "utf8").catch(error => {
		console.warn("[audit] write failed:", error.message);
	});
}

function auditClient(req) {
	return {
		ip: req.ip || req.socket?.remoteAddress || "unknown",
		userAgent: String(req.get("user-agent") || "").slice(0, 200),
	};
}

function maskSecret(value) {
	const text = String(value || "");
	if (!text) return "";
	if (text.length <= 4) return "••••";
	return `••••••••${text.slice(-4)}`;
}

function publicConfig() {
	return {
		shopName: config.shopName,
		shopAddress: config.shopAddress,
		shopPhone: config.shopPhone,
		currency: config.currency,
		markupPercent: config.markupPercent,
		markupByCategory: { ...config.markupByCategory },
		scaleDiscount: config.scaleDiscount,
		demoMode: config.demoMode,
		menuRevision: Number(config.menuRevision) || 0,
		receipt: config.receipt,
		bank: publicBankConfig(),
		kiotviet: {
			configured: kiotvietConfigured(),
			connected: kiotvietEnabled(),
			api: "fnb",
			apiLabel: KIOTVIET_API_LABEL,
			retailer: config.kiotviet.retailer,
			branchId: config.kiotviet.branchId,
			branchName: config.kiotviet.branchName,
			soldById: config.kiotviet.soldById,
		},
	};
}

function adminSettingsPayload(auth = null) {
	const role = auth && auth.role;
	const permissionMap = (auth && auth.permissions) || {};
	const canManageSettings =
		!auth || role === "admin" || permissionMap["settings.manage"] === true;
	const base = {
		shopName: config.shopName,
		shopAddress: config.shopAddress,
		shopPhone: config.shopPhone,
		currency: config.currency,
		markupPercent: config.markupPercent,
		markupByCategory: { ...config.markupByCategory },
		scaleDiscount: config.scaleDiscount,
		demoMode: config.demoMode,
		receipt: config.receipt,
		bank: publicBankConfig(),
		database: db.status(),
	};
	if (!canManageSettings) {
		// Không có quyền cấu hình giá/KiotViet: chỉ trả thông tin cơ bản cần cho
		// Thiết lập vận hành + mẫu in, không trả cấu hình giá/credential KiotViet.
		return {
			shopName: config.shopName,
			shopAddress: config.shopAddress,
			shopPhone: config.shopPhone,
			currency: config.currency,
			receipt: config.receipt,
			bank: publicBankConfig(),
			kiotviet: {
				configured: kiotvietConfigured(),
				api: "fnb",
				apiLabel: KIOTVIET_API_LABEL,
				branchId: config.kiotviet.branchId,
				branchName: config.kiotviet.branchName,
			},
		};
	}
	return {
		...base,
		kiotviet: {
			configured: kiotvietConfigured(),
			api: "fnb",
			apiLabel: KIOTVIET_API_LABEL,
			retailer: config.kiotviet.retailer,
			clientIdMasked: maskSecret(config.kiotviet.clientId),
			clientSecretMasked: maskSecret(config.kiotviet.clientSecret),
			branchId: config.kiotviet.branchId,
			branchName: config.kiotviet.branchName,
			soldById: config.kiotviet.soldById,
		},
	};
}

/* ------------------------------------------------------------------ */
/* Express app                                                         */
/* ------------------------------------------------------------------ */

const app = express();
app.disable("x-powered-by");
app.use(cors());
app.use(express.json({ limit: "2mb" }));

app.get("/api/health", (_req, res) => {
	res.json({
		ok: true,
		service: "bao-minh-legacy-pos",
		time: new Date().toISOString(),
		month: monthKey(),
		kiotvietConfigured: kiotvietConfigured(),
		demoMode: config.demoMode,
		kiotvietApi: "fnb",
		branchId: config.kiotviet.branchId,
		database: db.status(),
	});
});

app.get("/api/config", (_req, res) => {
	res.json(publicConfig());
});

/*
 * Tải ảnh VietQR qua backend (cùng origin / CORS của POS) để in nhiệt ổn định:
 * WebView không phải phụ thuộc CORS của img.vietqr.io và ảnh SVG được chuyển
 * thành bitmap trước khi gửi máy in K80.
 */
/* ---------------- Ảnh màn hình khách (chờ / đơn hàng) ------------- */
/*
 * Lưu tại backend/data/customer-display/: tối đa 9 ảnh "waiting" (màn hình chờ,
 * đề xuất 1280×730) và 9 ảnh "order" (màn hình đơn hàng & thanh toán, 600×680).
 * Metadata trong images.json; file ảnh đặt cạnh đó. Không ghi DB.
 */
const CUSTOMER_DISPLAY_DIR = path.join(DATA_DIR, "customer-display");
const CUSTOMER_MEDIA_META_PATH = path.join(CUSTOMER_DISPLAY_DIR, "images.json");
const CUSTOMER_IMAGE_KINDS = ["waiting", "order"];
const CUSTOMER_IMAGE_MAX_PER_KIND = 9;
const CUSTOMER_IMAGE_MAX_BYTES = 8 * 1024 * 1024;
let customerImages = { waiting: [], order: [] };

function detectImageKind(buffer) {
	if (!buffer || !buffer.length) return null;
	if (
		buffer.length >= 8 &&
		buffer[0] === 0x89 &&
		buffer[1] === 0x50 &&
		buffer[2] === 0x4e &&
		buffer[3] === 0x47
	) {
		return { mime: "image/png", ext: "png" };
	}
	if (
		buffer.length >= 3 &&
		buffer[0] === 0xff &&
		buffer[1] === 0xd8 &&
		buffer[2] === 0xff
	) {
		return { mime: "image/jpeg", ext: "jpg" };
	}
	if (buffer.length >= 6) {
		const sig = buffer.subarray(0, 6).toString("ascii");
		if (sig === "GIF87a" || sig === "GIF89a") {
			return { mime: "image/gif", ext: "gif" };
		}
	}
	if (
		buffer.length >= 12 &&
		buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
		buffer.subarray(8, 12).toString("ascii") === "WEBP"
	) {
		return { mime: "image/webp", ext: "webp" };
	}
	return null;
}

function publicCustomerImage(kind, item) {
	return {
		id: item.id,
		kind,
		url: `/api/customer-display/image/${kind}/${encodeURIComponent(item.id)}`,
		version: item.createdAt,
		mime: item.mime,
		bytes: item.bytes,
		createdAt: item.createdAt,
	};
}

function publicCustomerImages() {
	return {
		waiting: customerImages.waiting.map(item =>
			publicCustomerImage("waiting", item),
		),
		order: customerImages.order.map(item => publicCustomerImage("order", item)),
	};
}

const CUSTOMER_IMAGES_SETTING_KEY = "customer_display_images";

async function writeCustomerImagesMeta() {
	// Metadata ảnh lưu trong MySQL (app_settings); file ảnh vẫn nằm trong thư mục media.
	if (!db.isAvailable()) return;
	await db.setSetting(CUSTOMER_IMAGES_SETTING_KEY, {
		waiting: customerImages.waiting,
		order: customerImages.order,
		updatedAt: new Date().toISOString(),
	});
}

async function loadCustomerImages() {
	customerImages = { waiting: [], order: [] };
	try {
		let raw = db.isAvailable()
			? await db.getSetting(CUSTOMER_IMAGES_SETTING_KEY, null)
			: null;
		if (!raw || typeof raw !== "object") {
			// Di trú một lần từ images.json cũ sang MySQL (nếu có), sau đó không ghi JSON nữa.
			const legacyMeta = await readJsonFile(CUSTOMER_MEDIA_META_PATH, null);
			if (legacyMeta && typeof legacyMeta === "object") {
				raw = legacyMeta;
				if (db.isAvailable()) {
					await db.setSetting(CUSTOMER_IMAGES_SETTING_KEY, {
						waiting: Array.isArray(legacyMeta.waiting)
							? legacyMeta.waiting
							: [],
						order: Array.isArray(legacyMeta.order) ? legacyMeta.order : [],
						updatedAt: new Date().toISOString(),
					});
				}
			}
		}
		if (raw && typeof raw === "object") {
			for (const kind of CUSTOMER_IMAGE_KINDS) {
				const list = Array.isArray(raw[kind]) ? raw[kind] : [];
				const verified = [];
				for (const item of list.slice(0, CUSTOMER_IMAGE_MAX_PER_KIND)) {
					if (!item || !item.id || !item.fileName) continue;
					const safeName = path.basename(String(item.fileName));
					try {
						const stat = await fsp.stat(
							path.join(CUSTOMER_DISPLAY_DIR, safeName),
						);
						if (!stat.isFile() || stat.size <= 0) continue;
						verified.push({
							id: String(item.id),
							fileName: safeName,
							mime: /^image\//i.test(String(item.mime || ""))
								? String(item.mime)
								: "image/png",
							bytes: stat.size,
							createdAt: String(item.createdAt || stat.mtime.toISOString()),
						});
					} catch (_error) {
						/* bỏ qua file thiếu */
					}
				}
				customerImages[kind] = verified;
			}
			return;
		}
	} catch (_error) {
		/* chưa có metadata */
	}

	// Chuyển ảnh chờ đơn cũ (waiting.json) sang danh sách waiting nếu có.
	try {
		const legacy = await readJsonFile(
			path.join(CUSTOMER_DISPLAY_DIR, "waiting.json"),
			null,
		);
		if (legacy && legacy.fileName) {
			const safeName = path.basename(String(legacy.fileName));
			const stat = await fsp.stat(path.join(CUSTOMER_DISPLAY_DIR, safeName));
			if (stat.isFile() && stat.size > 0) {
				customerImages.waiting.push({
					id: `waiting-${Date.now()}`,
					fileName: safeName,
					mime: /^image\//i.test(String(legacy.mime || ""))
						? String(legacy.mime)
						: "image/png",
					bytes: stat.size,
					createdAt: String(legacy.updatedAt || stat.mtime.toISOString()),
				});
				await writeCustomerImagesMeta();
				await fsp
					.unlink(path.join(CUSTOMER_DISPLAY_DIR, "waiting.json"))
					.catch(() => {});
			}
		}
	} catch (_error) {
		/* không có ảnh cũ */
	}
}

/* ------------- Màn hình khách (customer display) ---------------- */
/*
 * Trạng thái màn hình khách được giữ trong bộ nhớ tiến trình (không ghi DB):
 * - Màn thu ngân POST đơn đang chọn / QR thanh toán lên đây.
 * - Trang /customer (trong Presentation ở màn phụ hoặc mở trên thiết bị khác)
 *   poll GET để hiển thị. Không chứa giá gốc / thông tin đối tác.
 */
let customerDisplayState = null;

function sanitizeCustomerDisplayState(raw) {
	const source = raw && typeof raw === "object" ? raw : {};
	const money = value => Math.max(0, Math.round(toNumber(value, 0)));
	const text = (value, max) => String(value == null ? "" : value).slice(0, max);
	const mode = ["idle", "cart", "qr", "success"].includes(String(source.mode))
		? String(source.mode)
		: "cart";

	const items = (Array.isArray(source.items) ? source.items : [])
		.slice(0, 80)
		.map(item => {
			const src = item && typeof item === "object" ? item : {};
			return {
				name: text(src.name, 160),
				variant: text(src.variant, 160),
				note: text(src.note, 200),
				quantity: Math.min(
					9999,
					Math.max(0, Math.round(toNumber(src.quantity, 0))),
				),
				unitPrice: money(src.unitPrice),
				lineTotal: money(src.lineTotal),
				toppings: (Array.isArray(src.toppings) ? src.toppings : [])
					.slice(0, 40)
					.map(topping => ({
						name: text(topping && topping.name, 160),
						quantity: Math.min(
							999,
							Math.max(1, Math.round(toNumber(topping && topping.quantity, 1))),
						),
					}))
					.filter(topping => topping.name),
			};
		})
		.filter(item => item.name && item.quantity > 0);

	const qrSource =
		source.qr && typeof source.qr === "object" ? source.qr : null;
	const qr =
		mode === "qr" && qrSource
			? {
					url: text(qrSource.url, 1200),
					amount: money(qrSource.amount),
					content: text(qrSource.content, 120),
					bankName: text(qrSource.bankName, 120),
					accountNo: text(qrSource.accountNo, 60),
					accountName: text(qrSource.accountName, 120),
					label: text(qrSource.label, 120),
					note: text(qrSource.note, 320),
				}
			: null;

	return {
		mode,
		tableName: text(source.tableName, 80),
		tableKind: text(source.tableKind, 20),
		itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
		items,
		goodsTotal: money(source.goodsTotal),
		customerDiscount: money(source.customerDiscount),
		promoDiscount: money(source.promoDiscount),
		total: money(source.total),
		paidTotal: money(source.paidTotal),
		orderCode: text(source.orderCode, 60),
		qr,
		updatedAt: new Date().toISOString(),
	};
}

app.get("/api/customer-display/state", (_req, res) => {
	res.setHeader("Cache-Control", "no-store");
	res.json({ state: customerDisplayState, images: publicCustomerImages() });
});

app.get("/api/customer-display/image/:kind/:id", (req, res) => {
	const kind = String(req.params.kind || "");
	const id = String(req.params.id || "");
	if (!CUSTOMER_IMAGE_KINDS.includes(kind)) {
		return res.status(404).json({ error: "Không tìm thấy ảnh." });
	}
	const item = customerImages[kind].find(entry => entry.id === id);
	if (!item) return res.status(404).json({ error: "Không tìm thấy ảnh." });
	const filePath = path.join(CUSTOMER_DISPLAY_DIR, item.fileName);
	res.setHeader("Content-Type", item.mime);
	res.setHeader("Cache-Control", "public, max-age=3600");
	res.sendFile(filePath, error => {
		if (error && !res.headersSent) {
			res.status(404).json({ error: "Không đọc được ảnh." });
		}
	});
});

app.get(
	"/api/admin/customer-display",
	requirePermission("customer_display.manage"),
	(_req, res) => {
		res.setHeader("Cache-Control", "no-store");
		res.json({ images: publicCustomerImages() });
	},
);

app.post(
	"/api/admin/customer-display/:kind/images",
	express.raw({
		type: ["image/png", "image/jpeg", "image/webp", "image/gif"],
		limit: CUSTOMER_IMAGE_MAX_BYTES,
	}),
	requirePermission("customer_display.manage"),
	async (req, res) => {
		try {
			const kind = String(req.params.kind || "");
			if (!CUSTOMER_IMAGE_KINDS.includes(kind)) {
				return res.status(400).json({ error: "Loại ảnh không hợp lệ." });
			}
			if (customerImages[kind].length >= CUSTOMER_IMAGE_MAX_PER_KIND) {
				return res.status(409).json({
					error: `Tối đa ${CUSTOMER_IMAGE_MAX_PER_KIND} ảnh cho mục này. Hãy xóa bớt ảnh trước khi tải thêm.`,
				});
			}
			const buffer = Buffer.isBuffer(req.body) ? req.body : null;
			if (!buffer || !buffer.length) {
				return res.status(400).json({
					error: "Chưa gửi ảnh (chỉ nhận PNG, JPG, WEBP, GIF).",
				});
			}
			if (buffer.length > CUSTOMER_IMAGE_MAX_BYTES) {
				return res.status(413).json({ error: "Ảnh vượt quá 8MB." });
			}
			const detected = detectImageKind(buffer);
			if (!detected) {
				return res.status(415).json({
					error: "Ảnh không hợp lệ (chỉ nhận PNG, JPG, WEBP, GIF).",
				});
			}
			await ensureDir(CUSTOMER_DISPLAY_DIR);
			const id = crypto.randomBytes(8).toString("hex");
			const fileName = `${kind}-${Date.now()}-${id}.${detected.ext}`;
			await fsp.writeFile(path.join(CUSTOMER_DISPLAY_DIR, fileName), buffer);
			const item = {
				id,
				fileName,
				mime: detected.mime,
				bytes: buffer.length,
				createdAt: new Date().toISOString(),
			};
			customerImages[kind].push(item);
			await writeCustomerImagesMeta();
			appendAdminAudit({
				action: "customerDisplay.image.add",
				role: req.auth.role,
				kind,
				id,
				mime: detected.mime,
				bytes: buffer.length,
				total: customerImages[kind].length,
				...auditClient(req),
			});
			res.status(201).json({ ok: true, images: publicCustomerImages() });
		} catch (error) {
			console.error("[customer-display] upload image failed:", error);
			res.status(500).json({ error: error.message });
		}
	},
);

app.delete(
	"/api/admin/customer-display/:kind/images/:id",
	requirePermission("customer_display.manage"),
	async (req, res) => {
		try {
			const kind = String(req.params.kind || "");
			const id = String(req.params.id || "");
			if (!CUSTOMER_IMAGE_KINDS.includes(kind)) {
				return res.status(400).json({ error: "Loại ảnh không hợp lệ." });
			}
			const index = customerImages[kind].findIndex(item => item.id === id);
			if (index < 0) {
				return res.status(404).json({ error: "Không tìm thấy ảnh cần xóa." });
			}
			const [removed] = customerImages[kind].splice(index, 1);
			await writeCustomerImagesMeta();
			await fsp
				.unlink(path.join(CUSTOMER_DISPLAY_DIR, removed.fileName))
				.catch(() => {});
			appendAdminAudit({
				action: "customerDisplay.image.remove",
				role: req.auth.role,
				kind,
				id,
				...auditClient(req),
			});
			res.json({ ok: true, images: publicCustomerImages() });
		} catch (error) {
			res.status(500).json({ error: error.message });
		}
	},
);

app.post("/api/customer-display/state", (req, res) => {
	try {
		customerDisplayState = sanitizeCustomerDisplayState(req.body || {});
		res.setHeader("Cache-Control", "no-store");
		res.json({ ok: true, state: customerDisplayState });
	} catch (error) {
		res.status(400).json({ error: error.message });
	}
});

app.get("/api/vietqr-image", async (req, res) => {
	try {
		let target;
		try {
			target = new URL(String(req.query.url || ""));
		} catch (_error) {
			return res
				.status(400)
				.json({ error: "Đường dẫn ảnh VietQR không hợp lệ." });
		}
		if (
			target.protocol !== "https:" ||
			target.hostname.toLowerCase() !== "img.vietqr.io"
		) {
			return res
				.status(400)
				.json({ error: "Chỉ hỗ trợ ảnh từ img.vietqr.io." });
		}
		const upstream = await fetch(target.toString(), {
			headers: { Accept: "image/svg+xml,image/png,image/*" },
			signal: AbortSignal.timeout(12000),
		});
		if (!upstream.ok) {
			return res
				.status(502)
				.json({ error: `VietQR trả lỗi HTTP ${upstream.status}.` });
		}
		const contentType = String(
			upstream.headers.get("content-type") || "image/png",
		);
		if (!/^image\//i.test(contentType)) {
			return res.status(502).json({ error: "VietQR không trả về ảnh." });
		}
		const buffer = Buffer.from(await upstream.arrayBuffer());
		if (buffer.length > 2 * 1024 * 1024) {
			return res.status(502).json({ error: "Ảnh VietQR quá lớn." });
		}
		res.setHeader("Content-Type", contentType);
		res.setHeader("Cache-Control", "public, max-age=300");
		res.send(buffer);
	} catch (error) {
		res
			.status(502)
			.json({ error: `Không tải được ảnh VietQR: ${error.message}` });
	}
});

app.get("/api/catalog", async (_req, res) => {
	try {
		const data = getVisibleCatalog(await getCatalog());
		const inventoryRows = await readInventoryRows();
		res.json({
			...decorateCatalogWithInventory(data, inventoryRows),
			markupPercent: config.markupPercent,
			markupByCategory: { ...config.markupByCategory },
			scaleDiscount: config.scaleDiscount,
			shopName: config.shopName,
			menuMode: config.posMenuMode,
			menuRevision: Number(config.menuRevision) || 0,
		});
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

app.get("/api/products/:id/toppings", async (req, res) => {
	try {
		const productId = String(req.params.id || "");
		if (!catalogCache.productMap.size) await getCatalog(false);
		const product = catalogCache.productMap.get(productId);
		if (!product) {
			return res.status(404).json({ error: "Không tìm thấy món." });
		}
		const toppings = await fetchKiotVietToppings(product.id);
		const inventoryRows = await readInventoryRows();
		const inventoryById = new Map(
			inventoryRows.map(row => [String(row.productId), row]),
		);
		res.json({
			productId: product.id,
			name: product.name,
			toppings: toppings.map(topping => ({
				...topping,
				inventory: inventoryInfo(
					inventoryById.get(String(topping.id || topping.productId)),
				),
			})),
			markupPercent: config.markupPercent,
			markupByCategory: { ...config.markupByCategory },
			source: catalogCache.source,
		});
	} catch (error) {
		res.status(502).json({
			error: `Không tải được món thêm: ${error.message}`,
		});
	}
});

/* ------------------------- Tables & promos ----------------------- */

app.get("/api/tables", async (_req, res) => {
	try {
		const tables = await db.listTables();
		res.json({ tables, database: db.status() });
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

app.get("/api/promo/validate", async (req, res) => {
	try {
		const code = String(req.query.code || "")
			.trim()
			.toUpperCase();
		const amount = Math.max(0, roundVnd(req.query.amount));
		if (!code)
			return res.status(400).json({ error: "Vui lòng nhập mã khuyến mãi." });
		const promo = await db.findPromoByCode(code);
		const evaluated = db.evaluatePromo(promo, amount);
		if (!evaluated.ok) {
			return res.status(400).json({
				ok: false,
				error: evaluated.error,
				code: "PROMO_INVALID",
			});
		}
		res.json({
			ok: true,
			code: promo.code,
			name: promo.name,
			discount: evaluated.discount,
			discountType: promo.discountType,
			discountValue: promo.discountValue,
		});
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

/* ---------------------------- Auth ------------------------------- */

function authFailureResponse(res) {
	return res.status(401).json({
		error: "Tên đăng nhập hoặc mật khẩu không đúng.",
	});
}

app.post("/api/admin/login", async (req, res) => {
	const ip = req.ip || req.socket.remoteAddress || "unknown";
	const now = Date.now();
	const record = loginAttempts.get(ip);
	if (record && record.blockedUntil > now) {
		const wait = Math.ceil((record.blockedUntil - now) / 1000);
		return res
			.status(429)
			.json({ error: `Sai mật khẩu quá nhiều lần. Thử lại sau ${wait} giây.` });
	}

	const password = String((req.body && req.body.password) || "");
	const username = String((req.body && req.body.username) || "")
		.trim()
		.toLowerCase();
	if (!password) {
		return res.status(400).json({ error: "Vui lòng nhập mật khẩu." });
	}
	if (!db.isAvailable()) {
		return res
			.status(503)
			.json({ error: "Cơ sở dữ liệu chưa sẵn sàng để đăng nhập." });
	}

	let matched = null;
	try {
		if (username) {
			const candidate = await db.getUserByUsername(username, {
				includeSecret: true,
			});
			if (
				candidate &&
				candidate.isActive &&
				verifyPassword(password, candidate.passwordHash)
			) {
				matched = candidate;
			}
		} else {
			// Tương thích cũ: chỉ nhập mật khẩu (admin/manager) — dò tài khoản đang hoạt động,
			// ưu tiên admin → manager → nhân viên.
			const all = await db.listUsers({ includeSecret: true });
			const ordered = [
				...all.filter(user => user.role === "admin"),
				...all.filter(user => user.role === "manager"),
				...all.filter(user => user.role === "staff"),
			];
			for (const candidate of ordered) {
				if (
					candidate.isActive &&
					verifyPassword(password, candidate.passwordHash)
				) {
					matched = candidate;
					break;
				}
			}
		}
	} catch (error) {
		console.error("[auth] login lookup failed:", error.message);
		return res.status(500).json({ error: "Không kiểm tra được tài khoản." });
	}

	if (!matched) {
		const next = {
			count: (record && record.count ? record.count : 0) + 1,
			blockedUntil: 0,
		};
		if (next.count >= 8) {
			next.blockedUntil = now + 15 * 60 * 1000;
			next.count = 0;
		}
		loginAttempts.set(ip, next);
		return authFailureResponse(res);
	}

	loginAttempts.delete(ip);
	await db.touchUserLastLogin(matched.id).catch(() => {});
	appendAdminAudit({
		action: "login",
		role: matched.role,
		userId: matched.id,
		username: matched.username,
		displayName: matched.displayName,
		...auditClient(req),
	});
	const remember = Boolean(req.body && req.body.remember);
	const tokenTtlMs = remember ? REMEMBER_TOKEN_TTL_MS : TOKEN_TTL_MS;
	res.json({
		token: signAuthToken(matched, remember),
		user: publicUser(matched),
		role: matched.role,
		roleLabel: roleLabel(matched.role),
		username: matched.username,
		displayName: matched.displayName,
		shopName: config.shopName,
		expiresInMs: tokenTtlMs,
		remember,
	});
});

app.post("/api/admin/logout", requireAuth, (req, res) => {
	res.json({ ok: true });
});

app.get("/api/admin/me", requireAuth, (req, res) => {
	res.json({
		ok: true,
		user: publicUser(req.authUser || req.auth),
		role: req.auth.role,
		roleLabel: roleLabel(req.auth.role),
		username: req.auth.username,
		displayName: req.auth.displayName,
		shopName: config.shopName,
	});
});

/* ----------------------- Quản lý người dùng ---------------------- */

const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{2,39}$/;

function normalizeLoginUsername(raw) {
	return String(raw || "")
		.trim()
		.toLowerCase();
}

function validateLoginUsername(raw) {
	const username = normalizeLoginUsername(raw);
	if (!USERNAME_RE.test(username)) {
		return {
			error:
				"Tên đăng nhập 3–40 ký tự, chỉ gồm chữ thường không dấu, số, dấu chấm, gạch ngang hoặc gạch dưới.",
		};
	}
	return { value: username };
}

function validateUserPassword(raw) {
	const password = String(raw || "");
	if (password.length < 6) {
		return { error: "Mật khẩu cần tối thiểu 6 ký tự." };
	}
	if (password.length > 100) {
		return { error: "Mật khẩu tối đa 100 ký tự." };
	}
	return { value: password };
}

function validateUserRole(raw) {
	const role = String(raw || "staff");
	if (!AUTH_ROLES.includes(role)) {
		return {
			error: "Vai trò không hợp lệ (admin, manager hoặc staff).",
		};
	}
	return { value: role };
}

function validateDisplayName(raw) {
	const displayName = String(raw || "")
		.replace(/\s+/g, " ")
		.trim()
		.slice(0, 120);
	if (!displayName) {
		return { error: "Vui lòng nhập tên nhân viên." };
	}
	return { value: displayName };
}

app.get(
	"/api/admin/users",
	requirePermission("users.manage"),
	async (_req, res) => {
		try {
			const users = await db.listUsers();
			res.json({
				ok: true,
				users: users.map(publicUser),
				database: db.status(),
			});
		} catch (error) {
			res.status(500).json({ error: error.message });
		}
	},
);

app.post(
	"/api/admin/users",
	requirePermission("users.manage"),
	async (req, res) => {
		try {
			const body = req.body || {};
			const usernameCheck = validateLoginUsername(body.username);
			if (usernameCheck.error) {
				return res.status(400).json({ error: usernameCheck.error });
			}
			const displayNameCheck = validateDisplayName(body.displayName);
			if (displayNameCheck.error) {
				return res.status(400).json({ error: displayNameCheck.error });
			}
			const passwordCheck = validateUserPassword(body.password);
			if (passwordCheck.error) {
				return res.status(400).json({ error: passwordCheck.error });
			}
			const roleCheck = validateUserRole(body.role);
			if (roleCheck.error) {
				return res.status(400).json({ error: roleCheck.error });
			}
			if (roleCheck.value === "admin" && req.auth.role !== "admin") {
				return res.status(403).json({
					error: "Chỉ quản trị viên mới có thể tạo tài khoản quản trị viên.",
				});
			}
			const existing = await db.getUserByUsername(usernameCheck.value);
			if (existing) {
				return res.status(409).json({ error: "Tên đăng nhập này đã tồn tại." });
			}
			const created = await db.createUser({
				username: usernameCheck.value,
				displayName: displayNameCheck.value,
				passwordHash: hashPassword(passwordCheck.value),
				role: roleCheck.value,
				isActive: body.isActive !== false,
				note: String(body.note || "")
					.trim()
					.slice(0, 255),
			});
			appendAdminAudit({
				action: "user.create",
				role: req.auth.role,
				targetUserId: created.id,
				targetUsername: created.username,
				targetRole: created.role,
				displayName: created.displayName,
				...auditClient(req),
			});
			res.status(201).json({
				ok: true,
				user: publicUser(created),
				users: (await db.listUsers()).map(publicUser),
			});
		} catch (error) {
			if (error && error.code === "ER_DUP_ENTRY") {
				return res.status(409).json({ error: "Tên đăng nhập này đã tồn tại." });
			}
			res.status(500).json({ error: error.message });
		}
	},
);

app.put(
	"/api/admin/users/:id",
	requirePermission("users.manage"),
	async (req, res) => {
		try {
			const id = Number(req.params.id);
			const existing = await db.getUserById(id, { includeSecret: true });
			if (!existing) {
				return res.status(404).json({ error: "Không tìm thấy người dùng." });
			}
			if (existing.role === "admin" && req.auth.role !== "admin") {
				return res.status(403).json({
					error: "Chỉ quản trị viên mới có thể sửa tài khoản quản trị viên.",
				});
			}
			const body = req.body || {};
			const patch = {};
			if (body.username !== undefined) {
				const check = validateLoginUsername(body.username);
				if (check.error) return res.status(400).json({ error: check.error });
				if (check.value !== existing.username) {
					const duplicate = await db.getUserByUsername(check.value);
					if (duplicate && duplicate.id !== existing.id) {
						return res
							.status(409)
							.json({ error: "Tên đăng nhập này đã tồn tại." });
					}
				}
				patch.username = check.value;
			}
			if (body.displayName !== undefined) {
				const check = validateDisplayName(body.displayName);
				if (check.error) return res.status(400).json({ error: check.error });
				patch.displayName = check.value;
			}
			if (body.role !== undefined) {
				const check = validateUserRole(body.role);
				if (check.error) return res.status(400).json({ error: check.error });
				if (check.value === "admin" && req.auth.role !== "admin") {
					return res.status(403).json({
						error: "Chỉ quản trị viên mới có thể cấp vai trò quản trị viên.",
					});
				}
				patch.role = check.value;
			}
			if (body.isActive !== undefined) patch.isActive = Boolean(body.isActive);
			if (body.note !== undefined) {
				patch.note = String(body.note || "")
					.trim()
					.slice(0, 255);
			}
			const nextRole = patch.role !== undefined ? patch.role : existing.role;
			const nextActive =
				patch.isActive !== undefined ? patch.isActive : existing.isActive;
			if (existing.role === "admin" && (nextRole !== "admin" || !nextActive)) {
				if (existing.id === req.auth.id) {
					return res.status(400).json({
						error: "Không thể tự hạ quyền hoặc khóa tài khoản đang đăng nhập.",
					});
				}
				const otherAdmins = await db.countActiveAdmins(existing.id);
				if (otherAdmins < 1) {
					return res.status(400).json({
						error: "Phải còn ít nhất một quản trị viên đang hoạt động.",
					});
				}
			}
			let passwordUpdated = false;
			if (body.password !== undefined && String(body.password) !== "") {
				const check = validateUserPassword(body.password);
				if (check.error) return res.status(400).json({ error: check.error });
				patch.passwordHash = hashPassword(check.value);
				passwordUpdated = true;
			}
			const updated = await db.updateUser(existing.id, patch);
			const selfUpdate = updated.id === req.auth.id;
			appendAdminAudit({
				action: passwordUpdated ? "user.password" : "user.update",
				role: req.auth.role,
				targetUserId: updated.id,
				targetUsername: updated.username,
				targetRole: updated.role,
				targetActive: updated.isActive,
				...auditClient(req),
			});
			const response = {
				ok: true,
				user: publicUser(updated),
				users: (await db.listUsers()).map(publicUser),
			};
			if (selfUpdate && (passwordUpdated || patch.username)) {
				response.token = signAuthToken(
					updated,
					Boolean(req.auth && req.auth.remember),
				);
			}
			res.json(response);
		} catch (error) {
			if (error && error.code === "ER_DUP_ENTRY") {
				return res.status(409).json({ error: "Tên đăng nhập này đã tồn tại." });
			}
			res.status(500).json({ error: error.message });
		}
	},
);

app.delete(
	"/api/admin/users/:id",
	requirePermission("users.manage"),
	async (req, res) => {
		try {
			const id = Number(req.params.id);
			const existing = await db.getUserById(id);
			if (!existing) {
				return res.status(404).json({ error: "Không tìm thấy người dùng." });
			}
			if (existing.role === "admin" && req.auth.role !== "admin") {
				return res.status(403).json({
					error: "Chỉ quản trị viên mới có thể xóa tài khoản quản trị viên.",
				});
			}
			if (existing.id === req.auth.id) {
				return res.status(400).json({
					error: "Không thể xóa tài khoản đang đăng nhập.",
				});
			}
			if (existing.role === "admin") {
				const otherAdmins = await db.countActiveAdmins(existing.id);
				if (otherAdmins < 1) {
					return res.status(400).json({
						error: "Phải còn ít nhất một quản trị viên đang hoạt động.",
					});
				}
			}
			await db.deleteUser(existing.id);
			appendAdminAudit({
				action: "user.delete",
				role: req.auth.role,
				targetUserId: existing.id,
				targetUsername: existing.username,
				targetRole: existing.role,
				...auditClient(req),
			});
			res.json({
				ok: true,
				users: (await db.listUsers()).map(publicUser),
			});
		} catch (error) {
			res.status(500).json({ error: error.message });
		}
	},
);

app.get("/api/admin/permissions", requireAdmin, async (_req, res) => {
	try {
		const users = await db.listUsers();
		res.json({
			ok: true,
			permissions: PERMISSION_DEFS,
			roleDefaults: {
				admin: roleDefaultPermissions("admin"),
				manager: roleDefaultPermissions("manager"),
				staff: roleDefaultPermissions("staff"),
			},
			users: users.map(publicUser),
			database: db.status(),
		});
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

app.put("/api/admin/users/:id/permissions", requireAdmin, async (req, res) => {
	try {
		const id = Number(req.params.id);
		const existing = await db.getUserById(id, { includeSecret: true });
		if (!existing) {
			return res.status(404).json({ error: "Không tìm thấy người dùng." });
		}
		if (existing.role === "admin") {
			return res.status(400).json({
				error: "Quản trị viên luôn có toàn bộ quyền, không thể tắt/mở quyền.",
			});
		}
		const body = req.body || {};
		let nextOverrides = null;
		if (body.reset === true) {
			nextOverrides = {};
		} else if (body.overrides !== undefined) {
			if (
				!body.overrides ||
				typeof body.overrides !== "object" ||
				Array.isArray(body.overrides)
			) {
				return res.status(400).json({ error: "Danh sách quyền không hợp lệ." });
			}
			const normalized = {};
			for (const [key, value] of Object.entries(body.overrides)) {
				const def = PERMISSION_DEF_BY_KEY.get(key);
				if (!def || def.adminOnly) continue;
				if (typeof value !== "boolean") {
					return res.status(400).json({
						error: `Giá trị quyền "${key}" phải là bật hoặc tắt.`,
					});
				}
				normalized[key] = value;
			}
			nextOverrides = normalized;
		} else {
			return res
				.status(400)
				.json({ error: "Thiếu danh sách quyền cần cập nhật." });
		}
		const updated = await db.updateUser(existing.id, {
			permissions: nextOverrides,
		});
		appendAdminAudit({
			action: "user.permissions",
			role: req.auth.role,
			targetUserId: updated.id,
			targetUsername: updated.username,
			targetRole: updated.role,
			reset: body.reset === true,
			overrides: normalizePermissionOverrides(updated.permissions),
			...auditClient(req),
		});
		res.json({
			ok: true,
			user: publicUser(updated),
			users: (await db.listUsers()).map(publicUser),
		});
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

/* ------------------------- Admin settings ------------------------ */

app.get(
	"/api/admin/settings",
	requirePermission(...ALL_PERMISSION_KEYS),
	(req, res) => {
		res.json(adminSettingsPayload(req.auth));
	},
);

app.put("/api/admin/settings", requireAuth, async (req, res) => {
	try {
		const body = req.body || {};
		const bodyKeys = Object.keys(body);
		const canManageSettings = hasPermission(req, "settings.manage");
		const canManageOperations = hasPermission(req, "settings.operations");
		const canManageTemplates = hasPermission(req, "templates.manage");
		const onlyReceipt =
			bodyKeys.length > 0 && bodyKeys.every(key => key === "receipt");
		const onlyShopInfo =
			bodyKeys.length > 0 &&
			bodyKeys.every(key =>
				["shopName", "shopAddress", "shopPhone"].includes(key),
			);
		if (
			!canManageSettings &&
			!(canManageTemplates && onlyReceipt) &&
			!(canManageOperations && onlyShopInfo)
		) {
			return res.status(403).json({
				error:
					canManageOperations && !onlyShopInfo
						? "Tài khoản chỉ được cấu hình thông tin quán (tên quán, địa chỉ, hotline)."
						: "Tài khoản chưa được cấp quyền sử dụng chức năng này.",
			});
		}
		const patch = { kiotviet: {} };

		if (body.markupPercent !== undefined) {
			const markup = toNumber(body.markupPercent, NaN);
			if (!Number.isFinite(markup) || markup < 0 || markup > 200) {
				return res
					.status(400)
					.json({ error: "Tỷ lệ cộng thêm phải nằm trong khoảng 0 - 200%." });
			}
			patch.markupPercent = markup;
		}

		if (body.markupByCategory !== undefined) {
			const raw = body.markupByCategory;
			if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
				return res.status(400).json({
					error: "Cấu hình tỷ lệ cộng thêm theo danh mục không hợp lệ.",
				});
			}
			const entries = Object.entries(raw);
			if (entries.length > 500) {
				return res.status(400).json({
					error:
						"Cấu hình tỷ lệ cộng thêm theo danh mục quá nhiều mục (tối đa 500).",
				});
			}
			const next = {};
			for (const [rawKey, rawValue] of entries) {
				const key = String(rawKey || "")
					.trim()
					.slice(0, 64);
				if (!key) {
					return res.status(400).json({
						error: "Mã danh mục trong cấu hình tỷ lệ cộng thêm không hợp lệ.",
					});
				}
				if (rawValue === "" || rawValue === null || rawValue === undefined) {
					continue;
				}
				const value = Number(rawValue);
				if (!Number.isFinite(value) || value < 0 || value > 200) {
					return res.status(400).json({
						error:
							"Tỷ lệ cộng thêm của từng danh mục phải nằm trong khoảng 0 - 200%.",
					});
				}
				next[key] = Math.round(value * 100) / 100;
			}
			patch.markupByCategory = next;
		}

		if (body.scaleDiscount !== undefined) {
			patch.scaleDiscount = Boolean(body.scaleDiscount);
		}

		if (body.shopName !== undefined)
			patch.shopName = String(body.shopName).trim();
		if (body.shopAddress !== undefined)
			patch.shopAddress = String(body.shopAddress).trim();
		if (body.shopPhone !== undefined)
			patch.shopPhone = String(body.shopPhone).trim();
		if (body.demoMode !== undefined) patch.demoMode = Boolean(body.demoMode);

		if (body.receipt && typeof body.receipt === "object") {
			const receiptSource = { ...config.receipt, ...body.receipt };
			// Tương thích máy khách cũ chỉ gửi customHtml (dùng chung liên khách + liên quầy).
			if (
				body.receipt.customHtml !== undefined &&
				body.receipt.customHtmlCustomer === undefined &&
				body.receipt.customHtmlShop === undefined &&
				body.receipt.customHtmlKitchen === undefined
			) {
				receiptSource.customHtmlCustomer = body.receipt.customHtml;
				receiptSource.customHtmlShop = body.receipt.customHtml;
				receiptSource.customHtmlKitchen = "";
			}
			patch.receipt = normalizeReceiptTemplate(receiptSource);
		}

		const nextAdminPassword =
			typeof body.adminPassword === "string" &&
			body.adminPassword.trim().length >= 6
				? body.adminPassword.trim()
				: "";
		const nextManagerPassword =
			typeof body.managerPassword === "string" &&
			body.managerPassword.trim().length >= 6
				? body.managerPassword.trim()
				: "";

		const kv = body.kiotviet || {};
		if (typeof kv.retailer === "string" && kv.retailer.trim()) {
			patch.kiotviet.retailer = kv.retailer.trim();
		}
		if (
			typeof kv.clientId === "string" &&
			kv.clientId.trim() &&
			!kv.clientId.includes("•")
		) {
			patch.kiotviet.clientId = kv.clientId.trim();
		}
		if (
			typeof kv.clientSecret === "string" &&
			kv.clientSecret.trim() &&
			!kv.clientSecret.includes("•")
		) {
			patch.kiotviet.clientSecret = kv.clientSecret.trim();
		}
		if (kv.branchId !== undefined) {
			const branchId =
				kv.branchId === "" || kv.branchId === null
					? null
					: toNumber(kv.branchId, 0) || null;
			patch.kiotviet.branchId = branchId;
			if (!branchId) {
				patch.kiotviet.branchName = "";
			} else {
				const name =
					typeof kv.branchName === "string" ? kv.branchName.trim() : "";
				const cached = (branchCache.data || []).find(
					branch => String(branch.id) === String(branchId),
				);
				patch.kiotviet.branchName =
					name || (cached && cached.name) || config.kiotviet.branchName;
			}
		} else if (typeof kv.branchName === "string") {
			patch.kiotviet.branchName = kv.branchName.trim();
		}
		if (kv.soldById !== undefined) {
			patch.kiotviet.soldById =
				kv.soldById === "" || kv.soldById === null
					? null
					: toNumber(kv.soldById, 0) || null;
		}

		if (!Object.keys(patch.kiotviet).length) delete patch.kiotviet;

		await saveConfig(patch);
		let passwordChanged = false;
		const changedUserIds = [];
		if (nextAdminPassword || nextManagerPassword) {
			for (const [accountUsername, nextPassword] of [
				["admin", nextAdminPassword],
				["manager", nextManagerPassword],
			]) {
				if (!nextPassword) continue;
				const account = await db.getUserByUsername(accountUsername, {
					includeSecret: true,
				});
				if (!account) continue;
				await db.updateUser(account.id, {
					passwordHash: hashPassword(nextPassword),
				});
				changedUserIds.push(account.id);
				passwordChanged = true;
			}
		}
		appendAdminAudit({
			action: "settings.update",
			role: req.auth.role,
			...auditActor(req),
			passwordChanged,
			...auditClient(req),
		});
		tokenCache.accessToken = "";
		tokenCache.expiresAt = 0;
		branchCache.data = null;
		branchCache.fetchedAt = 0;
		catalogCache.data = null;
		catalogCache.fetchedAt = 0;
		catalogCache.productMap = new Map();
		catalogCache.rawProducts = [];
		toppingsCache.clear();

		let nextToken;
		if (passwordChanged && changedUserIds.includes(req.auth.id)) {
			const refreshed = await db.getUserById(req.auth.id, {
				includeSecret: true,
			});
			if (refreshed && refreshed.isActive) {
				nextToken = signAuthToken(
					refreshed,
					Boolean(req.auth && req.auth.remember),
				);
			}
		}

		res.json({
			ok: true,
			settings: adminSettingsPayload(req.auth),
			config: publicConfig(),
			// Nếu admin vừa đổi mật khẩu của chính tài khoản đang đăng nhập thì cấp token mới.
			...(nextToken ? { token: nextToken } : {}),
		});
	} catch (error) {
		console.error("[settings] update failed:", error);
		res.status(500).json({ error: error.message });
	}
});

/* ------------------------ Admin: tables/bank --------------------- */

app.get(
	"/api/admin/database",
	requirePermission("settings.manage"),
	(_req, res) => {
		res.json({ database: db.status() });
	},
);

app.get(
	"/api/admin/tables",
	requirePermission("settings.manage", "settings.operations"),
	async (_req, res) => {
		try {
			res.json({ tables: await db.listTables({ includeInactive: true }) });
		} catch (error) {
			res.status(500).json({ error: error.message });
		}
	},
);

app.post(
	"/api/admin/tables",
	requirePermission("settings.manage", "settings.operations"),
	async (req, res) => {
		try {
			const body = req.body || {};
			const name = String(body.name || "").trim();
			if (!name)
				return res
					.status(400)
					.json({ error: "Tên bàn/thẻ không được để trống." });
			const code =
				String(body.code || "").trim() ||
				name
					.normalize("NFD")
					.replace(/[\u0300-\u036f]/g, "")
					.replace(/đ/gi, "d")
					.replace(/[^a-zA-Z0-9]+/g, "")
					.toUpperCase()
					.slice(0, 32) ||
				`T${Date.now().toString().slice(-6)}`;
			const table = await db.createTable({
				name,
				code,
				kind: ["table", "takeaway", "delivery"].includes(body.kind)
					? body.kind
					: "table",
				sortOrder: toNumber(body.sortOrder, 0),
				isActive: body.isActive !== false,
			});
			res.json({ ok: true, table });
		} catch (error) {
			res.status(500).json({ error: error.message });
		}
	},
);

app.put(
	"/api/admin/tables/:id",
	requirePermission("settings.manage", "settings.operations"),
	async (req, res) => {
		try {
			const body = req.body || {};
			const table = await db.updateTable(req.params.id, {
				name: body.name,
				code: body.code,
				kind: ["table", "takeaway", "delivery"].includes(body.kind)
					? body.kind
					: "table",
				sortOrder: toNumber(body.sortOrder, 0),
				isActive: body.isActive !== false,
			});
			if (!table)
				return res.status(404).json({ error: "Không tìm thấy bàn/thẻ." });
			res.json({ ok: true, table });
		} catch (error) {
			res.status(500).json({ error: error.message });
		}
	},
);

app.delete(
	"/api/admin/tables/:id",
	requirePermission("settings.manage", "settings.operations"),
	async (req, res) => {
		try {
			const removed = await db.deleteTable(req.params.id);
			if (!removed)
				return res.status(404).json({ error: "Không tìm thấy bàn/thẻ." });
			res.json({ ok: true });
		} catch (error) {
			res.status(500).json({ error: error.message });
		}
	},
);

app.get(
	"/api/admin/bank",
	requirePermission("settings.manage", "settings.operations"),
	(_req, res) => {
		res.json({ bank: bankConfig, vietqrReady: vietQrEnabled() });
	},
);

app.put(
	"/api/admin/bank",
	requirePermission("settings.manage", "settings.operations"),
	async (req, res) => {
		try {
			const saved = await saveBankConfig(req.body || {});
			res.json({ ok: true, bank: saved, public: publicBankConfig() });
		} catch (error) {
			res.status(500).json({ error: error.message });
		}
	},
);

/* ------------------- Admin: nhóm món hiển thị -------------------- */

app.get(
	"/api/admin/menu-visibility",
	requirePermission("settings.manage", "settings.operations"),
	async (_req, res) => {
		try {
			res.json(await buildMenuVisibilityView());
		} catch (error) {
			res.status(500).json({ error: error.message });
		}
	},
);

app.put(
	"/api/admin/menu-visibility",
	requirePermission("settings.manage", "settings.operations"),
	async (req, res) => {
		try {
			const body = req.body || {};
			const mode = body.mode === "selected" ? "selected" : "all";
			const ids = Array.isArray(body.visibleCategoryIds)
				? body.visibleCategoryIds.map(id => String(id).trim()).filter(Boolean)
				: [];
			const visibleCategoryIds = [...new Set(ids)].slice(0, 1000);
			if (mode === "selected" && !visibleCategoryIds.length) {
				return res.status(400).json({
					error:
						"Chọn ít nhất một nhóm món để hiển thị (hoặc chuyển sang Hiển thị tất cả).",
				});
			}
			await saveConfig({
				posMenuMode: mode,
				posVisibleCategoryIds: mode === "selected" ? visibleCategoryIds : [],
				menuRevision: (Number(config.menuRevision) || 0) + 1,
			});
			appendAdminAudit({
				action: "menu.visibility.update",
				role: req.auth.role,
				mode,
				categories: mode === "selected" ? visibleCategoryIds.length : 0,
				...auditClient(req),
			});
			res.json({ ok: true, ...(await buildMenuVisibilityView()) });
		} catch (error) {
			res.status(500).json({ error: error.message });
		}
	},
);

app.get(
	"/api/admin/promos",
	requirePermission("settings.manage", "settings.operations"),
	async (_req, res) => {
		try {
			res.json({ promos: await db.listPromos() });
		} catch (error) {
			res.status(500).json({ error: error.message });
		}
	},
);

app.post(
	"/api/admin/promos",
	requirePermission("settings.manage", "settings.operations"),
	async (req, res) => {
		try {
			const body = req.body || {};
			const code = String(body.code || "")
				.trim()
				.toUpperCase();
			if (!code)
				return res
					.status(400)
					.json({ error: "Mã khuyến mãi không được để trống." });
			if (await db.findPromoByCode(code)) {
				return res.status(400).json({ error: "Mã khuyến mãi đã tồn tại." });
			}
			const promo = await db.createPromo({ ...body, code });
			res.json({ ok: true, promo });
		} catch (error) {
			res.status(500).json({ error: error.message });
		}
	},
);

app.put(
	"/api/admin/promos/:id",
	requirePermission("settings.manage", "settings.operations"),
	async (req, res) => {
		try {
			const promo = await db.updatePromo(req.params.id, req.body || {});
			if (!promo)
				return res.status(404).json({ error: "Không tìm thấy mã khuyến mãi." });
			res.json({ ok: true, promo });
		} catch (error) {
			res.status(500).json({ error: error.message });
		}
	},
);

app.delete(
	"/api/admin/promos/:id",
	requirePermission("settings.manage", "settings.operations"),
	async (req, res) => {
		try {
			const removed = await db.deletePromo(req.params.id);
			if (!removed)
				return res.status(404).json({ error: "Không tìm thấy mã khuyến mãi." });
			res.json({ ok: true });
		} catch (error) {
			res.status(500).json({ error: error.message });
		}
	},
);

/* -------------------------- KiotViet ----------------------------- */

app.get(
	"/api/admin/kiotviet/status",
	requirePermission("settings.manage"),
	async (_req, res) => {
		const catalog = catalogCache.data;
		res.json({
			configured: kiotvietConfigured(),
			demoMode: config.demoMode,
			api: "fnb",
			apiLabel: KIOTVIET_API_LABEL,
			retailer: config.kiotviet.retailer,
			branchId: config.kiotviet.branchId,
			branchName: config.kiotviet.branchName,
			soldById: config.kiotviet.soldById,
			tokenCached:
				Boolean(tokenCache.accessToken) && Date.now() < tokenCache.expiresAt,
			tokenExpiresAt: tokenCache.expiresAt
				? new Date(tokenCache.expiresAt).toISOString()
				: null,
			catalogSource: catalog ? catalog.source : catalogCache.source,
			catalogFetchedAt: catalog ? catalog.fetchedAt : null,
			catalogError: catalog ? catalog.error : catalogCache.error,
		});
	},
);

app.get(
	"/api/admin/kiotviet/branches",
	requirePermission("settings.manage"),
	async (_req, res) => {
		try {
			if (!kiotvietConfigured()) {
				return res.status(400).json({
					ok: false,
					error: "Chưa cấu hình retailer / clientId / clientSecret.",
				});
			}
			const branches = await fetchKiotVietBranches(true);
			res.json({
				ok: true,
				api: "fnb",
				apiLabel: KIOTVIET_API_LABEL,
				branches,
				selectedBranchId: config.kiotviet.branchId,
				selectedBranchName: config.kiotviet.branchName,
			});
		} catch (error) {
			res.status(502).json({ ok: false, error: error.message });
		}
	},
);

app.post(
	"/api/admin/kiotviet/test",
	requirePermission("settings.manage"),
	async (_req, res) => {
		try {
			if (!kiotvietConfigured()) {
				return res.status(400).json({
					ok: false,
					error: "Chưa cấu hình retailer / clientId / clientSecret.",
				});
			}
			await getKiotVietToken(true);
			const branch = await ensureKiotVietBranchAndSeller();
			const base = {
				ok: true,
				api: "fnb",
				apiLabel: KIOTVIET_API_LABEL,
				branch,
				branches: branch.branches,
				needsBranchSelection: branch.needsBranchSelection,
				tokenExpiresIn: Math.max(
					0,
					Math.round((tokenCache.expiresAt - Date.now()) / 1000),
				),
			};
			let categoryCount = 0;
			let productCount = 0;
			try {
				const categories = await fetchKiotVietCategories();
				categoryCount = categories.length;
				const products = await fetchKiotVietProducts();
				productCount = products.length;
			} catch (error) {
				return res.json({
					...base,
					warning: `Token hợp lệ nhưng chưa đọc được danh mục: ${error.message}`,
				});
			}
			res.json({
				...base,
				categoryCount,
				productCount,
				warning: branch.needsBranchSelection
					? "Đã kết nối KiotViet FNB. Hãy chọn chi nhánh áp dụng bên dưới trước khi bán hàng."
					: "",
			});
		} catch (error) {
			res.status(502).json({ ok: false, error: error.message });
		}
	},
);

app.post(
	"/api/admin/kiotviet/sync",
	requirePermission("settings.manage"),
	async (_req, res) => {
		try {
			toppingsCache.clear();
			const data = await getCatalog(true);
			res.json({
				ok: true,
				source: data.source,
				categories: data.categories.length,
				products: data.products.length,
				error: data.error,
				fetchedAt: data.fetchedAt,
			});
		} catch (error) {
			res.status(500).json({ ok: false, error: error.message });
		}
	},
);

/* --------------------------- Inventory --------------------------- */

app.get(
	"/api/admin/inventory",
	requirePermission("inventory.view", "inventory.edit"),
	async (_req, res) => {
		try {
			res.json(await buildInventoryView());
		} catch (error) {
			res.status(500).json({ error: error.message });
		}
	},
);

app.put(
	"/api/admin/inventory/:productId",
	requirePermission("inventory.edit"),
	async (req, res) => {
		try {
			const productId = String(req.params.productId || "").trim();
			if (!productId) {
				return res.status(400).json({ error: "Thiếu mã sản phẩm." });
			}
			const body = req.body || {};
			const existing = await db.getInventoryRecord(productId).catch(() => null);
			const catalog = await getCatalog(false);
			const sku = inventorySkusFromCatalog(catalog).find(
				item => item.productId === productId,
			);

			if (body.trackStock === false) {
				if (!existing) {
					return res.status(404).json({
						error: "Sản phẩm này chưa được theo dõi tồn kho.",
					});
				}
				await db.deleteInventoryRecord(productId);
				await writeInventoryBackup();
				appendAdminAudit({
					action: "inventory.untrack",
					role: req.auth.role,
					productId,
					code: existing.productCode,
					name: existing.productName,
					...auditClient(req),
				});
				return res.json({ ok: true, removed: true });
			}

			if (!sku && !existing) {
				return res.status(404).json({
					error: "Không tìm thấy sản phẩm trong thực đơn.",
				});
			}
			if (!db.isAvailable()) {
				return res
					.status(503)
					.json({ error: "MySQL chưa sẵn sàng để lưu tồn kho." });
			}

			const stockQty = Number(body.stockQty);
			if (
				!Number.isInteger(stockQty) ||
				stockQty < 0 ||
				stockQty > INVENTORY_MAX_QTY
			) {
				return res.status(400).json({
					error: `Tồn kho phải là số nguyên từ 0 đến ${INVENTORY_MAX_QTY.toLocaleString("vi-VN")}.`,
				});
			}
			const rawMin =
				body.minStock === undefined ||
				body.minStock === null ||
				body.minStock === ""
					? existing
						? existing.minStock
						: 5
					: Number(body.minStock);
			if (
				!Number.isInteger(rawMin) ||
				rawMin < 0 ||
				rawMin > INVENTORY_MAX_QTY
			) {
				return res.status(400).json({
					error: `Ngưỡng cảnh báo phải là số nguyên từ 0 đến ${INVENTORY_MAX_QTY.toLocaleString("vi-VN")}.`,
				});
			}

			const productName = sku
				? `${sku.familyName}${
						sku.variantCount > 1 && sku.label ? ` · ${sku.label}` : ""
					}`
				: existing.productName;
			const record = await db.upsertInventoryRecord({
				productId,
				productCode: sku ? sku.code : existing.productCode,
				productName,
				unit: sku ? sku.unit : existing.unit,
				stockQty,
				minStock: rawMin,
				trackStock: true,
				updatedBy: req.auth.role,
			});
			await writeInventoryBackup();
			appendAdminAudit({
				action: "inventory.update",
				role: req.auth.role,
				productId,
				code: record.productCode,
				name: record.productName,
				stockQty: record.stockQty,
				minStock: record.minStock,
				...auditClient(req),
			});
			res.json({ ok: true, record });
		} catch (error) {
			res.status(500).json({ error: error.message });
		}
	},
);

app.delete(
	"/api/admin/inventory/:productId",
	requirePermission("inventory.edit"),
	async (req, res) => {
		try {
			const productId = String(req.params.productId || "").trim();
			if (!productId) {
				return res.status(400).json({ error: "Thiếu mã sản phẩm." });
			}
			const existing = await db.getInventoryRecord(productId).catch(() => null);
			if (!existing) {
				return res.json({ ok: true, removed: false });
			}
			await db.deleteInventoryRecord(productId);
			await writeInventoryBackup();
			appendAdminAudit({
				action: "inventory.untrack",
				role: req.auth.role,
				productId,
				code: existing.productCode,
				name: existing.productName,
				...auditClient(req),
			});
			res.json({ ok: true, removed: true });
		} catch (error) {
			res.status(500).json({ error: error.message });
		}
	},
);

/* ---------------- Đồng bộ hóa đơn lên KiotViet (trì hoãn) -------- */
/*
 * Thanh toán xong chỉ lưu hóa đơn trên web (source = "local", trạng thái
 * "pending") và hẹn giờ đồng bộ KiotViet sau 2 giờ. Bộ quét nền tự đẩy các
 * hóa đơn đến hạn; admin có thể đẩy thủ công sớm hơn bất cứ lúc nào.
 */
const KIOTVIET_SYNC_DELAY_MS = 2 * 60 * 60 * 1000;
const KIOTVIET_SYNC_SCAN_MS = 60 * 1000;
const kiotvietSyncingIds = new Set();
let kiotvietSyncRunning = false;

function kiotvietSyncDueAt(createdAt = new Date()) {
	const created =
		createdAt instanceof Date ? createdAt : new Date(createdAt || Date.now());
	const base = Number.isNaN(created.getTime()) ? Date.now() : created.getTime();
	return new Date(base + KIOTVIET_SYNC_DELAY_MS).toISOString();
}

async function syncInvoiceToKiotViet(
	invoice,
	{ trigger = "auto", role = "system" } = {},
) {
	if (!invoice) throw new Error("Không tìm thấy hóa đơn để đồng bộ.");
	const updated = {
		...invoice,
		kiotvietSyncAttempts: (Number(invoice.kiotvietSyncAttempts) || 0) + 1,
		kiotvietLastAttemptAt: new Date().toISOString(),
	};
	try {
		if (!kiotvietEnabled()) {
			throw new Error(
				"KiotViet đang tắt hoặc chưa cấu hình (kiểm tra Kết nối KiotViet trong Quản trị).",
			);
		}
		await getCatalog(false);
		if (catalogCache.source !== "kiotviet") {
			throw new Error(
				"Danh mục hiện không lấy từ KiotViet nên chưa thể tạo đơn KiotViet.",
			);
		}
		const result = await fetchKiotVietInvoiceCode(invoice);
		const localCode = String(invoice.localCode || invoice.code || "").trim();
		updated.localCode = localCode;
		updated.kiotvietCode = result.code || updated.kiotvietCode || "";
		updated.code =
			db.combineInvoiceCodes(localCode, updated.kiotvietCode) || updated.code;
		updated.kiotvietInvoiceId = result.id || "";
		updated.kiotvietUuid = result.uuid || "";
		updated.source = "kiotviet";
		updated.kiotvietSyncedAt = new Date().toISOString();
		updated.kiotvietSyncStatus = "synced";
		updated.kiotvietError = "";
	} catch (error) {
		updated.source = updated.source === "kiotviet" ? "kiotviet" : "local";
		updated.kiotvietSyncStatus =
			updated.source === "kiotviet" ? "synced" : "error";
		updated.kiotvietError = error.message || "Không đồng bộ được KiotViet.";
		console.warn(
			`[kiotviet] ${trigger} sync failed for ${updated.code}:`,
			error.message,
		);
	}
	await saveInvoice(updated);
	appendAdminAudit({
		action:
			trigger === "manual"
				? "invoice.kiotviet-sync.manual"
				: "invoice.kiotviet-sync.auto",
		role,
		invoiceId: updated.id,
		code: updated.code,
		month: updated.month,
		ok: updated.source === "kiotviet",
		kiotvietCode: updated.kiotvietCode || "",
		error: updated.kiotvietError || "",
	});
	return updated;
}

async function syncDueKiotVietInvoices() {
	if (kiotvietSyncRunning) return;
	if (!kiotvietEnabled()) return;
	kiotvietSyncRunning = true;
	try {
		try {
			await getCatalog(false);
		} catch (_error) {
			return;
		}
		if (catalogCache.source !== "kiotviet") return;
		const months = await listAvailableMonths();
		const now = Date.now();
		for (const month of months) {
			let rows = [];
			try {
				rows = await readMonthInvoices(month, { includeDeleted: true });
			} catch (error) {
				console.warn("[kiotviet] đọc tháng", month, "lỗi:", error.message);
				continue;
			}
			const due = rows.filter(invoice => {
				if (!invoice || invoice.deletedAt) return false;
				if (invoice.source === "kiotviet") return false;
				if (invoice.kiotvietSyncStatus !== "pending") return false;
				const dueMs = new Date(invoice.kiotvietSyncDueAt || 0).getTime();
				return Number.isFinite(dueMs) && dueMs > 0 && dueMs <= now;
			});
			for (const invoice of due) {
				const key = String(invoice.id);
				if (kiotvietSyncingIds.has(key)) continue;
				kiotvietSyncingIds.add(key);
				try {
					await syncInvoiceToKiotViet(invoice, {
						trigger: "auto",
						role: "system",
					});
				} catch (error) {
					console.error(
						"[kiotviet] auto sync lỗi:",
						invoice.code,
						error.message,
					);
				} finally {
					kiotvietSyncingIds.delete(key);
				}
			}
		}
	} finally {
		kiotvietSyncRunning = false;
	}
}

/* --------------------------- Checkout ---------------------------- */

const PAYMENT_METHODS = new Set(["cash", "transfer"]);
const PAYMENT_METHOD_LABELS = { cash: "Tiền mặt", transfer: "Chuyển khoản" };
const PAYMENT_METHOD_VALUES = new Set(["cash", "transfer"]);

app.post("/api/orders/checkout", async (req, res) => {
	try {
		const body = req.body || {};
		const rawItems = Array.isArray(body.items) ? body.items : [];
		if (!rawItems.length) {
			return res.status(400).json({ error: "Giỏ hàng đang trống." });
		}
		if (rawItems.length > 200) {
			return res
				.status(400)
				.json({ error: "Số lượng dòng món vượt quá giới hạn." });
		}

		const catalogData = await getCatalog(false);
		const productMap = catalogCache.productMap;
		const resolveCategoryMarkup = buildCategoryMarkupResolver(
			catalogData && catalogData.categories,
			config.markupByCategory,
			config.markupPercent,
		);

		const normalizedItems = [];
		for (const raw of rawItems) {
			const quantity = Math.round(toNumber(raw.quantity, 0));
			if (quantity < 1 || quantity > 999) {
				return res.status(400).json({ error: "Số lượng món không hợp lệ." });
			}
			const catalogProduct =
				raw.productId != null ? productMap.get(String(raw.productId)) : null;
			const basePrice = catalogProduct
				? catalogProduct.basePrice
				: roundVnd(raw.basePrice);
			if (basePrice <= 0) {
				return res.status(400).json({
					error: `Món "${raw.name || "không tên"}" chưa có giá bán hợp lệ.`,
				});
			}

			// Món thêm: luôn đối chiếu lại với KiotViet để giá và danh sách
			// món thêm do máy chủ quyết định, không tin giá từ trình duyệt.
			const toppings = [];
			const rawToppings = Array.isArray(raw.toppings) ? raw.toppings : [];
			if (rawToppings.length) {
				if (
					kiotvietEnabled() &&
					catalogCache.source === "kiotviet" &&
					catalogProduct
				) {
					const available =
						Array.isArray(catalogProduct.toppings) &&
						catalogProduct.toppings.length
							? catalogProduct.toppings
							: await fetchKiotVietToppings(catalogProduct.id);
					const availableMap = new Map(
						available.map(topping => [String(topping.id), topping]),
					);
					const seenToppings = new Set();
					for (const rawTopping of rawToppings.slice(0, 20)) {
						const toppingQuantity = Math.round(
							toNumber(rawTopping.quantity, 0),
						);
						if (toppingQuantity < 1 || toppingQuantity > 99) {
							return res.status(400).json({
								error: "Số lượng món thêm không hợp lệ.",
							});
						}
						const toppingId = String(
							rawTopping.productId || rawTopping.id || "",
						);
						const match = availableMap.get(toppingId);
						if (!match) {
							return res.status(400).json({
								error: `Món thêm "${rawTopping.name || toppingId}" không còn bán cho "${raw.name || "món"}".`,
							});
						}
						if (seenToppings.has(toppingId)) continue;
						seenToppings.add(toppingId);
						toppings.push({
							productId: match.id,
							productCode: match.code,
							name: match.name,
							unit: match.unit,
							categoryId: match.categoryId || "",
							basePrice: match.basePrice,
							quantity: toppingQuantity,
						});
					}
				}
			}

			normalizedItems.push({
				productId: raw.productId != null ? String(raw.productId) : "",
				productCode: String(
					(catalogProduct && catalogProduct.code) || raw.productCode || "",
				),
				name: String(
					(catalogProduct && catalogProduct.name) || raw.name || "Món",
				),
				unit: String(
					(catalogProduct && catalogProduct.unit) || raw.unit || "Phần",
				),
				categoryId: String(
					(catalogProduct && catalogProduct.categoryId) ||
						(!catalogProduct ? raw.categoryId || "" : ""),
				),
				basePrice,
				quantity,
				toppings,
				variantLabel: String(raw.variantLabel || "").slice(0, 80),
				note: String(raw.note || "").slice(0, 200),
			});
		}

		const requestedPaymentMethod =
			body.paymentMethod === undefined || body.paymentMethod === ""
				? "cash"
				: String(body.paymentMethod);
		if (!PAYMENT_METHODS.has(requestedPaymentMethod)) {
			return res.status(400).json({
				error: "Phương thức thanh toán chỉ hỗ trợ Tiền mặt hoặc Chuyển khoản.",
			});
		}
		const paymentMethod = requestedPaymentMethod;
		const totals = computeInvoiceTotals(
			normalizedItems,
			body.discountBase,
			config.markupPercent,
			config.scaleDiscount,
			resolveCategoryMarkup,
		);

		let invoiceSequence;
		try {
			invoiceSequence = await db.nextInvoiceSequence();
		} catch (error) {
			return res.status(503).json({
				error: `Không cấp được số hóa đơn (MySQL): ${error.message}`,
			});
		}
		const now = new Date();
		const month = monthKey(now);
		const localCode = `BM${String(invoiceSequence).padStart(4, "0")}`;
		const id = crypto.randomUUID();

		/* Bàn/thẻ: xác thực lại với DB, không tin tên bàn từ trình duyệt. */
		let tableRecord = null;
		if (
			body.tableId !== undefined &&
			body.tableId !== null &&
			body.tableId !== ""
		) {
			tableRecord = await db.getTable(body.tableId).catch(() => null);
			if (!tableRecord) {
				return res.status(400).json({ error: "Bàn/thẻ không tồn tại." });
			}
		}

		/* Mã khuyến mãi: máy chủ quyết định mức giảm. */
		let promo = null;
		let promoDiscount = 0;
		const promoCode = String(body.promoCode || "")
			.trim()
			.toUpperCase();
		if (promoCode) {
			promo = await db.findPromoByCode(promoCode).catch(() => null);
			const evaluated = db.evaluatePromo(promo, totals.customerTotal);
			if (!evaluated.ok) {
				return res
					.status(400)
					.json({ error: evaluated.error, code: "PROMO_INVALID" });
			}
			promoDiscount = evaluated.discount;
		}

		const customerTotal = Math.max(0, totals.customerTotal - promoDiscount);
		const partnerShare = Math.max(0, customerTotal - totals.baseAfterDiscount);
		const cashReceived = Math.max(0, roundVnd(body.cashReceived));
		const changeDue =
			paymentMethod === "cash" && cashReceived > 0
				? Math.max(0, cashReceived - customerTotal)
				: 0;

		const transferContent =
			`${bankConfig.addInfoPrefix || "BML"} ${localCode}`.trim();
		const qrUrl =
			paymentMethod === "transfer"
				? buildVietQrUrl(customerTotal, transferContent)
				: "";

		const invoice = {
			id,
			code: localCode,
			localCode,
			kiotvietCode: "",
			kiotvietInvoiceId: "",
			kiotvietUuid: "",
			source: "local",
			month,
			branchId: config.kiotviet.branchId || null,
			branchName: config.kiotviet.branchName || "",
			createdAt: now.toISOString(),
			cashierName: String(body.cashierName || "Thu ngân"),
			paymentMethod,
			paymentStatus: String(body.paymentStatus || "paid"),
			tableId: tableRecord ? tableRecord.id : null,
			tableName: tableRecord ? tableRecord.name : String(body.tableName || ""),
			promoCode: promo ? promo.code : "",
			promoName: promo ? promo.name : "",
			promoDiscount,
			cashReceived,
			changeDue,
			transferContent,
			bankQrUrl: qrUrl,
			items: totals.lines,
			markupPercent: totals.markupPercent,
			scaleDiscount: totals.scaleDiscount,
			baseTotal: totals.baseTotal,
			discountBase: totals.discountBase,
			baseAfterDiscount: totals.baseAfterDiscount,
			customerGoods: totals.customerGoods,
			customerDiscount: totals.customerDiscount,
			customerTotal,
			partnerShare,
			note: String(body.note || ""),
			kiotvietDescription: "",
			kiotvietSyncedAt: null,
			kiotvietError: "",
			// Thanh toán chỉ lưu trên web; đồng bộ KiotViet FNB sau 2 giờ (hoặc đẩy thủ công).
			kiotvietSyncStatus: "pending",
			kiotvietSyncDueAt: kiotvietSyncDueAt(now),
			kiotvietSyncAttempts: 0,
			kiotvietLastAttemptAt: null,
			shopName: config.shopName,
			shopAddress: config.shopAddress,
			shopPhone: config.shopPhone,
			shopSnapshot: {
				name: config.shopName,
				address: config.shopAddress,
				phone: config.shopPhone,
			},
		};

		invoice.kiotvietDescription = [`${invoice.code}`].filter(Boolean).join(" ");

		// Trừ tồn kho trước khi lưu hóa đơn để không ghi nhận đơn khi thiếu hàng.
		// Chỉ các sản phẩm đang bật theo dõi tồn kho mới bị trừ.
		let stockConsumed = [];
		if (db.isAvailable()) {
			const stockItems = [];
			for (const item of normalizedItems) {
				if (item.productId) {
					stockItems.push({
						productId: item.productId,
						quantity: item.quantity,
					});
				}
				for (const topping of item.toppings || []) {
					if (topping.productId) {
						stockItems.push({
							productId: topping.productId,
							quantity: topping.quantity,
						});
					}
				}
			}
			// Chế độ demo không chuẩn hóa món thêm vào hóa đơn: đối chiếu món thêm
			// với catalog để vẫn trừ tồn kho cho sản phẩm món thêm.
			const toppingsNormalized =
				kiotvietEnabled() && catalogCache.source === "kiotviet";
			if (!toppingsNormalized) {
				for (const raw of rawItems) {
					for (const rawTopping of Array.isArray(raw.toppings)
						? raw.toppings
						: []) {
						const toppingId = String(
							rawTopping.productId || rawTopping.id || "",
						);
						const match = productMap.get(toppingId);
						const toppingQty = Math.round(toNumber(rawTopping.quantity, 0));
						if (match && toppingQty >= 1 && toppingQty <= 99) {
							stockItems.push({
								productId: match.id,
								quantity: toppingQty,
							});
						}
					}
				}
			}
			try {
				const stockResult = await db.consumeInventory(stockItems, "pos");
				if (!stockResult.ok) {
					const detail = (stockResult.shortages || [])
						.map(
							shortage =>
								`${shortage.name}: còn ${Math.max(0, shortage.available)}, cần ${shortage.requested}`,
						)
						.join("; ");
					return res.status(409).json({
						error: `Không đủ tồn kho (${detail}).`,
						code: "OUT_OF_STOCK",
						shortages: stockResult.shortages || [],
					});
				}
				stockConsumed = stockResult.consumed || [];
			} catch (error) {
				console.error("[inventory] consume failed:", error.message);
				return res.status(500).json({
					error: `Không kiểm tra được tồn kho: ${error.message}`,
				});
			}
			if (stockConsumed.length) invoice.stockConsumed = stockConsumed;
		}

		// Không gọi KiotViet ngay khi thanh toán: hóa đơn nằm trên web với trạng thái
		// pending, bộ quét nền sẽ đẩy lên KiotViet FNB sau 2 giờ (hoặc admin đẩy thủ công).

		try {
			await saveInvoice(invoice);
		} catch (error) {
			if (stockConsumed.length) {
				await db
					.releaseInventory(stockConsumed, "rollback")
					.catch(releaseError =>
						console.warn("[inventory] rollback failed:", releaseError.message),
					);
				await writeInventoryBackup();
			}
			throw error;
		}
		if (stockConsumed.length) await writeInventoryBackup();
		if (promo && promoDiscount > 0) {
			await db.markPromoUsed(promo.id).catch(() => {});
		}

		res.json({
			ok: true,
			invoice,
			payment: {
				method: paymentMethod,
				status: invoice.paymentStatus,
				cashReceived,
				changeDue,
				qrUrl,
				transferContent,
				bank: publicBankConfig(),
			},
			settings: {
				markupPercent: config.markupPercent,
				markupByCategory: { ...config.markupByCategory },
				scaleDiscount: config.scaleDiscount,
				receipt: config.receipt,
			},
			kiotvietWarning: invoice.kiotvietError || "",
		});
	} catch (error) {
		console.error("[checkout] failed:", error);
		res.status(500).json({ error: error.message || "Không thể tạo hóa đơn." });
	}
});

app.get("/api/orders/:id", async (req, res) => {
	try {
		const invoice = await findInvoiceById(req.params.id, req.query.month);
		if (!invoice)
			return res.status(404).json({ error: "Không tìm thấy hóa đơn." });
		res.json({ invoice });
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

/* --------------------------- Admin data -------------------------- */

app.get(
	"/api/admin/months",
	requirePermission("overview.view", "invoices.view"),
	async (_req, res) => {
		const months = await listAvailableMonths();
		res.json({
			current: monthKey(),
			months: months.map(key => ({ key, label: monthLabel(key) })),
		});
	},
);

function buildStats(invoices) {
	const totals = invoices.reduce(
		(acc, invoice) => {
			acc.orders += 1;
			acc.baseTotal += toNumber(invoice.baseTotal);
			acc.discountBase += toNumber(invoice.discountBase);
			acc.baseRevenue += toNumber(invoice.baseAfterDiscount);
			acc.customerRevenue += toNumber(invoice.customerTotal);
			acc.partnerShare += toNumber(invoice.partnerShare);
			acc.items += (invoice.items || []).reduce(
				(sum, item) => sum + toNumber(item.quantity),
				0,
			);
			const paymentKey = invoice.paymentMethod === "cash" ? "cash" : "transfer";
			acc.payment[paymentKey] =
				(acc.payment[paymentKey] || 0) + toNumber(invoice.customerTotal);
			return acc;
		},
		{
			orders: 0,
			baseTotal: 0,
			discountBase: 0,
			baseRevenue: 0,
			customerRevenue: 0,
			partnerShare: 0,
			items: 0,
			payment: { cash: 0, transfer: 0 },
		},
	);

	return {
		...totals,
		averageTicket: totals.orders
			? Math.round(totals.customerRevenue / totals.orders)
			: 0,
		averageMarkup: totals.baseRevenue
			? Math.round((totals.partnerShare / totals.baseRevenue) * 1000) / 10
			: 0,
		syncedOrders: invoices.filter(invoice => invoice.source === "kiotviet")
			.length,
		pendingOrders: invoices.filter(invoice => invoice.source !== "kiotviet")
			.length,
	};
}

function splitInvoicesByDeleted(allInvoices) {
	const active = [];
	const deleted = [];
	for (const invoice of allInvoices || []) {
		if (invoice && invoice.deletedAt) deleted.push(invoice);
		else if (invoice) active.push(invoice);
	}
	active.sort(
		(a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
	);
	deleted.sort(
		(a, b) => new Date(b.deletedAt).getTime() - new Date(a.deletedAt).getTime(),
	);
	return { active, deleted };
}

function statsWithDeleted(active, deleted) {
	return {
		...buildStats(active),
		deletedOrders: deleted.length,
		deletedRevenue: deleted.reduce(
			(sum, invoice) => sum + toNumber(invoice.customerTotal),
			0,
		),
	};
}

app.get(
	"/api/admin/invoices",
	requirePermission("invoices.view"),
	async (req, res) => {
		try {
			const key = MONTH_RE.test(String(req.query.month || ""))
				? String(req.query.month)
				: monthKey();
			const all = await readMonthInvoices(key, { includeDeleted: true });
			const { active, deleted } = splitInvoicesByDeleted(all);
			res.json({
				month: key,
				label: monthLabel(key),
				invoices: active,
				deletedInvoices: deleted,
				stats: statsWithDeleted(active, deleted),
			});
		} catch (error) {
			res.status(500).json({ error: error.message });
		}
	},
);

app.get(
	"/api/admin/stats",
	requirePermission("overview.view", "invoices.view"),
	async (req, res) => {
		try {
			const key = MONTH_RE.test(String(req.query.month || ""))
				? String(req.query.month)
				: monthKey();
			const all = await readMonthInvoices(key, { includeDeleted: true });
			const { active, deleted } = splitInvoicesByDeleted(all);
			res.json({
				month: key,
				label: monthLabel(key),
				updatedAt: new Date().toISOString(),
				stats: statsWithDeleted(active, deleted),
				invoices: active,
				deletedInvoices: deleted,
				availableMonths: await listAvailableMonths(),
			});
		} catch (error) {
			res.status(500).json({ error: error.message });
		}
	},
);

app.get(
	"/api/admin/invoices/:id",
	requirePermission("invoices.view"),
	async (req, res) => {
		try {
			const invoice = await findInvoiceById(req.params.id, req.query.month);
			if (!invoice)
				return res.status(404).json({ error: "Không tìm thấy hóa đơn." });
			res.json({ invoice });
		} catch (error) {
			res.status(500).json({ error: error.message });
		}
	},
);

app.post(
	"/api/admin/invoices/:id/kiotviet-sync",
	requirePermission("invoices.push"),
	async (req, res) => {
		const invoiceId = String(req.params.id || "");
		if (!invoiceId) return res.status(400).json({ error: "Thiếu mã hóa đơn." });
		if (kiotvietSyncingIds.has(invoiceId)) {
			return res.status(409).json({
				error: "Hóa đơn này đang được đồng bộ KiotViet, vui lòng chờ.",
			});
		}
		try {
			const invoice = await findInvoiceById(invoiceId, req.query.month);
			if (!invoice) {
				return res.status(404).json({ error: "Không tìm thấy hóa đơn." });
			}
			if (invoice.deletedAt) {
				return res
					.status(409)
					.json({ error: "Hóa đơn đã xóa mềm, không thể đẩy lên KiotViet." });
			}
			if (invoice.source === "kiotviet" && invoice.kiotvietSyncedAt) {
				return res.status(409).json({
					error: "Hóa đơn này đã được đồng bộ KiotViet trước đó.",
					code: "ALREADY_SYNCED",
					invoice,
				});
			}
			kiotvietSyncingIds.add(invoiceId);
			try {
				const updated = await syncInvoiceToKiotViet(invoice, {
					trigger: "manual",
					role: req.auth.role,
				});
				if (updated.source !== "kiotviet") {
					return res.status(502).json({
						error:
							updated.kiotvietError ||
							"Không đồng bộ được hóa đơn lên KiotViet.",
						invoice: updated,
					});
				}
				res.json({
					ok: true,
					invoice: updated,
					message:
						updated.localCode && updated.localCode !== updated.code
							? `Đã đẩy ${updated.localCode} lên KiotViet FNB · mã hóa đơn đối chiếu ${updated.code}.`
							: `Đã đẩy ${updated.code} lên KiotViet FNB${
									updated.kiotvietCode ? ` · mã ${updated.kiotvietCode}` : ""
								}.`,
				});
			} finally {
				kiotvietSyncingIds.delete(invoiceId);
			}
		} catch (error) {
			kiotvietSyncingIds.delete(invoiceId);
			console.error("[kiotviet] manual sync error:", error);
			res
				.status(500)
				.json({ error: error.message || "Không đồng bộ được KiotViet." });
		}
	},
);

app.delete(
	"/api/admin/invoices/:id",
	requirePermission("invoices.delete"),
	async (req, res) => {
		try {
			const invoice = await findInvoiceById(req.params.id, req.query.month);
			if (!invoice)
				return res.status(404).json({ error: "Không tìm thấy hóa đơn." });
			if (invoice.deletedAt) {
				return res
					.status(409)
					.json({ error: "Hóa đơn này đã được xóa mềm trước đó." });
			}

			const key = MONTH_RE.test(String(invoice.month || ""))
				? String(invoice.month)
				: MONTH_RE.test(String(req.query.month || ""))
					? String(req.query.month)
					: monthKey();
			const deletedAt = new Date().toISOString();
			const deletedBy = req.auth.role;
			const deleteReason = String((req.body && req.body.reason) || "")
				.trim()
				.slice(0, 255);
			const updated = {
				...invoice,
				deletedAt,
				deletedBy,
				deletedByName: req.auth.displayName || "",
				deletedByUsername: req.auth.username || "",
				deleteReason,
			};

			if (db.isAvailable()) {
				try {
					await db.softDeleteInvoiceRecord(
						invoice.id,
						deletedAt,
						deletedBy,
						deleteReason,
						updated,
					);
				} catch (error) {
					console.error("[db] soft delete invoice failed:", error.message);
					return res.status(500).json({
						error: `Không xóa mềm được hóa đơn trong MySQL: ${error.message}`,
					});
				}
			}

			if (invoice.promoCode && Number(invoice.promoDiscount) > 0) {
				await db.releasePromoUse(invoice.promoCode).catch(error => {
					console.warn("[db] release promo use:", error.message);
				});
			}

			let stockReleased = [];
			if (
				Array.isArray(invoice.stockConsumed) &&
				invoice.stockConsumed.length &&
				db.isAvailable()
			) {
				try {
					const released = await db.releaseInventory(
						invoice.stockConsumed,
						deletedBy,
					);
					stockReleased = released.released || [];
					if (stockReleased.length) await writeInventoryBackup();
				} catch (error) {
					console.warn(
						"[inventory] release on soft-delete failed:",
						error.message,
					);
				}
			}

			appendAdminAudit({
				action: "invoice.soft-delete",
				role: deletedBy,
				invoiceId: invoice.id,
				code: invoice.code,
				month: key,
				reason: deleteReason,
				...auditClient(req),
			});

			res.json({
				ok: true,
				softDeleted: {
					id: invoice.id,
					code: invoice.code,
					month: key,
					deletedAt,
					deletedBy,
					deletedByLabel: roleLabel(deletedBy),
				},
				stockReleased,
				kiotvietNote:
					invoice.source === "kiotviet"
						? "Đơn trên KiotViet FNB không bị hủy tự động — hãy hủy thủ công trên FNB nếu cần."
						: invoice.kiotvietSyncStatus === "pending"
							? "Hóa đơn đang chờ đồng bộ KiotViet sẽ không được đẩy lên KiotViet."
							: "",
			});
		} catch (error) {
			res.status(500).json({ error: error.message });
		}
	},
);

app.patch(
	"/api/admin/invoices/:id/payment-method",
	requirePermission("invoices.edit_payment"),
	async (req, res) => {
		try {
			if (!db.isAvailable()) {
				return res.status(503).json({
					error: "MySQL chưa sẵn sàng để cập nhật hóa đơn.",
				});
			}
			const invoice = await findInvoiceById(req.params.id, req.query.month);
			if (!invoice) {
				return res.status(404).json({ error: "Không tìm thấy hóa đơn." });
			}
			if (invoice.deletedAt) {
				return res.status(409).json({
					error: "Hóa đơn đã xóa mềm, không thể sửa phương thức thanh toán.",
				});
			}
			const nextMethod = String(
				(req.body && req.body.paymentMethod) || "",
			).trim();
			if (!PAYMENT_METHOD_VALUES.has(nextMethod)) {
				return res.status(400).json({
					error:
						"Phương thức thanh toán chỉ hỗ trợ Tiền mặt hoặc Chuyển khoản.",
				});
			}
			const previousMethod = ["cash", "transfer"].includes(
				invoice.paymentMethod,
			)
				? invoice.paymentMethod
				: ["card", "wallet"].includes(invoice.paymentMethod)
					? "transfer"
					: "cash";
			if (
				["cash", "transfer"].includes(String(invoice.paymentMethod || "")) &&
				previousMethod === nextMethod
			) {
				return res.status(400).json({
					error: "Hóa đơn đang dùng đúng phương thức thanh toán này.",
				});
			}
			const reason = String((req.body && req.body.reason) || "")
				.trim()
				.slice(0, 255);
			const changedAt = new Date().toISOString();
			const customerTotal = Math.max(0, roundVnd(invoice.customerTotal));
			const updated = {
				...invoice,
				paymentMethod: nextMethod,
			};
			if (nextMethod === "cash") {
				updated.cashReceived = customerTotal;
				updated.changeDue = 0;
				updated.bankQrUrl = "";
			} else {
				updated.cashReceived = 0;
				updated.changeDue = 0;
				const transferContent = String(
					invoice.transferContent ||
						`${bankConfig.addInfoPrefix || "BML"} ${invoice.localCode || invoice.code || ""}`,
				).trim();
				updated.transferContent = transferContent;
				updated.bankQrUrl = buildVietQrUrl(customerTotal, transferContent);
			}
			const history = Array.isArray(invoice.paymentHistory)
				? invoice.paymentHistory.slice(-49)
				: [];
			history.push({
				at: changedAt,
				from: previousMethod,
				fromLabel: PAYMENT_METHOD_LABELS[previousMethod],
				to: nextMethod,
				toLabel: PAYMENT_METHOD_LABELS[nextMethod],
				byId: req.auth.id,
				byName: req.auth.displayName || "",
				byUsername: req.auth.username || "",
				byRole: req.auth.role || "",
				reason,
			});
			updated.paymentHistory = history;
			const saved = await db.updateInvoicePaymentRecord(
				invoice.id,
				nextMethod,
				updated,
			);
			if (!saved) {
				return res.status(409).json({
					error: "Không cập nhật được hóa đơn (có thể vừa bị xóa mềm).",
				});
			}
			appendAdminAudit({
				action: "invoice.payment-update",
				role: req.auth.role,
				invoiceId: invoice.id,
				code: invoice.code,
				month: invoice.month || "",
				from: previousMethod,
				to: nextMethod,
				reason,
				...auditActor(req),
				...auditClient(req),
			});
			res.json({
				ok: true,
				invoice: updated,
				message: `Đã cập nhật ${invoice.code} sang ${PAYMENT_METHOD_LABELS[nextMethod]}.`,
			});
		} catch (error) {
			res.status(500).json({ error: error.message });
		}
	},
);

app.post(
	"/api/admin/invoices/:id/restore",
	requirePermission("invoices.restore"),
	async (req, res) => {
		try {
			const invoice = await findInvoiceById(req.params.id, req.query.month);
			if (!invoice)
				return res.status(404).json({ error: "Không tìm thấy hóa đơn." });
			if (!invoice.deletedAt) {
				return res
					.status(409)
					.json({ error: "Hóa đơn này không nằm trong danh sách đã xóa mềm." });
			}

			const key = MONTH_RE.test(String(invoice.month || ""))
				? String(invoice.month)
				: MONTH_RE.test(String(req.query.month || ""))
					? String(req.query.month)
					: monthKey();
			const restored = { ...invoice };
			delete restored.deletedAt;
			delete restored.deletedBy;
			delete restored.deleteReason;

			let stockRestored = [];
			if (
				Array.isArray(invoice.stockConsumed) &&
				invoice.stockConsumed.length &&
				db.isAvailable()
			) {
				try {
					const consumed = await db.consumeInventory(
						invoice.stockConsumed,
						req.auth.role,
					);
					if (!consumed.ok) {
						const detail = (consumed.shortages || [])
							.map(
								shortage =>
									`${shortage.name}: còn ${Math.max(0, shortage.available)}, cần ${shortage.requested}`,
							)
							.join("; ");
						return res.status(409).json({
							error: `Không đủ tồn kho để khôi phục hóa đơn (${detail}). Hãy nhập thêm tồn kho rồi thử lại.`,
							code: "OUT_OF_STOCK",
							shortages: consumed.shortages || [],
						});
					}
					stockRestored = consumed.consumed || [];
				} catch (error) {
					console.error(
						"[inventory] consume on restore failed:",
						error.message,
					);
					return res.status(500).json({
						error: `Không kiểm tra được tồn kho để khôi phục: ${error.message}`,
					});
				}
			}

			if (db.isAvailable()) {
				try {
					await db.restoreInvoiceRecord(invoice.id, restored);
				} catch (error) {
					if (stockRestored.length) {
						await db
							.releaseInventory(stockRestored, "rollback")
							.catch(() => {});
						await writeInventoryBackup();
					}
					console.error("[db] restore invoice failed:", error.message);
					return res.status(500).json({
						error: `Không khôi phục được hóa đơn trong MySQL: ${error.message}`,
					});
				}
			}

			if (invoice.promoCode && Number(invoice.promoDiscount) > 0) {
				try {
					const promo = await db.findPromoByCode(invoice.promoCode);
					if (promo) await db.markPromoUsed(promo.id);
				} catch (error) {
					console.warn("[db] re-mark promo use:", error.message);
				}
			}

			if (stockRestored.length) await writeInventoryBackup();

			appendAdminAudit({
				action: "invoice.restore",
				role: req.auth.role,
				invoiceId: invoice.id,
				code: invoice.code,
				month: key,
				...auditClient(req),
			});

			res.json({
				ok: true,
				restored: { id: invoice.id, code: invoice.code, month: key },
				stockRestored,
			});
		} catch (error) {
			res.status(500).json({ error: error.message });
		}
	},
);

app.delete(
	"/api/admin/invoices/:id/purge",
	requireRoles("admin"),
	async (req, res) => {
		try {
			if (!db.isAvailable()) {
				return res.status(503).json({
					error: "MySQL chưa sẵn sàng để xóa vĩnh viễn hóa đơn.",
				});
			}
			const invoice = await findInvoiceById(req.params.id, req.query.month);
			if (!invoice) {
				return res.status(404).json({ error: "Không tìm thấy hóa đơn." });
			}
			if (!invoice.deletedAt) {
				return res.status(409).json({
					error: "Chỉ xóa vĩnh viễn được hóa đơn đã hủy (xóa mềm).",
				});
			}
			const key = MONTH_RE.test(String(invoice.month || ""))
				? String(invoice.month)
				: monthKey();
			const purged = await db.purgeInvoiceRecord(invoice.id);
			if (!purged) {
				return res.status(409).json({
					error:
						"Không xóa được hóa đơn (có thể đã được khôi phục hoặc đã bị xóa trước đó).",
				});
			}
			appendAdminAudit({
				action: "invoice.purge",
				role: req.auth.role,
				invoiceId: invoice.id,
				code: invoice.code,
				month: key,
				customerTotal: Number(invoice.customerTotal) || 0,
				deletedAt: invoice.deletedAt,
				deleteReason: invoice.deleteReason || "",
				...auditClient(req),
			});
			res.json({
				ok: true,
				purged: {
					id: invoice.id,
					code: invoice.code,
					month: key,
					customerTotal: Number(invoice.customerTotal) || 0,
				},
			});
		} catch (error) {
			res.status(500).json({ error: error.message });
		}
	},
);

const PAYMENT_KEYS = ["cash", "transfer"];
const EOD_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function emptyPaymentBucket() {
	return { count: 0, amount: 0 };
}

function buildEndOfDayReport(date, activeInvoices, deletedOnDay, generatedBy) {
	const payment = {};
	for (const key of PAYMENT_KEYS) payment[key] = emptyPaymentBucket();

	const report = {
		date,
		reportCode: "",
		generatedAt: new Date().toISOString(),
		generatedBy,
		shopName: config.shopName || "",
		branchName: config.kiotviet.branchName || config.shopName || "",
		orders: 0,
		items: 0,
		goodsTotal: 0,
		customerDiscount: 0,
		promoDiscount: 0,
		discountTotal: 0,
		discountedOrders: 0,
		revenue: 0,
		baseRevenue: 0,
		partnerShare: 0,
		averageTicket: 0,
		cashReceivedTotal: 0,
		changeTotal: 0,
		payment,
		deletedCount: deletedOnDay.length,
		deletedAmount: deletedOnDay.reduce(
			(sum, invoice) => sum + toNumber(invoice.customerTotal),
			0,
		),
	};

	for (const invoice of activeInvoices) {
		report.orders += 1;
		report.items += (invoice.items || []).reduce(
			(sum, item) => sum + Math.round(toNumber(item.quantity)),
			0,
		);
		report.goodsTotal += toNumber(invoice.customerGoods);
		report.customerDiscount += toNumber(invoice.customerDiscount);
		report.promoDiscount += toNumber(invoice.promoDiscount);
		if (
			toNumber(invoice.customerDiscount) + toNumber(invoice.promoDiscount) >
			0
		) {
			report.discountedOrders += 1;
		}
		report.revenue += toNumber(invoice.customerTotal);
		report.baseRevenue += toNumber(invoice.baseAfterDiscount);
		report.partnerShare += toNumber(invoice.partnerShare);
		const legacyNonCash = ["transfer", "card", "wallet"].includes(
			invoice.paymentMethod,
		);
		const method = legacyNonCash ? "transfer" : "cash";
		payment[method].count += 1;
		payment[method].amount += toNumber(invoice.customerTotal);
		if (method === "cash") {
			report.cashReceivedTotal += toNumber(invoice.cashReceived);
			report.changeTotal += toNumber(invoice.changeDue);
		}
	}

	report.discountTotal = report.customerDiscount + report.promoDiscount;
	report.averageTicket = report.orders
		? Math.round(report.revenue / report.orders)
		: 0;
	const p = datePartsVN(new Date());
	report.reportCode = `EOD-${date.replace(/-/g, "")}-${p.hour}${p.minute}`;
	return report;
}

// Báo cáo cuối ngày: nhân viên được xem/in đối chiếu két KHÔNG cần đăng nhập.
// Nếu có token hợp lệ (admin/quản lý) vẫn ghi nhận đúng vai trò ở "Người lập".
app.get("/api/admin/reports/end-of-day", optionalAuth, async (req, res) => {
	try {
		const rawDate = String(req.query.date || "").trim();
		const parsedDate = EOD_DATE_RE.test(rawDate)
			? new Date(`${rawDate}T12:00:00+07:00`)
			: null;
		const valid =
			parsedDate &&
			!Number.isNaN(parsedDate.getTime()) &&
			dateKeyVN(parsedDate) === rawDate;
		const date = valid ? rawDate : dateKeyVN(new Date());
		const month = date.slice(0, 7).replace("-", "_");
		const all = await readMonthInvoices(month, { includeDeleted: true });
		const active = [];
		const deletedOnDay = [];
		for (const invoice of all) {
			if (!invoice || !invoice.createdAt) continue;
			const created = new Date(invoice.createdAt);
			if (Number.isNaN(created.getTime()) || dateKeyVN(created) !== date)
				continue;
			if (invoice.deletedAt) deletedOnDay.push(invoice);
			else active.push(invoice);
		}
		active.sort(
			(a, b) =>
				new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
		);
		const report = buildEndOfDayReport(
			date,
			active,
			deletedOnDay,
			req.auth ? req.auth.displayName || roleLabel(req.auth.role) : "Nhân viên",
		);
		res.setHeader("Cache-Control", "no-store");
		res.json({ ok: true, report });
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

app.get(
	"/api/admin/export",
	requirePermission("invoices.view"),
	async (req, res) => {
		try {
			const key = MONTH_RE.test(String(req.query.month || ""))
				? String(req.query.month)
				: monthKey();
			const invoices = await readMonthInvoices(key, { includeDeleted: true });
			invoices.sort(
				(a, b) =>
					new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
			);
			const csv = buildCsv(CSV_HEADERS, invoices.map(invoiceToCsvRow));
			const fileName = `bao-cao-bao-minh-legacy-${key}.csv`;
			res.setHeader("Content-Type", "text/csv; charset=utf-8");
			res.setHeader(
				"Content-Disposition",
				`attachment; filename="${fileName}"`,
			);
			res.send(`\uFEFF${csv}`);
		} catch (error) {
			res.status(500).json({ error: error.message });
		}
	},
);

/* --------------------------- Static SPA -------------------------- */

const candidateFrontendDirs = [
	path.join(ROOT_DIR, "..", "frontend", "dist"),
	path.join(ROOT_DIR, "public"),
];
const frontendDist = candidateFrontendDirs.find(dir =>
	fs.existsSync(path.join(dir, "index.html")),
);

if (frontendDist) {
	app.use(express.static(frontendDist, { index: false, maxAge: "1h" }));
}

app.get(/^\/(?!api\/).*/, (req, res, next) => {
	if (!frontendDist) {
		return res
			.status(200)
			.type("html")
			.send(
				"<h1>BẢO MINH LEGACY POS API</h1><p>Backend đang chạy. Hãy chạy frontend bằng <code>npm run dev</code> trong thư mục frontend, hoặc build frontend để phục vụ tại đây.</p>",
			);
	}
	res.sendFile(path.join(frontendDist, "index.html"), error => {
		if (error) next(error);
	});
});

app.use((req, res) => {
	res.status(404).json({ error: "Không tìm thấy đường dẫn API." });
});

app.use((error, _req, res, _next) => {
	console.error("[server] Unhandled error:", error);
	if (error && error.type === "entity.parse.failed") {
		return res
			.status(400)
			.json({ error: "Dữ liệu JSON gửi lên không hợp lệ." });
	}
	if (error && error.type === "entity.too.large") {
		return res.status(413).json({
			error: "Dữ liệu gửi lên quá lớn (ảnh tối đa 8MB).",
		});
	}
	res.status(500).json({ error: error.message || "Lỗi máy chủ." });
});

/* ------------------------------------------------------------------ */
/* Bootstrap                                                           */
/* ------------------------------------------------------------------ */

async function bootstrap() {
	await ensureDir(DATA_DIR);
	const dbStatus = await db.initDatabase();
	let configMigration = { migrated: false, stored: false };
	if (dbStatus.available) {
		await initAuth();
		configMigration = await loadConfigFromDatabase();
	}
	await loadBankConfig();
	await loadCustomerImages();
	let migrated = 0;
	if (dbStatus.available) {
		try {
			const result = await db.migrateJsonInvoices(DATA_DIR);
			migrated = result.migrated;
		} catch (error) {
			console.warn("[db] migration:", error.message);
		}
	}
	const port = process.env.PORT ? Number(process.env.PORT) : config.server.port;
	app.listen(port, () => {
		console.log("");
		console.log("  ╔══════════════════════════════════════════╗");
		console.log("  ║   BẢO MINH LEGACY — POS & REMOTE ADMIN   ║");
		console.log("  ╚══════════════════════════════════════════╝");
		console.log(`  API      : http://localhost:${port}/api`);
		console.log(`  Dữ liệu  : ${DATA_DIR}`);
		console.log(`  Tháng    : ${monthKey()}`);
	});
	// Bộ quét nền: tự đẩy hóa đơn pending lên KiotViet khi đến hạn (sau 2 giờ).
	const runDueSync = () => {
		syncDueKiotVietInvoices().catch(error =>
			console.warn("[kiotviet] sync scanner:", error.message),
		);
	};
	setTimeout(runDueSync, 10_000).unref?.();
	setInterval(runDueSync, KIOTVIET_SYNC_SCAN_MS).unref?.();
}

process.on("unhandledRejection", reason => {
	console.error("[server] unhandledRejection:", reason);
});

bootstrap().catch(error => {
	console.error("Không thể khởi động server:", error);
	process.exit(1);
});
