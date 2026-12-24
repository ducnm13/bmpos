import { Fragment } from "react";
import { formatVnd } from "../utils/format.js";
import { kiotvietSyncInfo } from "../utils/kiotvietSync.js";
import { IconBolt, IconPrint, IconTrash, IconWarning } from "./Icons.jsx";

/**
 * Phần chi tiết mở rộng của một hóa đơn trong trang quản trị.
 * Dùng chung cho bảng tổng quan và trang Quản lý hóa đơn.
 */
export default function InvoiceDetail({
	invoice,
	deleting = false,
	isAdmin = false,
	pushing = false,
	onPushKiotViet,
	onDelete,
	onReprint,
}) {
	const sync = kiotvietSyncInfo(invoice);
	// Chỉ hiện nút đẩy khi có quyền (component cha truyền onPushKiotViet).
	const canPush = Boolean(sync.canPush && onPushKiotViet);
	return (
		<div className="invoice-detail">
			<div className="detail-meta">
				{invoice.branchName ? (
					<div>
						<span>Chi nhánh</span>
						<strong>{invoice.branchName}</strong>
					</div>
				) : null}
				{/* <div>
					<span>Tổng gốc</span>
					<strong>{formatVnd(invoice.baseTotal)}</strong>
				</div> */}
				<div>
					<span>Chiết khấu</span>
					<strong>{formatVnd(invoice.discountBase)}</strong>
				</div>
				{/* <div>
					<span>Doanh thu KiotViet</span>
					<strong>{formatVnd(invoice.baseAfterDiscount)}</strong>
				</div> */}
				{/* <div>
					<span>Tỷ lệ cộng</span>
					<strong>+{invoice.markupPercent}%</strong>
				</div> */}
				<div>
					<span>Khách trả</span>
					<strong>{formatVnd(invoice.customerTotal)}</strong>
				</div>
				<div>
					<span>Chia đối tác</span>
					<strong>{formatVnd(invoice.partnerShare)}</strong>
				</div>
			</div>

			<table className="detail-items">
				<thead>
					<tr>
						<th>Món</th>
						<th className="num">SL</th>
						{/* <th className="num">Giá gốc</th> */}
						<th className="num">Giá khách</th>
						<th className="num">Thành tiền khách</th>
					</tr>
				</thead>
				<tbody>
					{(invoice.items || []).map((item, index) => (
						<Fragment
							key={`${invoice.id}-${item.productId || item.name}-${index}`}
						>
							<tr>
								<td>
									{item.name}
									{item.note ? (
										<span className="detail-item-note"> · {item.note}</span>
									) : null}
								</td>
								<td className="num">{item.quantity}</td>
								{/* <td className="num">{formatVnd(item.basePrice)}</td> */}
								<td className="num">
									{formatVnd(item.mainCustomer ?? item.unitCustomer)}
								</td>
								<td className="num">
									{formatVnd(
										(item.mainCustomer ?? item.unitCustomer) * item.quantity,
									)}
								</td>
							</tr>
							{(item.toppings || []).map((topping, toppingIndex) => (
								<tr
									key={`${invoice.id}-${item.productId || item.name}-${index}-topping-${topping.productId || toppingIndex}`}
									className="detail-topping-row"
								>
									<td className="detail-topping-name">↳ {topping.name}</td>
									<td className="num">{item.quantity * topping.quantity}</td>
									<td className="num">{formatVnd(topping.basePrice)}</td>
									<td className="num">{formatVnd(topping.customerPrice)}</td>
									<td className="num">
										{formatVnd(
											topping.customerPrice * item.quantity * topping.quantity,
										)}
									</td>
								</tr>
							))}
						</Fragment>
					))}
				</tbody>
			</table>

			<div className={`invoice-sync is-${sync.tone}`}>
				<div className="invoice-sync-head">
					<span>Đồng bộ KiotViet FNB</span>
					<strong>{sync.label}</strong>
				</div>
				<p>{sync.detail}</p>
			</div>

			{invoice.kiotvietError ? (
				<div className="inline-warning">
					<IconWarning size={15} />
					<span>Lỗi KiotViet: {invoice.kiotvietError}</span>
				</div>
			) : null}

			<div className="detail-footer">
				<span>
					{sync.key === "synced"
						? "Đã đồng bộ lên KiotViet FNB."
						: sync.key === "pending"
							? "Hóa đơn đã lưu trên web, chưa đẩy KiotViet."
							: sync.key === "error"
								? "Chưa đồng bộ được KiotViet — có thể đẩy thủ công lại."
								: "Hóa đơn lưu nội bộ, chưa đồng bộ KiotViet."}
				</span>
				<div className="detail-footer-actions">
					{canPush ? (
						<button
							type="button"
							className="btn btn-primary btn-sm btn-kv-push"
							onClick={() => onPushKiotViet(invoice)}
							disabled={pushing || deleting}
							title="Tạo đơn KiotViet FNB ngay cho hóa đơn này"
						>
							<IconBolt size={16} />
							{pushing ? "Đang đẩy..." : "Đẩy KiotViet ngay"}
						</button>
					) : null}
					{onDelete ? (
						<button
							type="button"
							className="btn btn-ghost btn-sm btn-danger-ghost"
							onClick={() => onDelete(invoice)}
							disabled={deleting}
							title="Ẩn khỏi doanh thu nhưng vẫn giữ dữ liệu để đối soát"
						>
							<IconTrash size={16} />
							{deleting ? "Đang hủy..." : "Hủy hóa đơn"}
						</button>
					) : null}
					<button
						type="button"
						className="btn btn-ghost btn-sm"
						onClick={() => onReprint(invoice)}
					>
						<IconPrint size={16} />
						In lại 3 liên K80
					</button>
				</div>
			</div>
		</div>
	);
}
