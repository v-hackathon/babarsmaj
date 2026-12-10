'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Camera, RotateCcw, Trash2, ZoomIn } from 'lucide-react';
import { Button } from '@/components/ui/primitives';

const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const MAX_BYTES = 5 * 1024 * 1024;

export function BiodataPhotoCropper({
  onPhotoReady,
  label = 'Candidate Photograph (JPG, PNG, WebP • max 5MB)',
  resetSignal,
}: {
  onPhotoReady: (file: File | null, previewUrl: string | null) => void;
  label?: string;
  resetSignal?: number;
}) {
  const [srcUrl, setSrcUrl] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (srcUrl) URL.revokeObjectURL(srcUrl);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [srcUrl, previewUrl]);

  useEffect(() => {
    if (resetSignal) {
      setSrcUrl(null);
      setPreviewUrl(null);
      imgRef.current = null;
      setZoom(1);
      setOffsetX(0);
      setOffsetY(0);
      setError(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }, [resetSignal]);

  function renderCroppedCanvas(
    image: HTMLImageElement,
    z: number,
    ox: number,
    oy: number,
  ) {
    const outW = 480;
    const outH = 600;
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#F7F6F2';
    ctx.fillRect(0, 0, outW, outH);

    const baseScale = Math.max(outW / image.naturalWidth, outH / image.naturalHeight);
    const scale = baseScale * z;
    const drawW = image.naturalWidth * scale;
    const drawH = image.naturalHeight * scale;
    const maxPanX = Math.max(0, (drawW - outW) / 2);
    const maxPanY = Math.max(0, (drawH - outH) / 2);
    const dx = (outW - drawW) / 2 + (ox / 100) * maxPanX;
    const dy = (outH - drawH) / 2 + (oy / 100) * maxPanY;

    ctx.drawImage(image, dx, dy, drawW, drawH);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const croppedFile = new File([blob], 'biodata-photo.jpg', { type: 'image/jpeg' });
        const nextPreview = URL.createObjectURL(blob);
        setPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return nextPreview;
        });
        onPhotoReady(croppedFile, nextPreview);
      },
      'image/jpeg',
      0.9,
    );
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    if (!ALLOWED_TYPES.includes(file.type.toLowerCase())) {
      setError('Invalid format. Please choose a JPG, JPEG, PNG, or WebP image.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setError('File is too large. Maximum allowed image size is 5 MB.');
      return;
    }
    const objUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      imgRef.current = img;
      setSrcUrl(objUrl);
      setZoom(1);
      setOffsetX(0);
      setOffsetY(0);
      renderCroppedCanvas(img, 1, 0, 0);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      setError('Could not load the selected image.');
    };
    img.src = objUrl;
  }

  function handleAdjust(nextZoom: number, nextX: number, nextY: number) {
    setZoom(nextZoom);
    setOffsetX(nextX);
    setOffsetY(nextY);
    if (imgRef.current) {
      renderCroppedCanvas(imgRef.current, nextZoom, nextX, nextY);
    }
  }

  function handleRemove() {
    setSrcUrl(null);
    setPreviewUrl(null);
    imgRef.current = null;
    setZoom(1);
    setOffsetX(0);
    setOffsetY(0);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    onPhotoReady(null, null);
  }

  return (
    <div className="rounded-xl border border-[#e5dfd0] bg-[#F7F6F2] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-[#101D35] flex items-center gap-1.5">
          <Camera className="h-4 w-4 text-[#D6A84B]" /> {label}
        </span>
        <div className="flex items-center gap-2">
          <label className="inline-flex items-center gap-1.5 rounded-lg bg-[#101D35] px-3 py-1.5 text-xs font-semibold text-[#D6A84B] cursor-pointer hover:bg-[#172744]">
            <Camera className="h-3.5 w-3.5" />
            <span>{previewUrl ? 'Replace Photo' : 'Choose Photo'}</span>
            <input
              ref={fileInputRef}
              type="file"
              accept=".jpg,.jpeg,.png,.webp"
              onChange={handleFileChange}
              className="hidden"
            />
          </label>
          {previewUrl && (
            <Button type="button" size="sm" variant="outline" onClick={handleRemove}>
              <Trash2 className="h-3.5 w-3.5 text-red-700" /> Remove
            </Button>
          )}
        </div>
      </div>

      {error && <p className="text-xs font-semibold text-red-700">{error}</p>}

      {previewUrl ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center pt-1">
          <div className="flex justify-center">
            <div className="w-40 h-52 rounded-xl overflow-hidden border-2 border-[#D6A84B] bg-white shadow-sm">
              <img src={previewUrl} alt="Cropped Biodata Preview" className="w-full h-full object-cover" />
            </div>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <div className="flex items-center justify-between font-semibold text-[#101D35] mb-1">
                <span className="flex items-center gap-1"><ZoomIn className="h-3.5 w-3.5" /> Zoom</span>
                <span>{zoom.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min={1}
                max={2.4}
                step={0.05}
                value={zoom}
                onChange={(e) => handleAdjust(Number(e.target.value), offsetX, offsetY)}
                className="w-full accent-[#101D35]"
              />
            </div>

            <div>
              <div className="flex justify-between font-semibold text-[#101D35] mb-1">
                <span>Horizontal Position</span>
                <span>{offsetX}%</span>
              </div>
              <input
                type="range"
                min={-100}
                max={100}
                step={5}
                value={offsetX}
                onChange={(e) => handleAdjust(zoom, Number(e.target.value), offsetY)}
                className="w-full accent-[#101D35]"
              />
            </div>

            <div>
              <div className="flex justify-between font-semibold text-[#101D35] mb-1">
                <span>Vertical Position</span>
                <span>{offsetY}%</span>
              </div>
              <input
                type="range"
                min={-100}
                max={100}
                step={5}
                value={offsetY}
                onChange={(e) => handleAdjust(zoom, offsetX, Number(e.target.value))}
                className="w-full accent-[#101D35]"
              />
            </div>

            <Button type="button" size="sm" variant="ghost" onClick={() => handleAdjust(1, 0, 0)}>
              <RotateCcw className="h-3.5 w-3.5" /> Reset Framing
            </Button>
          </div>
        </div>
      ) : (
        <p className="text-[11px] text-[#475569]">
          Optional during creation. Cropped to clean portrait framing, moderated by the Matrimonial Committee before public match display.
        </p>
      )}
    </div>
  );
}
