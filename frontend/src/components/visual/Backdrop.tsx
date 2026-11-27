import React from 'react';

/** Fixed charcoal-slate backdrop with layered gray depth, faint acid-wash glow, and film grain. */
export const Backdrop: React.FC = () => (
  <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#0E0E12]">
    <div className="acid-blob absolute -top-[20%] -right-[10%] h-[70vh] w-[70vh] rounded-full bg-[#D4FF3F] opacity-[0.055] blur-[150px]" />
    <div className="acid-blob-slow absolute -bottom-[25%] -left-[15%] h-[80vh] w-[80vh] rounded-full bg-[#94A3B8] opacity-[0.07] blur-[160px]" />
    <div className="absolute top-[35%] left-[42%] h-[55vh] w-[55vh] rounded-full bg-[#52525B] opacity-[0.08] blur-[140px]" />
    <div className="grain absolute inset-0 opacity-[0.05] mix-blend-overlay" />
  </div>
);
