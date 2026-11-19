import { useEffect, useMemo, useRef, useState } from 'react';

const SLASH_COMMANDS = [
  { id: 'h1', title: 'Heading 1', desc: 'Large section heading', icon: 'format_h1', shortcut: '#' },
  { id: 'h2', title: 'Heading 2', desc: 'Medium section heading', icon: 'format_h2', shortcut: '##' },
  { id: 'h3', title: 'Heading 3', desc: 'Small subsection title', icon: 'format_size', shortcut: '###' },
  { id: 'bullet', title: 'Bullet List', desc: 'Unordered bullet points', icon: 'format_list_bulleted', shortcut: '-' },
  { id: 'number', title: 'Numbered List', desc: 'Ordered step-by-step list', icon: 'format_list_numbered', shortcut: '1.' },
  { id: 'todo', title: 'To-Do / Checklist', desc: 'Interactive task with checkbox', icon: 'check_box', shortcut: '[]' },
  { id: 'callout-info', title: 'Info Callout', desc: 'Helpful note or explanation', icon: 'info', shortcut: '💡' },
  { id: 'callout-tip', title: 'Tip Callout', desc: 'Pro-tip or recommended action', icon: 'lightbulb', shortcut: '✨' },
  { id: 'callout-warning', title: 'Warning Callout', desc: 'Important caveat or caution', icon: 'warning', shortcut: '⚠️' },
  { id: 'callout-success', title: 'Success Callout', desc: 'Positive note or milestone', icon: 'check_circle', shortcut: '✅' },
  { id: 'table', title: 'Table', desc: 'Simple 3x3 editable data table', icon: 'table_chart', shortcut: '' },
  { id: 'quote', title: 'Blockquote', desc: 'Editorial pullquote or citation', icon: 'format_quote', shortcut: '>' },
  { id: 'code', title: 'Code Block', desc: 'Preformatted code snippet', icon: 'code', shortcut: '```' },
  { id: 'divider', title: 'Divider', desc: 'Horizontal line separator', icon: 'horizontal_rule', shortcut: '---' },
];

const HIGHLIGHT_COLORS = [
  { label: 'Default (None)', color: 'transparent', text: '#191c1a' },
  { label: 'Pastel Yellow', color: '#fef08a', text: '#713f12' },
  { label: 'Pastel Green', color: '#bbf7d0', text: '#14532d' },
  { label: 'Pastel Blue', color: '#bfdbfe', text: '#1e3a8a' },
  { label: 'Pastel Coral', color: '#fed7aa', text: '#7c2d12' },
  { label: 'Pastel Rose', color: '#fecdd3', text: '#881337' },
];

const TEXT_COLORS = [
  { label: 'Default Charcoal', color: 'inherit' },
  { label: 'Forest Green', color: '#006946' },
  { label: 'Amber Bronze', color: '#825500' },
  { label: 'Ocean Blue', color: '#1d4ed8' },
  { label: 'Crimson Red', color: '#b91c1c' },
  { label: 'Muted Slate', color: '#55665a' },
];

export function PlateDocEditor({
  value = '',
  onChange,
  placeholder = 'Type / for commands or start writing your document...',
  minHeight = '420px',
  focusMode = false,
  onToggleFocusMode,
}) {
  const editorRef = useRef(null);
  const isInternalChangeRef = useRef(false);

  // Active marks state
  const [activeMarks, setActiveMarks] = useState({
    bold: false,
    italic: false,
    underline: false,
    strikeThrough: false,
    unorderedList: false,
    orderedList: false,
    block: 'p',
  });

  const [stats, setStats] = useState({ words: 0, chars: 0 });

  // Floating Slash Command Palette state
  const [slashMenu, setSlashMenu] = useState({
    isOpen: false,
    query: '',
    selectedIndex: 0,
    coords: { top: 0, left: 0 },
  });

  // Floating Bubble Selection Menu state
  const [bubbleMenu, setBubbleMenu] = useState({
    isOpen: false,
    coords: { top: 0, left: 0 },
  });

  // Color picker popover state
  const [colorPickerOpen, setColorPickerOpen] = useState(false);
  const [insertDropdownOpen, setInsertDropdownOpen] = useState(false);

  // Link popover state
  const [linkInputOpen, setLinkInputOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const savedSelectionRangeRef = useRef(null);

  // Sync external value when needed
  useEffect(() => {
    if (!editorRef.current) return;
    if (isInternalChangeRef.current) {
      isInternalChangeRef.current = false;
      return;
    }
    const currentHtml = editorRef.current.innerHTML;
    const nextHtml = value || '';
    if (currentHtml !== nextHtml) {
      editorRef.current.innerHTML = nextHtml;
      updateStats();
    }
  }, [value]);

  // Click listener for interactive checklist boxes inside the editor canvas
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;

    function handleEditorClick(e) {
      // If clicking directly on an input checkbox inside a todo item
      if (e.target && e.target.tagName === 'INPUT' && e.target.type === 'checkbox') {
        const item = e.target.closest('.plate-todo-item');
        if (item) {
          if (e.target.checked) {
            item.classList.add('is-completed');
            item.setAttribute('data-completed', 'true');
          } else {
            item.classList.remove('is-completed');
            item.removeAttribute('data-completed');
          }
          handleInput();
        }
      }
    }

    el.addEventListener('click', handleEditorClick);
    return () => el.removeEventListener('click', handleEditorClick);
  }, []);

  function updateStats() {
    if (!editorRef.current) return;
    const text = editorRef.current.innerText || '';
    const clean = text.trim();
    const words = clean ? clean.split(/\s+/).length : 0;
    const chars = clean.length;
    setStats({ words, chars });
  }

  function handleInput() {
    if (!editorRef.current) return;
    isInternalChangeRef.current = true;
    const html = editorRef.current.innerHTML;
    onChange?.(html);
    updateStats();
    checkActiveStates();
  }

  function checkActiveStates() {
    try {
      const bold = document.queryCommandState('bold');
      const italic = document.queryCommandState('italic');
      const underline = document.queryCommandState('underline');
      const strikeThrough = document.queryCommandState('strikeThrough');
      const unorderedList = document.queryCommandState('insertUnorderedList');
      const orderedList = document.queryCommandState('insertOrderedList');

      let block = 'p';
      const selection = window.getSelection();
      if (selection && selection.rangeCount > 0) {
        let node = selection.getRangeAt(0).startContainer;
        if (node.nodeType === 3) node = node.parentNode;
        while (node && node !== editorRef.current && node !== document.body) {
          const tag = node.nodeName.toLowerCase();
          if (['h1', 'h2', 'h3', 'blockquote', 'pre'].includes(tag)) {
            block = tag;
            break;
          }
          node = node.parentNode;
        }
      }

      setActiveMarks({
        bold,
        italic,
        underline,
        strikeThrough,
        unorderedList,
        orderedList,
        block,
      });

      // Update Bubble Menu
      updateBubbleMenu(selection);
    } catch {
      // Ignore errors when outside selection
    }
  }

  function updateBubbleMenu(selection) {
    if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
      setBubbleMenu((prev) => (prev.isOpen ? { ...prev, isOpen: false } : prev));
      return;
    }

    const range = selection.getRangeAt(0);
    // Ensure selection is inside editor
    if (!editorRef.current?.contains(range.commonAncestorContainer)) {
      setBubbleMenu((prev) => (prev.isOpen ? { ...prev, isOpen: false } : prev));
      return;
    }

    const rect = range.getBoundingClientRect();
    if (rect.width > 0) {
      setBubbleMenu({
        isOpen: true,
        coords: {
          top: Math.max(10, rect.top - 46 + window.scrollY),
          left: Math.max(16, rect.left + rect.width / 2),
        },
      });
    }
  }

  function execCmd(command, val = null) {
    if (!editorRef.current) return;
    editorRef.current.focus();
    document.execCommand(command, false, val);
    handleInput();
  }

  function handleFormatBlock(blockTag) {
    if (!editorRef.current) return;
    editorRef.current.focus();
    if (activeMarks.block === blockTag) {
      document.execCommand('formatBlock', false, '<p>');
    } else {
      document.execCommand('formatBlock', false, `<${blockTag}>`);
    }
    handleInput();
  }

  // Insert Rich Blocks
  function insertTodoItem(defaultText = 'New checklist item') {
    if (!editorRef.current) return;
    editorRef.current.focus();
    const html = `
      <div class="plate-todo-item" data-type="todo">
        <input type="checkbox" />
        <span class="plate-todo-text">${defaultText}</span>
      </div>
      <p><br/></p>
    `;
    document.execCommand('insertHTML', false, html);
    handleInput();
  }

  function insertCallout(type = 'info', defaultText = 'Note something important here...') {
    if (!editorRef.current) return;
    editorRef.current.focus();
    const icons = {
      info: '💡',
      tip: '✨',
      warning: '⚠️',
      success: '✅',
    };
    const titles = {
      info: 'Note',
      tip: 'Pro Tip',
      warning: 'Warning',
      success: 'Milestone',
    };
    const html = `
      <div class="plate-callout plate-callout-${type}">
        <div class="plate-callout-header">
          <span class="plate-callout-icon">${icons[type] || '💡'}</span>
          <span class="plate-callout-title">${titles[type] || 'Note'}</span>
        </div>
        <div class="plate-callout-body">
          <p>${defaultText}</p>
        </div>
      </div>
      <p><br/></p>
    `;
    document.execCommand('insertHTML', false, html);
    handleInput();
  }

  function insertTable() {
    if (!editorRef.current) return;
    editorRef.current.focus();
    const html = `
      <table class="plate-table">
        <thead>
          <tr>
            <th>Item / Column 1</th>
            <th>Category / Column 2</th>
            <th>Status / Column 3</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Example row 1</td>
            <td>General</td>
            <td>Active</td>
          </tr>
          <tr>
            <td>Example row 2</td>
            <td>Technical</td>
            <td>Pending</td>
          </tr>
          <tr>
            <td>Example row 3</td>
            <td>Review</td>
            <td>Done</td>
          </tr>
        </tbody>
      </table>
      <p><br/></p>
    `;
    document.execCommand('insertHTML', false, html);
    handleInput();
  }

  function insertCodeBlock(sampleCode = '// Enter your code snippet here') {
    if (!editorRef.current) return;
    editorRef.current.focus();
    const html = `
      <pre class="plate-code-block"><code>${sampleCode}</code></pre>
      <p><br/></p>
    `;
    document.execCommand('insertHTML', false, html);
    handleInput();
  }

  function applyHighlightColor(color, textColor = 'inherit') {
    if (!editorRef.current) return;
    editorRef.current.focus();
    if (color === 'transparent') {
      document.execCommand('removeFormat', false, null);
    } else {
      document.execCommand('hiliteColor', false, color);
      if (textColor !== 'inherit') {
        document.execCommand('foreColor', false, textColor);
      }
    }
    setColorPickerOpen(false);
    handleInput();
  }

  function applyTextColor(color) {
    if (!editorRef.current) return;
    editorRef.current.focus();
    document.execCommand('foreColor', false, color);
    setColorPickerOpen(false);
    handleInput();
  }

  // Link management
  function openLinkInput() {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      savedSelectionRangeRef.current = sel.getRangeAt(0).cloneRange();
    }
    setLinkUrl('');
    setLinkInputOpen(true);
  }

  function submitLink(e) {
    e?.preventDefault();
    if (!linkUrl.trim()) {
      setLinkInputOpen(false);
      return;
    }
    const cleanUrl = linkUrl.startsWith('http://') || linkUrl.startsWith('https://')
      ? linkUrl
      : `https://${linkUrl}`;

    if (savedSelectionRangeRef.current) {
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(savedSelectionRangeRef.current);
      document.execCommand('createLink', false, cleanUrl);
      handleInput();
    }
    setLinkInputOpen(false);
  }

  // Execute a slash command
  function executeSlashCommand(cmdId) {
    setSlashMenu({ isOpen: false, query: '', selectedIndex: 0, coords: { top: 0, left: 0 } });

    // Clean up slash text before cursor
    const selection = window.getSelection();
    if (selection && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);
      let node = range.startContainer;
      if (node && node.nodeType === 3) {
        const text = node.textContent;
        const slashIdx = text.lastIndexOf('/');
        if (slashIdx !== -1) {
          node.textContent = text.slice(0, slashIdx);
        }
      }
    }

    switch (cmdId) {
      case 'h1':
        handleFormatBlock('h1');
        break;
      case 'h2':
        handleFormatBlock('h2');
        break;
      case 'h3':
        handleFormatBlock('h3');
        break;
      case 'bullet':
        execCmd('insertUnorderedList');
        break;
      case 'number':
        execCmd('insertOrderedList');
        break;
      case 'todo':
        insertTodoItem();
        break;
      case 'callout-info':
        insertCallout('info');
        break;
      case 'callout-tip':
        insertCallout('tip');
        break;
      case 'callout-warning':
        insertCallout('warning');
        break;
      case 'callout-success':
        insertCallout('success');
        break;
      case 'table':
        insertTable();
        break;
      case 'quote':
        handleFormatBlock('blockquote');
        break;
      case 'code':
        insertCodeBlock();
        break;
      case 'divider':
        execCmd('insertHorizontalRule');
        break;
      default:
        break;
    }
  }

  // Filtered slash commands based on query
  const filteredCommands = useMemo(() => {
    if (!slashMenu.isOpen) return [];
    const q = slashMenu.query.toLowerCase().trim();
    if (!q) return SLASH_COMMANDS;
    return SLASH_COMMANDS.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.desc.toLowerCase().includes(q) ||
        c.id.includes(q) ||
        c.shortcut.includes(q)
    );
  }, [slashMenu.isOpen, slashMenu.query]);

  function handleKeyDown(e) {
    // If Slash Menu is Open, intercept arrows, Enter, Escape
    if (slashMenu.isOpen) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSlashMenu((prev) => ({
          ...prev,
          selectedIndex: (prev.selectedIndex + 1) % Math.max(1, filteredCommands.length),
        }));
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSlashMenu((prev) => ({
          ...prev,
          selectedIndex:
            (prev.selectedIndex - 1 + filteredCommands.length) % Math.max(1, filteredCommands.length),
        }));
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        if (filteredCommands[slashMenu.selectedIndex]) {
          executeSlashCommand(filteredCommands[slashMenu.selectedIndex].id);
        } else {
          setSlashMenu((prev) => ({ ...prev, isOpen: false }));
        }
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setSlashMenu((prev) => ({ ...prev, isOpen: false }));
        return;
      }
      if (e.key === 'Backspace' && slashMenu.query.length === 0) {
        setSlashMenu((prev) => ({ ...prev, isOpen: false }));
      }
    }

    // Markdown triggers on Space or Enter
    if (e.key === ' ' || e.key === 'Enter') {
      const selection = window.getSelection();
      if (selection && selection.rangeCount > 0) {
        const range = selection.getRangeAt(0);
        let node = range.startContainer;

        // Check if inside a checklist item on Enter
        if (e.key === 'Enter') {
          let parent = node.nodeType === 3 ? node.parentNode : node;
          const todoItem = parent?.closest('.plate-todo-item');
          if (todoItem) {
            e.preventDefault();
            const textEl = todoItem.querySelector('.plate-todo-text');
            // If empty, convert back to paragraph
            if (!textEl || !textEl.textContent.trim()) {
              const p = document.createElement('p');
              p.innerHTML = '<br/>';
              todoItem.parentNode.replaceChild(p, todoItem);
              const newRange = document.createRange();
              newRange.selectNodeContents(p);
              selection.removeAllRanges();
              selection.addRange(newRange);
            } else {
              // Create next todo item
              const nextItem = document.createElement('div');
              nextItem.className = 'plate-todo-item';
              nextItem.setAttribute('data-type', 'todo');
              nextItem.innerHTML = '<input type="checkbox" /><span class="plate-todo-text"><br/></span>';
              todoItem.parentNode.insertBefore(nextItem, todoItem.nextSibling);
              const textSpan = nextItem.querySelector('.plate-todo-text');
              const newRange = document.createRange();
              newRange.setStart(textSpan, 0);
              newRange.collapse(true);
              selection.removeAllRanges();
              selection.addRange(newRange);
            }
            handleInput();
            return;
          }
        }

        if (node && node.nodeType === 3) {
          const text = node.textContent.slice(0, range.startOffset);

          // Headings
          if (text === '#' && e.key === ' ') {
            e.preventDefault();
            node.textContent = node.textContent.slice(range.startOffset);
            document.execCommand('formatBlock', false, '<h1>');
            handleInput();
            return;
          }
          if (text === '##' && e.key === ' ') {
            e.preventDefault();
            node.textContent = node.textContent.slice(range.startOffset);
            document.execCommand('formatBlock', false, '<h2>');
            handleInput();
            return;
          }
          if (text === '###' && e.key === ' ') {
            e.preventDefault();
            node.textContent = node.textContent.slice(range.startOffset);
            document.execCommand('formatBlock', false, '<h3>');
            handleInput();
            return;
          }

          // Lists
          if ((text === '-' || text === '*') && e.key === ' ') {
            e.preventDefault();
            node.textContent = node.textContent.slice(range.startOffset);
            document.execCommand('insertUnorderedList', false, null);
            handleInput();
            return;
          }
          if (text === '1.' && e.key === ' ') {
            e.preventDefault();
            node.textContent = node.textContent.slice(range.startOffset);
            document.execCommand('insertOrderedList', false, null);
            handleInput();
            return;
          }

          // Checklist Markdown: [] or [ ]
          if ((text === '[]' || text === '[ ]') && e.key === ' ') {
            e.preventDefault();
            node.textContent = node.textContent.slice(range.startOffset);
            insertTodoItem('Task item');
            return;
          }

          // Quote
          if (text === '>' && e.key === ' ') {
            e.preventDefault();
            node.textContent = node.textContent.slice(range.startOffset);
            document.execCommand('formatBlock', false, '<blockquote>');
            handleInput();
            return;
          }

          // Code block: ```
          if (text === '```' && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            node.textContent = node.textContent.slice(range.startOffset);
            insertCodeBlock();
            return;
          }

          // Horizontal rule: ---
          if (text === '---' && e.key === ' ') {
            e.preventDefault();
            node.textContent = node.textContent.slice(range.startOffset);
            document.execCommand('insertHorizontalRule', false, null);
            handleInput();
            return;
          }
        }
      }
    }

    // Slash command trigger detection
    if (e.key === '/') {
      setTimeout(() => {
        const selection = window.getSelection();
        if (selection && selection.rangeCount > 0) {
          const rect = selection.getRangeAt(0).getBoundingClientRect();
          setSlashMenu({
            isOpen: true,
            query: '',
            selectedIndex: 0,
            coords: {
              top: rect.bottom + window.scrollY + 6,
              left: Math.max(16, rect.left + window.scrollX),
            },
          });
        }
      }, 10);
    } else if (slashMenu.isOpen && e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
      setSlashMenu((prev) => ({
        ...prev,
        query: prev.query + e.key,
        selectedIndex: 0,
      }));
    }

    // Backspace at the start of a nested list item or empty checklist item
    if (e.key === 'Backspace') {
      const selection = window.getSelection();
      if (selection && selection.rangeCount > 0 && selection.isCollapsed) {
        const range = selection.getRangeAt(0);
        if (range.startOffset === 0) {
          let node = range.startContainer;
          if (node.nodeType === 3) node = node.parentNode;

          // Checklist item: turn empty todo into paragraph
          const todoItem = node?.closest('.plate-todo-item');
          if (todoItem) {
            const textEl = todoItem.querySelector('.plate-todo-text');
            if (!textEl || !textEl.textContent.trim()) {
              e.preventDefault();
              const p = document.createElement('p');
              p.innerHTML = '<br/>';
              todoItem.parentNode.replaceChild(p, todoItem);
              const newRange = document.createRange();
              newRange.selectNodeContents(p);
              newRange.collapse(true);
              selection.removeAllRanges();
              selection.addRange(newRange);
              handleInput();
              return;
            }
          }

          // Nested list item (sub-point): outdent to parent level
          const li = node?.closest('li');
          if (li) {
            const parentList = li.parentElement;
            if (parentList && parentList.parentElement?.tagName === 'LI') {
              e.preventDefault();
              document.execCommand('outdent', false, null);
              handleInput();
              return;
            }
          }
        }
      }
    }

    // Tab key indent (Google Docs / MS Word behavior for lists & sub-points)
    if (e.key === 'Tab') {
      e.preventDefault();
      const selection = window.getSelection();
      if (selection && selection.rangeCount > 0) {
        const range = selection.getRangeAt(0);
        let node = range.startContainer;
        if (node.nodeType === 3) node = node.parentNode;

        // 1. Checklist item indent / outdent
        const todoItem = node?.closest('.plate-todo-item');
        if (todoItem) {
          const currentIndent = parseInt(todoItem.style.marginLeft || '0', 10);
          if (e.shiftKey) {
            todoItem.style.marginLeft = Math.max(0, currentIndent - 24) + 'px';
          } else {
            todoItem.style.marginLeft = Math.min(120, currentIndent + 24) + 'px';
          }
          handleInput();
          return;
        }

        // 2. Table cell navigation (Tab to next cell, Shift+Tab to previous)
        const cell = node?.closest('td, th');
        if (cell) {
          const table = cell.closest('table');
          const allCells = Array.from(table.querySelectorAll('th, td'));
          const currentIdx = allCells.indexOf(cell);
          if (currentIdx !== -1) {
            const nextIdx = e.shiftKey ? currentIdx - 1 : currentIdx + 1;
            if (nextIdx >= 0 && nextIdx < allCells.length) {
              const target = allCells[nextIdx];
              const newRange = document.createRange();
              newRange.selectNodeContents(target);
              newRange.collapse(false);
              selection.removeAllRanges();
              selection.addRange(newRange);
              return;
            }
          }
        }

        // 3. List item (li in ul or ol): Sub-point indent (Tab) or Outdent (Shift+Tab)
        const li = node?.closest('li');
        if (li) {
          if (e.shiftKey) {
            document.execCommand('outdent', false, null);
          } else {
            document.execCommand('indent', false, null);
          }
          handleInput();
          return;
        }

        // 4. Default outside lists
        if (e.shiftKey) {
          document.execCommand('outdent', false, null);
        } else {
          document.execCommand('insertText', false, '  ');
        }
        handleInput();
        return;
      }
    }
  }

  return (
    <div className={`plate-editor-container ${focusMode ? 'is-focus-mode' : ''}`}>
      {/* Top Fixed Ribbon Toolbar */}
      <div className="plate-toolbar" role="toolbar" aria-label="Document Formatting Controls">
        {/* Block Selector */}
        <div className="plate-toolbar-group">
          <button
            type="button"
            className={`plate-tool-btn plate-text-btn ${activeMarks.block === 'p' ? 'is-active' : ''}`}
            onClick={() => handleFormatBlock('p')}
            title="Normal Paragraph"
          >
            Body
          </button>
          <button
            type="button"
            className={`plate-tool-btn plate-text-btn ${activeMarks.block === 'h1' ? 'is-active' : ''}`}
            onClick={() => handleFormatBlock('h1')}
            title="Heading 1 (# + space)"
          >
            H1
          </button>
          <button
            type="button"
            className={`plate-tool-btn plate-text-btn ${activeMarks.block === 'h2' ? 'is-active' : ''}`}
            onClick={() => handleFormatBlock('h2')}
            title="Heading 2 (## + space)"
          >
            H2
          </button>
          <button
            type="button"
            className={`plate-tool-btn plate-text-btn ${activeMarks.block === 'h3' ? 'is-active' : ''}`}
            onClick={() => handleFormatBlock('h3')}
            title="Heading 3 (### + space)"
          >
            H3
          </button>
        </div>

        <div className="plate-toolbar-divider" />

        {/* Inline Formatting */}
        <div className="plate-toolbar-group">
          <button
            type="button"
            className={`plate-tool-btn ${activeMarks.bold ? 'is-active' : ''}`}
            onClick={() => execCmd('bold')}
            title="Bold (Ctrl+B)"
            aria-label="Bold"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>format_bold</span>
          </button>
          <button
            type="button"
            className={`plate-tool-btn ${activeMarks.italic ? 'is-active' : ''}`}
            onClick={() => execCmd('italic')}
            title="Italic (Ctrl+I)"
            aria-label="Italic"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>format_italic</span>
          </button>
          <button
            type="button"
            className={`plate-tool-btn ${activeMarks.underline ? 'is-active' : ''}`}
            onClick={() => execCmd('underline')}
            title="Underline (Ctrl+U)"
            aria-label="Underline"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>format_underlined</span>
          </button>
          <button
            type="button"
            className={`plate-tool-btn ${activeMarks.strikeThrough ? 'is-active' : ''}`}
            onClick={() => execCmd('strikeThrough')}
            title="Strikethrough"
            aria-label="Strikethrough"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>strikethrough_s</span>
          </button>
          <button
            type="button"
            className="plate-tool-btn"
            onClick={openLinkInput}
            title="Insert Link"
            aria-label="Insert Link"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>link</span>
          </button>

          {/* Color Highlight Picker Toggle */}
          <div className="plate-popover-anchor">
            <button
              type="button"
              className={`plate-tool-btn ${colorPickerOpen ? 'is-active' : ''}`}
              onClick={() => setColorPickerOpen(!colorPickerOpen)}
              title="Highlight & Text Color"
              aria-label="Colors"
            >
              <span className="material-symbols-outlined" style={{ fontSize: 18 }}>palette</span>
            </button>

            {colorPickerOpen && (
              <div className="plate-color-popover" onClick={(e) => e.stopPropagation()}>
                <div className="plate-popover-section-label">Highlight Background</div>
                <div className="plate-color-swatches">
                  {HIGHLIGHT_COLORS.map((c) => (
                    <button
                      key={c.label}
                      type="button"
                      className="plate-color-swatch-btn"
                      style={{ background: c.color, border: c.color === 'transparent' ? '1px dashed #999' : 'none' }}
                      onClick={() => applyHighlightColor(c.color, c.text)}
                      title={c.label}
                    />
                  ))}
                </div>

                <div className="plate-popover-section-label" style={{ marginTop: 10 }}>Text Color</div>
                <div className="plate-color-swatches">
                  {TEXT_COLORS.map((c) => (
                    <button
                      key={c.label}
                      type="button"
                      className="plate-color-swatch-btn"
                      style={{ background: c.color === 'inherit' ? '#111' : c.color }}
                      onClick={() => applyTextColor(c.color)}
                      title={c.label}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="plate-toolbar-divider" />

        {/* Lists & Task Items */}
        <div className="plate-toolbar-group">
          <button
            type="button"
            className={`plate-tool-btn ${activeMarks.unorderedList ? 'is-active' : ''}`}
            onClick={() => execCmd('insertUnorderedList')}
            title="Bulleted List (- + space)"
            aria-label="Bulleted List"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>format_list_bulleted</span>
          </button>
          <button
            type="button"
            className={`plate-tool-btn ${activeMarks.orderedList ? 'is-active' : ''}`}
            onClick={() => execCmd('insertOrderedList')}
            title="Numbered List (1. + space)"
            aria-label="Numbered List"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>format_list_numbered</span>
          </button>
          <button
            type="button"
            className="plate-tool-btn"
            onClick={() => insertTodoItem()}
            title="To-Do Checklist ([] + space)"
            aria-label="Checklist"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>check_box</span>
          </button>
          <button
            type="button"
            className="plate-tool-btn"
            onClick={() => execCmd('outdent')}
            title="Decrease Indent / Outdent (Shift+Tab)"
            aria-label="Decrease Indent"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>format_indent_decrease</span>
          </button>
          <button
            type="button"
            className="plate-tool-btn"
            onClick={() => execCmd('indent')}
            title="Increase Indent / Sub-point (Tab)"
            aria-label="Increase Indent"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>format_indent_increase</span>
          </button>
        </div>

        <div className="plate-toolbar-divider" />

        {/* Rich Inserts Dropdown (Callouts, Tables, Quotes, Code) */}
        <div className="plate-toolbar-group">
          <div className="plate-popover-anchor">
            <button
              type="button"
              className={`plate-tool-btn plate-insert-btn ${insertDropdownOpen ? 'is-active' : ''}`}
              onClick={() => setInsertDropdownOpen(!insertDropdownOpen)}
              title="Insert Rich Block"
            >
              <span className="material-symbols-outlined" style={{ fontSize: 17 }}>add_circle</span>
              <span style={{ fontSize: '0.8rem', fontWeight: 500 }}>Insert</span>
              <span className="material-symbols-outlined" style={{ fontSize: 14 }}>arrow_drop_down</span>
            </button>

            {insertDropdownOpen && (
              <div className="plate-dropdown-menu" onClick={() => setInsertDropdownOpen(false)}>
                <button type="button" className="plate-dropdown-item" onClick={() => insertCallout('info')}>
                  <span className="material-symbols-outlined" style={{ color: '#006946' }}>info</span>
                  <span>Info Callout Banner</span>
                </button>
                <button type="button" className="plate-dropdown-item" onClick={() => insertCallout('tip')}>
                  <span className="material-symbols-outlined" style={{ color: '#825500' }}>lightbulb</span>
                  <span>Tip Callout Banner</span>
                </button>
                <button type="button" className="plate-dropdown-item" onClick={() => insertCallout('warning')}>
                  <span className="material-symbols-outlined" style={{ color: '#b91c1c' }}>warning</span>
                  <span>Warning Banner</span>
                </button>
                <button type="button" className="plate-dropdown-item" onClick={insertTable}>
                  <span className="material-symbols-outlined" style={{ color: '#1d4ed8' }}>table_chart</span>
                  <span>3x3 Data Table</span>
                </button>
                <button type="button" className="plate-dropdown-item" onClick={() => handleFormatBlock('blockquote')}>
                  <span className="material-symbols-outlined">format_quote</span>
                  <span>Blockquote</span>
                </button>
                <button type="button" className="plate-dropdown-item" onClick={() => insertCodeBlock()}>
                  <span className="material-symbols-outlined">code</span>
                  <span>Code Block</span>
                </button>
                <button type="button" className="plate-dropdown-item" onClick={() => execCmd('insertHorizontalRule')}>
                  <span className="material-symbols-outlined">horizontal_rule</span>
                  <span>Divider Line</span>
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="plate-toolbar-divider" />

        {/* Alignment */}
        <div className="plate-toolbar-group">
          <button
            type="button"
            className="plate-tool-btn"
            onClick={() => execCmd('justifyLeft')}
            title="Align Left"
            aria-label="Align Left"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>format_align_left</span>
          </button>
          <button
            type="button"
            className="plate-tool-btn"
            onClick={() => execCmd('justifyCenter')}
            title="Align Center"
            aria-label="Align Center"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>format_align_center</span>
          </button>
          <button
            type="button"
            className="plate-tool-btn"
            onClick={() => execCmd('justifyRight')}
            title="Align Right"
            aria-label="Align Right"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>format_align_right</span>
          </button>
        </div>

        <div className="plate-toolbar-divider" />

        {/* History & Focus Mode */}
        <div className="plate-toolbar-group" style={{ marginLeft: 'auto' }}>
          <button
            type="button"
            className="plate-tool-btn"
            onClick={() => execCmd('undo')}
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>undo</span>
          </button>
          <button
            type="button"
            className="plate-tool-btn"
            onClick={() => execCmd('redo')}
            title="Redo (Ctrl+Y)"
            aria-label="Redo"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>redo</span>
          </button>
          {onToggleFocusMode && (
            <button
              type="button"
              className={`plate-tool-btn ${focusMode ? 'is-active' : ''}`}
              onClick={onToggleFocusMode}
              title={focusMode ? 'Exit Zen Mode' : 'Zen Focus Mode (Distraction-Free)'}
              aria-label="Focus Mode"
            >
              <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                {focusMode ? 'fullscreen_exit' : 'fullscreen'}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Floating Selection Bubble Menu */}
      {bubbleMenu.isOpen && (
        <div
          className="plate-bubble-menu"
          style={{ top: bubbleMenu.coords.top, left: bubbleMenu.coords.left }}
          onMouseDown={(e) => e.preventDefault()}
        >
          <button
            type="button"
            className={`plate-bubble-btn ${activeMarks.bold ? 'is-active' : ''}`}
            onClick={() => execCmd('bold')}
            title="Bold"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>format_bold</span>
          </button>
          <button
            type="button"
            className={`plate-bubble-btn ${activeMarks.italic ? 'is-active' : ''}`}
            onClick={() => execCmd('italic')}
            title="Italic"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>format_italic</span>
          </button>
          <button
            type="button"
            className={`plate-bubble-btn ${activeMarks.underline ? 'is-active' : ''}`}
            onClick={() => execCmd('underline')}
            title="Underline"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>format_underlined</span>
          </button>
          <button
            type="button"
            className={`plate-bubble-btn ${activeMarks.strikeThrough ? 'is-active' : ''}`}
            onClick={() => execCmd('strikeThrough')}
            title="Strikethrough"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>strikethrough_s</span>
          </button>
          <div className="plate-bubble-divider" />
          <button
            type="button"
            className="plate-bubble-btn"
            onClick={openLinkInput}
            title="Link"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>link</span>
          </button>
          <button
            type="button"
            className="plate-bubble-btn"
            onClick={() => applyHighlightColor('#fef08a', '#713f12')}
            title="Yellow Highlight"
          >
            <span className="plate-bubble-color-indicator" style={{ background: '#fef08a' }} />
          </button>
          <button
            type="button"
            className="plate-bubble-btn"
            onClick={() => applyHighlightColor('#bbf7d0', '#14532d')}
            title="Green Highlight"
          >
            <span className="plate-bubble-color-indicator" style={{ background: '#bbf7d0' }} />
          </button>
          <button
            type="button"
            className="plate-bubble-btn"
            onClick={() => execCmd('removeFormat')}
            title="Clear Format"
          >
            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>format_clear</span>
          </button>
        </div>
      )}

      {/* Floating Slash Command Menu */}
      {slashMenu.isOpen && (
        <div
          className="plate-slash-menu"
          style={{ top: slashMenu.coords.top, left: slashMenu.coords.left }}
          onMouseDown={(e) => e.preventDefault()}
        >
          <div className="plate-slash-header">
            <span className="material-symbols-outlined" style={{ fontSize: 14 }}>terminal</span>
            <span>Blocks &amp; Formatting {slashMenu.query ? `("${slashMenu.query}")` : ''}</span>
          </div>

          <div className="plate-slash-list">
            {filteredCommands.length === 0 ? (
              <div className="plate-slash-empty">No matching blocks found for "{slashMenu.query}".</div>
            ) : (
              filteredCommands.map((cmd, idx) => (
                <button
                  key={cmd.id}
                  type="button"
                  className={`plate-slash-item ${idx === slashMenu.selectedIndex ? 'is-selected' : ''}`}
                  onClick={() => executeSlashCommand(cmd.id)}
                  onMouseEnter={() => setSlashMenu((prev) => ({ ...prev, selectedIndex: idx }))}
                >
                  <span className="plate-slash-icon-wrap">
                    <span className="material-symbols-outlined" style={{ fontSize: 18 }}>
                      {cmd.icon}
                    </span>
                  </span>
                  <div className="plate-slash-item-content">
                    <div className="plate-slash-item-title">{cmd.title}</div>
                    <div className="plate-slash-item-desc">{cmd.desc}</div>
                  </div>
                  {cmd.shortcut && <span className="plate-slash-shortcut">{cmd.shortcut}</span>}
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* Link Popover Dialog */}
      {linkInputOpen && (
        <div className="plate-link-dialog-backdrop" onClick={() => setLinkInputOpen(false)}>
          <div className="plate-link-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="plate-link-dialog-title">Insert Hyperlink</div>
            <form onSubmit={submitLink} className="plate-link-dialog-form">
              <input
                type="text"
                className="routine-form-input"
                placeholder="https://example.com or paste link"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                autoFocus
              />
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 12 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setLinkInputOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary btn-sm">
                  Apply Link
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Main ContentEditable Canvas */}
      <div
        ref={editorRef}
        contentEditable
        className="plate-canvas"
        style={{ minHeight }}
        data-placeholder={placeholder}
        onInput={handleInput}
        onKeyDown={handleKeyDown}
        onKeyUp={checkActiveStates}
        onMouseUp={checkActiveStates}
        role="textbox"
        aria-multiline="true"
        aria-label="Document Content"
        spellCheck="true"
      />

      {/* Status Bar */}
      <div className="plate-statusbar">
        <div className="plate-stats">
          <span>{stats.words} words</span>
          <span>·</span>
          <span>{stats.chars} characters</span>
          <span>·</span>
          <span>{Math.max(1, Math.ceil(stats.words / 200))} min read</span>
        </div>
        <div className="plate-shortcuts-hint">
          <span className="plate-hint-tag">Type / for commands</span>
          <span># H1</span>
          <span>## H2</span>
          <span>- Bullet</span>
          <span>[] To-do</span>
          <span>&gt; Quote</span>
          <span>``` Code</span>
        </div>
      </div>
    </div>
  );
}
