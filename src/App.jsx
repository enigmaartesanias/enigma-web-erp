import React, { useEffect } from 'react';
import './styles/styles.css';
import { BrowserRouter as Router, Routes, Route, useLocation, Navigate } from 'react-router-dom';
import ScrollToTop from './components/ScrollToTop';

// Páginas
import Home from './pages/Home/Home';
import SobreMi from './pages/SobreMi/SobreMi';
import Contacto from './pages/Contacto/Contacto';
import PoliticasEnvios from './pages/PoliticasEnvios/PoliticasEnvios';
import ShippingPolicies from './pages/ShippingPolicies/ShippingPolicies';
import VideoShorts from './pages/VideoShorts';
import ElTaller from './pages/ElTaller/ElTaller';
import ProductGridPage from './pages/ProductGridPage';
import DashboardMaster from './pages/DashboardMaster';
import CompartirPrecios from './pages/CompartirPrecios';
import ColeccionCobre from './pages/ColeccionCobre';
import StockPage from './pages/StockPage';
import AccesiblesPage from './pages/AccesiblesPage';
import BitacoraTaller from './pages/BitacoraTaller';
import AndruDonaldsCollection from './pages/AndruDonaldsCollection';
import ElOficioEditorial from './views/ElOficioEditorial';

// Componentes
import Header from './components/Header/Header';
import HomeHeader from './components/Header/HomeHeader';
import Footer from './components/Footer';
import PublicCarousel from './components/PublicCarousel';
import ProductoDetalle from './components/ProductoDetalle';
import Tienda from './components/Tienda';

// Autenticación
import SignUp from './components/SignUp';
import Login from './components/Login';
import { AuthProvider } from './contexts/AuthContext';
import PrivateRoute from './components/PrivateRoute';

// Panel de administración
import AdminPanel from './components/AdminPanel';
import CarouselAdmin from './components/CarouselAdmin';
import CategoriaAdmin from './components/CategoriaAdmin';
import ProductoWebAdmin from './components/ProductoWebAdmin';
import Pedidos from './components/Pedidos';
import ReportePedidos from './components/ReportePedidos';
import ReporteCodigosQR from './components/ReporteCodigosQR';
import AndruDonaldsAdmin from './components/AndruDonaldsAdmin';
import BitacoraAdmin from './components/BitacoraAdmin';
import Cotizacion from './components/Cotizacion';

// Módulos
import InventarioHome from './modules/inventario/pages/InventarioHome';
import Produccion from './modules/inventario/pages/Produccion';
import ProduccionReporte from './modules/inventario/pages/ProduccionReporte';
import ManualProduccion from './modules/inventario/pages/ManualProduccion';
import Ventas from './modules/inventario/pages/Ventas';
import Catalogo from './modules/inventario/pages/Catalogo';
import Compras from './modules/inventario/pages/Compras';
import Inventario from './modules/inventario/pages/Inventario';
import StockInicial from './modules/inventario/pages/StockInicial';
import RevisionWeb from './modules/inventario/pages/RevisionWeb';
import ProductoForm from './modules/inventario/pages/ProductoForm';
import ProductoEdit from './modules/inventario/pages/ProductoEdit';
import NuevaVenta from './modules/ventas/pages/NuevaVenta';
import ReporteVentas from './modules/ventas/pages/ReporteVentas';
import ReportePopularidad from './modules/ventas/pages/ReportePopularidad';
import CuentasPorCobrar from './modules/ventas/pages/CuentasPorCobrar';
import Clientes from './modules/clientes/pages/Clientes';
import CotizadorAutor from './modules/ventas/pages/CotizadorAutor';
import RegistroCompras from './modules/compras/pages/RegistroCompras';
import ReporteCompras from './modules/compras/pages/ReporteCompras';
import Materiales from './modules/materiales/pages/Materiales';
import Gastos from './modules/gastos/pages/Gastos';
import Deudas from './modules/gastos/pages/Deudas';
import TiposProducto from './modules/configuracion/pages/TiposProducto';
import Dashboard from './pages/Dashboard';
import TerminalPage from './pages/Terminal/Terminal';

const MainContent = () => {
    const location = useLocation();
    const isAdmin = location.pathname.startsWith('/admin');

    useEffect(() => {
        if (
            !location.pathname.startsWith('/producto/') &&
            !location.pathname.startsWith('/bitacora') &&
            location.pathname !== '/piezas'
        ) {
            document.title = 'Enigma Artesanías y Accesorios - Joyería Artesanal Peruana';
        }
    }, [location.pathname]);

    const isInventarioModule = location.pathname.startsWith('/inventario') ||
        location.pathname.startsWith('/produccion') ||
        location.pathname.startsWith('/ventas') ||
        location.pathname.startsWith('/cuentas-por-cobrar') ||
        location.pathname.startsWith('/catalogo-inventario') ||
        location.pathname.startsWith('/compras') ||
        location.pathname.startsWith('/clientes') ||
        location.pathname.startsWith('/materiales') ||
        location.pathname.startsWith('/gastos') ||
        location.pathname.startsWith('/deudas') ||
        location.pathname.startsWith('/configuracion') ||
        location.pathname.startsWith('/config') ||
        location.pathname.startsWith('/producto-form') ||
        location.pathname.startsWith('/cotizador') ||
        location.pathname.startsWith('/stock-inicial') ||
        location.pathname.startsWith('/compartir-precios') ||
        location.pathname.startsWith('/dashboard-master') ||
        location.pathname.startsWith('/terminal') ||
        location.pathname.startsWith('/dashboard');

    const hideHeaderFooter = isAdmin || isInventarioModule || location.pathname === '/piezas';
    const isHome = location.pathname === '/';

    return (
        <>
            <ScrollToTop />
            {!hideHeaderFooter && (isHome ? <HomeHeader /> : <Header />)}
            <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/sobremi" element={<SobreMi />} />
                <Route path="/contacto" element={<Contacto />} />
                <Route path="/politicasenvios" element={<PoliticasEnvios />} />
                <Route path="/shippingpolicies" element={<ShippingPolicies />} />
                <Route path="/videoshorts" element={<VideoShorts />} />
                <Route path="/el-taller" element={<ElTaller />} />
                <Route path="/el-oficio" element={<ElOficioEditorial />} />
                <Route path="/cobre" element={<ColeccionCobre />} />
                <Route path="/stock" element={<StockPage />} />
                <Route path="/piezas" element={<AccesiblesPage />} />
                <Route path="/bitacora" element={<BitacoraTaller />} />
                <Route path="/carrusel" element={<PublicCarousel />} />
                <Route path="/andru-donalds" element={<AndruDonaldsCollection />} />
                <Route path="/producto/:id" element={<ProductoDetalle />} />
                <Route path="/tienda" element={<Tienda />} />
                <Route path="/catalogo/:material/:categoria" element={<ProductGridPage />} />
                <Route path="/signup" element={<SignUp />} />
                <Route path="/login" element={<Login />} />

                <Route path="/dashboard-master" element={<PrivateRoute><DashboardMaster /></PrivateRoute>} />
                <Route path="/compartir-precios" element={<PrivateRoute><CompartirPrecios /></PrivateRoute>} />

                <Route path="/admin" element={<PrivateRoute><AdminPanel /></PrivateRoute>} />
                <Route path="/admin/carrusel" element={<PrivateRoute><CarouselAdmin /></PrivateRoute>} />
                <Route path="/admin/categoria" element={<PrivateRoute><CategoriaAdmin /></PrivateRoute>} />
                <Route path="/admin/productos" element={<PrivateRoute><ProductoWebAdmin /></PrivateRoute>} />
                <Route path="/admin/stock" element={<Navigate to="/admin/productos" replace />} />
                <Route path="/admin/pedidos" element={<PrivateRoute><Pedidos /></PrivateRoute>} />
                <Route path="/admin/reportes" element={<PrivateRoute><ReportePedidos /></PrivateRoute>} />
                <Route path="/admin/codigos-qr" element={<PrivateRoute><ReporteCodigosQR /></PrivateRoute>} />
                <Route path="/admin/andru-donalds" element={<PrivateRoute><AndruDonaldsAdmin /></PrivateRoute>} />
                <Route path="/admin/bitacora" element={<PrivateRoute><BitacoraAdmin /></PrivateRoute>} />
                <Route path="/admin/cotizacion" element={<PrivateRoute><Cotizacion /></PrivateRoute>} />
                <Route path="/inventario-home" element={<PrivateRoute><InventarioHome /></PrivateRoute>} />
                <Route path="/produccion" element={<PrivateRoute><Produccion /></PrivateRoute>} />
                <Route path="/produccion/manual" element={<PrivateRoute><ManualProduccion /></PrivateRoute>} />
                <Route path="/produccion-reporte" element={<PrivateRoute><ProduccionReporte /></PrivateRoute>} />
                <Route path="/ventas" element={<PrivateRoute><Ventas /></PrivateRoute>} />
                <Route path="/catalogo-inventario" element={<PrivateRoute><Catalogo /></PrivateRoute>} />
                <Route path="/compras" element={<PrivateRoute><Compras /></PrivateRoute>} />
                <Route path="/compras/nuevo" element={<PrivateRoute><RegistroCompras /></PrivateRoute>} />
                <Route path="/compras/reporte" element={<PrivateRoute><ReporteCompras /></PrivateRoute>} />
                <Route path="/inventario" element={<PrivateRoute><Inventario /></PrivateRoute>} />
                <Route path="/stock-inicial" element={<PrivateRoute><StockInicial /></PrivateRoute>} />
                <Route path="/revision-web" element={<PrivateRoute><RevisionWeb /></PrivateRoute>} />
                <Route path="/inventario/nuevo" element={<PrivateRoute><ProductoForm /></PrivateRoute>} />
                <Route path="/producto-form" element={<PrivateRoute><ProductoForm /></PrivateRoute>} />
                <Route path="/inventario/editar/:id" element={<PrivateRoute><ProductoEdit /></PrivateRoute>} />
                <Route path="/ventas/nueva" element={<PrivateRoute><NuevaVenta /></PrivateRoute>} />
                <Route path="/cotizador" element={<PrivateRoute><CotizadorAutor /></PrivateRoute>} />
                <Route path="/ventas/reporte" element={<PrivateRoute><ReporteVentas /></PrivateRoute>} />
                <Route path="/ventas/popularidad" element={<PrivateRoute><ReportePopularidad /></PrivateRoute>} />
                <Route path="/cuentas-por-cobrar" element={<PrivateRoute><CuentasPorCobrar /></PrivateRoute>} />
                <Route path="/clientes" element={<PrivateRoute><Clientes /></PrivateRoute>} />
                <Route path="/materiales" element={<PrivateRoute><Materiales /></PrivateRoute>} />
                <Route path="/materiales/reporte" element={<PrivateRoute><Materiales /></PrivateRoute>} />
                <Route path="/config/tipos-materiales" element={<PrivateRoute><Materiales /></PrivateRoute>} />
                <Route path="/gastos" element={<PrivateRoute><Gastos /></PrivateRoute>} />
                <Route path="/deudas" element={<PrivateRoute><Deudas /></PrivateRoute>} />
                <Route path="/configuracion/tipos-producto" element={<PrivateRoute><TiposProducto /></PrivateRoute>} />
                <Route path="/dashboard" element={<PrivateRoute><Dashboard /></PrivateRoute>} />
                <Route path="/terminal" element={<PrivateRoute><TerminalPage /></PrivateRoute>} />
            </Routes>
            {!hideHeaderFooter && (
                <>
                    <Footer home={isHome} />
                </>
            )}
        </>
    );
};

function App() {
    return (
        <AuthProvider>
            {/* Flags v7 para limpiar avisos de consola */}
            <Router future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
                <MainContent />
            </Router>
        </AuthProvider>
    );
}

export default App;