import React from 'react';
import { ArrowUpRight, ArrowDownRight } from 'lucide-react';

export const StatCard = ({
  title,
  value,
  subtitle,
  icon: Icon,
  trend,
  trendDirection = 'up',
  color = 'blue',
  onClick,
  className = ''
}) => {
  const colorThemes = {
    blue: {
      iconBg: 'bg-blue-50 text-blue-600',
      border: 'border-slate-200',
      bar: 'bg-blue-600'
    },
    dark: {
      iconBg: 'bg-[#0B192C] text-blue-300',
      border: 'border-slate-200',
      bar: 'bg-[#0B192C]'
    },
    green: {
      iconBg: 'bg-blue-50 text-blue-600',
      border: 'border-slate-200',
      bar: 'bg-blue-600'
    },
    amber: {
      iconBg: 'bg-amber-50 text-amber-600',
      border: 'border-slate-200',
      bar: 'bg-amber-500'
    }
  };

  const theme = colorThemes[color] || colorThemes.blue;

  return (
    <div
      onClick={onClick}
      className={`bg-white rounded-lg border ${theme.border} p-4 shadow-2xs hover:shadow-xs transition flex flex-col justify-between relative overflow-hidden ${onClick ? 'cursor-pointer' : ''} ${className}`}
    >
      <div className="flex items-start justify-between gap-3 mb-2">
        <span className="text-xs font-semibold text-slate-500 tracking-tight">{title}</span>
        {Icon && (
          <div className={`p-2 rounded-md ${theme.iconBg} shrink-0`}>
            <Icon className="w-4 h-4" />
          </div>
        )}
      </div>

      <div className="flex items-baseline gap-2 mb-1">
        <span className="text-2xl font-bold tracking-tight text-slate-900">{value}</span>
        {trend && (
          <span
            className={`inline-flex items-center text-xs font-medium ${
              trendDirection === 'up' ? 'text-blue-600' : 'text-amber-600'
            }`}
          >
            {trendDirection === 'up' ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
            {trend}
          </span>
        )}
      </div>

      {subtitle && <p className="text-xs text-slate-500 truncate">{subtitle}</p>}
    </div>
  );
};
