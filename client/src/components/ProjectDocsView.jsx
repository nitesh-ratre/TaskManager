import { useEffect, useMemo, useRef, useState } from 'react';
import { PlateDocEditor } from './PlateDocEditor.jsx';
import { DocPreviewModal } from './DocPreviewModal.jsx';

const MAX_UPLOAD_BYTES = 2.5 * 1024 * 1024; // 2.5 MB per file for smooth workspace sync

const LINK_SERVICES = [
  { id: 'Google Docs', label: 'Google Docs', icon: 'description' },
  { id: 'Figma', label: 'Figma', icon: 'design_services' },
  { id: 'Spreadsheet', label: 'Spreadsheet', icon: 'table_chart' },
  { id: 'GitHub', label: 'GitHub', icon: 'code' },
  { id: 'Web Link', label: 'Web Link', icon: 'public' },
];

const FOLDER_COLORS = [
  { value: '#059669', label: 'Emerald' },
  { value: '#d97706', label: 'Amber' },
  { value: '#2563eb', label: 'Cobalt' },
  { value: '#475569', label: 'Slate' },
];

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatShortDate(isoString) {
  if (!isoString) return 'Just now';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return 'Just now';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function stripHtml(html) {
  if (!html || typeof html !== 'string') return '';
  return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

function getFileVisual(item) {
  if (item.kind === 'doc') {
    return { icon: 'description', tone: 'doc', badge: 'Doc' };
  }
  if (item.kind === 'link') {
    const svc = LINK_SERVICES.find((s) => s.id === item.service);
    return { icon: svc?.icon || 'link', tone: 'link', badge: item.service || 'Link' };
  }
  const mime = String(item.mimeType || '').toLowerCase();
  const ext = String(item.fileName || item.title || '')
    .split('.')
    .pop()
    ?.toUpperCase();
  if (mime.startsWith('image/')) {
    return { icon: 'image', tone: 'image', badge: ext || 'IMG' };
  }
  if (mime.includes('pdf') || ext === 'PDF') {
    return { icon: 'picture_as_pdf', tone: 'pdf', badge: 'PDF' };
  }
  if (mime.includes('sheet') || mime.includes('csv') || ['CSV', 'XLS', 'XLSX'].includes(ext)) {
    return { icon: 'table_chart', tone: 'sheet', badge: ext || 'SHEET' };
  }
  if (mime.includes('word') || ['DOC', 'DOCX'].includes(ext)) {
    return { icon: 'description', tone: 'doc', badge: ext || 'DOCX' };
  }
  if (mime.startsWith('text/') || ['MD', 'TXT', 'JSON'].includes(ext)) {
    return { icon: 'article', tone: 'doc', badge: ext || 'TXT' };
  }
  return { icon: 'attach_file', tone: 'file', badge: ext && ext.length <= 5 ? ext : 'FILE' };
}

function isTextDataUrl(mimeType, fileName) {
  const mime = String(mimeType || '').toLowerCase();
  const lower = String(fileName || '').toLowerCase();
  return (
    mime.startsWith('text/') ||
    mime === 'application/json' ||
    lower.endsWith('.md') ||
    lower.endsWith('.txt') ||
    lower.endsWith('.csv') ||
    lower.endsWith('.json')
  );
}

function decodeTextPreview(dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string') return '';
  try {
    const idx = dataUrl.indexOf(',');
    if (idx === -1) return '';
    const meta = dataUrl.slice(0, idx);
    const body = dataUrl.slice(idx + 1);
    if (meta.includes(';base64')) {
      return decodeURIComponent(escape(window.atob(body))).slice(0, 6000);
    }
    return decodeURIComponent(body).slice(0, 6000);
  } catch {
    return '';
  }
}

export function ProjectDocsView({
  project,
  currentUser,
  onAddDocItem,
  onUpdateDocItem,
  onDeleteDocItem,
  onCreateFolder,
  onDeleteFolder,
  onNotify,
  onReorderDocItems,
  onOpenDoc,
  onWriteDoc,
}) {
  const folders = Array.isArray(project.folders) ? project.folders : [];
  const docs = Array.isArray(project.docs) ? project.docs : [];

  const [currentFolderId, setCurrentFolderId] = useState(null); // null = root
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'list'
  const [kindFilter, setKindFilter] = useState('all'); // 'all' | 'doc' | 'file' | 'link'
  const [searchQuery, setSearchQuery] = useState('');
  const [newMenuOpen, setNewMenuOpen] = useState(false);
  const [isDragOverUpload, setIsDragOverUpload] = useState(false);

  // Pick-and-Drop Drag & Drop Reordering State
  const [draggedItemId, setDraggedItemId] = useState(null);
  const [dragOverTargetId, setDragOverTargetId] = useState(null);
  const [dropPosition, setDropPosition] = useState(null); // 'before' | 'after'
  const [sortBy, setSortBy] = useState('custom'); // 'custom' | 'newest' | 'alphabetical'
  const [dragOverFolderId, setDragOverFolderId] = useState(null);
  const [dragOverRootZone, setDragOverRootZone] = useState(false);

  // Modals
  const [docModalOpen, setDocModalOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState(null);
  const [docForm, setDocForm] = useState({ title: '', content: '', folderId: '' });

  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [folderForm, setFolderForm] = useState({ name: '', description: '', color: '#2563eb' });

  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkForm, setLinkForm] = useState({
    title: '',
    url: '',
    service: 'Google Docs',
    note: '',
    folderId: '',
  });

  const [previewItem, setPreviewItem] = useState(null);
  const [itemToDelete, setItemToDelete] = useState(null); // { type: 'doc' | 'folder', item }

  const fileInputRef = useRef(null);
  const authorName = currentUser?.name || 'Nitesh Ratre';

  // Reset folder context when switching project
  useEffect(() => {
    setCurrentFolderId(null);
    setSearchQuery('');
    setKindFilter('all');
    setPreviewItem(null);
  }, [project.id]);

  // Close menus & modals on Escape
  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === 'Escape') {
        setNewMenuOpen(false);
        setDocModalOpen(false);
        setFolderModalOpen(false);
        setLinkModalOpen(false);
        setPreviewItem(null);
        setItemToDelete(null);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!newMenuOpen) return;
    function handleOutside() {
      setNewMenuOpen(false);
    }
    document.addEventListener('click', handleOutside);
    return () => document.removeEventListener('click', handleOutside);
  }, [newMenuOpen]);

  const activeFolder = useMemo(
    () => folders.find((f) => f.id === currentFolderId) || null,
    [folders, currentFolderId]
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();

  // Visible folders (only at root unless searching)
  const visibleFolders = useMemo(() => {
    if (currentFolderId) return [];
    if (kindFilter !== 'all') return [];
    if (!normalizedQuery) return folders;
    return folders.filter(
      (f) =>
        String(f.name || '').toLowerCase().includes(normalizedQuery) ||
        String(f.description || '').toLowerCase().includes(normalizedQuery)
    );
  }, [folders, currentFolderId, kindFilter, normalizedQuery]);

  // Visible docs/files/links
  const visibleItems = useMemo(() => {
    const filtered = docs.filter((item) => {
      if (!normalizedQuery) {
        if ((item.folderId || null) !== currentFolderId) return false;
      } else if (currentFolderId && item.folderId !== currentFolderId) {
        return false;
      }
      if (kindFilter !== 'all' && (item.kind || 'doc') !== kindFilter) return false;
      if (normalizedQuery) {
        const hay = `${item.title || ''} ${item.content || ''} ${item.fileName || ''} ${item.note || ''} ${item.service || ''}`.toLowerCase();
        if (!hay.includes(normalizedQuery)) return false;
      }
      return true;
    });

    if (sortBy === 'newest') {
      return [...filtered].sort((a, b) =>
        String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || ''))
      );
    }
    if (sortBy === 'alphabetical') {
      return [...filtered].sort((a, b) =>
        String(a.title || '').localeCompare(String(b.title || ''))
      );
    }
    // 'custom': Keep explicit array order from docs!
    return filtered;
  }, [docs, currentFolderId, kindFilter, normalizedQuery, sortBy]);

  // Pick-and-Drop Drag & Drop Handlers
  function handleDragStart(e, itemId) {
    e.stopPropagation();
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', itemId);
    setDraggedItemId(itemId);
  }

  function handleDragOverCard(e, targetId) {
    if (!draggedItemId || draggedItemId === targetId) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const isBefore = viewMode === 'grid'
      ? e.clientX < rect.left + rect.width / 2
      : e.clientY < rect.top + rect.height / 2;
    const pos = isBefore ? 'before' : 'after';
    if (dragOverTargetId !== targetId || dropPosition !== pos) {
      setDragOverTargetId(targetId);
      setDropPosition(pos);
    }
  }

  function handleDragLeaveCard(e) {
    e.stopPropagation();
    if (!e.currentTarget.contains(e.relatedTarget)) {
      setDragOverTargetId(null);
      setDropPosition(null);
    }
  }

  function handleDropCard(e, targetId) {
    e.preventDefault();
    e.stopPropagation();
    if (!draggedItemId || draggedItemId === targetId) {
      handleDragEnd();
      return;
    }

    const currentList = [...docs];
    const fromIdx = currentList.findIndex((d) => d.id === draggedItemId);
    if (fromIdx === -1) {
      handleDragEnd();
      return;
    }

    const [moved] = currentList.splice(fromIdx, 1);
    let toIdx = currentList.findIndex((d) => d.id === targetId);
    if (toIdx === -1) {
      currentList.push(moved);
    } else {
      if (dropPosition === 'after') {
        toIdx += 1;
      }
      currentList.splice(toIdx, 0, moved);
    }

    setSortBy('custom');
    onReorderDocItems?.(project.id, currentList);
    onNotify?.(`Moved "${moved.title || 'Document'}"`);
    handleDragEnd();
  }

  function handleDragEnd() {
    setDraggedItemId(null);
    setDragOverTargetId(null);
    setDropPosition(null);
    setDragOverFolderId(null);
    setDragOverRootZone(false);
  }

  function handleDragOverFolder(e, folderId) {
    if (!draggedItemId) return;
    e.preventDefault();
    e.stopPropagation();
    if (dragOverFolderId !== folderId) {
      setDragOverFolderId(folderId);
      setDragOverTargetId(null);
      setDropPosition(null);
    }
  }

  function handleDragLeaveFolder(e, folderId) {
    e.stopPropagation();
    if (!e.currentTarget.contains(e.relatedTarget)) {
      setDragOverFolderId(null);
    }
  }

  function handleDropOnFolder(e, folderId) {
    e.preventDefault();
    e.stopPropagation();
    if (!draggedItemId) {
      handleDragEnd();
      return;
    }
    const draggedItem = docs.find((d) => d.id === draggedItemId);
    const targetFolder = folders.find((f) => f.id === folderId);
    onUpdateDocItem?.(project.id, draggedItemId, { folderId });
    onNotify?.(`Moved "${draggedItem?.title || 'Document'}" into "${targetFolder?.name || 'Folder'}"`);
    handleDragEnd();
  }

  function handleDragOverRoot(e) {
    if (!draggedItemId) return;
    e.preventDefault();
    e.stopPropagation();
    if (!dragOverRootZone) {
      setDragOverRootZone(true);
      setDragOverTargetId(null);
      setDropPosition(null);
      setDragOverFolderId(null);
    }
  }

  function handleDragLeaveRoot(e) {
    e.stopPropagation();
    if (!e.currentTarget.contains(e.relatedTarget)) {
      setDragOverRootZone(false);
    }
  }

  function handleDropOutToRoot(e) {
    e.preventDefault();
    e.stopPropagation();
    if (!draggedItemId) {
      handleDragEnd();
      return;
    }
    const draggedItem = docs.find((d) => d.id === draggedItemId);
    onUpdateDocItem?.(project.id, draggedItemId, { folderId: null });
    onNotify?.(`Moved "${draggedItem?.title || 'Document'}" out to Docs & Files (Root)`);
    handleDragEnd();
  }

  const counts = useMemo(() => {
    const scopeDocs = currentFolderId
      ? docs.filter((d) => d.folderId === currentFolderId)
      : docs;
    return {
      all: scopeDocs.length + (currentFolderId ? 0 : folders.length),
      doc: scopeDocs.filter((d) => (d.kind || 'doc') === 'doc').length,
      file: scopeDocs.filter((d) => d.kind === 'file').length,
      link: scopeDocs.filter((d) => d.kind === 'link').length,
    };
  }, [docs, folders, currentFolderId]);

  function openNewDocModal() {
    setNewMenuOpen(false);
    if (onWriteDoc) {
      onWriteDoc();
    } else {
      setEditingDoc(null);
      setDocForm({ title: '', content: '', folderId: currentFolderId || '' });
      setDocModalOpen(true);
    }
  }

  function handleOpenItem(item) {
    if (onOpenDoc) {
      onOpenDoc(item.id);
    } else if (item.kind === 'link' && item.url) {
      window.open(item.url, '_blank', 'noopener,noreferrer');
    } else {
      setPreviewItem(item);
    }
  }

  function openEditDocModal(item) {
    setEditingDoc(item);
    setDocForm({
      title: item.title || '',
      content: item.content || '',
      folderId: item.folderId || '',
    });
    setPreviewItem(null);
    setDocModalOpen(true);
  }

  function handleSaveDoc(e) {
    e.preventDefault();
    const title = docForm.title.trim();
    if (!title) return;
    const nowIso = new Date().toISOString();
    if (editingDoc) {
      onUpdateDocItem?.(project.id, editingDoc.id, {
        title,
        content: docForm.content,
        folderId: docForm.folderId || null,
        updatedAt: nowIso,
        updatedLabel: `Edited ${formatShortDate(nowIso)}`,
      });
    } else {
      onAddDocItem?.(project.id, {
        kind: 'doc',
        title,
        content: docForm.content,
        folderId: docForm.folderId || null,
        author: authorName,
        createdAt: nowIso,
        updatedAt: nowIso,
        updatedLabel: formatShortDate(nowIso),
      });
    }
    setDocModalOpen(false);
  }

  function handleCreateFolderSubmit(e) {
    e.preventDefault();
    const name = folderForm.name.trim();
    if (!name) return;
    onCreateFolder?.(project.id, {
      name,
      description: folderForm.description.trim(),
      color: folderForm.color,
      createdBy: authorName,
    });
    setFolderForm({ name: '', description: '', color: '#2563eb' });
    setFolderModalOpen(false);
  }

  function handleCreateLinkSubmit(e) {
    e.preventDefault();
    const title = linkForm.title.trim();
    let url = linkForm.url.trim();
    if (!title || !url) return;
    if (!/^https?:\/\//i.test(url)) {
      url = `https://${url}`;
    }
    const nowIso = new Date().toISOString();
    onAddDocItem?.(project.id, {
      kind: 'link',
      title,
      url,
      service: linkForm.service,
      note: linkForm.note.trim(),
      folderId: linkForm.folderId || null,
      author: authorName,
      createdAt: nowIso,
      updatedAt: nowIso,
      updatedLabel: formatShortDate(nowIso),
    });
    setLinkForm({ title: '', url: '', service: 'Google Docs', note: '', folderId: currentFolderId || '' });
    setLinkModalOpen(false);
  }

  function processUploadedFiles(fileList) {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    let skippedLarge = 0;
    files.forEach((file) => {
      if (file.size > MAX_UPLOAD_BYTES) {
        skippedLarge += 1;
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const nowIso = new Date().toISOString();
        const dataUrl = typeof reader.result === 'string' ? reader.result : '';
        onAddDocItem?.(project.id, {
          kind: 'file',
          title: file.name,
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          sizeBytes: file.size,
          sizeLabel: formatFileSize(file.size),
          dataUrl,
          folderId: currentFolderId || null,
          author: authorName,
          createdAt: nowIso,
          updatedAt: nowIso,
          updatedLabel: formatShortDate(nowIso),
        });
      };
      reader.readAsDataURL(file);
    });

    if (skippedLarge > 0) {
      onNotify?.(
        `${skippedLarge} file${skippedLarge > 1 ? 's' : ''} exceeded the 2.5 MB limit. Link large assets via "Link External Doc".`
      );
    }
  }

  function handleFileInputChange(e) {
    processUploadedFiles(e.target.files);
    e.target.value = '';
  }

  function handleDropUpload(e) {
    e.preventDefault();
    setIsDragOverUpload(false);
    if (e.dataTransfer?.files?.length) {
      processUploadedFiles(e.dataTransfer.files);
    }
  }

  function handleDownloadFile(item) {
    if (!item?.dataUrl) return;
    const link = document.createElement('a');
    link.href = item.dataUrl;
    link.download = item.fileName || item.title || 'download';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  function handleConfirmDelete() {
    if (!itemToDelete) return;
    if (itemToDelete.type === 'folder') {
      if (currentFolderId === itemToDelete.item.id) {
        setCurrentFolderId(null);
      }
      onDeleteFolder?.(project.id, itemToDelete.item.id);
    } else {
      if (previewItem?.id === itemToDelete.item.id) {
        setPreviewItem(null);
      }
      onDeleteDocItem?.(project.id, itemToDelete.item.id);
    }
    setItemToDelete(null);
  }

  function handleMoveItemToFolder(item, nextFolderId) {
    onUpdateDocItem?.(project.id, item.id, { folderId: nextFolderId || null });
    if (previewItem?.id === item.id) {
      setPreviewItem((curr) => (curr ? { ...curr, folderId: nextFolderId || null } : null));
    }
  }

  const isEmpty = visibleFolders.length === 0 && visibleItems.length === 0;

  return (
    <div
      className={`docs-paper-sheet ${isDragOverUpload ? 'is-drop-active' : ''}`}
      onDragOver={(e) => {
        if (e.dataTransfer?.types?.includes('Files')) {
          e.preventDefault();
          if (!isDragOverUpload) setIsDragOverUpload(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragOverUpload(false);
      }}
      onDrop={handleDropUpload}
    >
      {/* Hidden native file input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        style={{ display: 'none' }}
        onChange={handleFileInputChange}
      />

      {/* Drag & drop overlay */}
      {isDragOverUpload && (
        <div className="docs-drop-overlay" aria-live="polite">
          <div className="docs-drop-overlay-inner">
            <span className="material-symbols-outlined" style={{ fontSize: 34 }}>
              cloud_upload
            </span>
            <strong>
              Drop files to upload{activeFolder ? ` into "${activeFolder.name}"` : ''}
            </strong>
            <span>Images, PDFs, text, CSV, and docs up to 2.5 MB each</span>
          </div>
        </div>
      )}

      {/* Header */}
      <header className="docs-sheet-header">
        <div className="docs-sheet-title-col">
          <div className="docs-folder-crumb">
            <button
              type="button"
              className={`docs-folder-crumb-btn ${!activeFolder ? 'current' : ''} ${
                dragOverRootZone ? 'is-root-drop-target' : ''
              }`}
              onClick={() => setCurrentFolderId(null)}
              onDragOver={handleDragOverRoot}
              onDragLeave={handleDragLeaveRoot}
              onDrop={handleDropOutToRoot}
              title={activeFolder ? 'Drop here to move out of folder to Root' : ''}
            >
              Docs &amp; Files
            </button>
            {activeFolder && (
              <>
                <span className="proj-crumb-sep" aria-hidden="true">/</span>
                <span className="docs-folder-crumb-current">{activeFolder.name}</span>
              </>
            )}
          </div>
          <h1 className="docs-sheet-title serif">
            {activeFolder ? activeFolder.name : 'Docs & Files'}
          </h1>
          {activeFolder?.description && (
            <p className="docs-sheet-sub">{activeFolder.description}</p>
          )}
        </div>

        <div className="docs-header-actions">
          <div className="docs-search-wrap">
            <span className="material-symbols-outlined docs-search-icon" aria-hidden="true">
              search
            </span>
            <input
              type="search"
              className="docs-search-input"
              placeholder="Search docs & files..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search docs and files"
            />
          </div>

          <div className="sheet-view-switch" role="group" aria-label="Layout view">
            <button
              type="button"
              className={`sheet-view-btn ${viewMode === 'grid' ? 'active' : ''}`}
              onClick={() => setViewMode('grid')}
              title="Grid view"
            >
              Grid
            </button>
            <button
              type="button"
              className={`sheet-view-btn ${viewMode === 'list' ? 'active' : ''}`}
              onClick={() => setViewMode('list')}
              title="List view"
            >
              List
            </button>
          </div>

          {/* Basecamp-style "+ New" menu */}
          <div style={{ position: 'relative' }} onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              id="docsNewBtn"
              onClick={() => setNewMenuOpen((v) => !v)}
              aria-expanded={newMenuOpen}
            >
              <span className="material-symbols-outlined" style={{ fontSize: 17 }}>
                add
              </span>
              <span>New</span>
              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                expand_more
              </span>
            </button>

            {newMenuOpen && (
              <div className="dropdown-menu docs-new-menu" role="menu">
                <button
                  type="button"
                  role="menuitem"
                  className="dropdown-item"
                  onClick={openNewDocModal}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 18, color: 'var(--primary)' }}>
                    description
                  </span>
                  <div>
                    <div className="docs-menu-item-title">Start a new doc</div>
                    <div className="docs-menu-item-sub">Write notes, specs, or briefs</div>
                  </div>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  className="dropdown-item"
                  onClick={() => {
                    setNewMenuOpen(false);
                    fileInputRef.current?.click();
                  }}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 18, color: 'var(--secondary)' }}>
                    upload_file
                  </span>
                  <div>
                    <div className="docs-menu-item-title">Upload files</div>
                    <div className="docs-menu-item-sub">Images, PDFs, spreadsheets, text</div>
                  </div>
                </button>

                {!currentFolderId && (
                  <button
                    type="button"
                    role="menuitem"
                    className="dropdown-item"
                    onClick={() => {
                      setNewMenuOpen(false);
                      setFolderForm({ name: '', description: '', color: '#2563eb' });
                      setFolderModalOpen(true);
                    }}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: 18, color: '#1d4ed8' }}>
                      create_new_folder
                    </span>
                    <div>
                      <div className="docs-menu-item-title">Make a new folder</div>
                      <div className="docs-menu-item-sub">Group related docs &amp; assets</div>
                    </div>
                  </button>
                )}

                <button
                  type="button"
                  role="menuitem"
                  className="dropdown-item"
                  onClick={() => {
                    setNewMenuOpen(false);
                    setLinkForm({
                      title: '',
                      url: '',
                      service: 'Google Docs',
                      note: '',
                      folderId: currentFolderId || '',
                    });
                    setLinkModalOpen(true);
                  }}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 18, color: 'var(--on-surface-variant)' }}>
                    add_link
                  </span>
                  <div>
                    <div className="docs-menu-item-title">Link external doc</div>
                    <div className="docs-menu-item-sub">Google Docs, Figma, GitHub, URL</div>
                  </div>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Dropzone bar to move doc out of folder when inside a folder */}
      {activeFolder && (
        <div
          className={`docs-move-out-strip ${dragOverRootZone ? 'is-active' : ''} ${
            draggedItemId ? 'is-dragging-doc' : ''
          }`}
          onDragOver={handleDragOverRoot}
          onDragLeave={handleDragLeaveRoot}
          onDrop={handleDropOutToRoot}
        >
          <span className="material-symbols-outlined" style={{ fontSize: 20 }}>
            drive_file_move_rtl
          </span>
          <span>
            {dragOverRootZone
              ? 'Release to move document out to Docs & Files (Root)'
              : `Pick and drop any doc here to move it out of "${activeFolder.name}" to Root`}
          </span>
        </div>
      )}

      {/* Filter & Quick Action Strip */}
      <div className="docs-filter-strip">
        <div className="docs-filter-pills" role="tablist" aria-label="Filter by type">
          {[
            { id: 'all', label: 'All', count: counts.all },
            { id: 'doc', label: 'Docs', count: counts.doc },
            { id: 'file', label: 'Files', count: counts.file },
            { id: 'link', label: 'Links', count: counts.link },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={kindFilter === tab.id}
              className={`docs-filter-pill ${kindFilter === tab.id ? 'active' : ''}`}
              onClick={() => setKindFilter(tab.id)}
            >
              <span>{tab.label}</span>
              <span className="docs-filter-count">{tab.count}</span>
            </button>
          ))}
        </div>

        {/* Sort selector for custom pick-and-drop vs chronological */}
        <div className="docs-sort-pills" role="radiogroup" aria-label="Sort order">
          <button
            type="button"
            className={`docs-sort-pill ${sortBy === 'custom' ? 'active' : ''}`}
            onClick={() => setSortBy('custom')}
            title="Curated custom sequence — pick and drop to reorder"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 13 }}>drag_indicator</span>
            Custom
          </button>
          <button
            type="button"
            className={`docs-sort-pill ${sortBy === 'newest' ? 'active' : ''}`}
            onClick={() => setSortBy('newest')}
            title="Newest first"
          >
            Newest
          </button>
          <button
            type="button"
            className={`docs-sort-pill ${sortBy === 'alphabetical' ? 'active' : ''}`}
            onClick={() => setSortBy('alphabetical')}
            title="Alphabetical A-Z"
          >
            A-Z
          </button>
        </div>

        <div className="docs-quick-strip">
          <button type="button" className="docs-inline-action" onClick={openNewDocModal}>
            <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
              edit_note
            </span>
            Write doc
          </button>
          <button
            type="button"
            className="docs-inline-action"
            onClick={() => fileInputRef.current?.click()}
          >
            <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
              upload
            </span>
            Upload
          </button>
          {!currentFolderId && (
            <button
              type="button"
              className="docs-inline-action"
              onClick={() => {
                setFolderForm({ name: '', description: '', color: '#2563eb' });
                setFolderModalOpen(true);
              }}
            >
              <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
                create_new_folder
              </span>
              New folder
            </button>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      {isEmpty ? (
        <div className="docs-empty-state">
          <div className="docs-empty-icon">
            <span className="material-symbols-outlined" style={{ fontSize: 28 }}>
              {activeFolder ? 'folder_open' : 'inventory_2'}
            </span>
          </div>
          <h2 className="serif">
            {normalizedQuery
              ? `No docs or files match "${searchQuery}"`
              : activeFolder
              ? `"${activeFolder.name}" is empty`
              : 'Keep project docs, files, and links together'}
          </h2>
          <p>
            {normalizedQuery
              ? 'Try another search term or clear your active filter.'
              : 'Write specs directly in WorkBoard, drag and drop files anywhere on this sheet, or link Google Docs and Figma boards.'}
          </p>
          <div className="docs-empty-actions">
            {normalizedQuery || kindFilter !== 'all' ? (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setSearchQuery('');
                  setKindFilter('all');
                }}
              >
                Clear filters
              </button>
            ) : (
              <>
                <button type="button" className="btn btn-primary btn-sm" onClick={openNewDocModal}>
                  <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                    description
                  </span>
                  Start a new doc
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                    upload_file
                  </span>
                  Upload a file
                </button>
                {!currentFolderId && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setFolderModalOpen(true)}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                      create_new_folder
                    </span>
                    New folder
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="docs-vault-body">
          {/* Folders Row */}
          {visibleFolders.length > 0 && (
            <section aria-label="Folders" className="docs-section">
              <div className="docs-section-heading">Folders</div>
              <div className={viewMode === 'grid' ? 'docs-folders-grid' : 'docs-list-stack'}>
                {visibleFolders.map((folder) => {
                  const insideCount = docs.filter((d) => d.folderId === folder.id).length;
                  return (
                    <div
                      key={folder.id}
                      className={`docs-folder-card ${viewMode === 'list' ? 'as-row' : ''} ${
                        dragOverFolderId === folder.id ? 'is-folder-drop-target' : ''
                      }`}
                      onClick={() => setCurrentFolderId(folder.id)}
                      onDragOver={(e) => handleDragOverFolder(e, folder.id)}
                      onDragLeave={(e) => handleDragLeaveFolder(e, folder.id)}
                      onDrop={(e) => handleDropOnFolder(e, folder.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setCurrentFolderId(folder.id);
                        }
                      }}
                    >
                      <div className="docs-folder-left">
                        <span
                          className="docs-folder-icon"
                          style={{ color: folder.color || '#2563eb' }}
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: 22 }}>
                            {dragOverFolderId === folder.id ? 'folder_open' : 'folder'}
                          </span>
                        </span>
                        <div className="docs-folder-text">
                          <div className="docs-folder-name">{folder.name}</div>
                          <div className="docs-folder-meta">
                            {insideCount} {insideCount === 1 ? 'item' : 'items'}
                            {folder.description ? ` · ${folder.description}` : ''}
                          </div>
                        </div>
                      </div>

                      {dragOverFolderId === folder.id && (
                        <div className="docs-folder-drop-badge">
                          <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                            drive_file_move
                          </span>
                          <span>Drop to move here</span>
                        </div>
                      )}

                      <button
                        type="button"
                        className="docs-icon-btn danger"
                        title="Delete folder"
                        aria-label={`Delete folder ${folder.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setItemToDelete({ type: 'folder', item: folder });
                        }}
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                          delete
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Docs, Files & Links */}
          {visibleItems.length > 0 && (
            <section aria-label="Documents and files" className="docs-section">
              {visibleFolders.length > 0 && (
                <div className="docs-section-heading">Documents &amp; Files</div>
              )}

              <div className={viewMode === 'grid' ? 'docs-items-grid' : 'docs-list-stack'}>
                {visibleItems.map((item) => {
                  const visual = getFileVisual(item);
                  const isImage =
                    item.kind === 'file' &&
                    String(item.mimeType || '').startsWith('image/') &&
                    item.dataUrl;
                  const parentFolder = item.folderId
                    ? folders.find((f) => f.id === item.folderId)
                    : null;

                  if (viewMode === 'list') {
                    return (
                      <div
                        key={item.id}
                        className={`docs-list-row ${draggedItemId === item.id ? 'is-dragging' : ''} ${
                          dragOverTargetId === item.id ? `drop-${dropPosition}` : ''
                        }`}
                        draggable
                        onDragStart={(e) => handleDragStart(e, item.id)}
                        onDragOver={(e) => handleDragOverCard(e, item.id)}
                        onDragLeave={handleDragLeaveCard}
                        onDrop={(e) => handleDropCard(e, item.id)}
                        onDragEnd={handleDragEnd}
                        onClick={() => handleOpenItem(item)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleOpenItem(item);
                          }
                        }}
                      >
                        <div className="docs-list-row-left">
                          <div
                            className="docs-list-drag-col"
                            draggable
                            onDragStart={(e) => handleDragStart(e, item.id)}
                            onClick={(e) => e.stopPropagation()}
                            title="Drag to rearrange"
                          >
                            <span className="docs-drag-handle">
                              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                                drag_indicator
                              </span>
                            </span>
                          </div>
                          <span className={`docs-item-icon-badge ${visual.tone}`}>
                            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                              {visual.icon}
                            </span>
                          </span>
                          <div className="docs-list-row-text">
                            <div className="docs-item-title">{item.title}</div>
                            <div className="docs-item-meta">
                              <span>{visual.badge}</span>
                              {item.sizeLabel && <span>· {item.sizeLabel}</span>}
                              {parentFolder && !currentFolderId && (
                                <span>· in {parentFolder.name}</span>
                              )}
                              <span>· {item.author || authorName}</span>
                              <span>· {formatShortDate(item.updatedAt || item.createdAt)}</span>
                            </div>
                          </div>
                        </div>

                        <div
                          className="docs-row-actions"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {item.kind === 'doc' && (
                            <button
                              type="button"
                              className="docs-icon-btn"
                              onClick={() => (onOpenDoc ? onOpenDoc(item.id) : openEditDocModal(item))}
                              title="Edit doc"
                            >
                              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                                edit
                              </span>
                            </button>
                          )}
                          {item.kind === 'file' && item.dataUrl && (
                            <button
                              type="button"
                              className="docs-icon-btn"
                              onClick={() => handleDownloadFile(item)}
                              title="Download file"
                            >
                              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                                download
                              </span>
                            </button>
                          )}
                          {item.kind === 'link' && item.url && (
                            <a
                              href={item.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="docs-icon-btn"
                              title="Open external link"
                            >
                              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                                open_in_new
                              </span>
                            </a>
                          )}
                          {item.folderId && (
                            <button
                              type="button"
                              className="docs-icon-btn"
                              onClick={() => {
                                onUpdateDocItem?.(project.id, item.id, { folderId: null });
                                onNotify?.(`Moved "${item.title || 'Document'}" to Root`);
                              }}
                              title="Move out of folder to Root"
                            >
                              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                                drive_file_move_rtl
                              </span>
                            </button>
                          )}
                          <button
                            type="button"
                            className="docs-icon-btn danger"
                            onClick={() => setItemToDelete({ type: 'doc', item })}
                            title="Delete"
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                              delete
                            </span>
                          </button>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <article
                      key={item.id}
                      className={`docs-item-card ${draggedItemId === item.id ? 'is-dragging' : ''} ${
                        dragOverTargetId === item.id ? `drop-${dropPosition}` : ''
                      }`}
                      draggable
                      onDragStart={(e) => handleDragStart(e, item.id)}
                      onDragOver={(e) => handleDragOverCard(e, item.id)}
                      onDragLeave={handleDragLeaveCard}
                      onDrop={(e) => handleDropCard(e, item.id)}
                      onDragEnd={handleDragEnd}
                      onClick={() => handleOpenItem(item)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleOpenItem(item);
                        }
                      }}
                    >
                      <div
                        className="docs-card-drag-corner"
                        draggable
                        onDragStart={(e) => handleDragStart(e, item.id)}
                        onClick={(e) => e.stopPropagation()}
                        title="Drag to rearrange"
                      >
                        <span className="docs-drag-handle">
                          <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                            drag_indicator
                          </span>
                        </span>
                      </div>

                      {/* Thumbnail / Paper Preview Surface */}
                      <div className={`docs-card-thumb ${visual.tone}`}>
                        {isImage ? (
                          <img src={item.dataUrl} alt={item.title} className="docs-card-img" />
                        ) : item.kind === 'doc' ? (
                          <div className="docs-card-paper-preview">
                            <div className="docs-card-paper-title">{item.title}</div>
                            <p className="docs-card-paper-excerpt">
                              {item.content?.trim()
                                ? stripHtml(item.content).slice(0, 140)
                                : 'Empty document — click to write.'}
                            </p>
                          </div>
                        ) : (
                          <div className="docs-card-file-visual">
                            <span className="material-symbols-outlined" style={{ fontSize: 30 }}>
                              {visual.icon}
                            </span>
                            <span className="docs-card-ext-tag">{visual.badge}</span>
                          </div>
                        )}

                        <div
                          className="docs-card-float-actions"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {item.kind === 'doc' && (
                            <button
                              type="button"
                              className="docs-float-btn"
                              onClick={() => (onOpenDoc ? onOpenDoc(item.id) : openEditDocModal(item))}
                              title="Edit doc"
                              aria-label={`Edit ${item.title}`}
                            >
                              <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
                                edit
                              </span>
                            </button>
                          )}
                          {item.kind === 'file' && item.dataUrl && (
                            <button
                              type="button"
                              className="docs-float-btn"
                              onClick={() => handleDownloadFile(item)}
                              title="Download file"
                              aria-label={`Download ${item.title}`}
                            >
                              <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
                                download
                              </span>
                            </button>
                          )}
                          {item.folderId && (
                            <button
                              type="button"
                              className="docs-float-btn"
                              onClick={() => {
                                onUpdateDocItem?.(project.id, item.id, { folderId: null });
                                onNotify?.(`Moved "${item.title || 'Document'}" to Root`);
                              }}
                              title="Move out to Root"
                              aria-label="Move out of folder"
                            >
                              <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
                                drive_file_move_rtl
                              </span>
                            </button>
                          )}
                          <button
                            type="button"
                            className="docs-float-btn danger"
                            onClick={() => setItemToDelete({ type: 'doc', item })}
                            title="Delete"
                            aria-label={`Delete ${item.title}`}
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
                              delete
                            </span>
                          </button>
                        </div>
                      </div>

                      <div className="docs-card-footer">
                        <div className="docs-item-title" title={item.title}>
                          {item.title}
                        </div>
                        <div className="docs-item-meta">
                          <span>{item.sizeLabel || visual.badge}</span>
                          <span>·</span>
                          <span>{formatShortDate(item.updatedAt || item.createdAt)}</span>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Create / Edit Doc Modal */}
      {docModalOpen && (
        <div
          className="routine-modal-backdrop"
          onClick={() => setDocModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="doc-editor-title"
        >
          <div
            className="routine-modal-card docs-editor-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="routine-modal-header">
              <h2 id="doc-editor-title" className="routine-modal-title">
                {editingDoc ? 'Edit Document' : 'New Project Document'}
              </h2>
              <button
                type="button"
                className="routine-row-action-btn"
                onClick={() => setDocModalOpen(false)}
                aria-label="Close modal"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 20 }}>
                  close
                </span>
              </button>
            </div>

            <form onSubmit={handleSaveDoc}>
              <div className="routine-modal-body">
                <div className="routine-form-group">
                  <label htmlFor="docTitleInput">Title</label>
                  <input
                    id="docTitleInput"
                    type="text"
                    required
                    className="routine-form-input"
                    placeholder="e.g. Q4 Product Brief, API Architecture Notes"
                    value={docForm.title}
                    onChange={(e) => setDocForm({ ...docForm, title: e.target.value })}
                    autoFocus
                  />
                </div>

                {folders.length > 0 && (
                  <div className="routine-form-group">
                    <label htmlFor="docFolderSelect">Folder</label>
                    <select
                      id="docFolderSelect"
                      className="routine-form-select"
                      value={docForm.folderId}
                      onChange={(e) => setDocForm({ ...docForm, folderId: e.target.value })}
                    >
                      <option value="">Docs &amp; Files (Root)</option>
                      {folders.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="routine-form-group">
                  <label>Content (Plate Editor)</label>
                  <PlateDocEditor
                    value={docForm.content}
                    onChange={(content) => setDocForm({ ...docForm, content })}
                    placeholder="Write clearly for your team — specs, decisions, checklists, meeting takeaways... (Type # for H1, - for bullet list, > for quote)"
                  />
                </div>
              </div>

              <div className="routine-modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setDocModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary btn-sm">
                  {editingDoc ? 'Save Document' : 'Post Document'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Folder Modal */}
      {folderModalOpen && (
        <div
          className="routine-modal-backdrop"
          onClick={() => setFolderModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="folder-modal-title"
        >
          <div className="routine-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="routine-modal-header">
              <h2 id="folder-modal-title" className="routine-modal-title">
                New Folder
              </h2>
              <button
                type="button"
                className="routine-row-action-btn"
                onClick={() => setFolderModalOpen(false)}
                aria-label="Close modal"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 20 }}>
                  close
                </span>
              </button>
            </div>

            <form onSubmit={handleCreateFolderSubmit}>
              <div className="routine-modal-body">
                <div className="routine-form-group">
                  <label htmlFor="folderNameInput">Folder Name</label>
                  <input
                    id="folderNameInput"
                    type="text"
                    required
                    className="routine-form-input"
                    placeholder="e.g. Design Assets, Contracts, Meeting Notes"
                    value={folderForm.name}
                    onChange={(e) => setFolderForm({ ...folderForm, name: e.target.value })}
                    autoFocus
                  />
                </div>

                <div className="routine-form-group">
                  <label htmlFor="folderDescInput">Description (Optional)</label>
                  <input
                    id="folderDescInput"
                    type="text"
                    className="routine-form-input"
                    placeholder="What belongs in this folder?"
                    value={folderForm.description}
                    onChange={(e) => setFolderForm({ ...folderForm, description: e.target.value })}
                  />
                </div>

                <div className="routine-form-group">
                  <label>Folder Color</label>
                  <div className="routine-color-swatches">
                    {FOLDER_COLORS.map((c) => (
                      <button
                        key={c.value}
                        type="button"
                        className={`routine-color-swatch ${
                          folderForm.color === c.value ? 'selected' : ''
                        }`}
                        onClick={() => setFolderForm({ ...folderForm, color: c.value })}
                        title={c.label}
                        aria-label={c.label}
                      >
                        <span
                          className="routine-color-swatch-dot"
                          style={{ background: c.value }}
                        />
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="routine-modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setFolderModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary btn-sm">
                  Create Folder
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Link External Doc Modal */}
      {linkModalOpen && (
        <div
          className="routine-modal-backdrop"
          onClick={() => setLinkModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="link-modal-title"
        >
          <div className="routine-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="routine-modal-header">
              <h2 id="link-modal-title" className="routine-modal-title">
                Link External Document
              </h2>
              <button
                type="button"
                className="routine-row-action-btn"
                onClick={() => setLinkModalOpen(false)}
                aria-label="Close modal"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 20 }}>
                  close
                </span>
              </button>
            </div>

            <form onSubmit={handleCreateLinkSubmit}>
              <div className="routine-modal-body">
                <div className="routine-form-group">
                  <label htmlFor="linkTitleInput">Title</label>
                  <input
                    id="linkTitleInput"
                    type="text"
                    required
                    className="routine-form-input"
                    placeholder="e.g. Homepage Design System (Figma)"
                    value={linkForm.title}
                    onChange={(e) => setLinkForm({ ...linkForm, title: e.target.value })}
                    autoFocus
                  />
                </div>

                <div className="routine-form-group">
                  <label htmlFor="linkUrlInput">URL</label>
                  <input
                    id="linkUrlInput"
                    type="text"
                    required
                    className="routine-form-input"
                    placeholder="https://docs.google.com/..."
                    value={linkForm.url}
                    onChange={(e) => setLinkForm({ ...linkForm, url: e.target.value })}
                  />
                </div>

                <div className="routine-form-row-2col">
                  <div className="routine-form-group">
                    <label htmlFor="linkServiceSelect">Service</label>
                    <select
                      id="linkServiceSelect"
                      className="routine-form-select"
                      value={linkForm.service}
                      onChange={(e) => setLinkForm({ ...linkForm, service: e.target.value })}
                    >
                      {LINK_SERVICES.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {folders.length > 0 && (
                    <div className="routine-form-group">
                      <label htmlFor="linkFolderSelect">Folder</label>
                      <select
                        id="linkFolderSelect"
                        className="routine-form-select"
                        value={linkForm.folderId}
                        onChange={(e) => setLinkForm({ ...linkForm, folderId: e.target.value })}
                      >
                        <option value="">Root</option>
                        {folders.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div className="routine-form-group">
                  <label htmlFor="linkNoteInput">Short Note (Optional)</label>
                  <input
                    id="linkNoteInput"
                    type="text"
                    className="routine-form-input"
                    placeholder="Context for your team"
                    value={linkForm.note}
                    onChange={(e) => setLinkForm({ ...linkForm, note: e.target.value })}
                  />
                </div>
              </div>

              <div className="routine-modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setLinkModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary btn-sm">
                  Add Link
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Multi-Format In-App Document / File Reader & Preview Modal */}
      {previewItem && (
        <DocPreviewModal
          item={previewItem}
          folders={folders}
          onClose={() => setPreviewItem(null)}
          onEditDoc={openEditDocModal}
          onDownloadFile={handleDownloadFile}
          onDeleteItem={(item) => setItemToDelete({ type: 'doc', item })}
          onMoveToFolder={handleMoveItemToFolder}
        />
      )}

      {/* Delete Confirmation Modal */}
      {itemToDelete && (
        <div
          className="routine-modal-backdrop"
          onClick={() => setItemToDelete(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="routine-modal-card"
            style={{ maxWidth: 440 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="routine-modal-header">
              <h2 className="routine-modal-title">
                Delete {itemToDelete.type === 'folder' ? 'Folder' : 'Item'}?
              </h2>
              <button
                type="button"
                className="routine-row-action-btn"
                onClick={() => setItemToDelete(null)}
                aria-label="Close modal"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 20 }}>
                  close
                </span>
              </button>
            </div>
            <div className="routine-modal-body">
              <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--on-surface-variant)', lineHeight: 1.5 }}>
                {itemToDelete.type === 'folder'
                  ? `Delete folder "${itemToDelete.item.name}"? Any docs or files inside will stay safe at the root of Docs & Files.`
                  : `Remove "${itemToDelete.item.title}" from ${project.title}?`}
              </p>
            </div>
            <div className="routine-modal-footer">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setItemToDelete(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={handleConfirmDelete}
                style={{
                  background: 'var(--error)',
                  color: '#ffffff',
                  borderColor: 'var(--error)',
                  fontWeight: 600,
                }}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
