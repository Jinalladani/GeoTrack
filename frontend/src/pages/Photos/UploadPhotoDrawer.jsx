import React, { useState } from 'react';
import { Drawer } from '../../components/ui/Drawer';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { ImageUploader } from '../../components/ui/ImageUploader';
import { useApp } from '../../context/AppContext';

export const UploadPhotoDrawer = ({ isOpen, onClose }) => {
  const { uploadPhoto, boreholes } = useApp();

  const [formData, setFormData] = useState({
    title: '',
    category: 'Drilling',
    bhNo: '',
    caption: '',
    files: []
  });

  const [errors, setErrors] = useState({});

  React.useEffect(() => {
    if (isOpen) {
      setFormData({
        title: '',
        category: 'Drilling',
        bhNo: '',
        caption: '',
        files: []
      });
      setErrors({});
    }
  }, [isOpen]);

  const validate = () => {
    const errs = {};
    if (!formData.title.trim()) errs.title = 'Photo title is required';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    const fileObj = formData.files[0];
    if (!fileObj || !fileObj.url) {
      setErrors((prev) => ({ ...prev, title: 'Please select a photo file to upload' }));
      return;
    }

    const matchedBh = (boreholes || []).find((b) => (b.borehole_no || b.bhNo) === formData.bhNo);

    await uploadPhoto({
      title: formData.title,
      description: formData.caption || formData.title,
      caption: formData.caption,
      category: formData.category,
      borehole_id: matchedBh?.id || null,
      bhNo: formData.bhNo,
      file_name: fileObj.name || `${formData.title.replace(/\s+/g, '_')}.jpg`,
      file_url: fileObj.url,
      thumbnail_url: fileObj.url,
      url: fileObj.url
    });

    onClose();
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="Upload Site Photo"
      subtitle="Attach site evidence to borehole audit gallery"
      width="w-full max-w-[480px]"
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" size="sm" onClick={handleSubmit}>
            Upload to Gallery
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Photo Title / Description"
          required
          placeholder="e.g. Core Box #01 with Basalt Core Sticks"
          value={formData.title}
          onChange={(e) => setFormData({ ...formData, title: e.target.value })}
          error={errors.title}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Select
            label="Category"
            value={formData.category}
            onChange={(e) => setFormData({ ...formData, category: e.target.value })}
            options={[
              'Rig Setup',
              'Drilling',
              'SPT',
              'UDS',
              'Core Box',
              'Sample',
              'Location',
              'Documents'
            ]}
          />

          <Select
            label="Borehole No."
            value={formData.bhNo}
            onChange={(e) => setFormData({ ...formData, bhNo: e.target.value })}
            options={boreholes.slice(0, 15).map((b) => ({ value: b.bhNo, label: b.bhNo }))}
          />
        </div>

        <ImageUploader
          label="Select Image Files"
          files={formData.files}
          onChange={(newFiles) => setFormData({ ...formData, files: newFiles })}
          category={formData.category}
        />

        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold text-slate-700">Caption / Quality Notes</label>
          <textarea
            rows={2}
            value={formData.caption}
            onChange={(e) => setFormData({ ...formData, caption: e.target.value })}
            placeholder="Enter equipment details, hammer drop check, wax seal observation..."
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </form>
    </Drawer>
  );
};
