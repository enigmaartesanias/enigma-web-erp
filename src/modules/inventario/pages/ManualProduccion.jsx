import React from 'react';
import { Link } from 'react-router-dom';
import { FaArrowLeft, FaDownload } from 'react-icons/fa';
import manualRaw from '../../../../docs/MANUAL_PEDIDOS_PRODUCCION.md?raw';

const renderInline = (text) => {
    const parts = String(text || '').split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return parts.map((part, i) => {
        if (part.startsWith('**') && part.endsWith('**')) {
            return <strong key={i} className="font-bold text-gray-900">{part.slice(2, -2)}</strong>;
        }
        if (part.startsWith('`') && part.endsWith('`')) {
            return (
                <code key={i} className="px-1 py-0.5 rounded bg-gray-100 text-amber-800 font-mono" style={{ fontSize: '0.9em' }}>
                    {part.slice(1, -1)}
                </code>
            );
        }
        return part;
    });
};

const splitTableRow = (line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());

const parseMarkdown = (markdown) => {
    const lines = markdown.replace(/\r\n/g, '\n').split('\n');
    const nodes = [];
    let i = 0;
    let key = 0;

    while (i < lines.length) {
        const line = lines[i];

        if (line.trim() === '') { i++; continue; }

        // Bloque de código
        if (line.trim().startsWith('```')) {
            const codeLines = [];
            i++;
            while (i < lines.length && !lines[i].trim().startsWith('```')) {
                codeLines.push(lines[i]);
                i++;
            }
            i++;
            nodes.push(
                <pre key={key++} className="bg-gray-900 text-gray-100 rounded-xl p-3 overflow-x-auto leading-relaxed my-3" style={{ fontSize: '12px' }}>
                    <code>{codeLines.join('\n')}</code>
                </pre>
            );
            continue;
        }

        // Separador
        if (/^---+$/.test(line.trim())) {
            nodes.push(<hr key={key++} className="my-5 border-gray-200" />);
            i++;
            continue;
        }

        // Títulos
        const headingMatch = line.match(/^(#{1,3})\s+(.*)$/);
        if (headingMatch) {
            const level = headingMatch[1].length;
            const text = renderInline(headingMatch[2]);
            if (level === 1) {
                nodes.push(<h1 key={key++} className="text-xl sm:text-2xl font-extrabold text-gray-900 mb-2 leading-tight">{text}</h1>);
            } else if (level === 2) {
                nodes.push(<h2 key={key++} className="text-base sm:text-lg font-bold text-gray-900 mt-6 mb-2 pb-1 border-b border-gray-200">{text}</h2>);
            } else {
                nodes.push(<h3 key={key++} className="text-sm font-bold text-gray-800 mt-4 mb-1.5">{text}</h3>);
            }
            i++;
            continue;
        }

        // Tabla
        if (line.trim().startsWith('|')) {
            const tableLines = [];
            while (i < lines.length && lines[i].trim().startsWith('|')) {
                tableLines.push(lines[i]);
                i++;
            }
            const rows = tableLines.filter(l => !/^\|[\s:-]+\|$/.test(l.trim().replace(/\s/g, '')) && !/^\|[\s|:-]+\|?$/.test(l.trim()));
            const header = splitTableRow(rows[0] || '');
            const body = rows.slice(1).map(splitTableRow);
            nodes.push(
                <div key={key++} className="overflow-x-auto my-3">
                    <table className="w-full border-collapse" style={{ fontSize: '12px' }}>
                        <thead>
                            <tr className="bg-gray-50 text-gray-600 uppercase text-left">
                                {header.map((cell, idx) => (
                                    <th key={idx} className="px-2 py-2 font-bold border border-gray-200">{renderInline(cell)}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {body.map((cells, rIdx) => (
                                <tr key={rIdx} className="even:bg-gray-50/60">
                                    {cells.map((cell, cIdx) => (
                                        <td key={cIdx} className="px-2 py-2 border border-gray-200 text-gray-700 align-top">{renderInline(cell)}</td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            );
            continue;
        }

        // Lista con viñetas
        if (/^\s*-\s+/.test(line)) {
            const items = [];
            while (i < lines.length && /^\s*-\s+/.test(lines[i])) {
                items.push(lines[i].replace(/^\s*-\s+/, ''));
                i++;
            }
            nodes.push(
                <ul key={key++} className="list-disc pl-5 space-y-1 my-2 text-gray-700" style={{ fontSize: '13px' }}>
                    {items.map((item, idx) => <li key={idx}>{renderInline(item)}</li>)}
                </ul>
            );
            continue;
        }

        // Lista numerada
        if (/^\s*\d+\.\s+/.test(line)) {
            const items = [];
            while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
                items.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
                i++;
            }
            nodes.push(
                <ol key={key++} className="list-decimal pl-5 space-y-1 my-2 text-gray-700" style={{ fontSize: '13px' }}>
                    {items.map((item, idx) => <li key={idx}>{renderInline(item)}</li>)}
                </ol>
            );
            continue;
        }

        // Párrafo
        const paragraph = [line];
        i++;
        while (
            i < lines.length &&
            lines[i].trim() !== '' &&
            !lines[i].trim().startsWith('```') &&
            !/^#{1,3}\s+/.test(lines[i]) &&
            !/^---+$/.test(lines[i].trim()) &&
            !lines[i].trim().startsWith('|') &&
            !/^\s*-\s+/.test(lines[i]) &&
            !/^\s*\d+\.\s+/.test(lines[i])
        ) {
            paragraph.push(lines[i]);
            i++;
        }
        nodes.push(
            <p key={key++} className="text-gray-700 leading-relaxed my-2" style={{ fontSize: '13px' }}>
                {renderInline(paragraph.join(' '))}
            </p>
        );
    }

    return nodes;
};

const ManualProduccion = () => {
    const content = parseMarkdown(manualRaw);

    return (
        <div className="min-h-screen bg-gray-50 pb-12">
            <div className="sticky top-0 z-10 bg-white/95 backdrop-blur border-b border-gray-200">
                <div className="max-w-3xl mx-auto px-4 py-2.5 flex items-center justify-between gap-2">
                    <Link
                        to="/produccion"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-600 hover:text-gray-900 px-2.5 py-1.5 rounded-lg bg-gray-100"
                    >
                        <FaArrowLeft size={11} />
                        <span>Producción</span>
                    </Link>
                    <a
                        href="/manual-pedidos-produccion.md"
                        target="_blank"
                        rel="noopener noreferrer"
                        download
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-900 px-2.5 py-1.5 rounded-lg bg-blue-50 border border-blue-100"
                    >
                        <FaDownload size={11} />
                        <span>Descargar .md</span>
                    </a>
                </div>
            </div>

            <article className="max-w-3xl mx-auto px-4 sm:px-6 pt-5">
                <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-4 sm:p-6">
                    {content}
                </div>
                <div className="text-center mt-4">
                    <Link to="/inventario-home" className="text-xs font-medium text-gray-500 hover:text-gray-800">
                        Volver a Enigma ERP
                    </Link>
                </div>
            </article>
        </div>
    );
};

export default ManualProduccion;
