import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUp, Trash2, Terminal, ShoppingBag, LayoutGrid, Home } from 'lucide-react';
import { supabase } from '../../supabaseClient';
import './terminal.css';

const WORKER_URL = (import.meta.env.VITE_TERMINAL_URL || '').replace(/\/+$/, '');

const DEBUG = typeof window !== 'undefined'
    && new URLSearchParams(window.location.search).get('debug') === '1';

const REQUEST_TIMEOUT_MS = 30000;

function etiquetaModulo(modulo) {
    if (modulo === 'pedidos') return 'pedidos';
    if (modulo === 'clientes') return 'clientes';
    if (modulo === 'produccion') return 'producción';
    return 'inicio';
}

function valorCelda(value, columna) {
    if (columna === 'posible_duplicado') {
        if (!value) return <span className="term-null">—</span>;
        return <span className="term-dup">{String(value)}</span>;
    }
    if (value === null || value === undefined) return <span className="term-null">∅</span>;
    if (typeof value === 'boolean') return value ? 'sí' : 'no';
    const texto = String(value);
    if (texto === '') return <span className="term-null">∅</span>;
    return texto;
}

function esFilaTotal(row, columns) {
    if (!row) return false;
    const primera = columns && columns.length ? row[columns[0]] : null;
    return typeof primera === 'string' && primera.toUpperCase() === 'TOTAL';
}

function mensajeError(status, data) {
    const code = data && data.error && data.error.code;
    if (code === 'CONFIG') return 'El Worker no tiene configuración completa.';
    if (code === 'SQL_INVALID') return 'La consulta no pasó la validación de solo lectura.';
    if (status === 401) return 'Sesión expirada. Vuelve a iniciar sesión.';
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
    const [modulo, setModulo] = useState('inicio');
    const [contexto, setContexto] = useState(null);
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

    const enviar = async (textoForzado) => {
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

        const historial = messages
            .filter((m) => m.role === 'user' || m.tipo === 'sql')
            .slice(-6)
            .map((m) => ({
                role: m.role,
                content: m.role === 'user'
                    ? m.content
                    : (m.sql ? `SQL ejecutado: ${m.sql}` : (m.mensaje || '')),
            }));

        setInput('');
        setMessages((prev) => [...prev, { role: 'user', content: pregunta }]);
        setLoading(true);

        try {
            const { data: { session } } = await supabase.auth.getSession();
            const token = session && session.access_token;
            if (!token) throw Object.assign(new Error('SIN_SESION'), { status: 401 });

            if (typeof navigator !== 'undefined' && navigator.onLine === false) {
                throw new Error('Sin conexión a internet. Revisa tu red e intenta de nuevo.');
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
                    body: JSON.stringify({
                        question: pregunta,
                        history: historial,
                        module: modulo,
                        contexto,
                    }),
                    signal: controller.signal,
                });
            } catch (netErr) {
                if (netErr && netErr.name === 'AbortError') {
                    throw new Error('La consulta tardó demasiado. Intenta de nuevo.');
                }
                throw new Error('No se pudo conectar con el servidor. Revisa tu conexión e intenta de nuevo.');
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
                throw err;
            }

            const moduloRespuesta = data.modulo || modulo;
            setModulo(moduloRespuesta);
            if (data.contexto !== undefined) {
                setContexto(data.contexto || null);
            } else if (moduloRespuesta === 'inicio') {
                setContexto(null);
            }

            const mensaje = {
                role: 'assistant',
                tipo: data.tipo || 'mensaje',
                mensaje: data.mensaje || '',
                opciones: data.opciones || [],
                avisos: data.avisos || [],
                modulo: moduloRespuesta,
            };

            if (data.tipo === 'sql') {
                mensaje.sql = data.sql;
                mensaje.columns = data.columns || [];
                mensaje.rows = data.rows || [];
                mensaje.rowCount = data.rowCount || 0;
                mensaje.limit = data.limit;
            }

            setMessages((prev) => [...prev, mensaje]);
        } catch (err) {
            const texto = err && err.message === 'SIN_SESION'
                ? 'Sesión expirada. Vuelve a iniciar sesión.'
                : (err && err.message) || 'No se pudo completar la consulta.';
            setMessages((prev) => [
                ...prev,
                {
                    role: 'assistant',
                    tipo: 'error',
                    mensaje: texto,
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

    const onSubmit = (e) => {
        e.preventDefault();
        enviar();
    };

    const limpiar = () => {
        setMessages([]);
        setInput('');
        setModulo('inicio');
        setContexto(null);
        if (inputRef.current) inputRef.current.focus();
    };

    const onKeyDown = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            enviar();
        }
    };

    const renderOpciones = (opciones) => {
        if (!opciones || opciones.length === 0) return null;
        return (
            <div className="term-opciones">
                {opciones.map((op, j) => (
                    <button
                        key={`${op.enviar}-${j}`}
                        type="button"
                        className="term-opcion"
                        onClick={() => enviar(op.enviar)}
                        disabled={loading}
                    >
                        {op.label || op.mostrar || op.enviar}
                    </button>
                ))}
            </div>
        );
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
                        <p className="term-empty-line">&gt; terminal enigma · motor local de reglas</p>
                        <p className="term-empty-line">&gt; escribe /pedidos, /clientes, /produccion o una consulta</p>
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

                    if (m.tipo === 'error') {
                        return (
                            <div className="term-a" key={`a-${i}`}>
                                <div className="term-error">{m.mensaje}</div>
                            </div>
                        );
                    }

                    if (m.tipo === 'sql') {
                        const columns = m.columns || [];
                        const rows = m.rows || [];
                        return (
                            <div className="term-a" key={`a-${i}`}>
                                {rows.length > 0 ? (
                                    <div className="term-table-wrap">
                                        <table className="term-table">
                                            <thead>
                                                <tr>
                                                    {columns.map((c) => <th key={c}>{c}</th>)}
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {rows.map((row, r) => (
                                                    <tr
                                                        key={r}
                                                        className={esFilaTotal(row, columns) ? 'term-total-row' : undefined}
                                                    >
                                                        {columns.map((c) => (
                                                            <td key={c}>{valorCelda(row[c], c)}</td>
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
                                    {m.rowCount >= (m.limit || 200) ? ` · límite ${m.limit || 200}` : ''}
                                </div>

                                {m.avisos && m.avisos.length > 0 && (
                                    <ul className="term-avisos">
                                        {m.avisos.map((a, j) => <li key={j}>{a}</li>)}
                                    </ul>
                                )}

                                {renderOpciones(m.opciones)}

                                {DEBUG && m.sql && (
                                    <details className="term-sql-wrap">
                                        <summary>sql ejecutado</summary>
                                        <code className="term-sql">{m.sql}</code>
                                    </details>
                                )}
                            </div>
                        );
                    }

                    return (
                        <div className="term-a" key={`a-${i}`}>
                            {m.mensaje && <div className="term-respuesta">{m.mensaje}</div>}
                            {m.avisos && m.avisos.length > 0 && (
                                <ul className="term-avisos">
                                    {m.avisos.map((a, j) => <li key={j}>{a}</li>)}
                                </ul>
                            )}
                            {renderOpciones(m.opciones)}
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

                <div className="term-input-wrap">
                    <span className="term-prompt">{etiquetaModulo(modulo)} &gt;</span>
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
                </div>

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
