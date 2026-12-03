import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

/**
 * ImageLightbox — visor de imagen tipo tarjeta flotante.
 * Se cierra con la X, tocando fuera de la tarjeta o con Escape.
 */
const ImageLightbox = ({ isOpen, onClose, imageUrl }) => {
    const closeBtnRef = useRef(null);

    useEffect(() => {
        if (!isOpen) return undefined;

        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';

        const onKeyDown = (e) => {
            if (e.key === 'Escape') onClose();
        };
        document.addEventListener('keydown', onKeyDown);

        closeBtnRef.current?.focus();

        return () => {
            document.body.style.overflow = previousOverflow;
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [isOpen, onClose]);

    if (!isOpen || !imageUrl) return null;

    const handleBackdropClick = (e) => {
        if (e.target === e.currentTarget) onClose();
    };

    const content = (
        <div className="il-backdrop" onClick={handleBackdropClick}>
            <div
                className="il-card"
                role="dialog"
                aria-modal="true"
                aria-label="Imagen ampliada"
                onClick={(e) => e.stopPropagation()}
            >
                <button
                    ref={closeBtnRef}
                    type="button"
                    className="il-close"
                    onClick={onClose}
                    title="Cerrar visor"
                    aria-label="Cerrar visor"
                >
                    <svg
                        viewBox="0 0 24 24"
                        width="18"
                        height="18"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.7"
                        strokeLinecap="round"
                        aria-hidden="true"
                    >
                        <path d="M6 6l12 12M18 6L6 18" />
                    </svg>
                </button>

                <div className="il-img-wrap">
                    <img
                        src={imageUrl}
                        alt="Imagen ampliada"
                        className="il-img"
                        draggable={false}
                        onDragStart={(e) => e.preventDefault()}
                    />
                </div>
            </div>

            <style>{`
        .il-backdrop{
          position:fixed;inset:0;z-index:99999;
          display:flex;align-items:center;justify-content:center;
          padding:24px;
          background:rgba(20,16,12,0.72);
          -webkit-backdrop-filter:blur(12px);
          backdrop-filter:blur(12px);
          animation:ilFade .22s ease both;
        }
        .il-card{
          position:relative;
          max-width:min(920px,92vw);
          max-height:calc(100dvh - 48px);
          padding:10px;
          background:#fdfaf6;
          border:1px solid rgba(200,150,74,0.28);
          border-radius:4px;
          box-shadow:0 24px 60px rgba(0,0,0,0.45);
          animation:ilRise .28s cubic-bezier(.2,.8,.2,1) both;
        }
        .il-img-wrap{
          display:flex;align-items:center;justify-content:center;
          max-height:calc(100dvh - 68px);
          overflow:hidden;
          background:#f3efe9;
        }
        .il-img{
          display:block;
          width:auto;height:auto;
          max-width:100%;
          max-height:calc(100dvh - 68px);
          object-fit:contain;
          user-select:none;
          -webkit-user-drag:none;
        }
        .il-close{
          position:absolute;top:-14px;right:-14px;
          width:34px;height:34px;border-radius:50%;
          display:flex;align-items:center;justify-content:center;
          background:#12100d;color:#e5c378;
          border:1px solid rgba(212,175,55,0.65);
          box-shadow:0 6px 18px rgba(0,0,0,0.35);
          cursor:pointer;
          transition:transform .2s ease, background .2s ease;
        }
        .il-close:hover{background:#1d1813;transform:scale(1.06);}
        .il-close:focus-visible{outline:2px solid #c8964a;outline-offset:2px;}
        @keyframes ilFade{from{opacity:0}to{opacity:1}}
        @keyframes ilRise{from{opacity:0;transform:translateY(12px) scale(.985)}to{opacity:1;transform:none}}
        @media (prefers-reduced-motion: reduce){
          .il-backdrop,.il-card{animation:none;}
        }
        @media (max-width:480px){
          .il-backdrop{padding:16px;}
          .il-card{max-width:100%;padding:8px;}
          .il-close{top:-12px;right:-8px;}
        }
      `}</style>
        </div>
    );

    return createPortal(content, document.body);
};

export default ImageLightbox;
