import { formatDateTime } from './format.js';

/**
 * Trạng thái đồng bộ KiotViet của hóa đơn (hiển thị ở Admin).
 * - synced: đã có đơn trên KiotViet FNB (source = "kiotviet")
 * - pending: lưu trên web, chờ bộ quét nền đẩy lên KiotViet sau 2 giờ
 * - error: lần đẩy gần nhất thất bại, cần đẩy thủ công lại
 * - unsynced: hóa đơn cũ chưa từng được xếp lịch đồng bộ
 */
export function kiotvietSyncInfo(invoice) {
	if (!invoice) {
		return {
			key: 'unsynced',
			tone: 'pending',
			label: 'Chưa đồng bộ',
			shortLabel: 'Nội bộ',
			detail: 'Chưa có thông tin đồng bộ KiotViet.',
			dueLabel: '',
			canPush: false,
		};
	}
	if (invoice.source === 'kiotviet') {
		return {
			key: 'synced',
			tone: 'synced',
			label:
				invoice.kiotvietCode &&
				!String(invoice.code || '').includes(invoice.kiotvietCode)
					? `Đã đồng bộ · ${invoice.kiotvietCode}`
					: 'Đã đồng bộ KiotViet',
			shortLabel: 'KiotViet',
			detail: invoice.kiotvietSyncedAt
				? `Đã đẩy lên KiotViet FNB lúc ${formatDateTime(invoice.kiotvietSyncedAt)}.`
				: 'Đã đồng bộ KiotViet FNB.',
			dueLabel: '',
			canPush: false,
		};
	}
	if (invoice.kiotvietSyncStatus === 'error') {
		return {
			key: 'error',
			tone: 'error',
			label: 'Lỗi đồng bộ KiotViet',
			shortLabel: 'Lỗi KiotViet',
			detail: invoice.kiotvietError || 'Đồng bộ KiotViet thất bại. Có thể đẩy thủ công lại.',
			dueLabel: '',
			canPush: true,
		};
	}
	if (invoice.kiotvietSyncStatus === 'pending') {
		const due = invoice.kiotvietSyncDueAt ? new Date(invoice.kiotvietSyncDueAt) : null;
		const dueValid = due && !Number.isNaN(due.getTime());
		const dueLabel = dueValid ? formatDateTime(invoice.kiotvietSyncDueAt) : '';
		return {
			key: 'pending',
			tone: 'pending',
			label: 'Chờ đồng bộ KiotViet',
			shortLabel: 'Chờ KiotViet',
			detail: dueLabel
				? `Đã lưu trên web. Tự động đẩy lên KiotViet FNB lúc ${dueLabel}.`
				: 'Đã lưu trên web, đang chờ đồng bộ KiotViet FNB.',
			dueLabel,
			canPush: true,
		};
	}
	return {
		key: 'unsynced',
		tone: 'pending',
		label: 'Chưa đồng bộ KiotViet',
		shortLabel: 'Chưa đồng bộ',
		detail: 'Hóa đơn lưu nội bộ, chưa có đơn trên KiotViet FNB. Có thể đẩy thủ công.',
		dueLabel: '',
		canPush: true,
	};
}
