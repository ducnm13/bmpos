import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api.js";
import {
	formatNumber,
	formatTime,
	formatVnd,
	normalizeVi,
	paymentLabel,
} from "../utils/format.js";
import {
	IconBolt,
	IconChevron,
	IconClose,
	IconDownload,
	IconEdit,
	IconList,
	IconPlus,
	IconPrint,
	IconReceipt,
	IconRefresh,
	IconSearch,
	IconSettings,
	IconTrash,
	IconWarning,
} from "./Icons.jsx";
import InvoiceDetail from "./InvoiceDetail.jsx";
import { kiotvietSyncInfo } from "../utils/kiotvietSync.js";

const PAYMENT_FILTERS = [
	{ key: "cash", label: "Tiền mặt" },
	{ key: "transfer", label: "Chuyển khoản" },
];

const SOURCE_FILTERS = [
	{ key: "kiotviet", label: "Online" },
	{ key: "local", label: "Offline" },
];

function formatInvoiceMoment(iso) {
	const date = iso ? new Date(iso) : new Date();
	if (Number.isNaN(date.getTime())) return "";
	const time = date.toLocaleTimeString("vi-VN", {
		hour: "2-digit",
		minute: "2-digit",
		timeZone: "Asia/Ho_Chi_Minh",
	});
	const day = date.toLocaleDateString("vi-VN", {
		day: "2-digit",
		month: "2-digit",
		year: "numeric",
		timeZone: "Asia/Ho_Chi_Minh",
	});
	return `${day} ${time}`;
}

function roleText(role) {
	if (role === "admin") return "Quản trị viên";
	if (role === "manager") return "Quản lý";
	if (role === "staff") return "Nhân viên ca";
	return role || "—";
}

function goodsOf(invoice) {
	const goods = Number(invoice.customerGoods);
	return Number.isFinite(goods) ? goods : Number(invoice.customerTotal) || 0;
}

function discountOf(invoice) {
	return Math.max(0, goodsOf(invoice) - (Number(invoice.customerTotal) || 0));
}

function paidOf(invoice) {
	const received = Number(invoice.cashReceived);
	if (invoice.paymentMethod === "cash" && received > 0) return received;
	return Number(invoice.customerTotal) || 0;
}

function sourceBadge(invoice) {
	if (invoice.source === "kiotviet") {
		return invoice.kiotvietCode &&
			!String(invoice.code || "").includes(invoice.kiotvietCode)
			? invoice.kiotvietCode
			: "KiotViet FNB";
	}
	return "Nội bộ";
}

export default function AdminInvoiceManager({
	invoices = [],
	deletedInvoices = [],
	month,
	monthOptions = [],
	onMonthChange,
	statsLoading = false,
	refreshing = false,
	lastUpdated,
	onRefresh,
	exporting = false,
	onExport,
	deletingId = "",
	restoringId = "",
	purgingId = "",
	pushingId = "",
	role = "manager",
	canManageTemplate = true,
	canDelete = true,
	canEditPayment = false,
	canPush = true,
	canRestore = true,
	canPurge = false,
	onDelete,
	onDeleteMany,
	onRestore,
	onPurge,
	onPushKiotViet,
	onReprint,
	onOpenTemplate,
	onToast,
	onAuthError,
	onPaymentUpdated,
	shopName = "",
	branchName = "",
}) {
	const [search, setSearch] = useState("");
	const [paymentFilter, setPaymentFilter] = useState([]);
	const [sourceFilter, setSourceFilter] = useState([]);
	const [expandedId, setExpandedId] = useState("");
	const [selected, setSelected] = useState(() => new Set());
	const [filtersOpen, setFiltersOpen] = useState(false);
	const [deleteTarget, setDeleteTarget] = useState(null);
	const [deleteReason, setDeleteReason] = useState("");
	const [deleteError, setDeleteError] = useState("");
	const [paymentTarget, setPaymentTarget] = useState(null);
	const [paymentDraft, setPaymentDraft] = useState("cash");
	const [paymentReason, setPaymentReason] = useState("");
	const [paymentError, setPaymentError] = useState("");
	const [paymentBusy, setPaymentBusy] = useState(false);
	const selectAllRef = useRef(null);

	const bulkDeleting = deletingId === "bulk";
	const isAdmin = canRestore;

	const paymentCounts = useMemo(() => {
		const counts = {};
		for (const invoice of invoices) {
			const key = invoice.paymentMethod || "cash";
			counts[key] = (counts[key] || 0) + 1;
		}
		return counts;
	}, [invoices]);

	const sourceCounts = useMemo(() => {
		const counts = { kiotviet: 0, local: 0 };
		for (const invoice of invoices) {
			counts[invoice.source === "kiotviet" ? "kiotviet" : "local"] += 1;
		}
		return counts;
	}, [invoices]);

	const filtered = useMemo(() => {
		const keyword = normalizeVi(search);
		return invoices.filter(invoice => {
			if (paymentFilter.length) {
				const method = invoice.paymentMethod || "cash";
				if (!paymentFilter.includes(method)) return false;
			}
			if (sourceFilter.length) {
				const source = invoice.source === "kiotviet" ? "kiotviet" : "local";
				if (!sourceFilter.includes(source)) return false;
			}
			if (keyword) {
				const haystack = normalizeVi(
					[
						invoice.code,
						invoice.kiotvietCode,
						invoice.tableName,
						...(Array.isArray(invoice.items)
							? invoice.items.map(item => item.name)
							: []),
					]
						.filter(Boolean)
						.join(" "),
				);
				if (!haystack.includes(keyword)) return false;
			}
			return true;
		});
	}, [invoices, paymentFilter, sourceFilter, search]);

	const totals = useMemo(
		() =>
			filtered.reduce(
				(acc, invoice) => {
					acc.goods += goodsOf(invoice);
					acc.discount += discountOf(invoice);
					acc.total += Number(invoice.customerTotal) || 0;
					acc.paid += paidOf(invoice);
					return acc;
				},
				{ goods: 0, discount: 0, total: 0, paid: 0 },
			),
		[filtered],
	);

	const selectedInvoices = useMemo(
		() => filtered.filter(invoice => selected.has(String(invoice.id))),
		[filtered, selected],
	);
	const allSelected =
		filtered.length > 0 && selectedInvoices.length === filtered.length;
	const someSelected = selectedInvoices.length > 0 && !allSelected;

	useEffect(() => {
		if (selectAllRef.current) selectAllRef.current.indeterminate = someSelected;
	}, [someSelected]);

	const deleteBusy = deleteTarget
		? deleteTarget.bulk
			? bulkDeleting
			: deletingId === String(deleteTarget.invoices[0]?.id || "")
		: false;

	const closeDeleteModal = () => {
		if (deleteBusy) return;
		setDeleteTarget(null);
		setDeleteReason("");
		setDeleteError("");
	};

	useEffect(() => {
		if (!deleteTarget) return undefined;
		const onKeyDown = event => {
			if (event.key === "Escape" && !deleteBusy) {
				setDeleteTarget(null);
				setDeleteReason("");
				setDeleteError("");
			}
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [deleteTarget, deleteBusy]);

	useEffect(() => {
		if (!paymentTarget) return undefined;
		const onKeyDown = event => {
			if (event.key === "Escape" && !paymentBusy) {
				setPaymentTarget(null);
				setPaymentReason("");
				setPaymentError("");
			}
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [paymentTarget, paymentBusy]);

	const togglePayment = key => {
		setPaymentFilter(previous =>
			previous.includes(key)
				? previous.filter(item => item !== key)
				: [...previous, key],
		);
	};

	const toggleSource = key => {
		setSourceFilter(previous =>
			previous.includes(key)
				? previous.filter(item => item !== key)
				: [...previous, key],
		);
	};

	const toggleSelected = id => {
		const key = String(id);
		setSelected(previous => {
			const next = new Set(previous);
			if (next.has(key)) next.delete(key);
			else next.add(key);
			return next;
		});
	};

	const toggleSelectAll = () => {
		if (allSelected) {
			setSelected(new Set());
			return;
		}
		setSelected(new Set(filtered.map(invoice => String(invoice.id))));
	};

	const resetFilters = () => {
		setSearch("");
		setPaymentFilter([]);
		setSourceFilter([]);
	};

	const requestDelete = invoice => {
		if (!invoice || bulkDeleting) return;
		setDeleteError("");
		setDeleteReason("");
		setDeleteTarget({ bulk: false, invoices: [invoice] });
	};

	const requestBulkDelete = () => {
		if (!selectedInvoices.length || bulkDeleting) return;
		setDeleteError("");
		setDeleteReason("");
		setDeleteTarget({ bulk: true, invoices: selectedInvoices });
	};

	const normalizedPaymentMethod = invoice =>
		invoice && invoice.paymentMethod === "cash" ? "cash" : "transfer";

	const openPaymentEdit = invoice => {
		if (!invoice || !canEditPayment) return;
		setPaymentTarget(invoice);
		setPaymentDraft(normalizedPaymentMethod(invoice));
		setPaymentReason("");
		setPaymentError("");
	};

	const closePaymentEdit = () => {
		if (paymentBusy) return;
		setPaymentTarget(null);
		setPaymentReason("");
		setPaymentError("");
	};

	const handleSavePayment = async () => {
		if (!paymentTarget || paymentBusy) return;
		const current = normalizedPaymentMethod(paymentTarget);
		if (paymentDraft === current) {
			setPaymentError("Phương thức thanh toán chưa thay đổi.");
			return;
		}
		setPaymentBusy(true);
		setPaymentError("");
		try {
			const result = await api.updateInvoicePaymentMethod(
				paymentTarget.id,
				{ paymentMethod: paymentDraft, reason: paymentReason.trim() },
				month,
			);
			if (result && result.invoice) {
				onPaymentUpdated?.(result.invoice);
			}
			onToast?.({
				type: "success",
				title: "Đã cập nhật phương thức thanh toán",
				message:
					result?.message ||
					`${paymentTarget.code}: ${paymentLabel(current)} → ${paymentLabel(paymentDraft)}`,
			});
			setPaymentTarget(null);
			setPaymentReason("");
			setPaymentError("");
		} catch (error) {
			if (error.status === 401 && onAuthError) {
				onAuthError(error.message);
			} else {
				setPaymentError(
					error.message || "Không cập nhật được phương thức thanh toán.",
				);
			}
		} finally {
			setPaymentBusy(false);
		}
	};

	const handleConfirmDelete = async () => {
		if (!deleteTarget || deleteBusy) return;
		const list = deleteTarget.invoices;
		const reason = deleteReason.trim();
		setDeleteError("");
		try {
			if (deleteTarget.bulk) {
				const done = onDeleteMany ? await onDeleteMany(list, reason) : 0;
				if (done > 0) {
					setSelected(new Set());
					setDeleteTarget(null);
					setDeleteReason("");
				} else {
					setDeleteError("Không xóa mềm được hóa đơn nào. Vui lòng thử lại.");
				}
			} else {
				const ok = onDelete ? await onDelete(list[0], reason) : false;
				if (ok) {
					setDeleteTarget(null);
					setDeleteReason("");
				} else {
					setDeleteError("Xóa mềm thất bại. Vui lòng thử lại.");
				}
			}
		} catch (error) {
			setDeleteError(error?.message || "Xóa mềm thất bại. Vui lòng thử lại.");
		}
	};

	const hasFilters = Boolean(
		search.trim() || paymentFilter.length || sourceFilter.length,
	);
	const branchLabel = branchName || shopName || "Cửa hàng";
	const deletedTotal = deletedInvoices.reduce(
		(sum, invoice) => sum + (Number(invoice.customerTotal) || 0),
		0,
	);
	const modalInvoices = deleteTarget ? deleteTarget.invoices : [];
	const modalTotal = modalInvoices.reduce(
		(sum, invoice) => sum + (Number(invoice.customerTotal) || 0),
		0,
	);
	const modalKiotviet = modalInvoices.filter(
		invoice => invoice.source === "kiotviet",
	).length;
	const modalPromo = modalInvoices.filter(
		invoice => invoice.promoCode && Number(invoice.promoDiscount) > 0,
	).length;

	return (
		<section className="kv-inv-page">
			<div className="kv-inv-head">
				<div className="kv-inv-head-title">
					<h1>Hóa đơn</h1>
					<p>
						{formatNumber(invoices.length)} hóa đơn trong tháng
						{deletedInvoices.length
							? ` · ${formatNumber(deletedInvoices.length)} đã xóa mềm`
							: ""}{" "}
						· tự cập nhật sau 15 giây
					</p>
				</div>

				<div className="kv-inv-head-tools">
					<div className="kv-inv-search">
						<IconSearch size={18} />
						<input
							type="text"
							value={search}
							onChange={event => setSearch(event.target.value)}
							placeholder="Theo mã hóa đơn"
							aria-label="Tìm hóa đơn theo mã, khách hàng hoặc tên món"
						/>
						{search ? (
							<button
								type="button"
								className="kv-inv-search-clear"
								onClick={() => setSearch("")}
								aria-label="Xóa từ khóa tìm kiếm"
							>
								<IconClose size={14} />
							</button>
						) : null}
						<span className="kv-inv-search-divider" />
						<button
							type="button"
							className={`kv-inv-search-filter ${filtersOpen ? "is-active" : ""}`}
							onClick={() => setFiltersOpen(value => !value)}
							title="Bộ lọc hóa đơn"
							aria-label="Bộ lọc hóa đơn"
						>
							<IconList size={17} />
						</button>
					</div>

					<Link to="/" className="btn btn-primary kv-inv-add">
						<IconPlus size={16} />
						Nhận gói món
					</Link>

					<button
						type="button"
						className="btn btn-ghost kv-inv-tool"
						onClick={onExport}
						disabled={exporting}
						title="Xuất Excel (CSV) tháng này, gồm cả đơn đã hủy"
					>
						<IconDownload size={16} />
						{exporting ? "Đang xuất..." : "Xuất Excel"}
					</button>

					<button
						type="button"
						className="btn btn-ghost kv-inv-tool is-icon"
						onClick={onRefresh}
						disabled={refreshing}
						title="Làm mới dữ liệu"
						aria-label="Làm mới dữ liệu"
					>
						<IconRefresh size={17} className={refreshing ? "spin" : ""} />
					</button>

					{canManageTemplate ? (
						<button
							type="button"
							className="btn btn-ghost kv-inv-tool is-icon"
							onClick={onOpenTemplate}
							title="Chỉnh sửa mẫu in"
							aria-label="Chỉnh sửa mẫu in"
						>
							<IconSettings size={17} />
						</button>
					) : null}
				</div>
			</div>

			<div className={`kv-inv-layout ${filtersOpen ? "is-filters-open" : ""}`}>
				<aside className="kv-inv-filters">
					<div className="kv-filter-group">
						<h3>Chi nhánh</h3>
						<span className="kv-filter-chip">{branchLabel}</span>
					</div>

					<div className="kv-filter-group">
						<h3>Thời gian</h3>
						<div className="kv-filter-options">
							{monthOptions.map(option => (
								<label className="kv-radio" key={option.key}>
									<input
										type="radio"
										name="kv-inv-month"
										checked={month === option.key}
										onChange={() => onMonthChange(option.key)}
									/>
									<span>{option.label}</span>
								</label>
							))}
						</div>
					</div>

					<div className="kv-filter-group">
						<h3>Phương thức thanh toán</h3>
						<div className="kv-filter-options">
							{PAYMENT_FILTERS.map(option => (
								<label className="kv-check" key={option.key}>
									<input
										type="checkbox"
										checked={paymentFilter.includes(option.key)}
										onChange={() => togglePayment(option.key)}
									/>
									<span>{option.label}</span>
									<em>{formatNumber(paymentCounts[option.key] || 0)}</em>
								</label>
							))}
						</div>
					</div>

					<div className="kv-filter-group">
						<h3>Nguồn hóa đơn</h3>
						<div className="kv-filter-options">
							{SOURCE_FILTERS.map(option => (
								<label className="kv-check" key={option.key}>
									<input
										type="checkbox"
										checked={sourceFilter.includes(option.key)}
										onChange={() => toggleSource(option.key)}
									/>
									<span>{option.label}</span>
									<em>{formatNumber(sourceCounts[option.key] || 0)}</em>
								</label>
							))}
						</div>
					</div>

					<button
						type="button"
						className="kv-filter-reset"
						onClick={resetFilters}
						disabled={!hasFilters}
					>
						<IconClose size={14} />
						Xóa bộ lọc
					</button>
				</aside>

				<div className="kv-inv-main">
					{canDelete && selectedInvoices.length ? (
						<div className="kv-inv-bulkbar">
							<span>
								Đã chọn <strong>{formatNumber(selectedInvoices.length)}</strong>{" "}
								hóa đơn
							</span>
							<div className="kv-inv-bulkbar-actions">
								<button
									type="button"
									onClick={() => setSelected(new Set())}
									disabled={bulkDeleting}
								>
									Bỏ chọn
								</button>
								<button
									type="button"
									className="is-danger"
									onClick={requestBulkDelete}
									disabled={bulkDeleting}
								>
									<IconTrash size={15} />
									{bulkDeleting ? "Đang xóa mềm..." : "Xóa mềm đã chọn"}
								</button>
							</div>
						</div>
					) : null}

					<div className="kv-inv-scroll">
						<table className="kv-inv-table">
							<thead>
								<tr>
									<th className="kv-col-check">
										{canDelete ? (
											<input
												ref={selectAllRef}
												type="checkbox"
												checked={allSelected}
												onChange={toggleSelectAll}
												aria-label="Chọn tất cả hóa đơn đang hiển thị"
												disabled={!filtered.length}
											/>
										) : null}
									</th>
									<th>Mã hóa đơn</th>
									<th>Thời gian (Giờ đi)</th>
									<th>Khách hàng</th>
									<th className="num">Tổng tiền hàng</th>
									<th className="num">Giảm giá</th>
									<th className="num">Tổng sau giảm giá</th>
									<th className="num">Khách đã trả</th>
									<th aria-label="Thao tác" />
								</tr>
							</thead>
							<tbody>
								{statsLoading && !invoices.length ? (
									<tr>
										<td colSpan={9}>
											<div className="table-loading">
												<span className="spinner spinner-blue" /> Đang tải hóa
												đơn...
											</div>
										</td>
									</tr>
								) : null}

								{!statsLoading && !invoices.length ? (
									<tr>
										<td colSpan={9}>
											<div className="table-empty">
												<IconReceipt size={30} />
												<strong>Chưa có hóa đơn nào trong tháng này</strong>
												<p>
													Hóa đơn sẽ xuất hiện tại đây ngay sau khi thu ngân
													thanh toán.
												</p>
											</div>
										</td>
									</tr>
								) : null}

								{invoices.length ? (
									<tr className="kv-inv-total-row">
										<td />
										<td colSpan={3}>
											Tổng {formatNumber(filtered.length)} hóa đơn
											{hasFilters ? ` / ${formatNumber(invoices.length)}` : ""}
										</td>
										<td className="num">{formatVnd(totals.goods)}</td>
										<td className="num">{formatVnd(totals.discount)}</td>
										<td className="num">{formatVnd(totals.total)}</td>
										<td className="num">{formatVnd(totals.paid)}</td>
										<td />
									</tr>
								) : null}

								{invoices.length && !filtered.length ? (
									<tr>
										<td colSpan={9}>
											<div className="table-empty">
												<strong>Không có hóa đơn khớp bộ lọc</strong>
												<p>
													Thử xóa từ khóa tìm kiếm hoặc bỏ bớt điều kiện lọc.
												</p>
												<button
													type="button"
													className="btn btn-ghost btn-sm"
													onClick={resetFilters}
												>
													Xóa bộ lọc
												</button>
											</div>
										</td>
									</tr>
								) : null}

								{filtered.map(invoice => {
									const isOpen = expandedId === invoice.id;
									const isSelected = selected.has(String(invoice.id));
									const deleting = deletingId === String(invoice.id);
									const pushing = pushingId === String(invoice.id);
									const sync = kiotvietSyncInfo(invoice);
									return (
										<Fragment key={invoice.id}>
											<tr
												className={`${isOpen ? "is-open" : ""} ${isSelected ? "is-selected" : ""}`}
												onClick={() => setExpandedId(isOpen ? "" : invoice.id)}
											>
												<td
													className="kv-col-check"
													onClick={event => event.stopPropagation()}
												>
													{canDelete ? (
														<input
															type="checkbox"
															checked={isSelected}
															onChange={() => toggleSelected(invoice.id)}
															aria-label={`Chọn hóa đơn ${invoice.code}`}
														/>
													) : null}
												</td>
												<td>
													<div className="kv-inv-code">
														<strong>{invoice.code}</strong>
														<span
															className={`kv-sync-tag is-${sync.tone}`}
															title={sync.detail}
														>
															{sync.label}
														</span>
													</div>
												</td>
												<td className="kv-inv-time">
													{formatInvoiceMoment(invoice.createdAt)}
												</td>
												<td className="kv-inv-customer">
													{invoice.tableName || "Khách lẻ"}
												</td>
												<td className="num">{formatVnd(goodsOf(invoice))}</td>
												<td className="num kv-inv-discount">
													{formatVnd(discountOf(invoice))}
												</td>
												<td className="num strong">
													{formatVnd(invoice.customerTotal)}
												</td>
												<td className="num">{formatVnd(paidOf(invoice))}</td>
												<td className="row-actions">
													<button
														type="button"
														className="icon-btn-sm"
														title="In lại 3 liên"
														onClick={event => {
															event.stopPropagation();
															onReprint(invoice);
														}}
													>
														<IconPrint size={17} />
													</button>
													{canEditPayment ? (
														<button
															type="button"
															className="icon-btn-sm"
															title="Sửa phương thức thanh toán"
															aria-label={`Sửa phương thức thanh toán hóa đơn ${invoice.code}`}
															onClick={event => {
																event.stopPropagation();
																openPaymentEdit(invoice);
															}}
														>
															<IconEdit size={16} />
														</button>
													) : null}
													{sync.canPush && canPush && onPushKiotViet ? (
														<button
															type="button"
															className="icon-btn-sm is-kv"
															title={`Đẩy thủ công lên KiotViet — ${sync.detail}`}
															aria-label={`Đẩy hóa đơn ${invoice.code} lên KiotViet`}
															disabled={pushing || deleting || bulkDeleting}
															onClick={event => {
																event.stopPropagation();
																onPushKiotViet(invoice);
															}}
														>
															{pushing ? (
																<span className="spinner spinner-blue spinner-xs" />
															) : (
																<IconBolt size={16} />
															)}
														</button>
													) : null}
													{canDelete ? (
														<button
															type="button"
															className="icon-btn-sm is-danger"
															title="Hủy hóa đơn"
															aria-label={`Hủy hóa đơn ${invoice.code}`}
															disabled={deleting || bulkDeleting}
															onClick={event => {
																event.stopPropagation();
																requestDelete(invoice);
															}}
														>
															{deleting ? (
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
															deleting={deleting}
															isAdmin={isAdmin}
															pushing={pushing}
															onPushKiotViet={
																canPush ? onPushKiotViet : undefined
															}
															onDelete={canDelete ? requestDelete : undefined}
															onEditPayment={
																canEditPayment ? openPaymentEdit : undefined
															}
															onReprint={onReprint}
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

					<div className="kv-inv-foot">
						<span>
							Hiển thị <strong>{formatNumber(filtered.length)}</strong> /{" "}
							{formatNumber(invoices.length)} hóa đơn
						</span>
						<span>
							Cập nhật lần cuối{" "}
							{lastUpdated ? formatTime(lastUpdated.toISOString()) : "—"}
							{deletedInvoices.length
								? ` · Đã xóa mềm ${formatNumber(deletedInvoices.length)}`
								: ""}
						</span>
					</div>
				</div>
			</div>

			{deletedInvoices.length ? (
				<section className="kv-deleted-panel" aria-label="Hóa đơn đã xóa mềm">
					<div className="kv-deleted-head">
						<div>
							<h2>
								<IconTrash size={16} />
								Hóa đơn đã hủy ({formatNumber(deletedInvoices.length)})
							</h2>
							<p>
								Tổng giá trị hủy:{" "}
								<strong>{formatVnd(deletedTotal)}</strong>
							</p>
						</div>
						{canPurge ? (
							<span className="kv-deleted-badge">
								Admin: khôi phục / xóa vĩnh viễn
							</span>
						) : canRestore ? (
							<span className="kv-deleted-badge">Có thể khôi phục</span>
						) : (
							<span className="kv-deleted-badge is-locked">
								Chưa được cấp quyền khôi phục
							</span>
						)}
					</div>

					<div className="kv-deleted-scroll">
						<table className="kv-deleted-table">
							<thead>
								<tr>
									<th>Mã hóa đơn</th>
									<th>Khách hàng</th>
									<th className="num">Khách đã trả</th>
									<th>Tạo lúc</th>
									<th>Hủy lúc</th>
									<th>Người xóa</th>
									<th>Lý do</th>
									<th aria-label="Thao tác" />
								</tr>
							</thead>
							<tbody>
								{deletedInvoices.map(invoice => {
									const restoring = restoringId === String(invoice.id);
									const purging = purgingId === String(invoice.id);
									return (
										<tr key={invoice.id}>
											<td>
												<div className="kv-inv-code">
													<strong>{invoice.code}</strong>
													<span
														className={
															invoice.source === "kiotviet"
																? "is-synced"
																: "is-local"
														}
													>
														{sourceBadge(invoice)}
													</span>
												</div>
											</td>
											<td>{invoice.tableName || "Khách lẻ"}</td>
											<td className="num strong">
												{formatVnd(invoice.customerTotal)}
											</td>
											<td className="kv-inv-time">
												{formatInvoiceMoment(invoice.createdAt)}
											</td>
											<td className="kv-inv-time">
												{formatInvoiceMoment(invoice.deletedAt)}
											</td>
											<td>
												{invoice.deletedByName || roleText(invoice.deletedBy)}
											</td>
											<td className="kv-deleted-reason">
												{invoice.deleteReason || "—"}
											</td>
											<td className="row-actions">
												<div className="kv-deleted-actions">
													{canRestore && onRestore ? (
														<button
															type="button"
															className="kv-restore-btn"
															disabled={restoring || purging}
															onClick={() => onRestore(invoice)}
															title="Khôi phục hóa đơn vào báo cáo doanh thu"
														>
															{restoring ? (
																<span className="spinner spinner-blue spinner-xs" />
															) : (
																<IconRefresh size={14} />
															)}
															{restoring ? "Đang khôi phục..." : "Khôi phục"}
														</button>
													) : null}
													{canPurge && onPurge ? (
														<button
															type="button"
															className="kv-purge-btn"
															disabled={purging || restoring}
															onClick={() => onPurge(invoice)}
															title="Xóa vĩnh viễn hóa đơn đã hủy (không thể khôi phục)"
														>
															{purging ? (
																<span className="spinner spinner-blue spinner-xs" />
															) : (
																<IconTrash size={13} />
															)}
															{purging ? "Đang xóa..." : "Xóa vĩnh viễn"}
														</button>
													) : null}
													{!canRestore &&
													!canPurge ? (
														<span className="kv-deleted-locked">Đã khóa</span>
													) : null}
												</div>
											</td>
										</tr>
									);
								})}
							</tbody>
						</table>
					</div>
				</section>
			) : null}

			{paymentTarget ? (
				<div
					className="modal-overlay kv-soft-overlay"
					role="dialog"
					aria-modal="true"
					aria-labelledby="kv-payment-title"
					onClick={event => {
						if (event.target === event.currentTarget) closePaymentEdit();
					}}
				>
					<div className="kv-soft-modal kv-payment-modal">
						<div className="kv-soft-head">
							<div className="kv-soft-icon">
								<IconEdit size={20} />
							</div>
							<div className="kv-soft-title">
								<h2 id="kv-payment-title">Sửa phương thức thanh toán</h2>
								<p>
									Hóa đơn {paymentTarget.code} ·{" "}
									{formatVnd(paymentTarget.customerTotal)}
								</p>
							</div>
							<button
								type="button"
								className="modal-close kv-soft-close"
								onClick={closePaymentEdit}
								disabled={paymentBusy}
								aria-label="Đóng hộp thoại sửa thanh toán"
							>
								<IconClose size={16} />
							</button>
						</div>

						<div className="kv-soft-body">
							<div className="kv-payment-summary">
								<span>Hiện tại</span>
								<strong>
									{paymentLabel(normalizedPaymentMethod(paymentTarget))}
								</strong>
								<span>→</span>
								<span>Mới</span>
								<strong>{paymentLabel(paymentDraft)}</strong>
							</div>

							<label
								className="kv-soft-reason"
								htmlFor="kv-payment-method-edit"
							>
								Phương thức thanh toán mới
								<select
									id="kv-payment-method-edit"
									className="text-input"
									value={paymentDraft}
									onChange={event => {
										setPaymentDraft(event.target.value);
										if (paymentError) setPaymentError("");
									}}
									disabled={paymentBusy}
								>
									<option value="cash">Tiền mặt</option>
									<option value="transfer">Chuyển khoản</option>
								</select>
							</label>

							<label className="kv-soft-reason" htmlFor="kv-payment-reason">
								Lý do / ghi chú (lưu vết kiểm tra)
								<textarea
									id="kv-payment-reason"
									value={paymentReason}
									onChange={event => setPaymentReason(event.target.value)}
									placeholder="VD: Khách chuyển khoản nhưng thu ngân chọn nhầm tiền mặt..."
									rows={2}
									maxLength={255}
									disabled={paymentBusy}
								/>
							</label>

							{paymentError ? (
								<div className="login-error kv-soft-error" role="alert">
									<IconWarning size={15} />
									<span>{paymentError}</span>
								</div>
							) : null}
						</div>

						<div className="kv-soft-actions">
							<button
								type="button"
								className="btn btn-ghost"
								onClick={closePaymentEdit}
								disabled={paymentBusy}
							>
								Hủy
							</button>
							<button
								type="button"
								className="btn btn-primary"
								onClick={handleSavePayment}
								disabled={
									paymentBusy ||
									paymentDraft === normalizedPaymentMethod(paymentTarget)
								}
							>
								{paymentBusy ? (
									<span className="spinner spinner-xs" />
								) : (
									<IconEdit size={16} />
								)}
								{paymentBusy ? "Đang lưu..." : "Lưu thay đổi"}
							</button>
						</div>
					</div>
				</div>
			) : null}

			{deleteTarget ? (
				<div
					className="modal-overlay kv-soft-overlay"
					role="dialog"
					aria-modal="true"
					aria-labelledby="kv-soft-title"
					onClick={event => {
						if (event.target === event.currentTarget) closeDeleteModal();
					}}
				>
					<div className="kv-soft-modal">
						<div className="kv-soft-head">
							<div className="kv-soft-icon">
								<IconTrash size={20} />
							</div>
							<div className="kv-soft-title">
								<h2 id="kv-soft-title">
									{deleteTarget.bulk
										? `Hủy ${formatNumber(modalInvoices.length)} hóa đơn?`
										: `Hủy hóa đơn ${modalInvoices[0]?.code || ""}?`}
								</h2>
								<p>
									{deleteTarget.bulk
										? "Các hóa đơn đã chọn sẽ bị hủy."
										: "Hóa đơn sẽ bị hủy."}
								</p>
							</div>
							<button
								type="button"
								className="modal-close kv-soft-close"
								onClick={closeDeleteModal}
								disabled={deleteBusy}
								aria-label="Đóng hộp thoại xóa mềm"
							>
								<IconClose size={16} />
							</button>
						</div>

						<div className="kv-soft-body">
							<div className="kv-soft-summary">
								<div>
									<span>Tổng khách đã trả</span>
									<strong>{formatVnd(modalTotal)}</strong>
								</div>
								<div className="kv-soft-codes">
									{modalInvoices.slice(0, 6).map(invoice => (
										<span key={invoice.id}>{invoice.code}</span>
									))}
									{modalInvoices.length > 6 ? (
										<span className="is-more">+{modalInvoices.length - 6}</span>
									) : null}
								</div>
							</div>
							{/* 
							<ul className="kv-soft-notes">
								<li>
									<strong>Ẩn khỏi doanh thu:</strong> hóa đơn không còn trong
									bảng, KPI, báo cáo tháng và file CSV xuất ra.
								</li>
								<li>
									<strong>Không xóa mất dữ liệu:</strong> hóa đơn vẫn được giữ
									trong MySQL/JSON và hiển thị ở mục “Hóa đơn đã xóa mềm” để đối
									soát gian lận.
								</li>
								{modalKiotviet ? (
									<li className="is-warning">
										<IconWarning size={15} />
										<span>
											{modalKiotviet} hóa đơn có nguồn KiotViet FNB sẽ không tự
											hủy trên FNB — hãy hủy thủ công trên FNB nếu cần.
										</span>
									</li>
								) : null}
								{modalPromo ? (
									<li>
										<IconWarning size={15} />
										<span>
											Lượt dùng mã khuyến mãi của {modalPromo} hóa đơn sẽ được
											hoàn lại.
										</span>
									</li>
								) : null}
							</ul> */}

							<label className="kv-soft-reason" htmlFor="kv-soft-reason">
								Lý do hủy
								<textarea
									id="kv-soft-reason"
									value={deleteReason}
									onChange={event => setDeleteReason(event.target.value)}
									placeholder="VD: Khách hủy đơn, nhập nhầm món, đơn trùng..."
									rows={2}
									maxLength={255}
									disabled={deleteBusy}
									required
								/>
							</label>

							{deleteError ? (
								<div className="login-error kv-soft-error" role="alert">
									<IconWarning size={15} />
									<span>{deleteError}</span>
								</div>
							) : null}
						</div>

						<div className="kv-soft-actions">
							<button
								type="button"
								className="btn btn-ghost"
								onClick={closeDeleteModal}
								disabled={deleteBusy}
							>
								Hủy
							</button>
							<button
								type="button"
								className="btn btn-danger"
								onClick={handleConfirmDelete}
								disabled={deleteBusy}
							>
								{deleteBusy ? (
									<span className="spinner spinner-xs" />
								) : (
									<IconTrash size={16} />
								)}
								{deleteBusy ? "Đang xóa mềm..." : "Xác nhận xóa mềm"}
							</button>
						</div>
					</div>
				</div>
			) : null}
		</section>
	);
}
