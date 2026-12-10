'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Camera, Check, ImagePlus, RotateCcw, Trash2, X, ZoomIn } from 'lucide-react';
import { apiFetch, ApiError, uploadWithProgress } from '@/lib/api';
import { Button, Card } from '@/components/ui/primitives';
import { ButtonLoader } from '@/components/loading';

const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const MAX_BYTES = 5 * 1024 * 1024;

export function ProfilePhotoCropperModal({
  open,
  memberId,
  memberName,
  uploadPath,
  removePath,
  currentPhotoUrl,
  onClose,
  onUploaded,
  onRemoved,
  onError,
}: {
  open: boolean;
  memberId: string;
  memberName: string;
  uploadPath?: string;
  removePath?: string;
  currentPhotoUrl?: string | null;
  onClose: () => void;
  onUploaded: (photoUrl: string | null) => void;
  onRemoved?: () => void;
  onError: (message: string) => void;
}) {
  const [srcUrl, setSrcUrl] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [croppedFile, setCroppedFile] = useState<File | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [localError, setLocalError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (srcUrl) URL.revokeObjectURL(srcUrl);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [srcUrl, previewUrl]);

  if (!open) return null;

  function renderCroppedSquare(image: HTMLImageElement, z: number, ox: number, oy: number) {
    const outSize = 480;
    const canvas = document.createElement('canvas');
    canvas.width = outSize;
    canvas.height = outSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#F7F6F2';
    ctx.fillRect(0, 0, outSize, outSize);

    const baseScale = Math.max(outSize / image.naturalWidth, outSize / image.naturalHeight);
    const scale = baseScale * z;
    const drawW = image.naturalWidth * scale;
    const drawH = image.naturalHeight * scale;
    const maxPanX = Math.max(0, (drawW - outSize) / 2);
    const maxPanY = Math.max(0, (drawH - outSize) / 2);
    const dx = (outSize - drawW) / 2 + (ox / 100) * maxPanX;
    const dy = (outSize - drawH) / 2 + (oy / 100) * maxPanY;

    ctx.drawImage(image, dx, dy, drawW, drawH);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], 'member-profile.jpg', { type: 'image/jpeg' });
        const nextUrl = URL.createObjectURL(blob);
        setPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return nextUrl;
        });
        setCroppedFile(file);
      },
      'image/jpeg',
      0.9,
    );
  }

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setLocalError(null);
    if (!ALLOWED_TYPES.includes(file.type.toLowerCase())) {
      setLocalError('Unsupported format. Please select a JPEG, PNG, or WebP photograph.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setLocalError('Photograph exceeds 5 MB limit.');
      return;
    }

    const objUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      imgRef.current = img;
      setSrcUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return objUrl;
      });
      setZoom(1);
      setOffsetX(0);
      setOffsetY(0);
      renderCroppedSquare(img, 1, 0, 0);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      setLocalError('Unable to decode selected image file.');
    };
    img.src = objUrl;
  }

  function adjust(nextZ: number, nextX: number, nextY: number) {
    setZoom(nextZ);
    setOffsetX(nextX);
    setOffsetY(nextY);
    if (imgRef.current) {
      renderCroppedSquare(imgRef.current, nextZ, nextX, nextY);
    }
  }

  async function handleSave() {
    if (!croppedFile || uploading) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', croppedFile);
      const targetPath = uploadPath || `/members/admin/profile/${memberId}/photo`;
      const res = await uploadWithProgress<{ photoUrl: string | null }>(
        targetPath,
        fd,
        {
          fileName: croppedFile.name,
          fileSize: croppedFile.size,
          label: `Updating photograph for ${memberName}`,
        },
      ).promise;
      onUploaded(res.photoUrl ?? null);
      onClose();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to upload profile photograph.';
      setLocalError(msg);
      onError(msg);
    } finally {
      setUploading(false);
    }
  }

  async function handleRemove() {
    if (!removePath || uploading) return;
    setUploading(true);
    setLocalError(null);
    try {
      await apiFetch(removePath, { method: 'DELETE' });
      onRemoved?.();
      onUploaded(null);
      onClose();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to remove profile photograph.';
      setLocalError(msg);
      onError(msg);
    } finally {
      setUploading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <Card
        className="w-full max-w-lg p-6 space-y-4 bg-white"
        onClick={(e: React.MouseEvent) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#efeae0] pb-3">
          <div>
            <h2 className="text-lg font-bold text-[#101D35]">Update Member Photograph</h2>
            <p className="text-xs text-[#475569]">
              {memberName} • Crop &amp; resize to 480×480 square before saving
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-[#F7F6F2] text-[#101D35] cursor-pointer"
            aria-label="Close photo cropper"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2.5">
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
            >
              <ImagePlus className="h-4 w-4 text-[#237A5B]" />
              {currentPhotoUrl ? 'Replace from Gallery' : 'Choose from Gallery'}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => cameraInputRef.current?.click()}
            >
              <Camera className="h-4 w-4 text-[#D6AA48]" />
              Take Photo (Camera)
            </Button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileSelect}
            className="block w-full text-xs text-[#475569] file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border file:border-[#d6cfc0] file:bg-[#F7F6F2] file:text-xs file:font-semibold file:text-[#111D35]"
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="user"
            onChange={handleFileSelect}
            className="hidden"
          />
          {localError && <p className="mt-2 text-xs text-[#991B1B] font-medium">{localError}</p>}
        </div>

        {previewUrl ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center bg-[#F7F6F2] rounded-xl p-4 border border-[#e5dfd0]">
            <div className="flex flex-col items-center">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#475569] mb-2">
                Cropped Preview (1:1)
              </div>
              <img
                src={previewUrl}
                alt="Cropped member preview"
                className="h-36 w-36 rounded-2xl object-cover border-2 border-[#D6AA48] shadow-sm bg-white"
              />
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="flex items-center justify-between font-semibold text-[#111D35] mb-1">
                  <span className="inline-flex items-center gap-1">
                    <ZoomIn className="h-3.5 w-3.5 text-[#D6AA48]" /> Zoom
                  </span>
                  <span>{zoom.toFixed(1)}×</span>
                </label>
                <input
                  type="range"
                  min={1}
                  max={2.5}
                  step={0.1}
                  value={zoom}
                  onChange={(e) => adjust(Number(e.target.value), offsetX, offsetY)}
                  className="w-full"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#111D35] mb-1">Horizontal Pan</label>
                <input
                  type="range"
                  min={-100}
                  max={100}
                  step={5}
                  value={offsetX}
                  onChange={(e) => adjust(zoom, Number(e.target.value), offsetY)}
                  className="w-full"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#111D35] mb-1">Vertical Pan</label>
                <input
                  type="range"
                  min={-100}
                  max={100}
                  step={5}
                  value={offsetY}
                  onChange={(e) => adjust(zoom, offsetX, Number(e.target.value))}
                  className="w-full"
                />
              </div>

              <button
                type="button"
                onClick={() => adjust(1, 0, 0)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#237A5B] hover:underline cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" /> Reset Crop
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-[#d6cfc0] bg-[#F7F6F2] p-8 text-center text-xs text-[#475569]">
            <Camera className="h-8 w-8 mx-auto mb-2 text-[#D6AA48]" />
            Select a JPEG, PNG, or WebP photograph to preview and crop.
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <div>
            {removePath && currentPhotoUrl && (
              <Button
                type="button"
                variant="danger"
                size="sm"
                disabled={uploading}
                onClick={handleRemove}
              >
                <Trash2 className="h-4 w-4" />
                Remove Photo
              </Button>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <ButtonLoader
              type="button"
              variant="gold"
              loading={uploading}
              loadingText="Saving Photograph..."
              disabled={!croppedFile}
              onClick={handleSave}
            >
              <Check className="h-4 w-4" />
              Save Photograph
            </ButtonLoader>
          </div>
        </div>
      </Card>
    </div>
  );
}
