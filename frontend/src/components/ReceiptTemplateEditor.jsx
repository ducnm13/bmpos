import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api.js';
import { Receipt } from './ReceiptPrint.jsx';
import { IconCheck, IconClose, IconRefresh } from './Icons.jsx';
import {
  DEFAULT_RECEIPT_TEMPLATE,
  RECEIPT_TEXT_LIMITS,
  SAMPLE_RECEIPT_INVOICE,
  normalizeReceiptTemplate
} from '../utils/receiptTemplate.js';
import {
  CUSTOM_TEMPLATE_SAMPLES,
  CUSTOM_TEMPLATE_TOKEN_GROUPS,
  CUSTOM_TEMPLATE_TOKEN_LABELS,
  customHtmlFieldForCopy,
  formatCustomTemplateHtml,
  getDefaultCustomTemplateHtml,
  sanitizeCustomTemplateHtml
} from '../utils/receiptCustomTemplate.js';

const COPY_TABS = [
  { key: 'customer', label: 'Liên khách', field: 'customHtmlCustomer' },
  { key: 'shop', label: 'Liên quầy', field: 'customHtmlShop' },
  { key: 'kitchen', label: 'Phiếu bếp', field: 'customHtmlKitchen' }
];

function copyLabel(copy) {
  return (COPY_TABS.find((item) => item.key === copy) || COPY_TABS[0]).label;
}

function copyField(copy) {
  return customHtmlFieldForCopy(copy);
}

function qrToggleFieldForCopy(copy) {
  if (copy === 'kitchen') return 'showShopQrKitchen';
  if (copy === 'shop') return 'showShopQrShop';
  return 'showShopQrCustomer';
}

function hasAnyCustomHtml(template) {
  return COPY_TABS.some((item) => String(template?.[item.field] || '').trim());
}

const TOGGLE_GROUPS = [
  {
    title: 'Thông tin cửa hàng',
    hint: 'Phần đầu bill',
    toggles: [
      {
        key: 'showCopyLabel',
        title: 'Nhãn liên in',
        desc: 'Hiện khung “Liên 1 · Giao khách”, “Liên 2 · Lưu quầy”, “Liên 3 · Phiếu bếp”.'
      },
      {
        key: 'showAddress',
        title: 'Địa chỉ quán',
        desc: 'Lấy từ cấu hình “Địa chỉ in bill”.'
      },
      {
        key: 'showPhone',
        title: 'Hotline',
        desc: 'Lấy từ cấu hình “Hotline”.'
      }
    ]
  },
  {
    title: 'Chi tiết món',
    hint: 'Bảng hàng hóa',
    toggles: [
      {
        key: 'showUnit',
        title: 'Đơn vị tính',
        desc: 'Hiện “(Ly)”, “(Phần)” cạnh tên món.'
      },
      {
        key: 'showItemNote',
        title: 'Ghi chú món',
        desc: 'Hiện ghi chú thu ngân nhập cho từng dòng (cả phiếu bếp).'
      },
      {
        key: 'showToppings',
        title: 'Món thêm',
        desc: 'In các dòng món thêm thụt dưới món chính (cả phiếu bếp).'
      }
    ]
  },
  {
    title: 'Thông tin đơn',
    hint: 'Khối meta',
    toggles: [
      {
        key: 'showKiotVietCode',
        title: 'Mã KiotViet',
        desc: 'Hiện mã đơn FNB khi khác mã nội bộ.'
      },
      {
        key: 'showTable',
        title: 'Bàn / thẻ',
        desc: 'Hiện tên bàn hoặc thẻ khách trên bill và phiếu bếp.'
      },
      {
        key: 'showCashier',
        title: 'Thu ngân',
        desc: 'Hiện tên người thu ngân trên bill.'
      },
      {
        key: 'showPayment',
        title: 'Hình thức thanh toán',
        desc: 'Tiền mặt / Chuyển khoản / Thẻ / Ví.'
      },
      {
        key: 'showPromo',
        title: 'Khuyến mãi',
        desc: 'Hiện mã và số tiền được giảm trên liên khách.'
      }
    ]
  },
  {
    title: 'Phiếu bếp',
    hint: 'In kèm liên 3',
    toggles: [
      {
        key: 'showKitchen',
        title: 'In phiếu bếp (liên 3)',
        desc: 'Tự động in thêm phiếu bếp chỉ có tên món và số lượng.'
      }
    ]
  }
];

function TextField({ id, label, value, field, multiline, onChange, hint }) {
  const limit = RECEIPT_TEXT_LIMITS[field] || 200;
  return (
    <div className="field template-field">
      <label htmlFor={id}>
        {label}
        <span className="field-hint">
          {hint ? `${hint} · ` : ''}
          {String(value || '').length}/{limit}
        </span>
      </label>
      {multiline ? (
        <textarea
          id={id}
          className="text-input template-textarea"
          rows={3}
          maxLength={limit}
          value={value || ''}
          onChange={(event) => onChange(field, event.target.value)}
        />
      ) : (
        <input
          id={id}
          className="text-input"
          type="text"
          maxLength={limit}
          value={value || ''}
          onChange={(event) => onChange(field, event.target.value)}
        />
      )}
    </div>
  );
}

function ToggleRow({ title, desc, checked, onChange }) {
  return (
    <div className="switch-row switch-row-compact template-toggle">
      <div>
        <span className="switch-title">{title}</span>
        <p className="switch-desc">{desc}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={title}
        className={`switch ${checked ? 'is-on' : ''}`}
        onClick={() => onChange(!checked)}
      >
        <span />
      </button>
    </div>
  );
}

function ToolButton({ onClick, active, title, children, disabled }) {
  return (
    <button
      type="button"
      className={`tpl-tool ${active ? 'is-active' : ''}`}
      title={title}
      aria-label={title}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export default function ReceiptTemplateEditor({
  open,
  template,
  shop,
  onClose,
  onSaved,
  onToast,
  onAuthError
}) {
  const [draft, setDraft] = useState(() => normalizeReceiptTemplate(template));
  const [tab, setTab] = useState('customer');
  const [mode, setMode] = useState('standard');
  const [sourceMode, setSourceMode] = useState(false);
  const [fontFamily, setFontFamily] = useState('Arial');
  const [fontSize, setFontSize] = useState(14);
  const [fontSizeText, setFontSizeText] = useState('14');
  const [saving, setSaving] = useState(false);
  const editorRef = useRef(null);
  const qrInputRef = useRef(null);
  const savedRangeRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const normalized = normalizeReceiptTemplate(template);
    setDraft(normalized);
    const firstCustom = COPY_TABS.find((item) => String(normalized[item.field] || '').trim());
    setTab(firstCustom ? firstCustom.key : 'customer');
    setMode(hasAnyCustomHtml(normalized) ? 'custom' : 'standard');
    setSourceMode(false);
    setFontFamily('Arial');
    setFontSize(14);
    setFontSizeText('14');
    savedRangeRef.current = null;
  }, [open, template]);

  // Khi mở tab mẫu HTML tùy chỉnh / đổi liên / quay lại chế độ soạn thảo: nạp HTML của liên vào editor.
  // Nếu liên chưa có mẫu riêng, nạp sẵn bản HTML của mẫu mặc định để sửa trực tiếp trên giao diện.
  useEffect(() => {
    if (!open || mode !== 'custom' || sourceMode) return;
    const el = editorRef.current;
    if (!el) return;
    const field = copyField(tab);
    const savedHtml = String(draft[field] || '');
    const html = savedHtml.trim()
      ? savedHtml
      : getDefaultCustomTemplateHtml(tab, draft);
    if (el.innerHTML !== html) {
      el.innerHTML = html;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode, sourceMode, tab]);

  const sampleInvoice = useMemo(
    () => ({
      ...SAMPLE_RECEIPT_INVOICE,
      bankQrUrl:
        'https://img.vietqr.io/image/970436-0123456789-compact2.png?amount=128600&addInfo=BML%20BM20261207-123456',
      shopSnapshot: {
        name: shop?.shopName || SAMPLE_RECEIPT_INVOICE.shopSnapshot.name,
        address: shop?.shopAddress || '',
        phone: shop?.shopPhone || ''
      }
    }),
    [shop?.shopName, shop?.shopAddress, shop?.shopPhone]
  );

  const dirty = useMemo(
    () =>
      JSON.stringify(normalizeReceiptTemplate(draft)) !==
      JSON.stringify(normalizeReceiptTemplate(template)),
    [draft, template]
  );

  const syncFromEditor = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    const html = el.innerHTML;
    const field = copyField(tab);
    setDraft((previous) =>
      previous[field] === html ? previous : { ...previous, [field]: html }
    );
  }, [tab]);

  const saveSelection = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    const selection = window.getSelection();
    if (!selection || !selection.rangeCount) return;
    const range = selection.getRangeAt(0);
    if (el.contains(range.commonAncestorContainer)) {
      savedRangeRef.current = range.cloneRange();
    }
  }, []);

  const restoreSelection = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    const selection = window.getSelection();
    if (!selection) return;
    selection.removeAllRanges();
    const saved = savedRangeRef.current;
    if (saved && el.contains(saved.commonAncestorContainer)) {
      selection.addRange(saved);
      return;
    }
    const range = document.createRange();
    range.selectNodeContents(el);
    range.collapse(false);
    selection.addRange(range);
  }, []);

  const execCommand = useCallback(
    (command, value = null) => {
      if (sourceMode) return;
      restoreSelection();
      try {
        document.execCommand('styleWithCSS', false, false);
        document.execCommand(command, false, value);
      } catch (_error) {
        /* trình duyệt cũ có thể không hỗ trợ lệnh */
      }
      saveSelection();
      syncFromEditor();
    },
    [restoreSelection, saveSelection, sourceMode, syncFromEditor]
  );

  const applyFontSize = useCallback(
    (nextSize) => {
      const px = Math.min(36, Math.max(8, Math.round(Number(nextSize) || 14)));
      setFontSize(px);
      setFontSizeText(String(px));
      if (sourceMode) return;
      restoreSelection();
      try {
        document.execCommand('styleWithCSS', false, false);
        document.execCommand('fontSize', false, '7');
      } catch (_error) {
        /* ignore */
      }
      const el = editorRef.current;
      if (el) {
        el.querySelectorAll('font[size="7"]').forEach((node) => {
          node.removeAttribute('size');
          node.style.fontSize = `${px}px`;
        });
      }
      saveSelection();
      syncFromEditor();
    },
    [restoreSelection, saveSelection, sourceMode, syncFromEditor]
  );

  const insertToken = useCallback(
    (key) => {
      if (sourceMode || !key) return;
      const el = editorRef.current;
      if (!el) return;
      const label = CUSTOM_TEMPLATE_TOKEN_LABELS[key] || key;
      restoreSelection();
      const selection = window.getSelection();
      if (!selection || !selection.rangeCount) return;
      const range = selection.getRangeAt(0);
      range.deleteContents();
      const chip = document.createElement('span');
      chip.className = 'tpl-token';
      chip.setAttribute('contenteditable', 'false');
      chip.setAttribute('data-token', key);
      chip.textContent = label;
      const space = document.createTextNode('\u00A0');
      range.insertNode(space);
      range.insertNode(chip);
      range.setStartAfter(space);
      range.collapse(true);
      selection.removeAllRanges();
      selection.addRange(range);
      saveSelection();
      syncFromEditor();
    },
    [restoreSelection, saveSelection, sourceMode, syncFromEditor]
  );

  const handleEditorInput = useCallback(() => {
    syncFromEditor();
  }, [syncFromEditor]);

  const handleEditorPaste = useCallback(
    (event) => {
      event.preventDefault();
      const text = (event.clipboardData || window.clipboardData)?.getData('text/plain') || '';
      if (!text) return;
      try {
        document.execCommand('insertText', false, text);
      } catch (_error) {
        /* ignore */
      }
      saveSelection();
      syncFromEditor();
    },
    [saveSelection, syncFromEditor]
  );

  const selectCopy = useCallback(
    (copy) => {
      if (copy === tab) return;
      if (mode === 'custom' && !sourceMode) {
        syncFromEditor();
      } else if (mode === 'custom' && sourceMode) {
        const nextField = copyField(copy);
        const raw = draft[nextField] || '';
        const formatted = formatCustomTemplateHtml(raw);
        if (formatted && formatted !== raw) {
          setDraft((previous) => ({ ...previous, [nextField]: formatted }));
        }
      }
      setTab(copy);
    },
    [tab, mode, sourceMode, syncFromEditor, draft]
  );

  const applySample = useCallback(
    (key) => {
      const sample = CUSTOM_TEMPLATE_SAMPLES.find((item) => item.key === key);
      if (!sample) return;
      const field = copyField(tab);
      const currentHtml = String(draft[field] || '');
      const formatted = formatCustomTemplateHtml(sample.html) || sample.html;
      if (
        currentHtml.trim() &&
        currentHtml.trim() !== sample.html.trim() &&
        currentHtml.trim() !== formatted.trim() &&
        !window.confirm(`Thay nội dung mẫu ${copyLabel(tab)} hiện tại bằng mẫu gợi ý?`)
      ) {
        return;
      }
      savedRangeRef.current = null;
      setDraft((previous) => ({ ...previous, [field]: formatted }));
      if (!sourceMode && editorRef.current) {
        editorRef.current.innerHTML = formatted;
      }
    },
    [draft, tab, sourceMode]
  );

  const clearCustom = useCallback(() => {
    const field = copyField(tab);
    const currentHtml = String(draft[field] || '');
    if (!currentHtml.trim()) return;
    if (
      !window.confirm(
        `Xóa mẫu HTML tùy chỉnh của ${copyLabel(tab)} và dùng lại mẫu K80 tiêu chuẩn cho liên này?`
      )
    ) {
      return;
    }
    savedRangeRef.current = null;
    const nextDraft = { ...draft, [field]: '' };
    setDraft(nextDraft);
    if (editorRef.current) {
      editorRef.current.innerHTML = getDefaultCustomTemplateHtml(tab, nextDraft);
    }
  }, [draft, tab]);

  const toggleSource = useCallback(() => {
    if (sourceMode) {
      setSourceMode(false);
      return;
    }
    const field = copyField(tab);
    const current = String(draft[field] || '');
    if (current.trim()) {
      const formatted = formatCustomTemplateHtml(current);
      if (formatted !== current) {
        setDraft((previous) => ({ ...previous, [field]: formatted }));
      }
    }
    setSourceMode(true);
  }, [sourceMode, tab, draft]);

  const formatSource = useCallback(() => {
    const field = copyField(tab);
    const raw = String(draft[field] || '');
    if (!raw.trim()) return;
    const formatted = formatCustomTemplateHtml(raw);
    if (formatted !== raw) {
      setDraft((previous) => ({ ...previous, [field]: formatted }));
    }
  }, [draft, tab]);

  if (!open) return null;

  const activeCopyField = copyField(tab);
  const activeDraftHtml = String(draft[activeCopyField] || '');
  const hasActiveCustom = Boolean(activeDraftHtml.trim());
  const defaultSeedHtml = hasActiveCustom
    ? ''
    : getDefaultCustomTemplateHtml(tab, draft);
  const sourceValue = hasActiveCustom
    ? activeDraftHtml
    : sourceMode
      ? formatCustomTemplateHtml(defaultSeedHtml)
      : '';

  const updateField = (field, value) => {
    setDraft((previous) => ({ ...previous, [field]: value }));
  };

  const handleQrFile = (event) => {
    const file = event.target.files && event.target.files[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) {
      if (onToast) {
        onToast({
          type: 'error',
          title: 'Ảnh QR không hợp lệ',
          message: 'Chỉ nhận ảnh PNG, JPG, WEBP hoặc GIF.'
        });
      }
      return;
    }
    if (file.size > 400 * 1024) {
      if (onToast) {
        onToast({
          type: 'error',
          title: 'Ảnh QR quá lớn',
          message: 'Chọn ảnh QR tối đa 400KB để lưu cùng mẫu in.'
        });
      }
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      if (/^data:image\//i.test(result)) updateField('shopQrImage', result);
    };
    reader.onerror = () => {
      if (onToast) {
        onToast({
          type: 'error',
          title: 'Không đọc được ảnh QR',
          message: 'Thử chọn ảnh khác.'
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleReset = () => {
    if (!window.confirm('Khôi phục mẫu in về nội dung mặc định?')) return;
    const defaults = { ...DEFAULT_RECEIPT_TEMPLATE };
    setDraft(defaults);
    setSourceMode(false);
    savedRangeRef.current = null;
    if (editorRef.current) {
      editorRef.current.innerHTML = getDefaultCustomTemplateHtml(tab, defaults);
    }
  };

  const handleClose = () => {
    if (dirty && !window.confirm('Bỏ các thay đổi chưa lưu của mẫu in?')) return;
    onClose();
  };

  const handleSave = async () => {
    if (saving) return;
    if (mode === 'custom' && !sourceMode) syncFromEditor();
    setSaving(true);
    try {
      const customerHtml = sanitizeCustomTemplateHtml(draft.customHtmlCustomer || '');
      const shopHtml = sanitizeCustomTemplateHtml(draft.customHtmlShop || '');
      const kitchenHtml = sanitizeCustomTemplateHtml(draft.customHtmlKitchen || '');
      const normalized = normalizeReceiptTemplate({
        ...draft,
        customHtmlCustomer: customerHtml,
        customHtmlShop: shopHtml,
        customHtmlKitchen: kitchenHtml,
        customHtml: customerHtml
      });
      const result = await api.saveSettings({ receipt: normalized });
      setDraft(normalized);
      onSaved(result.settings);
      const savedCopies = [];
      if (normalized.customHtmlCustomer) savedCopies.push('liên khách');
      if (normalized.customHtmlShop) savedCopies.push('liên quầy');
      if (normalized.customHtmlKitchen) savedCopies.push('phiếu bếp');
      onToast({
        type: 'success',
        title: 'Đã lưu mẫu in',
        message: savedCopies.length
          ? `Đã lưu mẫu HTML riêng cho ${savedCopies.join(' · ')}; liên để trống dùng mẫu K80 tiêu chuẩn.`
          : 'Mẫu K80 tiêu chuẩn áp dụng cho lần in tiếp theo trên mọi quầy thu ngân.'
      });
      onClose();
    } catch (error) {
      if (error.status === 401 && onAuthError) {
        onAuthError(error.message);
      } else {
        onToast({ type: 'error', title: 'Lưu mẫu in thất bại', message: error.message });
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="modal-overlay template-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Chỉnh sửa mẫu in"
    >
      <div className="template-editor">
        <header className="template-editor-head">
          <div className="template-editor-title">
            <span className="template-eyebrow">MẪU IN K80 · 3 LIÊN</span>
            <h2>Chỉnh sửa mẫu in</h2>
            <p>
              Mỗi liên (khách · quầy · bếp) có mẫu HTML riêng; Source được định dạng
              xuống dòng và thụt lề để dễ đọc.
            </p>
          </div>

          <div
            className="template-mode-tabs"
            role="tablist"
            aria-label="Kiểu chỉnh sửa mẫu in"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'standard'}
              className={mode === 'standard' ? 'is-active' : ''}
              onClick={() => setMode('standard')}
            >
              Mẫu K80 tiêu chuẩn
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'custom'}
              className={mode === 'custom' ? 'is-active' : ''}
              onClick={() => setMode('custom')}
            >
              Mẫu HTML tùy chỉnh
              {hasAnyCustomHtml(draft) ? <span className="template-mode-dot" /> : null}
            </button>
          </div>

          <div className="template-editor-actions">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleReset}
              disabled={saving}
            >
              <IconRefresh size={16} />
              Mặc định
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleSave}
              disabled={saving || !dirty}
            >
              <IconCheck size={16} />
              {saving ? 'Đang lưu...' : dirty ? 'Lưu mẫu in' : 'Đã lưu'}
            </button>
            <button
              type="button"
              className="modal-close template-close"
              onClick={handleClose}
              aria-label="Đóng"
            >
              <IconClose size={18} />
            </button>
          </div>
        </header>

        <div className="template-editor-body">
          {mode === 'standard' ? (
            <div className="template-form">
              {TOGGLE_GROUPS.map((group) => (
                <section className="template-section" key={group.title}>
                  <div className="template-section-head">
                    <h3>{group.title}</h3>
                    <span>{group.hint}</span>
                  </div>
                  {group.toggles.map((toggle) => (
                    <ToggleRow
                      key={toggle.key}
                      title={toggle.title}
                      desc={toggle.desc}
                      checked={Boolean(draft[toggle.key])}
                      onChange={(value) => updateField(toggle.key, value)}
                    />
                  ))}
                </section>
              ))}

              <section className="template-section">
                <div className="template-section-head">
                  <h3>Liên giao khách</h3>
                  <span>Liên 1</span>
                </div>
                <TextField
                  id="tpl-customer-title"
                  field="customerTitle"
                  label="Tiêu đề"
                  hint="Để trống để ẩn"
                  value={draft.customerTitle}
                  onChange={updateField}
                />
                <TextField
                  id="tpl-customer-note"
                  field="customerNote"
                  label="Ghi chú cuối bill"
                  value={draft.customerNote}
                  onChange={updateField}
                  multiline
                />
                <TextField
                  id="tpl-customer-thanks"
                  field="customerThanks"
                  label="Lời cảm ơn"
                  value={draft.customerThanks}
                  onChange={updateField}
                />
              </section>

              <section className="template-section">
                <div className="template-section-head">
                  <h3>Phiếu VietQR riêng</h3>
                  <span>In trước khi thu tiền</span>
                </div>
                <TextField
                  id="tpl-transfer-note"
                  field="transferNote"
                  label="Ghi chú trên phiếu QR"
                  value={draft.transferNote}
                  onChange={updateField}
                  multiline
                />
                <TextField
                  id="tpl-qr-label"
                  field="qrLabel"
                  label="Nhãn trên mã QR"
                  value={draft.qrLabel}
                  onChange={updateField}
                />
              </section>

              <section className="template-section">
                <div className="template-section-head">
                  <h3>Liên lưu quầy</h3>
                  <span>Liên 2 · Đối soát</span>
                </div>
                <TextField
                  id="tpl-shop-title"
                  field="shopTitle"
                  label="Tiêu đề"
                  hint="Để trống để ẩn"
                  value={draft.shopTitle}
                  onChange={updateField}
                />
                <TextField
                  id="tpl-shop-subtitle"
                  field="shopSubtitle"
                  label="Dòng phụ dưới tiêu đề"
                  value={draft.shopSubtitle}
                  onChange={updateField}
                />
                <ToggleRow
                  title="Khối đối soát đối tác"
                  desc="Cộng thêm (+X%), tiền chia đối tác, khách đã trả."
                  checked={Boolean(draft.showPartnerBlock)}
                  onChange={(value) => updateField('showPartnerBlock', value)}
                />
                <ToggleRow
                  title="Ô chữ ký"
                  desc="Người lập và Đối tác / Kế toán."
                  checked={Boolean(draft.showSignatures)}
                  onChange={(value) => updateField('showSignatures', value)}
                />
                <TextField
                  id="tpl-shop-note"
                  field="shopNote"
                  label="Ghi chú nội bộ"
                  value={draft.shopNote}
                  onChange={updateField}
                  multiline
                />
              </section>

              <section className="template-section">
                <div className="template-section-head">
                  <h3>Phiếu bếp</h3>
                  <span>Liên 3 · Không giá</span>
                </div>
                <TextField
                  id="tpl-kitchen-title"
                  field="kitchenTitle"
                  label="Tiêu đề"
                  hint="Để trống để ẩn"
                  value={draft.kitchenTitle}
                  onChange={updateField}
                />
                <TextField
                  id="tpl-kitchen-note"
                  field="kitchenNote"
                  label="Ghi chú cho bếp"
                  value={draft.kitchenNote}
                  onChange={updateField}
                  multiline
                />
              </section>

              <section className="template-section">
                <div className="template-section-head">
                  <h3>QR Shopee trong hóa đơn</h3>
                  <span>Đã chuyển sang tab Mẫu HTML tùy chỉnh</span>
                </div>
                <p className="tpl-rte-hint">
                  Cụm QR Shopee (bật/tắt, ảnh QR, tiêu đề, dòng phụ, lời nhắn) được
                  chỉnh cùng bill trong tab <strong>Mẫu HTML tùy chỉnh</strong>; mẫu
                  K80 tiêu chuẩn vẫn in QR theo cấu hình đó.
                </p>
              </section>

              <section className="template-section">
                <div className="template-section-head">
                  <h3>Chân trang</h3>
                  <span>Áp dụng cả 3 liên</span>
                </div>
                <TextField
                  id="tpl-footer"
                  field="footerText"
                  label="Tên đơn vị ở chân bill"
                  hint="Để trống chỉ in giờ in"
                  value={draft.footerText}
                  onChange={updateField}
                />
              </section>
            </div>
          ) : (
            <div className="template-form tpl-custom-form">
              <div className="tpl-copy-bar">
                <span className="tpl-copy-label">Mẫu riêng cho từng liên</span>
                <div
                  className="tpl-copy-tabs"
                  role="tablist"
                  aria-label="Chọn liên cần soạn mẫu HTML"
                >
                  {COPY_TABS.map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      role="tab"
                      aria-selected={tab === item.key}
                      className={tab === item.key ? 'is-active' : ''}
                      onClick={() => selectCopy(item.key)}
                    >
                      {item.label}
                      {String(draft[item.field] || '').trim() ? (
                        <span className="template-mode-dot" />
                      ) : null}
                    </button>
                  ))}
                </div>
                <p className="tpl-copy-hint">
                  Đang sửa: <strong>{copyLabel(tab)}</strong>.{' '}
                  {hasActiveCustom
                    ? 'Mẫu riêng của liên này được lưu độc lập.'
                    : 'Đang hiển thị mẫu mặc định — sửa trực tiếp trên giao diện rồi bấm Lưu mẫu in để tạo mẫu riêng.'}
                </p>
              </div>

              <div className="tpl-custom-top">
                <label className="tpl-sample-pick">
                  <span>Mẫu gợi ý cho {copyLabel(tab).toLowerCase()}</span>
                  <select
                    value=""
                    aria-label="Chọn mẫu gợi ý"
                    onChange={(event) => {
                      const value = event.target.value;
                      event.target.value = '';
                      if (value) applySample(value);
                    }}
                  >
                    <option value="">— Chọn mẫu gợi ý —</option>
                    {CUSTOM_TEMPLATE_SAMPLES.map((sample) => (
                      <option key={sample.key} value={sample.key}>
                        {sample.label}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm tpl-clear-custom"
                  onClick={clearCustom}
                  disabled={!hasActiveCustom || saving}
                >
                  Xóa mẫu liên này
                </button>
              </div>

              <div className="tpl-rte-toolbar" role="toolbar" aria-label="Thanh công cụ soạn mẫu in">
                <div className="tpl-rte-row">
                  <ToolButton
                    title="Xem / sửa mã HTML (Source)"
                    active={sourceMode}
                    onClick={toggleSource}
                  >
                    &lt;/&gt; Source
                  </ToolButton>
                  <ToolButton
                    title="Định dạng lại mã HTML cho dễ đọc"
                    disabled={!sourceMode}
                    onClick={formatSource}
                  >
                    Format
                  </ToolButton>
                  <select
                    className="tpl-rte-select"
                    aria-label="Phông chữ"
                    value={fontFamily}
                    disabled={sourceMode}
                    onChange={(event) => {
                      setFontFamily(event.target.value);
                      execCommand('fontName', event.target.value);
                    }}
                  >
                    <option value="Arial">Arial</option>
                    <option value="'Times New Roman', Times, serif">Times New Roman</option>
                    <option value="'Courier New', Courier, monospace">Courier New</option>
                    <option value="'Be Vietnam Pro', Arial, sans-serif">Be Vietnam Pro</option>
                  </select>
                  <div className="tpl-size-group" aria-label="Cỡ chữ (px)">
                    <ToolButton
                      title="Giảm cỡ chữ"
                      disabled={sourceMode || fontSize <= 8}
                      onClick={() => applyFontSize(fontSize - 1)}
                    >
                      −
                    </ToolButton>
                    <input
                      type="number"
                      min="8"
                      max="36"
                      value={fontSizeText}
                      aria-label="Cỡ chữ"
                      disabled={sourceMode}
                      onChange={(event) => setFontSizeText(event.target.value)}
                      onBlur={() => applyFontSize(fontSizeText)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                          event.preventDefault();
                          applyFontSize(fontSizeText);
                        }
                      }}
                    />
                    <ToolButton
                      title="Tăng cỡ chữ"
                      disabled={sourceMode || fontSize >= 36}
                      onClick={() => applyFontSize(fontSize + 1)}
                    >
                      +
                    </ToolButton>
                  </div>
                  <span className="tpl-tool-sep" />
                  <ToolButton title="In đậm" disabled={sourceMode} onClick={() => execCommand('bold')}>
                    <b>B</b>
                  </ToolButton>
                  <ToolButton title="In nghiêng" disabled={sourceMode} onClick={() => execCommand('italic')}>
                    <i>I</i>
                  </ToolButton>
                  <ToolButton title="Gạch chân" disabled={sourceMode} onClick={() => execCommand('underline')}>
                    <u>U</u>
                  </ToolButton>
                  <ToolButton title="Gạch ngang" disabled={sourceMode} onClick={() => execCommand('strikeThrough')}>
                    <s>S</s>
                  </ToolButton>
                  <label className="tpl-color-pick" title="Màu chữ">
                    <span>A</span>
                    <input
                      type="color"
                      defaultValue="#111111"
                      aria-label="Màu chữ"
                      disabled={sourceMode}
                      onChange={(event) => execCommand('foreColor', event.target.value)}
                    />
                  </label>
                  <span className="tpl-tool-sep" />
                  <ToolButton title="Căn trái" disabled={sourceMode} onClick={() => execCommand('justifyLeft')}>
                    Trái
                  </ToolButton>
                  <ToolButton title="Căn giữa" disabled={sourceMode} onClick={() => execCommand('justifyCenter')}>
                    Giữa
                  </ToolButton>
                  <ToolButton title="Căn phải" disabled={sourceMode} onClick={() => execCommand('justifyRight')}>
                    Phải
                  </ToolButton>
                  <span className="tpl-tool-sep" />
                  <ToolButton title="Danh sách chấm" disabled={sourceMode} onClick={() => execCommand('insertUnorderedList')}>
                    • DS
                  </ToolButton>
                  <ToolButton title="Danh sách số" disabled={sourceMode} onClick={() => execCommand('insertOrderedList')}>
                    1. DS
                  </ToolButton>
                  <ToolButton title="Đường kẻ ngang" disabled={sourceMode} onClick={() => execCommand('insertHorizontalRule')}>
                    ―
                  </ToolButton>
                  <ToolButton title="Xóa định dạng" disabled={sourceMode} onClick={() => execCommand('removeFormat')}>
                    Xóa ĐD
                  </ToolButton>
                  <ToolButton title="Hoàn tác" disabled={sourceMode} onClick={() => execCommand('undo')}>
                    ↶
                  </ToolButton>
                  <ToolButton title="Làm lại" disabled={sourceMode} onClick={() => execCommand('redo')}>
                    ↷
                  </ToolButton>
                </div>
                <div className="tpl-rte-row tpl-rte-row-tokens">
                  <label className="tpl-token-pick">
                    <span>Chèn trường động</span>
                    <select
                      value=""
                      aria-label="Chèn trường động vào mẫu in"
                      disabled={sourceMode}
                      onChange={(event) => {
                        const token = event.target.value;
                        event.target.value = '';
                        if (token) insertToken(token);
                      }}
                    >
                      <option value="">＋ Chèn trường động...</option>
                      {CUSTOM_TEMPLATE_TOKEN_GROUPS.map((group) => (
                        <optgroup key={group.label} label={group.label}>
                          {group.tokens.map((key) => (
                            <option key={key} value={key}>
                              {CUSTOM_TEMPLATE_TOKEN_LABELS[key] || key}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </label>
                  <span className={`tpl-rte-status ${hasActiveCustom ? 'is-on' : ''}`}>
                    {hasActiveCustom
                      ? `Đang dùng mẫu tùy chỉnh cho ${copyLabel(tab).toLowerCase()}`
                      : `Mẫu mặc định (${copyLabel(tab).toLowerCase()}) — sửa trực tiếp để tạo mẫu riêng`}
                  </span>
                </div>
              </div>

              {sourceMode ? (
                <textarea
                  className="tpl-rte-source"
                  value={sourceValue}
                  maxLength={RECEIPT_TEXT_LIMITS.customHtml}
                  spellCheck={false}
                  autoCapitalize="off"
                  autoCorrect="off"
                  aria-label={`Mã HTML mẫu ${copyLabel(tab).toLowerCase()}`}
                  onChange={(event) => updateField(activeCopyField, event.target.value)}
                />
              ) : (
                <div
                  ref={editorRef}
                  className="tpl-rte-editor"
                  contentEditable
                  suppressContentEditableWarning
                  role="textbox"
                  aria-multiline="true"
                  aria-label={`Nội dung mẫu ${copyLabel(tab).toLowerCase()}`}
                  onInput={handleEditorInput}
                  onKeyUp={saveSelection}
                  onMouseUp={saveSelection}
                  onBlur={saveSelection}
                  onPaste={handleEditorPaste}
                />
              )}

              <section className="template-section tpl-qr-shopee-section">
                <div className="template-section-head">
                  <h3>QR Shopee trong bill</h3>
                  <span>Áp dụng khi in liên khách / liên quầy</span>
                </div>
                {COPY_TABS.map((item) => (
                  <ToggleRow
                    key={item.key}
                    title={`Hiển thị QR trên ${item.label.toLowerCase()}`}
                    desc={
                      item.key === 'kitchen'
                        ? 'In khối QR Shopee trên phiếu bếp (mặc định tắt).'
                        : `In khối QR Shopee trên ${item.label.toLowerCase()} (ảnh + tiêu đề + lời nhắn, hoặc tự chèn khi mẫu chưa có token QR).`
                    }
                    checked={Boolean(draft[qrToggleFieldForCopy(item.key)])}
                    onChange={(value) =>
                      updateField(qrToggleFieldForCopy(item.key), value)
                    }
                  />
                ))}
                <div className="tpl-qr-editor">
                  <div className="tpl-qr-preview">
                    {draft.shopQrImage ? (
                      <img src={draft.shopQrImage} alt="Xem trước QR trên hóa đơn" />
                    ) : (
                      <span>Chưa có ảnh QR</span>
                    )}
                  </div>
                  <div className="tpl-qr-side">
                    <div className="tpl-qr-actions">
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => qrInputRef.current && qrInputRef.current.click()}
                      >
                        Chọn ảnh QR...
                      </button>
                      <input
                        ref={qrInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        onChange={handleQrFile}
                        hidden
                      />
                      {draft.shopQrImage !== DEFAULT_RECEIPT_TEMPLATE.shopQrImage ? (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() =>
                            updateField('shopQrImage', DEFAULT_RECEIPT_TEMPLATE.shopQrImage)
                          }
                        >
                          Dùng QR mặc định
                        </button>
                      ) : null}
                    </div>
                    <p className="tpl-qr-hint">
                      PNG/JPG/WEBP/GIF, tối đa 400KB. QR mặc định trỏ tới
                      shopee.vn/baominhcoffee; có thể tải ảnh QR Shopee chính
                      thức của quán để thay thế.
                    </p>
                  </div>
                </div>
                <TextField
                  id="tpl-shop-qr-title"
                  field="shopQrTitle"
                  label="Tiêu đề QR"
                  hint="Để trống để ẩn"
                  value={draft.shopQrTitle}
                  onChange={updateField}
                />
                <TextField
                  id="tpl-shop-qr-subtitle"
                  field="shopQrSubtitle"
                  label="Dòng phụ dưới tiêu đề QR"
                  hint="Để trống để ẩn"
                  value={draft.shopQrSubtitle}
                  onChange={updateField}
                />
                <TextField
                  id="tpl-shop-qr-caption1"
                  field="shopQrCaption1"
                  label="Dòng chữ dưới QR (1)"
                  value={draft.shopQrCaption1}
                  onChange={updateField}
                />
                <TextField
                  id="tpl-shop-qr-caption2"
                  field="shopQrCaption2"
                  label="Dòng chữ dưới QR (2)"
                  value={draft.shopQrCaption2}
                  onChange={updateField}
                />
              </section>

              <p className="tpl-rte-hint">
                Chọn liên cần sửa ở trên; liên chưa có mẫu riêng sẽ hiện sẵn mẫu mặc định
                để sửa trực tiếp. Có thể chọn mẫu gợi ý, sửa rich-text hoặc bấm Source để
                chỉnh HTML (tự động xuống dòng / thụt lề, bấm Format để định dạng lại).
                Trường động tự điền theo hóa đơn thật; bấm Lưu mẫu in để lưu thành mẫu
                riêng cho từng liên.
              </p>
            </div>
          )}

          <div className="template-preview-panel">
            <div className="template-preview-head">
              <div>
                <strong>Xem trước mẫu in</strong>
                <span>Khổ 80mm · đen trắng</span>
              </div>
              <div className="template-tabs" role="tablist" aria-label="Chọn liên xem trước">
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'customer'}
                  className={tab === 'customer' ? 'is-active' : ''}
                  onClick={() => selectCopy('customer')}
                >
                  Liên khách
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'shop'}
                  className={tab === 'shop' ? 'is-active' : ''}
                  onClick={() => selectCopy('shop')}
                >
                  Liên quầy
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'kitchen'}
                  className={tab === 'kitchen' ? 'is-active' : ''}
                  onClick={() => selectCopy('kitchen')}
                >
                  Phiếu bếp
                </button>
              </div>
            </div>

            <div className="template-preview-scroll">
              <div className="template-paper">
                <Receipt
                  invoice={sampleInvoice}
                  copy={tab}
                  template={draft}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
