import type { UploadedPhoto } from "./photoUpload";

export const WHATSAPP_COORDINATOR_NUMBER = "6285143114914";
export const WHATSAPP_COORDINATOR_DISPLAY = "+62 851-4311-4914";

export interface PackageOption {
  id: string;
  code: string;
  name: string;
  price: string;
  highlight: string;
}

export const PARTNERSHIP_PACKAGES: PackageOption[] = [
  {
    id: "PAKET PEMULA AQUVIVA",
    code: "01",
    name: "Paket Pemula",
    price: "Rp1.000.000",
    highlight: "Showcase 1 Pintu 4 Rak + 200 Pack",
  },
  {
    id: "PAKET JURAGAN AQUVIVA",
    code: "02",
    name: "Paket Juragan",
    price: "Rp2.500.000",
    highlight: "Showcase 1 Pintu 5 Rak + 600 Pack",
  },
  {
    id: "PAKET DISTRIBUTOR AQUVIVA",
    code: "03",
    name: "Paket Distributor",
    price: "Rp5.000.000",
    highlight: "Showcase Jumbo 2 Pintu + 1.700 Pack",
  },
];

export interface RegistrationFormData {
  fullName: string;
  storeName: string;
  phone: string;
  city: string;
  selectedPkg: string;
  notes: string;
}

export type RequiredFieldKey =
  | "fullName"
  | "phone"
  | "storeName"
  | "city"
  | "ktpPhoto"
  | "housePhoto";

export const REQUIRED_FIELD_ORDER: RequiredFieldKey[] = [
  "fullName",
  "phone",
  "storeName",
  "city",
  "ktpPhoto",
  "housePhoto",
];

export const REQUIRED_FIELD_LABELS: Record<RequiredFieldKey, string> = {
  fullName: "Nama Lengkap Pemilik",
  phone: "Nomor WhatsApp Aktif",
  storeName: "Nama Toko / Kios / Warung",
  city: "Kota / Kabupaten Lokasi Toko",
  ktpPhoto: "Foto KTP Pemilik",
  housePhoto: "Foto Rumah / Tempat Usaha",
};

/** Validates a single required registration field against completeness and format rules. */
export function validateRegistrationField(
  field: RequiredFieldKey,
  formData: RegistrationFormData,
  ktpPhoto: UploadedPhoto | null,
  housePhoto: UploadedPhoto | null
): string | undefined {
  switch (field) {
    case "fullName": {
      const value = formData.fullName.trim();
      if (!value) return "Nama lengkap sesuai KTP wajib diisi.";
      if (value.length < 3) return "Masukkan nama lengkap minimal 3 huruf.";
      return undefined;
    }
    case "phone": {
      const raw = formData.phone.trim();
      if (!raw) return "Nomor WhatsApp aktif wajib diisi.";
      if (!/^[+\d\s()-]+$/.test(raw)) {
        return "Nomor WhatsApp hanya boleh berisi angka, spasi, +, atau tanda hubung.";
      }
      const digits = raw.replace(/\D/g, "");
      if (digits.length < 9 || digits.length > 15) {
        return "Masukkan nomor WhatsApp aktif yang valid (9 sampai 15 digit).";
      }
      return undefined;
    }
    case "storeName": {
      const value = formData.storeName.trim();
      if (!value) return "Nama toko, kios, atau tempat usaha wajib diisi.";
      if (value.length < 2) return "Masukkan nama toko minimal 2 huruf.";
      return undefined;
    }
    case "city": {
      const value = formData.city.trim();
      if (!value) return "Kota atau kabupaten lokasi usaha wajib diisi.";
      if (value.length < 2) return "Masukkan nama kota atau kabupaten minimal 2 huruf.";
      return undefined;
    }
    case "ktpPhoto":
      return ktpPhoto ? undefined : "Foto KTP wajib diunggah sebelum mengirim pendaftaran.";
    case "housePhoto":
      return housePhoto
        ? undefined
        : "Foto rumah atau lokasi usaha wajib diunggah sebelum mengirim pendaftaran.";
  }
}

/** Validates all required text fields and both mandatory photo uploads. */
export function validateAllRegistrationFields(
  formData: RegistrationFormData,
  ktpPhoto: UploadedPhoto | null,
  housePhoto: UploadedPhoto | null
): Partial<Record<RequiredFieldKey, string>> {
  const errors: Partial<Record<RequiredFieldKey, string>> = {};
  for (const field of REQUIRED_FIELD_ORDER) {
    const err = validateRegistrationField(field, formData, ktpPhoto, housePhoto);
    if (err) {
      errors[field] = err;
    }
  }
  return errors;
}

/** Formats the WhatsApp registration message including photo attachment confirmation. */
export function buildWhatsAppRegistrationText(
  formData: RegistrationFormData,
  ktpPhoto: UploadedPhoto,
  housePhoto: UploadedPhoto
): string {
  const notesValue = formData.notes.trim() || "-";
  return [
    "Halo Tim Kemitraan AQUVIVA,",
    "",
    "Saya ingin mendaftar program kemitraan resmi:",
    `- Nama Pemilik: ${formData.fullName.trim()}`,
    `- Nama Toko/Usaha: ${formData.storeName.trim()}`,
    `- No. WhatsApp: ${formData.phone.trim()}`,
    `- Kota/Kabupaten: ${formData.city.trim()}`,
    `- Pilihan Paket: ${formData.selectedPkg}`,
    `- Lampiran Foto Wajib: Foto KTP (${ktpPhoto.file.name}) & Foto Rumah/Lokasi Usaha (${housePhoto.file.name})`,
    `- Catatan Tambahan: ${notesValue}`,
    "",
    "Mohon informasi langkah verifikasi dan jadwal pengiriman selanjutnya. Terima kasih!",
  ].join("\n");
}

/** Builds the direct WhatsApp click-to-chat URL for the partnership coordinator. */
export function buildWhatsAppUrl(messageText: string): string {
  return `https://wa.me/${WHATSAPP_COORDINATOR_NUMBER}?text=${encodeURIComponent(messageText)}`;
}
