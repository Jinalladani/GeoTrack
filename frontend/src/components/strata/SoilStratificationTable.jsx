import React, { useState, useEffect, useRef } from 'react';
import {
  Download,
  Trash2,
  Upload,
  Plus,
  Edit2,
  Check,
  X,
  Loader2
} from 'lucide-react';
import { boreholeApi } from '../../api/boreholeApi';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { SoilColumnVisualizer } from './SoilColumnVisualizer';

export const SoilStratificationTable = ({
  boreholeId,
  boreholeNo = 'BH',
  onStrataUpdated
}) => {
  const [layers, setLayers] = useState([]);
  const [showVisualColumn, setShowVisualColumn] = useState(true);
  const [selectedLayerId, setSelectedLayerId] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [toastMsg, setToastMsg] = useState(null);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const fileInputRef = useRef(null);

  // Show transient notification toast
  const showToast = (text, type = 'info') => {
    setToastMsg({ text, type });
    setTimeout(() => setToastMsg(null), 3500);
  };

  // Fetch strata layers strictly from database soil_rock_stratifications table
  const fetchLayers = async () => {
    if (!boreholeId) return;
    setIsLoading(true);
    try {
      // 1. Fetch from new dedicated soil_rock_stratifications table
      const res = await boreholeApi.getStratifications(boreholeId);
      if (res && Array.isArray(res.data) && res.data.length > 0) {
        const sorted = res.data
          .map((l) => ({
            id: l.id,
            from: parseFloat(l.from_depth ?? 0).toFixed(2),
            to: parseFloat(l.to_depth ?? 0).toFixed(2),
            stratumTitle: l.stratum_title || '',
            description: l.description || '',
            remarks: l.remarks || '',
            isEditing: false,
            isNew: false
          }))
          .sort((a, b) => parseFloat(a.from) - parseFloat(b.from));
        setLayers(sorted);
      } else {
        // Fallback check drilling layers if migration just ran
        const fallbackRes = await boreholeApi.getDrillingLayers(boreholeId);
        if (fallbackRes && Array.isArray(fallbackRes.data) && fallbackRes.data.length > 0) {
          const sorted = fallbackRes.data
            .map((l) => ({
              id: l.id,
              from: parseFloat(l.from_depth ?? 0).toFixed(2),
              to: parseFloat(l.to_depth ?? 0).toFixed(2),
              stratumTitle: l.stratum_title || l.consistency_density || '',
              description: l.description || '',
              remarks: l.remarks || '',
              isEditing: false,
              isNew: false
            }))
            .sort((a, b) => parseFloat(a.from) - parseFloat(b.from));
          setLayers(sorted);
        } else {
          setLayers([]);
        }
      }
    } catch (err) {
      console.error('Failed to fetch strata layers:', err);
      showToast('Failed to load strata from database.', 'error');
      setLayers([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchLayers();
  }, [boreholeId]);

  // + ADD ROW INLINE DIRECTLY INTO THE TABLE (MATCHES BOREHOLE LOG)
  const handleAddRow = () => {
    const lastRow = layers[layers.length - 1];
    let nextFrom = '0.00';
    let nextTo = '1.50';

    if (lastRow) {
      const lTo = parseFloat(lastRow.to) || 0;
      nextFrom = lTo.toFixed(2);
      nextTo = (lTo + 1.5).toFixed(2);
    }

    const newRow = {
      id: `strata-temp-${Date.now()}`,
      from: nextFrom,
      to: nextTo,
      stratumTitle: '',
      description: '',
      remarks: '',
      isEditing: true,
      isNew: true
    };

    setLayers((prev) => [...prev, newRow]);
    showToast('New strata row added. Enter layer details and save (✓).', 'info');
  };

  // Update cell during inline editing
  const handleCellChange = (rowId, field, value) => {
    setLayers((prev) =>
      prev.map((r) => (r.id === rowId ? { ...r, [field]: value } : r))
    );
  };

  // Save inline row to database soil_rock_stratifications table
  const handleSaveRow = async (rowId) => {
    const row = layers.find((r) => r.id === rowId);
    if (!row || !boreholeId) return;

    const fromVal = parseFloat(row.from) || 0;
    const toVal = parseFloat(row.to) || (fromVal + 1.5);

    try {
      const payload = {
        from_depth: fromVal,
        to_depth: toVal,
        stratum_title: row.stratumTitle || '',
        description: row.description || row.stratumTitle || 'Soil Stratum',
        remarks: row.remarks || ''
      };

      if (row.isNew || row.id.startsWith('strata-temp-')) {
        await boreholeApi.addStratification(boreholeId, payload);
        showToast('Stratum layer saved to database!', 'success');
      } else {
        await boreholeApi.updateStratification(boreholeId, row.id, payload);
        showToast('Stratum layer updated in database!', 'success');
      }

      await fetchLayers();
      if (onStrataUpdated) onStrataUpdated();
    } catch (err) {
      console.error('Failed to save strata layer:', err);
      // Fallback try drilling layers
      try {
        if (row.isNew || row.id.startsWith('strata-temp-')) {
          await boreholeApi.addDrillingLayer(boreholeId, {
            from_depth: fromVal,
            to_depth: toVal,
            stratum_title: row.stratumTitle || '',
            consistency_density: row.stratumTitle || '',
            description: row.description || 'Soil Stratum',
            remarks: row.remarks || ''
          });
          showToast('Stratum saved to database!', 'success');
          await fetchLayers();
          if (onStrataUpdated) onStrataUpdated();
          return;
        }
      } catch (e2) {
        console.error('Fallback save error:', e2);
      }
      showToast('Failed to save strata layer to database.', 'error');
    }
  };

  // Cancel inline editing
  const handleCancelRow = (rowId) => {
    setLayers((prev) => {
      const target = prev.find((r) => r.id === rowId);
      if (target?.isNew || target?.id.startsWith('strata-temp-')) {
        return prev.filter((r) => r.id !== rowId);
      }
      return prev.map((r) => (r.id === rowId ? { ...r, isEditing: false } : r));
    });
  };

  // Delete strata row from database
  const handleDeleteRow = async (rowId) => {
    const row = layers.find((r) => r.id === rowId);
    if (!row || !boreholeId) return;

    if (row.id.startsWith('strata-temp-')) {
      setLayers((prev) => prev.filter((r) => r.id !== rowId));
      return;
    }

    try {
      await boreholeApi.deleteStratification(boreholeId, row.id);
      showToast('Strata layer deleted from database.', 'info');
      await fetchLayers();
      if (onStrataUpdated) onStrataUpdated();
    } catch (err) {
      console.error('Failed to delete strata layer:', err);
      try {
        await boreholeApi.deleteDrillingLayer(boreholeId, row.id);
        showToast('Strata layer deleted.', 'info');
        await fetchLayers();
        if (onStrataUpdated) onStrataUpdated();
      } catch {
        showToast('Failed to delete layer from database.', 'error');
      }
    }
  };

  // Clear all strata for active borehole
  const handleClearAll = () => {
    if (!boreholeId || layers.length === 0) return;
    setClearConfirmOpen(true);
  };

  const confirmClearAll = async () => {
    setClearConfirmOpen(false);
    try {
      await boreholeApi.clearStratifications(boreholeId);
      await boreholeApi.clearDrillingLayers(boreholeId);
      showToast('All strata layers cleared from database.', 'info');
      await fetchLayers();
      if (onStrataUpdated) onStrataUpdated();
    } catch (err) {
      console.error('Failed to clear strata:', err);
      showToast('Failed to clear strata layers.', 'error');
    }
  };

  // Download Excel Template for Strata (Matching Strata_Template_BH-67.xlsx)
  const handleDownloadTemplate = async () => {
    try {
      if (boreholeId) {
        await boreholeApi.downloadStrataTemplate(boreholeId, `Strata_Template_${boreholeNo}.xlsx`);
        showToast(`Downloading Strata_Template_${boreholeNo}.xlsx...`, 'info');
        return;
      }
    } catch (e) {
      console.warn('Backend strata template download failed, using client fallback', e);
    }

    const csvContent =
      '\uFEFF' +
      'From Depth (m),To Depth (m),Stratum Title,Geotechnical Description,Stratum Remarks\n' +
      '0.00,1.20,FILL,"Brown, sandy SILT with gravel and construction debris.",\n' +
      '1.20,4.50,Silty SAND,"Brownish yellow, medium dense, fine to medium grained silty SAND with occasional fine gravel, moist.",Medium dense\n' +
      '4.50,8.00,Clayey SILT,"Greyish brown, stiff, low plasticity clayey SILT with occasional fine sand, moist.",Stiff\n';

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Strata_Template_${boreholeNo}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Strata Excel Template downloaded!', 'success');
  };

  // Upload Excel / CSV file for Strata
  const handleUploadFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !boreholeId) return;

    try {
      // 1. Try uploading to backend Excel parser (supports .xlsx, .xls, .csv matching Strata_Template_BH-67.xlsx)
      try {
        const res = await boreholeApi.uploadStrataExcel(boreholeId, file);
        if (res && (res.data?.imported_count !== undefined || res.success)) {
          const count = res.data?.imported_count || 0;
          showToast(res.message || `Successfully uploaded ${count} strata layers from ${file.name}!`, 'success');
          await fetchLayers();
          if (onStrataUpdated) onStrataUpdated();
          return;
        }
      } catch (backendErr) {
        console.warn('Backend Strata Excel upload failed:', backendErr);
        const isExcel = file.name.endsWith('.xlsx') || file.name.endsWith('.xls');
        if (isExcel) {
          showToast(backendErr?.message || 'Failed to import Strata Excel file. Please verify column headers.', 'error');
          return;
        }
      }

      // 2. Client-side fallback parser for CSV files
      const text = await file.text();
      const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
      if (lines.length < 2) {
        showToast('Uploaded file does not have enough data rows.', 'error');
        return;
      }

      const startIndex = lines[0].toLowerCase().includes('from') ? 1 : 0;
      const rowsToAdd = [];

      for (let i = startIndex; i < lines.length; i++) {
        const rawLine = lines[i];
        const isTab = rawLine.includes('\t') && !rawLine.includes(',');
        const cols = isTab
          ? rawLine.split('\t').map((c) => c.replace(/^["']|["']$/g, '').trim())
          : rawLine.split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/).map((c) => c.replace(/^["']|["']$/g, '').trim());

        if (cols.length >= 2) {
          const fromD = parseFloat(cols[0]);
          const toD = parseFloat(cols[1]);
          if (!isNaN(fromD) && !isNaN(toD)) {
            rowsToAdd.push({
              from_depth: fromD,
              to_depth: toD,
              stratum_title: cols[2] || '',
              consistency_density: cols[2] || '',
              description: cols[3] || cols[2] || 'Strata layer',
              remarks: cols[4] || ''
            });
          }
        }
      }

      if (rowsToAdd.length === 0) {
        showToast('No valid strata rows parsed. Check columns: From Depth (m), To Depth (m), Stratum Title, Description, Remarks.', 'error');
        return;
      }

      await boreholeApi.bulkAddDrillingLayers(boreholeId, rowsToAdd);
      showToast(`Successfully uploaded ${rowsToAdd.length} strata layers into database!`, 'success');
      await fetchLayers();
      if (onStrataUpdated) onStrataUpdated();
    } catch (err) {
      console.error('Failed to parse uploaded strata file:', err);
      showToast('Error processing file. Please use standard Excel/CSV format.', 'error');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-5 sm:p-6 space-y-4">

      {/* Toast Notification */}
      {toastMsg && (
        <div
          className={`p-3 rounded-xl text-xs font-semibold flex items-center justify-between shadow-xs transition ${toastMsg.type === 'success'
            ? 'bg-blue-50 text-blue-800 border border-blue-200'
            : toastMsg.type === 'error'
              ? 'bg-rose-50 text-rose-800 border border-rose-200'
              : 'bg-blue-50 text-blue-700 border border-blue-200'
            }`}
        >
          <span>{toastMsg.text}</span>
          <button type="button" onClick={() => setToastMsg(null)} className="ml-2 hover:opacity-75">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 1. HEADER SECTION (MATCHING SCREENSHOT) */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            Soil & Rock Stratification
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Lithology strata layers, geotechnical description and thickness intervals for {boreholeNo}
          </p>
        </div>

        {/* Action Buttons: Download Template, Upload Excel, Clear All Strata, + Add Row */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <input
            type="file"
            ref={fileInputRef}
            accept=".xlsx,.xls,.csv,.tsv,.txt"
            onChange={handleUploadFile}
            className="hidden"
          />

          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex items-center gap-2 px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-semibold text-xs rounded-xl shadow-2xs transition cursor-pointer"
            title="Download Excel/CSV Template with columns: From, To, Stratum Title, Description, Remarks"
          >
            <Download className="w-3.5 h-3.5 text-blue-600" />
            <span>Download Excel Template</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-bold text-xs rounded-xl shadow-2xs transition cursor-pointer"
            title="Upload filled Excel / CSV file"
          >
            <Upload className="w-3.5 h-3.5 text-blue-600" />
            <span>Upload Excel</span>
          </button>

          <button
            type="button"
            onClick={handleClearAll}
            disabled={layers.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 text-slate-600 hover:text-rose-600 font-semibold text-xs rounded-xl shadow-2xs disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5 text-slate-400" />
            <span>Clear All</span>
          </button>

          <button
            type="button"
            onClick={handleAddRow}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-bold text-xs rounded-xl shadow-xs transition transform active:scale-97 cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Add Row</span>
          </button>
        </div>
      </div>

      {/* 2.5 INTERACTIVE SOIL LITHOLOGY COLUMN */}
      {layers.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-700">Lithology Column Preview</span>
            <button
              type="button"
              onClick={() => setShowVisualColumn(!showVisualColumn)}
              className="text-[11px] text-blue-600 hover:text-blue-700 font-semibold cursor-pointer"
            >
              {showVisualColumn ? 'Hide Visual Column' : 'Show Visual Column'}
            </button>
          </div>
          {showVisualColumn && (
            <SoilColumnVisualizer
              layers={layers}
              selectedLayerId={selectedLayerId}
              onSelectLayer={(layer) => setSelectedLayerId(layer.id)}
            />
          )}
        </div>
      )}

      {/* 3. STRATIFICATION TABLE (MATCHING SCREENSHOT COLUMNS & CORNER INDICATORS) */}
      {/* Desktop Table View */}
      <div className="hidden md:block overflow-x-auto overflow-y-auto max-h-[480px] rounded-xl border border-slate-200 shadow-2xs touch-pan-x overscroll-x-contain">
        <table className="w-full text-left text-xs border-collapse">

          {/* Header Row (Sticky on vertical scroll) */}
          <thead className="sticky top-0 z-10 bg-slate-50 text-[11px] font-bold text-slate-700 border-b border-slate-200 shadow-2xs select-none">
            <tr>
              {/* 1. From (m) */}
              <th className="relative py-2.5 px-3 border-r border-slate-200 w-24 bg-slate-50">
                <div className="flex items-center gap-1.5 text-slate-600 font-bold">
                  <span className="text-slate-400">≡▾</span>
                  <span>From (m)</span>
                </div>
                {/* Red Corner Mark Indicator from Screenshot */}
                <div className="absolute bottom-0 right-0 w-0 h-0 border-b-[5px] border-b-rose-500 border-l-[5px] border-l-transparent" />
              </th>

              {/* 2. To (m) */}
              <th className="relative py-2.5 px-3 border-r border-slate-200 w-24 bg-slate-50">
                <div className="flex items-center gap-1.5 text-slate-600 font-bold">
                  <span className="text-slate-400">≡▾</span>
                  <span>To (m)</span>
                </div>
                <div className="absolute bottom-0 right-0 w-0 h-0 border-b-[5px] border-b-rose-500 border-l-[5px] border-l-transparent" />
              </th>

              {/* 3. Stratum Title */}
              <th className="relative py-2.5 px-3 border-r border-slate-200 min-w-[200px] bg-slate-50">
                <div className="flex items-center gap-1.5 text-slate-600 font-bold">
                  <span className="text-slate-400">≡▾</span>
                  <span>Stratum Title (e.g. Silty SAND, Gravel, Sandstone)</span>
                </div>
                <div className="absolute bottom-0 right-0 w-0 h-0 border-b-[5px] border-b-rose-500 border-l-[5px] border-l-transparent" />
              </th>

              {/* 4. Geotechnical Description */}
              <th className="relative py-2.5 px-3 border-r border-slate-200 min-w-[240px] bg-slate-50">
                <div className="flex items-center gap-1.5 text-slate-600 font-bold">
                  <span className="text-slate-400">≡▾</span>
                  <span>Geotechnical Description</span>
                </div>
              </th>

              {/* 5. Stratum Remarks */}
              <th className="relative py-2.5 px-3 border-r border-slate-200 min-w-[180px] bg-slate-50">
                <div className="flex items-center gap-1.5 text-slate-600 font-bold">
                  <span className="text-slate-400">≡▾</span>
                  <span>Stratum Remarks (Appears in Report)</span>
                </div>
                <div className="absolute bottom-0 right-0 w-0 h-0 border-b-[5px] border-b-rose-500 border-l-[5px] border-l-transparent" />
              </th>

              {/* 6. Action */}
              <th className="py-2.5 px-3 text-center w-20 bg-slate-50">
                <span>Action</span>
              </th>
            </tr>
          </thead>

          {/* Table Body */}
          <tbody className="divide-y divide-slate-100 text-xs font-medium">
            {layers.map((row) => {
              if (row.isEditing) {
                // EDITABLE ROW (Inline editing on + Add Row or Edit)
                return (
                  <tr key={row.id} className="bg-blue-50/40 border-2 border-blue-400 animate-in fade-in">
                    {/* From */}
                    <td className="py-2 px-2 border-r border-slate-200">
                      <input
                        type="number"
                        step="0.01"
                        value={row.from}
                        onChange={(e) => handleCellChange(row.id, 'from', e.target.value)}
                        placeholder="0.00"
                        className="w-full bg-white border border-blue-300 rounded py-1 px-1.5 font-mono text-center text-xs font-bold"
                      />
                    </td>

                    {/* To */}
                    <td className="py-2 px-2 border-r border-slate-200">
                      <input
                        type="number"
                        step="0.01"
                        value={row.to}
                        onChange={(e) => handleCellChange(row.id, 'to', e.target.value)}
                        placeholder="1.50"
                        className="w-full bg-white border border-blue-300 rounded py-1 px-1.5 font-mono text-center text-xs font-bold"
                      />
                    </td>

                    {/* Stratum Title */}
                    <td className="py-2 px-2 border-r border-slate-200">
                      <input
                        type="text"
                        value={row.stratumTitle}
                        onChange={(e) => handleCellChange(row.id, 'stratumTitle', e.target.value)}
                        placeholder="e.g. Silty SAND, Gravel, Sandstone"
                        className="w-full bg-white border border-blue-300 rounded py-1 px-2 text-xs font-semibold"
                      />
                    </td>

                    {/* Geotechnical Description */}
                    <td className="py-2 px-2 border-r border-slate-200">
                      <input
                        type="text"
                        value={row.description}
                        onChange={(e) => handleCellChange(row.id, 'description', e.target.value)}
                        placeholder="Geotechnical Description"
                        className="w-full bg-white border border-blue-300 rounded py-1 px-2 text-xs font-medium"
                      />
                    </td>

                    {/* Stratum Remarks */}
                    <td className="py-2 px-2 border-r border-slate-200">
                      <input
                        type="text"
                        value={row.remarks}
                        onChange={(e) => handleCellChange(row.id, 'remarks', e.target.value)}
                        placeholder="Remarks"
                        className="w-full bg-white border border-blue-300 rounded py-1 px-2 text-xs font-medium"
                      />
                    </td>

                    {/* Actions: Save (✓) & Cancel (✕) */}
                    <td className="py-2 px-2 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleSaveRow(row.id)}
                          className="p-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg shadow-2xs transition cursor-pointer"
                          title="Save Row (✓)"
                        >
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCancelRow(row.id)}
                          className="p-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg transition cursor-pointer"
                          title="Cancel (✕)"
                        >
                          <X className="w-3.5 h-3.5 stroke-[3]" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              }

              // DISPLAY ROW (Matches Screenshot Cells with "None" when empty)
              return (
                <tr key={row.id} className="hover:bg-slate-50/70 transition">
                  <td className="py-2.5 px-3 border-r border-slate-100 font-mono font-semibold text-slate-800">
                    {row.from !== '' ? (!isNaN(parseFloat(row.from)) ? parseFloat(row.from).toFixed(2) : row.from) : <span className="text-slate-300 italic">None</span>}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 font-mono font-semibold text-slate-800">
                    {row.to !== '' ? (!isNaN(parseFloat(row.to)) ? parseFloat(row.to).toFixed(2) : row.to) : <span className="text-slate-300 italic">None</span>}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 font-bold text-slate-900">
                    {row.stratumTitle || <span className="text-slate-300 italic">None</span>}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 text-slate-700">
                    {row.description || <span className="text-slate-300 italic">None</span>}
                  </td>
                  <td className="py-2.5 px-3 border-r border-slate-100 text-slate-500">
                    {row.remarks || <span className="text-slate-300 italic">None</span>}
                  </td>
                  <td className="py-2.5 px-2 text-center">
                    <div className="flex items-center justify-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setLayers((prev) =>
                            prev.map((r) => (r.id === row.id ? { ...r, isEditing: true } : r))
                          );
                        }}
                        className="p-1 text-blue-600 hover:bg-blue-100 rounded transition cursor-pointer"
                        title="Edit Layer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteRow(row.id)}
                        className="p-1 text-rose-500 hover:bg-rose-50 rounded transition cursor-pointer"
                        title="Delete Layer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}

            {/* Empty State */}
            {layers.length === 0 && !isLoading && (
              <tr>
                <td colSpan={6} className="py-10 text-center text-slate-400 text-xs">
                  <div className="flex flex-col items-center justify-center space-y-1.5">
                    <p className="font-semibold text-slate-700">No Strata Layers Recorded for {boreholeNo}</p>
                    <p className="text-[11px] text-slate-400">
                      Click{' '}
                      <button
                        type="button"
                        onClick={handleAddRow}
                        className="font-bold text-blue-600 hover:underline cursor-pointer"
                      >
                        + Add Row
                      </button>{' '}
                      or upload an Excel/CSV file to add soil and rock layers.
                    </p>
                  </div>
                </td>
              </tr>
            )}

            {isLoading && (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-400 text-xs">
                  <div className="flex items-center justify-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                    <span>Loading strata layers from database...</span>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile View: Responsive Strata Cards */}
      <div className="md:hidden space-y-3">
        {layers.map((row) => {
          if (row.isEditing) {
            return (
              <div
                key={row.id}
                className="bg-blue-50/40 border-2 border-blue-300 rounded-2xl p-4 shadow-xs space-y-3 animate-in fade-in"
              >
                <div className="flex items-center justify-between pb-2 border-b border-blue-200">
                  <span className="font-bold text-xs text-blue-800 uppercase tracking-wide">
                    {row.isNew ? 'New Strata Layer' : 'Edit Strata Layer'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleSaveRow(row.id)}
                      className="px-2.5 py-1 bg-blue-600 text-white rounded-lg text-xs font-bold hover:bg-blue-700 shadow-2xs flex items-center gap-1 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                      <span>Save</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCancelRow(row.id)}
                      className="px-2 py-1 bg-white text-slate-600 rounded-lg text-xs font-semibold hover:bg-slate-100 border border-slate-300 shadow-2xs flex items-center gap-1 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Cancel</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <label className="text-[10px] font-bold text-slate-500 uppercase">From Depth (m)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={row.from}
                      onChange={(e) => handleCellChange(row.id, 'from', e.target.value)}
                      className="w-full bg-white border border-blue-300 rounded-lg p-1.5 font-mono text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-500 uppercase">To Depth (m)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={row.to}
                      onChange={(e) => handleCellChange(row.id, 'to', e.target.value)}
                      className="w-full bg-white border border-blue-300 rounded-lg p-1.5 font-mono text-xs font-bold"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase">Stratum Title</label>
                  <input
                    type="text"
                    value={row.stratumTitle}
                    onChange={(e) => handleCellChange(row.id, 'stratumTitle', e.target.value)}
                    placeholder="e.g. Silty SAND with Gravel"
                    className="w-full bg-white border border-blue-300 rounded-lg p-1.5 text-xs font-bold"
                  />
                </div>

                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase">Geotechnical Description</label>
                  <textarea
                    rows={2}
                    value={row.description}
                    onChange={(e) => handleCellChange(row.id, 'description', e.target.value)}
                    placeholder="Full strata description, consistency, color..."
                    className="w-full bg-white border border-blue-300 rounded-lg p-1.5 text-xs"
                  />
                </div>

                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase">Stratum Remarks</label>
                  <input
                    type="text"
                    value={row.remarks}
                    onChange={(e) => handleCellChange(row.id, 'remarks', e.target.value)}
                    placeholder="Appears in final reports"
                    className="w-full bg-white border border-blue-300 rounded-lg p-1.5 text-xs"
                  />
                </div>
              </div>
            );
          }

          // Static Display Card
          const thickness = (!isNaN(parseFloat(row.to)) && !isNaN(parseFloat(row.from)))
            ? (parseFloat(row.to) - parseFloat(row.from)).toFixed(2)
            : null;

          return (
            <div
              key={row.id}
              className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-1 rounded-xl bg-amber-50 text-amber-800 font-mono font-extrabold text-xs border border-amber-200 shadow-2xs">
                    {row.from !== '' ? row.from : '0.00'}m - {row.to !== '' ? row.to : '-'}m
                  </span>
                  {thickness && (
                    <span className="text-[10px] text-slate-500 font-mono font-semibold">
                      (Thickness: {thickness}m)
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setLayers((prev) =>
                        prev.map((r) => (r.id === row.id ? { ...r, isEditing: true } : r))
                      );
                    }}
                    className="p-1.5 text-blue-600 hover:bg-blue-100 rounded-lg transition cursor-pointer"
                    title="Edit Layer"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteRow(row.id)}
                    className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                    title="Delete Layer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div>
                <h4 className="font-extrabold text-slate-900 text-sm">
                  {row.stratumTitle || <span className="text-slate-400 italic">Untitled Stratum</span>}
                </h4>
                {row.description && (
                  <p className="text-xs text-slate-600 leading-relaxed mt-1">
                    {row.description}
                  </p>
                )}
              </div>

              {row.remarks && (
                <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500 italic">
                  Remarks: {row.remarks}
                </div>
              )}
            </div>
          );
        })}

        {layers.length === 0 && !isLoading && (
          <div className="bg-white rounded-2xl p-6 text-center text-slate-400 border border-slate-200 text-xs">
            No strata layers recorded for {boreholeNo}. Click "+ Add Row" above to add soil and rock layers.
          </div>
        )}
      </div>

      <ConfirmDialog
        isOpen={clearConfirmOpen}
        onClose={() => setClearConfirmOpen(false)}
        onConfirm={confirmClearAll}
        title="Clear All Strata Layers"
        message={`Are you sure you want to clear all strata layers for ${boreholeNo}? This cannot be undone.`}
        confirmText="Clear All"
      />
    </div>
  );
};

export default SoilStratificationTable;
