import { motion } from "framer-motion";
import { ArrowUpRight, ShoppingBag } from "lucide-react";

export function FloatingWhatsApp() {
  return (
    <>
      {/* Noticeable Floating Shop Launcher (Bottom-Left) */}
      <motion.a
        href="https://shop.grvnth.xyz"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Visit GRVNTH Shop at shop.grvnth.xyz"
        initial={{ y: 24, opacity: 0, scale: 0.9 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        transition={{ delay: 1.4, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        whileHover={{ scale: 1.05, y: -2 }}
        whileTap={{ scale: 0.96 }}
        className="glass-strong group fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-[max(0.875rem,env(safe-area-inset-left))] z-50 flex min-h-[44px] items-center gap-2 overflow-hidden rounded-full border border-white/25 bg-neutral-950/90 px-3.5 py-2 text-foreground shadow-[0_20px_50px_rgba(0,0,0,0.85),0_0_30px_rgba(255,255,255,0.12)] backdrop-blur-xl transition-colors hover:border-white/45 sm:bottom-8 sm:left-8 sm:gap-2.5 sm:px-5 sm:py-3.5"
      >
        <span
          className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-700 group-hover:translate-x-full"
          aria-hidden="true"
        />
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-foreground text-background transition-transform duration-300 group-hover:scale-105 sm:h-8 sm:w-8">
          <ShoppingBag className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
        </span>
        <div className="flex flex-col text-left leading-tight">
          <span className="text-[0.68rem] font-bold uppercase tracking-[0.14em] text-foreground sm:text-xs sm:tracking-[0.16em]">
            Visit Shop
          </span>
          <span className="hidden font-mono text-[0.6rem] tracking-wider text-muted-foreground sm:inline">
            shop.grvnth.xyz
          </span>
        </div>
        <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground sm:h-4 sm:w-4" />
      </motion.a>

      {/* Floating WhatsApp Button (Bottom-Right) */}
      <motion.a
        href="https://wa.me/919549946123"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat on WhatsApp"
        initial={{ scale: 0, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: 1.6, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        whileHover={{ scale: 1.08 }}
        whileTap={{ scale: 0.95 }}
        className="glass-strong group fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-[max(0.875rem,env(safe-area-inset-right))] z-50 flex h-12 w-12 items-center justify-center rounded-full text-foreground sm:bottom-8 sm:right-8 sm:h-16 sm:w-16"
      >
        <span
          className="absolute inset-0 -z-10 rounded-full bg-white/10 blur-xl transition-opacity duration-500 group-hover:opacity-80"
          aria-hidden
        />
        <span
          className="pointer-events-none absolute inset-0 rounded-full"
          style={{
            animation: "pulse-ring 2.4s ease-out infinite",
            background: "rgba(255,255,255,0.15)",
          }}
          aria-hidden
        />
        <svg
          viewBox="0 0 24 24"
          className="relative h-6 w-6 transition-transform duration-500 group-hover:scale-110 sm:h-7 sm:w-7"
          fill="currentColor"
        >
          <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.198-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.297-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.263.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
        </svg>
      </motion.a>
    </>
  );
}
