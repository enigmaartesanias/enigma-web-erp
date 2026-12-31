import React from 'react';
import { TbBrandInstagram, TbBrandTiktok, TbBrandFacebook, TbBrandYoutube } from 'react-icons/tb';

const css = `
.sp-section{display:block;clear:both;width:100%;background:#EFE7DA;padding:48px 0 46px;}
.sp-wrap{max-width:420px;margin:0 auto;padding:0 20px;display:flex;flex-direction:column;align-items:center;text-align:center;}

/* Encabezado: mismo estilo que Colecciones Artesanales / Piezas Disponibles */
.sp-title{margin:0 0 8px;font-family:'Cormorant Garamond',serif;font-size:clamp(31px,7.2vw,40px);font-weight:400;line-height:1.12;letter-spacing:.012em;color:#241C16;}
.sp-rule{display:block;width:40px;height:1px;background:#A8844C;opacity:.7;margin:0 auto 12px;}
.sp-text{margin:0 auto 24px;max-width:320px;font-family:'Inter',sans-serif;font-size:12.5px;font-weight:300;line-height:1.65;letter-spacing:.01em;color:#6E6257;}

/* Iconos: círculos de 46px con icono de 22px */
.sp-icons{display:flex;align-items:center;justify-content:center;gap:16px;}
.sp-icon{display:flex;align-items:center;justify-content:center;width:46px;height:46px;border-radius:50%;border:1px solid rgba(168,132,76,.55);color:#241C16;background:transparent;text-decoration:none;transition:background-color .25s ease,border-color .25s ease,color .25s ease;}
.sp-icon svg{width:20px;height:20px;}
.sp-icon:hover{background:#231A14;border-color:#231A14;color:#FAF8F4;}
.sp-icon:focus-visible{outline:2px solid #A8844C;outline-offset:3px;}

@media (min-width:768px){
  .sp-section{padding:58px 0 60px;}
  .sp-title{font-size:38px;}
  .sp-text{margin-bottom:28px;font-size:13px;}
  .sp-icons{gap:20px;}
}

@media (prefers-reduced-motion:reduce){
  .sp-icon{transition:none;}
}
`;

const SocialProof = () => {
    const socialStats = [
        {
            platform: 'Instagram',
            icon: TbBrandInstagram,
            url: 'https://www.instagram.com/enigma_artesanias/',
        },
        {
            platform: 'TikTok',
            icon: TbBrandTiktok,
            url: 'https://www.tiktok.com/@artesaniasenigma',
        },
        {
            platform: 'Facebook',
            icon: TbBrandFacebook,
            url: 'https://www.facebook.com/enigmaartesaniasyaccesorios/',
        },
        {
            platform: 'YouTube',
            icon: TbBrandYoutube,
            url: 'https://www.youtube.com/@artesaniasenigma',
        }
    ];

    return (
        // Fondo crema/marfil suave #e4dacb
        <section className="sp-section" aria-label="Redes sociales">
            <style>{css}</style>

            <div className="sp-wrap">
                <h2 className="sp-title">El taller, visto de cerca</h2>
                <span className="sp-rule" />
                <p className="sp-text">
                    Procesos y piezas, directo desde el banco de trabajo.
                </p>

                <div className="sp-icons">
                    {socialStats.map((social) => {
                        const Icon = social.icon;
                        return (
                            <a
                                key={social.platform}
                                href={social.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={social.platform}
                                className="sp-icon"
                            >
                                <Icon strokeWidth={1.3} aria-hidden="true" />
                            </a>
                        );
                    })}
                </div>
            </div>
        </section>
    );
};

export default SocialProof;