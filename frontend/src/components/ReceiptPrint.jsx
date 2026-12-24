import { Fragment } from "react";
import {
	formatNumber,
	formatVnd,
	formatReceiptDateTime,
	paymentLabel,
} from "../utils/format.js";
import {
	isShopQrVisible,
	normalizeReceiptTemplate,
} from "../utils/receiptTemplate.js";
import { renderCustomReceiptHtml } from "../utils/receiptCustomTemplate.js";

const COPY_LABELS = {
	customer: "LIÊN 1 · GIAO KHÁCH",
	shop: "LIÊN 2 · LƯU QUẦY",
	kitchen: "LIÊN 3 · PHIẾU BẾP",
};

export function KitchenReceipt({ invoice, template }) {
	const tpl = normalizeReceiptTemplate(template);
	const items = Array.isArray(invoice.items) ? invoice.items : [];
	const shop = invoice.shopSnapshot || {};
	const shopName = shop.name || invoice.shopName || "BẢO MINH LEGACY";
	const totalQuantity = items.reduce(
		(sum, item) => sum + (Number(item.quantity) || 0),
		0,
	);

	return (
		<div className="receipt receipt-kitchen">
			{tpl.showCopyLabel ? (
				<div className="r-copy">{COPY_LABELS.kitchen}</div>
			) : null}

			<div className="r-head">
				<div className="r-brand">{shopName}</div>
				{tpl.kitchenTitle ? (
					<div className="r-title">{tpl.kitchenTitle}</div>
				) : null}
			</div>

			<div className="r-meta">
				<div className="r-meta-row">
					<span>Số đơn</span>
					<strong>{invoice.code || invoice.localCode || "—"}</strong>
				</div>
				{tpl.showTable && invoice.tableName ? (
					<div className="r-meta-row r-table-row">
						<span>Bàn / thẻ</span>
						<strong>{invoice.tableName}</strong>
					</div>
				) : null}
				<div className="r-meta-row">
					<span>Thời gian</span>
					<span>{formatReceiptDateTime(invoice.createdAt)}</span>
				</div>
				{tpl.showCashier ? (
					<div className="r-meta-row">
						<span>Thu ngân</span>
						<span>{invoice.cashierName || "Thu ngân"}</span>
					</div>
				) : null}
			</div>

			<div className="r-divider" />

			<ul className="r-kitchen-items">
				{items.map((item, index) => (
					<li key={`${item.productId || item.name}-${index}`}>
						<div className="r-kitchen-line">
							<strong className="r-kitchen-name">
								{item.name}
								{item.variantLabel ? ` · ${item.variantLabel}` : ""}
							</strong>
							<strong className="r-kitchen-qty">×{item.quantity}</strong>
						</div>
						{tpl.showItemNote && item.note ? (
							<div className="r-kitchen-note">Ghi chú: {item.note}</div>
						) : null}
						{tpl.showToppings &&
						Array.isArray(item.toppings) &&
						item.toppings.length ? (
							<ul className="r-kitchen-toppings">
								{item.toppings.map((topping, toppingIndex) => (
									<li
										key={`${topping.productId || topping.name}-${toppingIndex}`}
									>
										+ {topping.name}
										{topping.quantity > 1 ? ` ×${topping.quantity}` : ""}
									</li>
								))}
							</ul>
						) : null}
					</li>
				))}
			</ul>

			<div className="r-divider" />
			<div className="r-kitchen-total">Tổng {totalQuantity} món</div>
			{tpl.kitchenNote ? <div className="r-note">{tpl.kitchenNote}</div> : null}
			<ShopQrBlock tpl={tpl} copy="kitchen" />
			<div className="r-footer">
				{tpl.footerText ? `${tpl.footerText} · ` : ""}In lúc{" "}
				{formatReceiptDateTime(new Date().toISOString())}
			</div>
		</div>
	);
}

export function ShopQrBlock({ tpl, className = "", copy = "customer" }) {
	if (!tpl || !isShopQrVisible(tpl, copy) || !tpl.shopQrImage) return null;
	return (
		<div className={`r-shop-qr ${className}`.trim()}>
			{tpl.shopQrTitle ? (
				<div className="r-shop-qr-title">{tpl.shopQrTitle}</div>
			) : null}
			{tpl.shopQrSubtitle ? (
				<div className="r-shop-qr-sub">{tpl.shopQrSubtitle}</div>
			) : null}
			<img
				className="r-shop-qr-img"
				src={tpl.shopQrImage}
				alt="QR Shopee Bảo Minh"
			/>
			{tpl.shopQrCaption1 ? (
				<div className="r-shop-qr-cap">{tpl.shopQrCaption1}</div>
			) : null}
			{tpl.shopQrCaption2 ? (
				<div className="r-shop-qr-cap r-shop-qr-cap-sub">
					{tpl.shopQrCaption2}
				</div>
			) : null}
		</div>
	);
}

export function Receipt({ invoice, copy, template }) {
	if (!invoice) return null;
	const tpl = normalizeReceiptTemplate(template);

	// Mẫu HTML tùy chỉnh theo từng liên (soạn trong Chỉnh sửa mẫu in).
	const customHtml = renderCustomReceiptHtml(tpl, invoice, copy);
	if (customHtml) {
		return (
			<div
				className={`receipt receipt-custom receipt-custom-${copy}`}
				dangerouslySetInnerHTML={{ __html: customHtml }}
			/>
		);
	}

	if (copy === "kitchen")
		return <KitchenReceipt invoice={invoice} template={tpl} />;

	const isCustomer = copy === "customer";
	const items = Array.isArray(invoice.items) ? invoice.items : [];
	const shop = invoice.shopSnapshot || {};
	const shopName = shop.name || invoice.shopName || "BẢO MINH LEGACY";
	const shopAddress = shop.address || invoice.shopAddress || "";
	const shopPhone = shop.phone || invoice.shopPhone || "";
	const markup = Number(invoice.markupPercent) || 0;
	const title = isCustomer ? tpl.customerTitle : tpl.shopTitle;
	const footerPrefix = tpl.footerText ? `${tpl.footerText} · ` : "";
	// Mọi liên in đều dùng giá khách (đã cộng markup), không in giá gốc.
	const useCustomerPrices = true;

	const totalQuantity = items.reduce(
		(sum, item) => sum + (Number(item.quantity) || 0),
		0,
	);
	const promoDiscount = Number(invoice.promoDiscount) || 0;

	return (
		<div
			className={`receipt ${isCustomer ? "receipt-customer" : "receipt-shop"}`}
		>
			{tpl.showCopyLabel ? (
				<div className="r-copy">
					{COPY_LABELS[copy] || COPY_LABELS.customer}
				</div>
			) : null}

			<div className="r-head">
				<div className="r-brand">{shopName}</div>
				{tpl.showAddress && shopAddress ? (
					<div className="r-address">{shopAddress}</div>
				) : null}
				{tpl.showPhone && shopPhone ? (
					<div className="r-address">ĐT: {shopPhone}</div>
				) : null}
				{title ? <div className="r-title">{title}</div> : null}
				{!isCustomer && tpl.shopSubtitle ? (
					<div className="r-subtitle">{tpl.shopSubtitle}</div>
				) : null}
			</div>

			<div className="r-meta">
				<div className="r-meta-row">
					<span>Số HĐ</span>
					<strong>{invoice.code || invoice.localCode || "—"}</strong>
				</div>
				{tpl.showKiotVietCode &&
				invoice.kiotvietCode &&
				!String(invoice.code || "").includes(invoice.kiotvietCode) ? (
					<div className="r-meta-row">
						<span>KiotViet</span>
						<strong>{invoice.kiotvietCode}</strong>
					</div>
				) : null}
				{tpl.showTable && invoice.tableName ? (
					<div className="r-meta-row">
						<span>Bàn / thẻ</span>
						<strong>{invoice.tableName}</strong>
					</div>
				) : null}
				<div className="r-meta-row">
					<span>Thời gian</span>
					<span>{formatReceiptDateTime(invoice.createdAt)}</span>
				</div>
				{tpl.showCashier ? (
					<div className="r-meta-row">
						<span>Thu ngân</span>
						<span>{invoice.cashierName || "Thu ngân"}</span>
					</div>
				) : null}
				{tpl.showPayment ? (
					<div className="r-meta-row">
						<span>Hình thức</span>
						<span>{paymentLabel(invoice.paymentMethod)}</span>
					</div>
				) : null}
			</div>

			<table className="r-items">
				<thead>
					<tr>
						<th className="r-item-name">Tên món</th>
						<th className="r-c">SL</th>
						<th className="r-r">Đ.Giá</th>
						<th className="r-r">T.Tiền</th>
					</tr>
				</thead>
				<tbody>
					{items.map((item, index) => {
						const toppings =
							tpl.showToppings && Array.isArray(item.toppings)
								? item.toppings
								: [];
						const mainCustomer =
							item.mainCustomer != null ? item.mainCustomer : item.unitCustomer;
						return (
							<Fragment key={`${item.productId || item.name}-${index}`}>
								<tr>
									<td className="r-item-name">
										{item.name}
										{item.variantLabel ? (
											<span className="r-variant"> · {item.variantLabel}</span>
										) : null}
										{tpl.showUnit && item.unit ? (
											<span className="r-unit"> ({item.unit})</span>
										) : null}
										{tpl.showItemNote && item.note ? (
											<span className="r-item-note"> · {item.note}</span>
										) : null}
									</td>
									<td className="r-c">{item.quantity}</td>
									<td className="r-r">
										{formatNumber(
											useCustomerPrices ? mainCustomer : item.basePrice,
										)}
									</td>
									<td className="r-r">
										{formatNumber(
											useCustomerPrices
												? mainCustomer * item.quantity
												: item.basePrice * item.quantity,
										)}
									</td>
								</tr>
								{toppings.map((topping, toppingIndex) => (
									<tr
										key={`${item.productId || item.name}-${index}-topping-${topping.productId || toppingIndex}`}
										className="r-topping-row"
									>
										<td className="r-item-name r-topping-name">
											↳ {topping.name}
										</td>
										<td className="r-c">{item.quantity * topping.quantity}</td>
										<td className="r-r">
											{formatNumber(
												useCustomerPrices
													? topping.customerPrice
													: topping.basePrice,
											)}
										</td>
										<td className="r-r">
											{formatNumber(
												(useCustomerPrices
													? topping.customerPrice
													: topping.basePrice) *
													item.quantity *
													topping.quantity,
											)}
										</td>
									</tr>
								))}
							</Fragment>
						);
					})}
				</tbody>
			</table>

			<div className="r-divider" />

			{isCustomer ? (
				<>
					<div className="r-row">
						<span>Tổng tiền hàng ({totalQuantity} món)</span>
						<span>{formatVnd(invoice.customerGoods)}</span>
					</div>
					{invoice.customerDiscount > 0 ? (
						<div className="r-row">
							<span>Chiết khấu</span>
							<span>-{formatVnd(invoice.customerDiscount)}</span>
						</div>
					) : null}
					{tpl.showPromo && promoDiscount > 0 ? (
						<div className="r-row r-promo-row">
							<span>
								Khuyến mãi{invoice.promoCode ? ` (${invoice.promoCode})` : ""}
							</span>
							<span>-{formatVnd(promoDiscount)}</span>
						</div>
					) : null}
					<div className="r-total">
						<span>TỔNG CỘNG</span>
						<span>{formatVnd(invoice.customerTotal)}</span>
					</div>
					<div className="r-row">
						<span>Khách đã trả</span>
						<span>{formatVnd(invoice.customerTotal)}</span>
					</div>
					{invoice.paymentMethod === "cash" &&
					Number(invoice.cashReceived) > 0 ? (
						<>
							<div className="r-row">
								<span>Tiền khách đưa</span>
								<span>{formatVnd(invoice.cashReceived)}</span>
							</div>
							<div className="r-row">
								<span>Tiền thối</span>
								<span>{formatVnd(invoice.changeDue)}</span>
							</div>
						</>
					) : null}
					{tpl.customerNote || tpl.customerThanks ? (
						<div className="r-divider" />
					) : null}
					{tpl.customerNote ? (
						<div className="r-note">{tpl.customerNote}</div>
					) : null}
					{tpl.customerThanks ? (
						<div className="r-thanks">{tpl.customerThanks}</div>
					) : null}
				</>
			) : (
				<>
					<div className="r-row">
						<span>Tổng tiền hàng ({totalQuantity} món)</span>
						<span>{formatVnd(invoice.customerGoods)}</span>
					</div>
					{promoDiscount > 0 ? (
						<div className="r-row">
							<span>
								Khuyến mãi {invoice.promoCode ? `(${invoice.promoCode})` : ""}
							</span>
							<span>-{formatVnd(promoDiscount)}</span>
						</div>
					) : null}
					<div className="r-total">
						<span>KHÁCH THANH TOÁN</span>
						<span>{formatVnd(invoice.customerTotal)}</span>
					</div>
					{/* <div className="r-row">
						<span>Tổng tiền gốc quán</span>
						<span>{formatVnd(invoice.baseTotal)}</span>
					</div> */}
					{invoice.discountBase > 0 ? (
						<div className="r-row">
							<span>Chiết khấu gốc</span>
							<span>-{formatVnd(invoice.discountBase)}</span>
						</div>
					) : null}
					{/* <div className="r-total r-total-shop">
            <span>DOANH THU GỐC QUÁN</span>
            <span>{formatVnd(invoice.baseAfterDiscount)}</span>
          </div> */}

					{tpl.showPartnerBlock ? (
						<div className="r-recon">
							<div className="r-recon-title">ĐỐI TÁC</div>
							<div className="r-recon-row">
								<span>Phí đối tác:</span>
								<strong>{formatVnd(invoice.partnerShare)}</strong>
							</div>
							<div className="r-recon-row">
								<span>Khách đã trả:</span>
								<strong>{formatVnd(invoice.customerTotal)}</strong>
							</div>
							{/* <div className="r-recon-row r-recon-muted">
								<span>Ghi nhận KiotViet:</span>
								<span>{formatVnd(invoice.baseAfterDiscount)}</span>
							</div> */}
						</div>
					) : null}

					{/* {tpl.showSignatures ? (
						<>
							<div className="r-divider" />
							<div className="r-sign">
								<div>
									<span>Người lập</span>
									<i />
								</div>
								<div>
									<span>Đối tác / Kế toán</span>
									<i />
								</div>
							</div>
						</>
					) : null} */}
					{tpl.shopNote ? (
						<div className="r-note r-note-shop">{tpl.shopNote}</div>
					) : null}
				</>
			)}

			<ShopQrBlock tpl={tpl} copy={copy} />

			<div className="r-footer">
				{footerPrefix}In lúc {formatReceiptDateTime(new Date().toISOString())}
			</div>
		</div>
	);
}

export default function ReceiptPrint({ invoice, template }) {
	if (!invoice) return null;
	const tpl = normalizeReceiptTemplate(template);
	return (
		<div className="print-root" aria-hidden="true">
			<Receipt invoice={invoice} copy="customer" template={tpl} />
			<Receipt invoice={invoice} copy="shop" template={tpl} />
			{tpl.showKitchen ? (
				<Receipt invoice={invoice} copy="kitchen" template={tpl} />
			) : null}
		</div>
	);
}
