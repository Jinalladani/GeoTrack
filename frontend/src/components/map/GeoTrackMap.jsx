import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import L from 'leaflet';
import {
  MapPin,
  Layers,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
  Navigation,
  Eye,
  X,
  Globe,
  Map as MapIcon,
  RefreshCw,
  Crosshair,
  ExternalLink,
  SlidersHorizontal,
  ChevronRight,
  Radio,
  Briefcase
} from 'lucide-react';
import { StatusBadge } from '../ui/StatusBadge';
import { getBoreholeStatusFromDates } from '../../utils/boreholeProgress';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png'
});

const TILE_LAYERS = {
  standard: {
    name: 'Standard Map View',
    url: 'https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}',
    subdomains: ['0', '1', '2', '3'],
    maxZoom: 22,
    maxNativeZoom: 20,
    attribution: '&copy; Google Maps'
  },
  satellite: {
    name: 'Satellite View',
    url: 'https://mt{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}',
    subdomains: ['0', '1', '2', '3'],
    maxZoom: 22,
    maxNativeZoom: 19,
    attribution: '&copy; Google Maps Satellite'
  }
};

const ROUTE_COLORS = [
  '#2563EB',
  '#171717',
  '#2563EB',
  '#F59E0B',
  '#1D4ED8',
  '#475569'
];

export const GeoTrackMap = ({
  boreholes = [],
  projects = [],
  projectName = '',
  height = '520px',
  showSidebar = true,
  showLegend = true,
  showControls = true,
  showFilters = true,
  showLayerTree: enableLayerTree = true,
  defaultMode = 'standard',
  className = '',
  selectedProjectId: initialProjectId = 'ALL'
}) => {
  const navigate = useNavigate();
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const tileLayerRef = useRef(null);
  const markersGroupRef = useRef(null);
  const polylinesListRef = useRef([]);

  const hasInitialFitRef = useRef(false);
  const lastFittedProjectIdRef = useRef(null);

  const [mapMode, setMapMode] = useState(defaultMode);
  const [markerStyle, setMarkerStyle] = useState('pin');
  const [showRoutes, setShowRoutes] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState(initialProjectId);
  const [selectedPin, setSelectedPin] = useState(null);
  const [statusFilter, setStatusFilter] = useState('All');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [currentCoordinates, setCurrentCoordinates] = useState(null);

  // Layer visibility controls
  const [showLayerTree, setShowLayerTree] = useState(false);
  const [showBoreholes, setShowBoreholes] = useState(true);
  const [showCompleted, setShowCompleted] = useState(true);
  const [showInProgress, setShowInProgress] = useState(true);
  const [showDelayed, setShowDelayed] = useState(true);
  const [showNotStarted, setShowNotStarted] = useState(true);

  useEffect(() => {
    if (initialProjectId && initialProjectId !== selectedProjectId) {
      setSelectedProjectId(initialProjectId);
      hasInitialFitRef.current = false;
    }
  }, [initialProjectId, selectedProjectId]);

  const defaultCenter = [23.0300, 72.5650];

  const normalizedMarkers = useMemo(() => {
    if (!boreholes || boreholes.length === 0) return [];

    return boreholes
      .map((bh, idx) => {
        const bhNo = bh.borehole_no || bh.bhNo || bh.bh_no || `BH-${String(idx + 1).padStart(3, '0')}`;
        const rawStatus = getBoreholeStatusFromDates(bh);

        let status = 'Not Started';
        let color = '#94A3B8';
        if (rawStatus === 'COMPLETED' || rawStatus === 'COMPLETE') {
          status = 'Completed';
          color = '#2563EB';
        } else if (rawStatus === 'IN_PROGRESS' || rawStatus === 'ONGOING' || rawStatus === 'DRILLING') {
          status = 'In Progress';
          color = '#171717';
        } else if (rawStatus === 'DELAYED' || rawStatus === 'ON_HOLD' || rawStatus === 'HOLD') {
          status = 'Delayed';
          color = '#F59E0B';
        }

        const lat = parseFloat(bh.latitude);
        const lng = parseFloat(bh.longitude);
        if (isNaN(lat) || isNaN(lng) || lat === 0 || lng === 0) {
          return null;
        }

        const actualDepth = parseFloat(bh.actual_depth ?? bh.actualDepth ?? 0);
        const plannedDepth = parseFloat(bh.planned_depth ?? bh.plannedDepth ?? 25);

        const rawPId = bh.project_id || bh.projectId;
        const pId = rawPId ? String(rawPId) : bh.project_name || bh.projectName || 'default_proj';

        let pName = bh.project_name || bh.projectName;
        if (!pName && projects && projects.length > 0) {
          const matched = projects.find(
            (p) => String(p.id) === String(pId) || p.name === pId || p.project_name === pId
          );
          if (matched) pName = matched.project_name || matched.name;
        }
        if (!pName) pName = projectName || 'Project';

        const chainageVal =
          bh.chainage_value !== undefined && bh.chainage_value !== null
            ? parseFloat(bh.chainage_value)
            : parseFloat(String(bh.chainage_text || bh.chainage || '').replace(/[^\d.-]/g, '')) || idx * 300;

        return {
          id: bh.id || `bh-${idx}`,
          bhNo,
          chainage: bh.chainage_text || bh.chainage || '-',
          chainage_value: chainageVal,
          lat,
          lng,
          rl: bh.rl || '-',
          actualDepth,
          plannedDepth,
          status,
          rawStatus,
          color,
          locationType: bh.location_type || bh.locationType || 'Ground',
          projectId: pId,
          projectName: pName,
          created_at: bh.created_at || null,
          orderIndex: idx
        };
      })
      .filter(Boolean);
  }, [boreholes, projects, projectName]);

  const availableProjects = useMemo(() => {
    const map = new Map();
    if (Array.isArray(projects) && projects.length > 0) {
      projects.forEach((p) => {
        const pId = p.id || p._id;
        if (pId) {
          map.set(String(pId), {
            id: String(pId),
            name: p.project_name || p.name || 'Project',
            code: p.project_code || p.code || ''
          });
        }
      });
    }
    normalizedMarkers.forEach((m) => {
      if (m.projectId && !map.has(String(m.projectId))) {
        map.set(String(m.projectId), {
          id: String(m.projectId),
          name: m.projectName || 'Project',
          code: ''
        });
      }
    });
    return Array.from(map.values());
  }, [projects, normalizedMarkers]);

  const filteredMarkers = useMemo(() => {
    if (!showBoreholes) return [];
    return normalizedMarkers.filter((m) => {
      const matchProject = selectedProjectId === 'ALL' || m.projectId === selectedProjectId;
      if (!matchProject) return false;

      if (m.status === 'Completed' && !showCompleted) return false;
      if (m.status === 'In Progress' && !showInProgress) return false;
      if (m.status === 'Delayed' && !showDelayed) return false;
      if (m.status === 'Not Started' && !showNotStarted) return false;

      return statusFilter === 'All' || m.status === statusFilter;
    });
  }, [
    normalizedMarkers,
    showBoreholes,
    showCompleted,
    showInProgress,
    showDelayed,
    showNotStarted,
    statusFilter,
    selectedProjectId
  ]);

  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: defaultCenter,
      zoom: 14,
      minZoom: 3,
      maxZoom: 22,
      zoomControl: false,
      attributionControl: false
    });

    const config = TILE_LAYERS[mapMode] || TILE_LAYERS.standard;
    tileLayerRef.current = L.tileLayer(config.url, {
      subdomains: config.subdomains,
      maxZoom: config.maxZoom,
      maxNativeZoom: config.maxNativeZoom || 19,
      attribution: config.attribution
    }).addTo(map);

    markersGroupRef.current = L.layerGroup().addTo(map);

    map.on('mousemove', (e) => {
      setCurrentCoordinates({
        lat: e.latlng.lat.toFixed(5),
        lng: e.latlng.lng.toFixed(5)
      });
    });

    map.on('click', () => {
      setSelectedPin(null);
    });

    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!mapInstanceRef.current) return;
    const map = mapInstanceRef.current;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    const config = TILE_LAYERS[mapMode] || TILE_LAYERS.standard;
    tileLayerRef.current = L.tileLayer(config.url, {
      subdomains: config.subdomains,
      maxZoom: config.maxZoom,
      maxNativeZoom: config.maxNativeZoom || 19,
      attribution: config.attribution
    }).addTo(map);
  }, [mapMode]);

  useEffect(() => {
    if (!mapInstanceRef.current || !markersGroupRef.current) return;

    const map = mapInstanceRef.current;
    const markersGroup = markersGroupRef.current;
    markersGroup.clearLayers();

    if (polylinesListRef.current.length > 0) {
      polylinesListRef.current.forEach((line) => map.removeLayer(line));
      polylinesListRef.current = [];
    }

    if (filteredMarkers.length === 0) return;

    const allLatLngs = [];
    const projectGroups = {};

    filteredMarkers.forEach((m) => {
      const position = [m.lat, m.lng];
      allLatLngs.push(position);

      const pKey = m.projectId || 'default_proj';
      if (!projectGroups[pKey]) {
        projectGroups[pKey] = {
          id: pKey,
          name: m.projectName || 'Project',
          markers: []
        };
      }
      projectGroups[pKey].markers.push(m);

      const isSelected = selectedPin?.id === m.id;
      let statusBg = '#2563EB';
      let shadowGlow = 'rgba(37, 99, 235, 0.45)';

      if (m.status === 'Completed') {
        statusBg = '#10B981';
        shadowGlow = 'rgba(16, 185, 129, 0.5)';
      } else if (m.status === 'Delayed') {
        statusBg = '#F59E0B';
        shadowGlow = 'rgba(245, 158, 11, 0.5)';
      } else if (m.status === 'Not Started') {
        statusBg = '#64748B';
        shadowGlow = 'rgba(100, 116, 139, 0.35)';
      }

      const markerHtml =
        markerStyle === 'pin'
          ? `
          <div style="position: relative; width: 0; height: 0; display: flex; align-items: center; justify-content: center;">
            <div style="position: absolute; top: -4px; left: -4px; width: 8px; height: 8px; border-radius: 9999px; background: ${statusBg}; border: 1.5px solid white; box-shadow: 0 0 4px ${shadowGlow};"></div>
            <div style="position: absolute; bottom: 4px; left: 50%; transform: translateX(-50%) ${isSelected ? 'scale(1.15)' : 'scale(1)'}; display: flex; flex-direction: column; align-items: center; cursor: pointer; transition: transform 0.2s;">
              <div style="background: ${statusBg}; color: white; border: 2px solid ${isSelected ? '#2563EB' : '#FFFFFF'}; border-radius: 8px; padding: 2px 7px; font-size: 11px; font-weight: 800; box-shadow: 0 4px 14px rgba(0,0,0,0.35); white-space: nowrap; display: flex; align-items: center; gap: 4px;">
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/>
                  <circle cx="12" cy="10" r="3"/>
                </svg>
                <span>${m.bhNo}</span>
              </div>
              <div style="width: 0; height: 0; border-left: 5px solid transparent; border-right: 5px solid transparent; border-top: 6px solid ${statusBg}; margin-top: -1px;"></div>
            </div>
          </div>`
          : `
          <div style="position: relative; width: 0; height: 0; display: flex; align-items: center; justify-content: center;">
            <div style="position: absolute; top: -8px; left: -8px; width: 16px; height: 16px; border-radius: 9999px; background: ${statusBg}; border: 2.5px solid white; box-shadow: 0 2px 6px rgba(0,0,0,0.35); cursor: pointer; transition: transform 0.2s; ${isSelected ? 'transform: scale(1.4); border-color: #2563EB;' : ''}"></div>
            <div style="position: absolute; bottom: 12px; left: 50%; transform: translateX(-50%); background: rgba(15, 23, 42, 0.85); color: white; font-size: 10px; font-weight: 700; padding: 1px 5px; border-radius: 4px; border: 1px solid rgba(255,255,255,0.2); white-space: nowrap; pointer-events: none;">
              ${m.bhNo}
            </div>
          </div>`;

      const customIcon = L.divIcon({
        className: 'custom-geo-marker',
        html: markerHtml,
        iconSize: [0, 0],
        iconAnchor: [0, 0]
      });

      const marker = L.marker(position, { icon: customIcon }).addTo(markersGroup);
      marker.on('click', (e) => {
        if (e?.originalEvent) L.DomEvent.stopPropagation(e.originalEvent);
        setSelectedPin(m);
        map.panTo(position, { animate: true });
      });
    });

    const newPolylines = [];
    const isSatellite = mapMode === 'satellite';

    if (showRoutes) {
      Object.values(projectGroups).forEach((group, groupIdx) => {
        if (group.markers.length > 1) {
          const sortedMarkers = [...group.markers].sort((a, b) => {
            const tA = a.created_at ? new Date(a.created_at).getTime() : 0;
            const tB = b.created_at ? new Date(b.created_at).getTime() : 0;
            if (tA && tB && tA !== tB) return tA - tB;
            if (a.orderIndex !== b.orderIndex) return a.orderIndex - b.orderIndex;
            return a.bhNo.localeCompare(b.bhNo, undefined, { numeric: true, sensitivity: 'base' });
          });

          const projectCoords = sortedMarkers.map((m) => [m.lat, m.lng]);
          const routeColor = isSatellite ? '#38BDF8' : ROUTE_COLORS[groupIdx % ROUTE_COLORS.length];

          const routeLine = L.polyline(projectCoords, {
            color: routeColor,
            weight: 3.5,
            opacity: 0.85,
            dashArray: '8, 8',
            lineCap: 'round',
            lineJoin: 'round'
          }).addTo(map);

          if (group.name) {
            routeLine.bindTooltip(`Project: ${group.name} (${group.markers.length} Boreholes)`, { sticky: true });
          }

          newPolylines.push(routeLine);
        }
      });
    }

    polylinesListRef.current = newPolylines;

    if (allLatLngs.length > 0 && (!hasInitialFitRef.current || lastFittedProjectIdRef.current !== selectedProjectId)) {
      const bounds = L.latLngBounds(allLatLngs);
      map.fitBounds(bounds, { padding: [60, 60], maxZoom: 17 });
      hasInitialFitRef.current = true;
      lastFittedProjectIdRef.current = selectedProjectId;
    }
  }, [filteredMarkers, selectedPin?.id, mapMode, markerStyle, showRoutes, selectedProjectId]);

  const handleZoomIn = () => mapInstanceRef.current?.zoomIn();
  const handleZoomOut = () => mapInstanceRef.current?.zoomOut();

  const handleResetBounds = () => {
    if (!mapInstanceRef.current) return;
    if (filteredMarkers.length > 0) {
      const bounds = L.latLngBounds(filteredMarkers.map((m) => [m.lat, m.lng]));
      mapInstanceRef.current.fitBounds(bounds, { padding: [60, 60], maxZoom: 17 });
    }
    setSelectedPin(null);
  };

  const toggleFullscreen = () => {
    setIsFullscreen((prev) => !prev);
    setTimeout(() => {
      mapInstanceRef.current?.invalidateSize();
    }, 200);
  };

  const completedCount = normalizedMarkers.filter((m) => m.status === 'Completed').length;
  const inProgressCount = normalizedMarkers.filter((m) => m.status === 'In Progress').length;
  const notStartedCount = normalizedMarkers.filter((m) => m.status === 'Not Started').length;
  const delayedCount = normalizedMarkers.filter((m) => m.status === 'Delayed').length;

  return (
    <div className={`w-full flex flex-col space-y-2.5 ${isFullscreen ? 'fixed inset-0 z-50 bg-[#0B192C] p-4' : ''} ${className}`}>
      {showFilters && (
        <div className="bg-white px-3.5 py-2.5 rounded-xl border border-slate-200 shadow-2xs flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 flex-wrap">
            {availableProjects.length > 0 && (
              <div className="flex items-center gap-1.5 bg-slate-100/90 px-2.5 py-1 rounded-lg border border-slate-200 shadow-2xs">
                <Briefcase className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span className="text-xs font-bold text-slate-500">Project:</span>
                <select
                  value={selectedProjectId}
                  onChange={(e) => setSelectedProjectId(e.target.value)}
                  className="text-xs font-bold text-slate-800 bg-transparent border-none focus:outline-hidden cursor-pointer max-w-[210px] truncate"
                >
                  <option value="ALL">All Projects</option>
                  {availableProjects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <span className="text-xs font-bold text-slate-500 mr-0.5 flex items-center gap-1">
              <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" /> Status:
            </span>
            {[
              { label: 'All', count: normalizedMarkers.filter((m) => selectedProjectId === 'ALL' || m.projectId === selectedProjectId).length },
              { label: 'Completed', count: normalizedMarkers.filter((m) => m.status === 'Completed' && (selectedProjectId === 'ALL' || m.projectId === selectedProjectId)).length },
              { label: 'In Progress', count: normalizedMarkers.filter((m) => m.status === 'In Progress' && (selectedProjectId === 'ALL' || m.projectId === selectedProjectId)).length },
              { label: 'Delayed', count: normalizedMarkers.filter((m) => m.status === 'Delayed' && (selectedProjectId === 'ALL' || m.projectId === selectedProjectId)).length },
              { label: 'Not Started', count: normalizedMarkers.filter((m) => m.status === 'Not Started' && (selectedProjectId === 'ALL' || m.projectId === selectedProjectId)).length }
            ].map((st) => (
              <button
                key={st.label}
                type="button"
                onClick={() => setStatusFilter(st.label)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                  statusFilter === st.label
                    ? 'bg-[#0B192C] text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <span>{st.label}</span>
                <span
                  className={`px-1 py-0.2 rounded text-[10px] font-bold ${
                    statusFilter === st.label ? 'bg-white/20 text-white' : 'bg-white text-slate-700 shadow-2xs'
                  }`}
                >
                  {st.count}
                </span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {enableLayerTree && (
              <button
                type="button"
                onClick={() => setShowLayerTree((prev) => !prev)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer border shadow-2xs ${
                  showLayerTree
                    ? 'bg-[#0B192C] text-blue-300 border-blue-600'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-blue-300'
                }`}
                title="Toggle Map Layers"
              >
                <Layers className="w-3.5 h-3.5 text-blue-500" />
                <span>Layers</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowRoutes((prev) => !prev)}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer border ${
                showRoutes
                  ? 'bg-blue-50 text-blue-700 border-blue-300 shadow-2xs'
                  : 'bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200'
              }`}
              title="Show / Hide Drilled Borehole Sequence Lines"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>{showRoutes ? 'Sequence Lines On' : 'Sequence Lines Off'}</span>
            </button>

            <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
              <button
                type="button"
                onClick={() => setMarkerStyle('pin')}
                className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition flex items-center gap-1 cursor-pointer ${
                  markerStyle === 'pin' ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <MapPin className="w-3 h-3" /> Pin
              </button>
              <button
                type="button"
                onClick={() => setMarkerStyle('dot')}
                className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition flex items-center gap-1 cursor-pointer ${
                  markerStyle === 'dot' ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Radio className="w-3 h-3" /> Dot
              </button>
            </div>

            {currentCoordinates && (
              <div className="hidden sm:flex items-center gap-1.5 text-xs font-mono text-slate-500 bg-slate-50 px-2 py-1 rounded-md border border-slate-100">
                <Crosshair className="w-3.5 h-3.5 text-blue-600" />
                <span>{currentCoordinates.lat}°, {currentCoordinates.lng}°</span>
              </div>
            )}
          </div>
        </div>
      )}

      <div className={`grid ${showSidebar ? 'grid-cols-1 lg:grid-cols-4' : 'grid-cols-1'} gap-3.5`}>
        <div
          className={`${showSidebar ? 'lg:col-span-3' : 'w-full'} relative rounded-2xl border ${
            mapMode === 'satellite' ? 'border-slate-700 shadow-lg' : 'border-slate-200 shadow-sm'
          } overflow-hidden bg-slate-100 h-[340px] sm:h-[440px] lg:h-[var(--map-height,520px)]`}
          style={{
            '--map-height': isFullscreen ? 'calc(100vh - 100px)' : height,
            ...(isFullscreen ? { height: 'calc(100vh - 100px)' } : {})
          }}
        >
          <div ref={mapContainerRef} className="w-full h-full z-0" />

          {enableLayerTree && showLayerTree && (
            <div className="absolute top-3 left-3 z-30 w-64 bg-[#0B192C]/95 backdrop-blur-md text-white rounded-2xl border border-slate-800 shadow-2xl overflow-hidden text-xs">
              <div className="px-3.5 py-2.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-blue-400" />
                  <span className="font-bold text-neutral-100">Map Layers</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowLayerTree(false)}
                  className="text-neutral-400 hover:text-white p-1 rounded hover:bg-neutral-800 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="p-3 space-y-2">
                <label className="flex items-center justify-between p-1.5 rounded-lg hover:bg-slate-900 cursor-pointer">
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={showBoreholes}
                      onChange={(e) => setShowBoreholes(e.target.checked)}
                      className="rounded border-slate-700 text-blue-500 cursor-pointer"
                    />
                    <span className="text-neutral-200 font-semibold">Show Boreholes</span>
                  </span>
                  <span className="text-[10px] font-mono text-blue-400">{normalizedMarkers.length}</span>
                </label>

                <label className="flex items-center justify-between p-1.5 rounded-lg hover:bg-slate-900 cursor-pointer">
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={showCompleted}
                      onChange={(e) => setShowCompleted(e.target.checked)}
                      disabled={!showBoreholes}
                      className="rounded border-slate-700 text-blue-500 cursor-pointer"
                    />
                    <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                    <span className="text-neutral-200">Completed BH</span>
                  </span>
                  <span className="text-[10px] font-mono text-blue-400">{completedCount}</span>
                </label>

                <label className="flex items-center justify-between p-1.5 rounded-lg hover:bg-slate-900 cursor-pointer">
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={showInProgress}
                      onChange={(e) => setShowInProgress(e.target.checked)}
                      disabled={!showBoreholes}
                      className="rounded border-slate-700 text-blue-500 cursor-pointer"
                    />
                    <span className="w-2.5 h-2.5 rounded-full bg-white" />
                    <span className="text-neutral-200">In Progress BH</span>
                  </span>
                  <span className="text-[10px] font-mono text-neutral-300">{inProgressCount}</span>
                </label>

                <label className="flex items-center justify-between p-1.5 rounded-lg hover:bg-slate-900 cursor-pointer">
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={showDelayed}
                      onChange={(e) => setShowDelayed(e.target.checked)}
                      disabled={!showBoreholes}
                      className="rounded border-slate-700 text-amber-500 cursor-pointer"
                    />
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                    <span className="text-neutral-200">Delayed / Hold</span>
                  </span>
                  <span className="text-[10px] font-mono text-amber-300">{delayedCount}</span>
                </label>

                <label className="flex items-center justify-between p-1.5 rounded-lg hover:bg-slate-900 cursor-pointer">
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={showNotStarted}
                      onChange={(e) => setShowNotStarted(e.target.checked)}
                      disabled={!showBoreholes}
                      className="rounded border-slate-700 text-slate-400 cursor-pointer"
                    />
                    <span className="w-2.5 h-2.5 rounded-full bg-slate-400" />
                    <span className="text-neutral-200">Not Started BH</span>
                  </span>
                  <span className="text-[10px] font-mono text-neutral-400">{notStartedCount}</span>
                </label>
              </div>
            </div>
          )}

          {showControls && (
            <div className="absolute top-3 right-3 z-10 flex flex-col items-end gap-2">
              <div className="bg-white/95 backdrop-blur-md p-1 rounded-xl border border-slate-200/90 shadow-md flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setMapMode('standard')}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    mapMode === 'standard'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <MapIcon className="w-3.5 h-3.5" />
                  <span>Map</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMapMode('satellite')}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    mapMode === 'satellite'
                      ? 'bg-[#0B192C] text-blue-300 shadow-xs ring-1 ring-blue-500/50'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>Satellite</span>
                </button>
              </div>

              <div className="bg-white/95 backdrop-blur-md p-1 rounded-xl border border-slate-200/90 shadow-md flex flex-col gap-1">
                <button
                  type="button"
                  onClick={handleZoomIn}
                  title="Zoom In"
                  className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-slate-100 text-slate-700 transition cursor-pointer"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleZoomOut}
                  title="Zoom Out"
                  className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-slate-100 text-slate-700 transition cursor-pointer"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <div className="w-full h-px bg-slate-200 my-0.5" />
                <button
                  type="button"
                  onClick={handleResetBounds}
                  title="Fit All Boreholes"
                  className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-slate-100 text-slate-700 transition cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
                  className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-slate-100 text-slate-700 transition cursor-pointer"
                >
                  {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          )}

          {selectedPin && (
            <div className="absolute bottom-4 left-4 z-20 w-80 bg-white/95 backdrop-blur-md rounded-xl p-4 border border-slate-200 shadow-xl animate-fade-in">
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">{selectedPin.bhNo}</span>
                    <StatusBadge status={selectedPin.rawStatus || selectedPin.status} size="sm" />
                  </div>
                  <p className="text-xs text-blue-600 font-semibold mt-0.5 truncate flex items-center gap-1">
                    <Briefcase className="w-3 h-3 text-blue-600 shrink-0" />
                    <span className="truncate">{selectedPin.projectName}</span>
                  </p>
                  <p className="text-xs text-slate-500 font-mono">Chainage: {selectedPin.chainage}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedPin(null)}
                  className="p-1 hover:bg-slate-100 rounded-md text-slate-400 hover:text-slate-600 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="mt-3 pt-3 border-t border-slate-100 space-y-2 text-xs">
                <div className="flex justify-between items-center text-slate-600">
                  <span>Drilling Progress:</span>
                  <span className="font-bold text-slate-900">
                    {selectedPin.actualDepth}m / {selectedPin.plannedDepth}m
                  </span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      selectedPin.status === 'Completed'
                        ? 'bg-blue-500'
                        : selectedPin.status === 'Delayed'
                          ? 'bg-amber-500'
                          : 'bg-slate-900'
                    }`}
                    style={{
                      width: `${Math.min(100, Math.round((selectedPin.actualDepth / (selectedPin.plannedDepth || 1)) * 100))}%`
                    }}
                  />
                </div>

                <div className="pt-1 text-[11px] text-slate-500">
                  <div className="bg-slate-50 p-1.5 rounded-md border border-slate-100">
                    <span className="block text-slate-400">Coordinates</span>
                    <span className="font-mono text-slate-700 font-medium">
                      {selectedPin.lat.toFixed(4)}, {selectedPin.lng.toFixed(4)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-3 pt-2 flex items-center gap-2">
                <a
                  href={`https://www.google.com/maps?q=${selectedPin.lat},${selectedPin.lng}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex-1 py-1.5 text-center text-xs font-semibold bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg border border-blue-200 transition flex items-center justify-center gap-1"
                >
                  <ExternalLink className="w-3 h-3" /> Google Maps
                </a>
                {selectedPin.projectId && selectedPin.projectId !== 'default_proj' && (
                  <button
                    type="button"
                    onClick={() => navigate(`/projects/${selectedPin.projectId}`)}
                    className="p-1.5 text-slate-700 hover:bg-slate-100 rounded-lg border border-slate-200 transition cursor-pointer"
                    title="Open Project Details"
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          )}

          {showLegend && (
            <div className="absolute bottom-3 right-3 z-10 bg-white/95 backdrop-blur-md px-3 py-1.5 rounded-xl border border-slate-200/80 shadow-xs flex items-center gap-3 text-[11px] text-slate-600 flex-wrap">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-[0_0_6px_#10B981]" />
                <span>Completed BH</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-600 shadow-[0_0_6px_#2563EB]" />
                <span>In Progress BH</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                <span>Delayed / Hold</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-400" />
                <span>Not Started BH</span>
              </div>
            </div>
          )}
        </div>

        {showSidebar && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 flex flex-col h-[340px] lg:h-[520px]">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-sm text-slate-900">Borehole Locations</h3>
                <p className="text-xs text-slate-500">{filteredMarkers.length} points plotted</p>
              </div>
              <button
                type="button"
                onClick={handleResetBounds}
                className="text-xs text-blue-600 font-semibold hover:underline flex items-center gap-1 cursor-pointer"
              >
                Fit All
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 py-1 pr-1 space-y-1">
              {filteredMarkers.map((m) => {
                const isSelected = selectedPin?.id === m.id;
                return (
                  <div
                    key={m.id}
                    onClick={() => {
                      setSelectedPin(m);
                      mapInstanceRef.current?.setView([m.lat, m.lng], 16, { animate: true });
                    }}
                    className={`p-2.5 rounded-xl cursor-pointer transition flex items-center justify-between gap-2 ${
                      isSelected
                        ? 'bg-blue-50 border border-blue-300 shadow-xs'
                        : 'hover:bg-slate-50 border border-transparent'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-xs text-slate-900">{m.bhNo}</span>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.2 rounded ${
                            m.status === 'Completed'
                              ? 'bg-blue-100 text-blue-800'
                              : m.status === 'In Progress'
                                ? 'bg-slate-900 text-blue-300'
                                : m.status === 'Delayed'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {m.status}
                        </span>
                      </div>
                      <p className="text-[10px] text-blue-700 font-medium truncate mt-0.5">{m.projectName}</p>
                      <p className="text-[11px] text-slate-500 font-mono">
                        Ch: {m.chainage} • RL: {m.rl}m
                      </p>
                      <p className="text-[10px] text-slate-400 truncate">
                        Depth: {m.actualDepth}m / {m.plannedDepth}m
                      </p>
                    </div>

                    <ChevronRight
                      className={`w-4 h-4 shrink-0 transition ${
                        isSelected ? 'text-blue-600 translate-x-0.5' : 'text-slate-300'
                      }`}
                    />
                  </div>
                );
              })}
            </div>

            <div className="pt-3 border-t border-slate-100 bg-slate-50/80 -mx-4 -mb-4 p-3.5 rounded-b-2xl">
              <div className="grid grid-cols-2 gap-2 text-center text-xs">
                <div className="bg-white p-2 rounded-lg border border-slate-200">
                  <span className="block text-slate-400 text-[10px] font-medium">Boreholes</span>
                  <span className="font-bold text-slate-800">{normalizedMarkers.length}</span>
                </div>
                <div className="bg-white p-2 rounded-lg border border-slate-200">
                  <span className="block text-slate-400 text-[10px] font-medium">Progress</span>
                  <span className="font-bold text-blue-600">
                    {Math.round((completedCount / (normalizedMarkers.length || 1)) * 100)}%
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default GeoTrackMap;
