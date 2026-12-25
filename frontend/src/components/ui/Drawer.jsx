import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export const Drawer = ({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  footer,
  width = 'w-full max-w-[500px]',
  className = ''
}) => {
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.body.style.overflow = 'unset';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      {/* Backdrop overlay */}
      <div
        className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px] animate-fade-in transition-opacity cursor-pointer"
        onClick={onClose}
      />

      <div className="fixed inset-y-0 right-0 flex w-full max-w-full justify-end pointer-events-none">
        <div className={`${width} bg-white shadow-2xl border-l border-slate-200 flex flex-col animate-slide-in-right z-10 pointer-events-auto ${className}`}>
          {/* Sticky Header */}
          <div className="px-4 sm:px-6 py-3.5 sm:py-4.5 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50/80 sticky top-0 z-20">
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-semibold text-slate-900 truncate">{title}</h2>
              {subtitle && <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">{subtitle}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-slate-700 rounded-md p-1.5 hover:bg-slate-200/60 transition cursor-pointer shrink-0"
              title="Close drawer (Esc)"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Scrollable Content */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            {children}
          </div>

          {/* Sticky Footer */}
          {footer && (
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-end gap-2.5 sm:gap-3 sticky bottom-0 z-20">
              {footer}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
