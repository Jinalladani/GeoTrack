import React, { useRef } from 'react';
import { CheckCircle2, AlertTriangle, AlertCircle, Info, X, UploadCloud, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const ToastContainer = () => {
  const { toasts, removeToast } = useApp();

  if (!toasts || toasts.length === 0) return null;

  const icons = {
    success: <CheckCircle2 className="w-5 h-5 text-blue-500 shrink-0" />,
    warning: <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0" />,
    error: <AlertCircle className="w-5 h-5 text-red-500 shrink-0" />,
    info: <Info className="w-5 h-5 text-blue-600 shrink-0" />
  };

  const borders = {
    success: 'border-blue-200 bg-white shadow-lg',
    warning: 'border-amber-200 bg-white shadow-lg',
    error: 'border-red-200 bg-white shadow-lg',
    info: 'border-blue-200 bg-white shadow-lg'
  };

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`pointer-events-auto flex items-start gap-3 p-3.5 rounded-lg border text-sm text-slate-800 animate-slide-in-right ${borders[toast.type] || borders.info}`}
        >
          {icons[toast.type] || icons.info}
          <div className="flex-1 text-xs font-medium leading-tight pt-0.5">{toast.message}</div>
          <button
            type="button"
            onClick={() => removeToast(toast.id)}
            className="text-slate-400 hover:text-slate-600 p-0.5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
};

export const ImageUploader = ({
  label = 'Upload Photos',
  files = [],
  onChange,
  maxFiles = 6,
  category = 'Drilling',
  required = false
}) => {
  const fileInputRef = useRef(null);

  const handleFileChange = (e) => {
    const selectedFiles = Array.from(e.target.files || []);
    if (!selectedFiles.length) return;

    selectedFiles.forEach((file) => {
      if (files.length >= maxFiles) return;
      const reader = new FileReader();
      reader.onload = () => {
        const newImage = {
          id: `img-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
          name: file.name,
          url: reader.result,
          file: file,
          category: category,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        };
        if (onChange) {
          onChange([...files, newImage]);
        }
      };
      reader.readAsDataURL(file);
    });

    e.target.value = '';
  };

  const handleDrop = (e) => {
    e.preventDefault();
    const droppedFiles = Array.from(e.dataTransfer.files || []).filter(f => f.type.startsWith('image/'));
    if (!droppedFiles.length) return;

    droppedFiles.forEach((file) => {
      if (files.length >= maxFiles) return;
      const reader = new FileReader();
      reader.onload = () => {
        const newImage = {
          id: `img-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
          name: file.name,
          url: reader.result,
          file: file,
          category: category,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        };
        if (onChange) {
          onChange([...files, newImage]);
        }
      };
      reader.readAsDataURL(file);
    });
  };

  const handleRemove = (id) => {
    if (onChange) {
      onChange(files.filter((f) => f.id !== id));
    }
  };

  return (
    <div className="flex flex-col gap-2">
      {label && (
        <label className="text-xs font-semibold text-slate-700 flex items-center justify-between">
          <span>
            {label} {required && <span className="text-red-500 font-bold">*</span>}
          </span>
          <span className="text-[11px] font-normal text-slate-400">
            {files.length}/{maxFiles} attached
          </span>
        </label>
      )}

      {/* Hidden File Input */}
      <input
        type="file"
        ref={fileInputRef}
        accept="image/*"
        multiple
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Upload Dropzone */}
      <div
        onClick={() => fileInputRef.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
        className="border-2 border-dashed border-slate-300 hover:border-blue-400 hover:bg-blue-50/30 rounded-lg p-5 flex flex-col items-center justify-center text-center cursor-pointer transition group"
      >
        <div className="w-10 h-10 rounded-full bg-slate-100 group-hover:bg-blue-100 text-slate-500 group-hover:text-blue-600 flex items-center justify-center mb-2 transition">
          <UploadCloud className="w-5 h-5" />
        </div>
        <p className="text-xs font-semibold text-slate-800">
          Click to upload or capture photo
        </p>
        <p className="text-[11px] text-slate-400 mt-0.5">
          JPG, PNG, WebP up to 10MB (GPS tag auto-embedded)
        </p>
      </div>

      {/* Preview Thumbnails */}
      {files.length > 0 && (
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 mt-2">
          {files.map((file) => (
            <div
              key={file.id}
              className="relative group rounded-md overflow-hidden border border-slate-200 aspect-square bg-slate-100"
            >
              <img
                src={file.url}
                alt={file.name || 'Upload preview'}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-slate-900/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRemove(file.id);
                  }}
                  className="p-1 rounded bg-red-600 text-white hover:bg-red-700 transition"
                  title="Delete image"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="absolute bottom-0 inset-x-0 bg-slate-900/75 px-1 py-0.5 text-[9px] text-white truncate text-center">
                {file.category || category}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
