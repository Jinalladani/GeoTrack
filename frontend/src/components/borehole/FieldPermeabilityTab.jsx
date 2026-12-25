import React, { useState, useEffect } from 'react';
import {
  Save,
  Plus,
  Trash2,
  Loader2,
  Gauge,
  CheckCircle2,
  Clock,
  Droplets
} from 'lucide-react';
import { boreholeApi } from '../../api/boreholeApi';
import { ConfirmDialog } from '../ui/ConfirmDialog';

const DEFAULT_TIME_INTERVALS = ['0.0', '0.3', '1.0', '2.0', '5.0', '10.0', '15.0', '30.0', '60.0'];

const buildDefaultObservations = () =>
  DEFAULT_TIME_INTERVALS.map((t, idx) => ({
    sr_no: idx + 1,
    time_min: t,
    water_level_intake_cm: '',
    height_h_cm: '',
    ht_ho: '',
    remarks: ''
  }));

const recalculateObservations = (obsList, depthOfBoreholeStr) => {
  const bhDepthM = parseFloat(depthOfBoreholeStr);
  const hasBhDepth = !isNaN(bhDepthM) && bhDepthM > 0;

  const withH = (obsList || []).map((row) => {
    const wl = parseFloat(row.water_level_intake_cm);
    if (hasBhDepth && row.water_level_intake_cm !== '' && !isNaN(wl)) {
      const hCm = bhDepthM * 100 - wl;
      return {
        ...row,
        height_h_cm: String(Number(hCm.toFixed(2)))
      };
    }
    return row;
  });

  const h0 = parseFloat(withH[0]?.height_h_cm);
  const hasH0 = !isNaN(h0) && h0 !== 0;

  return withH.map((row) => {
    const ht = parseFloat(row.height_h_cm);
    if (hasH0 && row.height_h_cm !== '' && !isNaN(ht)) {
      return {
        ...row,
        ht_ho: (ht / h0).toFixed(4)
      };
    }
    return {
      ...row,
      ht_ho: ''
    };
  });
};

const computeTestSectionLength = (depthBhStr, depthCasingStr) => {
  const bh = parseFloat(depthBhStr);
  const casing = parseFloat(depthCasingStr);
  if (!isNaN(bh) && !isNaN(casing)) {
    return String(Number((bh - casing).toFixed(2)));
  }
  return null;
};

const buildEmptySheet = (borehole, actualDepth, plannedDepth) => {
  const bhDepth =
    actualDepth > 0
      ? actualDepth.toFixed(2)
      : plannedDepth > 0
        ? plannedDepth.toFixed(2)
        : '';
  return {
    id: null,
    depth_of_borehole: bhDepth,
    depth_of_casing_pipe: '',
    test_section_length: '',
    borehole_diameter: borehole?.borehole_dia || '',
    temperature: '',
    groundwater_level: borehole?.water_level_depth || '',
    remarks: '',
    tested_by: '',
    checked_by: '',
    observations: buildDefaultObservations()
  };
};

export const FieldPermeabilityTab = ({
  borehole,
  actualDepth = 0,
  plannedDepth = 0,
  addToast
}) => {
  const [tests, setTests] = useState([]);
  const [activeTestIdx, setActiveTestIdx] = useState(0);
  const [formState, setFormState] = useState(() =>
    buildEmptySheet(borehole, actualDepth, plannedDepth)
  );
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const loadTests = async (selectIndex = null) => {
    if (!borehole?.id) return;
    setLoading(true);
    try {
      const res = await boreholeApi.getPermeabilityTests(borehole.id);
      const list = Array.isArray(res?.data) ? res.data : [];
      setTests(list);
      if (list.length > 0) {
        const idx = selectIndex !== null ? Math.min(selectIndex, list.length - 1) : 0;
        setActiveTestIdx(idx);
        const picked = list[idx];
        setFormState({
          ...picked,
          observations:
            Array.isArray(picked.observations) && picked.observations.length > 0
              ? picked.observations
              : buildDefaultObservations()
        });
      } else {
        setActiveTestIdx(0);
        setFormState(buildEmptySheet(borehole, actualDepth, plannedDepth));
      }
    } catch (err) {
      console.error('Failed to load field permeability tests:', err);
      setTests([]);
      setFormState(buildEmptySheet(borehole, actualDepth, plannedDepth));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTests(0);
  }, [borehole?.id]);

  const handleSelectTest = (idx) => {
    const picked = tests[idx];
    if (!picked) return;
    setActiveTestIdx(idx);
    setFormState({
      ...picked,
      observations:
        Array.isArray(picked.observations) && picked.observations.length > 0
          ? picked.observations
          : buildDefaultObservations()
    });
  };

  const handleStartNewTest = () => {
    setActiveTestIdx(-1);
    setFormState(buildEmptySheet(borehole, actualDepth, plannedDepth));
  };

  const handleObservationChange = (rowIdx, field, val) => {
    setFormState((prev) => {
      const nextObs = (prev.observations || []).map((row, idx) =>
        idx === rowIdx ? { ...row, [field]: val } : row
      );

      if (field === 'water_level_intake_cm' || field === 'height_h_cm') {
        return {
          ...prev,
          observations: recalculateObservations(nextObs, prev.depth_of_borehole)
        };
      }

      return { ...prev, observations: nextObs };
    });
  };

  const handleSave = async () => {
    if (!borehole?.id) return;
    setSaving(true);
    try {
      const payload = {
        depth_of_borehole: formState.depth_of_borehole,
        depth_of_casing_pipe: formState.depth_of_casing_pipe,
        test_section_length: formState.test_section_length,
        borehole_diameter: formState.borehole_diameter,
        temperature: formState.temperature,
        groundwater_level: formState.groundwater_level,
        remarks: formState.remarks,
        tested_by: formState.tested_by,
        checked_by: formState.checked_by,
        observations: formState.observations || []
      };

      if (formState.id) {
        await boreholeApi.updatePermeabilityTest(borehole.id, formState.id, payload);
        if (addToast) addToast('Field permeability test updated successfully!', 'success');
        await loadTests(activeTestIdx >= 0 ? activeTestIdx : 0);
      } else {
        await boreholeApi.createPermeabilityTest(borehole.id, payload);
        if (addToast) addToast('Field permeability test saved successfully!', 'success');
        await loadTests(tests.length);
      }
    } catch (err) {
      if (addToast) addToast('Failed to save field permeability test: ' + (err.message || 'Error'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (!borehole?.id || !formState.id) return;
    setDeleteConfirmOpen(true);
  };

  const confirmDelete = async () => {
    setDeleteConfirmOpen(false);
    setSaving(true);
    try {
      await boreholeApi.deletePermeabilityTest(borehole.id, formState.id);
      if (addToast) addToast('Field permeability test deleted.', 'info');
      await loadTests(0);
    } catch (err) {
      if (addToast) addToast('Failed to delete test: ' + (err.message || 'Error'), 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-10 flex flex-col items-center justify-center text-slate-500 gap-2">
        <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
        <span className="text-xs font-semibold">Loading Field Permeability Tests...</span>
      </div>
    );
  }

  const parameterFields = [
    {
      sr: 1,
      key: 'depth_of_borehole',
      label: 'Depth of Borehole (m)',
      placeholder: 'e.g. 40.00'
    },
    {
      sr: 2,
      key: 'depth_of_casing_pipe',
      label: 'Depth of Casing Pipe (m)',
      placeholder: 'e.g. 6.00'
    },
    {
      sr: 3,
      key: 'test_section_length',
      label: 'Length of the test Section (L) (m)',
      placeholder: 'Auto: Depth of Borehole − Depth of Casing Pipe'
    },
    {
      sr: 4,
      key: 'borehole_diameter',
      label: 'Diameter of the Borehole or Casing Pipe (d)',
      placeholder: 'e.g. 101 mm / 10.1 cm'
    },
    {
      sr: 5,
      key: 'temperature',
      label: 'Temperature during Test',
      placeholder: 'e.g. 28 °C'
    },
    {
      sr: 6,
      key: 'groundwater_level',
      label: 'Groundwater Level (if Encountered)',
      placeholder: 'e.g. 4.50 m or Nil'
    },
    {
      sr: 7,
      key: 'remarks',
      label: 'Remarks',
      placeholder: 'Field observations, soil strata type, packing details...'
    }
  ];

  return (
    <div className="space-y-4 animate-in fade-in duration-150">
      {/* Top Sheet Header & Multi-Test Selector */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm sm:text-base font-black text-slate-900 tracking-tight flex items-center gap-2 uppercase">
              <Gauge className="w-5 h-5 text-blue-600 shrink-0" />
              <span>Observation and Calculation Sheet for Field Permeability Test</span>
            </h2>
            <p className="text-xs font-semibold text-blue-700 mt-0.5">
              As Per IS 5529 (Part-1) 2013 (RA 2019)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleStartNewTest}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Test Sheet</span>
            </button>

            {formState.id && (
              <button
                type="button"
                onClick={handleDelete}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-xs font-bold text-rose-700 border border-rose-200 transition cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-extrabold text-white shadow-xs transition cursor-pointer disabled:opacity-60"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{formState.id ? 'Update Sheet' : 'Save Test Sheet'}</span>
            </button>
          </div>
        </div>

        {/* Saved Test Switcher Pills */}
        {tests.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mr-1">
              Saved Tests ({tests.length}):
            </span>
            {tests.map((t, idx) => {
              const isSelected = activeTestIdx === idx && formState.id === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleSelectTest(idx)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border transition cursor-pointer ${
                    isSelected
                      ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    Test #{idx + 1}
                    {t.test_section_length ? ` (L: ${t.test_section_length})` : ''}
                  </span>
                </button>
              );
            })}
            {!formState.id && (
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
                Unsaved New Test
              </span>
            )}
          </div>
        )}
      </div>

      {/* SECTION 1: 7 PARAMETER ROWS MATCHING DOC TABLE */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <span className="text-xs font-extrabold text-slate-800 uppercase tracking-wide flex items-center gap-1.5">
            <Droplets className="w-4 h-4 text-blue-600" />
            <span>Borehole &amp; Test Section Parameters</span>
          </span>
        </div>

        <div className="divide-y divide-slate-100">
          {parameterFields.map((item) => (
            <div
              key={item.key}
              className="grid grid-cols-1 sm:grid-cols-12 items-center gap-2 sm:gap-3 px-4 py-2.5 hover:bg-slate-50/60 transition"
            >
              <div className="sm:col-span-1 text-xs font-mono font-bold text-slate-500">
                {item.sr}.
              </div>
              <label className="sm:col-span-5 text-xs font-bold text-slate-800">
                {item.label}
              </label>
              <div className="sm:col-span-6">
                <input
                  type="text"
                  value={formState[item.key] || ''}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setFormState((prev) => {
                      const nextState = { ...prev, [item.key]: nextVal };
                      if (item.key === 'depth_of_borehole' || item.key === 'depth_of_casing_pipe') {
                        const computedLen = computeTestSectionLength(
                          nextState.depth_of_borehole,
                          nextState.depth_of_casing_pipe
                        );
                        if (computedLen !== null) {
                          nextState.test_section_length = computedLen;
                        }
                      }
                      if (item.key === 'depth_of_borehole') {
                        nextState.observations = recalculateObservations(prev.observations, nextVal);
                      }
                      return nextState;
                    });
                  }}
                  placeholder={item.placeholder}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* SECTION 2: OBSERVATION TABLE (As Per IS 5529 (Part-1) 2013 (RA 2019)) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="px-4 py-3 bg-blue-50/70 border-b border-blue-200/70 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-blue-700" />
            <span className="text-xs font-black text-blue-900 uppercase tracking-wide">
              As Per IS 5529 (Part-1) 2013 (RA 2019)
            </span>
          </div>
          <span className="text-[11px] font-semibold text-blue-800">
            Height (H) = (Depth of Borehole [m] &times; 100) &minus; Water Level from Intake Pipe [cm]
          </span>
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 text-[11px] font-bold text-slate-700 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3 border-r border-slate-200 text-center w-16">Sr No.</th>
                <th className="py-2.5 px-3 border-r border-slate-200 text-center w-36">
                  Time in Minutes [t]
                </th>
                <th className="py-2.5 px-3 border-r border-slate-200 text-center">
                  Water Level from top of the Intake Pipe [cm]
                </th>
                <th className="py-2.5 px-3 border-r border-slate-200 text-center">
                  Height (H) of water level at time (t) [cm]
                </th>
                <th className="py-2.5 px-3 border-r border-slate-200 text-center w-32">
                  Hₜ / H₀
                </th>
                <th className="py-2.5 px-3 text-left">Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(formState.observations || []).map((row, idx) => (
                <tr key={`obs-row-${idx}`} className="hover:bg-slate-50/70">
                  <td className="py-2 px-3 text-center font-mono font-bold text-slate-600 border-r border-slate-100">
                    {row.sr_no || idx + 1}
                  </td>
                  <td className="py-1.5 px-2 border-r border-slate-100">
                    <input
                      type="text"
                      value={row.time_min ?? ''}
                      onChange={(e) => handleObservationChange(idx, 'time_min', e.target.value)}
                      className="w-full rounded-md border border-slate-200 bg-slate-50/60 px-2 py-1 text-center font-mono font-bold text-slate-800 focus:bg-white focus:outline-none focus:ring-blue-500"
                    />
                  </td>
                  <td className="py-1.5 px-2 border-r border-slate-100">
                    <input
                      type="number"
                      step="any"
                      value={row.water_level_intake_cm ?? ''}
                      onChange={(e) =>
                        handleObservationChange(idx, 'water_level_intake_cm', e.target.value)
                      }
                      placeholder="cm"
                      className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1 text-center font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </td>
                  <td className="py-1.5 px-2 border-r border-slate-100">
                    <input
                      type="number"
                      step="any"
                      value={row.height_h_cm ?? ''}
                      onChange={(e) =>
                        handleObservationChange(idx, 'height_h_cm', e.target.value)
                      }
                      placeholder="cm"
                      className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1 text-center font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </td>
                  <td className="py-1.5 px-2 border-r border-slate-100 bg-blue-50/30">
                    <input
                      type="text"
                      value={row.ht_ho ?? ''}
                      onChange={(e) => handleObservationChange(idx, 'ht_ho', e.target.value)}
                      placeholder="Auto"
                      className="w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-center font-mono font-bold text-blue-700 focus:outline-none focus:ring-blue-500"
                    />
                  </td>
                  <td className="py-1.5 px-2">
                    <input
                      type="text"
                      value={row.remarks ?? ''}
                      onChange={(e) => handleObservationChange(idx, 'remarks', e.target.value)}
                      placeholder="Remarks"
                      className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile / Small Tablet Cards */}
        <div className="md:hidden p-3 space-y-2.5 bg-slate-50/50">
          {(formState.observations || []).map((row, idx) => (
            <div
              key={`obs-mob-${idx}`}
              className="bg-white rounded-xl border border-slate-200 p-3 space-y-2.5 shadow-2xs"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                <span className="text-xs font-extrabold text-slate-800">
                  Sr No. {row.sr_no || idx + 1}
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-bold text-slate-500">Time [t]:</span>
                  <input
                    type="text"
                    value={row.time_min ?? ''}
                    onChange={(e) => handleObservationChange(idx, 'time_min', e.target.value)}
                    className="w-16 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-center font-mono text-xs font-bold"
                  />
                  <span className="text-[10px] text-slate-400">min</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div>
                  <label className="text-[10px] font-bold text-slate-500 block mb-0.5">
                    Water Level from Intake Pipe [cm]
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={row.water_level_intake_cm ?? ''}
                    onChange={(e) =>
                      handleObservationChange(idx, 'water_level_intake_cm', e.target.value)
                    }
                    placeholder="cm"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 block mb-0.5">
                    Height (H) at time (t) [cm]
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={row.height_h_cm ?? ''}
                    onChange={(e) =>
                      handleObservationChange(idx, 'height_h_cm', e.target.value)
                    }
                    placeholder="cm"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div>
                  <label className="text-[10px] font-bold text-blue-700 block mb-0.5">
                    Hₜ / H₀
                  </label>
                  <input
                    type="text"
                    value={row.ht_ho ?? ''}
                    onChange={(e) => handleObservationChange(idx, 'ht_ho', e.target.value)}
                    placeholder="Auto"
                    className="w-full rounded-lg border border-blue-200 bg-blue-50/60 px-2.5 py-1.5 font-mono font-bold text-blue-700 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 block mb-0.5">
                    Remarks
                  </label>
                  <input
                    type="text"
                    value={row.remarks ?? ''}
                    onChange={(e) => handleObservationChange(idx, 'remarks', e.target.value)}
                    placeholder="Remarks"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* SECTION 3: TESTED BY / CHECKED BY */}
        <div className="p-4 bg-slate-50/80 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Tested By</label>
            <input
              type="text"
              value={formState.tested_by || ''}
              onChange={(e) =>
                setFormState((prev) => ({ ...prev, tested_by: e.target.value }))
              }
              placeholder="Engineer / Site Manager name"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Checked By</label>
            <input
              type="text"
              value={formState.checked_by || ''}
              onChange={(e) =>
                setFormState((prev) => ({ ...prev, checked_by: e.target.value }))
              }
              placeholder="Reviewer / Manager name"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>
      </div>

      <ConfirmDialog
        isOpen={deleteConfirmOpen}
        onClose={() => setDeleteConfirmOpen(false)}
        onConfirm={confirmDelete}
        title="Delete Permeability Test"
        message="Delete this Field Permeability Test sheet? This action cannot be undone."
      />
    </div>
  );
};
