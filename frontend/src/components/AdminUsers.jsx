import { useCallback, useEffect, useState } from "react";
import { api, setAdminToken } from "../api.js";
import { formatDateTime } from "../utils/format.js";
import {
	IconCheck,
	IconClose,
	IconEdit,
	IconEye,
	IconEyeOff,
	IconLock,
	IconPlus,
	IconRefresh,
	IconTrash,
	IconUsers,
	IconWarning,
} from "./Icons.jsx";

const ROLE_OPTIONS = [
	{
		key: "staff",
		label: "Nhân viên ca",
		note: "Bán hàng tại quầy, in hóa đơn, xem báo cáo cuối ngày",
	},
	{
		key: "manager",
		label: "Quản lý",
		note: "Xem/hủy hóa đơn, xuất báo cáo, đẩy KiotViet",
	},
	{
		key: "admin",
		label: "Quản trị viên",
		note: "Toàn quyền hệ thống, cấu hình và quản lý người dùng",
	},
];

const ROLE_LABELS = Object.fromEntries(
	ROLE_OPTIONS.map(option => [option.key, option.label]),
);

const EMPTY_FORM = {
	username: "",
	displayName: "",
	role: "staff",
	password: "",
	note: "",
	isActive: true,
};

export default function AdminUsers({
	currentUser,
	onToast,
	onAuthError,
	onCurrentUserChange,
}) {
	const [users, setUsers] = useState([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState("");
	const [refreshTick, setRefreshTick] = useState(0);
	const [formOpen, setFormOpen] = useState(false);
	const [editing, setEditing] = useState(null);
	const [form, setForm] = useState(EMPTY_FORM);
	const [formError, setFormError] = useState("");
	const [saving, setSaving] = useState(false);
	const [showPassword, setShowPassword] = useState(false);
	const [busyId, setBusyId] = useState("");

	const applyUsers = useCallback(result => {
		if (result && Array.isArray(result.users)) {
			setUsers(result.users);
			return;
		}
		setRefreshTick(value => value + 1);
	}, []);

	const load = useCallback(async () => {
		setLoading(true);
		try {
			const result = await api.getUsers();
			setUsers(Array.isArray(result.users) ? result.users : []);
			setError("");
		} catch (err) {
			if (err.status === 401) onAuthError(err.message);
			else setError(err.message || "Không tải được danh sách người dùng.");
		} finally {
			setLoading(false);
		}
	}, [onAuthError]);

	useEffect(() => {
		load();
	}, [load, refreshTick]);

	const openCreate = () => {
		setEditing(null);
		setForm(EMPTY_FORM);
		setFormError("");
		setShowPassword(false);
		setFormOpen(true);
	};

	const openEdit = user => {
		setEditing(user);
		setForm({
			username: user.username || "",
			displayName: user.displayName || "",
			role: user.role || "staff",
			password: "",
			note: user.note || "",
			isActive: Boolean(user.isActive),
		});
		setFormError("");
		setShowPassword(false);
		setFormOpen(true);
	};

	const closeForm = () => {
		if (saving) return;
		setFormOpen(false);
		setEditing(null);
		setForm(EMPTY_FORM);
		setFormError("");
	};

	useEffect(() => {
		if (!formOpen) return undefined;
		const onKeyDown = event => {
			if (event.key === "Escape" && !saving) closeForm();
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [formOpen, saving]);

	const updateForm = (field, value) => {
		setForm(previous => ({ ...previous, [field]: value }));
		if (formError) setFormError("");
	};

	const submitForm = async event => {
		event?.preventDefault?.();
		if (saving) return;
		const username = form.username.trim().toLowerCase();
		const displayName = form.displayName.trim();
		const password = String(form.password || "");
		if (!displayName) {
			setFormError("Vui lòng nhập tên nhân viên.");
			return;
		}
		if (!username) {
			setFormError("Vui lòng nhập tên đăng nhập.");
			return;
		}
		if (!editing && password.length < 6) {
			setFormError("Mật khẩu cần tối thiểu 6 ký tự.");
			return;
		}
		if (editing && password && password.length < 6) {
			setFormError(
				"Mật khẩu mới cần tối thiểu 6 ký tự (hoặc để trống nếu không đổi).",
			);
			return;
		}
		setSaving(true);
		setFormError("");
		try {
			const payload = {
				username,
				displayName,
				role: form.role,
				note: form.note,
				isActive: Boolean(form.isActive),
			};
			if (password) payload.password = password;
			const result = editing
				? await api.updateUser(editing.id, payload)
				: await api.createUser(payload);
			applyUsers(result);
			if (result.token) {
				// Token mới khi admin tự đổi mật khẩu / tên đăng nhập của chính mình.
				// Giữ nguyên kiểu lưu hiện tại (localStorage nếu đang ghi nhớ đăng nhập).
				setAdminToken(result.token);
			}
			if (
				result.user &&
				currentUser &&
				Number(result.user.id) === Number(currentUser.id) &&
				onCurrentUserChange
			) {
				onCurrentUserChange(result.user);
			}
			onToast?.({
				type: "success",
				title: editing ? "Đã cập nhật người dùng" : "Đã tạo tài khoản",
				message: `${displayName}${username ? ` (@${username})` : ""} · ${ROLE_LABELS[form.role] || form.role}`,
			});
			setFormOpen(false);
			setEditing(null);
			setForm(EMPTY_FORM);
		} catch (err) {
			if (err.status === 401) onAuthError(err.message);
			else setFormError(err.message || "Không lưu được người dùng.");
		} finally {
			setSaving(false);
		}
	};

	const toggleActive = async user => {
		if (busyId) return;
		setBusyId(`toggle-${user.id}`);
		try {
			const result = await api.updateUser(user.id, {
				isActive: !user.isActive,
			});
			applyUsers(result);
			onToast?.({
				type: "success",
				title: result.user.isActive
					? "Đã mở khóa tài khoản"
					: "Đã khóa tài khoản",
				message: `${user.displayName} (@${user.username})`,
			});
		} catch (err) {
			if (err.status === 401) onAuthError(err.message);
			else
				onToast?.({
					type: "error",
					title: "Không đổi được trạng thái",
					message: err.message,
				});
		} finally {
			setBusyId("");
		}
	};

	const removeUser = async user => {
		if (busyId) return;
		if (
			!window.confirm(
				`Xóa tài khoản "${user.displayName}" (@${user.username})?\n\nTài khoản sẽ không thể đăng nhập nữa. Hóa đơn cũ vẫn giữ nguyên tên nhân viên đã bán.`,
			)
		) {
			return;
		}
		setBusyId(`delete-${user.id}`);
		try {
			const result = await api.deleteUser(user.id);
			applyUsers(result);
			onToast?.({
				type: "success",
				title: "Đã xóa người dùng",
				message: `${user.displayName} (@${user.username})`,
			});
		} catch (err) {
			if (err.status === 401) onAuthError(err.message);
			else
				onToast?.({
					type: "error",
					title: "Không xóa được người dùng",
					message: err.message,
				});
		} finally {
			setBusyId("");
		}
	};

	const counts = {
		total: users.length,
		active: users.filter(user => user.isActive).length,
		admin: users.filter(user => user.role === "admin").length,
		manager: users.filter(user => user.role === "manager").length,
		staff: users.filter(user => user.role === "staff").length,
	};
	const roleOptions =
		currentUser?.role === "admin"
			? ROLE_OPTIONS
			: ROLE_OPTIONS.filter(option => option.key !== "admin");

	return (
		<section className="admin-users-page">
			<div className="admin-title-row users-title-row">
				<div>
					<h1>Quản lý người dùng</h1>
				</div>
				<div className="admin-controls">
					<button
						type="button"
						className="btn btn-ghost btn-sm"
						onClick={() => setRefreshTick(value => value + 1)}
						disabled={loading}
					>
						<IconRefresh size={16} className={loading ? "spin" : ""} />
						{loading ? "Đang tải..." : "Làm mới"}
					</button>
					<button
						type="button"
						className="btn btn-primary btn-sm"
						onClick={openCreate}
					>
						<IconPlus size={17} />
						Thêm nhân viên
					</button>
				</div>
			</div>

			<div className="users-stats" aria-label="Thống kê tài khoản">
				<article className="users-stat">
					<span>Tổng tài khoản</span>
					<strong>{counts.total}</strong>
					<small>{counts.active} đang hoạt động</small>
				</article>
				<article className="users-stat is-admin">
					<span>Quản trị viên</span>
					<strong>{counts.admin}</strong>
					<small>Toàn quyền hệ thống</small>
				</article>
				<article className="users-stat is-manager">
					<span>Quản lý</span>
					<strong>{counts.manager}</strong>
					<small>Hóa đơn · báo cáo · đẩy KiotViet</small>
				</article>
				<article className="users-stat is-staff">
					<span>Nhân viên ca</span>
					<strong>{counts.staff}</strong>
					<small>Bán hàng tại quầy</small>
				</article>
			</div>

			{error ? (
				<div className="inline-warning" role="alert">
					<IconWarning size={15} />
					<span>{error}</span>
				</div>
			) : null}

			<section className="panel users-panel">
				<div className="panel-head">
					<div>
						<h2>
							<IconUsers size={18} /> Danh sách tài khoản
						</h2>
					</div>
					<span className="status-pill is-online">
						{counts.active} hoạt động
					</span>
				</div>

				{loading && !users.length ? (
					<div className="users-empty">
						<span className="spinner spinner-blue" />
						<p>Đang tải danh sách người dùng...</p>
					</div>
				) : users.length ? (
					<div className="users-list">
						{users.map(user => {
							const isSelf =
								currentUser && Number(currentUser.id) === Number(user.id);
							const lockedAdmin =
								user.role === "admin" && currentUser?.role !== "admin";
							const busy = busyId.endsWith(`-${user.id}`);
							return (
								<article
									key={user.id}
									className={`user-card role-${user.role} ${user.isActive ? "" : "is-locked"}`}
								>
									<div className="user-avatar" aria-hidden="true">
										{(user.displayName || user.username || "?")
											.charAt(0)
											.toUpperCase()}
									</div>
									<div className="user-main">
										<div className="user-name-row">
											<strong>{user.displayName}</strong>
											<span className="user-username">@{user.username}</span>
											{isSelf ? (
												<span className="user-self-tag">Đang đăng nhập</span>
											) : null}
										</div>
										<div className="user-tags">
											<span className={`user-role role-${user.role}`}>
												{ROLE_LABELS[user.role] || user.roleLabel}
											</span>
											<span
												className={`user-status ${user.isActive ? "is-active" : "is-locked"}`}
											>
												{user.isActive ? "Đang hoạt động" : "Đã khóa"}
											</span>
											{user.note ? (
												<span className="user-note">{user.note}</span>
											) : null}
										</div>
										<div className="user-meta">
											<span>
												Đăng nhập gần nhất:{" "}
												{user.lastLoginAt
													? formatDateTime(user.lastLoginAt)
													: "chưa đăng nhập"}
											</span>
											{user.createdAt ? (
												<span>Tạo: {formatDateTime(user.createdAt)}</span>
											) : null}
										</div>
									</div>
									<div className="user-actions">
										<button
											type="button"
											className="btn btn-ghost btn-sm"
											onClick={() => openEdit(user)}
											disabled={Boolean(busyId) || lockedAdmin}
											title={
												lockedAdmin
													? "Chỉ quản trị viên mới sửa được tài khoản quản trị viên"
													: "Sửa tên, vai trò, mật khẩu"
											}
										>
											<IconEdit size={15} />
											Sửa
										</button>
										<button
											type="button"
											className="btn btn-ghost btn-sm"
											onClick={() => toggleActive(user)}
											disabled={busy || isSelf || lockedAdmin}
											title={
												isSelf
													? "Không thể tự khóa tài khoản đang đăng nhập"
													: lockedAdmin
														? "Chỉ quản trị viên mới thao tác được tài khoản quản trị viên"
														: user.isActive
															? "Khóa đăng nhập"
															: "Mở khóa đăng nhập"
											}
										>
											<IconLock size={15} />
											{user.isActive ? "Khóa" : "Mở khóa"}
										</button>
										<button
											type="button"
											className="btn btn-ghost btn-sm btn-danger-ghost"
											onClick={() => removeUser(user)}
											disabled={busy || isSelf || lockedAdmin}
											title={
												isSelf
													? "Không thể xóa tài khoản đang đăng nhập"
													: lockedAdmin
														? "Chỉ quản trị viên mới xóa được tài khoản quản trị viên"
														: "Xóa tài khoản"
											}
										>
											<IconTrash size={15} />
											Xóa
										</button>
									</div>
								</article>
							);
						})}
					</div>
				) : (
					<div className="users-empty">
						<IconUsers size={34} />
						<strong>Chưa có tài khoản</strong>
						<p>Bấm “Thêm nhân viên” để tạo tài khoản đầu tiên.</p>
					</div>
				)}
			</section>

			{formOpen ? (
				<div
					className="modal-overlay users-modal-overlay"
					role="dialog"
					aria-modal="true"
					aria-label={editing ? "Sửa người dùng" : "Thêm nhân viên"}
				>
					<form
						className="users-modal"
						onSubmit={submitForm}
						autoComplete="off"
					>
						<header className="users-modal-head">
							<div>
								<h2>{editing ? "Sửa người dùng" : "Thêm nhân viên"}</h2>
							</div>
							<button
								type="button"
								className="modal-close"
								onClick={closeForm}
								aria-label="Đóng"
								disabled={saving}
							>
								<IconClose size={18} />
							</button>
						</header>

						<div className="users-modal-body">
							<div className="field">
								<label htmlFor="user-display-name">
									Tên nhân viên{" "}
									<span className="field-hint">
										Hiển thị trên đơn, báo cáo, menu
									</span>
								</label>
								<input
									id="user-display-name"
									className="text-input"
									value={form.displayName}
									onChange={event =>
										updateForm("displayName", event.target.value)
									}
									placeholder="VD: Nguyễn Văn A · Ca sáng"
									maxLength={120}
									autoFocus
									disabled={saving}
								/>
							</div>

							<div className="users-modal-grid">
								<div className="field">
									<label htmlFor="user-username">
										Tên đăng nhập{" "}
										<span className="field-hint">
											chữ thường không dấu, 3–40 ký tự
										</span>
									</label>
									<input
										id="user-username"
										className="text-input"
										value={form.username}
										onChange={event =>
											updateForm(
												"username",
												event.target.value.toLowerCase().replace(/\s+/g, ""),
											)
										}
										placeholder="VD: ca_sang01"
										autoCapitalize="none"
										autoCorrect="off"
										spellCheck={false}
										disabled={saving}
									/>
								</div>
								<div className="field">
									<label htmlFor="user-role">Vai trò</label>
									<select
										id="user-role"
										className="text-input"
										value={form.role}
										onChange={event => updateForm("role", event.target.value)}
										disabled={saving}
									>
										{roleOptions.map(option => (
											<option key={option.key} value={option.key}>
												{option.label} — {option.note}
											</option>
										))}
									</select>
								</div>
							</div>

							<div className="field">
								<label htmlFor="user-password">
									Mật khẩu{" "}
									<span className="field-hint">
										{editing
											? "Để trống nếu không đổi mật khẩu"
											: "Tối thiểu 6 ký tự"}
									</span>
								</label>
								<div className="users-password-field">
									<input
										id="user-password"
										className="text-input"
										type={showPassword ? "text" : "password"}
										value={form.password}
										onChange={event =>
											updateForm("password", event.target.value)
										}
										placeholder={
											editing ? "Không đổi mật khẩu" : "Nhập mật khẩu"
										}
										autoComplete="new-password"
										disabled={saving}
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
							</div>

							<div className="field">
								<label htmlFor="user-note">
									Ca làm việc / ghi chú{" "}
									<span className="field-hint">không bắt buộc</span>
								</label>
								<input
									id="user-note"
									className="text-input"
									value={form.note}
									onChange={event => updateForm("note", event.target.value)}
									placeholder="VD: Ca sáng 6:00–14:00"
									maxLength={255}
									disabled={saving}
								/>
							</div>

							<div className="switch-row users-active-row">
								<div>
									<span className="switch-title">Cho phép đăng nhập</span>
									<p className="switch-desc">
										Tắt để khóa tài khoản mà vẫn giữ lại thông tin nhân viên.
									</p>
								</div>
								<button
									type="button"
									role="switch"
									aria-checked={form.isActive}
									className={`switch ${form.isActive ? "is-on" : ""}`}
									onClick={() => updateForm("isActive", !form.isActive)}
									disabled={saving}
								>
									<span />
								</button>
							</div>

							{formError ? (
								<div className="login-error" role="alert">
									<IconWarning size={15} />
									<span>{formError}</span>
								</div>
							) : null}
						</div>

						<footer className="users-modal-foot">
							<button
								type="button"
								className="btn btn-ghost"
								onClick={closeForm}
								disabled={saving}
							>
								Hủy
							</button>
							<button
								type="submit"
								className="btn btn-primary"
								disabled={saving}
							>
								{saving ? (
									<>
										<span className="spinner spinner-white" /> Đang lưu...
									</>
								) : (
									<>
										<IconCheck size={17} />{" "}
										{editing ? "Lưu thay đổi" : "Tạo tài khoản"}
									</>
								)}
							</button>
						</footer>
					</form>
				</div>
			) : null}
		</section>
	);
}
