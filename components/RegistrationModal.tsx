"use client";

import { useEffect, useRef, useState } from "react";
import PhotoUploadField from "./PhotoUploadField";
import {
  copyPhotoToClipboard,
  downloadPhotoFile,
  processPhotoUpload,
  type UploadedPhoto,
} from "@/lib/photoUpload";
import {
  buildWhatsAppRegistrationText,
  buildWhatsAppUrl,
  PARTNERSHIP_PACKAGES,
  REQUIRED_FIELD_LABELS,
  REQUIRED_FIELD_ORDER,
  validateAllRegistrationFields,
  validateRegistrationField,
  WHATSAPP_COORDINATOR_DISPLAY,
  type RegistrationFormData,
  type RequiredFieldKey,
} from "@/lib/registrationForm";

interface RegistrationModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultPackage?: string;
}

const INITIAL_FORM_DATA = (pkg?: string): RegistrationFormData => ({
  fullName: "",
  storeName: "",
  phone: "",
  city: "",
  selectedPkg: pkg || "PAKET JURAGAN AQUVIVA",
  notes: "",
});

type PhotoKind = "ktp" | "house";

export default function RegistrationModal({
  isOpen,
  onClose,
  defaultPackage,
}: RegistrationModalProps) {
  const [formData, setFormData] = useState<RegistrationFormData>(() =>
    INITIAL_FORM_DATA(defaultPackage)
  );
  const [ktpPhoto, setKtpPhoto] = useState<UploadedPhoto | null>(null);
  const [housePhoto, setHousePhoto] = useState<UploadedPhoto | null>(null);
  const [processingPhoto, setProcessingPhoto] = useState<Record<PhotoKind, boolean>>({
    ktp: false,
    house: false,
  });

  const [touched, setTouched] = useState<Partial<Record<RequiredFieldKey, boolean>>>({});
  const [errors, setErrors] = useState<Partial<Record<RequiredFieldKey, string>>>({});
  const [hasSubmittedAttempt, setHasSubmittedAttempt] = useState(false);
  const [submitBlockedSummary, setSubmitBlockedSummary] = useState<string | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const [status, setStatus] = useState<"idle" | "success">("idle");
  const [popupBlocked, setPopupBlocked] = useState(false);
  const [canShareFiles, setCanShareFiles] = useState(false);
  const [feedbackNotice, setFeedbackNotice] = useState<Record<string, string>>({});

  const dialogRef = useRef<HTMLDialogElement>(null);
  const bodyScrollRef = useRef<HTMLDivElement>(null);
  const announceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ktpPhotoRef = useRef<UploadedPhoto | null>(null);
  const housePhotoRef = useRef<UploadedPhoto | null>(null);

  const fullNameRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const storeNameRef = useRef<HTMLInputElement>(null);
  const cityRef = useRef<HTMLInputElement>(null);
  const ktpInputRef = useRef<HTMLInputElement>(null);
  const houseInputRef = useRef<HTMLInputElement>(null);

  ktpPhotoRef.current = ktpPhoto;
  housePhotoRef.current = housePhoto;

  useEffect(() => {
    if (defaultPackage) {
      setFormData((prev) => ({ ...prev, selectedPkg: defaultPackage }));
    }
  }, [defaultPackage]);

  // Sync modal visibility with native <dialog>.showModal() top-layer semantics
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  // Revoke object URLs and pending timers on unmount to avoid leaking image blobs
  useEffect(() => {
    return () => {
      if (announceTimerRef.current) clearTimeout(announceTimerRef.current);
      if (ktpPhotoRef.current) URL.revokeObjectURL(ktpPhotoRef.current.previewUrl);
      if (housePhotoRef.current) URL.revokeObjectURL(housePhotoRef.current.previewUrl);
    };
  }, []);

  // Check native Web Share file support whenever both required photos are present
  useEffect(() => {
    if (
      !ktpPhoto ||
      !housePhoto ||
      typeof navigator === "undefined" ||
      typeof navigator.canShare !== "function"
    ) {
      setCanShareFiles(false);
      return;
    }
    try {
      setCanShareFiles(navigator.canShare({ files: [ktpPhoto.file, housePhoto.file] }));
    } catch {
      setCanShareFiles(false);
    }
  }, [ktpPhoto, housePhoto]);

  const scheduleAnnouncement = (message: string) => {
    if (announceTimerRef.current) clearTimeout(announceTimerRef.current);
    setLiveAnnouncement("");
    announceTimerRef.current = setTimeout(() => {
      setLiveAnnouncement(message);
    }, 350);
  };

  const setTemporaryNotice = (key: string, message: string) => {
    setFeedbackNotice((prev) => ({ ...prev, [key]: message }));
    setTimeout(() => {
      setFeedbackNotice((prev) => {
        if (prev[key] !== message) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }, 3500);
  };

  const liveValidationErrors = validateAllRegistrationFields(
    formData,
    ktpPhoto,
    housePhoto
  );
  const missingFields = REQUIRED_FIELD_ORDER.filter((key) =>
    Boolean(liveValidationErrors[key])
  );
  const isProcessingAnyPhoto = processingPhoto.ktp || processingPhoto.house;
  const isFormComplete = missingFields.length === 0 && !isProcessingAnyPhoto;

  const textSectionComplete =
    !liveValidationErrors.fullName &&
    !liveValidationErrors.phone &&
    !liveValidationErrors.storeName &&
    !liveValidationErrors.city;

  const focusField = (field: RequiredFieldKey) => {
    const targetMap: Record<RequiredFieldKey, HTMLElement | null> = {
      fullName: fullNameRef.current,
      phone: phoneRef.current,
      storeName: storeNameRef.current,
      city: cityRef.current,
      ktpPhoto: ktpInputRef.current,
      housePhoto: houseInputRef.current,
    };
    const target = targetMap[field];
    if (!target) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({
      block: "center",
      behavior: prefersReducedMotion ? "auto" : "smooth",
    });
    target.focus();
  };

  const handleTextChange = (
    field: "fullName" | "phone" | "storeName" | "city",
    value: string
  ) => {
    const nextData = { ...formData, [field]: value };
    setFormData(nextData);

    // Clear or update error only after user has interacted with the field or tried submitting
    if (touched[field] || hasSubmittedAttempt || errors[field]) {
      const nextErr = validateRegistrationField(field, nextData, ktpPhoto, housePhoto);
      setErrors((prev) => {
        const updated = { ...prev };
        if (nextErr) updated[field] = nextErr;
        else delete updated[field];
        return updated;
      });
      if (!nextErr && submitBlockedSummary) {
        const remaining = validateAllRegistrationFields(nextData, ktpPhoto, housePhoto);
        const remainingKeys = REQUIRED_FIELD_ORDER.filter((k) => Boolean(remaining[k]));
        setSubmitBlockedSummary(
          remainingKeys.length > 0
            ? `Formulir belum lengkap dan tidak dapat dikirimkan. Lengkapi: ${remainingKeys
                .map((k) => REQUIRED_FIELD_LABELS[k])
                .join(", ")}.`
            : null
        );
      }
    }
  };

  const handleTextBlur = (field: "fullName" | "phone" | "storeName" | "city") => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const err = validateRegistrationField(field, formData, ktpPhoto, housePhoto);
    setErrors((prev) => {
      const updated = { ...prev };
      if (err) updated[field] = err;
      else delete updated[field];
      return updated;
    });
    if (err) {
      scheduleAnnouncement(`${REQUIRED_FIELD_LABELS[field]}: ${err}`);
    }
  };

  const updatePhotoError = (field: "ktpPhoto" | "housePhoto", errorMessage?: string) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    setErrors((prev) => {
      const updated = { ...prev };
      if (errorMessage) updated[field] = errorMessage;
      else delete updated[field];
      return updated;
    });
    if (errorMessage) {
      scheduleAnnouncement(`${REQUIRED_FIELD_LABELS[field]}: ${errorMessage}`);
    }
  };

  const handlePhotoSelect = async (kind: PhotoKind, file: File) => {
    const fieldKey: RequiredFieldKey = kind === "ktp" ? "ktpPhoto" : "housePhoto";
    const outputName =
      kind === "ktp" ? "foto-ktp-mitra-aquviva" : "foto-rumah-usaha-aquviva";

    setProcessingPhoto((prev) => ({ ...prev, [kind]: true }));
    try {
      const processed = await processPhotoUpload(file, outputName);
      if (kind === "ktp") {
        if (ktpPhotoRef.current) URL.revokeObjectURL(ktpPhotoRef.current.previewUrl);
        setKtpPhoto(processed);
      } else {
        if (housePhotoRef.current) URL.revokeObjectURL(housePhotoRef.current.previewUrl);
        setHousePhoto(processed);
      }
      updatePhotoError(fieldKey, undefined);

      const nextKtp = kind === "ktp" ? processed : ktpPhoto;
      const nextHouse = kind === "house" ? processed : housePhoto;
      if (submitBlockedSummary) {
        const remaining = validateAllRegistrationFields(formData, nextKtp, nextHouse);
        const remainingKeys = REQUIRED_FIELD_ORDER.filter((k) => Boolean(remaining[k]));
        setSubmitBlockedSummary(
          remainingKeys.length > 0
            ? `Formulir belum lengkap dan tidak dapat dikirimkan. Lengkapi: ${remainingKeys
                .map((k) => REQUIRED_FIELD_LABELS[k])
                .join(", ")}.`
            : null
        );
      }
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Gagal memproses foto. Silakan pilih file foto lain.";
      updatePhotoError(fieldKey, message);
    } finally {
      setProcessingPhoto((prev) => ({ ...prev, [kind]: false }));
    }
  };

  const handlePhotoRemove = (kind: PhotoKind) => {
    const fieldKey: RequiredFieldKey = kind === "ktp" ? "ktpPhoto" : "housePhoto";
    if (kind === "ktp") {
      if (ktpPhotoRef.current) URL.revokeObjectURL(ktpPhotoRef.current.previewUrl);
      setKtpPhoto(null);
      updatePhotoError(
        fieldKey,
        validateRegistrationField("ktpPhoto", formData, null, housePhoto)
      );
    } else {
      if (housePhotoRef.current) URL.revokeObjectURL(housePhotoRef.current.previewUrl);
      setHousePhoto(null);
      updatePhotoError(
        fieldKey,
        validateRegistrationField("housePhoto", formData, ktpPhoto, null)
      );
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (isProcessingAnyPhoto) {
      const waitMsg = "Mohon tunggu proses pemeriksaan foto selesai terlebih dahulu.";
      setSubmitBlockedSummary(waitMsg);
      scheduleAnnouncement(waitMsg);
      return;
    }

    const allErrors = validateAllRegistrationFields(formData, ktpPhoto, housePhoto);
    const invalidKeys = REQUIRED_FIELD_ORDER.filter((key) => Boolean(allErrors[key]));

    if (invalidKeys.length > 0 || !ktpPhoto || !housePhoto) {
      setHasSubmittedAttempt(true);
      setTouched({
        fullName: true,
        phone: true,
        storeName: true,
        city: true,
        ktpPhoto: true,
        housePhoto: true,
      });
      setErrors(allErrors);

      const summaryMsg = `Formulir belum lengkap dan tidak dapat dikirimkan. Lengkapi ${invalidKeys.length} bagian wajib berikut: ${invalidKeys
        .map((key) => REQUIRED_FIELD_LABELS[key])
        .join(", ")}.`;
      setSubmitBlockedSummary(summaryMsg);
      focusField(invalidKeys[0]);
      return;
    }

    setSubmitBlockedSummary(null);
    const waText = buildWhatsAppRegistrationText(formData, ktpPhoto, housePhoto);
    const waUrl = buildWhatsAppUrl(waText);

    // Trigger WhatsApp window synchronously inside the submit gesture so popup blockers allow it
    const opened = window.open(waUrl, "_blank", "noopener,noreferrer");
    setPopupBlocked(!opened);
    setStatus("success");
    bodyScrollRef.current?.scrollTo({ top: 0 });
  };

  const handleNativeShareWithPhotos = async () => {
    if (!ktpPhoto || !housePhoto || !isFormComplete) return;
    const waText = buildWhatsAppRegistrationText(formData, ktpPhoto, housePhoto);
    try {
      await navigator.share({
        title: "Pendaftaran Mitra AQUVIVA",
        text: waText,
        files: [ktpPhoto.file, housePhoto.file],
      });
      setTemporaryNotice("share", "Menu bagikan terbuka. Pilih WhatsApp lalu kirim ke Koordinator.");
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      setTemporaryNotice(
        "share",
        "Bagikan otomatis tidak tersedia di browser ini. Gunakan tombol Unduh atau Salin Foto."
      );
    }
  };

  const handleCopyPhoto = async (kind: PhotoKind) => {
    const photo = kind === "ktp" ? ktpPhoto : housePhoto;
    if (!photo) return;
    const result = await copyPhotoToClipboard(photo);
    if (result === "copied") {
      setTemporaryNotice(
        kind,
        "Foto tersalin! Buka chat WhatsApp lalu tekan Ctrl+V (atau Tempel) untuk mengirim."
      );
    } else {
      downloadPhotoFile(photo);
      setTemporaryNotice(
        kind,
        "Browser belum mendukung salin gambar langsung, foto sudah diunduh agar bisa dilampirkan."
      );
    }
  };

  const handleCopyText = async (key: string, value: string, successMessage: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setTemporaryNotice(key, successMessage);
    } catch {
      setTemporaryNotice(key, "Salin otomatis gagal. Silakan blok teks secara manual.");
    }
  };

  const resetFormCompletely = () => {
    if (ktpPhotoRef.current) URL.revokeObjectURL(ktpPhotoRef.current.previewUrl);
    if (housePhotoRef.current) URL.revokeObjectURL(housePhotoRef.current.previewUrl);
    setFormData(INITIAL_FORM_DATA(defaultPackage));
    setKtpPhoto(null);
    setHousePhoto(null);
    setTouched({});
    setErrors({});
    setHasSubmittedAttempt(false);
    setSubmitBlockedSummary(null);
    setStatus("idle");
    setPopupBlocked(false);
    setFeedbackNotice({});
  };

  const handleDialogClose = () => {
    if (status === "success") {
      setStatus("idle");
    }
    onClose();
  };

  const handleFinishAndClose = () => {
    resetFormCompletely();
    onClose();
  };

  const selectedPkgObj =
    PARTNERSHIP_PACKAGES.find((p) => p.id === formData.selectedPkg) ||
    PARTNERSHIP_PACKAGES[1];

  const whatsAppText =
    ktpPhoto && housePhoto
      ? buildWhatsAppRegistrationText(formData, ktpPhoto, housePhoto)
      : "";
  const whatsAppUrl = whatsAppText ? buildWhatsAppUrl(whatsAppText) : "#";

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="modal-title"
      onClose={handleDialogClose}
      className="m-auto w-[calc(100%-1.5rem)] max-w-2xl max-h-[92dvh] rounded-3xl bg-white shadow-2xl border border-[#CCE6FF] p-0 overflow-hidden open:flex open:flex-col font-sans text-[#021D3B]"
    >
      {/* Centralized live region inside the modal so AT announcements are never inert */}
      <div aria-live="polite" aria-atomic="true" className="visually-hidden">
        {liveAnnouncement}
      </div>

      {/* Modal Header */}
      <div className="bg-gradient-to-r from-[#F4FAFF] via-[#EBF4FD] to-[#F4FAFF] px-5 sm:px-6 py-4 sm:py-5 border-b border-[#CCE6FF] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0762C8] text-white shrink-0"
            aria-hidden="true"
          >
            <svg
              className="w-5 h-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
              />
            </svg>
          </div>
          <div className="min-w-0">
            <span className="text-xs font-bold uppercase tracking-wide text-[#0762C8] block truncate">
              Program Kemitraan Resmi WINGS Food
            </span>
            <h1 id="modal-title" className="text-lg sm:text-xl font-extrabold text-[#021D3B]">
              Formulir Pendaftaran Mitra <span className="text-[#C23007]">AQUVIVA</span>
            </h1>
          </div>
        </div>

        <button
          type="button"
          onClick={handleDialogClose}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-[#021D3B] hover:bg-[#ECF5FF] border border-[#527699]/60 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0762C8]"
          aria-label="Tutup formulir pendaftaran"
        >
          <svg
            className="h-5 w-5"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth="2"
            stroke="currentColor"
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      {/* Scrollable Modal Content */}
      <div ref={bodyScrollRef} className="p-5 sm:p-7 pb-8 overflow-y-auto flex-1">
        {status === "success" && isFormComplete && ktpPhoto && housePhoto ? (
          <div className="space-y-5 animate-fadeIn">
            <div className="text-center space-y-2">
              <div
                className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#ECFDF5] text-[#065F46] border border-[#065F46]/25"
                aria-hidden="true"
              >
                <svg
                  className="h-7 w-7"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth="2.5"
                  stroke="currentColor"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                </svg>
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-[#021D3B]">
                Data dan Foto Siap Dikirim ke WhatsApp
              </h2>
              <p className="text-sm text-[#484848] max-w-lg mx-auto leading-relaxed">
                Seluruh data wajib beserta foto KTP dan foto rumah usaha telah lengkap. Lanjutkan
                pengiriman ke WhatsApp Koordinator Resmi WINGS Food.
              </p>
            </div>

            {popupBlocked && (
              <div
                role="alert"
                className="rounded-2xl border border-[#92400E]/40 bg-[#FFFBEB] p-3.5 text-xs sm:text-sm font-semibold text-[#92400E]"
              >
                Tab WhatsApp ditahan otomatis oleh browser Anda. Klik tombol hijau{" "}
                <strong>Buka Chat WhatsApp</strong> di bawah ini untuk langsung membuka ruang
                obrolan.
              </div>
            )}

            {/* Registration Summary */}
            <div className="rounded-2xl bg-[#F8FBFE] border border-[#CCE6FF] p-4 text-xs sm:text-sm space-y-2">
              <div className="flex flex-wrap justify-between items-center gap-2 pb-2 border-b border-[#CCE6FF]">
                <span className="font-bold text-[#0762C8]">Ringkasan Pendaftaran</span>
                <span className="inline-flex items-center gap-1 bg-[#ECFDF5] text-[#065F46] px-2.5 py-0.5 rounded-full font-bold text-xs border border-[#065F46]/20">
                  Data &amp; 2 Foto Lengkap
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#484848]">Nama Pemilik:</span>
                <span className="font-bold text-[#021D3B] text-right">{formData.fullName.trim()}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#484848]">Nama Toko / Usaha:</span>
                <span className="font-bold text-[#021D3B] text-right">{formData.storeName.trim()}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#484848]">No. WhatsApp:</span>
                <span className="font-bold text-[#021D3B] text-right">{formData.phone.trim()}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#484848]">Lokasi Usaha:</span>
                <span className="font-bold text-[#021D3B] text-right">{formData.city.trim()}</span>
              </div>
              <div className="flex justify-between gap-3 pt-2 border-t border-[#CCE6FF]">
                <span className="text-[#484848]">Paket Dipilih:</span>
                <span className="font-bold text-[#C23007] text-right">
                  {selectedPkgObj.name} ({selectedPkgObj.price})
                </span>
              </div>
              <div className="flex flex-wrap justify-between items-center gap-2 pt-2 border-t border-[#CCE6FF]">
                <span className="text-[#484848]">Tujuan Pengajuan:</span>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[#0762C8]">{WHATSAPP_COORDINATOR_DISPLAY}</span>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyText(
                        "waNumber",
                        WHATSAPP_COORDINATOR_DISPLAY,
                        "Nomor Koordinator disalin."
                      )
                    }
                    className="min-h-[36px] rounded-lg border border-[#527699]/60 bg-white px-2.5 py-1 text-xs font-bold text-[#021D3B] hover:bg-[#ECF5FF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0762C8]"
                  >
                    Salin No.
                  </button>
                </div>
              </div>
              {feedbackNotice.waNumber && (
                <p role="status" className="text-xs font-semibold text-[#065F46] text-right">
                  {feedbackNotice.waNumber}
                </p>
              )}
            </div>

            {/* Uploaded Photos Attachment Panel */}
            <div className="rounded-2xl border border-[#CCE6FF] bg-white p-4 space-y-3">
              <div>
                <h3 className="text-sm font-bold text-[#021D3B]">
                  Lampiran Foto Wajib untuk WhatsApp
                </h3>
                <p className="text-xs text-[#484848] mt-0.5 leading-relaxed">
                  Tautan WhatsApp mengisi teks pendaftaran secara otomatis. Lampirkan 2 foto di
                  bawah ini ke ruang chat WhatsApp dengan tombol Salin Foto lalu tempel (Ctrl+V),
                  tombol Unduh, atau tombol Bagikan HP.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {(
                  [
                    {
                      kind: "ktp" as const,
                      title: "Foto KTP Pemilik",
                      photo: ktpPhoto,
                      alt: "Foto KTP pemilik usaha siap kirim ke WhatsApp",
                    },
                    {
                      kind: "house" as const,
                      title: "Foto Rumah / Tempat Usaha",
                      photo: housePhoto,
                      alt: "Foto rumah atau lokasi usaha siap kirim ke WhatsApp",
                    },
                  ] as const
                ).map((item) => (
                  <div
                    key={item.kind}
                    className="rounded-xl border border-[#CCE6FF] bg-[#F8FBFE] p-3 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#021D3B]">{item.title}</span>
                      <span className="text-xs font-medium text-[#484848]">
                        {item.photo.sizeLabel}
                      </span>
                    </div>
                    <div className="aspect-[16/10] w-full overflow-hidden rounded-lg border border-[#CCE6FF] bg-white">
                      <img
                        src={item.photo.previewUrl}
                        alt={item.alt}
                        width={item.photo.width}
                        height={item.photo.height}
                        className="h-full w-full object-contain"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopyPhoto(item.kind)}
                        className="min-h-[44px] rounded-xl border border-[#527699] bg-white px-2.5 py-2 text-xs font-bold text-[#021D3B] hover:bg-[#ECF5FF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0762C8]"
                      >
                        Salin Foto
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadPhotoFile(item.photo)}
                        className="min-h-[44px] rounded-xl border border-[#527699] bg-white px-2.5 py-2 text-xs font-bold text-[#021D3B] hover:bg-[#ECF5FF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0762C8]"
                      >
                        Unduh
                      </button>
                    </div>
                    {feedbackNotice[item.kind] && (
                      <p role="status" className="text-xs font-semibold text-[#065F46]">
                        {feedbackNotice[item.kind]}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Primary WhatsApp & Share Actions */}
            <div className="space-y-2.5 pt-1">
              <a
                href={whatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2.5 rounded-xl bg-[#067A1E] hover:bg-[#056318] text-white py-3.5 px-5 text-sm sm:text-base font-bold shadow-md transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#067A1E]"
              >
                <svg className="w-5 h-5 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z" />
                </svg>
                <span>Buka Chat WhatsApp ({WHATSAPP_COORDINATOR_DISPLAY})</span>
              </a>

              {canShareFiles && (
                <button
                  type="button"
                  onClick={handleNativeShareWithPhotos}
                  className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0762C8] hover:bg-[#004EA8] text-white py-3 px-5 text-sm font-bold shadow-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0762C8]"
                >
                  <span>Kirim Teks + 2 Foto Langsung (Share HP)</span>
                </button>
              )}

              {feedbackNotice.share && (
                <p role="status" className="text-center text-xs font-semibold text-[#0762C8]">
                  {feedbackNotice.share}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    handleCopyText("waText", whatsAppText, "Teks pendaftaran berhasil disalin.")
                  }
                  className="min-h-[44px] rounded-xl border border-[#527699] bg-white py-2.5 px-3 text-xs font-bold text-[#021D3B] hover:bg-[#ECF5FF] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0762C8]"
                >
                  Salin Teks Pesan
                </button>
                <button
                  type="button"
                  onClick={() => setStatus("idle")}
                  className="min-h-[44px] rounded-xl border border-[#527699] bg-white py-2.5 px-3 text-xs font-bold text-[#021D3B] hover:bg-[#ECF5FF] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0762C8]"
                >
                  Ubah Data / Foto
                </button>
                <button
                  type="button"
                  onClick={handleFinishAndClose}
                  className="min-h-[44px] rounded-xl border border-[#527699] bg-[#F8FBFE] py-2.5 px-3 text-xs font-bold text-[#021D3B] hover:bg-slate-100 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0762C8]"
                >
                  Selesai &amp; Tutup
                </button>
              </div>

              {feedbackNotice.waText && (
                <p role="status" className="text-center text-xs font-semibold text-[#065F46]">
                  {feedbackNotice.waText}
                </p>
              )}
            </div>
          </div>
        ) : (
          <form noValidate onSubmit={handleSubmit} className="space-y-6">
            {submitBlockedSummary && (
              <div
                role="alert"
                className="rounded-2xl border-2 border-[#B91C1C] bg-[#FEF2F2] p-4 text-xs sm:text-sm text-[#B91C1C] space-y-1"
              >
                <div className="flex items-start gap-2 font-bold">
                  <svg
                    className="h-5 w-5 shrink-0 mt-0.5"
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
                  <span>{submitBlockedSummary}</span>
                </div>
              </div>
            )}

            {/* 1. Package Selector Radio Group */}
            <fieldset>
              <legend className="text-sm font-bold text-[#021D3B] mb-2.5">
                1. Pilih Paket Kemitraan
              </legend>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {PARTNERSHIP_PACKAGES.map((pkg) => {
                  const isSelected = formData.selectedPkg === pkg.id;
                  return (
                    <label key={pkg.id} className="relative block">
                      <input
                        type="radio"
                        name="selectedPkg"
                        value={pkg.id}
                        checked={isSelected}
                        onChange={() => setFormData({ ...formData, selectedPkg: pkg.id })}
                        className="visually-hidden peer"
                      />
                      <span
                        className={`block h-full rounded-2xl p-3.5 border transition-colors peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#0762C8] ${
                          isSelected
                            ? "bg-[#F4FAFF] border-2 border-[#0762C8]"
                            : "bg-white border-[#527699]/60 hover:border-[#0762C8]"
                        }`}
                      >
                        <span className="flex items-center justify-between">
                          <span className="text-xs font-extrabold text-[#0762C8]">
                            {pkg.code}
                          </span>
                          {isSelected && (
                            <span
                              className="w-5 h-5 rounded-full bg-[#0762C8] text-white flex items-center justify-center text-xs font-bold"
                              aria-hidden="true"
                            >
                              ✓
                            </span>
                          )}
                        </span>
                        <span className="block font-extrabold text-[#021D3B] text-sm mt-1">
                          {pkg.name}
                        </span>
                        <span className="block text-sm font-bold text-[#C23007] mt-0.5">
                          {pkg.price}
                        </span>
                        <span className="block text-xs text-[#484848] mt-1 leading-snug">
                          {pkg.highlight}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            {/* 2. Owner and Store Info */}
            <fieldset className="space-y-4">
              <legend className="text-sm font-bold text-[#021D3B]">
                2. Data Pemilik &amp; Lokasi Usaha
              </legend>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Full Name */}
                <div className="space-y-1.5">
                  <label htmlFor="fullName" className="block text-sm font-bold text-[#021D3B]">
                    Nama Lengkap Pemilik{" "}
                    <span aria-hidden="true" className="text-[#B91C1C]">
                      *
                    </span>
                  </label>
                  <p id="fullName-hint" className="text-xs text-[#484848]">
                    Harus sesuai dengan nama pada KTP yang diunggah.
                  </p>
                  <input
                    ref={fullNameRef}
                    id="fullName"
                    name="fullName"
                    type="text"
                    required
                    autoComplete="name"
                    enterKeyHint="next"
                    placeholder="Contoh: Budi Santoso"
                    value={formData.fullName}
                    aria-invalid={errors.fullName ? "true" : "false"}
                    aria-describedby={
                      errors.fullName ? "fullName-hint fullName-error" : "fullName-hint"
                    }
                    onChange={(e) => handleTextChange("fullName", e.target.value)}
                    onBlur={() => handleTextBlur("fullName")}
                    className={`w-full min-h-[48px] rounded-xl border px-3.5 py-2.5 text-base font-medium text-[#021D3B] placeholder:text-[#5F6368] focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-[#0762C8] ${
                      errors.fullName
                        ? "border-2 border-[#B91C1C] bg-[#FEF2F2]"
                        : "border-[#527699] bg-[#F8FBFE]"
                    }`}
                  />
                  {errors.fullName && (
                    <p
                      id="fullName-error"
                      className="flex items-start gap-1.5 text-xs font-semibold text-[#B91C1C]"
                    >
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
                      <span>{errors.fullName}</span>
                    </p>
                  )}
                </div>

                {/* WhatsApp Phone */}
                <div className="space-y-1.5">
                  <label htmlFor="phone" className="block text-sm font-bold text-[#021D3B]">
                    Nomor WhatsApp Aktif{" "}
                    <span aria-hidden="true" className="text-[#B91C1C]">
                      *
                    </span>
                  </label>
                  <p id="phone-hint" className="text-xs text-[#484848]">
                    Nomor aktif untuk konfirmasi pengiriman showcase.
                  </p>
                  <input
                    ref={phoneRef}
                    id="phone"
                    name="phone"
                    type="tel"
                    inputMode="tel"
                    required
                    autoComplete="tel"
                    enterKeyHint="next"
                    placeholder="Contoh: 081234567890"
                    value={formData.phone}
                    aria-invalid={errors.phone ? "true" : "false"}
                    aria-describedby={errors.phone ? "phone-hint phone-error" : "phone-hint"}
                    onChange={(e) => handleTextChange("phone", e.target.value)}
                    onBlur={() => handleTextBlur("phone")}
                    className={`w-full min-h-[48px] rounded-xl border px-3.5 py-2.5 text-base font-medium text-[#021D3B] placeholder:text-[#5F6368] focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-[#0762C8] ${
                      errors.phone
                        ? "border-2 border-[#B91C1C] bg-[#FEF2F2]"
                        : "border-[#527699] bg-[#F8FBFE]"
                    }`}
                  />
                  {errors.phone && (
                    <p
                      id="phone-error"
                      className="flex items-start gap-1.5 text-xs font-semibold text-[#B91C1C]"
                    >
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
                      <span>{errors.phone}</span>
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Store Name */}
                <div className="space-y-1.5">
                  <label htmlFor="storeName" className="block text-sm font-bold text-[#021D3B]">
                    Nama Toko / Kios / Warung{" "}
                    <span aria-hidden="true" className="text-[#B91C1C]">
                      *
                    </span>
                  </label>
                  <input
                    ref={storeNameRef}
                    id="storeName"
                    name="storeName"
                    type="text"
                    required
                    enterKeyHint="next"
                    placeholder="Contoh: Toko Berkah Abadi"
                    value={formData.storeName}
                    aria-invalid={errors.storeName ? "true" : "false"}
                    aria-describedby={errors.storeName ? "storeName-error" : undefined}
                    onChange={(e) => handleTextChange("storeName", e.target.value)}
                    onBlur={() => handleTextBlur("storeName")}
                    className={`w-full min-h-[48px] rounded-xl border px-3.5 py-2.5 text-base font-medium text-[#021D3B] placeholder:text-[#5F6368] focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-[#0762C8] ${
                      errors.storeName
                        ? "border-2 border-[#B91C1C] bg-[#FEF2F2]"
                        : "border-[#527699] bg-[#F8FBFE]"
                    }`}
                  />
                  {errors.storeName && (
                    <p
                      id="storeName-error"
                      className="flex items-start gap-1.5 text-xs font-semibold text-[#B91C1C]"
                    >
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
                      <span>{errors.storeName}</span>
                    </p>
                  )}
                </div>

                {/* City */}
                <div className="space-y-1.5">
                  <label htmlFor="city" className="block text-sm font-bold text-[#021D3B]">
                    Kota / Kabupaten Lokasi Toko{" "}
                    <span aria-hidden="true" className="text-[#B91C1C]">
                      *
                    </span>
                  </label>
                  <input
                    ref={cityRef}
                    id="city"
                    name="city"
                    type="text"
                    required
                    autoComplete="address-level2"
                    enterKeyHint="next"
                    placeholder="Contoh: Surabaya, Sidoarjo, Malang"
                    value={formData.city}
                    aria-invalid={errors.city ? "true" : "false"}
                    aria-describedby={errors.city ? "city-error" : undefined}
                    onChange={(e) => handleTextChange("city", e.target.value)}
                    onBlur={() => handleTextBlur("city")}
                    className={`w-full min-h-[48px] rounded-xl border px-3.5 py-2.5 text-base font-medium text-[#021D3B] placeholder:text-[#5F6368] focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-[#0762C8] ${
                      errors.city
                        ? "border-2 border-[#B91C1C] bg-[#FEF2F2]"
                        : "border-[#527699] bg-[#F8FBFE]"
                    }`}
                  />
                  {errors.city && (
                    <p
                      id="city-error"
                      className="flex items-start gap-1.5 text-xs font-semibold text-[#B91C1C]"
                    >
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
                      <span>{errors.city}</span>
                    </p>
                  )}
                </div>
              </div>
            </fieldset>

            {/* 3. Required Photo Uploads */}
            <fieldset className="space-y-3.5">
              <legend className="text-sm font-bold text-[#021D3B]">
                3. Unggah Foto Persyaratan Wajib
              </legend>
              <p className="text-xs text-[#484848] leading-relaxed">
                Foto KTP dan foto rumah atau tempat yang akan dijadikan usaha wajib diunggah agar
                formulir dapat dikirim ke WhatsApp koordinator resmi. Foto diproses langsung di
                perangkat Anda.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <PhotoUploadField
                  id="ktp-photo"
                  name="ktpPhoto"
                  label="Foto KTP Pemilik"
                  hint="Pastikan seluruh kartu KTP dan NIK terbaca jelas, tidak silau atau buram."
                  uploadPrompt="Pilih atau Ambil Foto KTP"
                  previewAlt="Pratinjau foto KTP pemilik usaha"
                  photo={ktpPhoto}
                  isProcessing={processingPhoto.ktp}
                  error={errors.ktpPhoto}
                  inputRef={ktpInputRef}
                  onFileSelected={(file) => handlePhotoSelect("ktp", file)}
                  onRemove={() => handlePhotoRemove("ktp")}
                  onValidationError={(msg) => updatePhotoError("ktpPhoto", msg)}
                />

                <PhotoUploadField
                  id="house-photo"
                  name="housePhoto"
                  label="Foto Rumah / Lokasi Usaha"
                  hint="Foto tampak depan rumah, teras, warung, atau kios tempat usaha AQUVIVA."
                  uploadPrompt="Pilih atau Ambil Foto Rumah / Usaha"
                  previewAlt="Pratinjau foto rumah atau tempat usaha"
                  photo={housePhoto}
                  isProcessing={processingPhoto.house}
                  error={errors.housePhoto}
                  inputRef={houseInputRef}
                  onFileSelected={(file) => handlePhotoSelect("house", file)}
                  onRemove={() => handlePhotoRemove("house")}
                  onValidationError={(msg) => updatePhotoError("housePhoto", msg)}
                />
              </div>
            </fieldset>

            {/* 4. Optional Notes */}
            <div className="space-y-1.5">
              <label htmlFor="notes" className="block text-sm font-bold text-[#021D3B]">
                4. Catatan Tambahan (Opsional)
              </label>
              <textarea
                id="notes"
                name="notes"
                rows={2}
                placeholder="Contoh: Alamat lengkap jalan / RT RW / patokan dekat masjid..."
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                className="w-full rounded-xl border border-[#527699] bg-[#F8FBFE] px-3.5 py-2.5 text-base font-medium text-[#021D3B] placeholder:text-[#5F6368] focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-[#0762C8]"
              />
            </div>

            {/* Live Completeness Checklist */}
            <div
              className={`rounded-2xl border p-3.5 text-xs space-y-2 ${
                isFormComplete
                  ? "border-[#065F46]/30 bg-[#ECFDF5] text-[#065F46]"
                  : "border-[#CCE6FF] bg-[#F4FAFF] text-[#021D3B]"
              }`}
            >
              <div className="flex items-center justify-between gap-2 font-bold">
                <span>Status Kelengkapan Formulir</span>
                <span>
                  {isFormComplete
                    ? "Lengkap (Siap Dikirim)"
                    : `Kurang ${missingFields.length} bagian wajib`}
                </span>
              </div>
              <ul className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                {[
                  { label: "Data Pemilik & Toko", ok: textSectionComplete },
                  { label: "Foto KTP Pemilik", ok: Boolean(ktpPhoto) },
                  { label: "Foto Rumah / Usaha", ok: Boolean(housePhoto) },
                ].map((item) => (
                  <li key={item.label} className="flex items-center gap-1.5 font-medium">
                    <span aria-hidden="true" className="font-bold">
                      {item.ok ? "✓" : "•"}
                    </span>
                    <span>
                      {item.label}: {item.ok ? "Lengkap" : "Belum lengkap"}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Submit Button */}
            <div className="space-y-2">
              <button
                type="submit"
                disabled={isProcessingAnyPhoto}
                className={`w-full min-h-[50px] inline-flex items-center justify-center gap-2.5 rounded-xl py-3.5 px-5 text-sm sm:text-base font-bold shadow-md transition-colors focus-visible:outline-3 focus-visible:outline-offset-2 ${
                  isFormComplete
                    ? "bg-[#D83508] hover:bg-[#B82B05] text-white focus-visible:outline-[#0762C8]"
                    : "bg-[#021D3B] hover:bg-[#0B2D52] text-white focus-visible:outline-[#0762C8]"
                }`}
              >
                <svg className="w-5 h-5 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z" />
                </svg>
                <span>
                  {isProcessingAnyPhoto
                    ? "Memproses Foto..."
                    : "Kirim Pendaftaran ke WhatsApp"}
                </span>
              </button>

              <p className="text-center text-xs text-[#484848]">
                Pengiriman ke WhatsApp Koordinator ({WHATSAPP_COORDINATOR_DISPLAY}) hanya dapat
                dilakukan setelah seluruh data dan 2 foto wajib terisi.
              </p>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
}
