import { BankName } from "@/types/sahin";

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })
    .format(amount)
    .replace("IDR", "Rp")
    .replace(/\s+/g, "");
}

export function generateReceiptSvgDataUrl(params: {
  bank: BankName;
  nominal: number;
  namaPengirim: string;
  noReferensi: string;
  waktu: string;
  isTampered?: boolean;
}): string {
  const { bank, nominal, namaPengirim, noReferensi, waktu, isTampered } = params;
  const formattedNominal = formatRupiah(nominal);

  const bankColors: Record<BankName, { bg: string; accent: string; title: string }> = {
    BCA: { bg: "#005BAC", accent: "#003D79", title: "m-BCA Transfer Berhasil" },
    Mandiri: { bg: "#003D79", accent: "#FFB700", title: "Livin' by Mandiri" },
    BRI: { bg: "#00529C", accent: "#F37021", title: "BRImo Resi Transaksi" },
    SeaBank: { bg: "#EE4D2D", accent: "#D0391B", title: "SeaBank Transfer Instan" },
    DANA: { bg: "#118EEA", accent: "#0B6DB8", title: "DANA Kirim Uang" },
    GoPay: { bg: "#00AED6", accent: "#0088AA", title: "GoPay Bukti Transfer" },
  };

  const palette = bankColors[bank] || bankColors.BCA;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="420" viewBox="0 0 320 420">
    <rect width="320" height="420" rx="14" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="2"/>
    <rect width="320" height="72" rx="14" fill="${palette.bg}"/>
    <rect y="56" width="320" height="16" fill="${palette.bg}"/>
    <text x="160" y="34" text-anchor="middle" fill="#FFFFFF" font-family="system-ui, -apple-system, sans-serif" font-size="14" font-weight="700">${palette.title}</text>
    <text x="160" y="54" text-anchor="middle" fill="#E2E8F0" font-family="system-ui, -apple-system, sans-serif" font-size="11">TRANSAKSI BERHASIL</text>
    <circle cx="160" cy="100" r="18" fill="${isTampered ? "#FEE2E2" : "#D1FAE5"}"/>
    <text x="160" y="106" text-anchor="middle" fill="${isTampered ? "#DC2626" : "#059669"}" font-family="system-ui, sans-serif" font-size="18" font-weight="700">✓</text>
    <text x="160" y="138" text-anchor="middle" fill="#64748B" font-family="system-ui, sans-serif" font-size="11">Nominal Transfer</text>
    <text x="160" y="166" text-anchor="middle" fill="#0F172A" font-family="system-ui, sans-serif" font-size="24" font-weight="800">${formattedNominal}</text>
    ${
      isTampered
        ? `<rect x="74" y="142" width="172" height="32" rx="4" fill="none" stroke="#EF4444" stroke-width="1.5" stroke-dasharray="4 2"/>`
        : ""
    }
    <line x1="24" y1="190" x2="296" y2="190" stroke="#E2E8F0" stroke-dasharray="4 4"/>
    <text x="24" y="216" fill="#64748B" font-family="system-ui, sans-serif" font-size="11">Tanggal &amp; Waktu</text>
    <text x="296" y="216" text-anchor="end" fill="#0F172A" font-family="system-ui, sans-serif" font-size="11" font-weight="600">20 Des 2026, ${waktu}</text>
    <text x="24" y="246" fill="#64748B" font-family="system-ui, sans-serif" font-size="11">No. Referensi</text>
    <text x="296" y="246" text-anchor="end" fill="#0F172A" font-family="monospace" font-size="11" font-weight="600">${noReferensi}</text>
    <text x="24" y="276" fill="#64748B" font-family="system-ui, sans-serif" font-size="11">Pengirim</text>
    <text x="296" y="276" text-anchor="end" fill="#0F172A" font-family="system-ui, sans-serif" font-size="11" font-weight="600">${namaPengirim}</text>
    <text x="24" y="306" fill="#64748B" font-family="system-ui, sans-serif" font-size="11">Penerima</text>
    <text x="296" y="306" text-anchor="end" fill="#0F172A" font-family="system-ui, sans-serif" font-size="11" font-weight="600">TOKO BERKAH JAYA</text>
    <text x="24" y="336" fill="#64748B" font-family="system-ui, sans-serif" font-size="11">Kanal</text>
    <text x="296" y="336" text-anchor="end" fill="#0F172A" font-family="system-ui, sans-serif" font-size="11" font-weight="600">${bank} Mobile / BI-FAST</text>
    <line x1="24" y1="358" x2="296" y2="358" stroke="#E2E8F0"/>
    <text x="160" y="384" text-anchor="middle" fill="#94A3B8" font-family="system-ui, sans-serif" font-size="10">Simulasi Struk Sintetis • Sahin AI Sandbox</text>
    <text x="160" y="400" text-anchor="middle" fill="#CBD5E1" font-family="monospace" font-size="9">AES-256 PROTECTED • AUTO-PURGE 30D</text>
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

