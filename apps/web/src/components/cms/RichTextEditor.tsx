'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Bold,
  Code,
  Heading2,
  Heading3,
  Image as ImageIcon,
  Italic,
  Link2,
  List,
  ListOrdered,
  Quote,
  RemoveFormatting,
  Underline,
} from 'lucide-react';
import { uploadWithProgress } from '@/lib/api';
import { sanitizeClientHtml, sanitizeSafeHref } from '@/lib/sanitize';

export { sanitizeClientHtml };

export function RichTextEditor({
  value,
  onChange,
  placeholder = 'Write formatted community content...',
  minHeight = 200,
}: {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeight?: number;
}) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [sourceMode, setSourceMode] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    const clean = sanitizeClientHtml(value || '');
    if (!sourceMode && editorRef.current && editorRef.current.innerHTML !== clean) {
      editorRef.current.innerHTML = clean;
    }
  }, [value, sourceMode]);

  function exec(cmd: string, arg?: string) {
    if (sourceMode) return;
    editorRef.current?.focus();
    try {
      document.execCommand(cmd, false, arg);
      if (editorRef.current) {
        onChange(sanitizeClientHtml(editorRef.current.innerHTML));
      }
    } catch {
      // ignore unsupported command
    }
  }

  function handleInsertLink() {
    const url = window.prompt('Enter destination URL (https://... or /about):', 'https://');
    const safeUrl = sanitizeSafeHref(url, '');
    if (!safeUrl) return;
    exec('createLink', safeUrl);
  }

  async function handleUploadImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('assetScope', 'CMS_MEDIA');
      fd.append('mediaKind', 'IMAGE');
      fd.append('titleEn', file.name);
      const res = await uploadWithProgress<{ signedUrl: string }>('/cms/admin/upload', fd, {
        fileName: file.name,
        fileSize: file.size,
        label: 'Uploading inline image',
      }).promise;
      if (res?.signedUrl) {
        exec('insertImage', res.signedUrl);
      }
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  return (
    <div className="rounded-xl border border-[#d6cfc0] bg-white overflow-hidden">
      <div className="flex flex-wrap items-center gap-1 border-b border-[#efeae0] bg-[#FDFCF9] px-2.5 py-1.5">
        <button
          type="button"
          onClick={() => exec('formatBlock', '<h2>')}
          title="Heading 2"
          className="p-1.5 rounded hover:bg-[#efeae0] text-[#101D35] cursor-pointer"
        >
          <Heading2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => exec('formatBlock', '<h3>')}
          title="Heading 3"
          className="p-1.5 rounded hover:bg-[#efeae0] text-[#101D35] cursor-pointer"
        >
          <Heading3 className="h-3.5 w-3.5" />
        </button>
        <span className="h-4 w-px bg-[#d6cfc0] mx-0.5" />
        <button
          type="button"
          onClick={() => exec('bold')}
          title="Bold"
          className="p-1.5 rounded hover:bg-[#efeae0] text-[#101D35] cursor-pointer"
        >
          <Bold className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => exec('italic')}
          title="Italic"
          className="p-1.5 rounded hover:bg-[#efeae0] text-[#101D35] cursor-pointer"
        >
          <Italic className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => exec('underline')}
          title="Underline"
          className="p-1.5 rounded hover:bg-[#efeae0] text-[#101D35] cursor-pointer"
        >
          <Underline className="h-3.5 w-3.5" />
        </button>
        <span className="h-4 w-px bg-[#d6cfc0] mx-0.5" />
        <button
          type="button"
          onClick={() => exec('insertUnorderedList')}
          title="Bullet List"
          className="p-1.5 rounded hover:bg-[#efeae0] text-[#101D35] cursor-pointer"
        >
          <List className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => exec('insertOrderedList')}
          title="Numbered List"
          className="p-1.5 rounded hover:bg-[#efeae0] text-[#101D35] cursor-pointer"
        >
          <ListOrdered className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => exec('formatBlock', '<blockquote>')}
          title="Blockquote"
          className="p-1.5 rounded hover:bg-[#efeae0] text-[#101D35] cursor-pointer"
        >
          <Quote className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={handleInsertLink}
          title="Insert Link"
          className="p-1.5 rounded hover:bg-[#efeae0] text-[#101D35] cursor-pointer"
        >
          <Link2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
          title="Upload & Insert Image"
          className="p-1.5 rounded hover:bg-[#efeae0] text-[#237A5B] cursor-pointer"
        >
          <ImageIcon className="h-3.5 w-3.5" />
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={handleUploadImage}
        />
        <button
          type="button"
          onClick={() => exec('removeFormat')}
          title="Clear Formatting"
          className="p-1.5 rounded hover:bg-[#efeae0] text-[#475569] cursor-pointer"
        >
          <RemoveFormatting className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={() => setSourceMode((prev) => !prev)}
          className={`ml-auto inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold cursor-pointer ${
            sourceMode ? 'bg-[#101D35] text-[#D6AA48]' : 'bg-[#efeae0] text-[#101D35]'
          }`}
        >
          <Code className="h-3 w-3" />
          {sourceMode ? 'Visual Editor' : 'HTML Source'}
        </button>
      </div>

      {sourceMode ? (
        <textarea
          value={value}
          onChange={(e) => onChange(sanitizeClientHtml(e.target.value))}
          style={{ minHeight }}
          className="w-full p-3 font-mono text-xs text-[#101D35] focus:outline-none"
          placeholder={placeholder}
        />
      ) : (
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          onInput={(e) => onChange(sanitizeClientHtml((e.target as HTMLDivElement).innerHTML))}
          data-placeholder={placeholder}
          style={{ minHeight }}
          className="p-3.5 text-sm text-[#1E293B] leading-relaxed focus:outline-none prose prose-sm max-w-none [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-[#101D35] [&_h2]:mt-3 [&_h3]:text-base [&_h3]:font-bold [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_a]:text-[#237A5B] [&_a]:underline [&_blockquote]:border-l-4 [&_blockquote]:border-[#D6AA48] [&_blockquote]:pl-3 [&_blockquote]:italic [&_img]:max-h-64 [&_img]:rounded-xl [&_img]:my-2"
        />
      )}
    </div>
  );
}
