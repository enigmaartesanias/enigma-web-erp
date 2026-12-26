// src/components/AdminPanel.jsx
import React, { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../supabaseClient';
import { Image, ShoppingBag, LogOut, ChevronRight, Star, ArrowLeft, Package, Share2, NotebookPen, FileText, Boxes } from 'lucide-react';

import logoBlanco from '../assets/logo-blanco.png';

const AdminPanel = () => {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [pendientes, setPendientes] = useState({ portafolio: 0, stock: 0 });

  useEffect(() => {
    let activo = true;
    const cargarPendientes = async () => {
      try {
        const { data } = await supabase
          .from('productos')
          .select('is_ready_to_ship, activo, imagen_principal_url');
        if (!activo) return;
        const rows = data || [];
        setPendientes({
          portafolio: rows.filter((p) => p.is_ready_to_ship !== true
            && p.activo === false && !p.imagen_principal_url).length,
          stock: rows.filter((p) => p.is_ready_to_ship === true
            && (p.activo === false || !p.imagen_principal_url)).length,
        });
      } catch {
        // El aviso es opcional; no bloquea el panel.
      }
    };
    cargarPendientes();
    return () => { activo = false; };
  }, []);

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-screen" style={{ backgroundColor: '#0B0B0D' }}>
        <div className="w-8 h-8 border-2 border-orange-500 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  // ✅ Redirigir si no hay usuario
  if (!user) {
    navigate('/login', { replace: true });
    return null;
  }

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate('/login', { replace: true });
  };

  const cards = [
    {
      to: '/admin/carrusel',
      title: 'Carrusel Principal',
      desc: 'Edita los banners promocionales de la web.',
      icon: Image,
      accent: '#818CF8'
    },
    {
      to: '/admin/productos',
      title: 'Portafolio Web',
      desc: 'Modelos de referencia y pedidos a medida.',
      icon: ShoppingBag,
      accent: '#34D399',
      badge: pendientes.portafolio ? `${pendientes.portafolio} por completar` : null
    },
    {
      to: '/admin/stock',
      title: 'Productos en Stock',
      desc: 'Piezas físicas, cantidad y disponibilidad.',
      icon: Boxes,
      accent: '#38BDF8',
      badge: pendientes.stock ? `${pendientes.stock} por completar` : null
    },
    {
      to: '/admin/andru-donalds',
      title: 'Andru Donalds',
      desc: 'Gestiona las imágenes de la colección privada.',
      icon: Star,
      accent: '#FBBF24'
    },
    {
      to: '/compartir-precios',
      title: 'Compartir Pieza',
      desc: 'Envía una pieza con imagen, título y enlace al cliente.',
      icon: Share2,
      accent: '#38BDF8'
    },
    {
      to: '/admin/bitacora',
      title: 'Bitácora de Taller',
      desc: 'Fotos de encargos, pruebas y piezas en proceso.',
      icon: NotebookPen,
      accent: '#F472B6'
    },
    {
      to: '/admin/cotizacion',
      title: 'Cotizaciones',
      desc: 'Crea presupuestos rápidos en soles o dólares y exporta JPG.',
      icon: FileText,
      accent: '#60A5FA'
    }
  ];

  return (
    <div className="min-h-screen text-gray-100 flex flex-col justify-between pb-8" style={{ backgroundColor: '#0B0B0D' }}>
      <style>{`
        .enigma-admin-tile {
          background-color: #141418;
          border: 1px solid #26262C;
        }
        .enigma-admin-tile:hover {
          background-color: #1A1A20;
          border-color: #EA580C;
          box-shadow: 0 4px 18px rgba(234, 88, 12, 0.12);
        }
        .enigma-admin-tile:active {
          border-color: #F97316;
          background-color: #1E1916;
        }
      `}</style>

      <div>
        {/* Header compacto y opaco */}
        <header
          className="sticky top-0 z-50"
          style={{ backgroundColor: '#0B0B0D', borderBottom: '1px solid #1E1E24' }}
        >
          <div className="max-w-xl mx-auto px-4 py-2.5 flex items-center justify-between gap-3">
            <Link
              to="/dashboard-master"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-400 hover:text-white px-2.5 py-1.5 rounded-lg transition-colors"
              style={{ backgroundColor: '#151519', border: '1px solid #26262C' }}
            >
              <ArrowLeft size={13} />
              <span>Inicio</span>
            </Link>

            <Link to="/" className="transition-opacity hover:opacity-85">
              <img src={logoBlanco} alt="Enigma Logo" className="h-7 sm:h-8 object-contain" />
            </Link>

            <Link
              to="/inventario-home"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-300 hover:text-orange-400 px-2.5 py-1.5 rounded-lg transition-colors"
              style={{ backgroundColor: '#151519', border: '1px solid #26262C' }}
            >
              <Package size={13} />
              <span>ERP</span>
            </Link>
          </div>
        </header>

        {/* Sub-header compacto */}
        <div className="px-4 pt-5 pb-4 text-center max-w-md mx-auto">
          <p className="font-bold text-gray-500 uppercase mb-1" style={{ fontSize: '10px', letterSpacing: '0.22em' }}>
            Gestión de Contenido Web
          </p>
          <h1 className="text-base sm:text-lg font-bold tracking-tight text-white uppercase">
            Panel de Administración
          </h1>
          {user && (
            <div
              className="inline-flex items-center gap-1.5 mt-2.5 px-3 py-1 rounded-full"
              style={{ backgroundColor: '#141418', border: '1px solid #24242A' }}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-green-500 flex-shrink-0" />
              <p className="text-gray-400 truncate" style={{ fontSize: '11px' }}>
                Sesión: <span className="font-semibold text-gray-200">{user.email}</span>
              </p>
            </div>
          )}
        </div>

        {/* Main Grid */}
        <main className="px-4 max-w-md mx-auto space-y-2.5">
          {cards.map(({ to, title, desc, icon: Icon, accent, badge }) => (
            <Link
              key={to}
              to={to}
              className="enigma-admin-tile group flex items-center justify-between p-3.5 rounded-2xl transition-all duration-150 active:scale-95"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 transition-transform group-hover:scale-105"
                  style={{ backgroundColor: 'rgba(255, 255, 255, 0.05)', border: '1px solid rgba(255, 255, 255, 0.08)' }}
                >
                  <Icon size={18} style={{ color: accent }} strokeWidth={1.8} />
                </div>
                <div className="min-w-0 text-left">
                  <h2 className="text-sm font-bold text-gray-100 group-hover:text-orange-400 transition-colors leading-tight">
                    {title}
                  </h2>
                  <p className="text-xs text-gray-400 truncate mt-0.5">{desc}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0 ml-2">
                {badge && (
                  <span className="text-[9px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 whitespace-nowrap">
                    {badge}
                  </span>
                )}
                <ChevronRight size={16} className="text-gray-600 group-hover:text-orange-400 transition-colors" />
              </div>
            </Link>
          ))}
        </main>
      </div>

      {/* Botón de cierre de sesión */}
      <div className="px-4 mt-8 max-w-md mx-auto w-full">
        <button
          onClick={handleLogout}
          className="w-full py-3 px-4 rounded-xl transition-all duration-150 active:scale-95 flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-wider"
          style={{ backgroundColor: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.3)', color: '#FCA5A5' }}
        >
          <LogOut size={15} strokeWidth={2.2} />
          <span>Cerrar sesión</span>
        </button>
      </div>
    </div>
  );
};

export default AdminPanel;
