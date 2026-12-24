import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import {
	api,
	clearAdminToken,
	getAdminToken,
	getRememberLoginPreference,
	setAdminToken,
} from "../api.js";
import {
	formatDateTime,
	formatNumber,
	formatTime,
	formatVnd,
	monthKeyNow,
	monthLabel,
	paymentLabel,
} from "../utils/format.js";
import Toast from "../components/Toast.jsx";
import ReceiptPrint from "../components/ReceiptPrint.jsx";
import ReceiptTemplateEditor from "../components/ReceiptTemplateEditor.jsx";
import AdminOperations from "../components/AdminOperations.jsx";
import AdminInvoiceManager from "../components/AdminInvoiceManager.jsx";
import AdminInventory from "../components/AdminInventory.jsx";
import AdminCustomerDisplay from "../components/AdminCustomerDisplay.jsx";
import AdminEndOfDayReport, {
	EndOfDayPrint,
} from "../components/AdminEndOfDayReport.jsx";
import AdminUsers from "../components/AdminUsers.jsx";
import AdminPermissions from "../components/AdminPermissions.jsx";
import InvoiceDetail from "../components/InvoiceDetail.jsx";
import PrinterSettings from "../components/PrinterSettings.jsx";
import { printInBrowser } from "../utils/browserPrint.js";
import { isNativePlatform } from "../utils/native.js";
import { kiotvietSyncInfo } from "../utils/kiotvietSync.js";
import {
	describeThermalError,
	getPrinterConfig,
	isNativePrinterAvailable,
	printElement,
} from "../utils/thermalPrinter.js";
import {
	IconBolt,
	IconBox,
	IconCalendar,
	IconCheck,
	IconChevron,
	IconDisplay,
	IconDownload,
	IconEye,
	IconEyeOff,
	IconLink,
	IconList,
	IconLock,
	IconLogout,
	IconPrint,
	IconRefresh,
	IconReceipt,
	IconSettings,
	IconStore,
	IconTrash,
	IconTrend,
	IconUsers,
	IconWallet,
	IconWarning,
} from "../components/Icons.jsx";

const EMPTY_FORM = {
	shopName: "",
	shopAddress: "",
	shopPhone: "",
	markupPercent: "10",
	markupByCategory: {},
	scaleDiscount: true,
	demoMode: true,
	managerPassword: "",
	kiotviet: {
		retailer: "",
		clientId: "",
		clientSecret: "",
		branchId: "",
		branchName: "",
		soldById: "",
	},
};

function markupMapToForm(raw) {
	const result = {};
	if (!raw || typeof raw !== "object") return result;
	for (const [key, value] of Object.entries(raw)) {
		if (value === null || value === undefined || value === "") continue;
		result[String(key)] = String(value);
	}
	return result;
}

function markupMapSignature(raw) {
	if (!raw || typeof raw !== "object") return "[]";
	const entries = Object.entries(raw)
		.map(([key, value]) => [String(key), String(value ?? "").trim()])
		.filter(([, value]) => value !== "")
		.sort((a, b) => a[0].localeCompare(b[0]));
	return JSON.stringify(entries);
}

function flattenCategoryTree(categories) {
	const list = Array.isArray(categories) ? categories : [];
	const byId = new Map(list.map(category => [String(category.id), category]));
	const childrenByParent = new Map();
	for (const category of list) {
		const parentId = category.parentId == null ? "" : String(category.parentId);
		if (!childrenByParent.has(parentId)) childrenByParent.set(parentId, []);
		childrenByParent.get(parentId).push(category);
	}
	const byName = (a, b) =>
		String(a.name || "").localeCompare(String(b.name || ""), "vi");
	for (const values of childrenByParent.values()) values.sort(byName);
	const roots = list
		.filter(category => {
			const parentId =
				category.parentId == null ? "" : String(category.parentId);
			return !parentId || !byId.has(parentId);
		})
		.sort(byName);
	const result = [];
	const visited = new Set();
	const walk = (category, depth, parentName) => {
		const id = String(category.id);
		if (visited.has(id)) return;
		visited.add(id);
		result.push({
			id,
			name: String(category.name || `Danh mục ${id}`),
			depth,
			parentName,
		});
		const children = childrenByParent.get(id) || [];
		for (const child of children) walk(child, depth + 1, category.name || "");
	};
	for (const root of roots) walk(root, 0, "");
	for (const category of list.slice().sort(byName)) {
		if (!visited.has(String(category.id))) walk(category, 0, "");
	}
	return result;
}

function settingsToForm(settings) {
	const kv = (settings && settings.kiotviet) || {};
	return {
		shopName: settings?.shopName || "",
		shopAddress: settings?.shopAddress || "",
		shopPhone: settings?.shopPhone || "",
		markupPercent: String(settings?.markupPercent ?? 10),
		markupByCategory: markupMapToForm(settings?.markupByCategory),
		scaleDiscount: Boolean(settings?.scaleDiscount),
		demoMode: Boolean(settings?.demoMode),
		managerPassword: "",
		kiotviet: {
			retailer: kv.retailer || "",
			clientId: kv.clientIdMasked || "",
			clientSecret: kv.clientSecretMasked || "",
			branchId: kv.branchId == null ? "" : String(kv.branchId),
			branchName: kv.branchName || "",
			soldById: kv.soldById == null ? "" : String(kv.soldById),
		},
	};
}

function monthOptionsFrom(list, current) {
	const map = new Map();
	for (const item of list || []) {
		if (item && item.key) map.set(item.key, item.label || monthLabel(item.key));
	}
	const nowKey = current || monthKeyNow();
	if (!map.has(nowKey)) map.set(nowKey, monthLabel(nowKey));
	return Array.from(map.entries())
		.sort((a, b) => (a[0] < b[0] ? 1 : -1))
		.map(([key, label]) => ({ key, label }));
}

function summaryItems(invoice) {
	const items = Array.isArray(invoice.items) ? invoice.items : [];
	if (!items.length) return "—";
	const names = items.slice(0, 2).map(item => `${item.name} ×${item.quantity}`);
	if (items.length > 2) names.push(`+${items.length - 2} món`);
	return names.join(", ");
}

function LoginScreen({ onLogin, checking }) {
	const [username, setUsername] = useState("");
	const [password, setPassword] = useState("");
	const [showPassword, setShowPassword] = useState(false);
	const [rememberLogin, setRememberLogin] = useState(() =>
		getRememberLoginPreference(),
	);
	const [error, setError] = useState("");
	const [submitting, setSubmitting] = useState(false);

	const handleSubmit = async event => {
		event.preventDefault();
		if (!password.trim()) {
			setError("Vui lòng nhập mật khẩu.");
			return;
		}
		setSubmitting(true);
		setError("");
		try {
			await onLogin({
				username: username.trim(),
				password,
				remember: rememberLogin,
			});
			setPassword("");
			setUsername("");
		} catch (err) {
			setError(err.message || "Đăng nhập thất bại.");
		} finally {
			setSubmitting(false);
		}
	};

	return (
		<div className="app-shell auth-shell">
			<div className="login-wrap">
				<div className="login-card">
					<aside className="login-hero">
						<div className="login-brand">
							<span className="brand-mark brand-mark-light brand-mark-logo">
								<img src="/logo-bm.png" alt="Bảo Minh" />
							</span>
							<div>
								<strong>BẢO MINH LEGACY</strong>
								<small>COFFEE &amp; F&amp;B</small>
							</div>
						</div>

						<div className="login-copy">
							<span className="login-eyebrow">REMOTE CONTROL CENTER</span>
							<h1>
								Vận hành quầy
								<br />
								từ xa, tức thì.
							</h1>
							<p>
								Điều chỉnh tỷ lệ giá, theo dõi doanh thu và đối soát phần chia
								đối tác ngay trên một màn hình duy nhất.
							</p>
							<ul className="login-points">
								{/* <li>
                  <IconCheck size={16} /> Đổi % cộng giá áp dụng ngay cho thu ngân
                </li>
                <li>
                  <IconCheck size={16} /> Doanh thu gốc KiotViet &amp; tiền khách trả tách bạch
                </li>
                <li>
                  <IconCheck size={16} /> Tự động làm mới số liệu mỗi 15 giây
                </li>
                <li>
                  <IconCheck size={16} /> Xuất báo cáo CSV và in lại 3 liên K80
                </li> */}
							</ul>
						</div>

						<div className="login-foot">
							<span className="live-dot" /> Hệ thống POS nội bộ ·{" "}
							{new Date().getFullYear()}
						</div>
					</aside>

					<section className="login-form">
						<div className="login-lock">
							<IconLock size={22} />
						</div>
						<h2>Đăng nhập quản trị</h2>
						{/* <p className="login-sub">
							Sử dụng mật khẩu quản trị (admin) hoặc mật khẩu quản lý trong{" "}
							<code>backend/config.json</code>.
						</p> */}

						<form onSubmit={handleSubmit} className="login-form-body">
							<label htmlFor="admin-username">Tên đăng nhập</label>
							<div className="password-field login-username-field">
								<input
									id="admin-username"
									type="text"
									value={username}
									onChange={event => {
										setUsername(event.target.value);
										if (error) setError("");
									}}
									placeholder="Tên đăng nhập "
									autoComplete="username"
									autoCapitalize="none"
									autoCorrect="off"
									spellCheck={false}
									autoFocus
									disabled={submitting || checking}
								/>
							</div>
							<label htmlFor="admin-password" className="login-password-label">
								Mật khẩu
							</label>
							<div className="password-field">
								<input
									id="admin-password"
									type={showPassword ? "text" : "password"}
									value={password}
									onChange={event => {
										setPassword(event.target.value);
										if (error) setError("");
									}}
									placeholder="Nhập mật khẩu..."
									autoComplete="current-password"
									disabled={submitting || checking}
								/>
								<button
									type="button"
									className="password-toggle"
									onClick={() => setShowPassword(value => !value)}
									aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
								>
									{showPassword ? (
										<IconEyeOff size={18} />
									) : (
										<IconEye size={18} />
									)}
								</button>
							</div>

							<label className="login-remember">
								<input
									id="admin-remember"
									type="checkbox"
									checked={rememberLogin}
									onChange={event => setRememberLogin(event.target.checked)}
									disabled={submitting || checking}
								/>
								<span>Ghi nhớ đăng nhập trên thiết bị này</span>
							</label>

							{error ? (
								<div className="login-error" role="alert">
									<IconWarning size={16} />
									<span>{error}</span>
								</div>
							) : null}

							<button
								type="submit"
								className="btn btn-primary btn-block login-submit"
								disabled={submitting || checking}
							>
								{submitting || checking
									? "Đang kiểm tra..."
									: "Vào trang quản trị"}
							</button>
						</form>

						<Link to="/" className="login-back">
							← Về quầy thu ngân
						</Link>
					</section>
				</div>
			</div>
		</div>
	);
}

export default function AdminPage({ view = "overview" }) {
	const navigate = useNavigate();
	const [authed, setAuthed] = useState(() => Boolean(getAdminToken()));
	const [checkingAuth, setCheckingAuth] = useState(() =>
		Boolean(getAdminToken()),
	);
	const [role, setRole] = useState("");
	const [currentUser, setCurrentUser] = useState(null);

	const [settings, setSettings] = useState(null);
	const [publicShop, setPublicShop] = useState(null);
	const [catalogCategories, setCatalogCategories] = useState([]);
	const [catalogCategoriesLoading, setCatalogCategoriesLoading] =
		useState(false);
	const [form, setForm] = useState(EMPTY_FORM);
	const [stats, setStats] = useState(null);
	const [month, setMonth] = useState("");
	const [months, setMonths] = useState([]);
	const [loading, setLoading] = useState(true);
	const [statsLoading, setStatsLoading] = useState(false);
	const [refreshing, setRefreshing] = useState(false);
	const [saving, setSaving] = useState(false);
	const [exporting, setExporting] = useState(false);
	const [testingKv, setTestingKv] = useState(false);
	const [syncing, setSyncing] = useState(false);
	const [lastUpdated, setLastUpdated] = useState(null);
	const [countdown, setCountdown] = useState(15);
	const [refreshTick, setRefreshTick] = useState(0);
	const [expandedId, setExpandedId] = useState("");
	const [kvMessage, setKvMessage] = useState(null);
	const [branches, setBranches] = useState([]);
	const [branchesLoading, setBranchesLoading] = useState(false);
	const [branchesError, setBranchesError] = useState("");
	const [toast, setToast] = useState(null);
	const [printInvoice, setPrintInvoice] = useState(null);
	const [eodPrintReport, setEodPrintReport] = useState(null);
	const [printNonce, setPrintNonce] = useState(0);
	const [printerOpen, setPrinterOpen] = useState(false);
	const [nativePrinter] = useState(() => isNativePrinterAvailable());
	const [deletingId, setDeletingId] = useState("");
	const [restoringId, setRestoringId] = useState("");
	const [purgingId, setPurgingId] = useState("");
	const [pushingId, setPushingId] = useState("");

	const closeToast = useCallback(() => setToast(null), []);

	const handlePaymentUpdated = useCallback(updatedInvoice => {
		if (!updatedInvoice) return;
		setStats(previous => {
			if (!previous) return previous;
			const replace = list =>
				Array.isArray(list)
					? list.map(invoice =>
							String(invoice.id) === String(updatedInvoice.id)
								? updatedInvoice
								: invoice,
						)
					: list;
			return {
				...previous,
				invoices: replace(previous.invoices),
				deletedInvoices: replace(previous.deletedInvoices),
			};
		});
	}, []);

	const permissions = useMemo(
		() => currentUser?.permissions || {},
		[currentUser],
	);
	const isAdminRole = currentUser?.role === "admin";
	const can = useCallback(
		key => isAdminRole || permissions[key] === true,
		[isAdminRole, permissions],
	);
	const canOverview = can("overview.view");
	const canInvoicesView = can("invoices.view");
	const canInvoicesDelete = can("invoices.delete");
	const canInvoicesEditPayment = can("invoices.edit_payment");
	const canInvoicesPush = can("invoices.push");
	const canInvoicesRestore = can("invoices.restore");
	const canInventoryView = can("inventory.view");
	const canInventoryEdit = can("inventory.edit");
	const canCustomerDisplay = can("customer_display.manage");
	const canSettingsAdmin = can("settings.manage");
	const canSettingsOperations = can("settings.operations");
	const canSettings = canSettingsAdmin || canSettingsOperations;
	const canTemplates = can("templates.manage");
	const canPrinter = can("printer.manage");
	const canUsers = can("users.manage");
	const canPermissions = can("permissions.manage");
	const anyAdminAccess =
		isAdminRole ||
		canOverview ||
		canInvoicesView ||
		canInvoicesDelete ||
		canInvoicesEditPayment ||
		canInvoicesPush ||
		canInvoicesRestore ||
		canInventoryView ||
		canInventoryEdit ||
		canCustomerDisplay ||
		canSettings ||
		canTemplates ||
		canPrinter ||
		canUsers ||
		canPermissions;
	const fallbackAdminPath = canOverview
		? "/admin"
		: canInvoicesView
			? "/admin/invoices"
			: canInventoryView || canInventoryEdit
				? "/admin/inventory"
				: canCustomerDisplay
					? "/admin/customer-display"
					: canUsers
						? "/admin/users"
						: canPermissions
							? "/admin/permissions"
							: canSettings
								? "/admin/settings"
								: canTemplates
									? "/admin/templates"
									: "/admin/end-of-day";
	const templateBackPath = canInvoicesView
		? "/admin/invoices"
		: canOverview
			? "/admin"
			: canSettings
				? "/admin/settings"
				: "/admin/end-of-day";

	const expireSession = useCallback(message => {
		clearAdminToken();
		setAuthed(false);
		setRole("");
		setCurrentUser(null);
		setSettings(null);
		setStats(null);
		setPrintInvoice(null);
		setEodPrintReport(null);
		if (message) {
			setToast({ type: "error", title: "Phiên đăng nhập hết hạn", message });
		}
	}, []);

	useEffect(() => {
		let mounted = true;
		if (!getAdminToken()) {
			setCheckingAuth(false);
			setAuthed(false);
			setCurrentUser(null);
			return () => {
				mounted = false;
			};
		}
		api
			.me()
			.then(result => {
				if (mounted) {
					setAuthed(true);
					setRole(result?.role || "admin");
					setCurrentUser(
						result?.user || {
							id: result?.id,
							username: result?.username || "",
							displayName: result?.displayName || "",
							role: result?.role || "admin",
							roleLabel: result?.roleLabel || "",
							permissions: result?.permissions || {},
						},
					);
				}
			})
			.catch(() => {
				if (!mounted) return;
				clearAdminToken();
				setAuthed(false);
				setRole("");
				setCurrentUser(null);
			})
			.finally(() => {
				if (mounted) setCheckingAuth(false);
			});
		return () => {
			mounted = false;
		};
	}, []);

	// Danh mục KiotViet để cấu hình % cộng thêm theo từng danh mục (chỉ quyền đầy đủ).
	useEffect(() => {
		if (!authed || !canSettingsAdmin) return undefined;
		let cancelled = false;
		setCatalogCategoriesLoading(true);
		api
			.getCatalog()
			.then(result => {
				if (cancelled) return;
				setCatalogCategories(
					Array.isArray(result?.categories) ? result.categories : [],
				);
			})
			.catch(() => {})
			.finally(() => {
				if (!cancelled) setCatalogCategoriesLoading(false);
			});
		return () => {
			cancelled = true;
		};
	}, [authed, canSettingsAdmin]);

	const flatCategories = useMemo(
		() => flattenCategoryTree(catalogCategories),
		[catalogCategories],
	);

	// Báo cáo cuối ngày công khai (không cần đăng nhập): chỉ cần tên quán/chi nhánh
	// từ cấu hình công khai để hiển thị tiêu đề trang, không gọi API quản trị.
	useEffect(() => {
		if (checkingAuth || authed || view !== "end-of-day") return undefined;
		let cancelled = false;
		api
			.getConfig()
			.then(config => {
				if (cancelled) return;
				setPublicShop({
					shopName: config?.shopName || "",
					branchName: config?.kiotviet?.branchName || "",
				});
			})
			.catch(() => {});
		return () => {
			cancelled = true;
		};
	}, [authed, checkingAuth, view]);

	useEffect(() => {
		if (!authed || !canSettingsAdmin) return undefined;
		let cancelled = false;
		setBranchesLoading(true);
		setBranchesError("");

		api
			.getKiotVietBranches()
			.then(result => {
				if (cancelled) return;
				setBranches(Array.isArray(result.branches) ? result.branches : []);
			})
			.catch(error => {
				if (cancelled || error.status === 401) return;
				setBranches([]);
				setBranchesError(error.message);
			})
			.finally(() => {
				if (!cancelled) setBranchesLoading(false);
			});

		return () => {
			cancelled = true;
		};
	}, [authed, canSettingsAdmin]);

	const reloadBranches = useCallback(async () => {
		setBranchesLoading(true);
		setBranchesError("");
		try {
			const result = await api.getKiotVietBranches();
			const list = Array.isArray(result.branches) ? result.branches : [];
			setBranches(list);
			setToast({
				type: "success",
				title: "Đã tải chi nhánh",
				message: `${list.length} chi nhánh từ ${result.apiLabel || "KiotViet FNB"}.`,
			});
			return list;
		} catch (error) {
			if (error.status === 401) {
				expireSession(error.message);
			} else {
				setBranchesError(error.message);
				setToast({
					type: "error",
					title: "Không tải được chi nhánh",
					message: error.message,
				});
			}
			return [];
		} finally {
			setBranchesLoading(false);
		}
	}, [expireSession]);

	const handleLogin = useCallback(async credentials => {
		const password =
			typeof credentials === "string"
				? credentials
				: credentials?.password || "";
		const username =
			typeof credentials === "string" ? "" : credentials?.username || "";
		const remember =
			typeof credentials === "string" ? false : credentials?.remember !== false;
		const result = await api.login(password, username, remember);
		setAdminToken(result.token, remember);
		setRole(result.role || result.user?.role || "admin");
		setCurrentUser(
			result.user || {
				username: result.username || username,
				displayName: result.displayName || result.roleLabel || "",
				role: result.role,
				roleLabel: result.roleLabel,
				permissions: result.permissions || {},
			},
		);
		setAuthed(true);
		setCheckingAuth(false);
		setLoading(true);
	}, []);

	const handleLogout = useCallback(async () => {
		try {
			await api.logout();
		} catch (_error) {
			/* token may already be invalid */
		}
		clearAdminToken();
		setAuthed(false);
		setRole("");
		setCurrentUser(null);
		setSettings(null);
		setStats(null);
		setForm(EMPTY_FORM);
		setMonth("");
		setExpandedId("");
		setPurgingId("");
		setPrintInvoice(null);
		setEodPrintReport(null);
		setToast({
			type: "info",
			title: "Đã đăng xuất",
			message: "Phiên quản trị đã được đóng an toàn.",
		});
	}, []);

	useEffect(() => {
		if (!authed || !anyAdminAccess) {
			setLoading(false);
			return undefined;
		}
		let cancelled = false;
		setLoading(true);

		(async () => {
			try {
				const [settingsData, monthsData] = await Promise.all([
					api.getSettings(),
					canOverview || canInvoicesView
						? api.getMonths()
						: Promise.resolve({ months: [], current: monthKeyNow() }),
				]);
				if (cancelled) return;
				setSettings(settingsData);
				setForm(settingsToForm(settingsData));
				const options = monthOptionsFrom(monthsData.months, monthsData.current);
				setMonths(options);
				setMonth(previous => previous || monthsData.current || monthKeyNow());
				setLoading(false);
			} catch (error) {
				if (cancelled) return;
				setLoading(false);
				if (error.status === 401) expireSession(error.message);
				else
					setToast({
						type: "error",
						title: "Không tải được cấu hình",
						message: error.message,
					});
			}
		})();

		return () => {
			cancelled = true;
		};
	}, [
		authed,
		anyAdminAccess,
		canOverview,
		canInvoicesView,
		expireSession,
	]);

	useEffect(() => {
		if (!authed || !(canOverview || canInvoicesView) || !month)
			return undefined;
		let cancelled = false;
		const controller = new AbortController();

		const fetchStats = async silent => {
			if (!silent) setStatsLoading(true);
			setRefreshing(true);
			try {
				const data = await api.getStats(month, controller.signal);
				if (cancelled) return;
				setStats(data);
				setLastUpdated(new Date());
				setCountdown(15);
				setMonths(previous =>
					monthOptionsFrom(
						[
							...previous.map(item => ({ key: item.key, label: item.label })),
							...(data.availableMonths || []).map(key => ({
								key,
								label: monthLabel(key),
							})),
						],
						data.month,
					),
				);
			} catch (error) {
				if (cancelled || error.name === "AbortError") return;
				if (error.status === 401) expireSession(error.message);
				else if (!silent) {
					setToast({
						type: "error",
						title: "Không tải được số liệu",
						message: error.message,
					});
				}
			} finally {
				if (!cancelled) {
					setStatsLoading(false);
					setRefreshing(false);
				}
			}
		};

		fetchStats(false);
		const refreshTimer = setInterval(() => {
			if (document.visibilityState === "visible") fetchStats(true);
		}, 15000);
		const tickTimer = setInterval(() => {
			setCountdown(value => (value > 1 ? value - 1 : 15));
		}, 1000);

		return () => {
			cancelled = true;
			controller.abort();
			clearInterval(refreshTimer);
			clearInterval(tickTimer);
		};
	}, [
		authed,
		month,
		refreshTick,
		expireSession,
		canOverview,
		canInvoicesView,
	]);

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
								canPrinter
									? "Bấm nút “Máy in” trên thanh tiêu đề để chọn máy in Bluetooth hoặc USB trước khi in."
									: "Chưa cấu hình máy in K80. Nhờ quản trị viên mở Cài đặt máy in trước khi in.",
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
					/* browser may block printing */
				}
			},
			isNativePlatform() ? 30 : 120,
		);
		return () => {
			cancelled = true;
			clearTimeout(timer);
		};
	}, [printNonce]);

	const markupNumber = Number(form.markupPercent);
	const previewBase = 100000;
	const previewCustomer = Number.isFinite(markupNumber)
		? Math.round(
				previewBase * (1 + Math.min(200, Math.max(0, markupNumber)) / 100),
			)
		: previewBase;
	const previewPartner = Math.max(0, previewCustomer - previewBase);
	const categoryOverrideCount = Object.keys(form.markupByCategory || {}).filter(
		key => String(form.markupByCategory[key] ?? "").trim() !== "",
	).length;

	const dirty = useMemo(() => {
		if (!settings) return false;
		const baseline = settingsToForm(settings);
		return Object.keys(baseline).some(key => {
			if (key === "kiotviet") {
				return Object.keys(baseline.kiotviet).some(
					kvKey =>
						String(baseline.kiotviet[kvKey]) !== String(form.kiotviet[kvKey]),
				);
			}
			if (key === "markupByCategory") {
				return (
					markupMapSignature(baseline.markupByCategory) !==
					markupMapSignature(form.markupByCategory)
				);
			}
			return String(baseline[key]) !== String(form[key]);
		});
	}, [settings, form]);

	const updateField = (field, value) => {
		setForm(previous => ({ ...previous, [field]: value }));
	};

	const shopDirty = useMemo(() => {
		if (!settings) return false;
		return ["shopName", "shopAddress", "shopPhone"].some(
			field =>
				String(settings[field] || "").trim() !==
				String(form[field] || "").trim(),
		);
	}, [settings, form]);

	const handleSaveShopInfo = async event => {
		event?.preventDefault?.();
		if (saving) return;
		setSaving(true);
		try {
			const result = await api.saveSettings({
				shopName: String(form.shopName || "").trim(),
				shopAddress: String(form.shopAddress || "").trim(),
				shopPhone: String(form.shopPhone || "").trim(),
			});
			const nextSettings = result.settings || {};
			setSettings(previous => ({ ...(previous || {}), ...nextSettings }));
			setForm(previous => ({
				...previous,
				shopName: nextSettings.shopName ?? String(previous.shopName || "").trim(),
				shopAddress:
					nextSettings.shopAddress ?? String(previous.shopAddress || "").trim(),
				shopPhone: nextSettings.shopPhone ?? String(previous.shopPhone || "").trim(),
			}));
			setToast({
				type: "success",
				title: "Đã lưu thông tin quán",
				message: "Tên quán, địa chỉ in bill và hotline đã được cập nhật.",
			});
		} catch (error) {
			if (error.status === 401) expireSession(error.message);
			else
				setToast({
					type: "error",
					title: "Lưu thất bại",
					message: error.message,
				});
		} finally {
			setSaving(false);
		}
	};

	const updateCategoryMarkup = (categoryId, value) => {
		setForm(previous => {
			const next = { ...(previous.markupByCategory || {}) };
			const key = String(categoryId);
			if (String(value ?? "").trim() === "") delete next[key];
			else next[key] = value;
			return { ...previous, markupByCategory: next };
		});
	};

	const updateKv = (field, value) => {
		setForm(previous => ({
			...previous,
			kiotviet: { ...previous.kiotviet, [field]: value },
		}));
	};

	const handleSave = async event => {
		event?.preventDefault?.();
		if (String(form.markupPercent).trim() === "") {
			setToast({
				type: "error",
				title: "Thiếu tỷ lệ",
				message: "Nhập tỷ lệ cộng thêm từ 0 đến 200%.",
			});
			return;
		}
		const markup = Number(form.markupPercent);
		if (!Number.isFinite(markup) || markup < 0 || markup > 200) {
			setToast({
				type: "error",
				title: "Tỷ lệ không hợp lệ",
				message: "Nhập tỷ lệ từ 0 đến 200%.",
			});
			return;
		}
		const nextManagerPassword = String(form.managerPassword || "").trim();
		if (nextManagerPassword && nextManagerPassword.length < 6) {
			setToast({
				type: "error",
				title: "Mật khẩu quản lý quá ngắn",
				message:
					"Mật khẩu quản lý cần tối thiểu 6 ký tự (hoặc để trống nếu không đổi).",
			});
			return;
		}
		const categoryMarkupPayload = {};
		for (const [categoryId, rawValue] of Object.entries(
			form.markupByCategory || {},
		)) {
			const text = String(rawValue ?? "").trim();
			if (!text) continue;
			const value = Number(text);
			if (!Number.isFinite(value) || value < 0 || value > 200) {
				setToast({
					type: "error",
					title: "Tỷ lệ danh mục không hợp lệ",
					message:
						"Tỷ lệ cộng thêm của từng danh mục phải nằm trong khoảng 0 - 200% (để trống nếu dùng tỷ lệ chung).",
				});
				return;
			}
			categoryMarkupPayload[String(categoryId)] = Math.round(value * 100) / 100;
		}

		setSaving(true);
		try {
			const payload = {
				markupPercent: markup,
				markupByCategory: categoryMarkupPayload,
				scaleDiscount: Boolean(form.scaleDiscount),
				shopName: form.shopName,
				shopAddress: form.shopAddress,
				shopPhone: form.shopPhone,
				demoMode: Boolean(form.demoMode),
				...(nextManagerPassword
					? { managerPassword: nextManagerPassword }
					: {}),
				kiotviet: {
					retailer: form.kiotviet.retailer,
					clientId: form.kiotviet.clientId,
					clientSecret: form.kiotviet.clientSecret,
					branchId:
						form.kiotviet.branchId === ""
							? null
							: Number(form.kiotviet.branchId),
					branchName: form.kiotviet.branchName,
					soldById:
						form.kiotviet.soldById === ""
							? null
							: Number(form.kiotviet.soldById),
				},
			};
			const result = await api.saveSettings(payload);
			if (result.token) setAdminToken(result.token);
			setSettings(result.settings);
			setForm(settingsToForm(result.settings));
			const categoryOverrideCount = Object.keys(
				result.settings?.markupByCategory || {},
			).length;
			setToast({
				type: "success",
				title: "Đã lưu cấu hình",
				message: nextManagerPassword
					? `Đã đổi mật khẩu quản lý trong MySQL · quầy thu ngân áp dụng +${result.settings.markupPercent}% trong vài giây tới.`
					: categoryOverrideCount > 0
						? `Quầy thu ngân áp dụng +${result.settings.markupPercent}% chung và ${categoryOverrideCount} danh mục có tỷ lệ riêng trong vài giây tới.`
						: `Quầy thu ngân áp dụng +${result.settings.markupPercent}% trong vài giây tới.`,
			});
		} catch (error) {
			if (error.status === 401) expireSession(error.message);
			else
				setToast({
					type: "error",
					title: "Lưu thất bại",
					message: error.message,
				});
		} finally {
			setSaving(false);
		}
	};

	const handleExport = async () => {
		setExporting(true);
		try {
			const fileName = await api.downloadCsv(month);
			setToast({
				type: "success",
				title: "Đã xuất báo cáo",
				message:
					fileName ||
					"Tệp Excel (CSV) tháng đã tải xuống, gồm cả đơn đã hủy.",
			});
		} catch (error) {
			if (error.status === 401) expireSession(error.message);
			else
				setToast({
					type: "error",
					title: "Xuất báo cáo thất bại",
					message: error.message,
				});
		} finally {
			setExporting(false);
		}
	};

	const handleTestKiotViet = async () => {
		setTestingKv(true);
		setKvMessage(null);
		try {
			const result = await api.testKiotViet();
			const list = Array.isArray(result.branches) ? result.branches : [];
			if (list.length) {
				setBranches(list);
				setBranchesError("");
			}
			const branchLabel = result.branch?.branchName
				? `${result.branch.branchName} (ID ${result.branch.branchId})`
				: "chưa chọn chi nhánh";
			const detail = result.warning
				? result.warning
				: `Token FNB hợp lệ · ${result.categoryCount || 0} nhóm hàng · ${result.productCount || 0} sản phẩm · ${branchLabel}`;
			setKvMessage({
				type: result.warning ? "warning" : "success",
				text: detail,
			});
			setToast({
				type: result.warning ? "info" : "success",
				title: result.warning
					? "Kết nối một phần"
					: "Kết nối KiotViet FNB thành công",
				message: detail,
			});
		} catch (error) {
			setKvMessage({ type: "error", text: error.message });
			setToast({
				type: "error",
				title: "Không kết nối được KiotViet",
				message: error.message,
			});
		} finally {
			setTestingKv(false);
		}
	};

	const handleSync = async () => {
		setSyncing(true);
		try {
			const result = await api.syncKiotViet();
			const message = `Nguồn ${result.source} · ${result.categories} nhóm · ${result.products} món${
				result.error ? ` · ${result.error}` : ""
			}`;
			setKvMessage({
				type: result.error ? "warning" : "success",
				text: message,
			});
			setToast({
				type: result.error ? "info" : "success",
				title: "Đã đồng bộ danh mục",
				message,
			});
		} catch (error) {
			setKvMessage({ type: "error", text: error.message });
			setToast({
				type: "error",
				title: "Đồng bộ thất bại",
				message: error.message,
			});
		} finally {
			setSyncing(false);
		}
	};

	const reprint = useCallback(invoice => {
		setEodPrintReport(null);
		setPrintInvoice(invoice);
		setPrintNonce(value => value + 1);
	}, []);

	const handlePrintEod = useCallback(report => {
		if (!report) return;
		setPrintInvoice(null);
		setEodPrintReport(report);
		setPrintNonce(value => value + 1);
	}, []);

	const performDeleteInvoice = useCallback(
		async (invoice, reason = "") => {
			if (!invoice || deletingId) return false;
			setDeletingId(String(invoice.id));
			try {
				const result = await api.deleteInvoice(
					invoice.id,
					invoice.month || month,
					reason,
				);
				if (expandedId === invoice.id) setExpandedId("");
				setToast({
					type: "success",
					title: "Đã hủy hóa đơn",
					message: `${invoice.code} đã được hủy. Vẫn xem lại được trong mục Hóa đơn đã hủy.${
						result.kiotvietNote ? ` ${result.kiotvietNote}` : ""
					}`,
				});
				setRefreshTick(value => value + 1);
				return true;
			} catch (error) {
				if (error.status === 401) expireSession(error.message);
				else
					setToast({
						type: "error",
						title: "Xóa mềm thất bại",
						message: error.message,
					});
				return false;
			} finally {
				setDeletingId("");
			}
		},
		[deletingId, expandedId, expireSession, month],
	);

	const requestDeleteInvoice = useCallback(
		invoice => {
			if (!invoice || deletingId) return;
			const isKiotViet = invoice.source === "kiotviet";
			const message = [
				`Hủy hóa đơn ${invoice.code}?`,
				invoice.promoCode && Number(invoice.promoDiscount) > 0
					? `Lượt dùng mã ${invoice.promoCode} sẽ được hoàn lại.`
					: "",
			]
				.filter(Boolean)
				.join("\n\n");
			if (!window.confirm(message)) return;
			performDeleteInvoice(invoice);
		},
		[deletingId, performDeleteInvoice],
	);

	const performDeleteMany = useCallback(
		async (list, reason = "") => {
			if (!list.length || deletingId) return 0;
			setDeletingId("bulk");
			let done = 0;
			let lastError = null;
			try {
				for (const invoice of list) {
					try {
						await api.deleteInvoice(invoice.id, invoice.month || month, reason);
						done += 1;
					} catch (error) {
						if (error.status === 401) {
							expireSession(error.message);
							break;
						}
						lastError = error;
						break;
					}
				}
				if (done > 0) {
					setExpandedId("");
					const partial = done < list.length && lastError;
					setToast({
						type: "success",
						title: "Đã hủy hóa đơn",
						message: `${done}/${list.length} hóa đơn đã được ẩn khỏi báo cáo tháng và trừ doanh thu.${
							partial
								? ` ${list.length - done} hóa đơn lỗi: ${lastError.message}`
								: ""
						}`,
					});
					setRefreshTick(value => value + 1);
				} else if (lastError) {
					setToast({
						type: "error",
						title: "Hủy hóa đơn thất bại",
						message: lastError.message,
					});
				}
				return done;
			} finally {
				setDeletingId("");
			}
		},
		[deletingId, expireSession, month],
	);

	const handlePurgeInvoice = useCallback(
		async invoice => {
			if (!invoice || purgingId || !isAdminRole) return;
			const confirmed = window.confirm(
				[
					`Xóa vĩnh viễn hóa đơn ${invoice.code}?`,
					`Khách trả ${formatVnd(invoice.customerTotal)} · hủy lúc ${formatDateTime(invoice.deletedAt)}`,
					"Hóa đơn đã hủy sẽ bị xóa hoàn toàn khỏi cơ sở dữ liệu và KHÔNG thể khôi phục. Số liệu doanh thu đang tính không thay đổi.",
					invoice.source === "kiotviet"
						? "Hóa đơn đã có trên KiotViet FNB — thao tác này không hủy đơn bên KiotViet, hãy hủy thủ công nếu cần."
						: "",
				]
					.filter(Boolean)
					.join("\n\n"),
			);
			if (!confirmed) return;
			setPurgingId(String(invoice.id));
			try {
				await api.purgeInvoice(invoice.id, invoice.month || month);
				setToast({
					type: "success",
					title: "Đã xóa vĩnh viễn hóa đơn",
					message: `${invoice.code} đã được xóa khỏi hệ thống.`,
				});
				setRefreshTick(value => value + 1);
			} catch (error) {
				if (error.status === 401) expireSession(error.message);
				else
					setToast({
						type: "error",
						title: "Xóa vĩnh viễn thất bại",
						message: error.message,
					});
			} finally {
				setPurgingId("");
			}
		},
		[expireSession, isAdminRole, month, purgingId],
	);

	const handleRestoreInvoice = useCallback(
		async invoice => {
			if (!invoice || restoringId) return;
			const confirmed = window.confirm(
				[
					`Khôi phục hóa đơn ${invoice.code}?`,
					`Khách trả ${formatVnd(invoice.customerTotal)} · ${formatDateTime(invoice.createdAt)}`,
					"Hóa đơn sẽ trở lại danh sách và được tính vào doanh thu, báo cáo tháng.",
				].join("\n\n"),
			);
			if (!confirmed) return;
			setRestoringId(String(invoice.id));
			try {
				await api.restoreInvoice(invoice.id, invoice.month || month);
				setToast({
					type: "success",
					title: "Đã khôi phục hóa đơn",
					message: `${invoice.code} đã trở lại báo cáo doanh thu.`,
				});
				setRefreshTick(value => value + 1);
			} catch (error) {
				if (error.status === 401) expireSession(error.message);
				else
					setToast({
						type: "error",
						title: "Khôi phục thất bại",
						message: error.message,
					});
			} finally {
				setRestoringId("");
			}
		},
		[expireSession, month, restoringId],
	);

	const handlePushKiotViet = useCallback(
		async invoice => {
			if (!invoice || pushingId) return;
			const sync = kiotvietSyncInfo(invoice);
			if (!sync.canPush) return;
			const confirmed = window.confirm(
				[
					`Đẩy hóa đơn ${invoice.code} lên KiotViet FNB ngay bây giờ?`,
					`Khách trả ${formatVnd(invoice.customerTotal)} · ${formatDateTime(invoice.createdAt)}`,
					sync.key === "pending"
						? `Hóa đơn đang chờ lịch tự động${sync.dueLabel ? ` lúc ${sync.dueLabel}` : ""}; đẩy thủ công sẽ tạo đơn KiotViet sớm hơn.`
						: "Hóa đơn sẽ được tạo trên KiotViet FNB (phiếu tạm) và không tự hủy nếu sau này xóa mềm.",
				].join("\n\n"),
			);
			if (!confirmed) return;
			setPushingId(String(invoice.id));
			try {
				const result = await api.pushInvoiceKiotViet(
					invoice.id,
					invoice.month || month,
				);
				setRefreshTick(value => value + 1);
				setToast({
					type: "success",
					title: "Đã đẩy lên KiotViet",
					message:
						result.message || `${invoice.code} đã được đồng bộ KiotViet FNB.`,
				});
			} catch (error) {
				if (error.status === 401) expireSession(error.message);
				else {
					setRefreshTick(value => value + 1);
					setToast({
						type: "error",
						title: "Đẩy KiotViet thất bại",
						message: error.message,
					});
				}
			} finally {
				setPushingId("");
			}
		},
		[expireSession, month, pushingId],
	);

	if (checkingAuth) {
		return (
			<div className="auth-shell auth-loading">
				<div className="auth-loading-inner">
					<span className="spinner" />
					<p>Đang xác thực phiên quản trị...</p>
				</div>
			</div>
		);
	}

	// Báo cáo cuối ngày mở công khai cho nhân viên in đối chiếu két, không bắt đăng nhập.
	// Tài khoản không có quyền quản trị nào cũng xem báo cáo công khai.
	if (view === "end-of-day" && (!authed || !anyAdminAccess)) {
		const shopInfo = publicShop || { shopName: "", branchName: "" };
		return (
			<>
				<div className="app-shell admin-shell public-eod-shell">
					<header className="admin-header public-eod-header">
						<div className="admin-brand">
							<div className="brand-mark brand-mark-sm brand-mark-logo">
								<img src="/logo-bm.png" alt="Bảo Minh" />
							</div>
							<div>
								<strong>{shopInfo.shopName || "BẢO MINH LEGACY"}</strong>
								<span>Báo cáo cuối ngày · dùng để đối chiếu két</span>
							</div>
						</div>
						<div className="admin-header-actions">
							<span className="public-eod-pill">
								Không cần đăng nhập · Nhân viên
							</span>
							<Link to="/" className="btn btn-ghost btn-sm">
								<IconStore size={17} />
								Quầy thu ngân
							</Link>
							<Link to="/admin" className="btn btn-ghost btn-sm">
								<IconLock size={17} />
								Đăng nhập
							</Link>
						</div>
					</header>
					<main className="admin-container admin-eod-container">
						<AdminEndOfDayReport
							shop={shopInfo}
							onToast={setToast}
							onAuthError={expireSession}
							onPrint={handlePrintEod}
						/>
					</main>
					<Toast toast={toast} onClose={closeToast} />
				</div>

				{eodPrintReport ? (
					<EndOfDayPrint report={eodPrintReport} shop={shopInfo} />
				) : null}
			</>
		);
	}

	if (!authed) {
		return (
			<>
				<LoginScreen onLogin={handleLogin} checking={checkingAuth} />
				<Toast toast={toast} onClose={closeToast} />
			</>
		);
	}

	if (!anyAdminAccess) {
		// Tài khoản chưa được cấp quyền quản trị nào: làm việc tại quầy thu ngân (/).
		return <Navigate to="/" replace />;
	}

	if (loading || !settings) {
		return (
			<>
				<div className="app-shell admin-shell">
					<div className="admin-loading">
						<span className="spinner spinner-blue" />
						<p>Đang tải trung tâm quản trị...</p>
					</div>
				</div>
				<Toast toast={toast} onClose={closeToast} />
			</>
		);
	}

	const viewAllowed =
		view === "end-of-day"
			? true
			: view === "overview"
				? canOverview
				: view === "invoices"
					? canInvoicesView
					: view === "inventory"
						? canInventoryView || canInventoryEdit
						: view === "customer-display"
							? canCustomerDisplay
							: view === "users"
								? canUsers
								: view === "permissions"
									? canPermissions
									: view === "settings"
										? canSettings
										: view === "templates"
											? canTemplates
											: false;
	if (!viewAllowed) {
		return <Navigate to={fallbackAdminPath} replace />;
	}

	const summary = (stats && stats.stats) || {
		orders: 0,
		baseRevenue: 0,
		customerRevenue: 0,
		partnerShare: 0,
		averageTicket: 0,
		averageMarkup: 0,
		items: 0,
		syncedOrders: 0,
		pendingOrders: 0,
	};
	const invoices = (stats && stats.invoices) || [];
	const deletedInvoices = (stats && stats.deletedInvoices) || [];
	const monthSelectOptions = months.length
		? months
		: monthOptionsFrom([], month || monthKeyNow());
	const kvStatus = settings.kiotviet || {};
	const selectedBranch =
		branches.find(
			branch => String(branch.id) === String(form.kiotviet.branchId),
		) || null;
	const isKvReady = Boolean(kvStatus.configured) && !settings.demoMode;

	return (
		<>
			<div className="app-shell admin-shell">
				<header className="admin-header">
					<div className="admin-brand">
						<div className="brand-mark brand-mark-sm brand-mark-logo">
							<img src="/logo-bm.png" alt="Bảo Minh" />
						</div>
						<div>
							<strong>{settings.shopName || "BẢO MINH LEGACY"}</strong>
							<span>Trung tâm quản trị &amp; giám sát</span>
						</div>
					</div>

					<nav className="admin-view-tabs" aria-label="Khu vực quản trị">
						{canOverview ? (
							<Link
								to="/admin"
								className={view === "overview" ? "is-active" : ""}
							>
								<IconTrend size={16} />
								Tổng quan
							</Link>
						) : null}
						{canInvoicesView ? (
							<Link
								to="/admin/invoices"
								className={view === "invoices" ? "is-active" : ""}
							>
								<IconReceipt size={16} />
								Hóa đơn
							</Link>
						) : null}
						{canInventoryView || canInventoryEdit ? (
							<Link
								to="/admin/inventory"
								className={view === "inventory" ? "is-active" : ""}
							>
								<IconBox size={16} />
								Tồn kho
							</Link>
						) : null}
						{canCustomerDisplay ? (
							<Link
								to="/admin/customer-display"
								className={view === "customer-display" ? "is-active" : ""}
							>
								<IconDisplay size={16} />
								Màn hình khách
							</Link>
						) : null}
						{canUsers ? (
							<Link
								to="/admin/users"
								className={view === "users" ? "is-active" : ""}
							>
								<IconUsers size={16} />
								Người dùng
							</Link>
						) : null}
						{canPermissions ? (
							<Link
								to="/admin/permissions"
								className={view === "permissions" ? "is-active" : ""}
							>
								<IconLock size={16} />
								Phân quyền
							</Link>
						) : null}
						<Link
							to="/admin/end-of-day"
							className={view === "end-of-day" ? "is-active" : ""}
						>
							<IconCalendar size={16} />
							Báo cáo cuối ngày
						</Link>
					</nav>

					<div className="admin-header-actions">
						<span
							className={`role-pill ${role === "manager" ? "is-manager" : "is-admin"}`}
							title={`Tài khoản: ${currentUser?.username ? `@${currentUser.username} · ` : ""}${
								role === "manager"
									? "Quản lý"
									: role === "admin"
										? "Quản trị viên"
										: "Nhân viên ca"
							}`}
						>
							<IconUsers size={14} />
							{currentUser?.displayName ||
								(role === "manager" ? "Quản lý" : "Quản trị viên")}
						</span>
						<div
							className="live-pill"
							title="Dữ liệu tự động làm mới mỗi 15 giây"
						>
							<span className="live-dot" />
							<span className="live-text">
								{refreshing ? "Đang cập nhật..." : `Cập nhật sau ${countdown}s`}
							</span>
						</div>
						<Link to="/" className="btn btn-ghost btn-sm">
							<IconStore size={17} />
							Quầy thu ngân
						</Link>
						{canPrinter && nativePrinter ? (
							<button
								type="button"
								className="btn btn-ghost btn-sm"
								onClick={() => setPrinterOpen(true)}
								title="Cài đặt máy in nhiệt K80"
							>
								<IconPrint size={17} />
								Máy in
							</button>
						) : null}
						{canTemplates ? (
							<Link
								to="/admin/templates"
								className={`btn btn-ghost btn-sm ${view === "templates" ? "is-active" : ""}`}
								title="Chỉnh sửa mẫu in 3 liên K80"
							>
								<IconReceipt size={17} />
								Mẫu in
							</Link>
						) : null}
						<button
							type="button"
							className="btn btn-ghost btn-sm"
							onClick={handleLogout}
						>
							<IconLogout size={17} />
							Đăng xuất
						</button>
					</div>
				</header>

				<main
					className={
						view === "invoices"
							? "admin-container admin-invoices-container"
							: view === "inventory"
								? "admin-container admin-inventory-container"
								: view === "end-of-day"
									? "admin-container admin-eod-container"
									: view === "users"
										? "admin-container admin-users-container"
										: view === "permissions"
											? "admin-container admin-permissions-container"
											: view === "settings"
												? "admin-container admin-settings-container"
												: view === "templates"
													? "admin-container admin-templates-container"
													: "admin-container"
					}
				>
					{view === "templates" && canTemplates ? (
						<ReceiptTemplateEditor
							open
							page
							template={settings.receipt}
							shop={settings}
							onClose={() => navigate(templateBackPath)}
							onSaved={nextSettings => setSettings(nextSettings)}
							onToast={setToast}
							onAuthError={expireSession}
						/>
					) : view === "users" && canUsers ? (
						<AdminUsers
							currentUser={currentUser}
							onToast={setToast}
							onAuthError={expireSession}
							onCurrentUserChange={setCurrentUser}
						/>
					) : view === "permissions" && canPermissions ? (
						<AdminPermissions
							currentUser={currentUser}
							onToast={setToast}
							onAuthError={expireSession}
						/>
					) : view === "invoices" ? (
						<AdminInvoiceManager
							invoices={invoices}
							deletedInvoices={deletedInvoices}
							month={month}
							monthOptions={monthSelectOptions}
							onMonthChange={key => {
								setStats(null);
								setMonth(key);
								setExpandedId("");
							}}
							statsLoading={statsLoading}
							refreshing={refreshing}
							lastUpdated={lastUpdated}
							onRefresh={() => setRefreshTick(value => value + 1)}
							exporting={exporting}
							onExport={handleExport}
							deletingId={deletingId}
							restoringId={restoringId}
							purgingId={purgingId}
							pushingId={pushingId}
							role={role}
							canManageTemplate={canTemplates}
							canDelete={canInvoicesDelete}
							canEditPayment={canInvoicesEditPayment}
							canPush={canInvoicesPush}
							canRestore={canInvoicesRestore}
							canPurge={isAdminRole}
							onToast={setToast}
							onAuthError={expireSession}
							onPaymentUpdated={handlePaymentUpdated}
							onDelete={canInvoicesDelete ? performDeleteInvoice : undefined}
							onDeleteMany={canInvoicesDelete ? performDeleteMany : undefined}
							onRestore={canInvoicesRestore ? handleRestoreInvoice : undefined}
							onPurge={isAdminRole ? handlePurgeInvoice : undefined}
							onPushKiotViet={
								canInvoicesPush ? handlePushKiotViet : undefined
							}
							onReprint={reprint}
							onOpenTemplate={() => navigate("/admin/templates")}
							shopName={settings.shopName || ""}
							branchName={
								selectedBranch?.branchName || kvStatus.branchName || ""
							}
						/>
					) : view === "inventory" ? (
						<AdminInventory
							canEdit={canInventoryEdit}
							onToast={setToast}
							onAuthError={expireSession}
						/>
					) : view === "customer-display" ? (
						<AdminCustomerDisplay
							onToast={setToast}
							onAuthError={expireSession}
						/>
					) : view === "end-of-day" ? (
						<AdminEndOfDayReport
							shop={settings}
							onToast={setToast}
							onAuthError={expireSession}
							onPrint={handlePrintEod}
						/>
					) : (
						<>
							<div className="admin-title-row">
								<div>
									<h1>
										{view === "settings"
											? "Thiết lập chung"
											: "Tổng quan kinh doanh"}
									</h1>
									{view === "settings" ? (
										<p>
											{canSettingsAdmin
												? "Cấu hình giá, thông tin quán, bàn/thẻ, khuyến mãi, ngân hàng VietQR, món hiển thị và mẫu in."
												: "Thông tin quán, bàn/thẻ, khuyến mãi, ngân hàng VietQR và món hiển thị."}
										</p>
									) : (
										<p>
											Dữ liệu tháng {month ? monthLabel(month) : "—"} · cập nhật
											lần cuối{" "}
											{lastUpdated
												? formatTime(lastUpdated.toISOString())
												: "—"}
										</p>
									)}
								</div>

								<div className="admin-controls">
									<div className="select-wrap">
										<IconCalendar size={17} />
										<select
											value={month}
											onChange={event => {
												setStats(null);
												setMonth(event.target.value);
												setExpandedId("");
											}}
											aria-label="Chọn tháng báo cáo"
										>
											{monthSelectOptions.map(item => (
												<option key={item.key} value={item.key}>
													{item.label}
												</option>
											))}
										</select>
									</div>

									<button
										type="button"
										className="btn btn-ghost btn-sm"
										onClick={() => setRefreshTick(value => value + 1)}
										disabled={refreshing}
									>
										<IconRefresh
											size={17}
											className={refreshing ? "spin" : ""}
										/>
										Làm mới
									</button>

									{canInvoicesView ? (
										<button
											type="button"
											className="btn btn-export btn-sm"
											onClick={handleExport}
											disabled={exporting}
											title="Xuất Excel (CSV) tháng đang chọn, gồm cả đơn đã hủy"
										>
											<IconDownload size={17} />
											{exporting ? "Đang xuất..." : "Xuất Excel (CSV)"}
										</button>
									) : null}
								</div>
							</div>

							<section className="kpi-grid" aria-label="Chỉ số kinh doanh">
								<article className="kpi-card kpi-blue">
									<div className="kpi-icon">
										<IconReceipt size={22} />
									</div>
									<div className="kpi-body">
										<span className="kpi-label">Tổng số đơn</span>
										<strong className="kpi-value">
											{formatNumber(summary.orders)}
										</strong>
										<span className="kpi-foot">
											{formatNumber(summary.items)} món · {summary.syncedOrders}{" "}
											đơn KiotViet
										</span>
									</div>
								</article>

								<article className="kpi-card kpi-indigo">
									<div className="kpi-icon">
										<IconStore size={22} />
									</div>
									<div className="kpi-body">
										<span className="kpi-label">Doanh thu gốc quán</span>
										<strong className="kpi-value">
											{formatVnd(summary.baseRevenue)}
										</strong>
										<span className="kpi-foot">
											Giá gốc sau chiết khấu · ghi nhận khi đồng bộ KiotViet
										</span>
									</div>
								</article>

								<article className="kpi-card kpi-green">
									<div className="kpi-icon">
										<IconWallet size={22} />
									</div>
									<div className="kpi-body">
										<span className="kpi-label">Tổng thu khách (Liên 1)</span>
										<strong className="kpi-value">
											{formatVnd(summary.customerRevenue)}
										</strong>
										<span className="kpi-foot">
											TB {formatVnd(summary.averageTicket)} / đơn
										</span>
									</div>
								</article>

								<article className="kpi-card kpi-amber">
									<div className="kpi-icon">
										<IconTrend size={22} />
									</div>
									<div className="kpi-body">
										<span className="kpi-label">Tiền chia đối tác</span>
										<strong className="kpi-value">
											{formatVnd(summary.partnerShare)}
										</strong>
										<span className="kpi-foot">
											Tỷ lệ thực tế +{summary.averageMarkup}%
										</span>
									</div>
								</article>
							</section>

							<div className={`admin-grid ${canSettings ? "" : "is-single"}`}>
								{canSettings ? (
									<div className="admin-side">
									{canSettingsAdmin ? (
										<>
									<section className="panel settings-panel">
										<div className="panel-head">
											<div>
												<h2>
													<IconSettings size={18} /> Cấu hình giá từ xa
												</h2>
												<p>Áp dụng tức thì cho mọi quầy thu ngân.</p>
											</div>
											<span
												className={`status-pill ${isKvReady ? "is-online" : "is-demo"}`}
											>
												{isKvReady ? "Live" : "Demo"}
											</span>
										</div>

										<form onSubmit={handleSave} className="settings-form">
											<div className="field">
												<label htmlFor="markup-input">
													Tỷ lệ cộng thêm (markup)
													<span className="field-hint">Tính trên giá gốc</span>
												</label>
												<div className="percent-input">
													<input
														id="markup-input"
														type="number"
														inputMode="decimal"
														min="0"
														max="200"
														step="0.5"
														value={form.markupPercent}
														onChange={event =>
															updateField("markupPercent", event.target.value)
														}
													/>
													<span>%</span>
												</div>
												<div className="preset-row">
													{[5, 10, 15, 20].map(preset => (
														<button
															key={preset}
															type="button"
															className={`preset-chip ${
																Number(form.markupPercent) === preset
																	? "is-active"
																	: ""
															}`}
															onClick={() =>
																updateField("markupPercent", String(preset))
															}
														>
															+{preset}%
														</button>
													))}
												</div>
												<p className="preview-line">
													Món 100.000đ → khách trả{" "}
													<strong>{formatVnd(previewCustomer)}</strong>
													<span className="preview-partner">
														+{formatVnd(previewPartner)} đối tác
													</span>
												</p>
											</div>

											<div className="category-markup">
												<div className="category-markup-head">
													<div>
														<span className="category-markup-title">
															Cộng thêm theo danh mục KiotViet
														</span>
														<p>
															Để trống = dùng tỷ lệ chung (
															{form.markupPercent || 0}%). Danh mục con ưu tiên
															hơn danh mục cha.
														</p>
													</div>
													{categoryOverrideCount > 0 ? (
														<button
															type="button"
															className="btn btn-ghost btn-sm category-markup-clear"
															onClick={() =>
																updateField("markupByCategory", {})
															}
															title="Bỏ tất cả tỷ lệ riêng, dùng tỷ lệ chung"
														>
															Xóa hết
														</button>
													) : null}
												</div>

												{catalogCategoriesLoading ? (
													<p className="category-markup-empty">
														Đang tải danh mục KiotViet...
													</p>
												) : flatCategories.length ? (
													<div
														className="category-markup-list"
														role="group"
														aria-label="Tỷ lệ cộng thêm theo danh mục KiotViet"
													>
														{flatCategories.map(category => {
															const categoryId = String(category.id);
															const currentValue =
																form.markupByCategory?.[categoryId] ?? "";
															const isOverride =
																String(currentValue).trim() !== "";
															return (
																<label
																	key={categoryId}
																	className={`category-markup-row depth-${Math.min(category.depth, 3)} ${isOverride ? "is-override" : ""}`}
																	htmlFor={`cat-markup-${categoryId}`}
																>
																	<span
																		className="category-markup-name"
																		title={`${category.name} · ID ${categoryId}`}
																	>
																		<span className="category-markup-branch">
																			{category.depth > 0 ? "↳" : "•"}
																		</span>
																		<span>
																			<strong>{category.name}</strong>
																			<small>
																				ID {categoryId}
																				{category.parentName
																					? ` · ${category.parentName}`
																					: ""}
																			</small>
																		</span>
																	</span>
																	<span className="category-markup-input">
																		<input
																			id={`cat-markup-${categoryId}`}
																			type="number"
																			inputMode="decimal"
																			min="0"
																			max="200"
																			step="0.5"
																			value={currentValue}
																			placeholder={`Chung ${form.markupPercent || 0}`}
																			onChange={event =>
																				updateCategoryMarkup(
																					categoryId,
																					event.target.value,
																				)
																			}
																			aria-label={`Tỷ lệ cộng thêm danh mục ${category.name}`}
																		/>
																		<em>%</em>
																	</span>
																</label>
															);
														})}
													</div>
												) : (
													<p className="category-markup-empty">
														Chưa có danh mục KiotViet để cấu hình (cần kết nối
														KiotViet hoặc đang ở chế độ demo).
													</p>
												)}

												<p className="category-markup-foot">
													{categoryOverrideCount > 0
														? `Đang áp dụng riêng cho ${categoryOverrideCount} danh mục; các món còn lại dùng +${form.markupPercent || 0}%.`
														: `Tất cả món đang dùng tỷ lệ chung +${form.markupPercent || 0}%.`}
												</p>
											</div>

											<div className="switch-row">
												<div>
													<span className="switch-title">
														Nhân chiết khấu theo % cộng
													</span>
													<p className="switch-desc">
														Bật: chiết khấu gốc được nhân cùng tỷ lệ. Tắt: giữ
														nguyên số tiền chiết khấu gốc.
													</p>
												</div>
												<button
													type="button"
													role="switch"
													aria-checked={form.scaleDiscount}
													className={`switch ${form.scaleDiscount ? "is-on" : ""}`}
													onClick={() =>
														updateField("scaleDiscount", !form.scaleDiscount)
													}
												>
													<span />
												</button>
											</div>

											<div className="settings-divider" />

											<details className="kv-details">
												<summary>
													<span>
														<IconLink size={16} /> Kết nối KiotViet
													</span>
													<span
														className={`kv-dot ${isKvReady ? "is-ready" : ""}`}
													>
														{isKvReady
															? "Đang hoạt động"
															: settings.demoMode
																? "Chế độ demo"
																: "Chưa cấu hình"}
													</span>
												</summary>

												<div className="kv-body">
													<div className="field">
														<label htmlFor="shop-name">Tên quán</label>
														<input
															id="shop-name"
															className="text-input"
															value={form.shopName}
															onChange={event =>
																updateField("shopName", event.target.value)
															}
														/>
													</div>
													<div className="field">
														<label htmlFor="shop-address">
															Địa chỉ in bill
														</label>
														<input
															id="shop-address"
															className="text-input"
															value={form.shopAddress}
															onChange={event =>
																updateField("shopAddress", event.target.value)
															}
														/>
													</div>
													<div className="field">
														<label htmlFor="shop-phone">Hotline</label>
														<input
															id="shop-phone"
															className="text-input"
															value={form.shopPhone}
															onChange={event =>
																updateField("shopPhone", event.target.value)
															}
														/>
													</div>

													<div className="field">
														<label htmlFor="kv-retailer">Retailer</label>
														<input
															id="kv-retailer"
															className="text-input"
															value={form.kiotviet.retailer}
															onChange={event =>
																updateKv("retailer", event.target.value)
															}
															placeholder="ten-retailer"
														/>
													</div>
													<div className="field">
														<label htmlFor="kv-client-id">Client ID</label>
														<input
															id="kv-client-id"
															className="text-input"
															value={form.kiotviet.clientId}
															onChange={event =>
																updateKv("clientId", event.target.value)
															}
															placeholder="Client ID từ KiotViet"
															autoComplete="off"
														/>
													</div>
													<div className="field">
														<label htmlFor="kv-client-secret">
															Client Secret
														</label>
														<input
															id="kv-client-secret"
															className="text-input"
															value={form.kiotviet.clientSecret}
															onChange={event =>
																updateKv("clientSecret", event.target.value)
															}
															placeholder="Client Secret"
															autoComplete="off"
														/>
													</div>

													<div className="field">
														<label htmlFor="kv-branch">
															Chi nhánh áp dụng
															<span className="field-hint">
																{branchesLoading
																	? "Đang tải..."
																	: branches.length
																		? `${branches.length} chi nhánh`
																		: "Chưa có dữ liệu"}
															</span>
														</label>
														<div className="branch-picker">
															<select
																id="kv-branch"
																className="text-input"
																value={form.kiotviet.branchId}
																onChange={event => {
																	const branchId = event.target.value;
																	const branch = branches.find(
																		item => String(item.id) === branchId,
																	);
																	updateKv("branchId", branchId);
																	updateKv(
																		"branchName",
																		branch ? branch.name : "",
																	);
																}}
																disabled={branchesLoading || !branches.length}
															>
																<option value="">
																	{branches.length
																		? "— Chọn chi nhánh —"
																		: branchesLoading
																			? "Đang tải chi nhánh..."
																			: "— Chưa tải được chi nhánh —"}
																</option>
																{branches.map(branch => (
																	<option key={branch.id} value={branch.id}>
																		{branch.name}
																	</option>
																))}
															</select>
															<button
																type="button"
																className="btn btn-ghost btn-sm branch-reload"
																onClick={reloadBranches}
																disabled={branchesLoading}
																title="Tải lại danh sách chi nhánh từ KiotViet FNB"
															>
																<IconRefresh
																	size={16}
																	className={branchesLoading ? "spin" : ""}
																/>
															</button>
														</div>
														<p className="field-hint">
															{branchesError
																? branchesError
																: selectedBranch
																	? `${selectedBranch.address || "Không có địa chỉ"} · ID ${selectedBranch.id}`
																	: "Bắt buộc chọn trước khi bán để ghi doanh thu đúng chi nhánh."}
														</p>
													</div>

													<div className="field">
														<label htmlFor="kv-seller">
															SoldBy ID{" "}
															<span className="field-hint">dự phòng</span>
														</label>
														<input
															id="kv-seller"
															className="text-input"
															value={form.kiotviet.soldById}
															onChange={event =>
																updateKv("soldById", event.target.value)
															}
															placeholder="Chưa hỗ trợ qua FNB Public API"
															inputMode="numeric"
														/>
													</div>

													<div className="switch-row switch-row-compact">
														<div>
															<span className="switch-title">Chế độ demo</span>
															<p className="switch-desc">
																Bật để dùng danh mục mẫu, không gọi API KiotViet
																khi thanh toán.
															</p>
														</div>
														<button
															type="button"
															role="switch"
															aria-checked={form.demoMode}
															className={`switch ${form.demoMode ? "is-on" : ""}`}
															onClick={() =>
																updateField("demoMode", !form.demoMode)
															}
														>
															<span />
														</button>
													</div>

													<div className="kv-actions">
														<button
															type="button"
															className="btn btn-ghost btn-sm"
															onClick={handleTestKiotViet}
															disabled={testingKv}
														>
															<IconLink size={16} />
															{testingKv
																? "Đang kiểm tra..."
																: "Kiểm tra kết nối"}
														</button>
														<button
															type="button"
															className="btn btn-ghost btn-sm"
															onClick={handleSync}
															disabled={syncing}
														>
															<IconRefresh
																size={16}
																className={syncing ? "spin" : ""}
															/>
															{syncing ? "Đang đồng bộ..." : "Đồng bộ danh mục"}
														</button>
													</div>

													{kvMessage ? (
														<div
															className={`kv-message kv-message-${kvMessage.type}`}
														>
															{kvMessage.type === "error" ? (
																<IconWarning size={15} />
															) : (
																<IconCheck size={15} />
															)}
															<span>{kvMessage.text}</span>
														</div>
													) : null}
												</div>
											</details>

											{/* <div className="field">
												<label htmlFor="manager-password">
													Mật khẩu quản lý (@manager)
													<span className="field-hint">
														Để trống nếu không đổi · tối thiểu 6 ký tự
													</span>
												</label>
												<input
													id="manager-password"
													type="password"
													className="text-input"
													autoComplete="new-password"
													value={form.managerPassword}
													onChange={event =>
														updateField("managerPassword", event.target.value)
													}
													placeholder="Không đổi"
												/>
												<p className="preview-line">
													Cập nhật mật khẩu cho tài khoản quản lý đang có trong
													mục <strong>Người dùng</strong> (lưu trong MySQL). Tạo
													nhân viên ca, đổi tên hiển thị hoặc cấp lại mật khẩu
													tại <strong>Người dùng</strong>.
												</p>
											</div> */}

											<div className="settings-actions">
												<button
													type="submit"
													className="btn btn-primary btn-block"
													disabled={saving || !dirty}
												>
													<IconCheck size={18} />
													{saving
														? "Đang lưu..."
														: dirty
															? "Lưu & áp dụng ngay"
															: "Đã áp dụng"}
												</button>
												<p className="settings-hint">
													Thu ngân tự động nhận cấu hình mới trong tối đa 12
													giây.
												</p>
											</div>
										</form>
									</section>

									<section className="panel connection-panel">
										<div className="panel-head compact">
											<div>
												<h2>Trạng thái kết nối</h2>
												<p>KiotViet FNB · Public API · OAuth 2.0</p>
											</div>
										</div>
										<dl className="connection-list">
											<div>
												<dt>Retailer</dt>
												<dd>{kvStatus.retailer || "—"}</dd>
											</div>
											<div>
												<dt>Chi nhánh</dt>
												<dd>
													{kvStatus.branchName ||
														(kvStatus.branchId
															? `ID ${kvStatus.branchId}`
															: "Chưa chọn")}
												</dd>
											</div>
											<div>
												<dt>Nhân viên bán</dt>
												<dd>Chưa hỗ trợ qua FNB Public API</dd>
											</div>
											<div>
												<dt>Chế độ</dt>
												<dd>
													{settings.demoMode
														? "Demo (không gửi đơn)"
														: "Live (tạo đơn FNB)"}
												</dd>
											</div>
										</dl>
									</section>
										</>
									) : (
										<section className="panel settings-panel shop-info-panel">
											<div className="panel-head">
												<div>
													<h2>
														<IconStore size={18} /> Thông tin quán
													</h2>
													<p>Hiển thị trên hóa đơn, phiếu in và đầu trang quản trị.</p>
												</div>
											</div>
											<form onSubmit={handleSaveShopInfo} className="settings-form">
												<div className="field">
													<label htmlFor="shop-info-name">Tên quán</label>
													<input
														id="shop-info-name"
														className="text-input"
														value={form.shopName}
														onChange={event =>
															updateField("shopName", event.target.value)
														}
													/>
												</div>
												<div className="field">
													<label htmlFor="shop-info-address">Địa chỉ in bill</label>
													<input
														id="shop-info-address"
														className="text-input"
														value={form.shopAddress}
														onChange={event =>
															updateField("shopAddress", event.target.value)
														}
													/>
												</div>
												<div className="field">
													<label htmlFor="shop-info-phone">Hotline</label>
													<input
														id="shop-info-phone"
														className="text-input"
														value={form.shopPhone}
														onChange={event =>
															updateField("shopPhone", event.target.value)
														}
													/>
												</div>
												<div className="settings-actions">
													<button
														type="submit"
														className="btn btn-primary btn-block"
														disabled={saving || !shopDirty}
													>
														<IconCheck size={18} />
														{saving
															? "Đang lưu..."
															: shopDirty
																? "Lưu thông tin quán"
																: "Đã lưu"}
													</button>
													<p className="settings-hint">
														Thay đổi được áp dụng ngay cho hóa đơn và phiếu in mới.
													</p>
												</div>
											</form>
										</section>
									)}
								</div>
								) : null}

								<section className="panel invoices-panel">
									<div className="panel-head">
										<div>
											<h2>
												<IconReceipt size={18} /> Hóa đơn trong tháng
											</h2>
											<p>
												{formatNumber(summary.orders)} đơn ·{" "}
												{formatNumber(summary.pendingOrders)} chờ đồng bộ
												KiotViet
												{summary.deletedOrders
													? ` · ${formatNumber(summary.deletedOrders)} đã xóa mềm (${formatVnd(
															summary.deletedRevenue || 0,
														)})`
													: ""}
											</p>
										</div>
										<div className="panel-head-side">
											<span className="panel-count">{monthLabel(month)}</span>
											{canInvoicesView ? (
												<Link
													to="/admin/invoices"
													className="btn btn-ghost btn-sm"
												>
													<IconList size={15} />
													Quản lý hóa đơn
												</Link>
											) : null}
										</div>
									</div>

									<div className="table-scroll">
										<table className="invoice-table">
											<thead>
												<tr>
													<th>Mã hóa đơn</th>
													<th>Thời gian</th>
													<th>Món</th>
													<th className="num">Gốc quán</th>
													<th className="num">Khách trả</th>
													<th className="num">Chia đối tác</th>
													<th>Thanh toán</th>
													<th>Nguồn</th>
													<th aria-label="Thao tác" />
												</tr>
											</thead>
											<tbody>
												{statsLoading && !invoices.length ? (
													<tr>
														<td colSpan={9}>
															<div className="table-loading">
																<span className="spinner spinner-blue" /> Đang
																tải hóa đơn...
															</div>
														</td>
													</tr>
												) : null}

												{!statsLoading && !invoices.length ? (
													<tr>
														<td colSpan={9}>
															<div className="table-empty">
																<IconReceipt size={30} />
																<strong>
																	Chưa có hóa đơn nào trong {monthLabel(month)}
																</strong>
																<p>
																	Hóa đơn sẽ xuất hiện tại đây ngay sau khi thu
																	ngân thanh toán.
																</p>
															</div>
														</td>
													</tr>
												) : null}

												{invoices.map(invoice => {
													const isOpen = expandedId === invoice.id;
													const sync = kiotvietSyncInfo(invoice);
													const pushing = pushingId === String(invoice.id);
													return (
														<Fragment key={invoice.id}>
															<tr
																className={isOpen ? "is-open" : ""}
																onClick={() =>
																	setExpandedId(isOpen ? "" : invoice.id)
																}
															>
																<td>
																	<div className="invoice-code">
																		<strong>{invoice.code}</strong>
																		{invoice.kiotvietCode &&
																		!String(invoice.code || "").includes(
																			invoice.kiotvietCode,
																		) ? (
																			<span>KV: {invoice.kiotvietCode}</span>
																		) : null}
																	</div>
																</td>
																<td className="invoice-time">
																	{formatDateTime(invoice.createdAt)}
																</td>
																<td className="invoice-items">
																	{summaryItems(invoice)}
																</td>
																<td className="num">
																	{formatVnd(invoice.baseAfterDiscount)}
																</td>
																<td className="num strong">
																	{formatVnd(invoice.customerTotal)}
																</td>
																<td className="num partner">
																	{formatVnd(invoice.partnerShare)}
																</td>
																<td>
																	<span
																		className={`pay-chip pay-${invoice.paymentMethod || "cash"}`}
																	>
																		{paymentLabel(invoice.paymentMethod)}
																	</span>
																</td>
																<td>
																	<span
																		className={`source-tag is-${sync.tone}`}
																		title={sync.detail}
																	>
																		{sync.shortLabel}
																	</span>
																</td>
																<td className="row-actions">
																	<button
																		type="button"
																		className="icon-btn-sm"
																		title="In lại 3 liên"
																		onClick={event => {
																			event.stopPropagation();
																			reprint(invoice);
																		}}
																	>
																		<IconPrint size={17} />
																	</button>
																	{sync.canPush && canInvoicesPush ? (
																		<button
																			type="button"
																			className="icon-btn-sm is-kv"
																			title={`Đẩy thủ công lên KiotViet — ${sync.detail}`}
																			aria-label={`Đẩy hóa đơn ${invoice.code} lên KiotViet`}
																			disabled={
																				pushing ||
																				deletingId === String(invoice.id)
																			}
																			onClick={event => {
																				event.stopPropagation();
																				handlePushKiotViet(invoice);
																			}}
																		>
																			{pushing ? (
																				<span className="spinner spinner-blue spinner-xs" />
																			) : (
																				<IconBolt size={16} />
																			)}
																		</button>
																	) : null}
																	{canInvoicesDelete ? (
																		<button
																			type="button"
																			className="icon-btn-sm is-danger"
																			title="Hủy hóa đơn (ẩn khỏi doanh thu, vẫn giữ để đối soát)"
																			aria-label={`Hủy hóa đơn ${invoice.code}`}
																			disabled={deletingId === String(invoice.id)}
																			onClick={event => {
																				event.stopPropagation();
																				requestDeleteInvoice(invoice);
																			}}
																		>
																			{deletingId === String(invoice.id) ? (
																				<span className="spinner spinner-blue spinner-xs" />
																			) : (
																				<IconTrash size={16} />
																			)}
																		</button>
																	) : null}
																	<span
																		className={`chevron ${isOpen ? "is-open" : ""}`}
																	>
																		<IconChevron size={16} />
																	</span>
																</td>
															</tr>

															{isOpen ? (
																<tr className="detail-row">
																	<td colSpan={9}>
																		<InvoiceDetail
																			invoice={invoice}
																			deleting={
																				deletingId === String(invoice.id)
																			}
																			isAdmin={canInvoicesRestore}
																			pushing={pushing}
																			onPushKiotViet={
																				canInvoicesPush
																					? handlePushKiotViet
																					: undefined
																			}
																			onDelete={
																				canInvoicesDelete
																					? requestDeleteInvoice
																					: undefined
																			}
																			onReprint={reprint}
																		/>
																	</td>
																</tr>
															) : null}
														</Fragment>
													);
												})}
											</tbody>
										</table>
									</div>

									<div className="table-foot">
										<span>
											<IconUsers size={15} /> {formatNumber(summary.orders)} hóa
											đơn
										</span>
										<span>
											Tổng khách trả{" "}
											<strong>{formatVnd(summary.customerRevenue)}</strong>
										</span>
									</div>
								</section>
							</div>

							{canSettings ? (
								<AdminOperations
									database={settings.database}
									showDatabase={canSettingsAdmin}
									onToast={setToast}
									onAuthError={expireSession}
								/>
							) : null}
						</>
					)}
				</main>

				<Toast toast={toast} onClose={closeToast} />
			</div>

			{canPrinter ? (
				<PrinterSettings
					open={printerOpen}
					onClose={() => setPrinterOpen(false)}
					onToast={setToast}
				/>
			) : null}

			{eodPrintReport ? (
				<EndOfDayPrint report={eodPrintReport} shop={settings} />
			) : (
				<ReceiptPrint invoice={printInvoice} template={settings.receipt} />
			)}
		</>
	);
}
