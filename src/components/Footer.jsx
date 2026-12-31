import React, { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { shareProduct } from '../utils/shareProduct';

const css = `
.ft{width:100%;background:#1a1816;padding:36px 0 28px;}
.ft-wrap{max-width:1024px;margin:0 auto;padding:0 24px;}

.ft-grid{display:grid;grid-template-columns:1fr;gap:28px;padding-bottom:28px;border-bottom:1px solid #3d3630;text-align:center;}

/* Marca */
.ft-brand{margin:0 0 6px;font-family:'Cormorant Garamond',serif;font-size:24px;font-weight:400;line-height:1.2;letter-spacing:.02em;color:#f5f1ec;}
.ft-place{margin:0;font-family:'Inter',sans-serif;font-size:13px;font-weight:300;line-height:1.6;color:rgba(245,241,236,0.7);}

/* Títulos de columna */
.ft-heading{margin:0 0 8px;font-family:'Cormorant Garamond',serif;font-size:19px;font-weight:400;line-height:1.2;letter-spacing:.03em;color:#c8964a;}

/* Enlaces */
.ft-links{display:flex;flex-direction:column;align-items:center;}
.ft-link{display:inline-block;padding:5px 0;font-family:'Inter',sans-serif;font-size:14px;font-weight:300;line-height:1.5;letter-spacing:.01em;color:rgba(245,241,236,0.85);text-decoration:none;transition:color .2s ease;}
.ft-link:hover{color:#c8964a;}
.ft-link:focus-visible,.ft-share:focus-visible{outline:2px solid #c8964a;outline-offset:3px;}

/* Compartir página */
.ft-share{margin-top:6px;padding:5px 0;background:transparent;border:0;cursor:pointer;font-family:'Inter',sans-serif;font-size:14px;font-weight:300;line-height:1.5;letter-spacing:.01em;color:#b07d35;transition:color .2s ease;}
.ft-share:hover{color:#c8964a;}

/* Derechos */
.ft-copy{padding-top:20px;text-align:center;font-family:'Inter',sans-serif;font-size:11px;font-weight:300;line-height:1.8;letter-spacing:.02em;color:#a39a90;}
.ft-copy p{margin:0;}

@media (min-width:768px){
  .ft{padding:44px 0 28px;}
  .ft-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:40px;padding-bottom:32px;text-align:left;align-items:start;}
  .ft-brand{font-size:26px;}
  .ft-links{align-items:flex-start;}
  .ft-link,.ft-share{font-size:13px;}
  .ft-place{font-size:13px;}
}

/* Variante de la home: mismo contenido y enlaces, con una lectura más serena. */
.ft--home{padding:52px 0 30px;background:#1A1410;}
.ft--home .ft-wrap{max-width:980px;padding:0 22px;}
.ft--home .ft-grid{display:flex;flex-direction:column;align-items:center;gap:0;padding-bottom:26px;border-bottom:1px solid rgba(250,248,244,.1);text-align:center;}
.ft--home .ft-brand{margin:0;font-size:27px;font-weight:400;line-height:1.2;letter-spacing:.02em;color:#EFE7DA;}
.ft--home .ft-place{margin-top:8px;font-family:'Inter',sans-serif;font-size:9.5px;font-weight:400;line-height:1.6;letter-spacing:.18em;text-transform:uppercase;color:#B5A694;}
.ft--home .ft-grid > div + div{margin-top:20px;}
.ft--home .ft-heading{margin:0 0 6px;font-family:'Inter',sans-serif;font-size:9.5px;font-weight:500;line-height:1.4;letter-spacing:.2em;text-transform:uppercase;color:#A8844C;}
.ft--home .ft-links{display:flex;flex-direction:row;flex-wrap:wrap;align-items:center;justify-content:center;gap:2px 0;}
.ft--home .ft-link,.ft--home .ft-share{position:relative;display:inline-block;padding:4px 12px;font-family:'Inter',sans-serif;font-size:11.5px;font-weight:300;line-height:1.55;letter-spacing:.015em;color:rgba(239,231,218,.86);text-decoration:none;transition:color .2s ease;}
.ft--home .ft-share{margin-top:0;color:rgba(239,231,218,.86);}
.ft--home .ft-link:hover,.ft--home .ft-share:hover{color:#D8BE93;}
.ft--home .ft-link + .ft-link::before,.ft--home .ft-link + .ft-share::before{content:'·';position:absolute;left:-2px;top:50%;transform:translateY(-50%);color:rgba(181,166,148,.55);pointer-events:none;}
.ft--home .ft-copy{padding-top:22px;font-family:'Inter',sans-serif;font-size:10.5px;font-weight:300;line-height:1.85;letter-spacing:.02em;color:#9A8D7F;}
.ft--home .ft-pay{margin:0 0 3px;font-size:10.5px;font-weight:400;letter-spacing:.06em;color:#B5A694;}

@media (min-width:768px){
  .ft--home{padding:64px 0 36px;}
  .ft--home .ft-wrap{padding:0 32px;}
  .ft--home .ft-brand{font-size:31px;}
  .ft--home .ft-grid > div + div{margin-top:22px;}
  .ft--home .ft-link,.ft--home .ft-share{font-size:12px;padding:4px 14px;}
}
`;

const getProductIdFromPath = () => {
  const match = window.location.pathname.match(/^\/producto\/([^/]+)/);
  return match ? match[1] : null;
};

const Footer = ({ home = false }) => {
  // Datos de la pieza publicados por ProductoDetalle para compartir desde el footer.
  const productoRef = useRef(null);

  useEffect(() => {
    const handler = (e) => {
      productoRef.current = e.detail?.producto || null;
    };
    window.addEventListener('enigma:region-precio', handler);
    return () => window.removeEventListener('enigma:region-precio', handler);
  }, []);

  const handleCompartir = async (e) => {
    e.preventDefault();
    const productId = getProductIdFromPath();
    const isProductPage = Boolean(productId);
    const isCatalogoPage = window.location.pathname.startsWith('/catalogo/');
    let shareUrl = window.location.href;

    if (isProductPage) {
      shareUrl = `https://artesaniasenigma.com/producto/${productId}`;
      const producto = productoRef.current;
      const esLaPiezaActual = producto && String(producto.id) === String(productId);

      if (esLaPiezaActual) {
        try {
          const result = await shareProduct(producto);
          if (result.status === 'copied') {
            alert('Mensaje copiado al portapapeles. Adjunta la imagen manualmente.');
          } else if (result.status === 'error') {
            alert('No se pudo compartir. Inténtalo de nuevo.');
          }
          return;
        } catch (err) {
          console.error('Error al compartir la pieza:', err);
        }
      }
    }

    let shareTitle = document.title || 'Enigma Artesanías';
    let shareText = 'Mira esta página de artesanías y accesorios increíbles.';

    if (isProductPage) {
      shareText = 'Mira esta pieza de Enigma Artesanías.';
    } else if (isCatalogoPage) {
      const parts = decodeURIComponent(window.location.pathname).split('/');
      const materialUrl = parts[2] || 'all';
      const categoriaUrl = parts[3] || 'all';

      const toTitleCase = (str) => str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();

      const CATEGORY_PLURALS = {
        'collar': 'Collares',
        'anillo': 'Anillos',
        'arete': 'Aretes',
        'pulsera': 'Pulseras',
        'personalizado': 'Diseños personalizados',
        'vincha_tiara': 'Vinchas y Tiaras',
        'tobillera': 'Tobilleras'
      };

      const matDisplay = materialUrl === 'all' ? 'diversos materiales' : materialUrl.toLowerCase();

      let catDisplay = 'Joyas';
      let catLower = 'joyas';
      if (categoriaUrl !== 'all') {
        catDisplay = CATEGORY_PLURALS[categoriaUrl.toLowerCase()] || toTitleCase(categoriaUrl);
        catLower = catDisplay.toLowerCase();
      }

      if (materialUrl !== 'all' && categoriaUrl !== 'all') {
        shareTitle = `${catDisplay} en ${toTitleCase(materialUrl)} | Orfebrería Enigma`;
      } else if (materialUrl !== 'all') {
        shareTitle = `Colección ${toTitleCase(materialUrl)} | Orfebrería Enigma`;
      } else if (categoriaUrl !== 'all') {
        shareTitle = `${catDisplay} | Orfebrería Enigma`;
      } else {
        shareTitle = `Catálogo de Joyas | Orfebrería Enigma`;
      }

      shareText = `Colección de ${catLower} de diseño forjadas a mano en ${matDisplay}. Explora nuestro portafolio de piezas de autor hechas a pedido.`;
    }

    const shareData = {
      title: shareTitle,
      text: shareText,
      url: shareUrl,
    };

    if (navigator.share) {
      try {
        await navigator.share(shareData);
      } catch (err) {
        if (err.name !== 'AbortError') {
          console.error('Error al compartir:', err);
        }
      }
    } else {
      try {
        await navigator.clipboard.writeText(`${shareText}\n${shareUrl}`);
        alert('¡Enlace copiado al portapapeles!');
      } catch (err) {
        console.error('Error al copiar:', err);
      }
    }
  };

  return (
    <footer className={`ft${home ? ' ft--home' : ''}`}>
      <style>{css}</style>

      <div className="ft-wrap">

        <div className="ft-grid">

          {/* Columna 1: Marca */}
          <div>
            <h3 className="ft-brand">Enigma Artesanías y Accesorios</h3>
            <p className="ft-place">
              {home ? 'Orfebrería de autor · Lima, Perú · Est. 2007' : 'Lima, Perú'}
            </p>
          </div>

          {/* Columna 2: Contacto */}
          <div>
            <h3 className="ft-heading">Contacto</h3>
            <div className="ft-links">
              <a href="mailto:artesaniasenigma@gmail.com" className="ft-link">
                artesaniasenigma@gmail.com
              </a>
              <a href="https://wa.me/51960282376" className="ft-link">
                WhatsApp: +51 960 282 376
              </a>
            </div>
          </div>

          {/* Columna 3: Información */}
          <div>
            <h3 className="ft-heading">Información</h3>
            <div className="ft-links">
              <Link to="/politicasenvios" className="ft-link">
                Políticas de envío
              </Link>
              <Link to="/shippingpolicies" className="ft-link">
                Shipping Policies
              </Link>
              <button type="button" onClick={handleCompartir} className="ft-share">
                Compartir Página
              </button>
            </div>
          </div>

        </div>

        {/* Derechos */}
        <div className="ft-copy">
          {home && (
            <p className="ft-pay">Transferencia bancaria · Billeteras digitales</p>
          )}
          <p>© 2007 – {new Date().getFullYear()} Enigma Artesanías y Accesorios</p>
          <p>Diseñado por Aldo Magallanes</p>
        </div>

      </div>
    </footer>
  );
};

export default Footer;
