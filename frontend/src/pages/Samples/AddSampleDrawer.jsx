import React, { useState } from 'react';
import { Drawer } from '../../components/ui/Drawer';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { useApp } from '../../context/AppContext';

export const AddSampleDrawer = ({
  isOpen,
  onClose,
  defaultType = 'SPT',
  defaultBoreholeId = '',
  defaultProjectId = '',
  isBoreholeLocked = false
}) => {
  const { boreholes, currentProjectId, addSample, addToast } = useApp();

  const [sampleType, setSampleType] = useState(defaultType || 'SPT');
  const [bhId, setBhId] = useState(defaultBoreholeId || '');
  const [depthFrom, setDepthFrom] = useState('');
  const [depthTo, setDepthTo] = useState('');
  const [sampleId, setSampleId] = useState('');
  const [nValue, setNValue] = useState('');
  const [soilType, setSoilType] = useState('');
  const [recovery, setRecovery] = useState('');
  const [remarks, setRemarks] = useState('');

  React.useEffect(() => {
    if (isOpen) {
      setSampleType(defaultType || 'SPT');
      setBhId(defaultBoreholeId || '');
      setDepthFrom('');
      setDepthTo('');
      setSampleId('');
      setNValue('');
      setSoilType('');
      setRecovery('');
      setRemarks('');
    }
  }, [isOpen, defaultType, defaultBoreholeId]);

  const handleSubmit = async (e) => {
    e?.preventDefault();
    const selectedBh = (boreholes || []).find((b) => b.id === bhId);
    const targetProjId = defaultProjectId || selectedBh?.project_id || currentProjectId;

    if (!bhId && !defaultBoreholeId) {
      addToast('Please select a borehole.', 'error');
      return;
    }

    try {
      if (addSample) {
        await addSample({
          sample_code: sampleId || `SMP-${Date.now().toString().slice(-4)}`,
          project_id: targetProjId,
          borehole_id: bhId || defaultBoreholeId,
          sample_type: sampleType,
          depth_from: parseFloat(depthFrom) || 0,
          depth_to: parseFloat(depthTo) || parseFloat(depthFrom) || 0,
          remarks: remarks || soilType || (nValue ? `N = ${nValue}` : '')
        });
      } else {
        addToast(`Sample ${sampleId || 'New'} (${sampleType}) logged successfully!`, 'success');
      }
      onClose();
    } catch (err) {
      addToast('Failed to log sample: ' + (err.message || 'Unknown error'), 'error');
    }
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="Add Geotechnical Sample"
      subtitle="Register field SPT test or soil/rock core sample"
      width="w-full max-w-[480px]"
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" size="sm" onClick={handleSubmit}>
            Save Sample
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Select
          label="Sample / Test Type"
          value={sampleType}
          onChange={(e) => setSampleType(e.target.value)}
          options={[
            { value: 'SPT', label: 'SPT (Standard Penetration Test)' },
            { value: 'UDS', label: 'UDS (Undisturbed Soil Sample)' },
            { value: 'Core', label: 'Rock Core Run' },
            { value: 'Water', label: 'Groundwater Sample' },
            { value: 'Soil', label: 'Disturbed Soil Jar' }
          ]}
        />

        {!isBoreholeLocked && (
          <Select
            label="Borehole"
            value={bhId}
            onChange={(e) => setBhId(e.target.value)}
            options={boreholes.map((b) => ({ value: b.id, label: `${b.bhNo || b.borehole_no} (Ch ${b.chainage || b.chainage_text || '-'})` }))}
          />
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="From Depth (m) *"
            type="number"
            step="0.01"
            value={depthFrom}
            onChange={(e) => setDepthFrom(e.target.value)}
            required
          />

          <Input
            label="To Depth (m)"
            type="number"
            step="0.01"
            value={depthTo}
            onChange={(e) => setDepthTo(e.target.value)}
          />
        </div>

        <Input
          label="Sample ID / Code"
          value={sampleId}
          onChange={(e) => setSampleId(e.target.value)}
          placeholder="e.g. S-BH-01, UDS-02..."
        />

        {sampleType === 'SPT' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Observed N-Value"
              type="number"
              value={nValue}
              onChange={(e) => setNValue(e.target.value)}
            />
            <Input
              label="Soil Stratum"
              value={soilType}
              onChange={(e) => setSoilType(e.target.value)}
            />
          </div>
        )}

        {sampleType === 'UDS' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Recovery (%)"
              type="number"
              value={recovery}
              onChange={(e) => setRecovery(e.target.value)}
            />
            <Input
              label="Soil Type"
              value={soilType}
              onChange={(e) => setSoilType(e.target.value)}
            />
          </div>
        )}
      </form>
    </Drawer>
  );
};
