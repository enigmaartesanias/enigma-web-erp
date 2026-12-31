import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import logo from '../../assets/logo-blanco.png';

const jewelryByMaterial = {
    Cobre: [
        { name: 'Aretes', path: '/catalogo/Cobre/ARETE' },
        { name: 'Pulseras', path: '/catalogo/Cobre/PULSERA' },
        { name: 'Anillos', path: '/catalogo/Cobre/ANILLO' },
        { name: 'Collares', path: '/catalogo/Cobre/COLLAR' },
        { name: 'Vinchas / Tiaras', path: '/catalogo/Cobre/VINCHA_TIARA' },
        { name: 'Tobilleras', path: '/catalogo/Cobre/TOBILLERA' },
    ],
    Alpaca: [
        { name: 'Anillos', path: '/catalogo/Alpaca/ANILLO' },
        { name: 'Pulseras', path: '/catalogo/Alpaca/PULSERA' },
        { name: 'Collares', path: '/catalogo/Alpaca/COLLAR' },
        { name: 'Aretes', path: '/catalogo/Alpaca/ARETE' },
    ],
    Plata: [
        { name: 'Anillos', path: '/catalogo/Plata/ANILLO' },
        { name: 'Pulseras', path: '/catalogo/Plata/PULSERA' },
        { name: 'Collares', path: '/catalogo/Plata/COLLAR' },
        { name: 'Aretes', path: '/catalogo/Plata/ARETE' },
    ],
};

const materials = ['Cobre', 'Alpaca', 'Plata'];

const css = `
.hh-header{position:fixed;top:0;left:0;right:0;z-index:1000;height:64px;display:flex;align-items:center;justify-content:space-between;padding:0 20px;background:transparent;border-bottom:1px solid transparent;color:#FAF8F4;transition:background-color .3s ease,border-color .3s ease,backdrop-filter .3s ease;-webkit-backdrop-filter:blur(0);backdrop-filter:blur(0);}
.hh-header.is-solid,.hh-header.is-menu-open{background:rgba(35,26,20,.95);border-bottom-color:rgba(232,220,203,.14);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);}

.hh-logo{display:inline-flex;align-items:center;flex-shrink:0;text-decoration:none;}
.hh-logo img{display:block;height:42px;width:auto;}

.hh-nav{display:none;align-items:center;gap:4px;}
.hh-nav-list{display:flex;align-items:center;gap:4px;margin:0;padding:0;list-style:none;}
.hh-nav-item{position:relative;}
.hh-link{display:inline-flex;align-items:center;gap:5px;padding:10px 12px;font-family:'Inter',sans-serif;font-size:10.5px;font-weight:400;line-height:1;letter-spacing:.17em;text-transform:uppercase;color:rgba(250,248,244,.9);text-decoration:none;white-space:nowrap;transition:color .2s ease;}
.hh-link:hover,.hh-link:focus-visible{color:#D8BE93;}
.hh-link:focus-visible{outline:1px solid #D8BE93;outline-offset:3px;}
.hh-caret{width:9px;height:9px;flex-shrink:0;opacity:.7;}

.hh-menu{position:absolute;top:100%;left:8px;min-width:220px;margin:0;padding:10px 0;list-style:none;background:#FAF8F4;border:1px solid #E3DACB;box-shadow:0 14px 34px rgba(26,20,16,.14);opacity:0;visibility:hidden;transform:translateY(6px);transition:opacity .2s ease,transform .2s ease,visibility .2s ease;z-index:20;}
.hh-nav-item:hover .hh-menu,.hh-nav-item:focus-within .hh-menu{opacity:1;visibility:visible;transform:translateY(0);}
.hh-menu::before{content:'';position:absolute;top:-8px;left:0;right:0;height:8px;}
.hh-menu li{margin:0;padding:0;}
.hh-menu a{display:block;padding:8px 18px;font-family:'Inter',sans-serif;font-size:12.5px;font-weight:400;line-height:1.35;letter-spacing:.01em;color:#3A3028;text-decoration:none;transition:color .2s ease,background-color .2s ease;}
.hh-menu a:hover,.hh-menu a:focus-visible{color:#8F6D39;background:#F3EDE3;}
.hh-menu .hh-menu-all{font-size:10px;font-weight:500;letter-spacing:.16em;text-transform:uppercase;color:#8F6D39;padding-top:9px;padding-bottom:9px;}
.hh-menu-sep{display:block;height:1px;margin:6px 18px 7px;background:#E3DACB;}

.hh-burger{display:inline-flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;width:44px;height:44px;margin-right:-10px;padding:0;background:transparent;border:0;cursor:pointer;color:#FAF8F4;-webkit-tap-highlight-color:transparent;}
.hh-burger:focus-visible{outline:1px solid #D8BE93;outline-offset:1px;}
.hh-burger span{display:block;width:24px;height:1px;background:currentColor;transition:transform .25s ease,opacity .2s ease,width .2s ease;transform-origin:center;}
.hh-burger span:nth-child(3){width:17px;align-self:flex-end;margin-right:10px;}
.hh-burger.is-open span:nth-child(1){transform:translateY(7px) rotate(45deg);}
.hh-burger.is-open span:nth-child(2){opacity:0;}
.hh-burger.is-open span:nth-child(3){width:24px;transform:translateY(-7px) rotate(-45deg);}

.hh-overlay{position:fixed;inset:0;z-index:990;background:rgba(18,13,10,.5);opacity:0;visibility:hidden;transition:opacity .28s ease,visibility .28s ease;border:0;padding:0;}
.hh-overlay.is-open{opacity:1;visibility:visible;}

.hh-drawer{position:fixed;top:64px;right:0;bottom:0;z-index:995;width:min(88vw,390px);display:flex;flex-direction:column;background:#FAF8F4;color:#241C16;box-shadow:-18px 0 50px rgba(18,13,10,.22);transform:translateX(102%);transition:transform .32s cubic-bezier(.22,.61,.36,1);visibility:hidden;}
.hh-drawer.is-open{transform:translateX(0);visibility:visible;}
.hh-drawer-scroll{flex:1;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;padding:22px 22px 28px;}

.hh-drawer-featured{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:0 0 18px;border-bottom:1px solid #E3DACB;text-decoration:none;color:#241C16;}
.hh-drawer-featured:hover .hh-drawer-featured-title{color:#8F6D39;}
.hh-drawer-featured-title{display:block;font-family:'Cormorant Garamond',serif;font-size:27px;font-weight:400;line-height:1.1;letter-spacing:.01em;transition:color .2s ease;}
.hh-drawer-featured-sub{display:block;margin-top:5px;font-family:'Inter',sans-serif;font-size:9.5px;font-weight:500;letter-spacing:.18em;text-transform:uppercase;color:#8F6D39;}
.hh-drawer-featured-arrow{font-family:'Inter',sans-serif;font-size:20px;font-weight:300;line-height:1;color:#A8844C;}

.hh-drawer-group{padding:18px 0 4px;border-bottom:1px solid #E3DACB;}
.hh-drawer-group:last-of-type{border-bottom:0;}
.hh-drawer-label{display:block;margin:0 0 6px;font-family:'Inter',sans-serif;font-size:9.5px;font-weight:500;letter-spacing:.2em;text-transform:uppercase;color:#85786C;}

.hh-acc{border-bottom:1px solid rgba(227,218,203,.7);}
.hh-acc:last-child{border-bottom:0;}
.hh-acc-btn{display:flex;align-items:center;justify-content:space-between;width:100%;padding:8px 0;background:transparent;border:0;cursor:pointer;text-align:left;color:#241C16;font-family:'Cormorant Garamond',serif;font-size:23px;font-weight:400;line-height:1.25;letter-spacing:.01em;}
.hh-acc-btn:focus-visible{outline:1px solid #A8844C;outline-offset:2px;}
.hh-acc-sign{font-family:'Inter',sans-serif;font-size:16px;font-weight:300;line-height:1;color:#A8844C;transition:transform .22s ease;}
.hh-acc-btn[aria-expanded="true"] .hh-acc-sign{transform:rotate(45deg);}
.hh-acc-panel{padding:0 0 10px 2px;}
.hh-acc-link{display:flex;align-items:center;justify-content:space-between;padding:7px 0;font-family:'Inter',sans-serif;font-size:13px;font-weight:400;line-height:1.4;letter-spacing:.01em;color:#4F443A;text-decoration:none;transition:color .2s ease;}
.hh-acc-link:hover{color:#8F6D39;}
.hh-acc-link--all{font-size:10px;font-weight:500;letter-spacing:.15em;text-transform:uppercase;color:#8F6D39;padding-bottom:9px;margin-bottom:2px;border-bottom:1px solid rgba(227,218,203,.7);}

.hh-drawer-link{display:flex;align-items:center;justify-content:space-between;padding:9px 0;font-family:'Cormorant Garamond',serif;font-size:23px;font-weight:400;line-height:1.25;letter-spacing:.01em;color:#241C16;text-decoration:none;transition:color .2s ease;}
.hh-drawer-link:hover{color:#8F6D39;}
.hh-drawer-link-arrow{font-family:'Inter',sans-serif;font-size:15px;font-weight:300;color:#A8844C;}

.hh-drawer-foot{padding:14px 22px 18px;border-top:1px solid #E3DACB;background:#F4EEE5;font-family:'Inter',sans-serif;font-size:9.5px;font-weight:400;letter-spacing:.14em;text-transform:uppercase;color:#6E6257;text-align:center;}

@media (min-width:768px){
  .hh-header{height:72px;padding:0 32px;background:rgba(35,26,20,.96);border-bottom-color:rgba(232,220,203,.12);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);}
  .hh-logo img{height:44px;}
  .hh-nav{display:flex;}
  .hh-burger,.hh-drawer,.hh-overlay{display:none!important;}
}
@media (min-width:1200px){
  .hh-header{padding:0 46px;}
  .hh-link{padding:10px 14px;font-size:11px;}
  .hh-nav-list{gap:6px;}
}
`;

const Caret = () => (
    <svg className="hh-caret" viewBox="0 0 10 6" fill="none" aria-hidden="true">
        <path d="M1 1l4 4 4-4" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
);

const HomeHeader = () => {
    const { pathname } = useLocation();
    const [scrolled, setScrolled] = useState(false);
    const [menuOpen, setMenuOpen] = useState(false);
    const [openMetal, setOpenMetal] = useState(null);

    useEffect(() => {
        const onScroll = () => setScrolled(window.scrollY > 24);
        onScroll();
        window.addEventListener('scroll', onScroll, { passive: true });
        return () => window.removeEventListener('scroll', onScroll);
    }, []);

    useEffect(() => {
        setMenuOpen(false);
        setOpenMetal(null);
    }, [pathname]);

    useEffect(() => {
        if (!menuOpen) return undefined;

        const onKeyDown = (event) => {
            if (event.key === 'Escape') setMenuOpen(false);
        };
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        window.addEventListener('keydown', onKeyDown);

        return () => {
            document.body.style.overflow = previousOverflow;
            window.removeEventListener('keydown', onKeyDown);
        };
    }, [menuOpen]);

    const closeMenu = () => {
        setMenuOpen(false);
        setOpenMetal(null);
    };

    const toggleMetal = (metal) => {
        setOpenMetal((current) => (current === metal ? null : metal));
    };

    return (
        <>
            <style>{css}</style>

            <header className={`hh-header${scrolled ? ' is-solid' : ''}${menuOpen ? ' is-menu-open' : ''}`}>
                <Link to="/" className="hh-logo" aria-label="Enigma, volver al inicio" onClick={closeMenu}>
                    <img src={logo} alt="Enigma Artesanías y Accesorios" />
                </Link>

                <nav className="hh-nav" aria-label="Navegación principal">
                    <ul className="hh-nav-list">
                        <li className="hh-nav-item">
                            <Link to="/el-oficio" className="hh-link">El Oficio</Link>
                        </li>
                        {materials.map((material) => (
                            <li key={material} className="hh-nav-item">
                                <Link to={`/catalogo/${material}/all`} className="hh-link">
                                    {material}
                                    <Caret />
                                </Link>
                                <ul className="hh-menu">
                                    <li>
                                        <Link to={`/catalogo/${material}/all`} className="hh-menu-all">
                                            Toda la colección
                                        </Link>
                                    </li>
                                    <span className="hh-menu-sep" aria-hidden="true" />
                                    {jewelryByMaterial[material].map((item) => (
                                        <li key={item.name}>
                                            <Link to={item.path}>{item.name}</Link>
                                        </li>
                                    ))}
                                </ul>
                            </li>
                        ))}
                        <li className="hh-nav-item">
                            <Link to="/catalogo/all/PERSONALIZADO" className="hh-link">Personalizados</Link>
                        </li>
                        <li className="hh-nav-item">
                            <Link to="/contacto" className="hh-link">Contacto</Link>
                        </li>
                    </ul>
                </nav>

                <button
                    type="button"
                    className={`hh-burger${menuOpen ? ' is-open' : ''}`}
                    onClick={() => setMenuOpen((open) => !open)}
                    aria-label={menuOpen ? 'Cerrar menú' : 'Abrir menú'}
                    aria-expanded={menuOpen}
                    aria-controls="home-mobile-nav"
                >
                    <span />
                    <span />
                    <span />
                </button>
            </header>

            <button
                type="button"
                className={`hh-overlay${menuOpen ? ' is-open' : ''}`}
                onClick={closeMenu}
                aria-label="Cerrar menú"
                tabIndex={menuOpen ? 0 : -1}
            />

            <nav
                id="home-mobile-nav"
                className={`hh-drawer${menuOpen ? ' is-open' : ''}`}
                aria-label="Menú móvil"
                aria-hidden={!menuOpen}
            >
                <div className="hh-drawer-scroll">
                    <Link to="/stock" className="hh-drawer-featured" onClick={closeMenu}>
                        <span>
                            <span className="hh-drawer-featured-title">Piezas disponibles</span>
                            <span className="hh-drawer-featured-sub">Entrega inmediata</span>
                        </span>
                        <span className="hh-drawer-featured-arrow" aria-hidden="true">→</span>
                    </Link>

                    <div className="hh-drawer-group">
                        <span className="hh-drawer-label">Colecciones</span>
                        {materials.map((material) => {
                            const expanded = openMetal === material;
                            return (
                                <div className="hh-acc" key={material}>
                                    <button
                                        type="button"
                                        className="hh-acc-btn"
                                        onClick={() => toggleMetal(material)}
                                        aria-expanded={expanded}
                                        aria-controls={`hh-panel-${material}`}
                                    >
                                        <span>{material}</span>
                                        <span className="hh-acc-sign" aria-hidden="true">+</span>
                                    </button>
                                    {expanded && (
                                        <div className="hh-acc-panel" id={`hh-panel-${material}`}>
                                            <Link
                                                to={`/catalogo/${material}/all`}
                                                className="hh-acc-link hh-acc-link--all"
                                                onClick={closeMenu}
                                            >
                                                <span>Toda la colección</span>
                                                <span aria-hidden="true">→</span>
                                            </Link>
                                            {jewelryByMaterial[material].map((item) => (
                                                <Link
                                                    key={item.name}
                                                    to={item.path}
                                                    className="hh-acc-link"
                                                    onClick={closeMenu}
                                                >
                                                    <span>{item.name}</span>
                                                </Link>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>

                    <div className="hh-drawer-group">
                        <span className="hh-drawer-label">Explorar</span>
                        <Link to="/el-oficio" className="hh-drawer-link" onClick={closeMenu}>
                            <span>El Oficio</span>
                            <span className="hh-drawer-link-arrow" aria-hidden="true">→</span>
                        </Link>
                        <Link to="/catalogo/all/PERSONALIZADO" className="hh-drawer-link" onClick={closeMenu}>
                            <span>Personalizados</span>
                            <span className="hh-drawer-link-arrow" aria-hidden="true">→</span>
                        </Link>
                        <Link to="/bitacora" className="hh-drawer-link" onClick={closeMenu}>
                            <span>Bitácora de Taller</span>
                            <span className="hh-drawer-link-arrow" aria-hidden="true">→</span>
                        </Link>
                        <Link to="/contacto" className="hh-drawer-link" onClick={closeMenu}>
                            <span>Contacto</span>
                            <span className="hh-drawer-link-arrow" aria-hidden="true">→</span>
                        </Link>
                    </div>
                </div>

                <div className="hh-drawer-foot">
                    artesaniasenigma.com · Lima, Perú
                </div>
            </nav>
        </>
    );
};

export default HomeHeader;
