import { useEffect, useMemo, useRef, useState } from 'react';
import mammoth from 'mammoth/mammoth.browser.js';
import { PlateDocEditor } from './PlateDocEditor.jsx';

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

function decodeText(dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string') return '';
  try {
    const idx = dataUrl.indexOf(',');
    if (idx === -1) return '';
    const meta = dataUrl.slice(0, idx);
    const body = dataUrl.slice(idx + 1);
    if (meta.includes(';base64')) {
      return decodeURIComponent(escape(window.atob(body)));
    }
    return decodeURIComponent(body);
  } catch {
    return '';
  }
}

function parseCsv(rawText) {
  if (!rawText || typeof rawText !== 'string') return { headers: [], rows: [] };
  const lines = rawText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return { headers: [], rows: [] };
  const first = lines[0];
  const delim = first.includes('\t') ? '\t' : first.includes(';') ? ';' : ',';

  function parseLine(line) {
    const entries = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        inQuotes = !inQuotes;
      } else if (char === delim && !inQuotes) {
        entries.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }
    entries.push(current.trim());
    return entries;
  }

  const headers = parseLine(lines[0]);
  const rows = lines.slice(1).map(parseLine);
  return { headers, rows };
}

export function ProjectDocFullView({
  project,
  docId,
  currentUser,
  onBackToDocs,
  onAddDocItem,
  onUpdateDocItem,
  onDeleteDocItem,
  onNotify,
}) {
  const isNew = docId === 'new';
  const folders = Array.isArray(project.folders) ? project.folders : [];
  const docs = Array.isArray(project.docs) ? project.docs : [];
  const item = useMemo(() => {
    if (isNew) return null;
    return docs.find((d) => d.id === docId) || null;
  }, [docs, docId, isNew]);

  // Mode & Editing state
  const [isEditing, setIsEditing] = useState(isNew);
  const [title, setTitle] = useState(item?.title || (isNew ? 'Untitled Document' : ''));
  const [content, setContent] = useState(item?.content || '');
  const [folderId, setFolderId] = useState(item?.folderId || '');
  const [focusMode, setFocusMode] = useState(false);
  const [fullWidth, setFullWidth] = useState(false);
  const [copiedNotification, setCopiedNotification] = useState(false);

  // Sync state if item changes
  useEffect(() => {
    if (item) {
      setTitle(item.title || '');
      setContent(item.content || '');
      setFolderId(item.folderId || '');
      setIsEditing(false);
    } else if (isNew) {
      setTitle('Untitled Document');
      setContent('');
      setFolderId('');
      setIsEditing(true);
    }
  }, [item?.id, isNew]);

  // Document Type Detection
  const mime = String(item?.mimeType || '').toLowerCase();
  const ext = String(item?.fileName || item?.title || '')
    .split('.')
    .pop()
    ?.toLowerCase();

  const isWord =
    item?.kind === 'file' &&
    (ext === 'docx' ||
      ext === 'doc' ||
      mime.includes('wordprocessingml') ||
      mime.includes('officedocument.word') ||
      mime.includes('msword'));

  const isPdf = item?.kind === 'file' && (mime.includes('pdf') || ext === 'pdf');
  const isImage =
    item?.kind === 'file' &&
    (mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'svg', 'gif', 'webp'].includes(ext));
  const isSpreadsheet =
    item?.kind === 'file' && (mime.includes('csv') || mime.includes('sheet') || ['csv', 'tsv'].includes(ext));
  const isCodeOrMarkup =
    item?.kind === 'file' &&
    (mime.startsWith('text/') ||
      mime.includes('json') ||
      mime.includes('javascript') ||
      ['js', 'jsx', 'ts', 'tsx', 'html', 'css', 'json', 'md', 'py', 'sh', 'sql', 'yaml', 'yml', 'xml'].includes(
        ext
      ));
  const isDoc = isNew || item?.kind === 'doc';
  const isLink = item?.kind === 'link';

  // Word (.docx) conversion state
  const [docxHtml, setDocxHtml] = useState('');
  const [docxLoading, setDocxLoading] = useState(false);
  const [docxError, setDocxError] = useState(null);

  useEffect(() => {
    if (!isWord || !item?.dataUrl) return;
    setDocxLoading(true);
    setDocxError(null);
    try {
      const commaIdx = item.dataUrl.indexOf(',');
      const base64 = commaIdx >= 0 ? item.dataUrl.slice(commaIdx + 1) : item.dataUrl;
      const binaryString = window.atob(base64);
      const len = binaryString.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }
      const arrayBuffer = bytes.buffer;

      mammoth
        .convertToHtml({ arrayBuffer })
        .then((result) => {
          setDocxHtml(result.value || '<p>Empty Word document.</p>');
          setDocxLoading(false);
        })
        .catch((err) => {
          console.warn('DOCX parse error:', err);
          setDocxError('Could not render document formatting.');
          setDocxLoading(false);
        });
    } catch (err) {
      console.warn('DOCX decode error:', err);
      setDocxError('Unable to decode document data.');
      setDocxLoading(false);
    }
  }, [item?.dataUrl, isWord]);

  // CSV viewer state
  const [csvSearch, setCsvSearch] = useState('');
  const rawTextContent = useMemo(() => {
    if (item?.kind === 'file' && item.dataUrl && (isSpreadsheet || isCodeOrMarkup)) {
      return decodeText(item.dataUrl);
    }
    return '';
  }, [item, isSpreadsheet, isCodeOrMarkup]);

  const parsedCsv = useMemo(() => {
    if (!isSpreadsheet || !rawTextContent) return null;
    return parseCsv(rawTextContent);
  }, [isSpreadsheet, rawTextContent]);

  const filteredCsvRows = useMemo(() => {
    if (!parsedCsv) return [];
    if (!csvSearch.trim()) return parsedCsv.rows;
    const q = csvSearch.toLowerCase();
    return parsedCsv.rows.filter((row) =>
      row.some((cell) => String(cell || '').toLowerCase().includes(q))
    );
  }, [parsedCsv, csvSearch]);

  // Code viewer state
  const [wrapCode, setWrapCode] = useState(true);
  const codeLines = useMemo(() => {
    if (!isCodeOrMarkup || !rawTextContent) return [];
    return rawTextContent.split('\n');
  }, [isCodeOrMarkup, rawTextContent]);

  // Image viewer state
  const [zoomLevel, setZoomLevel] = useState(1);

  // Folder name
  const folder = folders.find((f) => f.id === (item?.folderId || folderId));

  // Save Doc Handler
  function handleSaveDoc() {
    const trimmedTitle = title.trim() || 'Untitled Document';
    const nowIso = new Date().toISOString();
    const authorName = currentUser?.name || 'Nitesh Ratre';

    if (isNew) {
      const newId = `doc-${Date.now()}`;
      onAddDocItem?.(project.id, {
        id: newId,
        kind: 'doc',
        title: trimmedTitle,
        content,
        folderId: folderId || null,
        author: authorName,
        createdAt: nowIso,
        updatedAt: nowIso,
        updatedLabel: formatShortDate(nowIso),
      });
      onNotify?.(`Created document "${trimmedTitle}"`);
      window.location.hash = `#/projects/${project.id}/docs/${newId}`;
    } else if (item) {
      onUpdateDocItem?.(project.id, item.id, {
        title: trimmedTitle,
        content,
        folderId: folderId || null,
        updatedAt: nowIso,
        updatedLabel: `Edited ${formatShortDate(nowIso)}`,
      });
      setIsEditing(false);
      onNotify?.(`Saved document "${trimmedTitle}"`);
    }
  }

  // Delete Item Handler
  function handleDelete() {
    if (!item) return;
    if (window.confirm(`Are you sure you want to delete "${item.title || item.fileName}"?`)) {
      onDeleteDocItem?.(project.id, item.id);
      onNotify?.(`Deleted "${item.title || item.fileName}"`);
      onBackToDocs();
    }
  }

  // Copy text handler
  function handleCopyText(textToCopy) {
    if (!textToCopy) return;
    navigator.clipboard.writeText(textToCopy).then(() => {
      setCopiedNotification(true);
      setTimeout(() => setCopiedNotification(false), 2000);
      onNotify?.('Copied to clipboard');
    });
  }

  // Download Handler
  function handleDownload() {
    if (!item?.dataUrl) return;
    const a = document.createElement('a');
    a.href = item.dataUrl;
    a.download = item.fileName || item.title || 'document';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  // Interactive Checklist Checkbox click handler in Read Mode
  const proseRef = useRef(null);
  useEffect(() => {
    const el = proseRef.current;
    if (!el || isEditing) return;

    function handleCheckboxToggle(e) {
      if (e.target && e.target.tagName === 'INPUT' && e.target.type === 'checkbox') {
        const todo = e.target.closest('.plate-todo-item');
        if (todo) {
          if (e.target.checked) {
            todo.classList.add('is-completed');
            todo.setAttribute('data-completed', 'true');
          } else {
            todo.classList.remove('is-completed');
            todo.removeAttribute('data-completed');
          }
          const updatedHtml = el.innerHTML;
          setContent(updatedHtml);
          if (item) {
            onUpdateDocItem?.(project.id, item.id, {
              content: updatedHtml,
              updatedAt: new Date().toISOString(),
            });
          }
        }
      }
    }

    el.addEventListener('click', handleCheckboxToggle);
    return () => el.removeEventListener('click', handleCheckboxToggle);
  }, [isEditing, item, project.id, onUpdateDocItem]);

  // Document Not Found fallback
  if (!isNew && !item) {
    return (
      <div className="proj-doc-fullview-wrap">
        <div className="proj-doc-fullview-sheet" style={{ textAlign: 'center', padding: '60px 20px' }}>
          <span className="material-symbols-outlined" style={{ fontSize: 48, color: 'var(--outline)' }}>
            description
          </span>
          <h2 style={{ fontFamily: 'var(--font-display, Newsreader, serif)', fontSize: '1.8rem', margin: '16px 0 8px' }}>
            Document Not Found
          </h2>
          <p style={{ color: 'var(--on-surface-variant)', marginBottom: 20 }}>
            The document you are looking for may have been moved or deleted.
          </p>
          <button type="button" className="btn btn-primary" onClick={onBackToDocs}>
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>arrow_back</span>
            Back to Docs &amp; Files
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={`proj-doc-fullview-page ${focusMode ? 'is-zen-mode' : ''}`}>
      {/* Top Breadcrumb & Action Header */}
      <header className="proj-doc-fullview-header">
        <div className="proj-doc-fullview-nav">
          <button
            type="button"
            className="proj-doc-back-btn"
            onClick={onBackToDocs}
            title="Return to Docs &amp; Files"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>arrow_back</span>
            <span>Docs &amp; Files</span>
          </button>

          <span className="proj-doc-nav-sep" aria-hidden="true">/</span>

          {folder && (
            <>
              <span className="proj-doc-nav-folder">
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>folder</span>
                {folder.name}
              </span>
              <span className="proj-doc-nav-sep" aria-hidden="true">/</span>
            </>
          )}

          <div className="proj-doc-type-badge">
            <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
              {isWord
                ? 'article'
                : isPdf
                ? 'picture_as_pdf'
                : isImage
                ? 'image'
                : isSpreadsheet
                ? 'table_chart'
                : isCodeOrMarkup
                ? 'code'
                : isLink
                ? 'link'
                : 'description'}
            </span>
            <span>
              {isWord
                ? 'Word Document (.docx)'
                : isPdf
                ? 'PDF Document'
                : isImage
                ? `${ext?.toUpperCase() || 'Image'} File`
                : isSpreadsheet
                ? 'Spreadsheet / CSV'
                : isCodeOrMarkup
                ? `${ext?.toUpperCase() || 'Code'} File`
                : isLink
                ? item?.service || 'External Link'
                : 'WorkBoard Doc'}
            </span>
          </div>
        </div>

        {/* Action Controls */}
        <div className="proj-doc-actions">
          {isDoc && !isEditing && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setIsEditing(true)}
            >
              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>edit_note</span>
              Edit Document
            </button>
          )}

          {isDoc && isEditing && (
            <>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  if (isNew) {
                    onBackToDocs();
                  } else {
                    setTitle(item.title || '');
                    setContent(item.content || '');
                    setFolderId(item.folderId || '');
                    setIsEditing(false);
                  }
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleSaveDoc}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>save</span>
                {isNew ? 'Create Document' : 'Save Changes'}
              </button>
            </>
          )}

          {isWord && (
            <>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  const temp = document.createElement('div');
                  temp.innerHTML = docxHtml;
                  handleCopyText(temp.innerText || temp.textContent || '');
                }}
                title="Copy all text from document"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                  {copiedNotification ? 'check' : 'content_copy'}
                </span>
                <span>{copiedNotification ? 'Copied Text!' : 'Copy Text'}</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleDownload}
                title="Download original .docx file"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>download</span>
                <span>Download .docx</span>
              </button>
            </>
          )}

          {isPdf && (
            <>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  if (item?.dataUrl) {
                    const win = window.open();
                    win?.document.write(
                      `<title>${item.title || 'PDF'}</title><iframe src="${item.dataUrl}" style="border:none;width:100vw;height:100vh;margin:0;padding:0;"></iframe>`
                    );
                  }
                }}
                title="Open in new window"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>open_in_new</span>
                <span>Open in Tab</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleDownload}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>download</span>
                <span>Download PDF</span>
              </button>
            </>
          )}

          {isSpreadsheet && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleDownload}
            >
              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>download</span>
              <span>Download CSV</span>
            </button>
          )}

          {isImage && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleDownload}
            >
              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>download</span>
              <span>Download Image</span>
            </button>
          )}

          {isCodeOrMarkup && (
            <>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => handleCopyText(rawTextContent)}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                  {copiedNotification ? 'check' : 'content_copy'}
                </span>
                <span>{copiedNotification ? 'Copied Code!' : 'Copy Code'}</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleDownload}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>download</span>
                <span>Download File</span>
              </button>
            </>
          )}

          {isLink && (
            <a
              href={item?.url}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary btn-sm"
            >
              <span>Open Link</span>
              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>open_in_new</span>
            </a>
          )}

          {/* Width Toggle */}
          <button
            type="button"
            className="routine-row-action-btn"
            onClick={() => setFullWidth(!fullWidth)}
            title={fullWidth ? 'Standard paper width' : 'Full width reading canvas'}
            aria-label="Toggle width"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
              {fullWidth ? 'width_normal' : 'width_full'}
            </span>
          </button>

          {/* Focus Mode Toggle */}
          <button
            type="button"
            className={`routine-row-action-btn ${focusMode ? 'is-active' : ''}`}
            onClick={() => setFocusMode(!focusMode)}
            title={focusMode ? 'Exit Zen Focus Mode' : 'Zen Focus Mode'}
            aria-label="Zen mode"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
              {focusMode ? 'fullscreen_exit' : 'fullscreen'}
            </span>
          </button>

          {/* Delete (if existing doc) */}
          {!isNew && item && (
            <button
              type="button"
              className="routine-row-action-btn"
              style={{ color: 'var(--error)' }}
              onClick={handleDelete}
              title="Delete Document"
              aria-label="Delete"
            >
              <span className="material-symbols-outlined" style={{ fontSize: 18 }}>delete</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Document Content Canvas */}
      <main className={`proj-doc-fullview-content ${fullWidth ? 'is-full-width' : ''}`}>
        {/* ========================================================================= */}
        {/* FORMAT 1: WorkBoard Rich Doc (Read Mode or Edit Mode) */}
        {/* ========================================================================= */}
        {isDoc && (
          <article className="proj-doc-paper-sheet">
            {isEditing ? (
              <div className="proj-doc-edit-container">
                {/* Document Metadata Form */}
                <div className="proj-doc-meta-fields">
                  <input
                    type="text"
                    className="proj-doc-title-input"
                    placeholder="Document title..."
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    autoFocus
                  />

                  <div className="proj-doc-folder-select-wrap">
                    <label htmlFor="fullViewFolderSelect" className="proj-doc-folder-label">
                      Folder:
                    </label>
                    <select
                      id="fullViewFolderSelect"
                      className="routine-form-select proj-doc-folder-select"
                      value={folderId}
                      onChange={(e) => setFolderId(e.target.value)}
                    >
                      <option value="">Docs &amp; Files (Root)</option>
                      {folders.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Enhanced Plate Editor */}
                <PlateDocEditor
                  value={content}
                  onChange={setContent}
                  placeholder="Type / for headings, checklists, callouts, tables, and formatting..."
                  minHeight="540px"
                  focusMode={focusMode}
                  onToggleFocusMode={() => setFocusMode(!focusMode)}
                />
              </div>
            ) : (
              <div className="proj-doc-read-container">
                <header className="proj-doc-article-header">
                  <h1 className="proj-doc-article-title">{item.title || 'Untitled Document'}</h1>
                  <div className="proj-doc-article-meta">
                    <span className="proj-doc-meta-author">
                      <span className="material-symbols-outlined" style={{ fontSize: 16 }}>person</span>
                      {item.author || 'Team Member'}
                    </span>
                    <span>·</span>
                    <span>{item.updatedLabel || 'Recently updated'}</span>
                    {folder && (
                      <>
                        <span>·</span>
                        <span className="proj-doc-meta-folder-badge">
                          <span className="material-symbols-outlined" style={{ fontSize: 14 }}>folder</span>
                          {folder.name}
                        </span>
                      </>
                    )}
                  </div>
                </header>

                {item.content?.trim() ? (
                  <div
                    ref={proseRef}
                    className="docs-rendered-html proj-doc-prose"
                    dangerouslySetInnerHTML={{ __html: item.content }}
                  />
                ) : (
                  <div className="proj-doc-empty-state">
                    <span className="material-symbols-outlined" style={{ fontSize: 44, color: 'var(--outline)' }}>
                      edit_note
                    </span>
                    <h3>This document has no content yet</h3>
                    <p>Start writing with the Plate Editor to add headings, checklists, callouts, and tables.</p>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => setIsEditing(true)}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: 16 }}>edit</span>
                      Start Writing
                    </button>
                  </div>
                )}
              </div>
            )}
          </article>
        )}

        {/* ========================================================================= */}
        {/* FORMAT 2: Microsoft Word (.docx) Document Viewer */}
        {/* ========================================================================= */}
        {isWord && (
          <div className="proj-doc-word-container">
            <div className="docs-docx-toolbar">
              <span className="docs-docx-badge">
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>article</span>
                Microsoft Word (.docx) · Converted for full reading
              </span>
              <div className="docs-docx-actions">
                <button
                  type="button"
                  className="docs-code-action-btn"
                  onClick={() => {
                    const temp = document.createElement('div');
                    temp.innerHTML = docxHtml;
                    handleCopyText(temp.innerText || temp.textContent || '');
                  }}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
                    {copiedNotification ? 'check' : 'content_copy'}
                  </span>
                  <span>{copiedNotification ? 'Copied Text!' : 'Copy Text'}</span>
                </button>
                <button
                  type="button"
                  className="docs-code-action-btn"
                  onClick={handleDownload}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 15 }}>download</span>
                  <span>Download .docx</span>
                </button>
              </div>
            </div>

            {docxLoading && (
              <div className="docs-docx-loading">
                <div className="docs-spinner" />
                <p>Converting and rendering Word document...</p>
              </div>
            )}

            {docxError && (
              <div className="proj-doc-fallback-card">
                <span className="material-symbols-outlined" style={{ fontSize: 44, color: 'var(--error)' }}>
                  error_outline
                </span>
                <h3>Unable to Render Formatting</h3>
                <p>{docxError} You can download the original file to view it in Microsoft Word.</p>
                <button type="button" className="btn btn-primary btn-sm" onClick={handleDownload}>
                  Download {item.fileName || 'Document'}
                </button>
              </div>
            )}

            {!docxLoading && !docxError && (
              <div className="proj-doc-word-paper-wrapper">
                <article
                  className="docs-docx-paper-sheet"
                  dangerouslySetInnerHTML={{ __html: docxHtml }}
                />
              </div>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* FORMAT 3: Embedded Full-Page PDF Viewer */}
        {/* ========================================================================= */}
        {isPdf && item?.dataUrl && (
          <div className="proj-doc-pdf-container">
            <object
              data={item.dataUrl}
              type="application/pdf"
              className="proj-doc-pdf-object"
              title={item.title || item.fileName}
            >
              <iframe
                src={item.dataUrl}
                className="proj-doc-pdf-iframe"
                title={item.title || item.fileName}
              >
                <div className="proj-doc-fallback-card">
                  <span className="material-symbols-outlined" style={{ fontSize: 48, color: 'var(--primary)' }}>
                    picture_as_pdf
                  </span>
                  <h3>PDF Ready for Viewing</h3>
                  <p>Your browser is blocking embedded PDF display. You can download or open in a new tab.</p>
                  <button type="button" className="btn btn-primary" onClick={handleDownload}>
                    Download PDF ({item.sizeLabel})
                  </button>
                </div>
              </iframe>
            </object>
          </div>
        )}

        {/* ========================================================================= */}
        {/* FORMAT 4: Interactive CSV / Spreadsheet Viewer */}
        {/* ========================================================================= */}
        {isSpreadsheet && parsedCsv && (
          <div className="proj-doc-spreadsheet-container">
            <div className="docs-spreadsheet-toolbar">
              <div className="docs-table-search-wrap">
                <span className="material-symbols-outlined" style={{ fontSize: 16, color: 'var(--on-surface-variant)' }}>
                  search
                </span>
                <input
                  type="search"
                  className="docs-table-search-input"
                  placeholder="Filter rows in spreadsheet..."
                  value={csvSearch}
                  onChange={(e) => setCsvSearch(e.target.value)}
                />
              </div>
              <div className="docs-table-stats">
                <span>
                  Showing {filteredCsvRows.length} of {parsedCsv.rows.length} rows · {parsedCsv.headers.length} columns
                </span>
              </div>
            </div>

            <div className="proj-doc-table-scroll">
              <table className="docs-data-table">
                <thead>
                  <tr>
                    <th className="docs-th-index">#</th>
                    {parsedCsv.headers.map((h, i) => (
                      <th key={i}>{h || `Col ${i + 1}`}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredCsvRows.length === 0 ? (
                    <tr>
                      <td colSpan={parsedCsv.headers.length + 1} className="docs-td-empty">
                        No rows found matching "{csvSearch}".
                      </td>
                    </tr>
                  ) : (
                    filteredCsvRows.map((row, rIdx) => (
                      <tr key={rIdx}>
                        <td className="docs-td-index">{rIdx + 1}</td>
                        {row.map((cell, cIdx) => (
                          <td key={cIdx}>{cell}</td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* FORMAT 5: High-Res Image Showcase */}
        {/* ========================================================================= */}
        {isImage && item?.dataUrl && (
          <div className="proj-doc-image-container">
            <div className="docs-image-toolbar">
              <button
                type="button"
                className="docs-img-tool-btn"
                onClick={() => setZoomLevel((z) => Math.min(z + 0.25, 3))}
                title="Zoom in"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>zoom_in</span>
              </button>
              <span className="docs-zoom-badge">{Math.round(zoomLevel * 100)}%</span>
              <button
                type="button"
                className="docs-img-tool-btn"
                onClick={() => setZoomLevel((z) => Math.max(z - 0.25, 0.5))}
                title="Zoom out"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>zoom_out</span>
              </button>
              <button
                type="button"
                className="docs-img-tool-btn"
                onClick={() => setZoomLevel(1)}
                title="Reset to 100%"
              >
                1:1
              </button>
            </div>

            <div className="proj-doc-image-canvas">
              <img
                src={item.dataUrl}
                alt={item.title || item.fileName || 'Document Image'}
                style={{ transform: `scale(${zoomLevel})` }}
              />
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* FORMAT 6: Code & Syntax Viewer */}
        {/* ========================================================================= */}
        {isCodeOrMarkup && (
          <div className="proj-doc-code-container">
            <div className="docs-code-toolbar">
              <span className="docs-code-lang-badge">
                {ext ? `.${ext.toUpperCase()}` : 'SOURCE'} · {codeLines.length} lines · {item?.sizeLabel || ''}
              </span>
              <div className="docs-code-actions">
                <button
                  type="button"
                  className="docs-code-action-btn"
                  onClick={() => setWrapCode(!wrapCode)}
                >
                  {wrapCode ? 'Wrap: On' : 'Wrap: Off'}
                </button>
                <button
                  type="button"
                  className="docs-code-action-btn"
                  onClick={() => handleCopyText(rawTextContent)}
                >
                  <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
                    {copiedNotification ? 'check' : 'content_copy'}
                  </span>
                  <span>{copiedNotification ? 'Copied Code' : 'Copy Code'}</span>
                </button>
              </div>
            </div>

            <div className={`docs-code-wrapper ${wrapCode ? 'is-wrapped' : 'is-scrolling'}`}>
              <div className="docs-code-lines-gutter" aria-hidden="true">
                {codeLines.map((_, i) => (
                  <span key={i}>{i + 1}</span>
                ))}
              </div>
              <pre className="docs-code-content">
                <code>{rawTextContent || 'Empty file.'}</code>
              </pre>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* FORMAT 7: External Linked Asset */}
        {/* ========================================================================= */}
        {isLink && (
          <div className="proj-doc-link-card">
            <span className="material-symbols-outlined" style={{ fontSize: 52, color: 'var(--primary)' }}>
              {item.service === 'Figma'
                ? 'design_services'
                : item.service === 'Spreadsheet'
                ? 'table_chart'
                : item.service === 'GitHub'
                ? 'code'
                : 'link'}
            </span>
            <h2 style={{ fontFamily: 'var(--font-display, Newsreader, serif)', fontSize: '2rem', margin: '14px 0 6px' }}>
              {item.title}
            </h2>
            <p className="proj-doc-link-url">{item.url}</p>
            {item.note && <div className="docs-link-note">"{item.note}"</div>}
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary"
              style={{ marginTop: 20 }}
            >
              Open in {item.service || 'External App'}
              <span className="material-symbols-outlined" style={{ fontSize: 16, marginLeft: 6 }}>
                open_in_new
              </span>
            </a>
          </div>
        )}

        {/* ========================================================================= */}
        {/* FORMAT 8: Binary Fallback */}
        {/* ========================================================================= */}
        {!isDoc && !isWord && !isPdf && !isImage && !isSpreadsheet && !isCodeOrMarkup && !isLink && (
          <div className="proj-doc-fallback-card">
            <span className="material-symbols-outlined" style={{ fontSize: 52, color: 'var(--primary)' }}>
              attach_file
            </span>
            <h2 style={{ fontFamily: 'var(--font-display, Newsreader, serif)', fontSize: '1.8rem', margin: '12px 0 6px' }}>
              {item.fileName || item.title}
            </h2>
            <p style={{ color: 'var(--on-surface-variant)', fontSize: '0.9rem' }}>
              {item.mimeType || 'Binary file'} · {item.sizeLabel || ''}
            </p>
            <p style={{ maxWidth: 440, color: 'var(--on-surface-variant)', margin: '16px auto' }}>
              This file format cannot be rendered directly in the web reader. Download the file to view it in your system viewer.
            </p>
            <button type="button" className="btn btn-primary" onClick={handleDownload}>
              <span className="material-symbols-outlined" style={{ fontSize: 18 }}>download</span>
              Download File ({item.sizeLabel})
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
