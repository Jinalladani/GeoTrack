import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { MoreVertical, MoreHorizontal } from 'lucide-react';

export const ActionMenu = ({
  items = [],
  variant = 'vertical',
  align = 'right',
  direction = 'auto', // 'auto' | 'up' | 'down'
  className = '',
  buttonClassName = '',
  title = 'Actions'
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState({ top: undefined, bottom: undefined, left: 0, openUp: false });
  const buttonRef = useRef(null);
  const dropdownRef = useRef(null);

  const calculatePosition = useCallback(() => {
    if (!buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const menuWidth = 176; // 11rem = 176px
    const activeItems = items.filter((i) => !i.hidden);
    const estimatedHeight = Math.max(50, activeItems.length * 36 + 12);
    const viewportHeight = window.innerHeight;
    const viewportWidth = window.innerWidth;

    const spaceBelow = viewportHeight - rect.bottom;
    const spaceAbove = rect.top;

    let openUp = false;
    if (direction === 'up') {
      openUp = true;
    } else if (direction === 'down') {
      openUp = false;
    } else {
      openUp = spaceBelow < estimatedHeight + 10 && spaceAbove > spaceBelow;
    }

    let left = align === 'left' ? rect.left : rect.right - menuWidth;
    // Boundary protection for all screen sizes (responsive 320px+)
    if (left + menuWidth > viewportWidth - 8) {
      left = viewportWidth - menuWidth - 8;
    }
    if (left < 8) {
      left = 8;
    }

    setCoords({
      top: openUp ? undefined : rect.bottom + 4,
      bottom: openUp ? viewportHeight - rect.top + 4 : undefined,
      left,
      openUp
    });
  }, [items, direction, align]);

  const handleToggle = (e) => {
    e.stopPropagation();
    if (!isOpen) {
      calculatePosition();
    }
    setIsOpen((prev) => !prev);
  };

  useEffect(() => {
    if (!isOpen) return;

    const handleOutsideClick = (e) => {
      if (
        buttonRef.current && !buttonRef.current.contains(e.target) &&
        dropdownRef.current && !dropdownRef.current.contains(e.target)
      ) {
        setIsOpen(false);
      }
    };

    const handleScroll = (e) => {
      if (dropdownRef.current && dropdownRef.current.contains(e.target)) return;
      setIsOpen(false);
    };

    const handleResize = () => {
      setIsOpen(false);
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('touchstart', handleOutsideClick);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);

    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('touchstart', handleOutsideClick);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
    };
  }, [isOpen]);

  return (
    <div
      className={`relative inline-flex items-center justify-center ${className}`}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        ref={buttonRef}
        type="button"
        onClick={handleToggle}
        className={`p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition cursor-pointer select-none focus:outline-none focus:ring-blue-500 ${
          isOpen ? 'bg-slate-100 text-slate-800' : ''
        } ${buttonClassName}`}
        title={title}
        aria-expanded={isOpen}
      >
        {variant === 'horizontal' ? (
          <MoreHorizontal className="w-4 h-4" />
        ) : (
          <MoreVertical className="w-4 h-4" />
        )}
      </button>

      {isOpen && typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={dropdownRef}
            style={{
              position: 'fixed',
              top: coords.top !== undefined ? `${coords.top}px` : 'auto',
              bottom: coords.bottom !== undefined ? `${coords.bottom}px` : 'auto',
              left: `${coords.left}px`,
              zIndex: 9999
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-44 rounded-xl bg-white border border-slate-200/90 shadow-2xl py-1 animate-in fade-in zoom-in-95 duration-100 text-xs select-none"
          >
            <div className="py-0.5">
              {items.map((item, idx) => {
                if (item.hidden) return null;

                if (item.divider) {
                  return <div key={idx} className="my-1 border-t border-slate-100" />;
                }

                const Icon = item.icon;
                const isDanger = item.danger;

                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsOpen(false);
                      if (item.onClick) item.onClick();
                    }}
                    className={`w-full text-left px-3 py-2 flex items-center gap-2.5 transition cursor-pointer ${
                      isDanger
                        ? 'text-rose-600 hover:bg-rose-50 hover:text-rose-700'
                        : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                    } ${item.disabled ? 'opacity-40 cursor-not-allowed pointer-events-none' : ''}`}
                    disabled={item.disabled}
                  >
                    {Icon && (
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isDanger ? 'text-rose-500' : 'text-slate-400'
                        }`}
                      />
                    )}
                    <span className="font-medium text-xs truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

