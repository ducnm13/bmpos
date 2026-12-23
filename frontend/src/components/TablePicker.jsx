import { useMemo } from 'react';
import {
  IconBag,
  IconChair,
  IconClose,
  IconRefresh,
  IconScooter,
  IconSearch,
} from './Icons.jsx';
import { normalizeVi } from '../utils/format.js';

function TableIcon({ kind, size = 38 }) {
  if (kind === 'takeaway') return <IconBag size={size} />;
  if (kind === 'delivery') return <IconScooter size={size} />;
  return <IconChair size={size} />;
}

function TableTile({ table, onSelect }) {
  return (
    <button
      type="button"
      className={`table-tile table-tile-${table.kind}`}
      onClick={() => onSelect(table)}
    >
      <span className="table-tile-icon">
        <TableIcon kind={table.kind} size={table.kind === 'table' ? 30 : 40} />
      </span>
      <strong>{table.name}</strong>
      <span className="table-tile-meta">
        {table.kind === 'takeaway'
          ? 'Mang về'
          : table.kind === 'delivery'
            ? 'Giao đi'
            : 'Bàn / thẻ'}
      </span>
      <span className="table-tile-action">Chọn</span>
    </button>
  );
}

// Bảng chọn bàn/thẻ hiển thị trong khung danh mục món, giữ nguyên panel đơn hàng bên phải.
export default function TablePicker({
  tables,
  loading,
  error,
  search,
  onSearchChange,
  inputRef,
  onSelect,
  onRefresh,
  lastInvoice,
}) {
  const filtered = useMemo(() => {
    const keyword = normalizeVi(search);
    if (!keyword) return tables;
    return tables.filter(
      (table) =>
        normalizeVi(table.name).includes(keyword) || normalizeVi(table.code).includes(keyword)
    );
  }, [tables, search]);

  const quickTables = filtered.filter(
    (table) => table.kind === 'takeaway' || table.kind === 'delivery'
  );
  const diningTables = filtered.filter((table) => table.kind === 'table');

  return (
    <section className="catalog-panel table-picker-panel">
      <div className="catalog-toolbar table-picker-toolbar">
        <div className="table-picker-left">
          <span className="kv-pill">Tất cả</span>
          <div className="catalog-meta table-picker-meta">
            <span>{tables.length} vị trí</span>
            <span className="dot-sep">•</span>
            <span>{tables.filter((table) => table.kind === 'table').length} thẻ</span>
            <span className="dot-sep">•</span>
            <span>
              {tables.filter((table) => table.kind !== 'table').length} mang về / giao đi
            </span>
          </div>
        </div>
        <div className="table-picker-tools">
          <button
            type="button"
            className="catalog-round-btn"
            onClick={onRefresh}
            disabled={loading}
            title="Tải lại sơ đồ bàn"
            aria-label="Tải lại sơ đồ bàn"
          >
            <IconRefresh size={16} className={loading ? 'spin' : ''} />
          </button>
        </div>
      </div>

      <div className="table-search-row">
        <div className="table-search-field">
          <IconSearch size={18} />
          <input
            ref={inputRef}
            type="text"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Tìm bàn / thẻ (F3)..."
            aria-label="Tìm bàn hoặc thẻ"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
          />
          {search ? (
            <button
              type="button"
              className="table-search-clear"
              onClick={() => onSearchChange('')}
              aria-label="Xóa tìm kiếm bàn"
              title="Xóa tìm kiếm"
            >
              <IconClose size={13} />
            </button>
          ) : (
            <span className="table-search-kbd">F3</span>
          )}
        </div>
        <span className="table-search-result">
          {search
            ? `${filtered.length}/${tables.length} vị trí`
            : `${tables.length} vị trí`}
        </span>
      </div>

      <div className="product-scroll table-picker-scroll">
        {error ? (
          <div className="catalog-warning">
            <span>{error} — kiểm tra kết nối MySQL rồi bấm tải lại.</span>
          </div>
        ) : null}

        {loading && !tables.length ? (
          <div className="table-grid">
            {Array.from({ length: 12 }).map((_, index) => (
              <div className="table-tile skeleton-card" key={`t-skeleton-${index}`}>
                <div className="skeleton skeleton-line" />
                <div className="skeleton skeleton-line short" />
              </div>
            ))}
          </div>
        ) : null}

        {!loading && !filtered.length ? (
          <div className="empty-state catalog-empty">
            <span className="empty-icon">🔍</span>
            <strong>Không tìm thấy bàn / thẻ phù hợp</strong>
            <p>Thử từ khóa khác hoặc thêm bàn trong trang quản trị.</p>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                if (onSearchChange) onSearchChange('');
              }}
            >
              Xóa bộ lọc
            </button>
          </div>
        ) : null}

        {quickTables.length ? (
          <section className="table-section table-section-quick">
            <div className="table-section-head">
              <h3>Mang về / Giao đi</h3>
              <span>Đơn không chọn bàn</span>
            </div>
            <div className="table-grid table-grid-quick">
              {quickTables.map((table) => (
                <TableTile key={table.id} table={table} onSelect={onSelect} />
              ))}
            </div>
          </section>
        ) : null}

        {diningTables.length ? (
          <section className="table-section">
            <div className="table-section-head">
              <h3>Phòng bàn / Thẻ</h3>
              <span>{diningTables.length} vị trí</span>
            </div>
            <div className="table-grid">
              {diningTables.map((table) => (
                <TableTile key={table.id} table={table} onSelect={onSelect} />
              ))}
            </div>
          </section>
        ) : null}

        {lastInvoice ? (
          <div className="table-last-invoice">
            <span>Đơn gần nhất</span>
            <strong>{lastInvoice.code}</strong>
            <span>{lastInvoice.tableName || 'Mang về'}</span>
          </div>
        ) : null}
      </div>
    </section>
  );
}
