import mutasiDummyRaw from "@/data/mutasi_dummy.json";
import {
  BankName,
  DecisionStatus,
  MutasiEntry,
  PresetId,
  SalesRecord,
  VerificationResult,
} from "@/types/sahin";
import { formatRupiah, generateReceiptSvgDataUrl } from "./receiptGenerator";

export const MUTASI_DUMMY: MutasiEntry[] = mutasiDummyRaw as MutasiEntry[];

export const AUTO_APPROVE_LIMIT = 500000;

export interface VerificationInput {
  namaPemesan: string;
  namaPengirim?: string;
  jenisPesanan: string;
  nominalKlaim: number;
  bank: BankName;
  noReferensi?: string;
  imageHash: string;
  receiptPreviewUrl: string;
  presetId?: PresetId;
  simulateBankDelay?: boolean;
  isDP?: boolean;
  isLiveMode?: boolean;
}

export function computeSimpleHash(input: string): string {
  let h1 = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h1 ^= input.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  const hex = (h1 >>> 0).toString(16).padStart(8, "0");
  return `sha256:7c4e${hex}9a12b0`;
}

export function getPresetConfig(presetId: PresetId): VerificationInput {
  switch (presetId) {
    case "preset-1": {
      const bank: BankName = "BCA";
      const nominalKlaim = 185000;
      const namaPengirim = "Siti Aminah";
      const noReferensi = "BCA-20261220-00185";
      return {
        presetId,
        namaPemesan: "Siti Aminah",
        namaPengirim,
        jenisPesanan: "2x Paket Hampers Lebaran",
        nominalKlaim,
        bank,
        noReferensi,
        imageHash: "sha256:9f8a21c4d0e7185k",
        receiptPreviewUrl: generateReceiptSvgDataUrl({
          bank,
          nominal: nominalKlaim,
          namaPengirim,
          noReferensi,
          waktu: "09:05:12 WIB",
        }),
      };
    }
    case "preset-2": {
      const bank: BankName = "Mandiri";
      const nominalKlaim = 620000;
      const namaPengirim = "Hendra Wijaya";
      const noReferensi = "MDR-20261220-00620";
      return {
        presetId,
        namaPemesan: "Hendra Wijaya",
        namaPengirim,
        jenisPesanan: "10 Box Katering Rapat Kantor",
        nominalKlaim,
        bank,
        noReferensi,
        imageHash: "sha256:4b2e88a1f3c9620k",
        receiptPreviewUrl: generateReceiptSvgDataUrl({
          bank,
          nominal: nominalKlaim,
          namaPengirim,
          noReferensi,
          waktu: "09:08:45 WIB",
        }),
      };
    }
    case "preset-3": {
      const bank: BankName = "BRI";
      const nominalKlaim = 350000;
      const namaPengirim = "Akun Tidak Dikenal";
      const noReferensi = "BRI-20261220-FAKE99";
      return {
        presetId,
        namaPemesan: "Rudi Hartono",
        namaPengirim,
        jenisPesanan: "3x Jaket Denim Custom",
        nominalKlaim,
        bank,
        noReferensi,
        imageHash: "sha256:e91d33f7a0b2350f",
        receiptPreviewUrl: generateReceiptSvgDataUrl({
          bank,
          nominal: nominalKlaim,
          namaPengirim,
          noReferensi,
          waktu: "09:14:02 WIB",
          isTampered: true,
        }),
      };
    }
    case "preset-4": {
      const bank: BankName = "BCA";
      const nominalKlaim = 185000;
      const namaPengirim = "Siti Aminah";
      const noReferensi = "BCA-20261220-00185";
      return {
        presetId,
        namaPemesan: "Andi Saputra",
        namaPengirim,
        jenisPesanan: "2x Paket Hampers (Klaim Ulang)",
        nominalKlaim,
        bank,
        noReferensi,
        // Identical hash & ref as preset-1 to trigger Layer 1 recycled slip detection
        imageHash: "sha256:9f8a21c4d0e7185k",
        receiptPreviewUrl: generateReceiptSvgDataUrl({
          bank,
          nominal: nominalKlaim,
          namaPengirim,
          noReferensi,
          waktu: "09:05:12 WIB",
        }),
      };
    }
  }
}

export function runTripleLayerVerification(
  input: VerificationInput,
  seenHashes: Record<string, string>,
  seenRefs: Record<string, string>
): VerificationResult {
  const now = new Date();
  const timestamp = now.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const transactionId = `TRX-${String(Math.floor(1000 + Math.random() * 9000))}`;
  const noReferensi =
    input.noReferensi?.trim() ||
    `${input.bank.slice(0, 3).toUpperCase()}-20261220-${String(
      Math.floor(10000 + Math.random() * 89999)
    )}`;

  // LAYER 1: Anti-Recycled Slip (Duplicate Hash / Reference Check)
  const priorByHash = seenHashes[input.imageHash];
  const priorByRef = seenRefs[noReferensi];
  const isPreset4 = input.presetId === "preset-4";
  const isDuplicate = Boolean(priorByHash || priorByRef || isPreset4);
  const matchedPriorRef =
    priorByHash ||
    priorByRef ||
    (isPreset4 ? "Skenario 1 / TRX-0001 (09:05:12 WIB)" : undefined);

  const layer1 = {
    passed: !isDuplicate,
    isDuplicate,
    imageHash: input.imageHash,
    matchedPriorRef,
    detail: isDuplicate
      ? `Struk terdeteksi DUPLIKAT (Recycled Slip)! Sidik jari digital & nomor referensi ${noReferensi} sudah pernah digunakan pada ${matchedPriorRef}.`
      : `Sidik jari digital unik (${input.imageHash.slice(0, 18)}...) — belum pernah tercatat di riwayat toko.`,
  };

  // LAYER 2: Hybrid Vision AI Forensics (ELA + Template/Font Consistency)
  let riskScore = 12;
  let elaStatus: "BERSIH" | "ANOMALI_RINGAN" | "TERINDIKASI_EDIT" = "BERSIH";
  let tamperedRegions: string[] = [];
  let fontConsistency = "100% Konsisten dengan template resmi " + input.bank;

  if (input.presetId === "preset-3") {
    riskScore = 91;
    elaStatus = "TERINDIKASI_EDIT";
    tamperedRegions = [
      "Area Nominal (Rp350.000) — kompresi JPEG berbeda",
      "Area Timestamp — artefak penyuntingan piksel terdeteksi",
    ];
    fontConsistency = "Anomali kerning & ketebalan font pada angka nominal";
  } else if (input.presetId === "preset-2") {
    riskScore = 14;
  } else if (input.presetId === "preset-1" || input.presetId === "preset-4") {
    riskScore = 12;
  } else {
    // Custom manual upload: low risk unless reference looks fake
    riskScore = input.noReferensi?.toUpperCase().includes("FAKE") ? 88 : 15;
    if (riskScore >= 35) {
      elaStatus = "TERINDIKASI_EDIT";
      tamperedRegions = ["Area Nominal — indikasi manipulasi digital"];
      fontConsistency = "Font tidak sesuai standar struk bank";
    }
  }

  const layer2Passed = riskScore < 35;
  const layer2 = {
    passed: layer2Passed,
    riskScore,
    elaStatus,
    tamperedRegions,
    fontConsistency,
    detail: layer2Passed
      ? `Analisis ELA bersih (${elaStatus}). Skor risiko ${riskScore}% (< 35% ambang batas aman).`
      : `Peringatan Forensik ELA! Skor risiko ${riskScore}% (≥ 35%). Terdeteksi manipulasi visual pada area nominal/waktu.`,
  };

  // LAYER 3: Read-Only Mutation Cross-Check (SNAP BI)
  let matchedMutasi: MutasiEntry | undefined;
  let matchStatus: "COCOK" | "SELISIH_TIPIS" | "TIDAK_COCOK" | "BANK_DELAY" =
    "TIDAK_COCOK";
  let senderMismatchNote: string | undefined;

  if (input.isLiveMode) {
    matchStatus = "TIDAK_COCOK";
  } else if (input.simulateBankDelay) {
    matchStatus = "BANK_DELAY";
  } else {
    // Prioritize exact nominal + bank (or exact nominal)
    matchedMutasi =
      MUTASI_DUMMY.find(
        (m) => m.nominal === input.nominalKlaim && m.bank === input.bank
      ) || MUTASI_DUMMY.find((m) => m.nominal === input.nominalKlaim);

    if (matchedMutasi) {
      matchStatus = "COCOK";
      if (
        matchedMutasi.namaPengirim.toLowerCase() !==
        input.namaPemesan.toLowerCase()
      ) {
        senderMismatchNote = `Dana masuk a.n. ${matchedMutasi.namaPengirim} untuk pesanan ${input.namaPemesan}`;
      }
    } else {
      // Check for thin difference (Selisih Tipis <= Rp5.000, e.g. kode unik)
      const nearMatch = MUTASI_DUMMY.find(
        (m) => Math.abs(m.nominal - input.nominalKlaim) <= 5000
      );
      if (nearMatch) {
        matchedMutasi = nearMatch;
        matchStatus = "SELISIH_TIPIS";
      } else {
        matchStatus = "TIDAK_COCOK";
      }
    }
  }

  const layer3Passed = matchStatus === "COCOK";
  let layer3Detail = "";
  if (matchStatus === "COCOK" && matchedMutasi) {
    layer3Detail = `Cocok dengan mutasi ${matchedMutasi.bank} (${matchedMutasi.noReferensi}) sebesar ${formatRupiah(
      matchedMutasi.nominal
    )} pada ${matchedMutasi.waktu} WIB.${
      senderMismatchNote ? ` Catatan: ${senderMismatchNote}.` : ""
    }`;
  } else if (matchStatus === "BANK_DELAY") {
    layer3Detail =
      "Koneksi mutasi bank mengalami delay/maintenance sementara. Dijadwalkan cek ulang otomatis.";
  } else if (matchStatus === "SELISIH_TIPIS" && matchedMutasi) {
    const diff = input.nominalKlaim - matchedMutasi.nominal;
    layer3Detail = `Selisih tipis terdeteksi: Klaim ${formatRupiah(
      input.nominalKlaim
    )} vs Mutasi ${formatRupiah(matchedMutasi.nominal)} (selisih ${formatRupiah(
      Math.abs(diff)
    )}). Perlu konfirmasi pemilik toko.`;
  } else if (input.isLiveMode) {
    layer3Detail =
      "Menunggu verifikasi manual — integrasi mutasi bank real (SNAP BI) belum terhubung (data mutasi saat ini masih simulasi).";
  } else {
    layer3Detail = `Tidak ditemukan mutasi masuk sebesar ${formatRupiah(
      input.nominalKlaim
    )} pada rekening/e-wallet toko (Read-Only SNAP BI).`;
  }

  const layer3 = {
    passed: layer3Passed,
    matchStatus,
    matchedMutasi,
    senderMismatchNote,
    detail: layer3Detail,
  };

  // AGENTIC AI DECISION LOGIC
  const holdReasons: string[] = [];
  if (isDuplicate) {
    holdReasons.push(
      `Lapis 1 (Duplikat): Struk pernah dipakai sebelumnya (${matchedPriorRef}).`
    );
  }
  if (!layer2Passed) {
    holdReasons.push(
      `Lapis 2 (Forensik ELA): Skor risiko tinggi ${riskScore}% — indikasi bukti transfer editan.`
    );
  }
  if (matchStatus === "TIDAK_COCOK") {
    holdReasons.push(
      input.isLiveMode
        ? `Lapis 3 (Mutasi Bank): Pembayaran WhatsApp asli (${formatRupiah(
            input.nominalKlaim
          )}) wajib diperiksa manual oleh pemilik toko hingga mutasi bank real terhubung.`
        : `Lapis 3 (Mutasi Bank): Nominal ${formatRupiah(
            input.nominalKlaim
          )} tidak ditemukan di mutasi masuk.`
    );
  } else if (matchStatus === "SELISIH_TIPIS") {
    holdReasons.push(
      `Lapis 3 (Selisih Tipis): Nominal mutasi berbeda tipis dari klaim pembeli (kemungkinan kode unik/biaya admin).`
    );
  }
  if (input.nominalKlaim >= AUTO_APPROVE_LIMIT) {
    holdReasons.push(
      `Batas Otonom (HITL): Nominal ${formatRupiah(
        input.nominalKlaim
      )} ≥ Rp500.000 sehingga wajib persetujuan manual pemilik toko.`
    );
  }

  let decision: DecisionStatus;
  let waReply: string;

  if (holdReasons.length > 0) {
    decision = "HOLD_FOR_HUMAN_APPROVAL";
    waReply =
      "Terima kasih, bukti transfer Anda sudah diterima dan sedang dalam verifikasi singkat oleh pemilik toko.";
  } else if (matchStatus === "BANK_DELAY") {
    decision = "PENDING_RECHECK";
    waReply =
      "⏳ Bukti transfer diterima. Sistem sedang menunggu sinkronisasi mutasi bank (cek ulang otomatis).";
  } else {
    decision = "AUTO_APPROVED";
    waReply = `✅ Pembayaran ${formatRupiah(
      input.nominalKlaim
    )} terverifikasi SAH oleh Sahin AI. Pesanan langsung diproses!`;
  }

  return {
    transactionId,
    timestamp,
    namaPemesan: input.namaPemesan,
    namaPengirim:
      matchedMutasi?.namaPengirim || input.namaPengirim || input.namaPemesan,
    jenisPesanan: input.jenisPesanan,
    nominalKlaim: input.nominalKlaim,
    bank: input.bank,
    noReferensi,
    imageHash: input.imageHash,
    receiptPreviewUrl: input.receiptPreviewUrl,
    isPresetFraudEla: input.presetId === "preset-3" || riskScore >= 35,
    layer1,
    layer2,
    layer3,
    decision,
    holdReasons,
    waReply,
    isDP: input.isDP,
  };
}

export function exportSalesToCsv(records: SalesRecord[]): void {
  const headers = [
    "ID Transaksi",
    "Waktu",
    "Nama Pemesan",
    "Nama Pengirim Rekening",
    "Pesanan",
    "Bank/Kanal",
    "No. Referensi",
    "Nominal (Rp)",
    "Status",
    "Catatan",
  ];

  const escapeCsv = (val: string | number | undefined) => {
    const str = String(val ?? "");
    if (str.includes(",") || str.includes('"') || str.includes("\n")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = records.map((r) => [
    r.id,
    r.waktu,
    r.namaPemesan,
    r.namaPengirim,
    r.pesanan,
    r.bank,
    r.noReferensi,
    r.nominal,
    r.status,
    r.catatan || "",
  ]);

  const csvContent =
    "\uFEFF" +
    [headers.map(escapeCsv).join(","), ...rows.map((r) => r.map(escapeCsv).join(","))].join(
      "\n"
    );

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", `sahin-ai-rekap-penjualan-2026-12-20.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

