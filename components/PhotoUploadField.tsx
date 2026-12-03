"use client";

import { useState } from "react";
import type { UploadedPhoto } from "@/lib/photoUpload";

interface PhotoUploadFieldProps {
  id: string;
  name: string;
  label: string;
  hint: string;
  uploadPrompt: string;
  previewAlt: string;
  photo: UploadedPhoto | null;
  isProcessing: boolean;
  error?: string;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onFileSelected: (file: File) => void;
  onRemove: () => void;
  onValidationError: (message: string) => void;
}

/** Accessible image dropzone and preview control for required registration photos. */
export default function PhotoUploadField({
  id,
  name,
  label,
  hint,
  uploadPrompt,
  previewAlt,
  photo,
  isProcessing,
  error,
  inputRef,
  onFileSelected,
  onRemove,
  onValidationError,
}: PhotoUploadFieldProps) {
  const [isDragging, setIsDragging] = useState(false);

  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = error ? `${hintId} ${errorId}` : hintId;

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onFileSelected(file);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDragging(false);

    const file = e.dataTransfer.files?.[0];
    if (!file) {
      onValidationError("Tidak ada file foto yang dipilih.");
      return;
    }
    onFileSelected(file);
  };

  const handleRemoveClick = () => {
    if (inputRef.current) {
      inputRef.current.value = "";
    }
    onRemove();
    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  };

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-bold text-[#021D3B]">
        {label}{" "}
        <span aria-hidden="true" className="text-[#B91C1C]">
          *
        </span>
      </label>

      {/* Hint sits above the upload surface so mobile pickers do not cover guidance */}
      <p id={hintId} className="text-xs text-[#484848] leading-relaxed">
        {hint}
      </p>

      <input
        ref={inputRef}
        id={id}
        name={name}
        type="file"
        accept="image/*"
        required
        tabIndex={photo ? -1 : 0}
        aria-invalid={error ? "true" : "false"}
        aria-describedby={describedBy}
        onChange={handleInputChange}
        className="visually-hidden peer"
      />

      {photo ? (
        <div
          className={`rounded-2xl border-2 p-3 space-y-3 transition-colors ${
            error
              ? "border-[#B91C1C] bg-[#FEF2F2]"
              : "border-[#0762C8] bg-[#F8FBFE]"
          }`}
        >
          <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-[#CCE6FF] bg-white">
            <img
              src={photo.previewUrl}
              alt={previewAlt}
              width={photo.width}
              height={photo.height}
              className="h-full w-full object-contain"
            />
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 rounded-lg bg-[#ECFDF5] border border-[#065F46]/25 px-2.5 py-1 text-xs font-bold text-[#065F46]">
                <svg
                  className="h-3.5 w-3.5 shrink-0"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
                <span>Foto siap dikirim ({photo.sizeLabel})</span>
              </div>
              <p className="mt-1 truncate text-xs font-medium text-[#484848]">
                {photo.file.name} ({photo.width} x {photo.height} px)
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                disabled={isProcessing}
                className="min-h-[44px] rounded-xl border border-[#527699] bg-white px-3.5 py-2 text-xs font-bold text-[#021D3B] hover:bg-[#ECF5FF] hover:border-[#0762C8] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0762C8]"
              >
                Ganti Foto
              </button>
              <button
                type="button"
                onClick={handleRemoveClick}
                disabled={isProcessing}
                className="min-h-[44px] rounded-xl border border-[#B91C1C]/50 bg-white px-3.5 py-2 text-xs font-bold text-[#B91C1C] hover:bg-[#FEF2F2] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B91C1C]"
              >
                Hapus
              </button>
            </div>
          </div>
        </div>
      ) : (
        <label
          htmlFor={id}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`flex min-h-[144px] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-5 text-center transition-colors peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#0762C8] ${
            error
              ? "border-[#B91C1C] bg-[#FEF2F2] hover:bg-[#FEE2E2]/60"
              : isDragging
              ? "border-[#0762C8] bg-[#ECF5FF]"
              : "border-[#527699] bg-[#F8FBFE] hover:border-[#0762C8] hover:bg-[#ECF5FF]/70"
          }`}
        >
          <span
            className="flex h-11 w-11 items-center justify-center rounded-xl bg-white border border-[#527699]/40 text-[#0762C8]"
            aria-hidden="true"
          >
            <svg
              className="h-5 w-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5"
              />
            </svg>
          </span>

          {isProcessing ? (
            <span role="status" className="text-sm font-bold text-[#0762C8]">
              Memproses foto...
            </span>
          ) : (
            <>
              <span className="text-sm font-bold text-[#021D3B]">{uploadPrompt}</span>
              <span className="text-xs text-[#484848]">
                Klik atau seret foto ke sini (JPG, PNG, WebP, maksimal 15 MB)
              </span>
            </>
          )}
        </label>
      )}

      {error && (
        <p id={errorId} className="flex items-start gap-1.5 text-xs font-semibold text-[#B91C1C]">
          <svg
            className="h-4 w-4 shrink-0 mt-0.5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z"
            />
          </svg>
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
