import React from 'react';
import {
  Search,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown
} from 'lucide-react';
import heroRigImg from '../../assets/geotrack-banner-rig.jpg';

const ICON_TONES = {
  blue: 'bg-blue-50 border-blue-100 text-blue-600',
  green: 'bg-emerald-50 border-emerald-100 text-emerald-600',
  amber: 'bg-amber-50 border-amber-100 text-amber-600',
  indigo: 'bg-indigo-50 border-indigo-100 text-indigo-600',
  rose: 'bg-rose-50 border-rose-100 text-rose-600',
  slate: 'bg-slate-100 border-slate-200 text-slate-600'
};

export const LIST_CARD_CLASS = 'bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden';
export const LIST_TABLE_CLASS = 'w-full text-left font-sans text-[13px] text-slate-700 border-collapse tabular-nums';
export const LIST_THEAD_CLASS = 'bg-slate-50/90 border-b border-slate-200 text-xs font-bold text-slate-600 select-none';
export const LIST_TH_CLASS = 'py-3.5 px-4 whitespace-nowrap font-bold text-slate-600';
export const LIST_TBODY_CLASS = 'divide-y divide-slate-100 bg-white';
export const LIST_TR_CLASS = 'hover:bg-blue-50/35 transition-colors';
export const LIST_TD_CLASS = 'py-3.5 px-4 align-middle';
export const LIST_CODE_PILL_CLASS = 'inline-flex items-center px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-100 text-xs font-semibold whitespace-nowrap';

export const SortableHeader = ({ label, onClick, align = 'left' }) => (
  <button
    type="button"
    onClick={onClick}
    className={`inline-flex items-center gap-1 hover:text-blue-600 transition-colors cursor-pointer font-bold ${
      align === 'right' ? 'ml-auto' : align === 'center' ? 'mx-auto' : ''
    }`}
  >
    <span>{label}</span>
    <ArrowUpDown className="w-3 h-3 text-slate-400 shrink-0" />
  </button>
);

export const ListPageHero = ({ icon: Icon, title, subtitle, stats = [], headerRight = null }) => {
  const colsClass =
    stats.length === 5
      ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-5'
      : stats.length === 3
        ? 'grid-cols-1 sm:grid-cols-3'
        : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4';

  return (
    <div className="relative rounded-2xl border border-slate-200/90 bg-gradient-to-r from-white via-blue-50/40 to-blue-100/50 shadow-2xs overflow-hidden p-5">
      <div
        className="hidden md:block absolute right-0 top-0 bottom-0 w-full md:w-[64%] lg:w-[56%] pointer-events-none opacity-95 brightness-95 contrast-105"
        style={{
          backgroundImage: `url(${heroRigImg})`,
          backgroundSize: 'cover',
          backgroundPosition: 'right 68%',
          maskImage: 'linear-gradient(to left, rgba(0,0,0,1) 42%, rgba(0,0,0,0.6) 70%, rgba(0,0,0,0) 96%)',
          WebkitMaskImage: 'linear-gradient(to left, rgba(0,0,0,1) 42%, rgba(0,0,0,0.6) 70%, rgba(0,0,0,0) 96%)'
        }}
      />

      <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3.5">
          {Icon && (
            <div className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-200/80 text-blue-600 flex items-center justify-center shrink-0 shadow-2xs">
              <Icon className="w-5 h-5" />
            </div>
          )}
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight leading-tight">
              {title}
            </h1>
            {subtitle && (
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5">{subtitle}</p>
            )}
          </div>
        </div>
        {headerRight && <div className="flex items-center gap-2 shrink-0">{headerRight}</div>}
      </div>

      {stats.length > 0 && (
        <div className={`relative z-10 grid ${colsClass} gap-3 mt-5`}>
          {stats.map((st, idx) => {
            const StatIcon = st.icon;
            const toneClass = ICON_TONES[st.tone] || ICON_TONES.blue;
            return (
              <div
                key={st.label || idx}
                className="bg-white/95 backdrop-blur-xs rounded-xl border border-slate-200/90 p-3.5 shadow-xs flex items-center gap-3.5"
              >
                {StatIcon && (
                  <div className={`w-10 h-10 rounded-full border flex items-center justify-center shrink-0 ${toneClass}`}>
                    <StatIcon className="w-5 h-5" />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-500 truncate">{st.label}</div>
                  <div className="text-2xl font-extrabold text-slate-900 leading-tight mt-0.5 tabular-nums">
                    {st.value}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const ListFilterBar = ({
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Search...',
  filters = [],
  actions = null
}) => {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-3 flex flex-wrap items-center gap-2.5">
      <div className="relative w-full sm:flex-1 sm:min-w-[210px]">
        <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
        <input
          type="text"
          value={searchValue}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={searchPlaceholder}
          className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50/60 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
        />
      </div>

      {filters.map((f, idx) => {
        const FilterIcon = f.icon;
        return (
          <div key={f.key || idx} className="relative w-full sm:w-auto sm:min-w-[140px]">
            {FilterIcon && (
              <FilterIcon className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            )}
            <select
              value={f.value}
              onChange={(e) => f.onChange(e.target.value)}
              className={`w-full appearance-none bg-white border border-slate-200 hover:border-blue-300 rounded-xl ${
                FilterIcon ? 'pl-8' : 'pl-3'
              } pr-8 py-2 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer transition truncate sm:max-w-[220px]`}
            >
              {f.options.map((opt) => (
                <option key={String(opt.value)} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        );
      })}

      {actions && (
        <div className="flex flex-wrap items-center gap-2 ml-auto shrink-0">
          {actions}
        </div>
      )}
    </div>
  );
};

export const ListPaginationFooter = ({
  currentPage,
  totalPages,
  pageSize,
  onPageSizeChange,
  totalItems,
  itemLabel = 'records',
  onPageChange
}) => {
  const safeTotal = Math.max(1, totalPages);
  const start = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const end = Math.min(currentPage * pageSize, totalItems);

  const visiblePages = Array.from({ length: safeTotal }, (_, i) => i + 1).filter(
    (p) => p === 1 || p === safeTotal || Math.abs(p - currentPage) <= 1
  );

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 bg-white border-t border-slate-200 text-xs text-slate-600 font-sans">
      <div className="text-slate-500 font-medium tabular-nums">
        Showing <strong className="text-slate-800">{start}</strong> to{' '}
        <strong className="text-slate-800">{end}</strong> of{' '}
        <strong className="text-slate-800">{totalItems}</strong> {itemLabel}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {onPageSizeChange && (
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500">Rows per page:</span>
            <select
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="border border-slate-200 rounded-lg px-2 py-1 text-xs font-semibold bg-white text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
            >
              {[5, 10, 25, 50].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => onPageChange(Math.max(1, currentPage - 1))}
            className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          {visiblePages.map((pageNum, idx) => {
            const showEllipsis = idx > 0 && pageNum - visiblePages[idx - 1] > 1;
            const isActive = pageNum === currentPage;
            return (
              <React.Fragment key={pageNum}>
                {showEllipsis && <span className="px-1 text-slate-400">...</span>}
                <button
                  type="button"
                  onClick={() => onPageChange(pageNum)}
                  className={`w-7 h-7 flex items-center justify-center rounded-lg text-xs font-bold transition cursor-pointer tabular-nums ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-700 hover:bg-slate-100 border border-transparent'
                  }`}
                >
                  {pageNum}
                </button>
              </React.Fragment>
            );
          })}

          <button
            type="button"
            disabled={currentPage >= safeTotal}
            onClick={() => onPageChange(Math.min(safeTotal, currentPage + 1))}
            className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
