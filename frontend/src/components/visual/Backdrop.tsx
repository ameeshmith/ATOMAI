import React from 'react';

/** Fixed charcoal backdrop with a faint acid-wash glow and film grain. */
export const Backdrop: React.FC = () => (
  <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#0B0B0C]">
    <div className="acid-blob absolute -top-[20%] -right-[10%] h-[70vh] w-[70vh] rounded-full bg-[#D4FF3F] opacity-[0.07] blur-[140px]" />
    <div className="acid-blob-slow absolute -bottom-[25%] -left-[15%] h-[80vh] w-[80vh] rounded-full bg-[#B8E62E] opacity-[0.05] blur-[160px]" />
    <div className="absolute top-[40%] left-[45%] h-[50vh] w-[50vh] rounded-full bg-zinc-500 opacity-[0.05] blur-[140px]" />
    <div className="grain absolute inset-0 opacity-[0.06] mix-blend-overlay" />
  </div>
);
