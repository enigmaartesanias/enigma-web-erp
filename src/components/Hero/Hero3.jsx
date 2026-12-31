import tecnica from '../../assets/images/tecnica.jpg';
import { Link } from 'react-router-dom';

// Fondo crema (mismo tono que Galeria.jsx). Esta sección queda entre
// "Colecciones Artesanales" (claro) arriba y "Joyas con Historia" (oscuro)
// abajo: al ser clara, se fusiona con Colecciones y deja que Joyas con
// Historia sea el único bloque oscuro de esa zona.

const css = `
.h3-section{position:relative;overflow:hidden;background:#FAF8F4;padding:44px 0 48px;}
.h3-wrap{max-width:980px;margin:0 auto;padding:0 20px;display:flex;flex-direction:row;align-items:center;gap:18px;}

/* Foto: proporción equilibrada en mobile, apaisada en escritorio */
.h3-photo{flex:0 0 44%;min-width:0;}
.h3-img{display:block;width:100%;aspect-ratio:1 / 1;object-fit:cover;border-radius:1px;}

/* Texto: alineado a la izquierda */
.h3-content{flex:1;min-width:0;text-align:left;}
.h3-title{margin:0 0 9px;font-family:'Cormorant Garamond',serif;font-size:28px;font-weight:400;line-height:1.12;letter-spacing:.015em;color:#241C16;}
.h3-rule{display:block;width:38px;height:1px;background:#A8844C;opacity:.7;margin:0 0 12px;}
.h3-text{margin:0;font-family:'Inter',sans-serif;font-size:12.5px;font-weight:300;line-height:1.7;letter-spacing:.005em;color:#6E6257;}
.h3-link{display:inline-block;margin-top:14px;padding:3px 0;font-family:'Inter',sans-serif;font-size:10px;font-weight:500;line-height:1.4;letter-spacing:.19em;text-transform:uppercase;text-decoration:none;color:#8F6D39;transition:color .2s ease;}
.h3-link:hover{color:#A8844C;}
.h3-link:focus-visible{outline:1px solid #A8844C;outline-offset:3px;}

@media (min-width:768px){
  .h3-section{padding:62px 0 68px;}
  .h3-wrap{padding:0 32px;gap:56px;}
  .h3-photo{flex:0 0 380px;}
  .h3-img{aspect-ratio:4 / 3;}
  .h3-title{font-size:36px;}
  .h3-text{font-size:14.5px;max-width:390px;}
  .h3-link{margin-top:18px;}
}

@media (max-width:359px){
  .h3-wrap{padding:0 16px;gap:14px;}
  .h3-title{font-size:25px;}
  .h3-text{font-size:12px;}
}
`;

const Hero3 = () => {
  return (
    <section className="h3-section">
      <style>{css}</style>

      <div className="h3-wrap">
        {/* Foto */}
        <div className="h3-photo">
          <img
            src={tecnica}
            alt="Orfebre trabajando con técnicas artesanales"
            className="h3-img"
          />
        </div>

        {/* Texto */}
        <div className="h3-content">
          <h2 className="h3-title">La Técnica</h2>
          <span className="h3-rule" />
          <p className="h3-text">
            Varias técnicas de orfebrería, trabajadas a mano y combinadas en cada pieza para darle carácter propio.
          </p>
          <Link to="/el-oficio" className="h3-link">
            Ver el taller →
          </Link>
        </div>
      </div>
    </section>
  );
};

export default Hero3;