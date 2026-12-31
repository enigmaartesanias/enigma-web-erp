// src/components/Hero/SimpleImageHero.jsx
import video from '../../assets/images/heroindex.mp4';

/* Espacio superior que deja el layout de la home en móvil (64 px).
   El margen negativo lo cancela para que el video suba por detrás del header. */
const LAYOUT_OFFSET = 64;

const css = `
.hero{position:relative;width:100%;height:85vh;height:85svh;min-height:500px;margin-top:-${LAYOUT_OFFSET}px;overflow:hidden;background:#1A1410;isolation:isolate;}

.hero-video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center;}

.hero-shade-top{position:absolute;top:0;left:0;right:0;height:150px;background:linear-gradient(to bottom,rgba(18,13,10,.62),rgba(18,13,10,0));pointer-events:none;z-index:1;}
.hero-shade-bottom{position:absolute;left:0;right:0;bottom:0;height:72%;background:linear-gradient(to top,rgba(26,20,16,.92) 0%,rgba(26,20,16,.62) 34%,rgba(26,20,16,.18) 68%,rgba(26,20,16,0) 100%);pointer-events:none;z-index:1;}

.hero-content{position:absolute;left:0;right:0;bottom:30px;z-index:2;padding:0 22px;text-align:center;display:flex;flex-direction:column;align-items:center;}

.hero-kicker{margin:0;font-family:'Inter',sans-serif;font-size:9.5px;font-weight:500;line-height:1.4;letter-spacing:.26em;text-indent:.26em;text-transform:uppercase;color:#E6D5B8;}
.hero-anniversary{margin:5px 0 0;font-family:'Inter',sans-serif;font-size:9.5px;font-weight:400;line-height:1.4;letter-spacing:.18em;text-indent:.18em;text-transform:uppercase;color:rgba(230,213,184,.86);}

.hero-title{margin:15px 0 0;max-width:340px;font-family:'Cormorant Garamond',serif;font-size:clamp(35px,9.8vw,44px);font-weight:400;line-height:1.06;letter-spacing:.005em;color:#FAF8F4;text-shadow:0 2px 18px rgba(18,13,10,.32);}
.hero-title span{display:block;}

.hero-cta{margin-top:22px;display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:12px 24px;border:1px solid rgba(230,213,184,.8);border-radius:1px;background:rgba(35,26,20,.36);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);font-family:'Inter',sans-serif;font-size:10px;font-weight:500;line-height:1.2;letter-spacing:.19em;text-indent:.19em;text-transform:uppercase;color:#FAF8F4;text-decoration:none;transition:background-color .25s ease,color .25s ease,border-color .25s ease;}
.hero-cta:hover{background:#FAF8F4;border-color:#FAF8F4;color:#231A14;}
.hero-cta:focus-visible{outline:2px solid #FAF8F4;outline-offset:3px;}

.hero-secondary{margin-top:14px;padding:4px 2px;font-family:'Inter',sans-serif;font-size:11px;font-weight:300;line-height:1.5;letter-spacing:.03em;color:rgba(250,248,244,.84);text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:4px;text-decoration-color:rgba(230,213,184,.55);transition:color .2s ease,text-decoration-color .2s ease;}
.hero-secondary:hover{color:#FAF8F4;text-decoration-color:#E6D5B8;}
.hero-secondary:focus-visible{outline:1px solid #FAF8F4;outline-offset:4px;}

.hero-fade{opacity:0;animation:heroFade .9s ease .35s forwards;}

@keyframes heroFade{
  from{opacity:0;transform:translateY(10px);}
  to{opacity:1;transform:none;}
}

@media (max-width:359px){
  .hero-content{bottom:22px;padding:0 16px;}
  .hero-title{font-size:32px;}
  .hero-cta{padding:11px 18px;font-size:9.5px;}
}

@media (prefers-reduced-motion:reduce){
  .hero-fade{opacity:1;animation:none;}
  .hero-cta,.hero-secondary{transition:none;}
}
`;

const SimpleImageHero = () => (
    <section className="hero" aria-label="Presentación de Enigma">
        <style>{css}</style>

        <video
            className="hero-video"
            src={video}
            autoPlay
            loop
            muted
            playsInline
            preload="auto"
            aria-hidden="true"
        />

        <div className="hero-shade-top" aria-hidden="true" />
        <div className="hero-shade-bottom" aria-hidden="true" />

        <div className="hero-content hero-fade">
            <p className="hero-kicker">Aldo Magallanes</p>
            <p className="hero-anniversary">20 años de oficio · 2007–2027</p>

            <h1 className="hero-title">
                <span>Joyería de autor</span>
                <span>forjada a mano</span>
            </h1>

            <a href="#disponibles" className="hero-cta">Ver piezas disponibles</a>
            <a href="#colecciones" className="hero-secondary">o solicitar a medida</a>
        </div>
    </section>
);

export default SimpleImageHero;
