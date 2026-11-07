"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";

export function FooterWrapper() {
  const pathname = usePathname();

  // Sembunyikan footer di halaman chat agar menjadi layar penuh conversational yang luas
  if (pathname === "/chat") {
    return null;
  }

  return (
    <footer className="border-t border-zinc-800 bg-zinc-950 py-10 text-xs text-zinc-400">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 grid grid-cols-1 md:grid-cols-4 gap-8">
        <div className="md:col-span-2 space-y-3">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded bg-emerald-600 text-white font-bold text-xs flex items-center justify-center">
              C
            </div>
            <span className="font-bold text-zinc-200 text-sm">
              Codeva ServiceHub
            </span>
          </div>
          <p className="text-zinc-400 leading-relaxed max-w-md">
            Laboratorium perbaikan laptop, pergantian komponen motherboard,
            dan pemulihan sistem operasi dengan standar teknisi profesional
            dan suku cadang bergaransi resmi.
          </p>
          <p className="text-[11px] text-zinc-500">
            Setiap pengerjaan dilindungi garansi 30 hari jasa pengerjaan dan
            90 hari penggantian modul suku cadang baru.
          </p>
        </div>

        <div>
          <h4 className="font-semibold text-zinc-200 text-xs tracking-wider uppercase mb-3">
            Layanan Pelanggan
          </h4>
          <ul className="space-y-2 text-zinc-400">
            <li>
              <Link href="/calendar" className="hover:text-white transition-colors">
                Kalender Ketersediaan & Booking
              </Link>
            </li>
            <li>
              <Link href="/tracking" className="hover:text-white transition-colors">
                Cek Progres Nota Servis
              </Link>
            </li>
            <li>
              <Link href="/faq" className="hover:text-white transition-colors">
                Pusat Bantuan & FAQ
              </Link>
            </li>
            <li>
              <Link href="/complaints" className="hover:text-white transition-colors">
                Formulir Keluhan & Garansi
              </Link>
            </li>
            <li>
              <Link href="/chat" className="hover:text-white transition-colors">
                Konsultasi Chatbot AI
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="font-semibold text-zinc-200 text-xs tracking-wider uppercase mb-3">
            Jam Operasional
          </h4>
          <ul className="space-y-1.5 text-zinc-400 text-xs">
            <li className="flex justify-between">
              <span>Senin - Sabtu:</span>
              <span className="text-zinc-200 font-medium">
                09.00 - 20.00 WIB
              </span>
            </li>
            <li className="flex justify-between">
              <span>Minggu & Libur:</span>
              <span className="text-zinc-200 font-medium">
                10.00 - 17.00 WIB
              </span>
            </li>
            <li className="pt-2 text-[11px] text-emerald-400 font-medium">
              ✓ Penerimaan Walk-in & Booking Online Terjadwal
            </li>
          </ul>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 mt-8 border-t border-zinc-800/80 flex flex-wrap items-center justify-between text-zinc-500 text-[11px] gap-2">
        <span>
          © {new Date().getFullYear()} Codeva ServiceHub. Hak cipta dilindungi.
        </span>
        <div className="flex gap-4">
          <Link href="/admin/login" className="hover:text-zinc-400">
            Portal Karyawan
          </Link>
          <span>•</span>
          <Link href="/faq" className="hover:text-zinc-400">
            SOP Garansi
          </Link>
        </div>
      </div>
    </footer>
  );
}
