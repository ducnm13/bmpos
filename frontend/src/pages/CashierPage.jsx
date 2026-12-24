import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
	api,
	clearAdminToken,
	getAdminToken,
	getRememberLoginPreference,
	setAdminToken,
} from "../api.js";
import { hasAdminPageAccess } from "../utils/permissions.js";
import {
	buildCategoryMap,
	calcTotals,
	formatClock,
	formatDateTime,
	formatNumber,
	formatVariantLabel,
	formatVnd,
	normalizeVi,
	paymentLabel,
	resolveMarkupPercent,
} from "../utils/format.js";
import Toast from "../components/Toast.jsx";
import ReceiptPrint, { KitchenReceipt } from "../components/ReceiptPrint.jsx";
import QrSlip from "../components/QrSlip.jsx";
import PaymentModal from "../components/PaymentModal.jsx";
import TablePicker from "../components/TablePicker.jsx";
import { DEFAULT_RECEIPT_TEMPLATE } from "../utils/receiptTemplate.js";
import {
	buildTransferContent,
	buildVietQrUrl,
	vietQrReady,
} from "../utils/vietqr.js";
import { printInBrowser } from "../utils/browserPrint.js";
import { getServerUrl, isNativePlatform } from "../utils/native.js";
import { showCustomerDisplay } from "../utils/customerDisplay.js";
import { kiotvietSyncInfo } from "../utils/kiotvietSync.js";
import {
	describeThermalError,
	getPrinterConfig,
	isNativePrinterAvailable,
	printElement,
} from "../utils/thermalPrinter.js";
import PrinterSettings from "../components/PrinterSettings.jsx";
import {
	IconBag,
	IconBell,
	IconBolt,
	IconCart,
	IconCash,
	IconChair,
	IconCheck,
	IconChevron,
	IconClose,
	IconDownload,
	IconEdit,
	IconEye,
	IconEyeOff,
	IconGrid,
	IconHeadset,
	IconHelp,
	IconGift,
	IconDish,
	IconOrderEmpty,
	IconKeyboard,
	IconLock,
	IconLogout,
	IconMenu,
	IconMinus,
	IconNote,
	IconPin,
	IconPlus,
	IconPrint,
	IconReceipt,
	IconRefresh,
	IconScooter,
	IconSearch,
	IconSettings,
	IconStore,
	IconTrash,
	IconUser,
	IconUsers,
	IconWarning,
} from "../components/Icons.jsx";

const TILE_PALETTES = [
	["#eef6ff", "#dbeafe"],
	["#fff7ed", "#ffedd5"],
	["#ecfdf5", "#d1fae5"],
	["#fdf4ff", "#fae8ff"],
	["#fefce8", "#fef9c3"],
	["#fef2f2", "#fee2e2"],
];

const EMOJI_RULES = [
	{
		keys: [
			"ca phe",
			"coffee",
			"espresso",
			"latte",
			"cappuccino",
			"bac xiu",
			"cold brew",
		],
		emoji: "☕",
	},
	{ keys: ["tra ", "matcha", "tra"], emoji: "🍵" },
	{
		keys: ["banh", "croissant", "tiramisu", "cheesecake", "cake"],
		emoji: "🍰",
	},
	{ keys: ["com", "mi ", "mi y", "banh mi", "pho", "bun"], emoji: "🍜" },
	{ keys: ["nuoc", "suoi", "soda", "juice"], emoji: "💧" },
	{ keys: ["khan"], emoji: "🧻" },
];

function emojiFor(product, categories) {
	if (product.emoji) return product.emoji;
	const category = (categories || []).find(
		item => item.id === product.categoryId,
	);
	const haystack = normalizeVi(
		`${category ? category.name : ""} ${product.name || ""}`,
	);
	for (const rule of EMOJI_RULES) {
		if (rule.keys.some(key => haystack.includes(key))) return rule.emoji;
	}
	return "🍽️";
}

function tileStyle(index) {
	const palette = TILE_PALETTES[index % TILE_PALETTES.length];
	return { "--tile-a": palette[0], "--tile-b": palette[1] };
}

// Giá khách = giá gốc KiotViet + % markup, làm tròn từng đơn giá.
function customerPrice(basePrice, markupPercent) {
	const factor = 1 + (Number(markupPercent) || 0) / 100;
	return Math.round((Number(basePrice) || 0) * factor);
}

// Giá hiển thị trên ô món (gộp nhiều biến thể có thể khác danh mục / % cộng).
function productDisplayInfo(product, categoryMarkup) {
	const fallbackCategoryId =
		product.categoryId ||
		(Array.isArray(product.categoryIds) ? product.categoryIds[0] : "") ||
		"";
	const variants =
		Array.isArray(product.variants) && product.variants.length
			? product.variants
			: [{ basePrice: product.basePrice, categoryId: fallbackCategoryId }];
	const prices = variants.map(variant =>
		customerPrice(
			variant.basePrice,
			categoryMarkup(variant.categoryId || fallbackCategoryId),
		),
	);
	const minPrice = Math.min(...prices);
	const maxPrice = Math.max(...prices);
	return { price: minPrice, hasRange: maxPrice > minPrice };
}

function variantStockInfo(variant) {
	const inventory = variant && variant.inventory;
	if (!inventory || !inventory.tracked) return null;
	const qty = Math.max(0, Math.round(Number(inventory.stockQty) || 0));
	const minStock = Math.max(0, Math.round(Number(inventory.minStock) || 0));
	return {
		qty,
		minStock,
		out: qty <= 0,
		low: qty > 0 && qty <= minStock,
	};
}

// Tổng hợp tồn kho của các biến thể đang theo dõi trong một ô món.
// Chỉ báo "Hết hàng" khi tất cả biến thể đều theo dõi và đều hết tồn.
function productStockSummary(product) {
	const variants =
		Array.isArray(product.variants) && product.variants.length
			? product.variants
			: [product];
	const tracked = variants.filter(
		variant => variant.inventory && variant.inventory.tracked,
	);
	if (!tracked.length) return null;
	const total = tracked.reduce(
		(sum, variant) =>
			sum + Math.max(0, Math.round(Number(variant.inventory.stockQty) || 0)),
		0,
	);
	const allTracked = tracked.length === variants.length;
	const out = allTracked && total <= 0;
	const low =
		!out &&
		tracked.some(variant => {
			const info = variantStockInfo(variant);
			return Boolean(info && (info.low || info.out));
		});
	return { total, trackedCount: tracked.length, allTracked, out, low };
}

// Nhãn bảng giá từ danh mục lá, ví dụ CF_BML → BML.
function priceBookLabel(category) {
	if (!category) return "";
	const name = String(category.name || "").trim();
	const match = name.match(/^[A-Z0-9]+_([A-Z0-9]+)$/i);
	return match ? match[1].toUpperCase() : name;
}

function cartKey(product) {
	return String(
		product.productId || product.id || product.productCode || product.name,
	);
}

function makeCartKey(product, toppings, note) {
	const base = cartKey(product);
	const signature = (toppings || [])
		.filter(topping => Number(topping.quantity) > 0)
		.map(topping => `${topping.productId || topping.id}x${topping.quantity}`)
		.sort()
		.join(",");
	const trimmedNote = String(note || "").trim();
	if (!signature && !trimmedNote) return base;
	return `${base}|${signature}|${trimmedNote}`;
}

export default function CashierPage({ onChangeServer }) {
	const [catalog, setCatalog] = useState({
		categories: [],
		products: [],
		source: "demo",
	});
	const [loadingCatalog, setLoadingCatalog] = useState(true);
	const [catalogError, setCatalogError] = useState("");
	const [settings, setSettings] = useState({
		markupPercent: 10,
		markupByCategory: {},
		scaleDiscount: true,
		shopName: "BẢO MINH LEGACY",
		shopPhone: "",
		branchName: "",
		menuRevision: 0,
		receipt: DEFAULT_RECEIPT_TEMPLATE,
		bank: { enabled: false },
	});
	const [activeGroup, setActiveGroup] = useState("all");
	const [activeSub, setActiveSub] = useState("all");
	const [search, setSearch] = useState("");
	const [cart, setCart] = useState([]);
	const [discountInput, setDiscountInput] = useState("");
	const [paymentMethod, setPaymentMethod] = useState("cash");
	const [submitting, setSubmitting] = useState(false);
	const [lastInvoice, setLastInvoice] = useState(null);
	const [printNonce, setPrintNonce] = useState(0);
	const [printKind, setPrintKind] = useState("receipt");
	const [qrSlip, setQrSlip] = useState(null);
	const [showSuccess, setShowSuccess] = useState(false);
	const [toast, setToast] = useState(null);
	const [clock, setClock] = useState(() => formatClock());
	const [toppingModal, setToppingModal] = useState(null);
	const [toppingBusyId, setToppingBusyId] = useState("");

	const [tables, setTables] = useState([]);
	const [tablesLoading, setTablesLoading] = useState(true);
	const [tablesError, setTablesError] = useState("");
	const [activeTable, setActiveTable] = useState(null);
	const [paymentOpen, setPaymentOpen] = useState(false);
	const [promoInfo, setPromoInfo] = useState({
		code: "",
		name: "",
		discount: 0,
	});
	const [promoBusy, setPromoBusy] = useState(false);
	const [successCountdown, setSuccessCountdown] = useState(0);
	const [paymentCode, setPaymentCode] = useState("");
	const [cartSearch, setCartSearch] = useState("");
	const [gridCompact, setGridCompact] = useState(false);
	const [catalogPage, setCatalogPage] = useState(1);
	const [kitchenInvoice, setKitchenInvoice] = useState(null);
	const [lastKitchenSignature, setLastKitchenSignature] = useState("");
	const navigate = useNavigate();
	const [printerOpen, setPrinterOpen] = useState(false);
	const [printerGateOpen, setPrinterGateOpen] = useState(false);
	const [printerGatePassword, setPrinterGatePassword] = useState("");
	const [printerGateError, setPrinterGateError] = useState("");
	const [printerGateBusy, setPrinterGateBusy] = useState(false);
	const [cornerMenuOpen, setCornerMenuOpen] = useState(false);
	const [currentUser, setCurrentUser] = useState(null);
	const [authChecking, setAuthChecking] = useState(() =>
		Boolean(getAdminToken()),
	);
	const [loginUsername, setLoginUsername] = useState("");
	const [loginPassword, setLoginPassword] = useState("");
	const [loginShowPassword, setLoginShowPassword] = useState(false);
	const [rememberLogin, setRememberLogin] = useState(() =>
		getRememberLoginPreference(),
	);
	const [loginError, setLoginError] = useState("");
	const [loginBusy, setLoginBusy] = useState(false);
	const [printerReady, setPrinterReady] = useState(() =>
		Boolean(getPrinterConfig()),
	);
	const [nativePrinter] = useState(() => isNativePrinterAvailable());

	const searchRef = useRef(null);
	const tableSearchRef = useRef(null);
	const checkoutRef = useRef(null);
	const kitchenRef = useRef(null);
	const cartSearchRef = useRef(null);
	const toppingsCacheRef = useRef(new Map());
	const customerDisplayNotifiedRef = useRef(false);
	const menuRevisionRef = useRef(null);

	const closeToast = useCallback(() => setToast(null), []);

	const loadCatalog = useCallback(async (silent = false) => {
		if (!silent) setLoadingCatalog(true);
		try {
			const data = await api.getCatalog();
			setCatalog({
				categories: Array.isArray(data.categories) ? data.categories : [],
				products: Array.isArray(data.products) ? data.products : [],
				source: data.source || "demo",
			});
			setSettings(prev => ({
				...prev,
				shopName: data.shopName || prev.shopName,
				markupPercent: Number(data.markupPercent ?? prev.markupPercent),
				markupByCategory:
					data.markupByCategory && typeof data.markupByCategory === "object"
						? data.markupByCategory
						: prev.markupByCategory,
				scaleDiscount: Boolean(data.scaleDiscount ?? prev.scaleDiscount),
			}));
			setCatalogError(data.error || "");
		} catch (error) {
			if (!silent) setCatalogError(error.message);
		} finally {
			if (!silent) setLoadingCatalog(false);
		}
	}, []);

	const refreshConfig = useCallback(async () => {
		try {
			const config = await api.getConfig();
			const nextMenuRevision = Number(config.menuRevision) || 0;
			if (
				menuRevisionRef.current !== null &&
				menuRevisionRef.current !== nextMenuRevision
			) {
				// Admin vừa đổi nhóm món hiển thị → tải lại catalog đã lọc.
				loadCatalog(true);
			}
			menuRevisionRef.current = nextMenuRevision;
			setSettings(prev => {
				const branchName =
					(config.kiotviet && config.kiotviet.branchName) || "";
				const receipt = config.receipt || prev.receipt;
				const bank = config.bank || prev.bank;
				const shopPhone = config.shopPhone || "";
				const nextMarkupByCategory =
					config.markupByCategory && typeof config.markupByCategory === "object"
						? config.markupByCategory
						: {};
				if (
					prev.markupPercent === Number(config.markupPercent) &&
					JSON.stringify(prev.markupByCategory || {}) ===
						JSON.stringify(nextMarkupByCategory) &&
					prev.scaleDiscount === Boolean(config.scaleDiscount) &&
					prev.shopName === config.shopName &&
					prev.shopPhone === shopPhone &&
					prev.branchName === branchName &&
					prev.menuRevision === nextMenuRevision &&
					JSON.stringify(prev.receipt) === JSON.stringify(receipt) &&
					JSON.stringify(prev.bank) === JSON.stringify(bank)
				) {
					return prev;
				}
				return {
					...prev,
					shopName: config.shopName || prev.shopName,
					shopPhone,
					markupPercent: Number(config.markupPercent),
					markupByCategory: nextMarkupByCategory,
					scaleDiscount: Boolean(config.scaleDiscount),
					branchName,
					menuRevision: nextMenuRevision,
					receipt,
					bank,
				};
			});
		} catch (_error) {
			/* keep last known config while offline */
		}
	}, [loadCatalog]);

	const loadTables = useCallback(async () => {
		setTablesLoading(true);
		try {
			const data = await api.getTables();
			setTables(Array.isArray(data.tables) ? data.tables : []);
			setTablesError("");
		} catch (error) {
			setTables([]);
			setTablesError(error.message);
		} finally {
			setTablesLoading(false);
		}
	}, []);

	useEffect(() => {
		loadCatalog();
		loadTables();
		refreshConfig();
	}, [loadCatalog, loadTables, refreshConfig]);

	useEffect(() => {
		const timer = setInterval(refreshConfig, 12000);
		const onFocus = () => {
			refreshConfig();
			loadTables();
		};
		window.addEventListener("focus", onFocus);
		return () => {
			clearInterval(timer);
			window.removeEventListener("focus", onFocus);
		};
	}, [refreshConfig, loadTables]);

	useEffect(() => {
		const timer = setInterval(() => setClock(formatClock()), 30000);
		return () => clearInterval(timer);
	}, []);

	// Dựng cây danh mục 2 tầng như KiotViet: nhóm lớn (ĐỒ UỐNG, ĐỒ ĂN…)
	// và danh mục con (CÀ PHÊ, TRÀ, ĐÁ XAY…). Danh mục trùng tên được gộp,
	// danh mục rỗng bị ẩn; món gộp nhiều danh mục vẫn tính ở mọi nhánh liên quan.
	const categoryTree = useMemo(() => {
		const byId = new Map();
		const childrenMap = new Map();
		for (const category of catalog.categories) {
			const id = String(category.id);
			byId.set(id, category);
			const parentKey =
				category.parentId == null ? "" : String(category.parentId);
			if (!childrenMap.has(parentKey)) childrenMap.set(parentKey, []);
			childrenMap.get(parentKey).push(category);
		}

		const descendantCache = new Map();
		const collectDescendants = (categoryId, visiting = new Set()) => {
			const key = String(categoryId);
			if (descendantCache.has(key)) return descendantCache.get(key);
			const ids = new Set();
			if (visiting.has(key)) return ids;
			visiting.add(key);
			ids.add(key);
			for (const child of childrenMap.get(key) || []) {
				for (const childId of collectDescendants(child.id, visiting)) {
					ids.add(childId);
				}
			}
			descendantCache.set(key, ids);
			return ids;
		};

		const productCategorySets = catalog.products.map(
			product =>
				new Set(
					(Array.isArray(product.categoryIds)
						? product.categoryIds
						: [product.categoryId]
					).map(String),
				),
		);
		const countProducts = ids => {
			let count = 0;
			for (const productIds of productCategorySets) {
				for (const id of productIds) {
					if (ids.has(id)) {
						count += 1;
						break;
					}
				}
			}
			return count;
		};

		const groupMap = new Map();
		for (const category of catalog.categories) {
			const parentId =
				category.parentId == null ? "" : String(category.parentId);
			if (parentId && byId.has(parentId)) continue; // chỉ lấy nhóm gốc
			const key = normalizeVi(category.name) || String(category.id);
			if (!groupMap.has(key)) {
				groupMap.set(key, {
					key,
					name: category.name,
					ids: new Set(),
					rootIds: new Set(),
				});
			}
			const group = groupMap.get(key);
			group.rootIds.add(String(category.id));
			for (const id of collectDescendants(category.id)) group.ids.add(id);
		}

		const groups = [...groupMap.values()]
			.map(group => ({
				key: group.key,
				name: group.name,
				ids: [...group.ids],
				rootIds: [...group.rootIds],
				count: countProducts(group.ids),
			}))
			.filter(group => group.count > 0);

		const subMap = new Map();
		for (const group of groups) {
			for (const rootId of group.rootIds) {
				for (const child of childrenMap.get(rootId) || []) {
					const nameKey = normalizeVi(child.name) || String(child.id);
					const key = `${group.key}::${nameKey}`;
					if (!subMap.has(key)) {
						subMap.set(key, {
							key,
							name: child.name,
							groupKey: group.key,
							ids: new Set(),
						});
					}
					const sub = subMap.get(key);
					for (const id of collectDescendants(child.id)) sub.ids.add(id);
				}
			}
		}

		const subs = [...subMap.values()]
			.map(sub => ({
				key: sub.key,
				name: sub.name,
				groupKey: sub.groupKey,
				ids: [...sub.ids],
				count: countProducts(sub.ids),
			}))
			.filter(sub => sub.count > 0);

		return { groups, subs };
	}, [catalog.categories, catalog.products]);

	const categoryMap = useMemo(
		() => buildCategoryMap(catalog.categories),
		[catalog.categories],
	);

	const categoryMarkup = useCallback(
		categoryId =>
			resolveMarkupPercent(
				categoryId,
				categoryMap,
				settings.markupByCategory,
				settings.markupPercent,
			),
		[categoryMap, settings.markupByCategory, settings.markupPercent],
	);

	const groupSubs = useMemo(
		() =>
			categoryTree.subs.filter(
				sub => activeGroup === "all" || sub.groupKey === activeGroup,
			),
		[categoryTree.subs, activeGroup],
	);

	const filteredProducts = useMemo(() => {
		const keyword = normalizeVi(search);
		const activeEntry =
			activeSub !== "all"
				? categoryTree.subs.find(sub => sub.key === activeSub)
				: activeGroup !== "all"
					? categoryTree.groups.find(group => group.key === activeGroup)
					: null;
		const activeIds = activeEntry ? new Set(activeEntry.ids) : null;
		return catalog.products.filter(product => {
			const categoryIds = Array.isArray(product.categoryIds)
				? product.categoryIds
				: [product.categoryId];
			const matchCategory = keyword
				? true
				: activeIds
					? categoryIds.some(categoryId => activeIds.has(String(categoryId)))
					: true;
			if (!matchCategory) return false;
			if (!keyword) return true;
			const haystack = [
				product.name,
				product.code,
				...(Array.isArray(product.variants)
					? product.variants.flatMap(variant => [
							variant.name,
							variant.code,
							variant.label,
						])
					: []),
			]
				.filter(Boolean)
				.map(normalizeVi);
			return haystack.some(text => text.includes(keyword));
		});
	}, [catalog.products, activeGroup, activeSub, categoryTree, search]);

	// Phân trang thực đơn giống KiotViet: 28 món/trang (7 cột × 4 hàng).
	const CATALOG_PAGE_SIZE = 28;
	const catalogTotalPages = Math.max(
		1,
		Math.ceil(filteredProducts.length / CATALOG_PAGE_SIZE),
	);
	const safeCatalogPage = Math.min(catalogPage, catalogTotalPages);
	const pagedProducts = useMemo(() => {
		const start = (safeCatalogPage - 1) * CATALOG_PAGE_SIZE;
		return filteredProducts.slice(start, start + CATALOG_PAGE_SIZE);
	}, [filteredProducts, safeCatalogPage]);

	useEffect(() => {
		setCatalogPage(1);
	}, [activeGroup, activeSub, search]);

	// Admin ẩn nhóm món đang chọn → tự quay về "Tất cả" để không bị lọc rỗng.
	useEffect(() => {
		if (
			activeGroup !== "all" &&
			!categoryTree.groups.some(group => group.key === activeGroup)
		) {
			setActiveGroup("all");
			setActiveSub("all");
			return;
		}
		if (
			activeSub !== "all" &&
			!categoryTree.subs.some(sub => sub.key === activeSub)
		) {
			setActiveSub("all");
		}
	}, [categoryTree, activeGroup, activeSub]);

	const discountBase = Number(discountInput) || 0;
	const totals = useMemo(
		() =>
			calcTotals(
				cart,
				discountBase,
				settings.markupPercent,
				settings.scaleDiscount,
				{
					categories: catalog.categories,
					markupByCategory: settings.markupByCategory,
				},
			),
		[
			cart,
			discountBase,
			settings.markupPercent,
			settings.markupByCategory,
			settings.scaleDiscount,
			catalog.categories,
		],
	);

	const finalTotals = useMemo(() => {
		const promoDiscount = Math.min(
			Math.max(0, Number(promoInfo.discount) || 0),
			totals.customerTotal,
		);
		const customerTotal = Math.max(0, totals.customerTotal - promoDiscount);
		return {
			...totals,
			promoDiscount,
			customerTotal,
			partnerShare: Math.max(0, customerTotal - totals.baseAfterDiscount),
		};
	}, [totals, promoInfo.discount]);

	// Tiền mặt: mặc định thu đúng số tiền cần trả (không cần nhập tiền khách đưa).
	const transferCode = buildTransferContent(
		settings.bank,
		paymentCode || lastInvoice?.code || "",
	);
	const paymentQrUrl = buildVietQrUrl(
		settings.bank,
		finalTotals.customerTotal,
		transferCode,
	);

	const cartQuantity = cart.reduce((sum, item) => sum + item.quantity, 0);

	const visibleCartLines = useMemo(() => {
		const keyword = normalizeVi(cartSearch);
		if (!keyword) return totals.lines;
		return totals.lines.filter(line =>
			normalizeVi(
				[
					line.name,
					line.variantLabel,
					line.note,
					...(line.toppings || []).map(topping => topping.name),
				]
					.filter(Boolean)
					.join(" "),
			).includes(keyword),
		);
	}, [cartSearch, totals.lines]);

	// Chữ ký đơn hiện tại để biết đã báo bếp đúng phiên bản món hay chưa.
	const cartSignature = useMemo(
		() =>
			JSON.stringify(
				totals.lines.map(line => [
					line.key,
					line.quantity,
					line.unitCustomer,
					(line.toppings || []).map(topping => [
						topping.productId || topping.id,
						topping.quantity,
					]),
					line.note || "",
				]),
			),
		[totals.lines],
	);

	// Tên nhóm danh mục gốc của món đầu tiên, hiển thị ở tiêu đề bảng trong hộp thanh toán.
	const paymentCategoryLabel = useMemo(() => {
		const first = cart[0];
		if (!first) return "Món";
		const byId = new Map(
			catalog.categories.map(category => [String(category.id), category]),
		);
		let category = byId.get(String(first.categoryId || ""));
		while (
			category &&
			category.parentId &&
			byId.get(String(category.parentId))
		) {
			category = byId.get(String(category.parentId));
		}
		return category ? category.name : "Món";
	}, [cart, catalog.categories]);

	const finishOrder = useCallback(() => {
		setShowSuccess(false);
		setLastInvoice(null);
		setActiveTable(null);
		setSuccessCountdown(0);
		setPaymentCode("");
		setCartSearch("");
		setLastKitchenSignature("");
	}, []);

	// Đổi món/chiết khấu thì mã khuyến mãi cần được kiểm tra lại.
	useEffect(() => {
		setPromoInfo({ code: "", name: "", discount: 0 });
	}, [totals.customerGoods, discountBase]);

	useEffect(() => {
		if (!showSuccess) return undefined;
		setSuccessCountdown(5);
		const timer = setInterval(() => {
			setSuccessCountdown(value => (value > 0 ? value - 1 : 0));
		}, 1000);
		return () => clearInterval(timer);
	}, [showSuccess]);

	// Đếm ngược kết thúc thì đóng hộp thoại và quay về sơ đồ bàn.
	useEffect(() => {
		if (!showSuccess) return;
		if (successCountdown > 0) return;
		finishOrder();
	}, [showSuccess, successCountdown, finishOrder]);

	// Trạng thái gửi ra màn hình khách: món đang chọn; khi thu ngân chọn
	// chuyển khoản trong hộp thanh toán thì chuyển sang QR; thanh toán xong
	// hiện lời cảm ơn. Không gửi giá gốc hay phần chia đối tác.
	const customerDisplayPayload = useMemo(() => {
		const success = Boolean(showSuccess && lastInvoice);
		const qrActive = Boolean(
			!success && paymentOpen && paymentMethod === "transfer" && paymentQrUrl,
		);
		const mode = success ? "success" : qrActive ? "qr" : "cart";
		const bank = settings.bank || {};
		const receipt = settings.receipt || DEFAULT_RECEIPT_TEMPLATE;
		return {
			mode,
			tableName: activeTable ? activeTable.name : "",
			tableKind: activeTable ? activeTable.kind : "",
			items: totals.lines.map(line => ({
				name: line.name,
				variant: line.variantLabel || "",
				note: line.note || "",
				quantity: line.quantity,
				unitPrice: line.unitCustomer,
				lineTotal: line.lineCustomer,
				toppings: (line.toppings || []).map(topping => ({
					name: topping.name,
					quantity: topping.quantity,
				})),
			})),
			goodsTotal: finalTotals.customerGoods,
			customerDiscount: totals.customerDiscount || 0,
			promoDiscount: finalTotals.promoDiscount || 0,
			total: finalTotals.customerTotal,
			paidTotal: success ? Number(lastInvoice.customerTotal) || 0 : 0,
			orderCode: success
				? lastInvoice.code || ""
				: qrActive
					? paymentCode || ""
					: "",
			qr: qrActive
				? {
						url: paymentQrUrl,
						amount: finalTotals.customerTotal,
						content: transferCode,
						bankName: bank.bankName || bank.bankId || "",
						accountNo: bank.accountNo || "",
						accountName: bank.accountName || "",
						label: receipt.qrLabel || "",
						note: receipt.transferNote || "",
					}
				: null,
		};
	}, [
		showSuccess,
		lastInvoice,
		paymentOpen,
		paymentMethod,
		paymentQrUrl,
		activeTable,
		totals.lines,
		totals.customerDiscount,
		finalTotals.customerGoods,
		finalTotals.promoDiscount,
		finalTotals.customerTotal,
		paymentCode,
		transferCode,
		settings.bank,
		settings.receipt,
	]);

	// Đẩy trạng thái lên server ngay khi đổi (debounce nhẹ) + heartbeat 4s.
	useEffect(() => {
		const push = () => {
			api.pushCustomerDisplayState(customerDisplayPayload).catch(() => {
				/* màn hình khách là phụ trợ, lỗi mạng không ảnh hưởng thu ngân */
			});
		};
		const debounce = setTimeout(push, 100);
		const heartbeat = setInterval(push, 4000);
		return () => {
			clearTimeout(debounce);
			clearInterval(heartbeat);
		};
	}, [customerDisplayPayload]);

	// APK: tự bật trang /customer trên màn hình phụ nếu máy POS có màn hình thứ 2.
	useEffect(() => {
		if (!isNativePlatform()) return undefined;
		const server = getServerUrl();
		if (!server) return undefined;
		let cancelled = false;
		let timer = null;
		const ensureDisplay = async () => {
			const result = await showCustomerDisplay(`${server}/customer`);
			if (cancelled) return;
			if (result && result.shown && !customerDisplayNotifiedRef.current) {
				customerDisplayNotifiedRef.current = true;
				setToast({
					type: "info",
					title: "Màn hình khách",
					message: "Đã kết nối màn hình phụ.",
				});
			}
			timer = setTimeout(ensureDisplay, 8000);
		};
		ensureDisplay();
		return () => {
			cancelled = true;
			if (timer) clearTimeout(timer);
		};
	}, []);

	const addToCart = useCallback(product => {
		const key = cartKey(product);
		setCart(prev => {
			const index = prev.findIndex(item => item.key === key);
			if (index >= 0) {
				const next = [...prev];
				next[index] = { ...next[index], quantity: next[index].quantity + 1 };
				return next;
			}
			return [
				...prev,
				{
					key,
					productId: product.id,
					productCode: product.code || "",
					categoryId:
						product.categoryId ||
						(Array.isArray(product.categoryIds) && product.categoryIds[0]) ||
						"",
					name: product.name,
					variantLabel: product.variantLabel || "",
					unit: product.unit || "Phần",
					basePrice: Number(product.basePrice) || 0,
					quantity: 1,
					image: product.image || "",
					emoji: product.emoji || "",
				},
			];
		});
	}, []);

	const fetchToppings = useCallback(async (productId, fallback = []) => {
		const key = String(productId || "");
		if (!key) return [];
		const cached = toppingsCacheRef.current.get(key);
		if (cached !== undefined) return cached;
		setToppingBusyId(key);
		try {
			const response = await api.getProductToppings(key);
			const list = Array.isArray(response.toppings) ? response.toppings : [];
			toppingsCacheRef.current.set(key, list);
			return list;
		} catch (_error) {
			toppingsCacheRef.current.set(key, fallback);
			return fallback;
		} finally {
			setToppingBusyId("");
		}
	}, []);

	const handleProductClick = useCallback(
		async product => {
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
								image: product.image,
								label: product.name,
								toppings: product.toppings || [],
							},
						];
			const variants = rawVariants.map(variant => ({
				...variant,
				id: String(variant.id || ""),
				basePrice: Number(variant.basePrice) || 0,
				toppings: Array.isArray(variant.toppings) ? variant.toppings : [],
			}));
			const first = variants[0];
			if (!first || !first.id) {
				addToCart(product);
				return;
			}

			let toppings = first.toppings.length
				? first.toppings
				: toppingsCacheRef.current.get(first.id);
			if (toppings === undefined) {
				toppings = await fetchToppings(first.id);
			}

			if (variants.length <= 1 && !toppings.length) {
				addToCart({
					...product,
					id: first.id,
					code: first.code || product.code,
					categoryId:
						first.categoryId ||
						product.categoryId ||
						(Array.isArray(product.categoryIds) && product.categoryIds[0]) ||
						"",
					basePrice: first.basePrice,
				});
				return;
			}

			setToppingModal({
				product: {
					...product,
					id: first.id,
					code: first.code,
					categoryId:
						first.categoryId ||
						product.categoryId ||
						(Array.isArray(product.categoryIds) && product.categoryIds[0]) ||
						"",
					basePrice: first.basePrice,
					unit: first.unit,
					image: first.image,
				},
				variants,
				selectedVariantId: first.id,
				toppings,
				selected: {},
				note: "",
				quantity: 1,
				editingKey: null,
			});
		},
		[addToCart, fetchToppings],
	);

	const openCartItemEditor = useCallback(async item => {
		const productId = String(item.productId || "");
		let toppings = toppingsCacheRef.current.get(productId);

		if (toppings === undefined) {
			if (productId) {
				setToppingBusyId(productId);
				try {
					const response = await api.getProductToppings(productId);
					toppings = Array.isArray(response.toppings) ? response.toppings : [];
				} catch (error) {
					toppings = (item.toppings || []).map(topping => ({
						id: topping.productId || topping.id,
						productId: topping.productId || topping.id,
						name: topping.name,
						basePrice: topping.basePrice,
						unit: topping.unit || "",
						categoryId: topping.categoryId || item.categoryId || "",
					}));
					setToast({
						type: "error",
						title: "Không tải được món thêm",
						message: `${error.message} — chỉ có thể sửa các món thêm đang có trong đơn.`,
					});
				} finally {
					setToppingBusyId("");
				}
			} else {
				toppings = [];
			}
			toppingsCacheRef.current.set(productId, toppings);
		}

		const mergedToppings = [...toppings];
		for (const topping of item.toppings || []) {
			const id = String(topping.productId || topping.id || "");
			if (!id) continue;
			if (!mergedToppings.some(entry => String(entry.id) === id)) {
				mergedToppings.push({
					id,
					productId: id,
					name: topping.name,
					basePrice: topping.basePrice,
					unit: topping.unit || "",
					categoryId: topping.categoryId || item.categoryId || "",
				});
			}
		}

		const selected = {};
		for (const topping of item.toppings || []) {
			const id = String(topping.productId || topping.id || "");
			if (id) selected[id] = Number(topping.quantity) || 1;
		}

		setToppingModal({
			product: {
				id: item.productId,
				code: item.productCode || "",
				categoryId: item.categoryId || "",
				name: item.name,
				variantLabel: item.variantLabel || "",
				basePrice: Number(item.basePrice) || 0,
				image: item.image || "",
				unit: item.unit || "Phần",
			},
			variants: [],
			selectedVariantId: String(item.productId || ""),
			toppings: mergedToppings,
			selected,
			note: item.note || "",
			quantity: Number(item.quantity) || 1,
			editingKey: item.key,
		});
	}, []);

	const stepItem = useCallback((key, delta) => {
		setCart(prev => {
			const index = prev.findIndex(item => item.key === key);
			if (index < 0) return prev;
			const next = [...prev];
			const quantity = next[index].quantity + delta;
			if (quantity <= 0) {
				next.splice(index, 1);
				return next;
			}
			next[index] = { ...next[index], quantity };
			return next;
		});
	}, []);

	const removeItem = useCallback(key => {
		setCart(prev => prev.filter(item => item.key !== key));
	}, []);

	const clearCart = useCallback(() => {
		setCart([]);
		setDiscountInput("");
		setLastKitchenSignature("");
	}, []);

	const setToppingQuantity = useCallback((toppingId, delta) => {
		setToppingModal(previous => {
			if (!previous) return previous;
			const current = previous.selected[toppingId] || 0;
			const next = Math.max(0, Math.min(99, current + delta));
			const selected = { ...previous.selected };
			if (next > 0) selected[toppingId] = next;
			else delete selected[toppingId];
			return { ...previous, selected };
		});
	}, []);

	const selectVariant = useCallback(
		async variantId => {
			const id = String(variantId || "");
			if (!toppingModal) return;
			const variant = (toppingModal.variants || []).find(
				entry => entry.id === id,
			);
			if (!variant) return;
			const toppings =
				variant.toppings && variant.toppings.length
					? variant.toppings
					: toppingsCacheRef.current.get(id) || [];
			setToppingModal(previous =>
				previous
					? {
							...previous,
							selectedVariantId: id,
							product: {
								...previous.product,
								id,
								code: variant.code,
								categoryId:
									variant.categoryId || previous.product.categoryId || "",
								basePrice: variant.basePrice,
								unit: variant.unit,
								image: variant.image,
							},
							toppings,
							selected: {},
						}
					: previous,
			);
			if (variant.toppings && variant.toppings.length) {
				toppingsCacheRef.current.set(id, variant.toppings);
				return;
			}
			if (toppingsCacheRef.current.get(id)) return;
			const list = await fetchToppings(id);
			setToppingModal(previous =>
				previous && previous.selectedVariantId === id
					? { ...previous, toppings: list, selected: {} }
					: previous,
			);
		},
		[fetchToppings, toppingModal],
	);

	const stepModalQuantity = useCallback(delta => {
		setToppingModal(previous => {
			if (!previous) return previous;
			return {
				...previous,
				quantity: Math.max(1, Math.min(99, previous.quantity + delta)),
			};
		});
	}, []);

	// Gom thuộc tính của các phân loại (SIZE, Đơn vị tính…) để chọn như KiotViet.
	// Nếu nhiều bảng giá có cùng size/giá khác nhau, thêm nhóm "Bảng giá" để
	// thu ngân chọn đúng mặt hàng thay vì gộp nhầm.
	const variantOptionGroups = useMemo(() => {
		const variants =
			toppingModal && (toppingModal.variants || []).length > 1
				? toppingModal.variants
				: [];
		if (!variants.length) {
			return { groups: [], attrsByVariant: new Map() };
		}

		const categoryById = new Map(
			catalog.categories.map(category => [String(category.id), category]),
		);
		const attrsByVariant = new Map();
		for (const variant of variants) {
			const attributes = new Map();
			for (const attribute of variant.attributes || []) {
				if (attribute?.name && attribute?.value) {
					attributes.set(attribute.name, attribute.value);
				}
			}
			if (variant.unit) attributes.set("Đơn vị tính", variant.unit);
			attrsByVariant.set(variant.id, attributes);
		}

		const signatureCount = new Map();
		for (const variant of variants) {
			const signature = [...attrsByVariant.get(variant.id).entries()]
				.sort(([a], [b]) => a.localeCompare(b))
				.map(([name, value]) => `${name}=${value}`)
				.join("|");
			signatureCount.set(signature, (signatureCount.get(signature) || 0) + 1);
		}
		const hasDuplicateAttributes = [...signatureCount.values()].some(
			count => count > 1,
		);
		if (hasDuplicateAttributes) {
			for (const variant of variants) {
				const label = priceBookLabel(
					categoryById.get(String(variant.categoryId)),
				);
				if (label) attrsByVariant.get(variant.id).set("Bảng giá", label);
			}
		}

		const names = [];
		for (const variant of variants) {
			for (const name of attrsByVariant.get(variant.id).keys()) {
				if (!names.includes(name)) names.push(name);
			}
		}
		// SIZE đứng trước, Bảng giá đứng cuối cho dễ chọn.
		names.sort((a, b) => {
			const rank = value =>
				value === "Bảng giá" ? 2 : /size/i.test(value) ? 0 : 1;
			return rank(a) - rank(b);
		});

		const groups = names.map(name => {
			const values = [];
			let hasMissing = false;
			for (const variant of variants) {
				const attributes = attrsByVariant.get(variant.id);
				if (attributes.has(name)) {
					const value = attributes.get(name);
					if (!values.includes(value)) values.push(value);
				} else {
					hasMissing = true;
				}
			}
			if (hasMissing) values.push("Mặc định");
			return { name, values };
		});

		return { groups, attrsByVariant };
	}, [catalog.categories, toppingModal]);

	const selectedVariant = useMemo(() => {
		if (!toppingModal) return null;
		return (
			(toppingModal.variants || []).find(
				variant => variant.id === toppingModal.selectedVariantId,
			) || null
		);
	}, [toppingModal]);

	const selectedVariantStock = variantStockInfo(selectedVariant);

	const selectedAttributeValues = useMemo(() => {
		const values = {};
		if (!selectedVariant) return values;
		const attributes = variantOptionGroups.attrsByVariant.get(
			selectedVariant.id,
		);
		for (const group of variantOptionGroups.groups) {
			values[group.name] = attributes?.get(group.name) ?? "Mặc định";
		}
		return values;
	}, [selectedVariant, variantOptionGroups]);

	const selectVariantAttribute = useCallback(
		(attributeName, value) => {
			if (!toppingModal) return;
			const variants = toppingModal.variants || [];
			const { groups, attrsByVariant } = variantOptionGroups;
			const desired = { ...selectedAttributeValues, [attributeName]: value };
			const matches = variant => {
				const attributes = attrsByVariant.get(variant.id);
				return groups.every(
					group =>
						(attributes?.get(group.name) ?? "Mặc định") === desired[group.name],
				);
			};
			const match =
				variants.find(matches) ||
				variants.find(
					variant =>
						attrsByVariant.get(variant.id)?.get(attributeName) === value,
				);
			if (match && match.id !== toppingModal.selectedVariantId) {
				selectVariant(match.id);
			}
		},
		[selectVariant, selectedAttributeValues, toppingModal, variantOptionGroups],
	);

	const confirmToppings = useCallback(() => {
		if (!toppingModal) return;
		const { product, toppings, selected, note, quantity, editingKey } =
			toppingModal;
		const variants = Array.isArray(toppingModal.variants)
			? toppingModal.variants
			: [];
		const variant =
			variants.find(entry => entry.id === toppingModal.selectedVariantId) ||
			null;
		const pickedStock = variantStockInfo(variant);
		if (pickedStock && pickedStock.out) {
			setToast({
				type: "error",
				title: "Phân loại đã hết hàng",
				message:
					"Chọn phân loại còn tồn kho hoặc nhập thêm hàng trước khi bán.",
			});
			return;
		}
		const effective = variant
			? {
					id: variant.id,
					code: variant.code,
					name: product.name,
					unit: variant.unit,
					basePrice: variant.basePrice,
					image: variant.image,
					categoryId:
						variant.categoryId ||
						(Array.isArray(product.categoryIds) && product.categoryIds[0]) ||
						product.categoryId ||
						"",
				}
			: product;
		const chosenToppings = toppings
			.map(topping => ({
				...topping,
				productId: topping.productId || topping.id,
				quantity: selected[topping.id] || 0,
			}))
			.filter(topping => topping.quantity > 0);
		const trimmedNote = note.trim();
		const key = makeCartKey(effective, chosenToppings, trimmedNote);
		const line = {
			key,
			productId: effective.id,
			productCode: effective.code || "",
			categoryId: effective.categoryId || product.categoryId || "",
			name: effective.name,
			variantLabel:
				variant && variants.length > 1
					? variant.label || ""
					: product.variantLabel || "",
			unit: effective.unit || "Phần",
			basePrice: Number(effective.basePrice) || 0,
			quantity,
			image: effective.image || "",
			emoji: product.emoji || "",
			toppings: chosenToppings,
			note: trimmedNote,
		};

		setCart(current => {
			if (!editingKey) {
				const index = current.findIndex(item => item.key === key);
				if (index >= 0) {
					const next = [...current];
					next[index] = {
						...next[index],
						quantity: next[index].quantity + quantity,
					};
					return next;
				}
				return [...current, line];
			}

			const oldIndex = current.findIndex(item => item.key === editingKey);
			const withoutOld = current.filter(item => item.key !== editingKey);
			const existingIndex = withoutOld.findIndex(item => item.key === key);

			if (existingIndex >= 0) {
				const next = [...withoutOld];
				next[existingIndex] = {
					...next[existingIndex],
					quantity: next[existingIndex].quantity + quantity,
				};
				return next;
			}

			if (oldIndex < 0) return [...withoutOld, line];
			const next = [...withoutOld];
			next.splice(Math.min(oldIndex, next.length), 0, line);
			return next;
		});

		setToppingModal(null);
	}, [toppingModal]);

	const removeFromModal = useCallback(() => {
		if (!toppingModal) return;
		if (toppingModal.editingKey) removeItem(toppingModal.editingKey);
		setToppingModal(null);
	}, [toppingModal, removeItem]);

	const cartCountByProduct = useMemo(() => {
		const counts = new Map();
		cart.forEach(item => {
			const key = String(item.productId);
			counts.set(key, (counts.get(key) || 0) + item.quantity);
		});
		return counts;
	}, [cart]);

	const toppingPreview = useMemo(() => {
		if (!toppingModal) return { unitCustomer: 0, total: 0, quantity: 0 };
		const variants = Array.isArray(toppingModal.variants)
			? toppingModal.variants
			: [];
		const variant = variants.find(
			entry => entry.id === toppingModal.selectedVariantId,
		);
		const basePrice = variant
			? variant.basePrice
			: toppingModal.product.basePrice;
		const activeCategoryId =
			(variant && variant.categoryId) ||
			toppingModal.product.categoryId ||
			(toppingModal.product.categoryIds &&
				toppingModal.product.categoryIds[0]) ||
			"";
		const baseUnit = Math.round(
			(Number(basePrice) || 0) * (1 + categoryMarkup(activeCategoryId) / 100),
		);
		const toppingUnit = toppingModal.toppings.reduce((sum, topping) => {
			const selectedQuantity = toppingModal.selected[topping.id] || 0;
			const toppingCategoryId = topping.categoryId || activeCategoryId;
			return (
				sum +
				Math.round(
					(Number(topping.basePrice) || 0) *
						(1 + categoryMarkup(toppingCategoryId) / 100),
				) *
					selectedQuantity
			);
		}, 0);
		const unitCustomer = baseUnit + toppingUnit;
		return {
			baseCustomer: baseUnit,
			unitCustomer,
			total: unitCustomer * toppingModal.quantity,
			quantity: toppingModal.quantity,
		};
	}, [toppingModal, categoryMarkup]);

	const openPayment = useCallback(() => {
		if (submitting) return;
		if (!cart.length) {
			setToast({
				type: "error",
				title: "Giỏ hàng trống",
				message: "Chọn món trước khi thanh toán.",
			});
			return;
		}
		if (!activeTable) {
			setToast({
				type: "error",
				title: "Chưa chọn bàn",
				message: "Chọn bàn hoặc thẻ khách trước khi thanh toán.",
			});
			return;
		}
		setPaymentCode(`BM${Date.now().toString().slice(-8)}`);
		setPaymentOpen(true);
	}, [activeTable, cart.length, submitting]);

	// In riêng phiếu VietQR để khách quét trước khi thu tiền.
	const printQrSlip = useCallback(() => {
		if (!vietQrReady(settings.bank)) {
			setToast({
				type: "error",
				title: "Chưa cấu hình VietQR",
				message: "Vào Quản trị → Ngân hàng để bật VietQR trước khi in mã QR.",
			});
			return;
		}
		const tpl = settings.receipt || DEFAULT_RECEIPT_TEMPLATE;
		setQrSlip({
			shopName: settings.shopName || "BẢO MINH LEGACY",
			shopAddress: tpl.showAddress ? settings.shopAddress || "" : "",
			shopPhone: tpl.showPhone ? settings.shopPhone || "" : "",
			title: "MÃ QR THANH TOÁN",
			code: paymentCode || "",
			tableName: activeTable ? activeTable.name : "",
			amount: finalTotals.customerTotal,
			bankName: settings.bank.bankName || settings.bank.bankId || "",
			accountNo: settings.bank.accountNo || "",
			accountName: settings.bank.accountName || "",
			qrUrl: paymentQrUrl,
			transferContent: transferCode,
			qrLabel: tpl.qrLabel || "VIETQR · QUÉT ĐỂ THANH TOÁN",
			note: tpl.transferNote || "",
			footerText: tpl.footerText || "",
			createdAt: new Date().toISOString(),
		});
		setPrintKind("qr");
		setPrintNonce(value => value + 1);
	}, [
		activeTable,
		finalTotals.customerTotal,
		paymentCode,
		paymentQrUrl,
		settings,
		transferCode,
	]);

	// In phiếu bếp ngay từ màn hình thu ngân (nút Báo bếp / F10).
	const sendToKitchen = useCallback(() => {
		if (submitting) return;
		if (!cart.length) {
			setToast({
				type: "error",
				title: "Giỏ hàng trống",
				message: "Chọn món trước khi báo bếp.",
			});
			return;
		}
		if (!activeTable) {
			setToast({
				type: "error",
				title: "Chưa chọn bàn",
				message: "Chọn bàn hoặc thẻ khách trước khi báo bếp.",
			});
			return;
		}
		setKitchenInvoice({
			code: `BẾP-${paymentCode || Date.now().toString().slice(-6)}`,
			tableName: activeTable.name,
			createdAt: new Date().toISOString(),
			cashierName: currentUser?.displayName || "Thu ngân",
			shopName: settings.shopName,
			items: cart.map(item => ({
				productId: item.productId,
				name: item.name,
				variantLabel: item.variantLabel || "",
				quantity: item.quantity,
				note: item.note || "",
				toppings: (item.toppings || []).map(topping => ({
					productId: topping.productId,
					name: topping.name,
					quantity: topping.quantity,
				})),
			})),
		});
		setPrintKind("kitchen");
		setPrintNonce(value => value + 1);
		setLastKitchenSignature(cartSignature);
		setToast({
			type: "success",
			title: "Đã gửi báo bếp",
			message: `${activeTable.name} · ${cartQuantity} món · phiếu bếp đang in`,
		});
	}, [
		activeTable,
		cart,
		cartQuantity,
		cartSignature,
		currentUser?.displayName,
		paymentCode,
		settings.shopName,
		submitting,
	]);

	const applyPromo = useCallback(
		async code => {
			if (promoBusy) return { ok: false };
			setPromoBusy(true);
			try {
				const result = await api.validatePromo(code, totals.customerTotal);
				setPromoInfo({
					code: result.code,
					name: result.name || "",
					discount: Number(result.discount) || 0,
				});
				return { ok: true };
			} catch (error) {
				setPromoInfo({ code: "", name: "", discount: 0 });
				return { ok: false, error: error.message };
			} finally {
				setPromoBusy(false);
			}
		},
		[promoBusy, totals.customerTotal],
	);

	const removePromo = useCallback(() => {
		setPromoInfo({ code: "", name: "", discount: 0 });
	}, []);

	const handlePaymentConfirm = useCallback(async () => {
		if (submitting) return;
		if (!cart.length) {
			setToast({
				type: "error",
				title: "Giỏ hàng trống",
				message: "Chọn món trước khi thanh toán.",
			});
			return;
		}
		setSubmitting(true);
		try {
			const response = await api.checkout({
				items: cart.map(item => ({
					productId: item.productId,
					productCode: item.productCode,
					name: item.name,
					unit: item.unit,
					basePrice: item.basePrice,
					quantity: item.quantity,
					variantLabel: item.variantLabel || "",
					note: item.note || "",
					toppings: (item.toppings || []).map(topping => ({
						productId: topping.productId,
						name: topping.name,
						quantity: topping.quantity,
					})),
				})),
				discountBase,
				paymentMethod,
				promoCode: promoInfo.code || "",
				cashReceived: paymentMethod === "cash" ? finalTotals.customerTotal : 0,
				paymentStatus: "paid",
				tableId: activeTable ? activeTable.id : null,
				tableName: activeTable ? activeTable.name : "",
				cashierName: currentUser?.displayName || "Thu ngân",
			});

			setLastInvoice(response.invoice);
			setPaymentOpen(false);
			setSuccessCountdown(20);
			setShowSuccess(true);
			setPrintKind("receipt");
			setPrintNonce(value => value + 1);
			setCart([]);
			loadCatalog(true);
			setDiscountInput("");
			setPaymentMethod("cash");
			setPromoInfo({ code: "", name: "", discount: 0 });
			setPaymentCode("");
			if (response.settings) {
				setSettings(previous => ({
					...previous,
					markupPercent: Number(response.settings.markupPercent),
					markupByCategory:
						response.settings.markupByCategory &&
						typeof response.settings.markupByCategory === "object"
							? response.settings.markupByCategory
							: previous.markupByCategory,
					scaleDiscount: Boolean(response.settings.scaleDiscount),
					receipt: response.settings.receipt || previous.receipt,
				}));
			}

			const savedInvoice = response.invoice;
			const savedSync = kiotvietSyncInfo(savedInvoice);
			if (savedInvoice.kiotvietError) {
				setToast({
					type: "error",
					title: "Đã lưu hóa đơn nội bộ",
					message: `Chưa đồng bộ được KiotViet: ${savedInvoice.kiotvietError}`,
				});
			} else if (savedSync.key === "pending") {
				setToast({
					type: "success",
					title: "Đã lưu hóa đơn trên web",
					message: `${savedInvoice.code} · ${formatVnd(savedInvoice.customerTotal)} · Tự đồng bộ KiotViet${
						savedSync.dueLabel ? ` lúc ${savedSync.dueLabel}` : " sau 2 giờ"
					}`,
				});
			} else if (savedInvoice.source === "kiotviet") {
				setToast({
					type: "success",
					title: "Thanh toán thành công",
					message: `${savedInvoice.code} · ${formatVnd(savedInvoice.customerTotal)}`,
				});
			} else {
				setToast({
					type: "success",
					title: "Thanh toán thành công",
					message: `${savedInvoice.code} · ${formatVnd(savedInvoice.customerTotal)}`,
				});
			}
		} catch (error) {
			setToast({
				type: "error",
				title: "Thanh toán thất bại",
				message: error.message,
			});
		} finally {
			setSubmitting(false);
		}
	}, [
		activeTable,
		cart,
		currentUser?.displayName,
		discountBase,
		finalTotals.customerTotal,
		loadCatalog,
		paymentMethod,
		promoInfo.code,
		submitting,
	]);

	checkoutRef.current = openPayment;
	kitchenRef.current = sendToKitchen;

	useEffect(() => {
		const onKeyDown = event => {
			if (event.key === "F3") {
				event.preventDefault();
				const target = tableSearchRef.current || searchRef.current;
				if (target) {
					target.focus();
					target.select();
				}
				return;
			}
			if (event.key === "F4") {
				event.preventDefault();
				if (cartSearchRef.current) {
					cartSearchRef.current.focus();
					cartSearchRef.current.select();
				}
				return;
			}
			if (event.key === "F9") {
				event.preventDefault();
				if (checkoutRef.current) checkoutRef.current();
				return;
			}
			if (event.key === "F10") {
				event.preventDefault();
				if (kitchenRef.current) kitchenRef.current();
			}
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, []);

	useEffect(() => {
		if (!cornerMenuOpen) return undefined;
		const onKeyDown = event => {
			if (event.key === "Escape") setCornerMenuOpen(false);
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [cornerMenuOpen]);

	// Kiểm tra phiên đăng nhập ca từ MySQL khi mở quầy thu ngân.
	useEffect(() => {
		let cancelled = false;
		if (!getAdminToken()) {
			setAuthChecking(false);
			setCurrentUser(null);
			return () => {
				cancelled = true;
			};
		}
		api
			.me()
			.then(result => {
				if (cancelled) return;
				const user = result?.user || {};
				setCurrentUser({
					id: user.id ?? result?.id,
					username: user.username || result?.username || "",
					displayName:
						user.displayName ||
						result?.displayName ||
						result?.roleLabel ||
						"Người dùng",
					role: user.role || result?.role || "staff",
					roleLabel:
						user.roleLabel ||
						result?.roleLabel ||
						(user.role === "admin"
							? "Quản trị viên"
							: user.role === "manager"
								? "Quản lý"
								: "Nhân viên ca"),
					permissions: user.permissions || result?.permissions || {},
				});
			})
			.catch(() => {
				if (cancelled) return;
				clearAdminToken();
				setCurrentUser(null);
			})
			.finally(() => {
				if (!cancelled) setAuthChecking(false);
			});
		return () => {
			cancelled = true;
		};
	}, []);

	const handleShiftLogin = useCallback(
		async event => {
			event?.preventDefault?.();
			if (loginBusy) return;
			if (!loginPassword.trim()) {
				setLoginError("Vui lòng nhập mật khẩu.");
				return;
			}
			setLoginBusy(true);
			setLoginError("");
			try {
				const result = await api.login(
					loginPassword,
					loginUsername.trim(),
					rememberLogin,
				);
				setAdminToken(result.token, rememberLogin);
				const user = result.user || {};
				setCurrentUser({
					id: user.id,
					username: user.username || result.username || loginUsername.trim(),
					displayName:
						user.displayName ||
						result.displayName ||
						result.roleLabel ||
						"Người dùng",
					role: user.role || result.role || "staff",
					roleLabel: user.roleLabel || result.roleLabel || "Người dùng",
					permissions: user.permissions || result.permissions || {},
				});
				setLoginPassword("");
			} catch (error) {
				setLoginError(error.message || "Đăng nhập thất bại.");
			} finally {
				setLoginBusy(false);
			}
		},
		[loginBusy, loginPassword, loginUsername, rememberLogin],
	);

	useEffect(() => {
		if (!printNonce) return undefined;
		let cancelled = false;
		const timer = setTimeout(
			async () => {
				if (cancelled) return;
				if (isNativePlatform()) {
					const config = getPrinterConfig();
					if (!isNativePrinterAvailable() || !config) {
						setToast({
							type: "error",
							title: "Chưa cấu hình máy in K80",
							message:
								"Nhờ quản trị viên mở cài đặt máy in (biểu tượng máy in trên thanh tiêu đề, cần mật khẩu quản trị) để chọn máy in trước khi in.",
							duration: 6500,
						});
						return;
					}
					const root = document.querySelector(".print-root");
					if (!root) return;
					try {
						await printElement(root, config);
					} catch (error) {
						if (cancelled) return;
						setToast({
							type: "error",
							title: "In nhiệt thất bại",
							message: describeThermalError(error),
							duration: 7500,
						});
					}
					return;
				}
				try {
					printInBrowser();
				} catch (_error) {
					/* printing can be blocked by the browser */
				}
			},
			isNativePlatform() ? 30 : 120,
		);
		return () => {
			cancelled = true;
			clearTimeout(timer);
		};
	}, [printNonce]);

	const closePrinterSettings = useCallback(() => {
		setPrinterOpen(false);
		setPrinterReady(Boolean(getPrinterConfig()));
	}, []);

	// Cài đặt máy in chỉ dành cho quản trị viên: tài khoản admin đã đăng nhập
	// mở thẳng cài đặt; quản lý/nhân viên phải nhập mật khẩu quản trị (mật khẩu
	// quản lý không mở được cài đặt).
	const openPrinterGate = useCallback(() => {
		setPrinterGatePassword("");
		setPrinterGateError("");
		const allowed =
			currentUser?.role === "admin" ||
			Boolean(currentUser?.permissions?.["printer.manage"]);
		if (allowed) {
			setPrinterGateOpen(false);
			setPrinterOpen(true);
			return;
		}
		setPrinterGateOpen(true);
	}, [currentUser?.role, currentUser?.permissions]);

	const closePrinterGate = useCallback(() => {
		if (printerGateBusy) return;
		setPrinterGateOpen(false);
		setPrinterGatePassword("");
		setPrinterGateError("");
	}, [printerGateBusy]);

	const submitPrinterGate = async event => {
		event.preventDefault();
		if (printerGateBusy) return;
		const password = printerGatePassword.trim();
		if (!password) {
			setPrinterGateError("Nhập mật khẩu quản trị để mở cài đặt máy in.");
			return;
		}
		setPrinterGateBusy(true);
		setPrinterGateError("");
		try {
			const result = await api.login(password);
			if (!result || result.role !== "admin") {
				setPrinterGateError(
					"Chỉ quản trị viên mới có quyền vào cài đặt máy in.",
				);
				setPrinterGatePassword("");
				return;
			}
			setPrinterGateOpen(false);
			setPrinterGatePassword("");
			setPrinterOpen(true);
		} catch (error) {
			setPrinterGateError(
				error.message || "Không xác thực được quyền quản trị.",
			);
		} finally {
			setPrinterGateBusy(false);
		}
	};

	const handleMenuNavigate = useCallback(
		path => {
			setCornerMenuOpen(false);
			navigate(path);
		},
		[navigate],
	);

	const handleMenuPrinter = useCallback(() => {
		setCornerMenuOpen(false);
		openPrinterGate();
	}, [openPrinterGate]);

	const handleMenuLogout = useCallback(() => {
		setCornerMenuOpen(false);
		if (
			!window.confirm(
				"Đăng xuất ca làm việc trên thiết bị này? Ca sau cần đăng nhập lại.",
			)
		) {
			return;
		}
		clearAdminToken();
		setCurrentUser(null);
		setLoginUsername("");
		setLoginPassword("");
		setLoginError("");
		navigate("/");
	}, [navigate]);

	const reprint = useCallback(() => {
		if (!lastInvoice) return;
		setPrintKind("receipt");
		setPrintNonce(value => value + 1);
	}, [lastInvoice]);

	const onSearchKeyDown = event => {
		if (event.key === "Enter" && filteredProducts.length) {
			event.preventDefault();
			handleProductClick(filteredProducts[0]);
		}
	};

	const discountTooHigh =
		totals.requestedDiscount > totals.baseTotal && totals.baseTotal > 0;
	const sourceLabel = catalog.source === "kiotviet" ? "Online" : "Offline";
	const pickingTable = !activeTable;

	const handleSelectTable = useCallback(table => {
		setActiveTable(table);
		setSearch("");
		setCartSearch("");
		setActiveGroup("all");
		setActiveSub("all");
	}, []);

	const changeTable = useCallback(() => {
		setActiveTable(null);
		setSearch("");
	}, []);

	if (authChecking) {
		return (
			<div className="app-shell cashier-shift-login">
				<div className="cashier-shift-card cashier-shift-loading">
					<span className="spinner spinner-blue" />
					<p>Đang kiểm tra phiên đăng nhập...</p>
				</div>
			</div>
		);
	}

	if (!currentUser) {
		return (
			<div className="app-shell cashier-shift-login">
				<div className="cashier-shift-card">
					<div className="cashier-shift-logo">
						<img src="/logo-bm.png" alt="Bảo Minh" />
					</div>
					<span className="cashier-shift-eyebrow">BẢO MINH LEGACY POS</span>
					<h1>Đăng nhập ca làm việc</h1>

					<form onSubmit={handleShiftLogin} className="cashier-shift-form">
						<label htmlFor="shift-username">Tên đăng nhập</label>
						<div className="cashier-shift-input">
							<IconUser size={17} />
							<input
								id="shift-username"
								type="text"
								value={loginUsername}
								onChange={event => {
									setLoginUsername(event.target.value);
									if (loginError) setLoginError("");
								}}
								placeholder=""
								autoComplete="username"
								autoCapitalize="none"
								autoCorrect="off"
								spellCheck={false}
								autoFocus
								disabled={loginBusy}
							/>
						</div>
						<label htmlFor="shift-password">Mật khẩu</label>
						<div className="cashier-shift-input">
							<IconLock size={17} />
							<input
								id="shift-password"
								type={loginShowPassword ? "text" : "password"}
								value={loginPassword}
								onChange={event => {
									setLoginPassword(event.target.value);
									if (loginError) setLoginError("");
								}}
								placeholder="Nhập mật khẩu..."
								autoComplete="current-password"
								disabled={loginBusy}
							/>
							<button
								type="button"
								className="cashier-shift-eye"
								onClick={() => setLoginShowPassword(value => !value)}
								aria-label={loginShowPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
								tabIndex={-1}
							>
								{loginShowPassword ? (
									<IconEyeOff size={17} />
								) : (
									<IconEye size={17} />
								)}
							</button>
						</div>
						{loginError ? (
							<div className="login-error" role="alert">
								<IconWarning size={15} />
								<span>{loginError}</span>
							</div>
						) : null}
						<label className="cashier-shift-remember">
							<input
								id="shift-remember"
								type="checkbox"
								checked={rememberLogin}
								onChange={event => setRememberLogin(event.target.checked)}
								disabled={loginBusy}
							/>
							<span>Ghi nhớ đăng nhập trên thiết bị này</span>
						</label>
						<button
							type="submit"
							className="btn btn-primary btn-block cashier-shift-submit"
							disabled={loginBusy}
						>
							{loginBusy ? "Đang kiểm tra..." : "Vào quầy thu ngân"}
						</button>
					</form>
				</div>
			</div>
		);
	}

	return (
		<>
			<div className="app-shell cashier-shell">
				<header className="cashier-header">
					<div className="header-left">
						<nav className="cashier-tabs" aria-label="Khu vực thu ngân">
							<button
								type="button"
								className={`cashier-tab ${pickingTable ? "is-active" : ""}`}
								onClick={() => {
									if (!pickingTable) changeTable();
								}}
							>
								<IconChair size={16} />
								Phòng bàn
							</button>
							<button
								type="button"
								className={`cashier-tab ${!pickingTable ? "is-active" : ""}`}
								onClick={() => {
									if (pickingTable) {
										setToast({
											type: "error",
											title: "Chưa chọn bàn",
											message:
												"Chọn bàn hoặc thẻ ở tab Phòng bàn trước khi mở thực đơn.",
										});
									}
								}}
							>
								<IconReceipt size={16} />
								Thực đơn
							</button>
						</nav>

						{!pickingTable ? (
							<>
								<div className="header-search">
									<IconSearch size={18} />
									<input
										ref={searchRef}
										type="text"
										value={search}
										onChange={event => setSearch(event.target.value)}
										onKeyDown={onSearchKeyDown}
										placeholder="Tìm món (F3)"
										aria-label="Tìm món"
										autoComplete="off"
									/>
									{search ? (
										<button
											type="button"
											className="search-clear"
											onClick={() => setSearch("")}
											aria-label="Xóa tìm kiếm"
										>
											<IconClose size={14} />
										</button>
									) : null}
								</div>

								<button
									type="button"
									className="header-quick"
									onClick={() => {
										if (searchRef.current) {
											searchRef.current.focus();
											searchRef.current.select();
										}
									}}
									title="Tìm nhanh (F3)"
									aria-label="Tìm nhanh"
								>
									<IconBolt size={18} />
								</button>
							</>
						) : null}
					</div>

					<div className="header-right">
						<div className="header-order">
							<h2>{activeTable ? activeTable.name : "Chọn bàn / thẻ"}</h2>
							{activeTable ? (
								<button
									type="button"
									className="cart-table-close"
									onClick={changeTable}
									title="Đổi bàn / thẻ"
									aria-label="Đổi bàn hoặc thẻ"
								>
									<IconClose size={13} />
								</button>
							) : null}
							{activeTable ? (
								<button
									type="button"
									className="cart-add-btn"
									onClick={changeTable}
									title="Chọn bàn / thẻ khác"
									aria-label="Chọn bàn hoặc thẻ khác"
								>
									<IconPlus size={18} />
								</button>
							) : null}
						</div>

						<div className="header-actions">
							<span
								className="cashier-user-chip"
								title={`@${currentUser.username} · ${currentUser.roleLabel}`}
							>
								<IconUser size={14} />
								<span>{currentUser.displayName}</span>
							</span>

							<div
								className={`source-chip source-${catalog.source}`}
								title="Trạng thái nguồn danh mục món"
							>
								<span className="source-dot" /> {sourceLabel}
							</div>

							{nativePrinter ? (
								<span
									className={`printer-status-badge ${printerReady ? "is-ready" : ""}`}
									title={
										printerReady
											? "Máy in K80 đã cấu hình"
											: "Chưa cấu hình máy in K80"
									}
									aria-label={
										printerReady
											? "Máy in K80 đã cấu hình"
											: "Chưa cấu hình máy in K80"
									}
								>
									<IconPrint size={15} />
									<span className="printer-status-dot" />
								</span>
							) : null}

							<button
								type="button"
								className={`corner-menu-btn ${cornerMenuOpen ? "is-open" : ""}`}
								onClick={() => setCornerMenuOpen(open => !open)}
								title="Menu"
								aria-label="Mở menu"
								aria-haspopup="menu"
								aria-expanded={cornerMenuOpen}
							>
								<IconMenu size={20} />
							</button>
						</div>
					</div>
				</header>

				{cornerMenuOpen ? (
					<>
						<div
							className="pos-menu-backdrop"
							onClick={() => setCornerMenuOpen(false)}
							aria-hidden="true"
						/>
						<div
							className="pos-menu-panel"
							role="menu"
							aria-label="Menu quầy thu ngân"
						>
							<div className="pos-menu-account">
								<strong>Nhân viên: {currentUser.displayName}</strong>
								<span>
									Tài khoản: @{currentUser.username} ·{" "}
									{currentUser.roleLabel || "Nhân viên ca"}
								</span>
								<span>Gian hàng: {settings.shopName || "BẢO MINH LEGACY"}</span>
								<span>
									{settings.branchName || settings.shopName || "Chi nhánh"} ·{" "}
									{sourceLabel}
								</span>
							</div>

							<div className="pos-menu-list">
								<button
									type="button"
									role="menuitem"
									className="pos-menu-item"
									onClick={() => handleMenuNavigate("/admin/end-of-day")}
								>
									<IconReceipt size={19} />
									<span>Báo cáo cuối ngày</span>
								</button>
								{currentUser.permissions?.["settings.manage"] ||
								currentUser.permissions?.["settings.operations"] ? (
									<button
										type="button"
										role="menuitem"
										className="pos-menu-item"
										onClick={() => handleMenuNavigate("/admin/settings")}
									>
										<IconSettings size={19} />
										<span>Thiết lập chung</span>
									</button>
								) : null}
								{currentUser.permissions?.["printer.manage"] ? (
									<button
										type="button"
										role="menuitem"
										className="pos-menu-item"
										onClick={handleMenuPrinter}
									>
										<IconPrint size={19} />
										<span>Thiết lập máy in</span>
									</button>
								) : null}
								{hasAdminPageAccess(currentUser) ? (
									<button
										type="button"
										role="menuitem"
										className="pos-menu-item"
										onClick={() => handleMenuNavigate("/admin")}
									>
										<IconUsers size={19} />
										<span>Quản trị</span>
									</button>
								) : null}
								<button
									type="button"
									role="menuitem"
									className="pos-menu-item is-danger"
									onClick={handleMenuLogout}
								>
									<IconLogout size={19} />
									<span>Đăng xuất</span>
								</button>
							</div>

							<div className="pos-menu-utils">
								<button
									type="button"
									className="pos-menu-util"
									onClick={() => {
										setCornerMenuOpen(false);
										loadCatalog();
										loadTables();
										refreshConfig();
									}}
								>
									<IconRefresh
										size={14}
										className={loadingCatalog ? "spin" : ""}
									/>
									Tải lại dữ liệu
								</button>
								{lastInvoice ? (
									<button
										type="button"
										className="pos-menu-util"
										onClick={() => {
											setCornerMenuOpen(false);
											reprint();
										}}
									>
										<IconPrint size={14} />
										In lại 3 liên gần nhất
									</button>
								) : null}
							</div>
						</div>
					</>
				) : null}

				<main className="cashier-main">
					{pickingTable ? (
						<TablePicker
							tables={tables}
							loading={tablesLoading}
							error={tablesError}
							search={search}
							onSearchChange={setSearch}
							inputRef={tableSearchRef}
							onSelect={handleSelectTable}
							onRefresh={loadTables}
							lastInvoice={lastInvoice}
						/>
					) : (
						<section className="catalog-panel">
							<div className="catalog-toolbar catalog-toolbar-tree">
								<div className="category-tree">
									<div
										className="category-groups category-tabs"
										role="tablist"
										aria-label="Nhóm thực đơn"
									>
										<button
											type="button"
											role="tab"
											aria-selected={activeGroup === "all"}
											className={`category-chip category-group ${activeGroup === "all" ? "is-active" : ""}`}
											onClick={() => {
												setActiveGroup("all");
												setActiveSub("all");
											}}
										>
											Tất cả
											<span>{catalog.products.length}</span>
										</button>
										{categoryTree.groups.map(group => {
											const isActive = activeGroup === group.key;
											return (
												<button
													key={group.key}
													type="button"
													role="tab"
													aria-selected={isActive}
													className={`category-chip category-group ${isActive ? "is-active" : ""}`}
													onClick={() => {
														setActiveGroup(group.key);
														setActiveSub("all");
													}}
												>
													{group.name}
													<span>{group.count}</span>
												</button>
											);
										})}
									</div>
									{groupSubs.length ? (
										<div
											className="category-subs category-tabs"
											role="tablist"
											aria-label="Danh mục món"
										>
											{groupSubs.map(sub => {
												const isActive = activeSub === sub.key;
												return (
													<button
														key={sub.key}
														type="button"
														role="tab"
														aria-selected={isActive}
														className={`category-chip category-sub ${isActive ? "is-active" : ""}`}
														onClick={() =>
															setActiveSub(isActive ? "all" : sub.key)
														}
													>
														{sub.name}
														<span>{sub.count}</span>
													</button>
												);
											})}
										</div>
									) : null}
								</div>
								<div className="catalog-tools">
									<button
										type="button"
										className={`catalog-round-btn ${gridCompact ? "is-active" : ""}`}
										onClick={() => setGridCompact(value => !value)}
										title={gridCompact ? "Lưới thường" : "Lưới gọn"}
										aria-label="Đổi kiểu lưới"
									>
										<IconGrid size={17} />
									</button>
									<button
										type="button"
										className="catalog-round-btn"
										onClick={() => {
											if (searchRef.current) {
												searchRef.current.focus();
												searchRef.current.select();
											}
										}}
										title="Tìm món (F3)"
										aria-label="Tìm món"
									>
										<IconSearch size={17} />
									</button>
								</div>
							</div>

							<div className="product-scroll">
								{loadingCatalog ? (
									<div className="product-grid" aria-busy="true">
										{Array.from({ length: 12 }).map((_, index) => (
											<div
												className="product-card skeleton-card"
												key={`skeleton-${index}`}
											>
												<div className="skeleton skeleton-thumb" />
												<div className="skeleton-body">
													<div className="skeleton skeleton-line" />
													<div className="skeleton skeleton-line short" />
												</div>
											</div>
										))}
									</div>
								) : filteredProducts.length ? (
									<div
										className={`product-grid ${gridCompact ? "is-compact" : ""}`}
									>
										{pagedProducts.map((product, index) => {
											const inCartQuantity =
												cartCountByProduct.get(String(product.id)) || 0;
											const busy = toppingBusyId === String(product.id);
											const goodsCount = product.variantCount || 1;
											const absoluteIndex =
												(safeCatalogPage - 1) * CATALOG_PAGE_SIZE + index;
											const stock = productStockSummary(product);
											const displayPrice = productDisplayInfo(
												product,
												categoryMarkup,
											);
											return (
												<button
													key={product.id}
													type="button"
													className={`product-card ${inCartQuantity ? "is-in-cart" : ""} ${busy ? "is-loading-toppings" : ""} ${stock?.out ? "is-out-of-stock" : ""}`}
													style={tileStyle(absoluteIndex)}
													onClick={() => handleProductClick(product)}
													disabled={Boolean(stock?.out)}
													title={
														stock?.out
															? `${product.name} — Hết hàng`
															: `${product.name}${product.code ? ` · ${product.code}` : ""} — Thêm vào giỏ`
													}
												>
													<div className="product-thumb">
														{product.image ? (
															<img src={product.image} alt="" loading="lazy" />
														) : (
															<span className="product-dish-icon">
																<IconDish size={38} />
															</span>
														)}
														{stock ? (
															<span
																className={`stock-badge ${stock.out ? "is-out" : stock.low ? "is-low" : ""}`}
															>
																{stock.out
																	? "Hết hàng"
																	: stock.low
																		? `Sắp hết · ${formatNumber(stock.total)}`
																		: `Kho ${formatNumber(stock.total)}`}
															</span>
														) : null}
														<span className="price-tag">
															{displayPrice.hasRange ? "từ " : ""}
															{formatVnd(displayPrice.price)}
														</span>
														{inCartQuantity ? (
															<span className="in-cart-badge">
																{inCartQuantity}
															</span>
														) : null}
														{busy ? (
															<span className="topping-loading">
																Đang tải món thêm…
															</span>
														) : null}
													</div>
													<div className="product-info">
														<span className="product-name">{product.name}</span>
														<span className="product-meta">
															{goodsCount} hàng hóa
														</span>
													</div>
												</button>
											);
										})}
									</div>
								) : (
									<div className="empty-state catalog-empty">
										<span className="empty-icon">🔍</span>
										<strong>Không tìm thấy món phù hợp</strong>
										<p>Thử từ khóa khác hoặc chọn danh mục “Tất cả”.</p>
										<button
											type="button"
											className="btn btn-ghost"
											onClick={() => {
												setSearch("");
												setActiveGroup("all");
												setActiveSub("all");
											}}
										>
											Xóa bộ lọc
										</button>
									</div>
								)}

								{catalogError ? (
									<div className="catalog-warning">
										<IconWarning size={18} />
										<span>{catalogError} — đang hiển thị danh mục demo.</span>
									</div>
								) : null}
							</div>

							<div className="catalog-footer">
								<button
									type="button"
									className="catalog-help-btn"
									onClick={() =>
										setToast({
											type: "info",
											title: "Hướng dẫn nhanh",
											message:
												"Chọn món bên trái để thêm vào đơn · F3 tìm món · F4 tìm trong đơn · F9 thanh toán · F10 báo bếp. Bấm vào dòng món trong đơn để sửa món thêm / ghi chú.",
										})
									}
								>
									<IconHelp size={15} />
									Hướng dẫn
								</button>
								{filteredProducts.length ? (
									<div
										className="catalog-pagination"
										aria-label="Phân trang thực đơn"
									>
										<button
											type="button"
											className="pager-btn pager-prev"
											onClick={() =>
												setCatalogPage(page => Math.max(1, page - 1))
											}
											disabled={safeCatalogPage <= 1}
											aria-label="Trang trước"
										>
											<IconChevron size={16} />
										</button>
										<span className="pager-info">
											{safeCatalogPage}/{catalogTotalPages}
										</span>
										<button
											type="button"
											className="pager-btn pager-next"
											onClick={() =>
												setCatalogPage(page =>
													Math.min(catalogTotalPages, page + 1),
												)
											}
											disabled={safeCatalogPage >= catalogTotalPages}
											aria-label="Trang sau"
										>
											<IconChevron size={16} />
										</button>
									</div>
								) : null}
							</div>
						</section>
					)}

					<aside className="cart-panel">
						<div className="cart-customer-row">
							<span
								className={`cart-kind-chip kind-${activeTable ? activeTable.kind : "none"}`}
							>
								{activeTable?.kind === "takeaway" ? (
									<IconBag size={15} />
								) : activeTable?.kind === "delivery" ? (
									<IconScooter size={15} />
								) : (
									<IconChair size={15} />
								)}
								{activeTable
									? activeTable.kind === "takeaway"
										? "Mang về"
										: activeTable.kind === "delivery"
											? "Giao đi"
											: "Tại bàn"
									: "Chọn bàn"}
							</span>
							<div className="cart-customer-search">
								<IconSearch size={15} />
								<input
									ref={cartSearchRef}
									type="text"
									value={cartSearch}
									onChange={event => setCartSearch(event.target.value)}
									placeholder="Tìm món trong đơn (F4)"
									aria-label="Tìm món trong đơn"
									autoComplete="off"
								/>
								{cartSearch ? (
									<button
										type="button"
										onClick={() => setCartSearch("")}
										aria-label="Xóa tìm kiếm trong đơn"
									>
										<IconClose size={13} />
									</button>
								) : null}
							</div>
							<button
								type="button"
								className="cart-round-btn"
								onClick={clearCart}
								disabled={!cart.length}
								title="Xóa hết đơn"
								aria-label="Xóa hết đơn"
							>
								<IconTrash size={15} />
							</button>
							<button
								type="button"
								className="cart-round-btn"
								onClick={reprint}
								disabled={!lastInvoice}
								title="In lại 3 liên"
								aria-label="In lại hóa đơn gần nhất"
							>
								<IconPrint size={15} />
							</button>
						</div>

						<div className="cart-items">
							{totals.lines.length ? (
								visibleCartLines.length ? (
									visibleCartLines.map((item, lineIndex) => (
										<div className="cart-item is-editable" key={item.key}>
											<div
												className="cart-item-main"
												role="button"
												tabIndex={0}
												title="Sửa món thêm / ghi chú"
												onClick={() => openCartItemEditor(item)}
												onKeyDown={event => {
													if (event.key === "Enter" || event.key === " ") {
														event.preventDefault();
														openCartItemEditor(item);
													}
												}}
											>
												<span className="cart-item-name">
													<span className="cart-item-index">
														{lineIndex + 1}.
													</span>{" "}
													{item.name}
												</span>
												{item.variantLabel ? (
													<span className="cart-variant">
														{formatVariantLabel(item.variantLabel)}
													</span>
												) : null}
												{item.toppings && item.toppings.length ? (
													<ul className="cart-toppings">
														{item.toppings.map(topping => (
															<li
																key={`${item.key}-${topping.productId || topping.id}`}
															>
																<span>
																	+ {topping.quantity} {topping.name}
																</span>
																<em>
																	{formatVnd(
																		(topping.customerPrice != null
																			? Number(topping.customerPrice)
																			: customerPrice(
																					topping.basePrice,
																					categoryMarkup(
																						topping.categoryId ||
																							item.categoryId,
																					),
																				)) * topping.quantity,
																	)}
																</em>
															</li>
														))}
													</ul>
												) : null}
												{item.note ? (
													<span className="cart-note">
														<IconNote size={12} /> {item.note}
													</span>
												) : (
													<span className="cart-note cart-note-hint">
														<IconNote size={12} /> Ghi chú/Món thêm
													</span>
												)}
											</div>
											<div className="cart-item-actions">
												<div className="stepper">
													<button
														type="button"
														className={
															item.quantity === 1 ? "stepper-remove" : ""
														}
														onClick={() =>
															item.quantity === 1
																? removeItem(item.key)
																: stepItem(item.key, -1)
														}
														aria-label={
															item.quantity === 1 ? "Xóa món" : "Giảm số lượng"
														}
													>
														{item.quantity === 1 ? (
															<IconTrash size={14} />
														) : (
															<IconMinus size={14} />
														)}
													</button>
													<span>{item.quantity}</span>
													<button
														type="button"
														onClick={() => stepItem(item.key, 1)}
														aria-label="Tăng số lượng"
													>
														<IconPlus size={14} />
													</button>
												</div>
												<span className="customer-price cart-unit-price">
													{formatVnd(item.unitCustomer)}
												</span>
												<span className="cart-line-total">
													{formatVnd(item.lineCustomer)}
												</span>
											</div>
										</div>
									))
								) : (
									<div className="empty-state cart-empty">
										<span className="empty-cart-icon">
											<IconSearch size={36} />
										</span>
										<strong>Không tìm thấy món trong đơn</strong>
										<p>Thử từ khóa khác hoặc xóa bộ lọc.</p>
										<button
											type="button"
											className="btn btn-ghost btn-sm"
											onClick={() => setCartSearch("")}
										>
											Xóa bộ lọc
										</button>
									</div>
								)
							) : (
								<div className="empty-state cart-empty">
									<span className="empty-cart-icon">
										<IconOrderEmpty size={66} />
									</span>
									<strong>Chưa có món trong đơn</strong>
									<p>
										{pickingTable
											? "Vui lòng chọn bàn / thẻ ở phòng bàn bên trái màn hình"
											: "Vui lòng chọn món trong thực đơn bên trái màn hình"}
									</p>
								</div>
							)}
						</div>

						{cart.length &&
						activeTable &&
						cartSignature !== lastKitchenSignature ? (
							<div className="cart-kitchen-notice" role="status">
								<IconBell size={15} />
								<span>
									Bạn vừa cập nhật đơn hàng. Click{" "}
									<button type="button" onClick={sendToKitchen}>
										Thông báo
									</button>{" "}
									để gửi thông tin chế biến đến bar bếp.
								</span>
							</div>
						) : null}

						<div className="cart-checkout">
							{discountTooHigh ? (
								<p className="field-error">
									Chiết khấu vượt quá tổng gốc, hệ thống sẽ giới hạn lại.
								</p>
							) : null}

							<div className="cart-summary-lite">
								{totals.customerDiscount > 0 ? (
									<div className="summary-row">
										<span>Chiết khấu khách nhận</span>
										<span className="accent-red">
											-{formatVnd(totals.customerDiscount)}
										</span>
									</div>
								) : null}
								{finalTotals.promoDiscount > 0 ? (
									<div className="summary-row">
										<span>Mã {promoInfo.code}</span>
										<span className="accent-red">
											-{formatVnd(finalTotals.promoDiscount)}
										</span>
									</div>
								) : null}
								<div className="cart-partner-row">
									<span>
										<IconStore size={13} /> Tiền chia đối tác
									</span>
									<strong>{formatVnd(finalTotals.partnerShare)}</strong>
								</div>
							</div>

							<div className="cart-totalbar">
								<div className="cart-tools">
									<span className="cart-shop-pill" title={settings.shopName}>
										<span className="cart-shop-name">{settings.shopName}</span>
										<IconChevron size={13} />
									</span>
									<button
										type="button"
										className="cart-tool-btn"
										onClick={loadTables}
										title="Tải lại sơ đồ bàn"
										aria-label="Tải lại sơ đồ bàn"
									>
										<IconRefresh size={14} />
									</button>
									<button
										type="button"
										className="cart-tool-btn is-gift"
										onClick={openPayment}
										disabled={!cart.length || !activeTable}
										title="Khuyến mãi / chiết khấu"
										aria-label="Khuyến mãi và chiết khấu"
									>
										<IconGift size={14} />
									</button>
								</div>
								<div className="cart-total">
									<span className="cart-total-label">Tổng tiền</span>
									<span className="cart-total-count">{cartQuantity}</span>
									<strong>{formatVnd(finalTotals.customerTotal)}</strong>
								</div>
							</div>

							<div className="cart-actions">
								<button
									type="button"
									className="btn-kitchen"
									onClick={sendToKitchen}
									disabled={!cart.length || !activeTable || submitting}
								>
									<IconBell size={18} />
									<span>Báo bếp (F10)</span>
								</button>
								<button
									type="button"
									className="btn-pay"
									onClick={openPayment}
									disabled={!cart.length || !activeTable || submitting}
								>
									<IconCash size={19} />
									<span>
										{submitting ? "Đang xử lý..." : "Thanh toán (F9)"}
									</span>
								</button>
							</div>
						</div>
					</aside>
				</main>

				<footer className="cashier-footer">
					{/* <span className="footer-item">
						<IconHeadset size={14} /> Hỗ trợ {settings.shopPhone || "1900 6522"}
					</span> */}
					<span className="footer-item">
						<IconPin size={14} /> {settings.branchName || settings.shopName}
					</span>
					<span className="footer-sep" />
					<span className="footer-version">Phiên bản v2.1.11</span>

					{/* <span className="footer-sep" /> */}
					{/* <button
						type="button"
						className="footer-link"
						onClick={() =>
							setToast({
								type: "info",
								title: "Phím tắt",
								message:
									"F3 tìm món · F4 tìm trong đơn · F9 thanh toán · F10 báo bếp",
							})
						}
					>
						<IconKeyboard size={14} /> Phím tắt
					</button>
					<span className="footer-version">Phiên bản 26.12.17</span>
					<span className="footer-item footer-app">
						<IconDownload size={14} /> {settings.shopName} POS · {clock}
					</span> */}
				</footer>

				{toppingModal ? (
					<div
						className="modal-overlay"
						role="dialog"
						aria-modal="true"
						aria-label={
							toppingModal.editingKey
								? `Chỉnh món ${toppingModal.product.name}`
								: `Món thêm cho ${toppingModal.product.name}`
						}
					>
						<div className="topping-modal">
							<button
								type="button"
								className="modal-close"
								onClick={() => setToppingModal(null)}
								aria-label="Đóng"
							>
								<IconClose size={18} />
							</button>

							<header className="topping-head">
								<div
									className="topping-thumb"
									style={tileStyle(toppingModal.product.name.length)}
								>
									{toppingModal.product.image ? (
										<img src={toppingModal.product.image} alt="" />
									) : (
										<span>
											{emojiFor(toppingModal.product, catalog.categories)}
										</span>
									)}
								</div>
								<div className="topping-head-text">
									<span
										className={`topping-mode ${toppingModal.editingKey ? "is-edit" : ""}`}
									>
										{toppingModal.editingKey
											? "Đang sửa món trong đơn"
											: "Thêm món vào đơn"}
									</span>
									<h3>
										{toppingModal.product.name}
										{toppingModal.variants.length > 1 &&
										!variantOptionGroups.groups.length &&
										selectedVariant?.label
											? ` · ${selectedVariant.label}`
											: ""}
										{!toppingModal.variants.length &&
										toppingModal.product.variantLabel
											? ` · ${toppingModal.product.variantLabel}`
											: ""}
									</h3>
									<p>
										{toppingModal.product.code
											? `${toppingModal.product.code} · `
											: ""}
										Giá khách{" "}
										<strong>{formatVnd(toppingPreview.baseCustomer)}</strong>
										{toppingModal.product.unit
											? ` / ${toppingModal.product.unit}`
											: ""}
									</p>
									{selectedVariantStock ? (
										<span
											className={`topping-stock-note ${
												selectedVariantStock.out
													? "is-out"
													: selectedVariantStock.low
														? "is-low"
														: ""
											}`}
										>
											{selectedVariantStock.out
												? "Phân loại này đã hết hàng"
												: `Tồn kho: ${formatNumber(selectedVariantStock.qty)} ${
														selectedVariant?.unit ||
														toppingModal.product.unit ||
														""
													}`}
										</span>
									) : null}
								</div>
							</header>

							<div className="topping-body">
								{toppingModal.variants.length > 1 ? (
									<>
										{variantOptionGroups.groups.length ? null : (
											<div className="topping-section-title">
												<h4>Phân loại</h4>
												<span>Chọn size / vị</span>
											</div>
										)}
										{variantOptionGroups.groups.length ? (
											<div className="attribute-groups">
												{variantOptionGroups.groups.map(attribute => (
													<div className="attribute-group" key={attribute.name}>
														<span className="attribute-name">
															{attribute.name}
														</span>
														<div className="attribute-values">
															{attribute.values.map(value => {
																const isActive =
																	selectedAttributeValues[attribute.name] ===
																	value;
																return (
																	<button
																		key={`${attribute.name}-${value}`}
																		type="button"
																		className={`attribute-option ${
																			isActive ? "is-active" : ""
																		}`}
																		onClick={() =>
																			selectVariantAttribute(
																				attribute.name,
																				value,
																			)
																		}
																	>
																		{value}
																	</button>
																);
															})}
														</div>
													</div>
												))}
											</div>
										) : (
											<div className="variant-grid">
												{toppingModal.variants.map(variant => {
													const stock = variantStockInfo(variant);
													return (
														<button
															key={variant.id}
															type="button"
															disabled={Boolean(stock?.out)}
															className={`variant-option ${
																toppingModal.selectedVariantId === variant.id
																	? "is-active"
																	: ""
															} ${stock?.out ? "is-out" : ""}`}
															onClick={() => selectVariant(variant.id)}
														>
															<span className="variant-label">
																{variant.label || variant.name}
															</span>
															<span className="variant-price">
																{formatVnd(
																	customerPrice(
																		variant.basePrice,
																		categoryMarkup(
																			variant.categoryId ||
																				toppingModal.product.categoryId ||
																				(Array.isArray(
																					toppingModal.product.categoryIds,
																				) &&
																					toppingModal.product
																						.categoryIds[0]) ||
																				"",
																		),
																	),
																)}
															</span>
															{stock ? (
																<span
																	className={`variant-stock ${
																		stock.out
																			? "is-out"
																			: stock.low
																				? "is-low"
																				: ""
																	}`}
																>
																	{stock.out
																		? "Hết hàng"
																		: `Còn ${formatNumber(stock.qty)}`}
																</span>
															) : null}
														</button>
													);
												})}
											</div>
										)}
									</>
								) : null}

								<div className="topping-section-title">
									<h4>
										{toppingModal.toppings.find(topping => topping.groupName)
											?.groupName || "Món thêm"}
									</h4>
								</div>

								{toppingModal.toppings.length ? (
									<div className="topping-grid">
										{toppingModal.toppings.map(topping => {
											const selectedQuantity =
												toppingModal.selected[topping.id] || 0;
											const toppingStock = variantStockInfo(topping);
											return (
												<div
													key={topping.id}
													className={`topping-card ${
														selectedQuantity > 0 ? "is-active" : ""
													} ${toppingStock?.out ? "is-out" : ""}`}
												>
													<div className="topping-info">
														<span className="topping-name">{topping.name}</span>
														<span className="topping-price">
															{formatVnd(
																customerPrice(
																	topping.basePrice,
																	categoryMarkup(
																		topping.categoryId ||
																			(selectedVariant &&
																				selectedVariant.categoryId) ||
																			toppingModal.product.categoryId ||
																			(Array.isArray(
																				toppingModal.product.categoryIds,
																			) &&
																				toppingModal.product.categoryIds[0]) ||
																			"",
																	),
																),
															)}
														</span>
														{toppingStock ? (
															<span
																className={`topping-stock ${toppingStock.out ? "is-out" : ""}`}
															>
																{toppingStock.out
																	? "Hết hàng"
																	: `Còn ${formatNumber(toppingStock.qty)}`}
															</span>
														) : null}
													</div>
													<div className="topping-actions">
														{selectedQuantity > 0 ? (
															<>
																<button
																	type="button"
																	onClick={() =>
																		setToppingQuantity(topping.id, -1)
																	}
																	aria-label={`Bớt ${topping.name}`}
																>
																	<IconMinus size={13} />
																</button>
																<span>{selectedQuantity}</span>
																<button
																	type="button"
																	disabled={Boolean(toppingStock?.out)}
																	onClick={() =>
																		setToppingQuantity(topping.id, 1)
																	}
																	aria-label={`Thêm ${topping.name}`}
																>
																	<IconPlus size={13} />
																</button>
															</>
														) : (
															<button
																type="button"
																className="topping-add"
																disabled={Boolean(toppingStock?.out)}
																onClick={() =>
																	setToppingQuantity(topping.id, 1)
																}
																aria-label={`Thêm ${topping.name}`}
															>
																<IconPlus size={14} />
															</button>
														)}
													</div>
												</div>
											);
										})}
									</div>
								) : (
									<p className="topping-empty">
										Món này chưa cấu hình món thêm. Bạn vẫn có thể đổi số lượng
										hoặc ghi chú.
									</p>
								)}

								<label className="topping-note-label" htmlFor="topping-note">
									Ghi chú
								</label>
								<textarea
									id="topping-note"
									className="topping-note-input"
									rows={2}
									value={toppingModal.note}
									maxLength={200}
									placeholder="Nhập ghi chú"
									onChange={event =>
										setToppingModal(previous =>
											previous
												? { ...previous, note: event.target.value }
												: previous,
										)
									}
								/>
							</div>

							<footer className="topping-foot">
								<div className="topping-foot-left">
									{toppingModal.editingKey ? (
										<button
											type="button"
											className="btn btn-ghost btn-sm topping-remove"
											onClick={removeFromModal}
										>
											<IconTrash size={15} />
											Xóa món
										</button>
									) : null}
									<div className="topping-quantity">
										<span>Số lượng</span>
										<div className="stepper">
											<button
												type="button"
												onClick={() => stepModalQuantity(-1)}
												disabled={toppingModal.quantity <= 1}
												aria-label="Giảm số lượng"
											>
												<IconMinus size={14} />
											</button>
											<span>{toppingModal.quantity}</span>
											<button
												type="button"
												onClick={() => stepModalQuantity(1)}
												aria-label="Tăng số lượng"
											>
												<IconPlus size={14} />
											</button>
										</div>
									</div>
								</div>
								<button
									type="button"
									className="btn btn-primary topping-confirm"
									onClick={confirmToppings}
									disabled={Boolean(selectedVariantStock?.out)}
								>
									{selectedVariantStock?.out ? (
										"Hết hàng · Chọn phân loại khác"
									) : (
										<>
											{toppingModal.editingKey ? "Lưu thay đổi" : "Xác nhận"} ·{" "}
											{formatVnd(toppingPreview.total)}
										</>
									)}
								</button>
							</footer>
						</div>
					</div>
				) : null}

				<PaymentModal
					open={paymentOpen}
					onClose={() => setPaymentOpen(false)}
					cart={cart}
					totals={finalTotals}
					promoInfo={promoInfo}
					promoBusy={promoBusy}
					onApplyPromo={applyPromo}
					onRemovePromo={removePromo}
					paymentMethod={paymentMethod}
					setPaymentMethod={setPaymentMethod}
					bank={settings.bank}
					qrUrl={paymentQrUrl}
					transferCode={transferCode}
					onPrintQr={printQrSlip}
					onConfirm={handlePaymentConfirm}
					submitting={submitting}
					tableName={activeTable ? activeTable.name : ""}
					tableKind={activeTable ? activeTable.kind : ""}
					categoryLabel={paymentCategoryLabel}
					discountInput={discountInput}
					setDiscountInput={setDiscountInput}
					scaleDiscount={settings.scaleDiscount}
				/>

				{showSuccess && lastInvoice ? (
					<div
						className="modal-overlay"
						role="dialog"
						aria-modal="true"
						aria-label="Thanh toán thành công"
					>
						<div className="success-modal">
							<button
								type="button"
								className="modal-close"
								onClick={() => setShowSuccess(false)}
								aria-label="Đóng"
							>
								<IconClose size={18} />
							</button>

							<div className="success-badge">
								<IconCheck size={34} />
							</div>
							<h3>Thanh toán thành công</h3>
							<p className="success-sub">
								{(() => {
									const sync = kiotvietSyncInfo(lastInvoice);
									if (sync.key === "pending") {
										return (
											<>
												Hóa đơn <strong>{lastInvoice.code}</strong>
											</>
										);
									}
									{
										/* if (sync.key === "synced") {
										return (
											<>
												Đơn <strong>{lastInvoice.code}</strong> đã được tạo trên
												KiotViet FNB
												{lastInvoice.branchName
													? ` · ${lastInvoice.branchName}`
													: ""}
												.
											</>
										);
									} */
									}
									return (
										<>
											Hóa đơn <strong>{lastInvoice.code}</strong> đã được lưu
											nội bộ.
										</>
									);
								})()}
							</p>

							{/* {lastInvoice.source === "kiotviet" ? (
								<p className="success-info">
									Đơn đang ở trạng thái <strong>Phiếu tạm</strong> và hiện trong{" "}
									<strong>
										fnb.kiotviet.vn → Bán hàng → Phòng bàn → Giao đi
									</strong>{" "}
									(Public API luôn tạo đơn loại Giao đi, chưa thanh toán). Mở
									đơn trong FNB và bấm <strong>Thanh toán</strong> để hoàn tất;
									API công khai không ghi nhận thanh toán được. Đây là giao diện
									FNB, không phải www.kiotviet.vn (bán lẻ).
								</p>
							) : null} */}

							<div className="success-amount">
								{formatVnd(lastInvoice.customerTotal)}
							</div>
							<div className="success-breakdown">
								{/* <span>
									Gốc quán: {formatVnd(lastInvoice.baseAfterDiscount)}
								</span> */}
								<span>Chia đối tác: {formatVnd(lastInvoice.partnerShare)}</span>
								<span>{paymentLabel(lastInvoice.paymentMethod)}</span>
								<span>{formatDateTime(lastInvoice.createdAt)}</span>
							</div>

							{lastInvoice.kiotvietError ? (
								<div className="inline-warning">
									<IconWarning size={16} />
									<span>
										KiotViet chưa nhận đơn: {lastInvoice.kiotvietError}
									</span>
								</div>
							) : null}

							<div className="success-actions">
								<button
									type="button"
									className="btn btn-primary"
									onClick={reprint}
								>
									<IconPrint size={18} />
									In lại 3 liên
								</button>
								<button
									type="button"
									className="btn btn-ghost"
									onClick={finishOrder}
								>
									Đơn mới
								</button>
							</div>

							<p className="success-print-hint">
								Đã gửi lệnh in 3 liên tới máy in nhiệt K80 (khách · quầy · bếp).
								{successCountdown > 0
									? ` Tự động quay về sơ đồ bàn sau ${successCountdown}s.`
									: ""}
							</p>
						</div>
					</div>
				) : null}

				<Toast toast={toast} onClose={closeToast} />
			</div>

			{printerGateOpen ? (
				<div
					className="modal-overlay printer-gate-overlay"
					role="dialog"
					aria-modal="true"
					aria-labelledby="printer-gate-title"
					onMouseDown={event => {
						if (event.target === event.currentTarget) closePrinterGate();
					}}
				>
					<form className="printer-gate-modal" onSubmit={submitPrinterGate}>
						<div className="printer-gate-icon">
							<IconLock size={22} />
						</div>
						<h3 id="printer-gate-title">Cài đặt máy in</h3>
						<p className="printer-gate-desc">
							Chức năng cài đặt máy in chỉ dành cho{" "}
							<strong>quản trị viên</strong>. Nhập mật khẩu quản trị để tiếp
							tục.
						</p>
						<label
							className="printer-gate-label"
							htmlFor="printer-gate-password"
						>
							Mật khẩu quản trị
						</label>
						<input
							id="printer-gate-password"
							className="printer-gate-input"
							type="password"
							autoFocus
							autoComplete="off"
							value={printerGatePassword}
							onChange={event => {
								setPrinterGatePassword(event.target.value);
								if (printerGateError) setPrinterGateError("");
							}}
							placeholder="Nhập mật khẩu quản trị..."
							disabled={printerGateBusy}
						/>
						{printerGateError ? (
							<div className="inline-warning printer-gate-error" role="alert">
								<IconWarning size={15} />
								<span>{printerGateError}</span>
							</div>
						) : null}
						<div className="printer-gate-actions">
							<button
								type="button"
								className="btn btn-ghost btn-sm"
								onClick={closePrinterGate}
								disabled={printerGateBusy}
							>
								Hủy
							</button>
							<button
								type="submit"
								className="btn btn-primary btn-sm"
								disabled={printerGateBusy}
							>
								{printerGateBusy ? "Đang kiểm tra..." : "Mở cài đặt máy in"}
							</button>
						</div>
					</form>
				</div>
			) : null}

			<PrinterSettings
				open={printerOpen}
				onClose={closePrinterSettings}
				onToast={setToast}
				onChangeServer={onChangeServer}
			/>

			{printKind === "qr" ? (
				<QrSlip slip={qrSlip} />
			) : printKind === "kitchen" && kitchenInvoice ? (
				<div className="print-root" aria-hidden="true">
					<KitchenReceipt
						invoice={kitchenInvoice}
						template={settings.receipt}
					/>
				</div>
			) : (
				<ReceiptPrint invoice={lastInvoice} template={settings.receipt} />
			)}
		</>
	);
}
