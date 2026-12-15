'use client';

import React, { useMemo, useState } from 'react';
import { ChevronLeftIcon, ChevronRightIcon, DownloadIcon, SearchIcon, SortIcon } from './admin-icons';

export interface AdminTableColumn<T> {
  key: string;
  label: React.ReactNode;
  width?: string;
  numeric?: boolean;
  sortable?: boolean;
  render: (row: T) => React.ReactNode;
}

export interface AdminTableTab {
  key: string;
  label: React.ReactNode;
  count?: number;
}

export interface AdminBulkAction<T> {
  label: React.ReactNode;
  tone?: 'primary' | 'danger';
  run: (rows: T[]) => void;
}

/**
 * Chrome strings around the table (results count, export, bulk bar, pagination). Defaults are
 * Vietnamese to match admin.html; pages that support `useLanguage()` should pass translated
 * overrides instead of hardcoding English here, so bilingual support survives the CMS restyle.
 */
export interface AdminDataTableLabels {
  results: string;
  noResults: string;
  export: string;
  selectedPrefix: string;
  clearSelection: string;
  loading: string;
  prevPage: string;
  nextPage: string;
  selectAll: string;
  selectRow: string;
  range: (from: number, to: number, total: number) => string;
  page: (page: number, totalPages: number) => string;
}

const DEFAULT_LABELS: AdminDataTableLabels = {
  results: 'kết quả',
  noResults: '0 kết quả',
  export: 'Xuất',
  selectedPrefix: 'Đã chọn',
  clearSelection: 'Bỏ chọn',
  loading: 'Đang tải…',
  prevPage: 'Trang trước',
  nextPage: 'Trang sau',
  selectAll: 'Chọn tất cả',
  selectRow: 'Chọn dòng',
  range: (from, to, total) => `${from}–${to} trên ${total.toLocaleString('vi-VN')}`,
  page: (page, totalPages) => `Trang ${page} / ${totalPages}`,
};

export interface AdminDataTableProps<T> {
  title: React.ReactNode;
  rows: T[];
  rowKey: (row: T) => string;
  columns: AdminTableColumn<T>[];
  /** Rows shown = this page's `rows.length`; this is the full result count for the header/footer. */
  totalCount: number;
  tabs?: AdminTableTab[];
  activeTab?: string;
  onTabChange?: (key: string) => void;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  onExport?: () => void;
  onRowClick?: (row: T) => void;
  selectable?: boolean;
  bulkActions?: AdminBulkAction<T>[];
  page: number;
  pageSize: number;
  onPageChange?: (page: number) => void;
  loading?: boolean;
  emptyTitle?: string;
  emptyHint?: string;
  labels?: Partial<AdminDataTableLabels>;
}

/**
 * Generic CMS list surface: `.card.tcard` with `.thead` (title/search/export), `.tabs`,
 * a `.tscroll > table.dash-t` body, optional checkbox bulk-select, and `.tfoot` pagination.
 * React equivalent of admin.html's `listView`/`bindList` — purely presentational, the caller's
 * hook owns fetching/filtering/paging.
 */
export function AdminDataTable<T>({
  title,
  rows,
  rowKey,
  columns,
  totalCount,
  tabs,
  activeTab,
  onTabChange,
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Tìm kiếm',
  onExport,
  onRowClick,
  selectable,
  bulkActions,
  page,
  pageSize,
  onPageChange,
  loading,
  emptyTitle = 'Không có mục nào',
  emptyHint = 'Chưa có dữ liệu phù hợp.',
  labels,
}: AdminDataTableProps<T>) {
  const L = { ...DEFAULT_LABELS, ...labels };
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const allOnPageSelected = rows.length > 0 && rows.every((r) => selected.has(rowKey(r)));
  const selectedRows = useMemo(() => rows.filter((r) => selected.has(rowKey(r))), [rows, selected, rowKey]);

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const from = totalCount === 0 ? 0 : page * pageSize + 1;
  const to = Math.min(totalCount, page * pageSize + rows.length);

  const toggleAll = () => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allOnPageSelected) {
        rows.forEach((r) => next.delete(rowKey(r)));
      } else {
        rows.forEach((r) => next.add(rowKey(r)));
      }
      return next;
    });
  };

  const toggleOne = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <section className="card tcard">
      <div className="thead">
        <div className="r">
          <h2>
            {title}
            <span>
              {totalCount.toLocaleString('vi-VN')} {L.results}
            </span>
          </h2>
          <div className="tools">
            {onSearchChange ? (
              <label className="search" style={{ width: 240 }}>
                <SearchIcon />
                <input
                  type="search"
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder}
                  value={searchValue ?? ''}
                  onChange={(e) => onSearchChange(e.target.value)}
                />
              </label>
            ) : null}
            {onExport ? (
              <button type="button" className="btn" onClick={onExport}>
                <DownloadIcon />
                {L.export}
              </button>
            ) : null}
          </div>
        </div>
        {tabs && tabs.length > 0 ? (
          <div className="tabs" role="tablist">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                className={tab.key === activeTab ? 'on' : undefined}
                onClick={() => onTabChange?.(tab.key)}
              >
                {tab.label}
                {typeof tab.count === 'number' ? <span>{tab.count.toLocaleString('vi-VN')}</span> : null}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {selectable && bulkActions && selected.size > 0 ? (
        <div className="bulk">
          {L.selectedPrefix} {selected.size}
          {bulkActions.map((action, i) => (
            <button
              key={i}
              type="button"
              className={`btn${action.tone ? ` ${action.tone}` : ''}`}
              onClick={() => {
                action.run(selectedRows);
                setSelected(new Set());
              }}
            >
              {action.label}
            </button>
          ))}
          <button type="button" className="btn" style={{ marginLeft: 'auto' }} onClick={() => setSelected(new Set())}>
            {L.clearSelection}
          </button>
        </div>
      ) : null}

      {loading ? (
        <div className="empty">
          <b>{L.loading}</b>
        </div>
      ) : rows.length === 0 ? (
        <div className="empty" style={{ borderTop: '1px solid var(--line)' }}>
          <b>{emptyTitle}</b>
          {emptyHint}
        </div>
      ) : (
        <div className="tscroll">
          <table className="dash-t">
            <thead>
              <tr>
                {selectable ? (
                  <th style={{ width: 44, paddingRight: 0 }}>
                    <input
                      type="checkbox"
                      className="cbx"
                      checked={allOnPageSelected}
                      onChange={toggleAll}
                      aria-label={L.selectAll}
                    />
                  </th>
                ) : null}
                {columns.map((col) => (
                  <th key={col.key} className={col.numeric ? 'num' : undefined} style={col.width ? { width: col.width } : undefined}>
                    <span className="s">
                      {col.label}
                      {col.sortable ? <SortIcon /> : null}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const id = rowKey(row);
                return (
                  <tr
                    key={id}
                    className={selected.has(id) ? 'sel' : undefined}
                    onClick={() => onRowClick?.(row)}
                  >
                    {selectable ? (
                      <td style={{ paddingRight: 0 }} onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          className="cbx"
                          checked={selected.has(id)}
                          onChange={() => toggleOne(id)}
                          aria-label={L.selectRow}
                        />
                      </td>
                    ) : null}
                    {columns.map((col) => (
                      <td key={col.key} className={col.numeric ? 'num' : undefined}>
                        {col.render(row)}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="tfoot">
        <span>{totalCount ? L.range(from, to, totalCount) : L.noResults}</span>
        {onPageChange ? (
          <div className="pg">
            <button
              type="button"
              className="btn"
              aria-label={L.prevPage}
              disabled={page <= 0}
              onClick={() => onPageChange(page - 1)}
            >
              <ChevronLeftIcon />
            </button>
            <button
              type="button"
              className="btn"
              aria-label={L.nextPage}
              disabled={page >= totalPages - 1}
              onClick={() => onPageChange(page + 1)}
            >
              <ChevronRightIcon />
            </button>
            <span style={{ marginLeft: 4 }}>{L.page(page + 1, totalPages)}</span>
          </div>
        ) : null}
      </div>
    </section>
  );
}
