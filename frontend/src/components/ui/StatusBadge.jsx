import React from 'react';

export const Badge = ({
  children,
  variant = 'default',
  size = 'md',
  dot = false,
  className = ''
}) => {
  const variants = {
    default: 'bg-slate-100 text-slate-700 border-slate-300',
    blue: 'bg-blue-50 text-blue-700 border-blue-200',
    green: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    amber: 'bg-amber-50 text-amber-700 border-amber-200',
    yellow: 'bg-amber-50 text-amber-700 border-amber-200',
    red: 'bg-rose-50 text-rose-700 border-rose-200',
    dark: 'bg-[#0B192C] text-white border-slate-800',
    outline: 'bg-transparent text-slate-600 border-slate-300'
  };

  const sizes = {
    xs: 'text-[10px] font-semibold px-2 py-0.5',
    sm: 'text-xs font-semibold px-2.5 py-0.5',
    md: 'text-xs font-semibold px-3 py-1'
  };

  const dotColors = {
    default: 'bg-slate-400',
    blue: 'bg-blue-500',
    green: 'bg-emerald-500',
    amber: 'bg-amber-500',
    yellow: 'bg-amber-500',
    red: 'bg-rose-500',
    dark: 'bg-white',
    outline: 'bg-slate-400'
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-bold border rounded-full ${variants[variant] || variants.default} ${sizes[size] || sizes.md} ${className}`}
    >
      {dot && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColors[variant] || dotColors.default}`} />}
      {children}
    </span>
  );
};

export const StatusBadge = ({ status = '', size = 'sm', className = '' }) => {
  const raw = String(status || '').trim();
  const normalized = raw.toLowerCase().replace(/[\s_-]+/g, ' ');

  let variant = 'default';
  let label = raw;

  switch (normalized) {
    // 1. Completed / Approved / Active -> Green
    case 'completed':
    case 'complete':
      variant = 'green';
      label = 'Completed';
      break;
    case 'approved':
      variant = 'green';
      label = 'Approved';
      break;
    case 'active':
      variant = 'green';
      label = 'Active';
      break;
    case 'operational':
      variant = 'green';
      label = 'Operational';
      break;

    // 2. In Progress / Drilling / Ongoing / Testing / Submitted -> Blue
    case 'in progress':
    case 'ongoing':
    case 'drilling':
      variant = 'blue';
      label = 'In Progress';
      break;
    case 'testing':
      variant = 'blue';
      label = 'Testing';
      break;
    case 'in lab':
      variant = 'blue';
      label = 'In Lab';
      break;
    case 'submitted':
      variant = 'blue';
      label = 'Submitted';
      break;
    case 'reviewed':
      variant = 'blue';
      label = 'Reviewed';
      break;

    // 3. Delayed -> Amber / Orange
    case 'delayed':
      variant = 'amber';
      label = 'Delayed';
      break;

    // 4. On Hold / Pending / Maintenance / Draft -> Yellow / Amber
    case 'on hold':
    case 'hold':
      variant = 'yellow';
      label = 'On Hold';
      break;
    case 'pending':
    case 'received':
    case 'draft':
    case 'review':
      variant = 'yellow';
      label = 'Pending';
      break;
    case 'maintenance':
    case 'idle':
      variant = 'yellow';
      label = 'Maintenance';
      break;

    // 5. Not Started / Standby -> Neutral Slate Gray
    case 'not started':
    case 'standby':
      variant = 'default';
      label = 'Not Started';
      break;
    case 'inactive':
      variant = 'default';
      label = 'Inactive';
      break;

    // 6. Cancelled / Breakdown / Rejected -> Red / Rose
    case 'cancelled':
    case 'canceled':
      variant = 'red';
      label = 'Cancelled';
      break;
    case 'breakdown':
      variant = 'red';
      label = 'Breakdown';
      break;
    case 'rejected':
    case 'correction required':
      variant = 'red';
      label = 'Rejected';
      break;

    default:
      variant = 'default';
      label = raw.replace(/_/g, ' ') || 'Unknown';
      break;
  }

  return (
    <Badge variant={variant} size={size} dot className={className}>
      {label}
    </Badge>
  );
};

export const ProjectStatusBadge = ({ status = '', size = 'sm', className = '' }) => {
  const raw = String(status || '').trim().toUpperCase().replace(/[\s-]+/g, '_');

  let label = 'Not Started';
  let badgeStyle = 'bg-slate-100 text-slate-700 border-slate-300';
  let dotColor = 'bg-slate-400';

  if (raw === 'COMPLETED') {
    label = 'Completed';
    badgeStyle = 'bg-emerald-50 text-emerald-700 border-emerald-200';
    dotColor = 'bg-emerald-500';
  } else if (raw === 'ONGOING' || raw === 'ACTIVE' || raw === 'IN_PROGRESS') {
    label = 'Ongoing';
    badgeStyle = 'bg-blue-50 text-blue-700 border-blue-200';
    dotColor = 'bg-blue-500';
  } else if (raw === 'ON_HOLD' || raw === 'HOLD' || raw === 'DELAYED') {
    label = 'On Hold';
    badgeStyle = 'bg-amber-50 text-amber-700 border-amber-200';
    dotColor = 'bg-amber-500';
  } else if (raw === 'CANCELLED' || raw === 'CANCELED') {
    label = 'Cancelled';
    badgeStyle = 'bg-rose-50 text-rose-700 border-rose-200';
    dotColor = 'bg-rose-500';
  } else {
    // Default: NOT_STARTED
    label = 'Not Started';
    badgeStyle = 'bg-slate-100 text-slate-700 border-slate-300';
    dotColor = 'bg-slate-400';
  }

  const sizeClass = size === 'md' ? 'text-xs px-3 py-1 font-semibold' : 'text-xs px-2.5 py-0.5 font-semibold';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border shadow-2xs ${badgeStyle} ${sizeClass} ${className}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColor}`} />
      <span>{label}</span>
    </span>
  );
};

export default StatusBadge;

