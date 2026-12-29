import React, { useRef, useCallback, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { sanitizeHtml } from '../../utils/sanitizeHtml';
import { narrativeFromClipboard } from '../../utils/narrativeText';

export default function RichTextEditor({ value, onChange, onSplit, placeholder, disabled, className }) {
  const { autoFormatRules } = useApp();
  const editorRef = useRef(null);
  const isInternalChange = useRef(false);

  // Sync external value changes
  useEffect(() => {
    if (editorRef.current && !isInternalChange.current) {
      if (editorRef.current.innerHTML !== value) {
          editorRef.current.innerHTML = sanitizeHtml(value || '');
      }
    }
    isInternalChange.current = false;
  }, [value]);

  const handleInput = useCallback(() => {
    if (editorRef.current && onChange) {
      const html = sanitizeHtml(editorRef.current.innerHTML);
      if (html === value) return;
      isInternalChange.current = true;
      onChange(html);
    }
  }, [onChange, value]);

  // Teks dari PDF/Word dirapikan dulu: baris terpotong disambung, format asing dibuang.
  const handlePaste = useCallback((e) => {
    e.preventDefault();
    const html = narrativeFromClipboard(e.clipboardData);
    if (html) document.execCommand('insertHTML', false, html);
  }, []);

  const execCommand = useCallback((command) => {
    document.execCommand(command, false, null);
    editorRef.current?.focus();
    handleInput();
  }, [handleInput]);

  const handleKeyDown = useCallback((e) => {
    // Handle Enter mapping to point split
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (onSplit) {
        // Selection/Range API to split text
        const selection = window.getSelection();
        if (!selection.rangeCount) return;
        
        const range = selection.getRangeAt(0);
        const postCursorRange = range.cloneRange();
        postCursorRange.selectNodeContents(editorRef.current);
        postCursorRange.setStart(range.endContainer, range.endOffset);
        
        const contentsAfterCursor = postCursorRange.cloneContents();
        const div = document.createElement('div');
        div.appendChild(contentsAfterCursor);
        const htmlAfter = div.innerHTML;

        // Delete text after cursor from current node
        postCursorRange.deleteContents();
        handleInput();

        // Pass the "tail" to the parent to create a new point
        onSplit(sanitizeHtml(htmlAfter));
      }
      return;
    }

    if ((e.ctrlKey || e.metaKey)) {
      if (e.key === 'b' || e.key === 'B') {
        e.preventDefault();
        execCommand('bold');
      } else if (e.key === 'i' || e.key === 'I') {
        e.preventDefault();
        execCommand('italic');
      } else if (e.key === 'u' || e.key === 'U') {
        e.preventDefault();
        execCommand('underline');
      }
    }
  }, [execCommand, onSplit, handleInput]);

  const applyAutoFormat = useCallback((e) => {
    e.preventDefault();
    if (!editorRef.current || !autoFormatRules?.length) return;

    // Use TreeWalker to only search inside TextNodes (avoids messing up existing HTML tags)
    const walker = document.createTreeWalker(editorRef.current, NodeFilter.SHOW_TEXT, null, false);
    const nodesToReplace = [];

    let node;
    while ((node = walker.nextNode())) {
      let text = node.nodeValue;
      let needsReplacement = false;
      autoFormatRules.forEach(rule => {
        const regex = new RegExp(`\\b${rule.word}\\b`, 'gi');
        if (regex.test(text)) needsReplacement = true;
      });

      if (needsReplacement) {
        // Prevent re-formatting if the parent is already strongly formatted with the same tag
        // (A bit complex to check perfectly, so we just wrap it and let the browser handle nested tags)
        nodesToReplace.push(node);
      }
    }

    if (nodesToReplace.length === 0) return;

    nodesToReplace.forEach(textNode => {
      let html = textNode.nodeValue;
      autoFormatRules.forEach(rule => {
        const tag = rule.format_type === 'bold' ? 'b' : rule.format_type === 'italic' ? 'i' : 'u';
        html = html.replace(new RegExp(`\\b(${rule.word})\\b`, 'gi'), `<${tag}>$1</${tag}>`);
      });
      const span = document.createElement('span');
      span.innerHTML = sanitizeHtml(html);
      textNode.parentNode.replaceChild(span, textNode);
    });

    handleInput();
  }, [autoFormatRules, handleInput]);

  return (
    <div className={`rich-text-editor group ${disabled ? 'opacity-50 pointer-events-none' : ''} ${className || ''}`}>
      {/* Toolbar - appears on focus/hover */}
      <div className="flex items-center gap-0.5 mb-1 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 transition-opacity duration-200">
        <button
          type="button"
          onMouseDown={(e) => { e.preventDefault(); execCommand('bold'); }}
          className="w-6 h-6 flex items-center justify-center rounded text-[10px] font-black bg-slate-100 hover:bg-slate-800 hover:text-white transition"
          title="Bold (Ctrl+B)"
        >
          B
        </button>
        <button
          type="button"
          onMouseDown={(e) => { e.preventDefault(); execCommand('italic'); }}
          className="w-6 h-6 flex items-center justify-center rounded text-[10px] italic bg-slate-100 hover:bg-slate-800 hover:text-white transition"
          title="Italic (Ctrl+I)"
        >
          I
        </button>
        <button
          type="button"
          onMouseDown={(e) => { e.preventDefault(); execCommand('underline'); }}
          className="w-6 h-6 flex items-center justify-center rounded text-[10px] underline bg-slate-100 hover:bg-slate-800 hover:text-white transition"
          title="Underline (Ctrl+U)"
        >
          U
        </button>
        <div className="w-px h-4 bg-slate-200 mx-0.5"></div>
        <button
          type="button"
          onClick={applyAutoFormat}
          className="w-8 h-6 flex items-center justify-center rounded text-[10px] text-blue-500 bg-blue-50/50 hover:bg-blue-500 hover:text-white transition"
          title="Auto-Format: Terapkan aturan format otomatis"
        >
          <i className="fas fa-magic"></i>
        </button>
      </div>

      {/* Editor area */}
      <div
        ref={editorRef}
        contentEditable={!disabled}
        onInput={handleInput}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
        data-placeholder={placeholder || 'Ketik narasi di sini...'}
        className="w-full min-h-[2em] outline-none font-medium text-slate-700 text-xs tracking-tight bg-transparent break-words empty:before:content-[attr(data-placeholder)] empty:before:text-slate-300 empty:before:italic"
        suppressContentEditableWarning
      />
    </div>
  );
}
