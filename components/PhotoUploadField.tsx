"use client";

import { useId, useRef, useState } from "react";
import {
  compressImage,
  formatFileSize,
  type PhotoAsset,
  validateImageFile,
} from "@/lib/image-upload";

interface PhotoUploadFieldProps {
  label: string;
  helperText: string;
  required?: boolean;
  value: PhotoAsset | null;
  onChange: (asset: PhotoAsset | null) => void;
  error?: string;
  disabled?: boolean;
}

export default function PhotoUploadField({
  label,
  helperText,
  required = false,
  value,
  onChange,
  error,
  disabled = false,
}: PhotoUploadFieldProps) {
  const inputId = useId();
  const errorId = useId();
  const helperId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [isCompressing, setIsCompressing] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const displayError = localError || error;

  const processFile = async (rawFile: File) => {
    setLocalError(null);

    const validationError = validateImageFile(rawFile);
    if (validationError) {
      setLocalError(validationError);
      return;
    }

    setIsCompressing(true);
    try {
      const compressedFile = await compressImage(rawFile, 1280, 0.8);
      const nextPreviewUrl = URL.createObjectURL(compressedFile);

      if (value?.previewUrl) {
        URL.revokeObjectURL(value.previewUrl);
      }

      onChange({
        file: compressedFile,
        previewUrl: nextPreviewUrl,
        originalSize: rawFile.size,
        compressedSize: compressedFile.size,
      });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Gagal memproses foto. Coba pilih ulang.";
      setLocalError(message);
    } finally {
      setIsCompressing(false);
      if (inputRef.current) {
        inputRef.current.value = "";
      }
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (!disabled && !isCompressing) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLButtonElement>) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLButtonElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (disabled || isCompressing) return;

    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const handleOpenPicker = () => {
    if (disabled || isCompressing) return;
    inputRef.current?.click();
  };

  const handleRemove = () => {
    if (disabled || isCompressing) return;
    setLocalError(null);
    if (value?.previewUrl) {
      URL.revokeObjectURL(value.previewUrl);
    }
    onChange(null);
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <label
          htmlFor={inputId}
          className="block text-xs font-bold text-[#021D3B]"
        >
          {label}{" "}
          {required && (
            <span className="text-red-700" aria-hidden="true">
              *
            </span>
          )}
        </label>
        <span className="text-[11px] font-medium text-slate-600 shrink-0">
          JPG/PNG/WEBP, maks. 5 MB
        </span>
      </div>

      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleInputChange}
        disabled={disabled || isCompressing}
        aria-describedby={displayError ? `${helperId} ${errorId}` : helperId}
        className="sr-only"
      />

      {value ? (
        <div
          className={`rounded-xl border p-3 transition-colors ${
            displayError
              ? "border-red-600 bg-red-50/40"
              : "border-[#0762C8]/40 bg-[#F8FBFE]"
          }`}
        >
          <div className="flex items-start gap-3">
            <div className="relative h-20 w-24 shrink-0 overflow-hidden rounded-lg border border-[#CCE6FF] bg-white">
              <img
                src={value.previewUrl}
                alt={`Pratinjau ${label}`}
                width={96}
                height={80}
                className="h-full w-full object-cover"
              />
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <p className="truncate text-xs font-bold text-[#021D3B]">
                {value.file.name}
              </p>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="inline-flex items-center gap-1 rounded-md bg-green-50 px-2 py-0.5 font-semibold text-green-800 border border-green-200">
                  <svg
                    className="h-3 w-3 shrink-0"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M5 13l4 4L19 7"
                    />
                  </svg>
                  Siap ({formatFileSize(value.compressedSize)})
                </span>
                {value.compressedSize < value.originalSize && (
                  <span className="text-slate-600">
                    dari {formatFileSize(value.originalSize)}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1.5">
                <button
                  type="button"
                  onClick={handleOpenPicker}
                  disabled={disabled || isCompressing}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#0762C8]/40 bg-white px-3 py-2 text-xs font-bold text-[#0762C8] hover:bg-[#ECF5FF] active:bg-[#DCEBFA] transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0762C8]"
                >
                  <svg
                    className="h-3.5 w-3.5 shrink-0"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                    />
                  </svg>
                  <span>Ganti Foto</span>
                </button>

                <button
                  type="button"
                  onClick={handleRemove}
                  disabled={disabled || isCompressing}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-50 active:bg-red-100 transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                >
                  <svg
                    className="h-3.5 w-3.5 shrink-0"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                    />
                  </svg>
                  <span>Hapus</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={handleOpenPicker}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          disabled={disabled || isCompressing}
          aria-describedby={displayError ? `${helperId} ${errorId}` : helperId}
          className={`w-full min-h-[112px] rounded-xl border-2 border-dashed px-4 py-4 text-center transition-colors cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0762C8] focus-visible:ring-offset-1 ${
            isDragging
              ? "border-[#0762C8] bg-[#ECF5FF]"
              : displayError
              ? "border-red-500 bg-red-50/40 hover:bg-red-50/70"
              : "border-[#99C8F5] bg-[#F8FBFE] hover:border-[#0762C8] hover:bg-[#ECF5FF]/60"
          }`}
        >
          <div className="flex flex-col items-center justify-center gap-2">
            {isCompressing ? (
              <>
                <svg
                  className="h-6 w-6 animate-spin text-[#0762C8]"
                  fill="none"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  />
                </svg>
                <span className="text-xs font-bold text-[#0762C8]">
                  Mengompres &amp; memproses foto...
                </span>
              </>
            ) : (
              <>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#ECF5FF] text-[#0762C8] border border-[#CCE6FF]">
                  <svg
                    className="h-5 w-5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"
                    />
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"
                    />
                  </svg>
                </div>
                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-[#021D3B]">
                    Ketuk untuk ambil atau pilih foto
                  </p>
                  <p id={helperId} className="text-[11px] text-slate-600">
                    {helperText}
                  </p>
                </div>
              </>
            )}
          </div>
        </button>
      )}

      {value && (
        <p id={helperId} className="text-[11px] text-slate-600">
          {helperText}
        </p>
      )}

      {displayError && (
        <p
          id={errorId}
          role="alert"
          className="flex items-center gap-1.5 text-xs font-semibold text-red-700"
        >
          <svg
            className="h-3.5 w-3.5 shrink-0"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth="2.2"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 9v2m0 4h.01M10.29 3.86l-7.5 13A1 1 0 003.65 18.5h16.7a1 1 0 00.86-1.5l-7.5-13a1 1 0 00-1.72 0z"
            />
          </svg>
          <span>{displayError}</span>
        </p>
      )}
    </div>
  );
}
