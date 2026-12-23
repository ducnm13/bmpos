const VND_FORMATTER = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });

export function formatNumber(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '0';
  return VND_FORMATTER.format(Math.round(number));
}

export function formatVnd(value) {
  return `${formatNumber(value)}đ`;
}

export function formatCompactVnd(value) {
  const number = Math.round(Number(value) || 0);
  if (Math.abs(number) >= 1_000_000_000) {
    return `${(number / 1_000_000_000).toFixed(1).replace('.', ',')} tỷ`;
  }
  if (Math.abs(number) >= 1_000_000) {
    return `${(number / 1_000_000).toFixed(1).replace('.', ',')} tr`;
  }
  return formatVnd(number);
}

export function parseDigits(value) {
  const digits = String(value == null ? '' : value).replace(/[^\d]/g, '');
  return digits ? Number(digits) : 0;
}

export function formatDigits(value) {
  const number = parseDigits(value);
  return number ? VND_FORMATTER.format(number) : '';
}

export function formatDateTime(iso) {
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) return '';
  const time = date.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Ho_Chi_Minh'
  });
  const day = date.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Ho_Chi_Minh'
  });
  return `${time} · ${day}`;
}

export function formatTime(iso) {
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZone: 'Asia/Ho_Chi_Minh'
  });
}

export function formatClock(date = new Date()) {
  return date.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Ho_Chi_Minh'
  });
}

export function formatReceiptDateTime(iso) {
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) return '';
  const time = date.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Ho_Chi_Minh'
  });
  const day = date.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Ho_Chi_Minh'
  });
  return `${time} - ${day}`;
}

export function monthKeyNow() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit'
  }).format(new Date());
  return parts.replace('-', '_');
}

export function monthLabel(key) {
  const match = /^(\d{4})_(\d{2})$/.exec(String(key || ''));
  if (!match) return String(key || '');
  return `Tháng ${match[2]}/${match[1]}`;
}

export function paymentLabel(method) {
  if (method === 'transfer') return 'Chuyển khoản';
  if (method === 'card') return 'Thẻ';
  if (method === 'wallet') return 'Ví điện tử';
  return 'Tiền mặt';
}

// Nhãn phân loại hiển thị kiểu KiotViet: "M · ly" → "M - ly".
const UNIT_WORDS = new Set([
  'ly',
  'phần',
  'cái',
  'chai',
  'lon',
  'tô',
  'dĩa',
  'suất',
  'hộp',
  'gói',
  'kg',
  'ml',
  'l',
  'ổ',
  'cuộn',
  'túi'
]);

export function formatVariantLabel(label) {
  return String(label || '')
    .replace(/\s*·\s*/g, ' - ')
    .split(' - ')
    .map((part, index, parts) =>
      index > 0 && UNIT_WORDS.has(part.toLowerCase()) ? part.toLowerCase() : part
    )
    .join(' - ')
    .trim();
}

export function normalizeVi(value) {
  return String(value == null ? '' : value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .trim();
}

export function buildCategoryMap(categories) {
  const map = new Map();
  for (const category of Array.isArray(categories) ? categories : []) {
    if (category && category.id != null) map.set(String(category.id), category);
  }
  return map;
}

/** Tra tỷ lệ cộng thêm theo danh mục KiotViet: danh mục → cha → % chung. */
export function resolveMarkupPercent(
  categoryId,
  categoryMap,
  markupByCategory,
  fallbackMarkupPercent
) {
  const map =
    categoryMap instanceof Map
      ? categoryMap
      : buildCategoryMap(categoryMap);
  const overrides =
    markupByCategory && typeof markupByCategory === 'object'
      ? markupByCategory
      : {};
  let current = categoryId == null ? '' : String(categoryId).trim();
  const seen = new Set();
  while (current && !seen.has(current)) {
    seen.add(current);
    if (Object.prototype.hasOwnProperty.call(overrides, current)) {
      const value = Number(overrides[current]);
      if (Number.isFinite(value)) return Math.min(200, Math.max(0, value));
    }
    const category = map.get(current);
    current = category && category.parentId != null ? String(category.parentId) : '';
  }
  return Math.min(200, Math.max(0, Number(fallbackMarkupPercent) || 0));
}

/**
 * Mirror of backend pricing engine, used for the live preview only.
 * The backend always recomputes and returns the authoritative invoice.
 * options: { categories, markupByCategory } để tính % cộng theo từng danh mục.
 */
export function calcTotals(
  items,
  discountBaseInput,
  markupPercent,
  scaleDiscount,
  options = {}
) {
  const markup = Math.min(200, Math.max(0, Number(markupPercent) || 0));
  const categoryMap = buildCategoryMap(options.categories);
  const markupByCategory = options.markupByCategory || {};
  const resolveMarkup = categoryId =>
    resolveMarkupPercent(
      categoryId,
      categoryMap,
      markupByCategory,
      markup
    );

  let baseTotal = 0;
  let customerGoods = 0;

  const lines = items.map((item) => {
    const quantity = Math.max(1, Math.round(Number(item.quantity) || 1));
    const basePrice = Math.max(0, Math.round(Number(item.basePrice) || 0));
    const itemCategoryId =
      item.categoryId == null ? '' : String(item.categoryId);
    const itemMarkup = Math.min(
      200,
      Math.max(0, Number(resolveMarkup(itemCategoryId)) || 0)
    );
    const itemFactor = 1 + itemMarkup / 100;
    const mainCustomer = Math.max(0, Math.round(basePrice * itemFactor));

    const toppings = (Array.isArray(item.toppings) ? item.toppings : []).map(
      (topping) => {
        const toppingQuantity = Math.max(
          1,
          Math.round(Number(topping.quantity) || 1)
        );
        const toppingBasePrice = Math.max(
          0,
          Math.round(Number(topping.basePrice) || 0)
        );
        const toppingCategoryId = topping.categoryId
          ? String(topping.categoryId)
          : itemCategoryId;
        const toppingMarkup = Math.min(
          200,
          Math.max(0, Number(resolveMarkup(toppingCategoryId)) || 0)
        );
        const customerPrice = Math.max(
          0,
          Math.round(toppingBasePrice * (1 + toppingMarkup / 100))
        );
        return {
          ...topping,
          quantity: toppingQuantity,
          basePrice: toppingBasePrice,
          customerPrice,
          markupPercent: toppingMarkup
        };
      }
    );

    const toppingBasePerUnit = toppings.reduce(
      (sum, topping) => sum + topping.basePrice * topping.quantity,
      0
    );
    const toppingCustomerPerUnit = toppings.reduce(
      (sum, topping) => sum + topping.customerPrice * topping.quantity,
      0
    );

    const unitBase = basePrice + toppingBasePerUnit;
    const unitCustomer = mainCustomer + toppingCustomerPerUnit;
    const lineBase = unitBase * quantity;
    const lineCustomer = unitCustomer * quantity;
    baseTotal += lineBase;
    customerGoods += lineCustomer;
    return {
      ...item,
      quantity,
      categoryId: itemCategoryId,
      basePrice,
      markupPercent: itemMarkup,
      mainCustomer,
      toppings,
      unitBase,
      unitCustomer,
      lineBase,
      lineCustomer
    };
  });

  const requestedDiscount = Math.max(0, Math.round(Number(discountBaseInput) || 0));
  const discountBase = Math.min(requestedDiscount, baseTotal);
  const baseAfterDiscount = baseTotal - discountBase;
  let discountFactor = 1 + markup / 100;
  const usedMarkups = [...new Set(lines.map(line => line.markupPercent))];
  if (usedMarkups.length === 1) {
    discountFactor = 1 + usedMarkups[0] / 100;
  } else if (baseTotal > 0) {
    discountFactor = customerGoods / baseTotal;
  }
  const customerDiscount = scaleDiscount
    ? Math.min(customerGoods, Math.round(discountBase * discountFactor))
    : Math.min(customerGoods, discountBase);
  const customerTotal = Math.max(0, customerGoods - customerDiscount);
  const partnerShare = Math.max(0, customerTotal - baseAfterDiscount);

  return {
    lines,
    markupPercent: markup,
    scaleDiscount: Boolean(scaleDiscount),
    baseTotal,
    requestedDiscount,
    discountBase,
    baseAfterDiscount,
    customerGoods,
    customerDiscount,
    customerTotal,
    partnerShare
  };
}
