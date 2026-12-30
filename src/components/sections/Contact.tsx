import { Reveal, ScaleIn, TextReveal } from "../Reveal";

import { ContactForm } from "./ContactForm";
import paypalQr from "@/assets/paypal-qr.jpg";
import { MediaImage } from "@/components/MediaImage";

const channels = [
  {
    name: "WhatsApp",
    href: "https://wa.me/919549946123",
    handle: "+91 95499 46123",
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
        <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.198-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.297-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.263.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347M12.05 21.785h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884" />
      </svg>
    ),
  },
  {
    name: "LINE",
    href: "https://line.me/ti/p/~grvnth",
    handle: "grvnth",
    icon: (
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
        <path d="M19.365 9.863c.349 0 .63.285.63.631 0 .345-.281.63-.63.63H17.61v1.125h1.755c.349 0 .63.283.63.63 0 .344-.281.629-.63.629h-2.386c-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63h2.386c.346 0 .627.285.627.63 0 .349-.281.63-.63.63H17.61v1.125h1.755zm-3.855 3.016c0 .27-.174.51-.432.596-.064.021-.133.031-.199.031-.211 0-.391-.09-.51-.25l-2.443-3.317v2.94c0 .344-.279.629-.631.629-.346 0-.626-.285-.626-.629V8.108c0-.27.173-.51.43-.595.06-.023.136-.033.194-.033.195 0 .375.104.495.254l2.462 3.33V8.108c0-.345.282-.63.63-.63.345 0 .63.285.63.63v4.771zm-5.741 0c0 .344-.282.629-.631.629-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63.346 0 .628.285.628.63v4.771zm-2.466.629H4.917c-.345 0-.63-.285-.63-.629V8.108c0-.345.285-.63.63-.63.348 0 .63.285.63.63v4.141h1.756c.348 0 .629.283.629.63 0 .344-.282.629-.629.629M24 10.314C24 4.943 18.615.572 12 .572S0 4.943 0 10.314c0 4.811 4.27 8.842 10.035 9.608.391.082.923.258 1.058.59.12.301.079.766.038 1.08l-.164 1.02c-.045.301-.24 1.186 1.049.645 1.291-.539 6.916-4.078 9.436-6.975C23.176 14.393 24 12.458 24 10.314" />
      </svg>
    ),
  },
  {
    name: "Email",
    href: "mailto:work@grvnth.xyz",
    handle: "work@grvnth.xyz",
    icon: (
      <svg
        viewBox="0 0 24 24"
        className="h-5 w-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="M3 7l9 6 9-6" />
      </svg>
    ),
  },
];

export function Contact() {
  return (
    <section id="contact" className="relative px-5 py-28 sm:py-40">
      <div className="mx-auto max-w-5xl">
        <Reveal>
          <p className="text-center text-[0.65rem] uppercase tracking-[0.4em] text-muted-foreground">
            ⟶ Contact
          </p>
        </Reveal>
        <h2 className="mt-6 text-center font-display text-5xl leading-[1.05] tracking-tight sm:text-7xl md:text-8xl">
          <TextReveal text="Let's design" delay={0.05} className="block" />
          <TextReveal
            text="your next click."
            delay={0.2}
            className="block italic text-muted-foreground"
          />
        </h2>

        <Reveal delay={0.2}>
          <div className="mt-14">
            <ContactForm />
          </div>
        </Reveal>

        <Reveal delay={0.3}>
          <p className="mt-14 text-center text-[0.65rem] uppercase tracking-[0.3em] text-muted-foreground">
            Or reach out directly
          </p>
        </Reveal>

        <Reveal delay={0.35}>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {channels.map((c, index) => (
              <a
                key={c.name}
                href={c.href}
                target="_blank"
                rel="noopener noreferrer"
                className={`glass sheen hover-lift group flex items-center justify-between rounded-2xl p-5 hover:bg-white/[0.06] ${
                  channels.length % 2 === 1 && index === channels.length - 1
                    ? "sm:col-span-2 lg:col-span-1"
                    : ""
                }`}
              >
                <div className="flex min-w-0 items-center gap-4">
                  <div className="glass-strong flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-transform duration-500 group-hover:scale-105">
                    {c.icon}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[0.65rem] uppercase tracking-[0.3em] text-muted-foreground">
                      {c.name}
                    </div>
                    <div className="mt-1 truncate text-sm font-medium tracking-tight">
                      {c.handle}
                    </div>
                  </div>
                </div>
                <svg
                  className="h-4 w-4 text-muted-foreground transition-all duration-500 group-hover:translate-x-1 group-hover:-translate-y-0.5 group-hover:text-foreground"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M7 17L17 7M9 7h8v8" />
                </svg>
              </a>
            ))}
          </div>
        </Reveal>

        <ScaleIn delay={0.1}>
          <div className="mt-10 flex justify-center">
            <div className="glass sheen hover-lift w-full max-w-sm rounded-3xl p-6 text-center sm:max-w-md sm:p-8">
              <div className="text-[0.6rem] font-medium uppercase tracking-[0.35em] text-muted-foreground">
                Quick Payment
              </div>
              <div className="mt-3 font-sans text-[1.75rem] font-semibold leading-none tracking-[-0.045em]">
                Pay<span className="text-muted-foreground">Pal</span>
              </div>
              <p className="mx-auto mt-3 max-w-xs text-[0.8rem] font-light leading-relaxed tracking-[-0.01em] text-muted-foreground/80">
                Scan this code with your phone camera to pay instantly. No account details shared.
              </p>
              <div className="mt-6 inline-block rounded-2xl bg-white p-3 shadow-2xl shadow-black/20 transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] hover:scale-[1.02]">
                <MediaImage
                  src={paypalQr}
                  alt="PayPal QR code — scan to pay Granth Agrawal"
                  width={240}
                  height={240}
                  loading="lazy"
                  decoding="async"
                  className="h-48 w-48 sm:h-60 sm:w-60"
                />
              </div>
              <p className="mt-5 text-[0.58rem] font-medium uppercase tracking-[0.3em] text-muted-foreground/60">
                Scan on phone or desktop screen
              </p>
            </div>
          </div>
        </ScaleIn>
      </div>
    </section>
  );
}
