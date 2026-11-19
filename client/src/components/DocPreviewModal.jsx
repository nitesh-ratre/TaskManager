import { useEffect, useMemo, useState } from 'react';
import mammoth from 'mammoth/mammoth.browser.js';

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

  // Simple CSV delimiter detection (comma vs tab vs semicolon)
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

export function DocPreviewModal({
  item,
  folders = [],
  onClose,
  onEditDoc,
  onDownloadFile,
  onDeleteItem,
  onMoveToFolder,
}) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [copiedCode, setCopiedCode] = useState(false);
  const [csvSearch, setCsvSearch] = useState('');
  const [wrapCode, setWrapCode] = useState(true);

  if (!item) return null;

  const mime = String(item.mimeType || '').toLowerCase();
  const ext = String(item.fileName || item.title || '')
    .split('.')
    .pop()
    ?.toLowerCase();

  const isPdf = item.kind === 'file' && (mime.includes('pdf') || ext === 'pdf');
  const isImage = item.kind === 'file' && (mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'svg', 'gif', 'webp'].includes(ext));
  const isSpreadsheet = item.kind === 'file' && (mime.includes('csv') || mime.includes('sheet') || ['csv', 'tsv'].includes(ext));
  const isDocx =
    item.kind === 'file' &&
    (ext === 'docx' ||
      ext === 'doc' ||
      mime.includes('wordprocessingml') ||
      mime.includes('officedocument.word') ||
      mime.includes('msword'));
  const isCodeOrMarkup =
    item.kind === 'file' &&
    (mime.startsWith('text/') ||
      mime.includes('json') ||
      mime.includes('javascript') ||
      ['js', 'jsx', 'ts', 'tsx', 'html', 'css', 'json', 'md', 'py', 'sh', 'sql', 'yaml', 'yml', 'xml'].includes(ext));

  // DOCX parsing state
  const [docxHtml, setDocxHtml] = useState('');
  const [docxLoading, setDocxLoading] = useState(false);
  const [docxError, setDocxError] = useState(null);
  const [copiedDocx, setCopiedDocx] = useState(false);

  useEffect(() => {
    if (!isDocx || !item.dataUrl) return;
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
          setDocxError('Could not convert Word document formatting.');
          setDocxLoading(false);
        });
    } catch (err) {
      console.warn('DOCX decode error:', err);
      setDocxError('Unable to decode document data.');
      setDocxLoading(false);
    }
  }, [item.dataUrl, isDocx]);

  // Extract raw text for text/code/csv
  const rawTextContent = useMemo(() => {
    if (item.kind === 'file' && item.dataUrl && (isSpreadsheet || isCodeOrMarkup)) {
      return decodeText(item.dataUrl);
    }
    return '';
  }, [item, isSpreadsheet, isCodeOrMarkup]);

  // CSV parsing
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

  // Code line numbers
  const codeLines = useMemo(() => {
    if (!isCodeOrMarkup || !rawTextContent) return [];
    return rawTextContent.split('\n');
  }, [isCodeOrMarkup, rawTextContent]);

  function handleCopyCode() {
    if (!rawTextContent) return;
    navigator.clipboard.writeText(rawTextContent).then(() => {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    });
  }

  function handleCopyDocx() {
    if (!docxHtml) return;
    const tempEl = document.createElement('div');
    tempEl.innerHTML = docxHtml;
    const text = tempEl.innerText || tempEl.textContent || '';
    navigator.clipboard.writeText(text).then(() => {
      setCopiedDocx(true);
      setTimeout(() => setCopiedDocx(false), 2000);
    });
  }

  function handleOpenInNewTab() {
    if (item.dataUrl) {
      const win = window.open();
      if (win) {
        if (isPdf) {
          win.document.write(
            `<title>${item.title || 'Document'}</title><iframe src="${item.dataUrl}" style="border:none;width:100vw;height:100vh;margin:0;padding:0;"></iframe>`
          );
        } else {
          win.location.href = item.dataUrl;
        }
      }
    } else if (item.url) {
      window.open(item.url, '_blank', 'noopener,noreferrer');
    }
  }

  return (
    <div className="routine-modal-overlay" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="doc-preview-modal-title">
      <div
        className={`routine-modal-card docs-reader-modal ${isExpanded ? 'is-expanded-modal' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="routine-modal-header docs-reader-header">
          <div className="docs-reader-title-wrap">
            <div className="docs-preview-kind-pill">
              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>
                {isPdf
                  ? 'picture_as_pdf'
                  : isDocx
                  ? 'article'
                  : isImage
                  ? 'image'
                  : isSpreadsheet
                  ? 'table_chart'
                  : isCodeOrMarkup
                  ? 'code'
                  : item.kind === 'link'
                  ? 'link'
                  : 'description'}
              </span>
              <span>
                {isPdf
                  ? 'PDF Document'
                  : isDocx
                  ? 'Word Document (.DOCX)'
                  : isImage
                  ? 'Image'
                  : isSpreadsheet
                  ? 'Spreadsheet / CSV'
                  : isCodeOrMarkup
                  ? `${ext?.toUpperCase() || 'Code'} File`
                  : item.kind === 'link'
                  ? item.service || 'External Link'
                  : 'WorkBoard Doc'}
              </span>
            </div>
            <h2 id="doc-preview-modal-title" className="routine-modal-title docs-reader-title">
              {item.title || item.fileName || 'Untitled Document'}
            </h2>
            <div className="docs-reader-meta">
              <span>By {item.author || 'Team Member'}</span>
              <span>·</span>
              <span>{item.updatedLabel || 'Recently'}</span>
              {item.sizeLabel && (
                <>
                  <span>·</span>
                  <span>{item.sizeLabel}</span>
                </>
              )}
            </div>
          </div>

          {/* Quick Header Actions */}
          <div className="docs-reader-header-actions">
            {(isPdf || isSpreadsheet || isCodeOrMarkup || isImage || isDocx) && (
              <button
                type="button"
                className="routine-row-action-btn docs-action-icon-btn"
                onClick={() => setIsExpanded(!isExpanded)}
                title={isExpanded ? 'Collapse viewer' : 'Expand full-width'}
                aria-label={isExpanded ? 'Collapse' : 'Expand'}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                  {isExpanded ? 'close_fullscreen' : 'open_in_full'}
                </span>
              </button>
            )}

            {(item.dataUrl || item.url) && (
              <button
                type="button"
                className="routine-row-action-btn docs-action-icon-btn"
                onClick={handleOpenInNewTab}
                title="Open in new window"
                aria-label="Open in new window"
              >
                <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                  open_in_new
                </span>
              </button>
            )}

            <button
              type="button"
              className="routine-row-action-btn docs-action-icon-btn"
              onClick={onClose}
              aria-label="Close preview"
              title="Close (Esc)"
            >
              <span className="material-symbols-outlined" style={{ fontSize: 20 }}>
                close
              </span>
            </button>
          </div>
        </div>

        {/* Multi-Format Viewer Body */}
        <div className="docs-reader-body">
          {/* FORMAT 1: WorkBoard Rich Doc */}
          {item.kind === 'doc' && (
            <div className="docs-reader-prose">
              {item.content?.trim() ? (
                <div
                  className="docs-rendered-html"
                  dangerouslySetInnerHTML={{ __html: item.content }}
                />
              ) : (
                <div className="docs-reader-empty-state">
                  <span className="material-symbols-outlined" style={{ fontSize: 36, color: 'var(--outline)' }}>
                    edit_note
                  </span>
                  <p>No content written yet. Click <strong>Edit Document</strong> to begin writing with Plate Editor.</p>
                </div>
              )}
            </div>
          )}

          {/* FORMAT 2: Embedded PDF Viewer */}
          {isPdf && item.dataUrl && (
            <div className="docs-pdf-container">
              <object
                data={item.dataUrl}
                type="application/pdf"
                className="docs-pdf-object"
                title={item.title}
              >
                <iframe
                  src={item.dataUrl}
                  className="docs-pdf-iframe"
                  title={item.title}
                >
                  <div className="docs-pdf-fallback">
                    <span className="material-symbols-outlined" style={{ fontSize: 40, color: 'var(--primary)' }}>
                      picture_as_pdf
                    </span>
                    <p>PDF preview is ready. If your browser blocks inline rendering, open or download below.</p>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => onDownloadFile?.(item)}
                    >
                      Download PDF ({item.sizeLabel})
                    </button>
                  </div>
                </iframe>
              </object>
            </div>
          )}

          {/* FORMAT 3: High-Res Image Viewer */}
          {isImage && item.dataUrl && (
            <div className="docs-image-viewer-wrap">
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

              <div className="docs-image-canvas">
                <img
                  src={item.dataUrl}
                  alt={item.title || 'Preview image'}
                  style={{ transform: `scale(${zoomLevel})` }}
                />
              </div>
            </div>
          )}

          {/* FORMAT 4: Interactive CSV / Spreadsheet Viewer */}
          {isSpreadsheet && parsedCsv && (
            <div className="docs-spreadsheet-container">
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

              <div className="docs-table-scroll-wrap">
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
                          No matching rows found for "{csvSearch}".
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

          {/* FORMAT 5: Code & Text Viewer */}
          {isCodeOrMarkup && (
            <div className="docs-code-container">
              <div className="docs-code-toolbar">
                <span className="docs-code-lang-badge">
                  {ext ? `.${ext}` : 'TEXT'} · {codeLines.length} lines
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
                    onClick={handleCopyCode}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
                      {copiedCode ? 'check' : 'content_copy'}
                    </span>
                    <span>{copiedCode ? 'Copied!' : 'Copy Code'}</span>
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

          {/* FORMAT 5.5: Microsoft Word (.DOCX) Document Viewer */}
          {isDocx && (
            <div className="docs-docx-container">
              <div className="docs-docx-toolbar">
                <span className="docs-docx-badge">
                  <span className="material-symbols-outlined" style={{ fontSize: 16 }}>article</span>
                  Microsoft Word (.docx) · Converted for preview
                </span>
                <div className="docs-docx-actions">
                  {docxHtml && (
                    <button
                      type="button"
                      className="docs-code-action-btn"
                      onClick={handleCopyDocx}
                      title="Copy full text content to clipboard"
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: 15 }}>
                        {copiedDocx ? 'check' : 'content_copy'}
                      </span>
                      <span>{copiedDocx ? 'Copied Text!' : 'Copy Text'}</span>
                    </button>
                  )}
                  {item.dataUrl && (
                    <button
                      type="button"
                      className="docs-code-action-btn"
                      onClick={() => onDownloadFile?.(item)}
                      title="Download original file"
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: 15 }}>download</span>
                      <span>Download DOCX</span>
                    </button>
                  )}
                </div>
              </div>

              {docxLoading && (
                <div className="docs-docx-loading">
                  <div className="docs-spinner" />
                  <p>Converting and rendering Word document...</p>
                </div>
              )}

              {docxError && (
                <div className="docs-reader-file-fallback">
                  <span className="material-symbols-outlined" style={{ fontSize: 48, color: 'var(--error)' }}>
                    error_outline
                  </span>
                  <div style={{ fontWeight: 600, fontSize: '1.1rem', marginTop: 8 }}>
                    Unable to Preview Document
                  </div>
                  <p style={{ maxWidth: 420, color: 'var(--on-surface-variant)', marginTop: 8 }}>
                    {docxError} You can still download the original document to view it in Microsoft Word or LibreOffice.
                  </p>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    style={{ marginTop: 12 }}
                    onClick={() => onDownloadFile?.(item)}
                  >
                    <span className="material-symbols-outlined" style={{ fontSize: 16 }}>download</span>
                    Download {item.fileName || 'Document'}
                  </button>
                </div>
              )}

              {!docxLoading && !docxError && (
                <div className="docs-docx-paper-wrapper">
                  <article
                    className="docs-docx-paper-sheet"
                    dangerouslySetInnerHTML={{ __html: docxHtml }}
                  />
                </div>
              )}
            </div>
          )}

          {/* FORMAT 6: External Linked Asset */}
          {item.kind === 'link' && (
            <div className="docs-external-link-card">
              <span className="material-symbols-outlined" style={{ fontSize: 44, color: 'var(--primary)' }}>
                {item.service === 'Figma'
                  ? 'design_services'
                  : item.service === 'Spreadsheet'
                  ? 'table_chart'
                  : item.service === 'GitHub'
                  ? 'code'
                  : 'description'}
              </span>
              <h3>{item.title}</h3>
              <p className="docs-link-destination">{item.url}</p>
              {item.note && <div className="docs-link-note">"{item.note}"</div>}
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary btn-sm"
                style={{ marginTop: 12 }}
              >
                Open in {item.service || 'External App'}
                <span className="material-symbols-outlined" style={{ fontSize: 16, marginLeft: 6 }}>
                  open_in_new
                </span>
              </a>
            </div>
          )}

          {/* FORMAT 7: Fallback Binary File */}
          {!isPdf && !isImage && !isSpreadsheet && !isCodeOrMarkup && !isDocx && item.kind === 'file' && (
            <div className="docs-reader-file-fallback">
              <span className="material-symbols-outlined" style={{ fontSize: 48, color: 'var(--primary)' }}>
                attach_file
              </span>
              <div style={{ fontWeight: 600, fontSize: '1.1rem', marginTop: 8 }}>
                {item.fileName || item.title}
              </div>
              <div style={{ fontSize: '0.85rem', color: 'var(--on-surface-variant)', marginTop: 4 }}>
                {item.mimeType || 'Binary file'} · {item.sizeLabel || ''}
              </div>
              <p style={{ maxWidth: 420, color: 'var(--on-surface-variant)', marginTop: 12 }}>
                This file format cannot be rendered directly in the web reader. You can download it to view in your system viewer.
              </p>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={{ marginTop: 12 }}
                onClick={() => onDownloadFile?.(item)}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>download</span>
                Download File ({item.sizeLabel})
              </button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="routine-modal-footer docs-reader-footer">
          {folders.length > 0 && (
            <div className="docs-move-folder-wrap">
              <label htmlFor="moveFolderSelect">Folder:</label>
              <select
                id="moveFolderSelect"
                className="routine-form-select docs-move-select"
                value={item.folderId || ''}
                onChange={(e) => onMoveToFolder?.(item, e.target.value)}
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

          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginLeft: 'auto' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ color: 'var(--error)' }}
              onClick={() => onDeleteItem?.(item)}
            >
              Delete
            </button>

            {item.kind === 'doc' && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onEditDoc?.(item)}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>edit</span>
                Edit Document
              </button>
            )}

            {item.kind === 'file' && item.dataUrl && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onDownloadFile?.(item)}
              >
                <span className="material-symbols-outlined" style={{ fontSize: 16 }}>download</span>
                Download
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
