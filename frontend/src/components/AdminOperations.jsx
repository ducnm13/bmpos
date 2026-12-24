import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api.js';
import { formatNumber, formatVnd, normalizeVi } from '../utils/format.js';
import {
  IconBank,
  IconCard,
  IconCheck,
  IconRefresh,
  IconSearch,
  IconTrash,
  IconWarning
} from './Icons.jsx';

const KINDS = [
  { key: 'table', label: 'Bàn / Thẻ' },
  { key: 'takeaway', label: 'Mang về' },
  { key: 'delivery', label: 'Giao đi' }
];

const EMPTY_TABLE = { name: '', code: '', kind: 'table', sortOrder: 0, isActive: true };

const EMPTY_PROMO = {
  code: '',
  name: '',
  discountType: 'percent',
  discountValue: '',
  minOrder: '',
  maxDiscount: '',
  usageLimit: '',
  isActive: true,
  startsAt: '',
  endsAt: ''
};

const BANK_TEMPLATES = [
  { value: 'compact2', label: 'Compact 2 (khuyến nghị)' },
  { value: 'compact', label: 'Compact' },
  { value: 'qr_only', label: 'Chỉ mã QR' },
  { value: 'print', label: 'Bản in' }
];

function toDateInput(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
}

function promoToForm(promo) {
  return {
    code: promo.code || '',
    name: promo.name || '',
    discountType: promo.discountType === 'amount' ? 'amount' : 'percent',
    discountValue: String(promo.discountValue ?? ''),
    minOrder: String(promo.minOrder ?? ''),
    maxDiscount: String(promo.maxDiscount ?? ''),
    usageLimit: String(promo.usageLimit ?? ''),
    isActive: promo.isActive !== false,
    startsAt: toDateInput(promo.startsAt),
    endsAt: toDateInput(promo.endsAt)
  };
}

function TablesPanel({ onToast, onAuthError }) {
  const [tables, setTables] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState(EMPTY_TABLE);
  const [editingId, setEditingId] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getAdminTables();
      setTables(Array.isArray(data.tables) ? data.tables : []);
      setError('');
    } catch (err) {
      if (err.status === 401) onAuthError();
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [onAuthError]);

  useEffect(() => {
    load();
  }, [load]);

  const resetForm = () => {
    setForm(EMPTY_TABLE);
    setEditingId(null);
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!form.name.trim()) {
      onToast({ type: 'error', title: 'Thiếu tên', message: 'Nhập tên bàn/thẻ trước khi lưu.' });
      return;
    }
    setBusy(true);
    try {
      const payload = {
        name: form.name.trim(),
        code: form.code.trim(),
        kind: form.kind,
        sortOrder: Number(form.sortOrder) || 0,
        isActive: form.isActive
      };
      if (editingId) await api.updateTable(editingId, payload);
      else await api.createTable(payload);
      onToast({
        type: 'success',
        title: editingId ? 'Đã cập nhật bàn/thẻ' : 'Đã thêm bàn/thẻ',
        message: payload.name
      });
      resetForm();
      await load();
    } catch (err) {
      if (err.status === 401) onAuthError();
      onToast({ type: 'error', title: 'Không lưu được', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  const edit = (table) => {
    setEditingId(table.id);
    setForm({
      name: table.name,
      code: table.code,
      kind: table.kind,
      sortOrder: table.sortOrder,
      isActive: table.isActive
    });
  };

  const remove = async (table) => {
    if (!window.confirm(`Xóa ${table.name}? Hóa đơn cũ vẫn giữ tên bàn.`)) return;
    try {
      await api.deleteTable(table.id);
      onToast({ type: 'success', title: 'Đã xóa bàn/thẻ', message: table.name });
      if (editingId === table.id) resetForm();
      await load();
    } catch (err) {
      if (err.status === 401) onAuthError();
      onToast({ type: 'error', title: 'Không xóa được', message: err.message });
    }
  };

  const grouped = useMemo(() => {
    return {
      quick: tables.filter((table) => table.kind !== 'table'),
      dining: tables.filter((table) => table.kind === 'table')
    };
  }, [tables]);

  return (
    <div className="ops-grid">
      <form className="ops-form" onSubmit={submit}>
        <h3>{editingId ? 'Sửa bàn / thẻ' : 'Thêm bàn / thẻ'}</h3>
        <label>
          Tên hiển thị
          <input
            type="text"
            value={form.name}
            maxLength={80}
            placeholder="VD: THẺ 31 hoặc Bàn VIP"
            onChange={(event) => setForm({ ...form, name: event.target.value })}
          />
        </label>
        <label>
          Mã (không dấu)
          <input
            type="text"
            value={form.code}
            maxLength={40}
            placeholder="Để trống để tự sinh"
            onChange={(event) => setForm({ ...form, code: event.target.value.toUpperCase() })}
          />
        </label>
        <label>
          Loại
          <select
            value={form.kind}
            onChange={(event) => setForm({ ...form, kind: event.target.value })}
          >
            {KINDS.map((kind) => (
              <option key={kind.key} value={kind.key}>
                {kind.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Thứ tự
          <input
            type="number"
            value={form.sortOrder}
            onChange={(event) => setForm({ ...form, sortOrder: event.target.value })}
          />
        </label>
        <label className="ops-check">
          <input
            type="checkbox"
            checked={form.isActive}
            onChange={(event) => setForm({ ...form, isActive: event.target.checked })}
          />
          Đang sử dụng
        </label>
        <div className="ops-form-actions">
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
            <IconCheck size={15} /> {busy ? 'Đang lưu...' : editingId ? 'Lưu thay đổi' : 'Thêm bàn'}
          </button>
          {editingId ? (
            <button type="button" className="btn btn-ghost btn-sm" onClick={resetForm}>
              Hủy
            </button>
          ) : null}
        </div>
      </form>

      <div className="ops-list">
        <div className="ops-list-head">
          <h3>Sơ đồ hiện tại</h3>
          <button type="button" className="icon-btn" onClick={load} title="Tải lại">
            <IconRefresh size={16} />
          </button>
        </div>
        {error ? (
          <div className="inline-warning">
            <IconWarning size={15} /> <span>{error}</span>
          </div>
        ) : null}
        {loading ? <p className="ops-muted">Đang tải...</p> : null}
        {!loading && !tables.length ? (
          <p className="ops-muted">Chưa có bàn/thẻ nào. Thêm ở khung bên trái.</p>
        ) : null}

        {grouped.quick.length ? (
          <>
            <h4 className="ops-group-title">Mang về / Giao đi</h4>
            <div className="ops-chips">
              {grouped.quick.map((table) => (
                <div key={table.id} className={`ops-chip ${table.isActive ? '' : 'is-off'}`}>
                  <span>{table.name}</span>
                  <small>{table.code}</small>
                  <button type="button" onClick={() => edit(table)} title="Sửa">
                    Sửa
                  </button>
                  <button type="button" onClick={() => remove(table)} title="Xóa">
                    <IconTrash size={13} />
                  </button>
                </div>
              ))}
            </div>
          </>
        ) : null}

        {grouped.dining.length ? (
          <>
            <h4 className="ops-group-title">Bàn / Thẻ ({grouped.dining.length})</h4>
            <div className="ops-chips">
              {grouped.dining.map((table) => (
                <div key={table.id} className={`ops-chip ${table.isActive ? '' : 'is-off'}`}>
                  <span>
                    <IconCard size={13} /> {table.name}
                  </span>
                  <small>{table.code}</small>
                  <button type="button" onClick={() => edit(table)} title="Sửa">
                    Sửa
                  </button>
                  <button type="button" onClick={() => remove(table)} title="Xóa">
                    <IconTrash size={13} />
                  </button>
                </div>
              ))}
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}

function PromosPanel({ onToast, onAuthError }) {
  const [promos, setPromos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState(EMPTY_PROMO);
  const [editingId, setEditingId] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getPromos();
      setPromos(Array.isArray(data.promos) ? data.promos : []);
      setError('');
    } catch (err) {
      if (err.status === 401) onAuthError();
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [onAuthError]);

  useEffect(() => {
    load();
  }, [load]);

  const resetForm = () => {
    setForm(EMPTY_PROMO);
    setEditingId(null);
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!form.code.trim()) {
      onToast({ type: 'error', title: 'Thiếu mã', message: 'Nhập mã khuyến mãi.' });
      return;
    }
    if (Number(form.discountValue) <= 0) {
      onToast({ type: 'error', title: 'Giá trị không hợp lệ', message: 'Mức giảm phải lớn hơn 0.' });
      return;
    }
    setBusy(true);
    try {
      const payload = {
        code: form.code.trim().toUpperCase(),
        name: form.name.trim(),
        discountType: form.discountType,
        discountValue: Number(form.discountValue) || 0,
        minOrder: Number(form.minOrder) || 0,
        maxDiscount: Number(form.maxDiscount) || 0,
        usageLimit: Number(form.usageLimit) || 0,
        isActive: form.isActive,
        startsAt: form.startsAt ? `${form.startsAt} 00:00:00` : null,
        endsAt: form.endsAt ? `${form.endsAt} 23:59:59` : null
      };
      if (editingId) await api.updatePromo(editingId, payload);
      else await api.createPromo(payload);
      onToast({
        type: 'success',
        title: editingId ? 'Đã cập nhật mã' : 'Đã tạo mã khuyến mãi',
        message: payload.code
      });
      resetForm();
      await load();
    } catch (err) {
      if (err.status === 401) onAuthError();
      onToast({ type: 'error', title: 'Không lưu được', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  const edit = (promo) => {
    setEditingId(promo.id);
    setForm(promoToForm(promo));
  };

  const remove = async (promo) => {
    if (!window.confirm(`Xóa mã ${promo.code}?`)) return;
    try {
      await api.deletePromo(promo.id);
      onToast({ type: 'success', title: 'Đã xóa mã', message: promo.code });
      if (editingId === promo.id) resetForm();
      await load();
    } catch (err) {
      if (err.status === 401) onAuthError();
      onToast({ type: 'error', title: 'Không xóa được', message: err.message });
    }
  };

  return (
    <div className="ops-grid">
      <form className="ops-form" onSubmit={submit}>
        <h3>{editingId ? 'Sửa mã khuyến mãi' : 'Tạo mã khuyến mãi'}</h3>
        <label>
          Mã
          <input
            type="text"
            value={form.code}
            maxLength={40}
            placeholder="VD: KHAITRUONG"
            onChange={(event) => setForm({ ...form, code: event.target.value.toUpperCase() })}
          />
        </label>
        <label>
          Tên chương trình
          <input
            type="text"
            value={form.name}
            maxLength={160}
            placeholder="VD: Khai trương giảm 10%"
            onChange={(event) => setForm({ ...form, name: event.target.value })}
          />
        </label>
        <div className="ops-row">
          <label>
            Kiểu giảm
            <select
              value={form.discountType}
              onChange={(event) => setForm({ ...form, discountType: event.target.value })}
            >
              <option value="percent">Theo %</option>
              <option value="amount">Số tiền (đ)</option>
            </select>
          </label>
          <label>
            Giá trị
            <input
              type="number"
              min="0"
              value={form.discountValue}
              onChange={(event) => setForm({ ...form, discountValue: event.target.value })}
            />
          </label>
        </div>
        <div className="ops-row">
          <label>
            Đơn tối thiểu
            <input
              type="number"
              min="0"
              value={form.minOrder}
              onChange={(event) => setForm({ ...form, minOrder: event.target.value })}
            />
          </label>
          <label>
            Giảm tối đa
            <input
              type="number"
              min="0"
              value={form.maxDiscount}
              onChange={(event) => setForm({ ...form, maxDiscount: event.target.value })}
            />
          </label>
        </div>
        <div className="ops-row">
          <label>
            Giới hạn lượt
            <input
              type="number"
              min="0"
              value={form.usageLimit}
              onChange={(event) => setForm({ ...form, usageLimit: event.target.value })}
            />
          </label>
          <label>
            Từ ngày
            <input
              type="date"
              value={form.startsAt}
              onChange={(event) => setForm({ ...form, startsAt: event.target.value })}
            />
          </label>
          <label>
            Đến ngày
            <input
              type="date"
              value={form.endsAt}
              onChange={(event) => setForm({ ...form, endsAt: event.target.value })}
            />
          </label>
        </div>
        <label className="ops-check">
          <input
            type="checkbox"
            checked={form.isActive}
            onChange={(event) => setForm({ ...form, isActive: event.target.checked })}
          />
          Đang áp dụng
        </label>
        <div className="ops-form-actions">
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
            <IconCheck size={15} /> {busy ? 'Đang lưu...' : editingId ? 'Lưu thay đổi' : 'Tạo mã'}
          </button>
          {editingId ? (
            <button type="button" className="btn btn-ghost btn-sm" onClick={resetForm}>
              Hủy
            </button>
          ) : null}
        </div>
      </form>

      <div className="ops-list">
        <div className="ops-list-head">
          <h3>Mã đang có</h3>
          <button type="button" className="icon-btn" onClick={load} title="Tải lại">
            <IconRefresh size={16} />
          </button>
        </div>
        {error ? (
          <div className="inline-warning">
            <IconWarning size={15} /> <span>{error}</span>
          </div>
        ) : null}
        {loading ? <p className="ops-muted">Đang tải...</p> : null}
        {!loading && !promos.length ? (
          <p className="ops-muted">Chưa có mã khuyến mãi nào.</p>
        ) : null}
        <div className="promo-list">
          {promos.map((promo) => (
            <div key={promo.id} className={`promo-item ${promo.isActive ? '' : 'is-off'}`}>
              <div className="promo-item-main">
                <strong>{promo.code}</strong>
                <span>{promo.name || 'Không có tên'}</span>
              </div>
              <div className="promo-item-meta">
                <span className="promo-value">
                  {promo.discountType === 'amount'
                    ? formatVnd(promo.discountValue)
                    : `${formatNumber(promo.discountValue)}%`}
                </span>
                <span>
                  Đơn từ {formatVnd(promo.minOrder)}
                  {promo.maxDiscount > 0 ? ` · tối đa ${formatVnd(promo.maxDiscount)}` : ''}
                </span>
                <span>
                  Đã dùng {formatNumber(promo.usedCount)}
                  {promo.usageLimit > 0 ? `/${formatNumber(promo.usageLimit)}` : ''} ·{' '}
                  {promo.isActive ? 'Đang áp dụng' : 'Đã tắt'}
                </span>
              </div>
              <div className="promo-item-actions">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => edit(promo)}>
                  Sửa
                </button>
                <button
                  type="button"
                  className="icon-btn danger"
                  onClick={() => remove(promo)}
                  title="Xóa"
                >
                  <IconTrash size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function BankPanel({ onToast, onAuthError }) {
  const [form, setForm] = useState({
    enabled: false,
    bankId: '',
    bankName: '',
    accountNo: '',
    accountName: '',
    template: 'compact2',
    addInfoPrefix: 'BML'
  });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getBank();
      if (data.bank) setForm({ ...form, ...data.bank });
      setError('');
    } catch (err) {
      if (err.status === 401) onAuthError();
      setError(err.message);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onAuthError]);

  useEffect(() => {
    load();
  }, [load]);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      await api.saveBank(form);
      onToast({
        type: 'success',
        title: 'Đã lưu cấu hình ngân hàng',
        message: form.enabled ? 'VietQR đã bật cho thanh toán chuyển khoản.' : 'VietQR đang tắt.'
      });
    } catch (err) {
      if (err.status === 401) onAuthError();
      onToast({ type: 'error', title: 'Không lưu được', message: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="bank-form" onSubmit={submit}>
      <div className="bank-form-head">
        <div>
          <h3>
            <IconBank size={18} /> VietQR · Chuyển khoản
          </h3>
          <p>
            Mã QR sinh tự động theo đúng tổng bill và nội dung chuyển khoản. Dùng mã BIN/ID ngân
            hàng VietQR (VD: 970436 Vietcombank, 970422 MB Bank).
          </p>
        </div>
        <label className="switch-row">
          <input
            type="checkbox"
            checked={form.enabled}
            onChange={(event) => setForm({ ...form, enabled: event.target.checked })}
          />
          <span>{form.enabled ? 'Đang bật' : 'Đang tắt'}</span>
        </label>
      </div>

      {error ? (
        <div className="inline-warning">
          <IconWarning size={15} /> <span>{error}</span>
        </div>
      ) : null}

      <div className="ops-row">
        <label>
          Mã ngân hàng (BIN / ID)
          <input
            type="text"
            value={form.bankId}
            maxLength={40}
            placeholder="VD: 970436"
            onChange={(event) => setForm({ ...form, bankId: event.target.value })}
          />
        </label>
        <label>
          Tên ngân hàng
          <input
            type="text"
            value={form.bankName}
            maxLength={120}
            placeholder="VD: Vietcombank"
            onChange={(event) => setForm({ ...form, bankName: event.target.value })}
          />
        </label>
      </div>

      <div className="ops-row">
        <label>
          Số tài khoản
          <input
            type="text"
            value={form.accountNo}
            maxLength={40}
            placeholder="VD: 0123456789"
            onChange={(event) => setForm({ ...form, accountNo: event.target.value })}
          />
        </label>
        <label>
          Chủ tài khoản
          <input
            type="text"
            value={form.accountName}
            maxLength={120}
            placeholder="VD: NGUYEN VAN A"
            onChange={(event) => setForm({ ...form, accountName: event.target.value })}
          />
        </label>
      </div>

      <div className="ops-row">
        <label>
          Kiểu ảnh QR
          <select
            value={form.template}
            onChange={(event) => setForm({ ...form, template: event.target.value })}
          >
            {BANK_TEMPLATES.map((template) => (
              <option key={template.value} value={template.value}>
                {template.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Tiền tố nội dung CK
          <input
            type="text"
            value={form.addInfoPrefix}
            maxLength={20}
            placeholder="VD: BML"
            onChange={(event) => setForm({ ...form, addInfoPrefix: event.target.value })}
          />
        </label>
      </div>

      <div className="ops-form-actions">
        <button type="submit" className="btn btn-primary btn-sm" disabled={busy || loading}>
          <IconCheck size={15} /> {busy ? 'Đang lưu...' : 'Lưu cấu hình'}
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={load} disabled={busy}>
          <IconRefresh size={15} /> Tải lại
        </button>
      </div>

      <p className="ops-muted">
        Lưu ý: số tiền trên QR luôn bằng tổng khách thanh toán tại thời điểm bấm xác nhận. Nếu dùng
        app ngân hàng quét mã, nội dung CK sẽ tự điền đúng mã đơn.
      </p>
    </form>
  );
}

function DatabasePanel({ database }) {
  if (!database) {
    return <p className="ops-muted">Chưa có thông tin kết nối cơ sở dữ liệu.</p>;
  }
  return (
    <div className="db-panel">
      <div className={`db-status ${database.available ? 'is-ok' : 'is-off'}`}>
        <span className="db-dot" />
        <strong>{database.available ? 'MySQL đã kết nối' : 'MySQL chưa kết nối'}</strong>
        <span>{database.database || 'bm_pos'}</span>
      </div>
      {database.error ? <p className="ops-muted">{database.error}</p> : null}
      <ul className="db-facts">
        <li>
          <strong>Hóa đơn</strong>
          <span>Lưu trong bảng invoices (JSON gốc + cột tổng hợp) và vẫn xuất CSV/JSON theo tháng.</span>
        </li>
        <li>
          <strong>Bàn / thẻ</strong>
          <span>Bảng dining_tables, dùng cho sơ đồ phục vụ ở màn hình thu ngân.</span>
        </li>
        <li>
          <strong>Khuyến mãi</strong>
          <span>Bảng promo_codes, server xác thực và tính giảm giá khi thanh toán.</span>
        </li>
        <li>
          <strong>Tồn kho</strong>
          <span>
            Bảng product_inventory theo từng SKU; tự trừ khi thanh toán, hoàn lại khi xóa mềm và
            kiểm tra lại khi khôi phục hóa đơn (sao lưu thêm ở data/inventory.json).
          </span>
        </li>
        <li>
          <strong>Cấu hình</strong>
          <span>Bảng app_settings giữ thông tin ngân hàng/VietQR.</span>
        </li>
      </ul>
    </div>
  );
}

function TriStateCheckbox({ checked, indeterminate, onChange, disabled, label }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = Boolean(indeterminate && !checked);
  }, [indeterminate, checked]);
  return (
    <input
      ref={ref}
      type="checkbox"
      className="menu-vis-check"
      checked={checked}
      disabled={disabled}
      onChange={(event) => onChange(event.target.checked)}
      aria-label={label}
    />
  );
}

function collectCategoryIds(groups) {
  const ids = new Set();
  for (const group of groups || []) {
    for (const id of group.categoryIds || []) ids.add(String(id));
  }
  return ids;
}

function MenuVisibilityPanel({ onToast, onAuthError }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [mode, setMode] = useState('all');
  const [selected, setSelected] = useState(() => new Set());
  const [search, setSearch] = useState('');

  const applyData = useCallback((payload) => {
    setData(payload);
    const nextMode = payload && payload.mode === 'selected' ? 'selected' : 'all';
    setMode(nextMode);
    const groups = (payload && Array.isArray(payload.groups) && payload.groups) || [];
    if (nextMode === 'selected') {
      setSelected(new Set(((payload && payload.visibleCategoryIds) || []).map(String)));
    } else {
      setSelected(collectCategoryIds(groups));
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const payload = await api.getMenuVisibility();
      applyData(payload);
      setError('');
    } catch (err) {
      if (err.status === 401) onAuthError();
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [applyData, onAuthError]);

  useEffect(() => {
    load();
  }, [load]);

  const groups = useMemo(() => (data && Array.isArray(data.groups) ? data.groups : []), [data]);
  const allIds = useMemo(() => collectCategoryIds(groups), [groups]);
  const keyword = normalizeVi(search);

  const visibleGroups = useMemo(() => {
    if (!keyword) return groups;
    const result = [];
    for (const group of groups) {
      const groupMatches =
        normalizeVi(group.name).includes(keyword) || normalizeVi(group.key).includes(keyword);
      const subs = (group.subs || []).filter((sub) => normalizeVi(sub.name).includes(keyword));
      if (!groupMatches && !subs.length) continue;
      result.push({ ...group, subs: groupMatches ? group.subs || [] : subs });
    }
    return result;
  }, [groups, keyword]);

  const selectedCount = useMemo(() => {
    let count = 0;
    for (const id of allIds) if (selected.has(id)) count += 1;
    return count;
  }, [allIds, selected]);

  const editable = mode === 'selected' && !saving;

  const chooseMode = (nextMode) => {
    if (saving) return;
    if (nextMode === 'selected' && selected.size === 0 && allIds.size > 0) {
      setSelected(new Set(allIds));
    }
    setMode(nextMode);
  };

  const toggleIds = (ids, checked) => {
    setSelected((previous) => {
      const next = new Set(previous);
      for (const id of ids || []) {
        if (checked) next.add(String(id));
        else next.delete(String(id));
      }
      return next;
    });
  };

  const selectAll = () => setSelected(new Set(allIds));
  const clearAll = () => setSelected(new Set());

  const save = async () => {
    if (saving) return;
    if (mode === 'selected' && selectedCount === 0) {
      onToast({
        type: 'error',
        title: 'Chưa chọn nhóm món',
        message: 'Chọn ít nhất một nhóm món hoặc chuyển sang “Hiển thị tất cả nhóm”.'
      });
      return;
    }
    setSaving(true);
    try {
      const payload = {
        mode,
        visibleCategoryIds: mode === 'selected' ? Array.from(selected) : []
      };
      const result = await api.saveMenuVisibility(payload);
      applyData(result);
      onToast({
        type: 'success',
        title: 'Đã lưu hiển thị món',
        message:
          result.mode === 'selected'
            ? `Quầy thu ngân chỉ hiển thị ${formatNumber(result.visibleProducts)}/${formatNumber(result.totalProducts)} món.`
            : `Quầy thu ngân hiển thị tất cả ${formatNumber(result.totalProducts)} món.`
      });
    } catch (err) {
      if (err.status === 401) onAuthError();
      onToast({ type: 'error', title: 'Không lưu được', message: err.message });
    } finally {
      setSaving(false);
    }
  };

  if (loading && !data) {
    return <p className="ops-muted">Đang tải danh mục KiotViet...</p>;
  }

  return (
    <div className="menu-vis">
      <div>
        <p className="menu-vis-lead">
          Chọn nhóm món được phép hiển thị trên quầy thu ngân. Ví dụ: chỉ bật{' '}
          <strong>MINI MART</strong> thì quầy thu ngân chỉ còn thực đơn Mini Mart. Món
          thuộc nhóm bỏ chọn sẽ bị ẩn khỏi lưới món, tìm kiếm và bộ lọc danh mục.
        </p>
      </div>

      {error ? (
        <div className="inline-warning">
          <IconWarning size={15} /> <span>{error}</span>
        </div>
      ) : null}

      {data && data.catalogError ? (
        <div className="inline-warning">
          <IconWarning size={15} />
          <span>KiotViet tạm lỗi, đang dùng danh mục đã tải trước: {data.catalogError}</span>
        </div>
      ) : null}

      <div className="menu-vis-modes" role="radiogroup" aria-label="Phạm vi hiển thị món">
        <button
          type="button"
          role="radio"
          aria-checked={mode === 'all'}
          className={`menu-vis-mode ${mode === 'all' ? 'is-active' : ''}`}
          onClick={() => chooseMode('all')}
          disabled={saving}
        >
          <strong>Hiển thị tất cả nhóm</strong>
          <span>Quầy thu ngân dùng toàn bộ thực đơn KiotViet như hiện tại.</span>
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={mode === 'selected'}
          className={`menu-vis-mode ${mode === 'selected' ? 'is-active' : ''}`}
          onClick={() => chooseMode('selected')}
          disabled={saving}
        >
          <strong>Chỉ hiển thị nhóm được chọn</strong>
          <span>Ẩn mọi nhóm không được chọn khỏi quầy thu ngân.</span>
        </button>
      </div>

      <div className="menu-vis-summary">
        <span>
          Đang áp dụng:{' '}
          <strong>
            {data && data.mode === 'selected'
              ? `${formatNumber(data.visibleProducts)}/${formatNumber(data.totalProducts)} món`
              : `tất cả ${formatNumber((data && data.totalProducts) || 0)} món`}
          </strong>
        </span>
        <span>
          {mode === 'selected'
            ? `Đã chọn ${selectedCount}/${allIds.size} danh mục`
            : 'Danh sách bên dưới đang chọn tất cả'}
        </span>
      </div>

      <div className="menu-vis-toolbar">
        <label className="menu-vis-search">
          <IconSearch size={16} />
          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Tìm nhóm hoặc danh mục con..."
            aria-label="Tìm nhóm món"
            disabled={!groups.length}
          />
        </label>
        <div className="menu-vis-quick">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={selectAll}
            disabled={!editable || selectedCount === allIds.size}
          >
            Chọn tất cả
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={clearAll}
            disabled={!editable || selectedCount === 0}
          >
            Bỏ chọn tất cả
          </button>
        </div>
      </div>

      <div className="menu-vis-list" aria-label="Danh sách nhóm món hiển thị">
        {!groups.length ? (
          <div className="menu-vis-empty">
            Chưa có nhóm món nào trong danh mục KiotViet.
          </div>
        ) : null}
        {groups.length && !visibleGroups.length ? (
          <div className="menu-vis-empty">Không tìm thấy nhóm món phù hợp.</div>
        ) : null}
        {visibleGroups.map((group) => {
          const groupIds = (group.categoryIds || []).map(String);
          const groupChecked =
            groupIds.length > 0 && groupIds.every((id) => selected.has(id));
          const groupPartial =
            !groupChecked && groupIds.some((id) => selected.has(id));
          return (
            <div className="menu-vis-group" key={group.key}>
              <label className={`menu-vis-row is-group ${editable ? '' : 'is-locked'}`}>
                <TriStateCheckbox
                  checked={groupChecked}
                  indeterminate={groupPartial}
                  onChange={(checked) => toggleIds(groupIds, checked)}
                  disabled={!editable}
                  label={`Chọn nhóm ${group.name}`}
                />
                <span className="menu-vis-name">{group.name}</span>
                <span className="menu-vis-count">{formatNumber(group.productCount)} món</span>
              </label>
              {Array.isArray(group.subs) && group.subs.length ? (
                <div className="menu-vis-subs">
                  {group.subs.map((sub) => {
                    const subIds = (sub.categoryIds || []).map(String);
                    const subChecked =
                      subIds.length > 0 && subIds.every((id) => selected.has(id));
                    const subPartial =
                      !subChecked && subIds.some((id) => selected.has(id));
                    return (
                      <label
                        className={`menu-vis-row is-sub ${editable ? '' : 'is-locked'}`}
                        key={sub.key}
                      >
                        <TriStateCheckbox
                          checked={subChecked}
                          indeterminate={subPartial}
                          onChange={(checked) => toggleIds(subIds, checked)}
                          disabled={!editable}
                          label={`Chọn ${sub.name}`}
                        />
                        <span className="menu-vis-name">{sub.name}</span>
                        <span className="menu-vis-count">
                          {formatNumber(sub.productCount)} món
                        </span>
                      </label>
                    );
                  })}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      <p className="menu-vis-note">
        Món thuộc nhóm bỏ chọn sẽ không hiện trên quầy thu ngân và không thể thêm mới
        vào đơn. Quầy đang mở sẽ tự tải lại thực đơn trong vài giây sau khi lưu (hoặc khi
        quay lại tab thu ngân).
      </p>

      <div className="menu-vis-foot">
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={load}
          disabled={saving || loading}
        >
          <IconRefresh size={15} className={loading ? 'spin' : ''} />
          {loading ? 'Đang tải...' : 'Tải lại danh mục'}
        </button>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={save}
          disabled={saving || loading}
        >
          <IconCheck size={15} />
          {saving ? 'Đang lưu...' : 'Lưu hiển thị món'}
        </button>
      </div>
    </div>
  );
}

export default function AdminOperations({
  database,
  showDatabase = true,
  onToast,
  onAuthError
}) {
  const [tab, setTab] = useState('tables');

  const tabs = [
    { key: 'tables', label: 'Bàn / Thẻ' },
    { key: 'promos', label: 'Khuyến mãi' },
    { key: 'menu', label: 'Món hiển thị' },
    { key: 'bank', label: 'Ngân hàng · VietQR' },
    ...(showDatabase ? [{ key: 'database', label: 'Cơ sở dữ liệu' }] : [])
  ];
  const activeTab = tabs.some((item) => item.key === tab) ? tab : 'tables';

  return (
    <section className="panel ops-panel">
      <div className="ops-head">
        <div>
          <h2>Bàn thẻ · Khuyến mãi · Món hiển thị</h2>
        </div>
        <div className="ops-tabs" role="tablist">
          {tabs.map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={activeTab === item.key}
              className={`ops-tab ${activeTab === item.key ? 'is-active' : ''}`}
              onClick={() => setTab(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {activeTab === 'tables' ? <TablesPanel onToast={onToast} onAuthError={onAuthError} /> : null}
      {activeTab === 'promos' ? <PromosPanel onToast={onToast} onAuthError={onAuthError} /> : null}
      {activeTab === 'menu' ? (
        <MenuVisibilityPanel onToast={onToast} onAuthError={onAuthError} />
      ) : null}
      {activeTab === 'bank' ? <BankPanel onToast={onToast} onAuthError={onAuthError} /> : null}
      {activeTab === 'database' && showDatabase ? <DatabasePanel database={database} /> : null}
    </section>
  );
}
