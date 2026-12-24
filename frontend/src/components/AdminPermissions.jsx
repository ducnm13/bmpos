import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../api.js";
import {
	IconCheck,
	IconLock,
	IconRefresh,
	IconUsers,
	IconWarning,
} from "./Icons.jsx";

const ROLE_LABELS = {
	admin: "Quản trị viên",
	manager: "Quản lý",
	staff: "Nhân viên ca",
};

const INVOICE_ACTION_KEYS = [
	"invoices.delete",
	"invoices.edit_payment",
	"invoices.push",
	"invoices.restore",
];

function initialUserId(users) {
	let fromQuery = "";
	try {
		fromQuery = new URLSearchParams(window.location.search).get("user") || "";
	} catch (_error) {
		fromQuery = "";
	}
	if (fromQuery) {
		const found = users.find(user => String(user.id) === String(fromQuery));
		if (found) return found.id;
	}
	const nonAdmin = users.find(user => user.role !== "admin");
	return (nonAdmin || users[0])?.id ?? null;
}

export default function AdminPermissions({
	currentUser,
	onToast,
	onAuthError,
}) {
	const [definitions, setDefinitions] = useState([]);
	const [roleDefaults, setRoleDefaults] = useState({});
	const [users, setUsers] = useState([]);
	const [selectedId, setSelectedId] = useState(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState("");
	const [busyKey, setBusyKey] = useState("");
	const [refreshTick, setRefreshTick] = useState(0);

	const load = useCallback(async () => {
		setLoading(true);
		try {
			const result = await api.getPermissions();
			const list = Array.isArray(result.users) ? result.users : [];
			setDefinitions(Array.isArray(result.permissions) ? result.permissions : []);
			setRoleDefaults(result.roleDefaults || {});
			setUsers(list);
			setSelectedId(previous => {
				if (previous && list.some(user => user.id === previous)) return previous;
				return initialUserId(list);
			});
			setError("");
		} catch (err) {
			if (err.status === 401) onAuthError(err.message);
			else setError(err.message || "Không tải được danh sách phân quyền.");
		} finally {
			setLoading(false);
		}
	}, [onAuthError]);

	useEffect(() => {
		load();
	}, [load, refreshTick]);

	const groups = useMemo(() => {
		const map = new Map();
		for (const def of definitions) {
			const group = def.group || "Khác";
			if (!map.has(group)) map.set(group, []);
			map.get(group).push(def);
		}
		return Array.from(map.entries()).map(([name, items]) => ({
			name,
			items,
		}));
	}, [definitions]);

	const selected =
		users.find(user => user.id === selectedId) || users[0] || null;
	const selectedDefaults = selected
		? roleDefaults[selected.role] || {}
		: {};
	const customCount = selected
		? Object.keys(selected.permissionOverrides || {}).length
		: 0;

	const applyUsers = result => {
		if (result && Array.isArray(result.users)) {
			setUsers(result.users);
			return;
		}
		if (result && result.user) {
			setUsers(previous =>
				previous.map(user =>
					user.id === result.user.id ? result.user : user,
				),
			);
		}
	};

	const updatePermissions = async (user, payload, successMessage) => {
		if (!user || busyKey) return;
		setBusyKey(payload.key || "reset");
		setError("");
		try {
			const result = await api.updateUserPermissions(user.id, payload.body);
			applyUsers(result);
			onToast?.({
				type: "success",
				title: "Đã cập nhật quyền",
				message: successMessage,
			});
		} catch (err) {
			if (err.status === 401) onAuthError(err.message);
			else if (err.status === 403) {
				setError(err.message || "Bạn không có quyền thực hiện thao tác này.");
			} else {
				onToast?.({
					type: "error",
					title: "Không cập nhật được quyền",
					message: err.message || "Vui lòng thử lại.",
				});
			}
		} finally {
			setBusyKey("");
		}
	};

	const togglePermission = async (user, def) => {
		if (!user || user.role === "admin" || def.adminOnly || busyKey) return;
		const current = Boolean(user.permissions && user.permissions[def.key]);
		const next = !current;
		const defaults = roleDefaults[user.role] || {};
		const overrides = { ...(user.permissionOverrides || {}) };
		const setOverride = (key, value) => {
			if (Boolean(defaults[key]) === value) delete overrides[key];
			else overrides[key] = value;
		};
		setOverride(def.key, next);
		// Quyền thao tác hóa đơn cần đi kèm quyền xem danh sách hóa đơn.
		if (next && INVOICE_ACTION_KEYS.includes(def.key)) {
			if (!user.permissions?.["invoices.view"]) {
				setOverride("invoices.view", true);
			}
		}
		if (def.key === "invoices.view" && !next) {
			for (const actionKey of INVOICE_ACTION_KEYS) {
				if (user.permissions?.[actionKey]) setOverride(actionKey, false);
			}
		}
		await updatePermissions(
			user,
			{ key: def.key, body: { overrides } },
			`${user.displayName} (@${user.username}): ${def.label} — ${next ? "BẬT" : "TẮT"}`,
		);
	};

	const resetPermissions = async user => {
		if (!user || user.role === "admin" || busyKey) return;
		await updatePermissions(
			user,
			{ key: "reset", body: { reset: true } },
			`${user.displayName} (@${user.username}) đã trở về quyền mặc định theo vai trò ${ROLE_LABELS[user.role] || user.role}.`,
		);
	};

	return (
		<section className="admin-permissions-page">
			<div className="admin-title-row users-title-row">
				<div>
					<h1>Phân quyền người dùng</h1>
					<p>
						Bật/tắt từng chức năng cho từng tài khoản. Quản trị viên luôn có
						toàn quyền; thay đổi có hiệu lực ngay ở lần gọi API kế tiếp.
					</p>
				</div>
				<div className="admin-controls">
					<button
						type="button"
						className="btn btn-ghost btn-sm"
						onClick={() => setRefreshTick(value => value + 1)}
						disabled={loading || Boolean(busyKey)}
					>
						<IconRefresh size={16} className={loading ? "spin" : ""} />
						{loading ? "Đang tải..." : "Làm mới"}
					</button>
				</div>
			</div>

			{error ? (
				<div className="inline-warning" role="alert">
					<IconWarning size={15} />
					<span>{error}</span>
				</div>
			) : null}

			{loading && !users.length ? (
				<section className="panel users-panel">
					<div className="users-empty">
						<span className="spinner spinner-blue" />
						<p>Đang tải cấu hình phân quyền...</p>
					</div>
				</section>
			) : (
				<div className="perm-layout">
					<aside className="panel perm-users-panel">
						<div className="perm-panel-head">
							<h2>
								<IconUsers size={17} /> Tài khoản
							</h2>
							<span>{users.length}</span>
						</div>
						<div
							className="perm-user-list"
							role="listbox"
							aria-label="Chọn tài khoản cần phân quyền"
						>
							{users.map(user => {
								const active = selected && user.id === selected.id;
								const enabledCount = Object.values(
									user.permissions || {},
								).filter(Boolean).length;
								return (
									<button
										key={user.id}
										type="button"
										role="option"
										aria-selected={active}
										className={`perm-user-item ${active ? "is-active" : ""} ${user.isActive ? "" : "is-locked"}`}
										onClick={() => {
											setSelectedId(user.id);
											if (error) setError("");
										}}
										disabled={Boolean(busyKey)}
									>
										<span className="perm-user-avatar" aria-hidden="true">
											{(user.displayName || user.username || "?")
												.charAt(0)
												.toUpperCase()}
										</span>
										<span className="perm-user-info">
											<strong>{user.displayName}</strong>
											<small>
												@{user.username} ·{" "}
												{ROLE_LABELS[user.role] || user.roleLabel}
											</small>
										</span>
										<span className="perm-user-count">
											{user.role === "admin"
												? "Toàn quyền"
												: `${enabledCount} quyền`}
										</span>
									</button>
								);
							})}
						</div>
					</aside>

					<section className="panel perm-detail-panel">
						{selected ? (
							<>
								<header className="perm-detail-head">
									<div>
										<h2>
											{selected.displayName}{" "}
											<span>@{selected.username}</span>
										</h2>
										<p>
											Vai trò: {ROLE_LABELS[selected.role] || selected.role}
											{selected.role === "admin"
												? " · Toàn quyền hệ thống"
												: customCount
													? ` · ${customCount} tùy chỉnh riêng so với mặc định`
													: " · Đang dùng quyền mặc định theo vai trò"}
											{!selected.isActive ? " · Tài khoản đã khóa" : ""}
										</p>
									</div>
									{selected.role !== "admin" ? (
										<button
											type="button"
											className="btn btn-ghost btn-sm"
											onClick={() => resetPermissions(selected)}
											disabled={Boolean(busyKey) || customCount === 0}
											title="Xóa các tùy chỉnh riêng, trở về quyền mặc định của vai trò"
										>
											<IconRefresh size={15} />
											Khôi phục mặc định
										</button>
									) : null}
								</header>

								{selected.role === "admin" ? (
									<div className="perm-admin-note">
										<IconLock size={15} />
										<span>
											Tài khoản Quản trị viên luôn có toàn bộ quyền và không
											thể bị tắt quyền để tránh khóa mất hệ thống.
										</span>
									</div>
								) : null}

								<div className="perm-groups">
									{groups.map(group => (
										<div className="perm-group" key={group.name}>
											<h3>{group.name}</h3>
											<div className="perm-rows">
												{group.items.map(def => {
													const checked =
														selected.role === "admin" ||
														Boolean(
															selected.permissions &&
																selected.permissions[def.key],
														);
													const isCustom =
														selected.role !== "admin" &&
														Object.prototype.hasOwnProperty.call(
															selected.permissionOverrides || {},
															def.key,
														) &&
														Boolean(selected.permissionOverrides[def.key]) !==
															Boolean(selectedDefaults[def.key]);
													const disabled =
														selected.role === "admin" ||
														def.adminOnly ||
														Boolean(busyKey);
													const saving =
														busyKey === def.key || busyKey === "reset";
													return (
														<div
															className={`perm-row ${checked ? "is-on" : ""} ${def.adminOnly ? "is-locked" : ""}`}
															key={def.key}
														>
															<div className="perm-row-text">
																<strong>
																	{def.label}
																	{isCustom ? (
																		<span className="perm-custom-tag">
																			<IconCheck size={11} /> Tùy chỉnh
																		</span>
																	) : null}
																	{def.adminOnly ? (
																		<span className="perm-locked-tag">
																			<IconLock size={11} /> Chỉ QTV
																		</span>
																	) : null}
																</strong>
																<p>{def.description}</p>
															</div>
															<button
																type="button"
																role="switch"
																aria-checked={checked}
																aria-label={`${def.label} cho ${selected.displayName}`}
																data-permission={def.key}
																className={`perm-switch ${checked ? "is-on" : ""} ${saving ? "is-busy" : ""}`}
																onClick={() =>
																	togglePermission(selected, def)
																}
																disabled={disabled}
																title={
																	selected.role === "admin"
																		? "Quản trị viên luôn có toàn quyền"
																		: def.adminOnly
																			? "Chỉ quản trị viên mới có quyền này"
																			: checked
																				? "Đang bật — bấm để tắt"
																				: "Đang tắt — bấm để bật"
																}
															>
																<span />
															</button>
														</div>
													);
												})}
											</div>
										</div>
									))}
								</div>
							</>
						) : (
							<div className="users-empty">
								<IconUsers size={34} />
								<strong>Chưa có tài khoản</strong>
								<p>Hãy tạo tài khoản trong mục Người dùng trước.</p>
							</div>
						)}
					</section>
				</div>
			)}
		</section>
	);
}
