"use strict";

/**
 * MySQL data layer for BẢO MINH LEGACY POS.
 *
 * - Kết nối qua DATABASE_URL (backend/.env).
 * - Tự tạo database + bảng nếu chưa có (CREATE DATABASE / CREATE TABLE).
 * - Lưu hóa đơn, bàn/thẻ, mã khuyến mãi và cấu hình ngân hàng (VietQR).
 * - Nếu MySQL không sẵn sàng, server vẫn chạy với kho JSON cũ (fallback).
 */

const fs = require("fs");
const path = require("path");

let mysql = null;
try {
	mysql = require("mysql2/promise");
} catch (_error) {
	mysql = null;
}

const ROOT_DIR = __dirname;
const ENV_PATH = path.join(ROOT_DIR, ".env");

function loadEnvFile() {
	if (typeof process.loadEnvFile === "function") {
		try {
			process.loadEnvFile(ENV_PATH);
			return;
		} catch (_error) {
			/* .env optional */
		}
	}
	// Fallback parser cho Node cũ hơn.
	try {
		const raw = fs.readFileSync(ENV_PATH, "utf8");
		for (const line of raw.split(/\r?\n/)) {
			const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
			if (!match) continue;
			let value = match[2].trim();
			if (
				(value.startsWith('"') && value.endsWith('"')) ||
				(value.startsWith("'") && value.endsWith("'"))
			) {
				value = value.slice(1, -1);
			}
			if (process.env[match[1]] === undefined) process.env[match[1]] = value;
		}
	} catch (_error) {
		/* .env optional */
	}
}

loadEnvFile();

const DEFAULT_DATABASE_URL = "mysql://root@localhost:3306/bm_pos";

let pool = null;
let available = false;
let lastError = "";
let databaseName = "";

function parseDatabaseUrl() {
	const raw = process.env.DATABASE_URL || DEFAULT_DATABASE_URL;
	const url = new URL(raw);
	return {
		raw,
		host: url.hostname || "localhost",
		port: Number(url.port || 3306) || 3306,
		user: decodeURIComponent(url.username || "root"),
		password: decodeURIComponent(url.password || ""),
		database: decodeURIComponent(url.pathname.replace(/^\//, "")) || "bm_pos",
	};
}

const SCHEMA_SQL = [
	`CREATE TABLE IF NOT EXISTS app_settings (
		setting_key VARCHAR(64) NOT NULL PRIMARY KEY,
		setting_value JSON NOT NULL,
		updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
	) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
	`CREATE TABLE IF NOT EXISTS dining_tables (
		id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
		name VARCHAR(80) NOT NULL,
		code VARCHAR(40) NOT NULL,
		kind ENUM('table','takeaway','delivery') NOT NULL DEFAULT 'table',
		sort_order INT NOT NULL DEFAULT 0,
		is_active TINYINT(1) NOT NULL DEFAULT 1,
		created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
		updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
		UNIQUE KEY uniq_table_code (code)
	) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
	`CREATE TABLE IF NOT EXISTS promo_codes (
		id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
		code VARCHAR(40) NOT NULL,
		name VARCHAR(160) NOT NULL DEFAULT '',
		discount_type ENUM('percent','amount') NOT NULL DEFAULT 'percent',
		discount_value DECIMAL(12,2) NOT NULL DEFAULT 0,
		min_order INT NOT NULL DEFAULT 0,
		max_discount INT NOT NULL DEFAULT 0,
		is_active TINYINT(1) NOT NULL DEFAULT 1,
		usage_limit INT NOT NULL DEFAULT 0,
		used_count INT NOT NULL DEFAULT 0,
		starts_at DATETIME NULL,
		ends_at DATETIME NULL,
		created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
		updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
		UNIQUE KEY uniq_promo_code (code)
	) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
	`CREATE TABLE IF NOT EXISTS product_inventory (
		product_id VARCHAR(64) NOT NULL PRIMARY KEY,
		product_code VARCHAR(80) NOT NULL DEFAULT '',
		product_name VARCHAR(255) NOT NULL DEFAULT '',
		unit VARCHAR(40) NOT NULL DEFAULT '',
		stock_qty INT NOT NULL DEFAULT 0,
		min_stock INT NOT NULL DEFAULT 5,
		track_stock TINYINT(1) NOT NULL DEFAULT 1,
		updated_by VARCHAR(20) NOT NULL DEFAULT '',
		updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
		KEY idx_inv_updated (updated_at)
	) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
	`CREATE TABLE IF NOT EXISTS invoices (
		id CHAR(36) NOT NULL PRIMARY KEY,
		code VARCHAR(80) NOT NULL,
		kiotviet_code VARCHAR(80) NOT NULL DEFAULT '',
		month_key CHAR(7) NOT NULL,
		created_at DATETIME(3) NOT NULL,
		table_id INT NULL,
		table_name VARCHAR(80) NOT NULL DEFAULT '',
		payment_method VARCHAR(20) NOT NULL DEFAULT 'cash',
		payment_status VARCHAR(20) NOT NULL DEFAULT 'paid',
		promo_code VARCHAR(40) NOT NULL DEFAULT '',
		promo_discount INT NOT NULL DEFAULT 0,
		base_total INT NOT NULL DEFAULT 0,
		discount_base INT NOT NULL DEFAULT 0,
		base_after_discount INT NOT NULL DEFAULT 0,
		customer_goods INT NOT NULL DEFAULT 0,
		customer_discount INT NOT NULL DEFAULT 0,
		customer_total INT NOT NULL DEFAULT 0,
		partner_share INT NOT NULL DEFAULT 0,
		source VARCHAR(20) NOT NULL DEFAULT 'local',
		item_count INT NOT NULL DEFAULT 0,
		payload JSON NOT NULL,
		deleted_at DATETIME(3) NULL,
		deleted_by VARCHAR(20) NOT NULL DEFAULT '',
		delete_reason VARCHAR(255) NOT NULL DEFAULT '',
		KEY idx_month (month_key, created_at),
		KEY idx_created (created_at),
		KEY idx_table (table_id)
	) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
	`CREATE TABLE IF NOT EXISTS invoice_counters (
		name VARCHAR(32) NOT NULL PRIMARY KEY,
		value BIGINT NOT NULL DEFAULT 0
	) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
	`CREATE TABLE IF NOT EXISTS app_users (
		id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
		username VARCHAR(64) NOT NULL,
		display_name VARCHAR(120) NOT NULL,
		password_hash VARCHAR(255) NOT NULL,
		role ENUM('admin','manager','staff') NOT NULL DEFAULT 'staff',
		is_active TINYINT(1) NOT NULL DEFAULT 1,
		note VARCHAR(255) NOT NULL DEFAULT '',
		permissions JSON NULL,
		last_login_at DATETIME(3) NULL,
		password_changed_at DATETIME(3) NULL,
		created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
		updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
		UNIQUE KEY uniq_app_user_username (username)
	) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

async function ensureUserColumns() {
	// Nâng cấp DB cũ: thêm cột quyền riêng theo tài khoản (idempotent).
	const [columns] = await pool.query("SHOW COLUMNS FROM app_users");
	const names = new Set(columns.map(column => column.Field));
	if (!names.has("permissions")) {
		await pool.query(
			"ALTER TABLE app_users ADD COLUMN permissions JSON NULL AFTER note",
		);
	}
}

async function ensureInvoiceColumns() {
	// Nâng cấp DB cũ: thêm cột xóa mềm (idempotent).
	const [columns] = await pool.query("SHOW COLUMNS FROM invoices");
	const names = new Set(columns.map(column => column.Field));
	if (!names.has("deleted_at")) {
		await pool.query(
			"ALTER TABLE invoices ADD COLUMN deleted_at DATETIME(3) NULL AFTER payload",
		);
	}
	if (!names.has("deleted_by")) {
		await pool.query(
			"ALTER TABLE invoices ADD COLUMN deleted_by VARCHAR(20) NOT NULL DEFAULT '' AFTER deleted_at",
		);
	}
	if (!names.has("delete_reason")) {
		await pool.query(
			"ALTER TABLE invoices ADD COLUMN delete_reason VARCHAR(255) NOT NULL DEFAULT '' AFTER deleted_by",
		);
	}
}

async function initDatabase() {
	if (!mysql) {
		lastError = "Chưa cài mysql2 (npm install mysql2 trong backend).";
		available = false;
		return { available: false, error: lastError };
	}

	const settings = parseDatabaseUrl();
	databaseName = settings.database;

	try {
		// Kết nối không chọn database để tạo database nếu chưa có.
		const admin = await mysql.createConnection({
			host: settings.host,
			port: settings.port,
			user: settings.user,
			password: settings.password,
			connectTimeout: 8000,
		});
		await admin.query(
			`CREATE DATABASE IF NOT EXISTS \`${databaseName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
		);
		await admin.end();

		pool = mysql.createPool({
			host: settings.host,
			port: settings.port,
			user: settings.user,
			password: settings.password,
			database: databaseName,
			waitForConnections: true,
			connectionLimit: 10,
			queueLimit: 0,
			charset: "utf8mb4",
			dateStrings: false,
			timezone: "Z",
		});

		for (const statement of SCHEMA_SQL) {
			await pool.query(statement);
		}

		await ensureInvoiceColumns();
		await ensureUserColumns();
		await seedDefaults();
		await seedInvoiceCounter();
		await ensureCombinedInvoiceCodes();
		available = true;
		lastError = "";
		return { available: true, database: databaseName };
	} catch (error) {
		available = false;
		lastError = error.message;
		console.warn(`[db] MySQL không khả dụng: ${error.message}`);
		return { available: false, error: error.message };
	}
}

async function seedDefaults() {
	// Bàn/thẻ mặc định theo sơ đồ FNB: Mang về, Giao đi, THẺ 01…THẺ 30.
	const [rows] = await pool.query(
		"SELECT COUNT(*) AS count FROM dining_tables",
	);
	if (Number(rows[0] && rows[0].count) > 0) return;

	const seeds = [
		{ name: "Mang về", code: "TAKEAWAY", kind: "takeaway", sort: 0 },
		{ name: "Giao đi", code: "DELIVERY", kind: "delivery", sort: 1 },
	];
	for (let index = 1; index <= 30; index += 1) {
		seeds.push({
			name: `THẺ ${String(index).padStart(2, "0")}`,
			code: `THE${String(index).padStart(2, "0")}`,
			kind: "table",
			sort: 10 + index,
		});
	}

	for (const item of seeds) {
		await pool.query(
			`INSERT INTO dining_tables (name, code, kind, sort_order, is_active)
			 VALUES (?, ?, ?, ?, 1)`,
			[item.name, item.code, item.kind, item.sort],
		);
	}

	await setSetting("bank", {
		enabled: false,
		bankId: "",
		bankName: "",
		accountNo: "",
		accountName: "",
		template: "compact2",
		addInfoPrefix: "BML",
	});
}

function isAvailable() {
	return available && pool;
}

async function query(sql, params = []) {
	if (!pool) throw new Error("MySQL chưa sẵn sàng.");
	return pool.query(sql, params);
}

/* ------------------------------- Users ------------------------------- */

function isoDate(value) {
	if (!value) return null;
	if (value instanceof Date) return value.toISOString();
	const parsed = new Date(value);
	return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function parsePermissionsColumn(raw) {
	if (raw == null) return {};
	if (typeof raw === "string") {
		try {
			const parsed = JSON.parse(raw);
			return parsed && typeof parsed === "object" && !Array.isArray(parsed)
				? parsed
				: {};
		} catch (_error) {
			return {};
		}
	}
	return typeof raw === "object" && !Array.isArray(raw) ? raw : {};
}

function mapUserRow(row, { includeSecret = false } = {}) {
	if (!row) return null;
	const user = {
		id: Number(row.id),
		username: String(row.username || ""),
		displayName: String(row.display_name || ""),
		role: ["admin", "manager", "staff"].includes(row.role) ? row.role : "staff",
		isActive: Boolean(row.is_active),
		note: String(row.note || ""),
		permissions: parsePermissionsColumn(row.permissions),
		lastLoginAt: isoDate(row.last_login_at),
		createdAt: isoDate(row.created_at),
		updatedAt: isoDate(row.updated_at),
	};
	if (includeSecret) {
		user.passwordHash = String(row.password_hash || "");
		user.passwordChangedAt = isoDate(row.password_changed_at);
	}
	return user;
}

async function listUsers({ includeSecret = false } = {}) {
	if (!isAvailable()) return [];
	const columns = includeSecret
		? "*"
		: "id, username, display_name, role, is_active, note, permissions, last_login_at, created_at, updated_at";
	const [rows] = await pool.query(
		`SELECT ${columns} FROM app_users ORDER BY FIELD(role, 'admin', 'manager', 'staff'), id ASC`,
	);
	return rows.map(row => mapUserRow(row, { includeSecret }));
}

async function getUserById(id, { includeSecret = false } = {}) {
	if (!isAvailable() || id == null) return null;
	const [rows] = await pool.query("SELECT * FROM app_users WHERE id = ? LIMIT 1", [
		Number(id),
	]);
	return rows.length ? mapUserRow(rows[0], { includeSecret }) : null;
}

async function getUserByUsername(username, { includeSecret = false } = {}) {
	if (!isAvailable() || !username) return null;
	const [rows] = await pool.query(
		"SELECT * FROM app_users WHERE username = ? LIMIT 1",
		[String(username).trim().toLowerCase()],
	);
	return rows.length ? mapUserRow(rows[0], { includeSecret }) : null;
}

async function createUser({
	username,
	displayName,
	passwordHash,
	role = "staff",
	isActive = true,
	note = "",
	permissions = null,
}) {
	if (!isAvailable()) throw new Error("MySQL chưa sẵn sàng.");
	const now = new Date();
	const [result] = await pool.query(
		`INSERT INTO app_users
		 (username, display_name, password_hash, role, is_active, note, permissions, password_changed_at, created_at, updated_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		[
			String(username || "").trim().toLowerCase(),
			String(displayName || "").trim(),
			String(passwordHash || ""),
			["admin", "manager", "staff"].includes(role) ? role : "staff",
			isActive ? 1 : 0,
			String(note || "").trim().slice(0, 255),
			permissions && Object.keys(permissions).length
				? JSON.stringify(permissions)
				: null,
			now,
			now,
			now,
		],
	);
	return getUserById(result.insertId, { includeSecret: true });
}

async function updateUser(id, patch = {}) {
	if (!isAvailable()) throw new Error("MySQL chưa sẵn sàng.");
	const current = await getUserById(id, { includeSecret: true });
	if (!current) return null;
	const now = new Date();
	const username =
		patch.username !== undefined ? String(patch.username).trim().toLowerCase() : current.username;
	const displayName =
		patch.displayName !== undefined ? String(patch.displayName).trim() : current.displayName;
	const role =
		patch.role !== undefined && ["admin", "manager", "staff"].includes(patch.role)
			? patch.role
			: current.role;
	const isActive =
		patch.isActive !== undefined ? Boolean(patch.isActive) : current.isActive;
	const note = patch.note !== undefined ? String(patch.note).trim().slice(0, 255) : current.note;
	const passwordChanged = Boolean(patch.passwordHash);
	const previousPasswordChangedAt = current.passwordChangedAt
		? new Date(current.passwordChangedAt)
		: null;
	const nextPermissions =
		patch.permissions !== undefined
			? patch.permissions && Object.keys(patch.permissions).length
				? JSON.stringify(patch.permissions)
				: null
			: current.permissions && Object.keys(current.permissions).length
				? JSON.stringify(current.permissions)
				: null;
	await pool.query(
		`UPDATE app_users
		 SET username = ?, display_name = ?, role = ?, is_active = ?, note = ?, permissions = ?,
		     password_hash = ?, password_changed_at = ?, updated_at = ?
		 WHERE id = ?`,
		[
			username,
			displayName,
			role,
			isActive ? 1 : 0,
			note,
			nextPermissions,
			passwordChanged ? String(patch.passwordHash) : current.passwordHash,
			passwordChanged ? now : previousPasswordChangedAt,
			now,
			Number(id),
		],
	);
	return getUserById(id, { includeSecret: true });
}

async function deleteUser(id) {
	if (!isAvailable() || id == null) return false;
	const [result] = await pool.query("DELETE FROM app_users WHERE id = ?", [
		Number(id),
	]);
	return result.affectedRows > 0;
}

async function countActiveAdmins(excludeId = null) {
	if (!isAvailable()) return 0;
	const params = [];
	let where = "role = 'admin' AND is_active = 1";
	if (excludeId != null) {
		where += " AND id <> ?";
		params.push(Number(excludeId));
	}
	const [rows] = await pool.query(
		`SELECT COUNT(*) AS count FROM app_users WHERE ${where}`,
		params,
	);
	return Number(rows[0] && rows[0].count) || 0;
}

async function touchUserLastLogin(id) {
	if (!isAvailable() || id == null) return false;
	const [result] = await pool.query(
		"UPDATE app_users SET last_login_at = ? WHERE id = ?",
		[new Date(), Number(id)],
	);
	return result.affectedRows > 0;
}

/* ------------------------------ Settings ----------------------------- */

async function getSetting(key, fallback = null) {
	if (!isAvailable()) return fallback;
	try {
		const [rows] = await pool.query(
			"SELECT setting_value FROM app_settings WHERE setting_key = ? LIMIT 1",
			[key],
		);
		if (!rows.length) return fallback;
		const value = rows[0].setting_value;
		if (value == null) return fallback;
		if (typeof value === "string") {
			// Cột JSON: mysql2 đã trả về giá trị đã parse (kể cả chuỗi như auth_secret).
			// Chỉ parse thêm khi gặp chuỗi JSON cũ (object/array) từ phiên bản trước.
			const trimmed = value.trim();
			if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
				try {
					return JSON.parse(trimmed);
				} catch (_error) {
					return value;
				}
			}
			return value;
		}
		return value;
	} catch (error) {
		console.warn(`[db] getSetting(${key}) lỗi:`, error.message);
		return fallback;
	}
}

async function setSetting(key, value) {
	if (!isAvailable()) return false;
	await pool.query(
		`INSERT INTO app_settings (setting_key, setting_value)
		 VALUES (?, ?)
		 ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
		[key, JSON.stringify(value)],
	);
	return true;
}

/* ------------------------------- Tables ------------------------------ */

function mapTableRow(row) {
	return {
		id: Number(row.id),
		name: row.name,
		code: row.code,
		kind: row.kind,
		sortOrder: Number(row.sort_order),
		isActive: Boolean(row.is_active),
		createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
	};
}

async function listTables({ includeInactive = false } = {}) {
	if (!isAvailable()) return [];
	const [rows] = await pool.query(
		`SELECT * FROM dining_tables ${includeInactive ? "" : "WHERE is_active = 1"}
		 ORDER BY sort_order ASC, id ASC`,
	);
	return rows.map(mapTableRow);
}

async function getTable(id) {
	if (!isAvailable()) return null;
	const [rows] = await pool.query("SELECT * FROM dining_tables WHERE id = ? LIMIT 1", [id]);
	return rows.length ? mapTableRow(rows[0]) : null;
}

async function createTable({ name, code, kind = "table", sortOrder = 0, isActive = true }) {
	if (!isAvailable()) throw new Error("MySQL chưa sẵn sàng.");
	const normalizedCode = String(code || "").trim().toUpperCase();
	const [result] = await pool.query(
		`INSERT INTO dining_tables (name, code, kind, sort_order, is_active)
		 VALUES (?, ?, ?, ?, ?)`,
		[String(name || "").trim(), normalizedCode, kind, Number(sortOrder) || 0, isActive ? 1 : 0],
	);
	return getTable(result.insertId);
}

async function updateTable(id, patch) {
	if (!isAvailable()) throw new Error("MySQL chưa sẵn sàng.");
	const current = await getTable(id);
	if (!current) return null;
	const next = { ...current, ...patch };
	await pool.query(
		`UPDATE dining_tables SET name = ?, code = ?, kind = ?, sort_order = ?, is_active = ?
		 WHERE id = ?`,
		[
			String(next.name || "").trim(),
			String(next.code || "").trim().toUpperCase(),
			next.kind || "table",
			Number(next.sortOrder) || 0,
			next.isActive ? 1 : 0,
			id,
		],
	);
	return getTable(id);
}

async function deleteTable(id) {
	if (!isAvailable()) throw new Error("MySQL chưa sẵn sàng.");
	const [result] = await pool.query("DELETE FROM dining_tables WHERE id = ?", [id]);
	return result.affectedRows > 0;
}

/* ------------------------------- Promos ------------------------------ */

function mapPromoRow(row) {
	return {
		id: Number(row.id),
		code: row.code,
		name: row.name,
		discountType: row.discount_type,
		discountValue: Number(row.discount_value),
		minOrder: Number(row.min_order),
		maxDiscount: Number(row.max_discount),
		isActive: Boolean(row.is_active),
		usageLimit: Number(row.usage_limit),
		usedCount: Number(row.used_count),
		startsAt: row.starts_at instanceof Date ? row.starts_at.toISOString() : row.starts_at,
		endsAt: row.ends_at instanceof Date ? row.ends_at.toISOString() : row.ends_at,
	};
}

async function listPromos() {
	if (!isAvailable()) return [];
	const [rows] = await pool.query("SELECT * FROM promo_codes ORDER BY created_at DESC, id DESC");
	return rows.map(mapPromoRow);
}

async function findPromoByCode(code) {
	if (!isAvailable()) return null;
	const normalized = String(code || "").trim().toUpperCase();
	if (!normalized) return null;
	const [rows] = await pool.query("SELECT * FROM promo_codes WHERE code = ? LIMIT 1", [normalized]);
	return rows.length ? mapPromoRow(rows[0]) : null;
}

async function createPromo(data) {
	if (!isAvailable()) throw new Error("MySQL chưa sẵn sàng.");
	const [result] = await pool.query(
		`INSERT INTO promo_codes
		 (code, name, discount_type, discount_value, min_order, max_discount, is_active, usage_limit, starts_at, ends_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		[
			String(data.code || "").trim().toUpperCase(),
			String(data.name || "").trim(),
			data.discountType === "amount" ? "amount" : "percent",
			Number(data.discountValue) || 0,
			Number(data.minOrder) || 0,
			Number(data.maxDiscount) || 0,
			data.isActive === false ? 0 : 1,
			Number(data.usageLimit) || 0,
			data.startsAt || null,
			data.endsAt || null,
		],
	);
	const [rows] = await pool.query("SELECT * FROM promo_codes WHERE id = ?", [result.insertId]);
	return mapPromoRow(rows[0]);
}

async function updatePromo(id, data) {
	if (!isAvailable()) throw new Error("MySQL chưa sẵn sàng.");
	await pool.query(
		`UPDATE promo_codes SET code = ?, name = ?, discount_type = ?, discount_value = ?,
		 min_order = ?, max_discount = ?, is_active = ?, usage_limit = ?, starts_at = ?, ends_at = ?
		 WHERE id = ?`,
		[
			String(data.code || "").trim().toUpperCase(),
			String(data.name || "").trim(),
			data.discountType === "amount" ? "amount" : "percent",
			Number(data.discountValue) || 0,
			Number(data.minOrder) || 0,
			Number(data.maxDiscount) || 0,
			data.isActive === false ? 0 : 1,
			Number(data.usageLimit) || 0,
			data.startsAt || null,
			data.endsAt || null,
			id,
		],
	);
	return (await listPromos()).find(promo => promo.id === Number(id)) || null;
}

async function deletePromo(id) {
	if (!isAvailable()) throw new Error("MySQL chưa sẵn sàng.");
	const [result] = await pool.query("DELETE FROM promo_codes WHERE id = ?", [id]);
	return result.affectedRows > 0;
}

async function markPromoUsed(id) {
	if (!isAvailable() || !id) return;
	await pool.query("UPDATE promo_codes SET used_count = used_count + 1 WHERE id = ?", [id]);
}

async function releasePromoUse(code) {
	if (!isAvailable() || !code) return;
	const normalized = String(code).trim().toUpperCase();
	if (!normalized) return;
	await pool.query(
		"UPDATE promo_codes SET used_count = GREATEST(used_count - 1, 0) WHERE code = ?",
		[normalized],
	);
}

function evaluatePromo(promo, amount) {
	if (!promo || !promo.isActive) {
		return { ok: false, error: "Mã khuyến mãi không tồn tại hoặc đã tắt.", discount: 0 };
	}
	const now = Date.now();
	if (promo.startsAt && new Date(promo.startsAt).getTime() > now) {
		return { ok: false, error: "Mã khuyến mãi chưa tới thời gian áp dụng.", discount: 0 };
	}
	if (promo.endsAt && new Date(promo.endsAt).getTime() < now) {
		return { ok: false, error: "Mã khuyến mãi đã hết hạn.", discount: 0 };
	}
	if (promo.usageLimit > 0 && promo.usedCount >= promo.usageLimit) {
		return { ok: false, error: "Mã khuyến mãi đã hết lượt sử dụng.", discount: 0 };
	}
	if (amount < promo.minOrder) {
		return {
			ok: false,
			error: `Đơn tối thiểu ${promo.minOrder.toLocaleString("vi-VN")}đ để dùng mã này.`,
			discount: 0,
		};
	}
	let discount =
		promo.discountType === "amount"
			? Math.round(promo.discountValue)
			: Math.round((amount * promo.discountValue) / 100);
	if (promo.maxDiscount > 0) discount = Math.min(discount, promo.maxDiscount);
	discount = Math.max(0, Math.min(discount, amount));
	return { ok: true, discount, promo };
}

/* ------------------------------ Inventory ----------------------------- */

function mapInventoryRow(row) {
	if (!row) return null;
	const updatedAt =
		row.updated_at instanceof Date
			? row.updated_at.toISOString()
			: row.updated_at || null;
	return {
		productId: String(row.product_id),
		productCode: String(row.product_code || ""),
		productName: String(row.product_name || ""),
		unit: String(row.unit || ""),
		stockQty: Number(row.stock_qty) || 0,
		minStock: Number(row.min_stock) || 0,
		trackStock: Boolean(row.track_stock),
		updatedBy: String(row.updated_by || ""),
		updatedAt,
	};
}

async function listInventory() {
	if (!isAvailable()) return [];
	const [rows] = await pool.query(
		"SELECT * FROM product_inventory ORDER BY product_name ASC, product_id ASC",
	);
	return rows.map(mapInventoryRow);
}

async function getInventoryRecord(productId) {
	if (!isAvailable() || !productId) return null;
	const [rows] = await pool.query(
		"SELECT * FROM product_inventory WHERE product_id = ? LIMIT 1",
		[String(productId)],
	);
	return rows.length ? mapInventoryRow(rows[0]) : null;
}

async function upsertInventoryRecord(record) {
	if (!isAvailable()) throw new Error("MySQL chưa sẵn sàng.");
	const productId = String(record.productId || "").trim();
	if (!productId) throw new Error("Thiếu mã sản phẩm.");
	const now = new Date();
	await pool.query(
		`INSERT INTO product_inventory
		 (product_id, product_code, product_name, unit, stock_qty, min_stock, track_stock, updated_by, updated_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
		 ON DUPLICATE KEY UPDATE
		  product_code = VALUES(product_code),
		  product_name = VALUES(product_name),
		  unit = VALUES(unit),
		  stock_qty = VALUES(stock_qty),
		  min_stock = VALUES(min_stock),
		  track_stock = VALUES(track_stock),
		  updated_by = VALUES(updated_by),
		  updated_at = VALUES(updated_at)`,
		[
			productId,
			String(record.productCode || "").slice(0, 80),
			String(record.productName || "").slice(0, 255),
			String(record.unit || "").slice(0, 40),
			Math.round(Number(record.stockQty) || 0),
			Math.max(0, Math.round(Number(record.minStock) || 0)),
			record.trackStock === false ? 0 : 1,
			String(record.updatedBy || "").slice(0, 20),
			now,
		],
	);
	return getInventoryRecord(productId);
}

async function deleteInventoryRecord(productId) {
	if (!isAvailable() || !productId) return false;
	const [result] = await pool.query(
		"DELETE FROM product_inventory WHERE product_id = ?",
		[String(productId)],
	);
	return result.affectedRows > 0;
}

function aggregateInventoryItems(items) {
	const needed = new Map();
	for (const item of items || []) {
		const productId =
			item && item.productId != null ? String(item.productId).trim() : "";
		const quantity = Math.max(
			0,
			Math.round(Number(item && item.quantity) || 0),
		);
		if (!productId || quantity <= 0) continue;
		needed.set(productId, (needed.get(productId) || 0) + quantity);
	}
	return needed;
}

/**
 * Trừ tồn kho khi bán hàng (chỉ các sản phẩm đang bật theo dõi).
 * Trả { ok:false, shortages } nếu có sản phẩm không đủ tồn, không thay đổi gì.
 */
async function consumeInventory(items, actor = "system") {
	if (!isAvailable()) return { ok: true, consumed: [] };
	const needed = aggregateInventoryItems(items);
	if (!needed.size) return { ok: true, consumed: [] };

	const connection = await pool.getConnection();
	try {
		await connection.beginTransaction();
		const updates = [];
		const consumed = [];
		const shortages = [];
		for (const [productId, quantity] of needed.entries()) {
			const [rows] = await connection.query(
				"SELECT * FROM product_inventory WHERE product_id = ? FOR UPDATE",
				[productId],
			);
			const row = rows[0];
			if (!row || !Number(row.track_stock)) continue;
			const available = Number(row.stock_qty) || 0;
			if (available < quantity) {
				shortages.push({
					productId,
					name: row.product_name || productId,
					available,
					requested: quantity,
				});
				continue;
			}
			updates.push([productId, quantity]);
			consumed.push({ productId, quantity });
		}
		if (shortages.length) {
			await connection.rollback();
			return { ok: false, shortages, consumed: [] };
		}
		const now = new Date();
		for (const [productId, quantity] of updates) {
			await connection.query(
				`UPDATE product_inventory
				 SET stock_qty = stock_qty - ?, updated_by = ?, updated_at = ?
				 WHERE product_id = ?`,
				[quantity, String(actor || "system").slice(0, 20), now, productId],
			);
		}
		await connection.commit();
		return { ok: true, consumed };
	} catch (error) {
		try {
			await connection.rollback();
		} catch (_rollbackError) {
			/* ignore */
		}
		throw error;
	} finally {
		connection.release();
	}
}

/** Hoàn tồn kho (xóa mềm hóa đơn hoặc hủy trừ kho). */
async function releaseInventory(items, actor = "system") {
	if (!isAvailable()) return { ok: true, released: [] };
	const needed = aggregateInventoryItems(items);
	if (!needed.size) return { ok: true, released: [] };
	const released = [];
	const now = new Date();
	for (const [productId, quantity] of needed.entries()) {
		const [result] = await pool.query(
			`UPDATE product_inventory
			 SET stock_qty = stock_qty + ?, updated_by = ?, updated_at = ?
			 WHERE product_id = ? AND track_stock = 1`,
			[quantity, String(actor || "system").slice(0, 20), now, productId],
		);
		if (result.affectedRows > 0) released.push({ productId, quantity });
	}
	return { ok: true, released };
}

/* ------------------------------ Invoices ----------------------------- */

/**
 * Mã hóa đơn hiển thị: mã KiotViet + mã tự sinh theo số thứ tự (BM0001…)
 * Ví dụ: kiotvietCode "1150-17" + localCode "BM0001" => "1150-17-BM0001".
 * Chưa đồng bộ KiotViet thì mã vẫn là mã nội bộ BM0001.
 */
function combineInvoiceCodes(localCode, kiotvietCode) {
	const local = String(localCode || "").trim();
	const kiot = String(kiotvietCode || "").trim();
	if (!kiot) return local;
	if (!local) return kiot;
	return `${kiot}-${local}`;
}

function normalizeInvoiceCodes(invoice) {
	if (!invoice || typeof invoice !== "object") return invoice;
	const kiot = String(invoice.kiotvietCode || "").trim();
	const rawCode = String(invoice.code || "").trim();
	let local = String(invoice.localCode || "").trim();
	if (!local) {
		if (kiot && rawCode === kiot) {
			local = "";
		} else if (kiot && rawCode.startsWith(`${kiot}-`)) {
			local = rawCode.slice(kiot.length + 1).trim();
		} else {
			local = rawCode;
		}
	}
	const code = combineInvoiceCodes(local, kiot) || rawCode;
	if (String(invoice.localCode || "") === local && invoice.code === code) {
		return invoice;
	}
	return { ...invoice, localCode: local, code };
}

/** Nâng cấp DB cũ: ghép mã hóa đơn đã đồng bộ KiotViet thành KiotViet-BMxxxx. */
async function ensureCombinedInvoiceCodes() {
	if (!pool) return 0;
	try {
		const [rows] = await pool.query(
			"SELECT id, code, kiotviet_code, payload FROM invoices WHERE kiotviet_code <> '' AND code NOT LIKE CONCAT(kiotviet_code, '-%')",
		);
		let updated = 0;
		for (const row of rows) {
			let payload = row.payload;
			if (typeof payload === "string") {
				try {
					payload = JSON.parse(payload);
				} catch (_error) {
					payload = null;
				}
			}
			if (!payload || typeof payload !== "object") continue;
			const normalized = normalizeInvoiceCodes({
				...payload,
				code: payload.code || row.code || "",
				kiotvietCode: payload.kiotvietCode || row.kiotviet_code || "",
			});
			if (!normalized.code) continue;
			await pool.query(
				"UPDATE invoices SET code = ?, payload = ? WHERE id = ?",
				[normalized.code, JSON.stringify(normalized), row.id],
			);
			updated += 1;
		}
		if (updated > 0) {
			console.log(
				`[db] Đã ghép mã KiotViet + mã BM cho ${updated} hóa đơn cũ.`,
			);
		}
		return updated;
	} catch (error) {
		console.warn("[db] ghép mã hóa đơn KiotViet:", error.message);
		return 0;
	}
}

function invoiceToRow(invoice) {
	invoice = normalizeInvoiceCodes(invoice);
	const createdAt = new Date(invoice.createdAt || Date.now());
	const safeDate = Number.isNaN(createdAt.getTime()) ? new Date() : createdAt;
	return [
		String(invoice.id),
		String(invoice.code || invoice.localCode || ""),
		String(invoice.kiotvietCode || ""),
		String(invoice.month || ""),
		safeDate,
		invoice.tableId == null ? null : Number(invoice.tableId),
		String(invoice.tableName || ""),
		String(invoice.paymentMethod || "cash"),
		String(invoice.paymentStatus || "paid"),
		String(invoice.promoCode || ""),
		Number(invoice.promoDiscount) || 0,
		Number(invoice.baseTotal) || 0,
		Number(invoice.discountBase) || 0,
		Number(invoice.baseAfterDiscount) || 0,
		Number(invoice.customerGoods) || 0,
		Number(invoice.customerDiscount) || 0,
		Number(invoice.customerTotal) || 0,
		Number(invoice.partnerShare) || 0,
		String(invoice.source || "local"),
		(Array.isArray(invoice.items) ? invoice.items : []).reduce(
			(sum, item) => sum + (Number(item.quantity) || 0),
			0,
		),
		JSON.stringify(invoice),
	];
}

async function saveInvoiceRecord(invoice) {
	if (!isAvailable()) return false;
	invoice = normalizeInvoiceCodes(invoice);
	await pool.query(
		`INSERT INTO invoices
		 (id, code, kiotviet_code, month_key, created_at, table_id, table_name, payment_method,
		  payment_status, promo_code, promo_discount, base_total, discount_base, base_after_discount,
		  customer_goods, customer_discount, customer_total, partner_share, source, item_count, payload)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		 ON DUPLICATE KEY UPDATE
		  code = VALUES(code), kiotviet_code = VALUES(kiotviet_code), payment_method = VALUES(payment_method),
		  payment_status = VALUES(payment_status), promo_code = VALUES(promo_code),
		  promo_discount = VALUES(promo_discount), customer_total = VALUES(customer_total),
		  source = VALUES(source), payload = VALUES(payload)`,
		invoiceToRow(invoice),
	);
	return true;
}

function rowToInvoice(row) {
	if (!row) return null;
	const payload = row.payload;
	let invoice = null;
	if (payload && typeof payload === "object") invoice = payload;
	else if (typeof payload === "string") {
		try {
			invoice = JSON.parse(payload);
		} catch (_error) {
			return null;
		}
	}
	if (!invoice) return null;
	// Đồng bộ cờ xóa mềm từ cột DB vào payload (phòng trường hợp payload cũ chưa có).
	if (!invoice.deletedAt && row.deleted_at) {
		const deletedAt =
			row.deleted_at instanceof Date
				? row.deleted_at
				: new Date(row.deleted_at);
		if (!Number.isNaN(deletedAt.getTime())) {
			invoice.deletedAt = deletedAt.toISOString();
		}
	}
	if (!invoice.deletedBy && row.deleted_by) {
		invoice.deletedBy = row.deleted_by;
	}
	if (!invoice.deleteReason && row.delete_reason) {
		invoice.deleteReason = row.delete_reason;
	}
	return normalizeInvoiceCodes(invoice);
}

async function listInvoicesByMonth(monthKey) {
	if (!isAvailable()) return [];
	const [rows] = await pool.query(
		"SELECT payload, deleted_at, deleted_by, delete_reason FROM invoices WHERE month_key = ? ORDER BY created_at ASC",
		[monthKey],
	);
	return rows.map(rowToInvoice).filter(Boolean);
}

async function findInvoiceRecord(id) {
	if (!isAvailable() || !id) return null;
	const [rows] = await pool.query(
		"SELECT payload, deleted_at, deleted_by, delete_reason FROM invoices WHERE id = ? LIMIT 1",
		[id],
	);
	return rows.length ? rowToInvoice(rows[0]) : null;
}

async function softDeleteInvoiceRecord(id, deletedAt, deletedBy, deleteReason, invoicePayload) {
	if (!isAvailable() || !id) return false;
	const when = new Date(deletedAt || Date.now());
	const safeWhen = Number.isNaN(when.getTime()) ? new Date() : when;
	const [result] = await pool.query(
		`UPDATE invoices
		 SET deleted_at = ?, deleted_by = ?, delete_reason = ?, payload = ?
		 WHERE id = ? AND deleted_at IS NULL`,
		[
			safeWhen,
			String(deletedBy || "").slice(0, 20),
			String(deleteReason || "").slice(0, 255),
			JSON.stringify(invoicePayload),
			String(id),
		],
	);
	return result.affectedRows > 0;
}

async function restoreInvoiceRecord(id, invoicePayload) {
	if (!isAvailable() || !id) return false;
	const [result] = await pool.query(
		`UPDATE invoices
		 SET deleted_at = NULL, deleted_by = '', delete_reason = '', payload = ?
		 WHERE id = ?`,
		[JSON.stringify(invoicePayload), String(id)],
	);
	return result.affectedRows > 0;
}

/** Xóa vĩnh viễn hóa đơn đã xóa mềm (chỉ admin). */
async function purgeInvoiceRecord(id) {
	if (!isAvailable() || !id) return false;
	const [result] = await pool.query(
		"DELETE FROM invoices WHERE id = ? AND deleted_at IS NOT NULL",
		[String(id)],
	);
	return result.affectedRows > 0;
}

async function updateInvoicePaymentRecord(id, paymentMethod, invoicePayload) {
	if (!isAvailable() || !id) return false;
	const [result] = await pool.query(
		`UPDATE invoices
		 SET payment_method = ?, payload = ?
		 WHERE id = ? AND deleted_at IS NULL`,
		[String(paymentMethod || "cash"), JSON.stringify(invoicePayload), String(id)],
	);
	return result.affectedRows > 0;
}

async function seedInvoiceCounter() {
	if (!isAvailable()) return;
	const [rows] = await pool.query(
		"SELECT value FROM invoice_counters WHERE name = 'invoice' LIMIT 1",
	);
	if (rows.length) return;
	const [countRows] = await pool.query(
		"SELECT COUNT(*) AS count FROM invoices",
	);
	const [shortRows] = await pool.query(
		"SELECT MAX(CAST(SUBSTRING(code, 3) AS UNSIGNED)) AS maxSeq FROM invoices WHERE code REGEXP '^BM[0-9]+$'",
	);
	const initial = Math.max(
		Number(countRows[0] && countRows[0].count) || 0,
		Number(shortRows[0] && shortRows[0].maxSeq) || 0,
	);
	await pool.query(
		"INSERT IGNORE INTO invoice_counters (name, value) VALUES ('invoice', ?)",
		[initial],
	);
}

async function nextInvoiceSequence() {
	if (!isAvailable()) throw new Error("MySQL chưa sẵn sàng.");
	const connection = await pool.getConnection();
	try {
		await connection.query(
			"INSERT INTO invoice_counters (name, value) VALUES ('invoice', LAST_INSERT_ID(1)) ON DUPLICATE KEY UPDATE value = LAST_INSERT_ID(value + 1)",
		);
		const [rows] = await connection.query("SELECT LAST_INSERT_ID() AS value");
		const sequence = Number(rows[0] && rows[0].value);
		if (!Number.isFinite(sequence) || sequence < 1) {
			throw new Error("Không đọc được số thứ tự hóa đơn.");
		}
		return sequence;
	} finally {
		connection.release();
	}
}

async function listInvoiceMonths() {
	if (!isAvailable()) return [];
	const [rows] = await pool.query(
		"SELECT DISTINCT month_key FROM invoices ORDER BY month_key DESC",
	);
	return rows.map(row => row.month_key);
}

async function countInvoices() {
	if (!isAvailable()) return 0;
	const [rows] = await pool.query("SELECT COUNT(*) AS count FROM invoices");
	return Number(rows[0] && rows[0].count) || 0;
}

/* ------------------------------ Migration ---------------------------- */

async function migrateJsonInvoices(dataDir) {
	if (!isAvailable() || !dataDir) return { migrated: 0 };
	let migrated = 0;
	try {
		const entries = await fs.promises.readdir(dataDir, { withFileTypes: true });
		for (const entry of entries) {
			if (!entry.isDirectory() || !/^\d{4}_\d{2}$/.test(entry.name)) continue;
			const file = path.join(dataDir, entry.name, "invoices.json");
			let rows = [];
			try {
				rows = JSON.parse(await fs.promises.readFile(file, "utf8"));
			} catch (_error) {
				continue;
			}
			if (!Array.isArray(rows)) continue;
			for (const invoice of rows) {
				if (!invoice || !invoice.id) continue;
				const existing = await findInvoiceRecord(invoice.id);
				if (existing) continue;
				const [result] = await pool.query(
					"SELECT id FROM invoices WHERE id = ? LIMIT 1",
					[invoice.id],
				);
				if (result.length) continue;
				await saveInvoiceRecord({
					...invoice,
					month: invoice.month || entry.name,
				});
				migrated += 1;
			}
		}
	} catch (error) {
		console.warn("[db] migrate JSON invoices:", error.message);
	}
	return { migrated };
}

function status() {
	return {
		available,
		database: databaseName,
		error: lastError,
	};
}

module.exports = {
	initDatabase,
	isAvailable,
	query,
	status,
	getSetting,
	setSetting,
	listTables,
	getTable,
	createTable,
	updateTable,
	deleteTable,
	listPromos,
	findPromoByCode,
	createPromo,
	updatePromo,
	deletePromo,
	markPromoUsed,
	releasePromoUse,
	evaluatePromo,
	listInventory,
	getInventoryRecord,
	upsertInventoryRecord,
	deleteInventoryRecord,
	consumeInventory,
	releaseInventory,
	saveInvoiceRecord,
	combineInvoiceCodes,
	normalizeInvoiceCodes,
	ensureCombinedInvoiceCodes,
	softDeleteInvoiceRecord,
	restoreInvoiceRecord,
	purgeInvoiceRecord,
	updateInvoicePaymentRecord,
	nextInvoiceSequence,
	listInvoicesByMonth,
	findInvoiceRecord,
	listInvoiceMonths,
	countInvoices,
	migrateJsonInvoices,
	listUsers,
	getUserById,
	getUserByUsername,
	createUser,
	updateUser,
	deleteUser,
	countActiveAdmins,
	touchUserLastLogin,
	loadEnvFile,
};
