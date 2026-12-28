import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { TransformWrapper, TransformComponent } from 'react-zoom-pan-pinch';

/**
 * ImageLightbox — visor de imagen tipo tarjeta flotante con zoom y arrastre.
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

                <TransformWrapper
                    key={imageUrl}
                    initialScale={1}
                    minScale={1}
                    maxScale={6}
                    centerOnInit
                    limitToBounds
                    doubleClick={{ disabled: false, mode: 'toggle' }}
                    wheel={{ step: 0.15 }}
                    pinch={{ step: 5 }}
                >
                    {({ zoomIn, zoomOut, resetTransform }) => (
                        <>
                            <div className="il-img-wrap">
                                <TransformComponent
                                    wrapperClass="il-transform"
                                    wrapperStyle={{ width: '100%', height: '100%' }}
                                    contentClass="il-content"
                                    contentStyle={{ width: '100%', height: '100%' }}
                                >
                                    <img
                                        src={imageUrl}
                                        alt="Imagen ampliada"
                                        className="il-img"
                                        draggable={false}
                                        onDragStart={(e) => e.preventDefault()}
                                    />
                                </TransformComponent>
                            </div>

                            <div className="il-controls" role="group" aria-label="Controles de zoom">
                                <button
                                    type="button"
                                    className="il-zoom-btn"
                                    onClick={() => zoomOut()}
                                    title="Alejar"
                                    aria-label="Alejar imagen"
                                >
                                    −
                                </button>
                                <button
                                    type="button"
                                    className="il-zoom-btn"
                                    onClick={() => zoomIn()}
                                    title="Ampliar"
                                    aria-label="Ampliar imagen"
                                >
                                    +
                                </button>
                                <button
                                    type="button"
                                    className="il-zoom-btn il-zoom-reset"
                                    onClick={() => resetTransform()}
                                    title="Restablecer zoom"
                                    aria-label="Restablecer zoom"
                                >
                                    Restablecer
                                </button>
                            </div>
                        </>
                    )}
                </TransformWrapper>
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
          box-sizing:border-box;
          width:min(920px,92vw);
          max-height:calc(100dvh - 48px);
          padding:10px;
          background:#fdfaf6;
          border:1px solid rgba(200,150,74,0.28);
          border-radius:4px;
          box-shadow:0 24px 60px rgba(0,0,0,0.45);
          animation:ilRise .28s cubic-bezier(.2,.8,.2,1) both;
        }
        .il-img-wrap{
          width:100%;
          height:min(calc(100dvh - 68px),720px);
          overflow:hidden;
          position:relative;
          background:#f3efe9;
        }
        .il-transform{
          cursor:grab;
          touch-action:none;
        }
        .il-transform:active{
          cursor:grabbing;
        }
        .il-content{
          display:flex;align-items:center;justify-content:center;
        }
        .il-img{
          display:block;
          width:100%;height:100%;
          object-fit:contain;
          user-select:none;
          -webkit-user-drag:none;
        }
        .il-close{
          position:absolute;top:-14px;right:-14px;z-index:3;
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
        .il-controls{
          position:absolute;left:20px;bottom:20px;z-index:3;
          display:flex;align-items:center;gap:6px;
        }
        .il-zoom-btn{
          min-width:34px;height:34px;
          display:inline-flex;align-items:center;justify-content:center;
          padding:0 10px;
          border-radius:999px;
          border:1px solid rgba(229,195,120,0.55);
          background:rgba(18,16,13,0.82);
          color:#e5c378;
          font-family:inherit;
          font-size:18px;line-height:1;
          box-shadow:0 6px 18px rgba(0,0,0,0.3);
          cursor:pointer;
          -webkit-tap-highlight-color:transparent;
          transition:background .2s ease, transform .2s ease;
        }
        .il-zoom-btn:hover{background:#1d1813;transform:scale(1.04);}
        .il-zoom-btn:focus-visible{outline:2px solid #c8964a;outline-offset:2px;}
        .il-zoom-reset{
          min-width:0;
          padding:0 12px;
          font-size:11px;
          letter-spacing:.03em;
        }
        @keyframes ilFade{from{opacity:0}to{opacity:1}}
        @keyframes ilRise{from{opacity:0;transform:translateY(12px) scale(.985)}to{opacity:1;transform:none}}
        @media (prefers-reduced-motion: reduce){
          .il-backdrop,.il-card{animation:none;}
        }
        @media (max-width:480px){
          .il-backdrop{padding:16px;}
          .il-card{width:100%;padding:8px;}
          .il-img-wrap{height:min(calc(100dvh - 48px),720px);}
          .il-close{top:-12px;right:-8px;}
          .il-controls{left:14px;bottom:14px;}
        }
      `}</style>
        </div>
    );

    return createPortal(content, document.body);
};

export default ImageLightbox;
