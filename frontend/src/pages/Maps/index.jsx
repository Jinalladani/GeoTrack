import React, { useMemo } from 'react';
import { MapPin, Layers, CheckCircle2, Activity, Clock } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { GeoTrackMap } from '../../components/map/GeoTrackMap';
import { ListPageHero, LIST_CARD_CLASS } from '../../components/ui/ListPageShell';
import { getBoreholeStatusFromDates } from '../../utils/boreholeProgress';

export const MapsPage = () => {
  const { boreholes = [], projects = [], currentProjectId, currentProject } = useApp();

  const selectedProjId = currentProjectId || 'ALL';
  const isAll = selectedProjId === 'ALL';

  const scopedBoreholes = useMemo(() => {
    if (isAll) return boreholes;
    return boreholes.filter((b) => String(b.project_id || b.projectId) === String(selectedProjId));
  }, [boreholes, isAll, selectedProjId]);

  const mapStats = useMemo(() => {
    let completed = 0;
    let inProgress = 0;
    let pending = 0;
    for (const bh of scopedBoreholes) {
      const st = getBoreholeStatusFromDates(bh);
      if (st === 'COMPLETED') completed++;
      else if (st === 'IN_PROGRESS') inProgress++;
      else pending++;
    }
    return { total: scopedBoreholes.length, completed, inProgress, pending };
  }, [scopedBoreholes]);

  const scopedProjects = isAll ? projects : currentProject ? [currentProject] : [];

  return (
    <div className="space-y-4 w-full">
      <ListPageHero
        icon={MapPin}
        title="Borehole GIS & Location Mapping"
        subtitle={
          isAll
            ? 'Interactive satellite and road map showing GPS-tagged boreholes across all projects.'
            : `Showing GPS-tagged boreholes for ${currentProject?.project_name || currentProject?.name || 'selected project'}.`
        }
        stats={[
          { label: 'Plotted Boreholes', value: mapStats.total, icon: Layers, tone: 'blue' },
          { label: 'Completed', value: mapStats.completed, icon: CheckCircle2, tone: 'green' },
          { label: 'In Progress', value: mapStats.inProgress, icon: Activity, tone: 'blue' },
          { label: 'Pending / Hold', value: mapStats.pending, icon: Clock, tone: 'amber' }
        ]}
      />

      <div className={`${LIST_CARD_CLASS} p-3 bg-slate-50/40`}>
        <GeoTrackMap
          boreholes={scopedBoreholes}
          projects={scopedProjects}
          projectName={isAll ? '' : currentProject?.name || currentProject?.project_name}
          selectedProjectId={selectedProjId}
          height="580px"
          showSidebar={true}
          showLegend={true}
          showControls={true}
          showFilters={true}
          defaultMode="standard"
        />
      </div>
    </div>
  );
};

export default MapsPage;
