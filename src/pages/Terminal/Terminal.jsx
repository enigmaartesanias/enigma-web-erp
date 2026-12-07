import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUp, Trash2, Terminal, ShoppingBag, LayoutGrid, Home } from 'lucide-react';
import { supabase } from '../../supabaseClient';
import './terminal.css';

const WORKER_URL = (import.meta.env.VITE_TERMINAL_URL || '').replace(/\/+$/, '');

const DEBUG = typeof window !== 'undefined'
    && new URLSearchParams(window.location.search).get('debug') === '1';

const REQUEST_TIMEOUT_MS = 60000;

function valorCelda(value) {
    if (value === null || value === undefined) return <span className="term-null">∅</span>;
    if (typeof value === 'boolean') return value ? 'sí' : 'no';
    const texto = String(value);
    if (texto === '') return <span className="term-null">∅</span>;
    return texto;
}

function mensajeError(status, data) {
    const code = data && data.error && data.error.code;
    if (code === 'MODEL_AUTH') return 'La clave del modelo no es válida.';
    if (code === 'CONFIG') return 'El Worker no tiene configuración completa.';
    if (code === 'SQL_INVALID') return 'El modelo generó una consulta no permitida. Reformula la pregunta.';
    if (status === 401) return 'Sesión expirada. Vuelve a iniciar sesión.';
    if (status === 429) return 'Se alcanzó el límite de consultas del modelo gratuito. Intenta más tarde.';
    if (status === 504) return 'La consulta tardó demasiado. Intenta de nuevo.';
    if (status === 502 || status === 503) {
        return 'El servidor no pudo completar la consulta. Intenta de nuevo.';
    }
    if (data && data.error && data.error.message) return data.error.message;
    return 'No se pudo completar la consulta.';
}

const TerminalPage = () => {
    const navigate = useNavigate();
    const [messages, setMessages] = useState([]);
    const [input, setInput] = useState('');
    const [loading, setLoading] = useState(false);
    const [vh, setVh] = useState(() => {
        if (typeof window === 'undefined') return 0;
        return Math.round((window.visualViewport && window.visualViewport.height) || window.innerHeight);
    });
    const [keyboard, setKeyboard] = useState(false);
    const logRef = useRef(null);
    const inputRef = useRef(null);

    useEffect(() => {
        const vv = window.visualViewport;
        if (!vv) return undefined;

        const onResize = () => {
            setVh(Math.round(vv.height));
            setKeyboard(window.innerHeight - vv.height > 120);
        };

        onResize();
        vv.addEventListener('resize', onResize);
        vv.addEventListener('scroll', onResize);
        return () => {
            vv.removeEventListener('resize', onResize);
            vv.removeEventListener('scroll', onResize);
        };
    }, []);

    useEffect(() => {
        const el = logRef.current;
        if (el) el.scrollTop = el.scrollHeight;
    }, [messages, loading]);

    const enviar = async (textoForzado, opciones = {}) => {
        const pregunta = (textoForzado !== undefined ? textoForzado : input).trim();
        if (!pregunta || loading) return;
        if (!WORKER_URL) {
            setMessages((prev) => [
                ...prev,
                { role: 'user', content: pregunta },
                {
                    role: 'assistant',
                    tipo: 'error',
                    mensaje: 'Terminal no configurada: falta VITE_TERMINAL_URL en el build.',
                },
            ]);
            setInput('');
            return;
        }

        const { silencioso = false } = opciones;

        let historialFuente = messages.filter(
            (m) => m.role === 'user' || (m.role === 'assistant' && m.tipo !== 'error')
        );

        // Al reintentar no repetimos la misma pregunta en el historial.
        if (silencioso) {
            for (let i = historialFuente.length - 1; i >= 0; i -= 1) {
                if (historialFuente[i].role === 'user' && historialFuente[i].content === pregunta) {
                    historialFuente = [
                        ...historialFuente.slice(0, i),
                        ...historialFuente.slice(i + 1),
                    ];
                    break;
                }
            }
        }

        const historial = historialFuente.slice(-3).map((m) => ({
            role: m.role,
            content: m.role === 'user'
                ? m.content
                : (m.sql ? `SQL ejecutado: ${m.sql}` : (m.mensaje || '')),
        }));

        setInput('');
        if (!silencioso) {
            setMessages((prev) => [...prev, { role: 'user', content: pregunta }]);
        }
        setLoading(true);

        try {
            const { data: { session } } = await supabase.auth.getSession();
            const token = session && session.access_token;
            if (!token) throw Object.assign(new Error('SIN_SESION'), { status: 401 });

            if (typeof navigator !== 'undefined' && navigator.onLine === false) {
                throw Object.assign(
                    new Error('Sin conexión a internet. Revisa tu red e intenta de nuevo.'),
                    { tipoRed: 'offline' }
                );
            }

            const controller = new AbortController();
            const timeoutId = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
            let res;

            try {
                res = await fetch(`${WORKER_URL}/ask`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({ question: pregunta, history: historial }),
                    signal: controller.signal,
                });
            } catch (netErr) {
                if (netErr && netErr.name === 'AbortError') {
                    throw Object.assign(
                        new Error('La consulta tardó demasiado. Intenta de nuevo.'),
                        { tipoRed: 'timeout' }
                    );
                }
                throw Object.assign(
                    new Error('No se pudo conectar con el servidor. Revisa tu conexión e intenta de nuevo.'),
                    { tipoRed: 'red' }
                );
            } finally {
                window.clearTimeout(timeoutId);
            }

            let data = null;
            try {
                data = await res.json();
            } catch {
                data = null;
            }

            if (!res.ok || !data || data.ok !== true) {
                const err = new Error(mensajeError(res.status, data));
                err.status = res.status;
                // Respuesta incompleta (por ejemplo, corte de red al final).
                err.reintentable = !data;
                throw err;
            }

            if (data.tipo === 'falta') {
                setMessages((prev) => [
                    ...prev,
                    {
                        role: 'assistant',
                        tipo: 'falta',
                        mensaje: data.mensaje,
                        avisos: data.avisos || [],
                        modelo: data.modelo,
                    },
                ]);
            } else {
                setMessages((prev) => [
                    ...prev,
                    {
                        role: 'assistant',
                        tipo: 'sql',
                        sql: data.sql,
                        columns: data.columns || [],
                        rows: data.rows || [],
                        rowCount: data.rowCount || 0,
                        avisos: data.avisos || [],
                        modelo: data.modelo,
                    },
                ]);
            }
        } catch (err) {
            const status = err && err.status;
            const texto = err && err.message === 'SIN_SESION'
                ? 'Sesión expirada. Vuelve a iniciar sesión.'
                : (err && err.message) || 'No se pudo completar la consulta.';
            const puedeReintentar = Boolean(
                err && (
                    err.tipoRed ||
                    err.reintentable ||
                    status === 429 ||
                    status === 502 ||
                    status === 503 ||
                    status === 504
                )
            );

            setMessages((prev) => [
                ...prev,
                {
                    role: 'assistant',
                    tipo: 'error',
                    mensaje: texto,
                    status,
                    retry: puedeReintentar ? pregunta : undefined,
                },
            ]);
        } finally {
            setLoading(false);
            window.setTimeout(() => {
                const el = logRef.current;
                if (el) el.scrollTop = el.scrollHeight;
            }, 30);
        }
    };

    const reintentar = (indice, mensaje) => {
        if (loading || !mensaje || !mensaje.retry) return;
        setMessages((prev) => prev.filter((_, i) => i !== indice));
        enviar(mensaje.retry, { silencioso: true });
    };

    const onSubmit = (e) => {
        e.preventDefault();
        enviar();
    };

    const limpiar = () => {
        setMessages([]);
        setInput('');
        if (inputRef.current) inputRef.current.focus();
    };

    const onKeyDown = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            enviar();
        }
    };

    return (
        <div className="term-root" style={vh ? { height: `${vh}px` } : undefined}>
            <header className="term-head">
                <div className="term-brand">
                    <span className="term-brand-main">ENIGMA</span>
                    <span className="term-brand-dim">// TERMINAL</span>
                </div>
                <span className={`term-dot ${WORKER_URL ? 'on' : 'off'}`} title={WORKER_URL ? 'conectado' : 'sin configurar'} />
            </header>

            <main className="term-log" ref={logRef} aria-live="polite">
                {messages.length === 0 && (
                    <div className="term-empty">
                        <p className="term-empty-line">&gt; esperando consulta</p>
                    </div>
                )}

                {messages.map((m, i) => {
                    if (m.role === 'user') {
                        return (
                            <div className="term-q" key={`u-${i}`}>
                                <span className="term-q-mark">&gt;</span>
                                <span className="term-q-text">{m.content}</span>
                            </div>
                        );
                    }

                    if (m.tipo === 'falta') {
                        return (
                            <div className="term-a" key={`a-${i}`}>
                                <div className="term-falta">{m.mensaje}</div>
                                {m.avisos && m.avisos.length > 0 && (
                                    <ul className="term-avisos">
                                        {m.avisos.map((a, j) => <li key={j}>{a}</li>)}
                                    </ul>
                                )}
                            </div>
                        );
                    }

                    if (m.tipo === 'error') {
                        return (
                            <div className="term-a" key={`a-${i}`}>
                                <div className="term-error">{m.mensaje}</div>
                                {m.retry && (
                                    <button
                                        type="button"
                                        className="term-retry"
                                        onClick={() => reintentar(i, m)}
                                        disabled={loading}
                                    >
                                        Reintentar
                                    </button>
                                )}
                            </div>
                        );
                    }

                    return (
                        <div className="term-a" key={`a-${i}`}>
                            {m.rows && m.rows.length > 0 ? (
                                <div className="term-table-wrap">
                                    <table className="term-table">
                                        <thead>
                                            <tr>
                                                {m.columns.map((c) => <th key={c}>{c}</th>)}
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {m.rows.map((row, r) => (
                                                <tr key={r}>
                                                    {m.columns.map((c) => (
                                                        <td key={c}>{valorCelda(row[c])}</td>
                                                    ))}
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            ) : (
                                <div className="term-nodata">sin resultados</div>
                            )}

                            <div className="term-meta">
                                {m.rowCount} fila{m.rowCount === 1 ? '' : 's'}
                                {m.rowCount >= 200 ? ' · límite 200' : ''}
                            </div>

                            {m.avisos && m.avisos.length > 0 && (
                                <ul className="term-avisos">
                                    {m.avisos.map((a, j) => <li key={j}>{a}</li>)}
                                </ul>
                            )}

                            {DEBUG && m.sql && (
                                <details className="term-sql-wrap">
                                    <summary>sql ejecutado</summary>
                                    <code className="term-sql">{m.sql}</code>
                                </details>
                            )}
                        </div>
                    );
                })}

                {loading && (
                    <div className="term-loading">
                        <span className="term-cursor">▊</span> consultando<span className="term-dots" />
                    </div>
                )}
            </main>

            <form className="term-compose" onSubmit={onSubmit}>
                <button
                    type="button"
                    className="term-btn term-btn-ghost"
                    onClick={limpiar}
                    disabled={messages.length === 0 || loading}
                    aria-label="Limpiar"
                >
                    <Trash2 size={18} />
                </button>

                <input
                    ref={inputRef}
                    className="term-input"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={onKeyDown}
                    placeholder="consulta…"
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="sentences"
                    spellCheck={false}
                    enterKeyHint="send"
                    disabled={loading}
                    aria-label="Consulta"
                />

                <button
                    type="submit"
                    className="term-btn term-btn-send"
                    disabled={!input.trim() || loading}
                    aria-label="Enviar"
                >
                    <ArrowUp size={18} strokeWidth={2.4} />
                </button>
            </form>

            {!keyboard && (
                <nav className="term-nav" aria-label="Navegación">
                    <button type="button" className="term-nav-btn active" aria-label="Terminal" aria-current="page">
                        <Terminal size={20} />
                    </button>
                    <button type="button" className="term-nav-btn" aria-label="Pedidos" onClick={() => navigate('/admin/pedidos')}>
                        <ShoppingBag size={20} />
                    </button>
                    <button type="button" className="term-nav-btn" aria-label="ERP" onClick={() => navigate('/inventario-home')}>
                        <LayoutGrid size={20} />
                    </button>
                    <button type="button" className="term-nav-btn" aria-label="Inicio" onClick={() => navigate('/dashboard-master')}>
                        <Home size={20} />
                    </button>
                </nav>
            )}
        </div>
    );
};

export default TerminalPage;
