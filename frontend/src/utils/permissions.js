export function hasPermission(permissions, key) {
	return Boolean(permissions && permissions[key] === true);
}

export function hasAnyPermission(permissions, keys) {
	return (keys || []).some(key => hasPermission(permissions, key));
}

// Các quyền mở được khu vực quản trị (không tính báo cáo cuối ngày công khai).
export const ADMIN_ACCESS_KEYS = [
	"overview.view",
	"invoices.view",
	"invoices.delete",
	"invoices.edit_payment",
	"invoices.push",
	"invoices.restore",
	"inventory.view",
	"inventory.edit",
	"customer_display.manage",
	"settings.operations",
	"settings.manage",
	"templates.manage",
	"printer.manage",
	"users.manage",
	"permissions.manage",
];

// Các quyền mở được trang trong khu vực quản trị.
export const ADMIN_PAGE_KEYS = [
	"overview.view",
	"invoices.view",
	"inventory.view",
	"inventory.edit",
	"customer_display.manage",
	"settings.operations",
	"settings.manage",
	"users.manage",
	"permissions.manage",
];

export function hasAdminAccess(user) {
	if (!user) return false;
	if (user.role === "admin") return true;
	return hasAnyPermission(user.permissions, ADMIN_ACCESS_KEYS);
}

export function hasAdminPageAccess(user) {
	if (!user) return false;
	if (user.role === "admin") return true;
	return hasAnyPermission(user.permissions, ADMIN_PAGE_KEYS);
}
