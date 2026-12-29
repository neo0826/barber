import { useState } from 'react';
import { KURDISH_FLAG_BG } from '../lib/catalog';

function SunEmblem() {
  const rays = Array.from({ length: 21 }, (_, i) => {
    const angle = (i * 360) / 21;
    return (
      <polygon
        key={i}
        points="100,14 106,56 94,56"
        transform={`rotate(${angle} 100 100)`}
        fill="#FACC15"
      />
    );
  });
  return (
    <svg viewBox="0 0 200 200" className="w-40 h-40 sm:w-56 sm:h-56" aria-hidden="true">
      {rays}
      <circle cx="100" cy="100" r="46" fill="#FACC15" />
    </svg>
  );
}

export function KurdishFlagBg() {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="fixed inset-0 -z-10 pointer-events-none overflow-hidden bg-[#090909]" aria-hidden="true">
      {!imgFailed ? (
        <img
          src={KURDISH_FLAG_BG}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover object-center opacity-50 scale-[1.03]"
        />
      ) : (
        <div className="w-full h-full flex flex-col opacity-40">
          <div className="flex-1 bg-[#B91C1C]" />
          <div className="flex-1 bg-white flex items-center justify-center">
            <SunEmblem />
          </div>
          <div className="flex-1 bg-[#15803D]" />
        </div>
      )}
      {/* Measured black scrim preserving crisp Black, White, and Yellow contrast */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#090909]/80 via-[#090909]/68 to-[#090909]/92" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_0%,rgba(9,9,9,0.58)_80%)]" />
    </div>
  );
}
