/**
 * getBoreholeStatusFromDates
 * Determines Borehole status based on Start Date & End Date (never depth-based):
 * - Manual DELAYED / ON_HOLD overrides are preserved if explicitly set
 * - End Date < Today => COMPLETED
 * - Start Date <= Today (and no past End Date) => IN_PROGRESS
 * - Start Date > Today => NOT_STARTED
 * - Otherwise fallback to valid status or NOT_STARTED
 */
export const getBoreholeStatusFromDates = (borehole) => {
  if (!borehole) return 'NOT_STARTED';

  const rawStatus = String(borehole.status || 'NOT_STARTED')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '_');

  if (rawStatus === 'DELAYED' || rawStatus === 'ON_HOLD') {
    return rawStatus;
  }

  const rawStart = borehole.start_date || borehole.startDate;
  const rawEnd = borehole.end_date || borehole.endDate;
  const startDateStr = rawStart ? String(rawStart).slice(0, 10) : '';
  const endDateStr = rawEnd ? String(rawEnd).slice(0, 10) : '';

  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  if (/^\d{4}-\d{2}-\d{2}$/.test(endDateStr) && endDateStr < todayStr) {
    return 'COMPLETED';
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(startDateStr)) {
    return startDateStr > todayStr ? 'NOT_STARTED' : 'IN_PROGRESS';
  }

  if (rawStatus === 'COMPLETED' || rawStatus === 'COMPLETE') return 'COMPLETED';
  if (rawStatus === 'IN_PROGRESS' || rawStatus === 'DRILLING') return 'IN_PROGRESS';
  return 'NOT_STARTED';
};

/**
 * calculateBoreholeProgress
 * Unified calculation of Borehole Drilling Progress & Date-Based Status
 * Guarantees 100% synchronization between Borehole List, Borehole Details,
 * Site Manager, Maps, and Dashboard widgets.
 *
 * Rules:
 * - Status is determined strictly by Start Date and End Date (not drilling depth)
 * - actualDepth and progressPct are computed from samples
 *
 * @param {Object} borehole - Borehole data object
 * @param {Array} samples - Optional array of sample records or logRows
 * @returns {Object} { plannedDepth, actualDepth, progressPct, status, isCompleted }
 */
export const calculateBoreholeProgress = (borehole, samples = []) => {
  if (!borehole) {
    return {
      plannedDepth: 0,
      actualDepth: 0,
      progressPct: 0,
      status: 'NOT_STARTED',
      isCompleted: false
    };
  }

  // 1. Unified Planned Depth
  const rawPlanned = borehole.planned_depth ?? borehole.plannedDepth;
  let plannedDepth = 0;
  if (rawPlanned !== null && rawPlanned !== undefined && rawPlanned !== '') {
    const parsed = parseFloat(rawPlanned);
    if (!isNaN(parsed) && parsed > 0) {
      plannedDepth = parsed;
    }
  }

  // 2. Unified Actual Drilled Depth
  const bhId = borehole.id ? String(borehole.id) : null;
  const bhNo = (borehole.borehole_no || borehole.bhNo || borehole.bh_no || '').trim().toLowerCase();

  let maxSampleDepth = 0;
  let hasMatchingSamples = false;

  if (Array.isArray(samples)) {
    for (const s of samples) {
      if (!s) continue;
      // Skip deleted samples
      if (s.deleted_at || s.isDeleted) continue;

      const isDirectList = !s.borehole_id && !s.bh_no && (s.to !== undefined || s.from !== undefined || s.depth_to !== undefined);
      const matchId = bhId && s.borehole_id && String(s.borehole_id) === bhId;
      const matchNo = bhNo && (s.bh_no || s.bhNo || s.borehole_no) && String(s.bh_no || s.bhNo || s.borehole_no).trim().toLowerCase() === bhNo;

      if (isDirectList || matchId || matchNo) {
        hasMatchingSamples = true;
        const toD = parseFloat(s.depth_to ?? s.to);
        const fromD = parseFloat(s.depth_from ?? s.from);
        if (!isNaN(toD) && toD > maxSampleDepth) maxSampleDepth = toD;
        if (!isNaN(fromD) && fromD > maxSampleDepth) maxSampleDepth = fromD;
      }
    }
  }

  let actualDepth = 0;
  // If samples are specifically supplied for this borehole
  if (hasMatchingSamples) {
    actualDepth = maxSampleDepth;
  } else {
    // If samples list for this specific borehole was directly provided (e.g. logRows) and has length 0,
    // that means all samples have been deleted => actual depth is 0
    const isDirectBoreholeRows = Array.isArray(samples) && samples.length === 0 && (bhId || bhNo);
    if (isDirectBoreholeRows) {
      actualDepth = 0;
    } else {
      const rawActual = borehole.actual_depth ?? borehole.actualDepth;
      actualDepth = (rawActual !== null && rawActual !== undefined && !isNaN(parseFloat(rawActual)))
        ? Math.max(0, parseFloat(rawActual))
        : 0;
    }
  }

  // 3. Status determination strictly based on Borehole Start Date & End Date (never depth-wise)
  const status = getBoreholeStatusFromDates(borehole);
  const isCompleted = status === 'COMPLETED';

  // 4. Progress Percentage Calculation
  let progressPct = 0;
  if (plannedDepth > 0) {
    progressPct = Math.min(100, Math.round((actualDepth / plannedDepth) * 100));
  } else if (actualDepth > 0) {
    progressPct = 100;
  }

  if (isCompleted && progressPct < 100 && actualDepth >= plannedDepth) {
    progressPct = 100;
  }

  return {
    plannedDepth,
    actualDepth,
    progressPct,
    isCompleted,
    status
  };
};
