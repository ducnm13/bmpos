import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api.js";
import {
	formatDateTime,
	formatNumber,
	formatVnd,
	normalizeVi,
} from "../utils/format.js";
import {
	IconBox,
	IconCheck,
	IconClose,
	IconRefresh,
	IconSearch,
	IconWarning,
} from "./Icons.jsx";

const MAX_QTY = 1000000;
const EMPTY_DATA = { items: [], summary: null, source: "", fetchedAt: "" };

const FILTERS = [
	{ key: "all", label: "Tất cả" },
	{ key: "tracked", label: "Đang theo dõi" },
	{ key: "low", label: "Sắp hết" },
	{ key: "out", label: "Hết hàng" },
	{ key: "untracked", label: "Chưa theo dõi" },
];

function statusOf(item) {
	if (!item.tracked) {
		return { key: "untracked", label: "Chưa theo dõi", tone: "muted" };
	}
	if ((Number(item.stockQty) || 0) <= 0) {
		return { key: "out", label: "Hết hàng", tone: "out" };
	}
	if ((Number(item.stockQty) || 0) <= (Number(item.minStock) || 0)) {
		return { key: "low", label: "Sắp hết", tone: "low" };
	}
	return { key: "tracked", label: "Còn hàng", tone: "ok" };
}

function roleLabel(role) {
	if (role === "admin") return "Quản trị viên";
	if (role === "manager") return "Quản lý";
	if (role === "pos") return "Thu ngân";
	if (role === "system" || role === "rollback") return "Hệ thống";
	return role || "";
}

function displayName(item) {
	if (item.variantCount > 1 && item.label) {
		return `${item.familyName} · ${item.label}`;
	}
	return item.name || item.familyName;
}

function parseQty(value, label) {
	const text = String(value ?? "").trim();
	if (!text) return { ok: false, error: `Chưa nhập ${label}.` };
	const number = Number(text);
	if (!Number.isInteger(number) || number < 0 || number > MAX_QTY) {
		return {
			ok: false,
			error: `${label} phải là số nguyên từ 0 đến ${formatNumber(MAX_QTY)}.`,
		};
	}
	return { ok: true, value: number };
}

export default function AdminInventory({ canEdit = true, onToast, onAuthError }) {
	const [data, setData] = useState(EMPTY_DATA);
	const [loading, setLoading] = useState(true);
	const [refreshing, setRefreshing] = useState(false);
	const [error, setError] = useState("");
	const [search, setSearch] = useState("");
	const [filter, setFilter] = useState("all");
	const [edits, setEdits] = useState({});
	const [busyId, setBusyId] = useState("");

	const load = useCallback(
		async (silent = false) => {
			if (silent) setRefreshing(true);
			else setLoading(true);
			try {
				const response = await api.getInventory();
				setData({
					items: Array.isArray(response.items) ? response.items : [],
					summary: response.summary || null,
					source: response.source || "",
					fetchedAt: response.fetchedAt || "",
					catalogError: response.catalogError || "",
				});
				setEdits({});
				setError("");
			} catch (err) {
				if (err.status === 401) onAuthError();
				setError(err.message || "Không tải được tồn kho.");
			} finally {
				setLoading(false);
				setRefreshing(false);
			}
		},
		[onAuthError],
	);

	useEffect(() => {
		load();
	}, [load]);

	const items = data.items || [];

	const counts = useMemo(() => {
		const next = { all: items.length, tracked: 0, low: 0, out: 0, untracked: 0 };
		for (const item of items) {
			const status = statusOf(item);
			if (!item.tracked) {
				next.untracked += 1;
				continue;
			}
			next.tracked += 1;
			if (status.key === "out" || status.key === "low") next[status.key] += 1;
		}
		return next;
	}, [items]);

	const summary = useMemo(() => {
		if (data.summary) return data.summary;
		const totalUnits = items.reduce(
			(sum, item) => sum + (item.tracked ? Number(item.stockQty) || 0 : 0),
			0,
		);
		return {
			totalSkus: items.length,
			trackedSkus: counts.tracked,
			untrackedSkus: counts.untracked,
			outOfStock: counts.out,
			lowStock: counts.low,
			inStock:
				counts.tracked - counts.out - counts.low > 0
					? counts.tracked - counts.out - counts.low
					: 0,
			totalUnits,
		};
	}, [counts, data.summary, items]);

	const filtered = useMemo(() => {
		const keyword = normalizeVi(search);
		return items.filter((item) => {
			const status = statusOf(item);
			if (filter === "tracked" && !item.tracked) return false;
			if (filter === "untracked" && item.tracked) return false;
			if (filter === "low" && status.key !== "low") return false;
			if (filter === "out" && status.key !== "out") return false;
			if (keyword) {
				const haystack = normalizeVi(
					[
						item.familyName,
						item.name,
						item.label,
						item.code,
						item.unit,
						item.productId,
					]
						.filter(Boolean)
						.join(" "),
				);
				if (!haystack.includes(keyword)) return false;
			}
			return true;
		});
	}, [filter, items, search]);

	const editOf = useCallback(
		(item) => {
			return (
				edits[item.productId] || {
					stockQty: item.tracked ? String(item.stockQty) : "",
					minStock: item.tracked ? String(item.minStock) : "",
				}
			);
		},
		[edits],
	);

	const isEditing = (item) => Boolean(edits[item.productId]);

	const startTrack = (item) => {
		setEdits((prev) => ({
			...prev,
			[item.productId]: { stockQty: "0", minStock: "5" },
		}));
	};

	const cancelEdit = (item) => {
		setEdits((prev) => {
			const next = { ...prev };
			delete next[item.productId];
			return next;
		});
	};

	const changeDraft = (item, field, value) => {
		setEdits((prev) => {
			const current =
				prev[item.productId] || {
					stockQty: item.tracked ? String(item.stockQty) : "0",
					minStock: item.tracked ? String(item.minStock) : "5",
				};
			return {
				...prev,
				[item.productId]: { ...current, [field]: value },
			};
		});
	};

	const save = async (item) => {
		if (busyId) return;
		const draft = edits[item.productId];
		if (!draft) return;
		const stock = parseQty(draft.stockQty, "Tồn kho");
		if (!stock.ok) {
			onToast({ type: "error", title: "Tồn kho không hợp lệ", message: stock.error });
			return;
		}
		const min = parseQty(draft.minStock, "Ngưỡng cảnh báo");
		if (!min.ok) {
			onToast({ type: "error", title: "Ngưỡng cảnh báo không hợp lệ", message: min.error });
			return;
		}

		setBusyId(item.productId);
		try {
			await api.saveInventoryItem(item.productId, {
				stockQty: stock.value,
				minStock: min.value,
			});
			onToast({
				type: "success",
				title: item.tracked ? "Đã cập nhật tồn kho" : "Đã theo dõi tồn kho",
				message: `${displayName(item)} · ${formatNumber(stock.value)} ${item.unit || "đơn vị"}`,
			});
			await load(true);
		} catch (err) {
			if (err.status === 401) onAuthError();
			onToast({
				type: "error",
				title: "Không lưu được tồn kho",
				message: err.message || "Vui lòng thử lại.",
			});
		} finally {
			setBusyId("");
		}
	};

	const untrack = async (item) => {
		if (busyId) return;
		if (
			!window.confirm(
				`Ngừng theo dõi tồn kho cho "${displayName(item)}"?\nSố tồn hiện tại sẽ bị xóa khỏi quản lý và sản phẩm sẽ bán không giới hạn.`,
			)
		) {
			return;
		}
		setBusyId(item.productId);
		try {
			await api.removeInventoryItem(item.productId);
			onToast({
				type: "success",
				title: "Đã ngừng theo dõi tồn kho",
				message: displayName(item),
			});
			await load(true);
		} catch (err) {
			if (err.status === 401) onAuthError();
			onToast({
				type: "error",
				title: "Không ngừng theo dõi được",
				message: err.message || "Vui lòng thử lại.",
			});
		} finally {
			setBusyId("");
		}
	};

	const resetFilters = () => {
		setSearch("");
		setFilter("all");
	};

	const sourceLabel =
		data.source === "kiotviet"
			? "KiotViet FNB"
			: data.source === "demo"
				? "Danh mục demo"
				: "Thực đơn";

	return (
		<section className="kv-inv-page inv-page">
			<div className="kv-inv-head">
				<div className="kv-inv-head-title">
					<h1>Tồn kho</h1>
					<p>
						{formatNumber(summary.totalSkus)} SKU ·{" "}
						{formatNumber(summary.trackedSkus)} đang theo dõi · {sourceLabel}
						{data.fetchedAt ? ` · ${formatDateTime(data.fetchedAt)}` : ""}
					</p>
				</div>

				<div className="kv-inv-head-tools">
					<div className="kv-inv-search">
						<IconSearch size={18} />
						<input
							type="text"
							value={search}
							onChange={(event) => setSearch(event.target.value)}
							placeholder="Tìm theo tên món, mã hàng, phân loại..."
							aria-label="Tìm sản phẩm tồn kho"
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
					</div>

					<button
						type="button"
						className="btn btn-ghost kv-inv-tool"
						onClick={() => load(true)}
						disabled={refreshing || loading}
					>
						<IconRefresh size={16} className={refreshing ? "spin" : ""} />
						{refreshing ? "Đang tải..." : "Làm mới"}
					</button>

					<Link to="/" className="btn btn-primary kv-inv-add">
						<IconBox size={16} />
						Quầy thu ngân
					</Link>
				</div>
			</div>

			<div className="inv-summary" aria-label="Tóm tắt tồn kho">
				<article className="inv-sum-card is-tracked">
					<span>SKU đang theo dõi</span>
					<strong>{formatNumber(summary.trackedSkus)}</strong>
					<small>{formatNumber(summary.untrackedSkus)} SKU chưa theo dõi</small>
				</article>
				<article className="inv-sum-card is-low">
					<span>Sắp hết hàng</span>
					<strong>{formatNumber(summary.lowStock)}</strong>
					<small>Tồn &gt; 0 và ≤ ngưỡng cảnh báo</small>
				</article>
				<article className="inv-sum-card is-out">
					<span>Đã hết hàng</span>
					<strong>{formatNumber(summary.outOfStock)}</strong>
					<small>Bị chặn thanh toán tại thu ngân</small>
				</article>
				<article className="inv-sum-card is-units">
					<span>Tổng đơn vị tồn</span>
					<strong>{formatNumber(summary.totalUnits)}</strong>
					<small>Chỉ tính SKU đang theo dõi</small>
				</article>
			</div>

			{data.catalogError ? (
				<div className="inline-warning">
					<IconWarning size={15} />
					<span>
						Không tải được thực đơn KiotViet: {data.catalogError} — đang dùng
						danh mục demo.
					</span>
				</div>
			) : null}

			<div className="inv-panel">
				<div className="inv-toolbar">
					<div className="inv-chips" role="tablist" aria-label="Lọc tồn kho">
						{FILTERS.map((option) => (
							<button
								key={option.key}
								type="button"
								role="tab"
								aria-selected={filter === option.key}
								className={`inv-chip ${filter === option.key ? "is-active" : ""}`}
								onClick={() => setFilter(option.key)}
							>
								{option.label}
								<em>{formatNumber(counts[option.key] || 0)}</em>
							</button>
						))}
					</div>
					<span className="inv-hint">
						Chỉ SKU đang theo dõi mới bị trừ kho khi bán. SKU chưa theo dõi
						được bán không giới hạn.
					</span>
				</div>

				{error ? (
					<div className="inline-warning inv-warning">
						<IconWarning size={15} />
						<span>{error}</span>
						<button type="button" className="inv-link-btn" onClick={() => load()}>
							Thử lại
						</button>
					</div>
				) : null}

				{loading ? (
					<div className="inv-loading">
						<span className="spinner spinner-blue" />
						<p>Đang tải danh sách tồn kho...</p>
					</div>
				) : (
					<div className="inv-table-wrap">
						<table className="inv-table">
							<thead>
								<tr>
									<th>Hàng hóa</th>
									<th>Mã hàng · ĐVT</th>
									<th className="num">Giá khách</th>
									<th className="num">Tồn kho</th>
									<th className="num">Ngưỡng cảnh báo</th>
									<th>Trạng thái</th>
									<th>Cập nhật gần nhất</th>
									<th className="num">Thao tác</th>
								</tr>
							</thead>
							<tbody>
								{filtered.map((item) => {
									const status = statusOf(item);
									const editing = isEditing(item);
									const draft = editOf(item);
									const rowBusy = busyId === item.productId;
									const showInputs = item.tracked || editing;
									return (
										<tr
											key={item.productId}
											className={`inv-row is-${status.tone} ${editing ? "is-editing" : ""}`}
										>
											<td>
												<div className="inv-product">
													<strong>{item.familyName || item.name}</strong>
													<span>
														{item.variantCount > 1 && item.label
															? `Phân loại: ${item.label}`
															: item.name && item.name !== item.familyName
																? item.name
																: item.inCatalog
																	? "Sản phẩm trong thực đơn"
																	: "Sản phẩm ngoài thực đơn"}
													</span>
												</div>
											</td>
											<td>
												<div className="inv-code">
													<code>{item.code || "—"}</code>
													<small>{item.unit || "—"}</small>
												</div>
											</td>
											<td className="num">
												{item.customerPrice != null ? (
													formatVnd(item.customerPrice)
												) : (
													<span className="inv-muted">—</span>
												)}
											</td>
											<td className="num">
												{showInputs ? (
													<input
														type="number"
														className={`inv-input ${status.tone === "out" ? "is-out" : ""}`}
														min="0"
														max={MAX_QTY}
														step="1"
														inputMode="numeric"
														aria-label={`Tồn kho ${displayName(item)}`}
														value={draft.stockQty}
														disabled={rowBusy || !canEdit}
														onChange={(event) =>
															changeDraft(item, "stockQty", event.target.value)
														}
													/>
												) : (
													<span className="inv-unlimited">Không giới hạn</span>
												)}
											</td>
											<td className="num">
												{showInputs ? (
													<input
														type="number"
														className="inv-input is-min"
														min="0"
														max={MAX_QTY}
														step="1"
														inputMode="numeric"
														aria-label={`Ngưỡng cảnh báo ${displayName(item)}`}
														value={draft.minStock}
														disabled={rowBusy || !canEdit}
														onChange={(event) =>
															changeDraft(item, "minStock", event.target.value)
														}
													/>
												) : (
													<span className="inv-muted">—</span>
												)}
											</td>
											<td>
												<span className={`inv-status is-${status.tone}`}>
													{status.label}
												</span>
											</td>
											<td>
												<div className="inv-updated">
													{item.updatedAt ? (
														<>
															<span>{formatDateTime(item.updatedAt)}</span>
															<small>
																{roleLabel(item.updatedBy) || "Hệ thống"}
															</small>
														</>
													) : (
														<small>Chưa theo dõi</small>
													)}
												</div>
											</td>
											<td className="num">
												<div className="inv-actions">
													{!canEdit ? (
														<span className="inv-muted">Chỉ xem</span>
													) : editing ? (
														<>
															<button
																type="button"
																className="inv-btn is-primary"
																onClick={() => save(item)}
																disabled={rowBusy || Boolean(busyId)}
															>
																<IconCheck size={14} />
																{rowBusy
																	? "Đang lưu..."
																	: item.tracked
																		? "Lưu"
																		: "Theo dõi"}
															</button>
															<button
																type="button"
																className="inv-btn"
																onClick={() => cancelEdit(item)}
																disabled={rowBusy}
															>
																Hủy
															</button>
														</>
													) : item.tracked ? (
														<>
															<button
																type="button"
																className="inv-btn is-primary"
																disabled
																title="Sửa số tồn để lưu thay đổi"
															>
																<IconCheck size={14} />
																Lưu
															</button>
															<button
																type="button"
																className="inv-btn is-danger"
																onClick={() => untrack(item)}
																disabled={Boolean(busyId)}
															>
																Ngừng
															</button>
														</>
													) : (
														<button
															type="button"
															className="inv-btn is-primary"
															onClick={() => startTrack(item)}
															disabled={Boolean(busyId)}
														>
															<IconBox size={14} />
															Theo dõi tồn
														</button>
													)}
												</div>
											</td>
										</tr>
									);
								})}

								{!filtered.length ? (
									<tr className="inv-empty-row">
										<td colSpan={8}>
											<div className="inv-empty">
												<span className="empty-icon">📦</span>
												<strong>
													{items.length
														? "Không có sản phẩm phù hợp"
														: "Chưa có sản phẩm nào trong thực đơn"}
												</strong>
												<p>
													{items.length
														? "Thử từ khóa khác hoặc chọn lại bộ lọc tồn kho."
														: "Đồng bộ thực đơn KiotViet rồi tải lại trang này."}
												</p>
												{items.length ? (
													<button
														type="button"
														className="btn btn-ghost btn-sm"
														onClick={resetFilters}
													>
														Xóa bộ lọc
													</button>
												) : null}
											</div>
										</td>
									</tr>
								) : null}
							</tbody>
						</table>
					</div>
				)}

				<div className="inv-foot">
					<span>
						Hiển thị <strong>{formatNumber(filtered.length)}</strong> /{" "}
						{formatNumber(items.length)} SKU
					</span>
					<span>
						{filtered.reduce(
							(sum, item) =>
								sum + (item.tracked ? Number(item.stockQty) || 0 : 0),
							0,
						).toLocaleString("vi-VN")}{" "}
						đơn vị trong danh sách đang xem
					</span>
				</div>
			</div>
		</section>
	);
}
