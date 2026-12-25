import React, { useState } from 'react';
import { Layers, Droplets } from 'lucide-react';

/**
 * Returns soil color scheme and visual hatching pattern based on stratum title/description
 */
const getSoilStyle = (title = '', description = '') => {
  const text = `${title} ${description}`.toLowerCase();

  if (text.includes('rock') || text.includes('basalt') || text.includes('sandstone') || text.includes('granite')) {
    return {
      bg: 'bg-slate-700',
      border: 'border-slate-800',
      text: 'text-white',
      badge: 'bg-slate-800/80 text-slate-100',
      pattern: 'repeating-linear-gradient(45deg, #334155, #334155 4px, #475569 4px, #475569 8px)',
      type: 'Rock'
    };
  }
  if (text.includes('gravel') || text.includes('boulder') || text.includes('pebble')) {
    return {
      bg: 'bg-stone-500',
      border: 'border-stone-600',
      text: 'text-white',
      badge: 'bg-stone-700/80 text-stone-100',
      pattern: 'radial-gradient(circle, #78716c 2px, transparent 2px)',
      patternSize: '12px 12px',
      type: 'Gravel'
    };
  }
  if (text.includes('clay') || text.includes('silt')) {
    return {
      bg: 'bg-amber-700',
      border: 'border-amber-800',
      text: 'text-white',
      badge: 'bg-amber-900/80 text-amber-100',
      pattern: 'repeating-linear-gradient(-45deg, #92400e, #92400e 3px, #b45309 3px, #b45309 6px)',
      type: 'Clay / Silt'
    };
  }
  if (text.includes('sand')) {
    return {
      bg: 'bg-amber-200',
      border: 'border-amber-300',
      text: 'text-amber-950',
      badge: 'bg-amber-100 text-amber-900',
      pattern: 'radial-gradient(circle, #d97706 1px, transparent 1px)',
      patternSize: '6px 6px',
      type: 'Sand'
    };
  }
  // Default / Topsoil / Fill
  return {
    bg: 'bg-stone-400',
    border: 'border-stone-500',
    text: 'text-stone-900',
    badge: 'bg-stone-200 text-stone-800',
    pattern: 'none',
    type: 'Soil'
  };
};

export const SoilColumnVisualizer = ({
  layers = [],
  waterTableDepth = null,
  maxDepth = null,
  onSelectLayer = null,
  selectedLayerId = null
}) => {
  const [hoveredLayer, setHoveredLayer] = useState(null);

  if (!layers || layers.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center p-6 bg-slate-50 border border-dashed border-slate-200 rounded-xl text-center text-xs text-slate-400">
        <Layers className="w-8 h-8 text-slate-300 mb-2 stroke-[1.5]" />
        <span>No soil strata layers logged yet.</span>
      </div>
    );
  }

  // Calculate total depth
  const computedMaxDepth = maxDepth || Math.max(...layers.map((l) => parseFloat(l.to || 0)), 1);

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-blue-600" />
          <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
            Soil Strata Lithology Column
          </h4>
        </div>
        <span className="text-[11px] font-mono text-slate-400">
          Max: {computedMaxDepth.toFixed(2)}m
        </span>
      </div>

      {/* Lithological Column */}
      <div className="flex gap-4">
        {/* Left: Depth Scale Ruler */}
        <div className="flex flex-col justify-between py-1 text-[10px] font-mono text-slate-400 select-none w-10 text-right pr-1 border-r border-slate-200">
          <span>0.0m</span>
          <span>{(computedMaxDepth * 0.25).toFixed(1)}m</span>
          <span>{(computedMaxDepth * 0.5).toFixed(1)}m</span>
          <span>{(computedMaxDepth * 0.75).toFixed(1)}m</span>
          <span>{computedMaxDepth.toFixed(1)}m</span>
        </div>

        {/* Center: The Soil Strata Column */}
        <div className="flex-1 relative flex flex-col min-h-[320px] rounded-lg overflow-hidden border border-slate-300 shadow-inner bg-slate-100">
          {layers.map((layer, index) => {
            const from = parseFloat(layer.from || 0);
            const to = parseFloat(layer.to || 0);
            const thickness = Math.max(0, to - from);
            const heightPercent = computedMaxDepth > 0 ? (thickness / computedMaxDepth) * 100 : 0;
            const style = getSoilStyle(layer.stratumTitle, layer.description);
            const isHovered = hoveredLayer === layer.id;
            const isSelected = selectedLayerId === layer.id;

            return (
              <div
                key={layer.id || index}
                onMouseEnter={() => setHoveredLayer(layer.id)}
                onMouseLeave={() => setHoveredLayer(null)}
                onClick={() => onSelectLayer && onSelectLayer(layer)}
                style={{
                  height: `${Math.max(heightPercent, 6)}%`,
                  background: style.pattern !== 'none' ? style.pattern : undefined,
                  backgroundSize: style.patternSize,
                  backgroundColor: style.pattern === 'none' ? undefined : undefined
                }}
                className={`relative w-full ${style.bg} ${style.border} border-b cursor-pointer transition-all flex items-center justify-between px-3 ${
                  isHovered || isSelected
                    ? 'ring-2 ring-blue-500 z-10 brightness-110 shadow-md'
                    : 'hover:brightness-105'
                }`}
                title={`${layer.stratumTitle || 'Stratum'}: ${from.toFixed(2)}m - ${to.toFixed(2)}m (${thickness.toFixed(2)}m thick)`}
              >
                {/* Stratum Info */}
                <div className="flex items-center gap-2 truncate">
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${style.badge} truncate shadow-xs`}>
                    {layer.stratumTitle || style.type}
                  </span>
                  <span className={`text-[10px] font-mono ${style.text} hidden sm:inline`}>
                    {thickness.toFixed(2)}m thick
                  </span>
                </div>

                {/* Depth Range Tag */}
                <div className={`text-[10px] font-mono font-semibold ${style.text} bg-black/20 px-1 rounded`}>
                  {from.toFixed(1)} – {to.toFixed(1)}m
                </div>
              </div>
            );
          })}

          {/* Water Table Indicator */}
          {waterTableDepth !== null && waterTableDepth !== undefined && waterTableDepth <= computedMaxDepth && (
            <div
              style={{
                top: `${(waterTableDepth / computedMaxDepth) * 100}%`
              }}
              className="absolute left-0 right-0 border-t-2 border-dashed border-blue-400 z-20 flex items-center justify-between px-2 pointer-events-none"
            >
              <span className="flex items-center gap-1 bg-blue-600 text-white font-bold text-[9px] px-1.5 py-0.2 rounded-full shadow-xs">
                <Droplets className="w-2.5 h-2.5" />
                GWL: {parseFloat(waterTableDepth).toFixed(2)}m
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Legend & Details */}
      <div className="mt-3 pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between text-[11px] text-slate-500 gap-2">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-200 border border-amber-300" />
            Sand
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-700" />
            Clay / Silt
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-stone-500" />
            Gravel
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-700" />
            Rock
          </span>
        </div>
        <span className="text-[10px] text-slate-400">Click layer to inspect</span>
      </div>
    </div>
  );
};

export default SoilColumnVisualizer;
