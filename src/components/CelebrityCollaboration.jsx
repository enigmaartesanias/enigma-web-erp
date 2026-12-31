import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import andruDonalds from '../assets/images/andru.jpg';

// ── Tema de la sección ──
// 'crema' = fondo claro cálido (recomendado, contrasta con el hero oscuro)
// 'oscuro' = café cálido con dorado
const TEMA = 'crema';

const TEMAS = {
    crema: {
        '--cc-bg': '#F6F1E9',
        '--cc-title': '#241C16',
        '--cc-accent': '#8F6D39',
        '--cc-quote': '#4A4037',
        '--cc-btn-text': '#241C16',
        '--cc-btn-border': '#A8844C',
        '--cc-btn-hover-bg': '#231A14',
        '--cc-btn-hover-text': '#FAF8F4',
        '--cc-shadow': 'rgba(42,32,24,0.10)',
    },
    oscuro: {
        '--cc-bg': '#2a2018',
        '--cc-title': '#f5f1ec',
        '--cc-accent': '#c8964a',
        '--cc-quote': 'rgba(245,241,236,0.82)',
        '--cc-btn-text': '#f5f1ec',
        '--cc-btn-border': '#c8964a',
        '--cc-btn-hover-bg': '#c8964a',
        '--cc-btn-hover-text': '#2a2018',
        '--cc-shadow': 'rgba(0,0,0,0.35)',
    },
};

const css = `
.cc-section{position:relative;overflow:hidden;background:var(--cc-bg);padding:44px 22px 48px;}
.cc-inner{max-width:800px;margin:0 auto;display:flex;flex-direction:column;align-items:center;text-align:center;gap:22px;}

/* Foto circular con aro dorado fino, como marco de joyería */
.cc-ring{flex-shrink:0;padding:6px;border:1px solid rgba(168,132,76,.65);border-radius:50%;}
.cc-photo{display:block;width:142px;height:142px;border-radius:50%;object-fit:cover;object-position:center top;box-shadow:0 8px 22px var(--cc-shadow);}

.cc-content{min-width:0;}
.cc-title{margin:0;font-family:'Cormorant Garamond',serif;font-size:33px;font-weight:500;line-height:1.08;letter-spacing:.025em;color:var(--cc-title);}
.cc-title-sub{display:block;margin-top:2px;font-weight:400;font-style:italic;color:var(--cc-accent);}

/* Divisor dorado, igual que en las otras secciones */
.cc-divider{display:block;width:38px;height:1px;margin:14px auto 0;background:var(--cc-accent);opacity:.75;}

.cc-quote{margin:15px auto 0;max-width:330px;font-family:'Cormorant Garamond',serif;font-size:20px;font-style:italic;font-weight:400;line-height:1.42;color:var(--cc-quote);}
.cc-quote-desktop{display:none;}

.cc-btn{margin-top:20px;display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:11px 24px;border:1px solid var(--cc-btn-border);border-radius:1px;background:transparent;color:var(--cc-btn-text);font-family:'Inter',sans-serif;font-size:10px;font-weight:500;line-height:1.2;letter-spacing:.19em;text-indent:.08em;text-transform:uppercase;text-decoration:none;transition:background-color .25s ease,color .25s ease,border-color .25s ease;}
.cc-btn:hover{background:var(--cc-btn-hover-bg);border-color:var(--cc-btn-hover-bg);color:var(--cc-btn-hover-text);}
.cc-btn:focus-visible{outline:2px solid var(--cc-accent);outline-offset:3px;}

@media (min-width:768px){
  .cc-section{padding:66px 32px 68px;}
  .cc-inner{flex-direction:row;text-align:left;gap:56px;}
  .cc-photo{width:180px;height:180px;}
  .cc-title{font-size:44px;}
  .cc-divider{margin:16px 0 0;}
  .cc-quote-mobile{display:none;}
  .cc-quote-desktop{display:block;margin:17px 0 0;max-width:440px;font-size:21px;}
  .cc-btn{margin-top:24px;}
}

@media (prefers-reduced-motion:reduce){
  .cc-btn{transition:none;}
}
`;

const CelebrityCollaboration = () => {
    return (
        <section
            aria-labelledby="andru-title"
            className="cc-section"
            style={TEMAS[TEMA]}
        >
            <style>{css}</style>

            <div className="cc-inner">

                {/* ── Foto circular ── */}
                <div className="cc-ring">
                    <img
                        src={andruDonalds}
                        alt="Andru Donalds luciendo joyas de Enigma Artesanías"
                        loading="lazy"
                        className="cc-photo"
                    />
                </div>

                {/* ── Contenido ── */}
                <div className="cc-content">
                    <h2 id="andru-title" className="cc-title">
                        Andru Donalds
                        <span className="cc-title-sub">&amp; Enigma</span>
                    </h2>
                    <span className="cc-divider" aria-hidden="true" />

                    {/* Cita en móvil */}
                    <p className="cc-quote cc-quote-mobile">
                        "La voz de Enigma luce nuestras piezas en sus giras internacionales desde 2022."
                    </p>

                    {/* Cita en desktop */}
                    <p className="cc-quote cc-quote-desktop">
                        "Andru Donalds, la voz icónica de los grandes éxitos de Enigma.
                        Desde 2022, cada pieza que luce en sus giras internacionales
                        nace en este mismo taller en Lima. Dos nombres, una misma identidad."
                    </p>

                    <Link to="/andru-donalds" className="cc-btn">
                        Ver colección
                        <ChevronRight size={12} aria-hidden="true" />
                    </Link>
                </div>

            </div>
        </section>
    );
};

export default CelebrityCollaboration;