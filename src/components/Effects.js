import React, { useEffect } from 'react';

/**
 * Injects the keyframes used by the glitch overlay. Mount only while effects are on.
 */
export const useGlitchKeyframes = () => {
  useEffect(() => {
    const style = document.createElement('style');
    style.textContent = `
      @keyframes scan-line-move {
        0% { transform: translateY(0) scaleY(1); }
        50% { transform: translateY(${(Math.random() - 0.5) * 30}px) scaleY(${1 + Math.random() * 4}); }
        100% { transform: translateY(0) scaleY(1); }
      }
      
      @keyframes block-glitch {
        0% { transform: translate(-50%, -50%) skew(0deg, 0deg); }
        25% { transform: translate(-50%, -50%) skew(${(Math.random() - 0.5) * 60}deg, ${(Math.random() - 0.5) * 30}deg); }
        50% { transform: translate(-50%, -50%) skew(${(Math.random() - 0.5) * 60}deg, ${(Math.random() - 0.5) * 30}deg); }
        75% { transform: translate(-50%, -50%) skew(${(Math.random() - 0.5) * 60}deg, ${(Math.random() - 0.5) * 30}deg); }
        100% { transform: translate(-50%, -50%) skew(0deg, 0deg); }
      }
      
      @keyframes vertical-hold {
        0% { transform: translateY(0); }
        25% { transform: translateY(${(Math.random() - 0.5) * 200}px); }
        50% { transform: translateY(${(Math.random() - 0.5) * 150}px); }
        75% { transform: translateY(${(Math.random() - 0.5) * 100}px); }
        100% { transform: translateY(0); }
      }
      
      @keyframes text-displacement {
        0% { opacity: 0; transform: translate(0, 0) scale(1); }
        25% { opacity: 0.8; transform: translate(${(Math.random() - 0.5) * 50}px, ${(Math.random() - 0.5) * 50}px) scale(${0.9 + Math.random() * 0.3}); }
        75% { opacity: 0.8; transform: translate(${(Math.random() - 0.5) * 50}px, ${(Math.random() - 0.5) * 50}px) scale(${0.9 + Math.random() * 0.3}); }
        100% { opacity: 0; transform: translate(0, 0) scale(1); }
      }
      
      @keyframes wave-distortion {
        0% { background-position: 0% 0%; }
        50% { background-position: ${Math.random() * 100}% ${Math.random() * 100}%; }
        100% { background-position: 0% 0%; }
      }
    
      @keyframes crt-flicker {
        0% { opacity: 1; }
        25% { opacity: 0.4; }
        50% { opacity: 0.9; }
        75% { opacity: 0.2; }
        100% { opacity: 1; }
      }
    `;
    document.head.appendChild(style);
    return () => { document.head.removeChild(style); };
  }, []);
};

/** Full-screen CRT "signal loss" burst. Purely decorative. */
export const GlitchOverlay = ({ glitchIntensity }) => {
  useGlitchKeyframes();
  return (
    <>
      {/* CRT screen failure effects */}
      <div className="fixed inset-0 pointer-events-none" style={{ 
        zIndex: 101,
        backdropFilter: Math.random() > 0.7 ? `hue-rotate(${Math.random() * 180}deg)` : 'none',
        animation: `crt-flicker ${0.05 + Math.random() * 0.2}s ease-in-out`,
        background: `
          linear-gradient(${Math.random() * 360}deg, 
            rgba(0,255,0,${Math.random() * 0.1}) 0%, 
            transparent ${10 + Math.random() * 20}%, 
            rgba(255,0,0,${Math.random() * 0.1}) ${40 + Math.random() * 20}%,
            transparent ${60 + Math.random() * 20}%,
            rgba(0,0,255,${Math.random() * 0.1}) 100%)
        `,
        boxShadow: `0 0 ${glitchIntensity * 100}px rgba(255,255,255,0.1) inset`,
        mixBlendMode: 'overlay'
      }}></div>
      
      {/* Distortion wave */}
      <div className="fixed inset-0 pointer-events-none" style={{ 
        zIndex: 102,
        backgroundImage: `repeating-linear-gradient(
          ${Math.random() * 360}deg,
          rgba(0,255,0,${0.05 + Math.random() * 0.1}) 0%,
          transparent 1%,
          transparent 2%,
          rgba(255,0,0,${0.05 + Math.random() * 0.1}) 3%,
          transparent 4%
        )`,
        backgroundSize: `${100 + Math.random() * 200}% ${100 + Math.random() * 200}%`,
        animation: `wave-distortion ${0.2 + Math.random() * 0.5}s ease-in-out`,
        opacity: 0.7 * glitchIntensity,
        transform: `scale(${1 + Math.random() * 0.1}, ${1 + Math.random() * 0.2}) skewX(${(Math.random() - 0.5) * 10}deg)`,
        mixBlendMode: 'overlay'
      }}></div>
      
      {/* Horizontal scan line failure (multiple lines) */}
      {[...Array(5 + Math.floor(glitchIntensity * 10))].map((_, i) => (
        <div key={i} className="fixed pointer-events-none" style={{ 
          zIndex: 103,
          height: `${1 + Math.random() * 5}px`,
          top: `${Math.random() * 100}%`,
          left: 0,
          right: 0,
          opacity: 0.7,
          backgroundColor: `rgba(255,255,255,${0.4 + Math.random() * 0.6})`,
          transform: `translateY(${(Math.random() - 0.5) * 10}px) scaleY(${1 + Math.random() * 3})`,
          mixBlendMode: 'overlay',
          filter: `blur(${Math.random() * 0.5}px) brightness(${1 + Math.random() * 2})`,
          animation: `scan-line-move ${0.05 + Math.random() * 0.2}s linear ${Math.random() * 0.2}s`
        }}></div>
      ))}
      
      {/* Random blocks of distortion */}
      {[...Array(Math.floor(glitchIntensity * 4))].map((_, i) => (
        <div key={`block-${i}`} className="fixed pointer-events-none" style={{ 
          zIndex: 104,
          height: `${10 + Math.random() * 40}px`,
          width: `${20 + Math.random() * 200}px`,
          top: `${Math.random() * 100}%`,
          left: `${Math.random() * 100}%`,
          transform: `translate(-50%, -50%) skew(${(Math.random() - 0.5) * 40}deg, ${(Math.random() - 0.5) * 20}deg)`,
          backgroundColor: `rgba(${Math.random() * 255},${Math.random() * 255},${Math.random() * 255},${0.1 + Math.random() * 0.2})`,
          boxShadow: `0 0 ${10 + Math.random() * 20}px rgba(255,255,255,0.5)`,
          mixBlendMode: 'overlay',
          animation: `block-glitch ${0.05 + Math.random() * 0.15}s ease-in-out infinite`
        }}></div>
      ))}
      
      {/* Text displacement effect */}
      <div className="fixed inset-0 pointer-events-none flex items-center justify-center" style={{ 
        zIndex: 105,
        opacity: Math.random() > 0.7 ? 0.8 : 0,
        animation: `text-displacement ${0.1 + Math.random() * 0.15}s ease-in-out`
      }}>
        <div className="text-green-500 font-mono text-2xl font-bold tracking-wider" 
          style={{
            textShadow: `
              ${(Math.random() - 0.5) * 20}px ${(Math.random() - 0.5) * 20}px 5px rgba(255,0,0,0.7),
              ${(Math.random() - 0.5) * 20}px ${(Math.random() - 0.5) * 20}px 5px rgba(0,255,0,0.7),
              ${(Math.random() - 0.5) * 20}px ${(Math.random() - 0.5) * 20}px 5px rgba(0,0,255,0.7)
            `,
            transform: `translate(${(Math.random() - 0.5) * 30}px, ${(Math.random() - 0.5) * 30}px)`,
            filter: `blur(${Math.random() * 2}px)`
          }}>
          {Math.random() > 0.5 ? 'SIGNAL LOSS' : 'SYSTEM ERROR'}
        </div>
      </div>
      
      {/* Vertical hold effect */}
      {Math.random() > 0.5 && (
        <div className="fixed inset-0 pointer-events-none" style={{ 
          zIndex: 106,
          background: `linear-gradient(to bottom, 
            transparent 0%, 
            rgba(0,0,0,${0.3 * glitchIntensity}) ${50 - glitchIntensity * 20}%, 
            transparent ${50 + glitchIntensity * 20}%, 
            transparent 100%)`,
          animation: `vertical-hold ${0.1 + Math.random() * 0.2}s ease-in-out`,
          transform: `translateY(${(Math.random() - 0.5) * 100}px)`,
          mixBlendMode: 'darken'
        }}></div>
      )}
    </>
  );
};

/** Always-on scanline and vignette layers (only rendered when effects are enabled). */
export const CrtOverlay = () => (
  <>
    <div className="fixed inset-0 pointer-events-none" style={{
      backgroundImage: 'repeating-linear-gradient(0deg, rgba(0,0,0,0.1), rgba(0,0,0,0.1) 1px, transparent 1px, transparent 2px)',
      backgroundSize: '100% 2px',
      opacity: 0.3,
      zIndex: 100
    }}></div>
    <div className="fixed inset-0 pointer-events-none" style={{
      background: 'radial-gradient(circle at center, transparent 50%, rgba(0,0,0,0.5) 150%)',
      zIndex: 99
    }}></div>
  </>
);
