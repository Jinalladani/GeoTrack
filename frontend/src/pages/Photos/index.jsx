import React, { useState, useMemo } from 'react';
import {
  Layers,
  Camera,
  FileText,
  X,
  Download,
  Trash2,
  Image as ImageIcon,
  Folder
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { EmptyState } from '../../components/ui/EmptyState';
import { QuickTakePhotoModal, QuickAddDocModal } from '../../components/modals/SiteManagerQuickModals';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import {
  ListPageHero,
  ListFilterBar,
  ListPaginationFooter,
  LIST_CARD_CLASS,
  LIST_CODE_PILL_CLASS
} from '../../components/ui/ListPageShell';
import AuthImage from '../../components/ui/AuthImage';
import { downloadAuthFile } from '../../api/apiClient';

export const PhotosPage = () => {
  const { photos = [], documents = [], boreholes = [], deletePhoto, deleteDocument, addToast } = useApp();

  const [activeTab, setActiveTab] = useState('all');
  const [activeCategory, setActiveCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [bhFilter, setBhFilter] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);

  const [uploadPhotoOpen, setUploadPhotoOpen] = useState(false);
  const [uploadDocOpen, setUploadDocOpen] = useState(false);
  const [previewItem, setPreviewItem] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const photoCategories = ['All', 'Rig Setup', 'Drilling', 'SPT', 'UDS', 'Core Box', 'Soil Sample', 'Strata Inspection', 'Safety', 'Location'];
  const docCategories = ['All', 'Field Log Sheet', 'Calibration Certificate', 'Client Handover Slip', 'Daily Report Scan', 'Safety Permit', 'Technical Document'];

  const allMediaItems = useMemo(() => {
    const mappedPhotos = photos.map((p) => ({
      id: p.id,
      title: p.title || p.description || p.file_name || 'Site Photograph',
      type: 'photo',
      category: p.category || 'Drilling',
      bhNo: p.bhNo || p.borehole_no || p.bh_no || 'Site',
      date: p.date || (p.created_at ? p.created_at.slice(0, 10) : p.captured_at ? p.captured_at.slice(0, 10) : 'Today'),
      uploadedBy: p.uploaded_by_name || p.uploadedBy || p.uploaded_by || 'Site Team',
      caption: p.caption || p.description || '',
      rawUrl: p.url || p.file_url || p.thumbnail_url || '',
      fileName: p.file_name || 'site_photo.jpg',
      size: p.file_size ? `${(p.file_size / (1024 * 1024)).toFixed(2)} MB` : 'Photo'
    }));

    const mappedDocs = documents.map((d) => ({
      id: d.id,
      title: d.title || d.file_name || 'Site Document',
      type: 'document',
      category: d.category || d.document_type || d.doc_type || 'Field Log Sheet',
      bhNo: d.bhNo || d.borehole_no || d.bh_no || 'Project',
      date: d.created_at ? d.created_at.slice(0, 10) : 'Today',
      uploadedBy: d.uploaded_by_name || d.uploadedBy || 'Team Member',
      caption: d.description || d.file_name || '',
      rawUrl: d.file_url || '',
      fileName: d.file_name || 'document.pdf',
      size: d.file_size ? `${(d.file_size / (1024 * 1024)).toFixed(2)} MB` : 'File'
    }));

    return [...mappedPhotos, ...mappedDocs];
  }, [photos, documents]);

  const filteredItems = useMemo(() => {
    return allMediaItems.filter((item) => {
      if (activeTab === 'photos' && item.type !== 'photo') return false;
      if (activeTab === 'documents' && item.type !== 'document') return false;
      if (activeCategory !== 'All' && item.category !== activeCategory) return false;

      const q = searchQuery.toLowerCase();
      const matchSearch =
        item.title.toLowerCase().includes(q) ||
        item.bhNo.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.caption.toLowerCase().includes(q);

      if (!matchSearch) return false;
      if (bhFilter && item.bhNo !== bhFilter) return false;

      return true;
    });
  }, [allMediaItems, activeTab, activeCategory, searchQuery, bhFilter]);

  const totalPages = Math.ceil(filteredItems.length / pageSize) || 1;
  const paginatedItems = filteredItems.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const currentCategories = activeTab === 'documents' ? docCategories : photoCategories;

  const handleDownload = async (item) => {
    if (!item?.rawUrl || item.rawUrl === '#') {
      addToast('No downloadable file attached to this record.', 'warning');
      return;
    }
    try {
      await downloadAuthFile(item.rawUrl, item.fileName || 'download');
    } catch (err) {
      addToast(err.message || 'Download failed', 'error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.type === 'document') {
        await deleteDocument(deleteTarget.id);
      } else {
        await deletePhoto(deleteTarget.id);
      }
      if (previewItem?.id === deleteTarget.id) setPreviewItem(null);
      setDeleteTarget(null);
    } catch {
      // handled in AppContext
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="w-full space-y-4">
      <ListPageHero
        icon={ImageIcon}
        title="Photos & Documents"
        subtitle="Geotagged site photographs, core box logs, handover slips, and field certificates."
        stats={[
          { label: 'Total Records', value: allMediaItems.length, icon: Layers, tone: 'blue' },
          { label: 'Site Photos', value: photos.length, icon: Camera, tone: 'indigo' },
          { label: 'Documents', value: documents.length, icon: FileText, tone: 'amber' },
          { label: 'Filtered Results', value: filteredItems.length, icon: Folder, tone: 'green' }
        ]}
      />

      {/* Tabs strip matching Laboratory tabs */}
      <div className="inline-flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 shadow-2xs">
        {[
          { id: 'all', label: `All Media (${allMediaItems.length})`, icon: Layers },
          { id: 'photos', label: `Site Photos (${photos.length})`, icon: Camera },
          { id: 'documents', label: `Documents (${documents.length})`, icon: FileText }
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setActiveTab(tab.id);
              setActiveCategory('All');
              setCurrentPage(1);
            }}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition inline-flex items-center gap-1.5 cursor-pointer ${
              activeTab === tab.id ? 'bg-blue-600 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <tab.icon className="w-3.5 h-3.5" />
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      <ListFilterBar
        searchValue={searchQuery}
        onSearchChange={(val) => {
          setSearchQuery(val);
          setCurrentPage(1);
        }}
        searchPlaceholder="Search by title, borehole, caption..."
        filters={[
          {
            key: 'category',
            icon: Layers,
            value: activeCategory,
            onChange: (val) => {
              setActiveCategory(val);
              setCurrentPage(1);
            },
            options: currentCategories.map((c) => ({ value: c, label: c === 'All' ? 'Category: All' : c }))
          },
          {
            key: 'bh',
            icon: Folder,
            value: bhFilter,
            onChange: (val) => {
              setBhFilter(val);
              setCurrentPage(1);
            },
            options: [
              { value: '', label: 'Borehole: All' },
              ...boreholes.map((b) => {
                const no = b.borehole_no || b.bhNo || 'BH';
                return { value: no, label: no };
              })
            ]
          }
        ]}
        actions={
          <>
            <button
              type="button"
              onClick={() => setUploadDocOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-semibold text-xs transition cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-slate-500" />
              <span>Add Document</span>
            </button>
            <button
              type="button"
              onClick={() => setUploadPhotoOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-xs transition cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              <span>Upload Photo</span>
            </button>
          </>
        }
      />

      {paginatedItems.length === 0 ? (
        <EmptyState
          icon={Camera}
          title="No records found"
          description="Try adjusting your category filter or upload new evidence files."
          actionLabel="+ Upload Photo"
          onAction={() => setUploadPhotoOpen(true)}
        />
      ) : (
        <div className={LIST_CARD_CLASS}>
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {paginatedItems.map((item) => {
              const isPhoto = item.type === 'photo';

              return (
                <div
                  key={`${item.type}-${item.id}`}
                  onClick={() => setPreviewItem(item)}
                  className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs hover:shadow-md hover:border-blue-300 transition cursor-pointer flex flex-col group"
                >
                  {isPhoto ? (
                    <div className="relative aspect-video bg-slate-100 overflow-hidden">
                      <AuthImage
                        src={item.rawUrl}
                        alt={item.title}
                        className="w-full h-full object-cover group-hover:scale-103 transition duration-300"
                        fallback={
                          <div className="w-full h-full flex items-center justify-center text-slate-400 text-xs">
                            Preview unavailable
                          </div>
                        }
                      />
                      <div className="absolute top-2.5 left-2.5">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-900/80 text-white backdrop-blur-xs">
                          {item.category}
                        </span>
                      </div>
                      <div className="absolute bottom-2.5 right-2.5">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-600 text-white shadow-xs">
                          {item.bhNo}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="p-6 bg-gradient-to-br from-blue-50/70 to-slate-50 border-b border-slate-100 flex items-center justify-between">
                      <div className="w-12 h-12 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-xs">
                        <FileText className="w-6 h-6" />
                      </div>
                      <span className={LIST_CODE_PILL_CLASS}>DOC • {item.size}</span>
                    </div>
                  )}

                  <div className="p-4 flex-1 flex flex-col justify-between space-y-2.5 text-xs">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">
                          {item.category}
                        </span>
                        <span className="text-slate-400 text-[11px]">{item.date}</span>
                      </div>

                      <h3 className="font-bold text-slate-900 text-sm line-clamp-1 group-hover:text-blue-600 transition">
                        {item.title}
                      </h3>
                      <p className="text-slate-500 text-xs line-clamp-2 mt-1 leading-relaxed">
                        {item.caption}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
                      <span>By {item.uploadedBy}</span>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-700">{item.bhNo}</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteTarget(item);
                          }}
                          className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <ListPaginationFooter
            currentPage={currentPage}
            totalPages={totalPages}
            pageSize={pageSize}
            onPageSizeChange={(n) => {
              setPageSize(n);
              setCurrentPage(1);
            }}
            totalItems={filteredItems.length}
            itemLabel="media files"
            onPageChange={setCurrentPage}
          />
        </div>
      )}

      {previewItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs">
          <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden border border-slate-200 animate-fade-in">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900 text-sm">{previewItem.title}</h3>
                <p className="text-xs text-slate-400">{previewItem.bhNo} • {previewItem.date}</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              {previewItem.type === 'photo' ? (
                <AuthImage
                  src={previewItem.rawUrl}
                  alt={previewItem.title}
                  className="w-full max-h-[400px] object-contain rounded-xl bg-slate-100"
                />
              ) : (
                <div className="p-10 text-center bg-slate-50 rounded-xl space-y-3">
                  <FileText className="w-12 h-12 text-blue-600 mx-auto" />
                  <p className="font-bold text-sm text-slate-900">{previewItem.title}</p>
                  <p className="text-xs text-slate-500">{previewItem.fileName}</p>
                </div>
              )}
              <p className="text-xs text-slate-700 leading-relaxed">{previewItem.caption}</p>
            </div>

            <div className="p-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setDeleteTarget(previewItem)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-rose-600 hover:bg-rose-50 font-semibold text-xs rounded-xl cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
              <div className="flex items-center gap-2">
                {previewItem.rawUrl && previewItem.rawUrl !== '#' && (
                  <button
                    type="button"
                    onClick={() => handleDownload(previewItem)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <QuickTakePhotoModal isOpen={uploadPhotoOpen} onClose={() => setUploadPhotoOpen(false)} />
      <QuickAddDocModal isOpen={uploadDocOpen} onClose={() => setUploadDocOpen(false)} />

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title={deleteTarget?.type === 'document' ? 'Delete Document' : 'Delete Site Photo'}
        message={`Permanently delete "${deleteTarget?.title || 'this item'}"?`}
        loading={deleting}
      />
    </div>
  );
};

export default PhotosPage;
