// Utilidades de texto para el motor de reglas (sin IA, sin dependencias).

export function normalizar(texto) {
  return String(texto == null ? "" : texto)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function tokenizar(texto) {
  const norm = normalizar(texto);
  return norm ? norm.split(" ").filter(Boolean) : [];
}

export function leerSlash(textoCrudo) {
  const raw = String(textoCrudo == null ? "" : textoCrudo).trim();
  if (!raw.startsWith("/")) return null;
  const m = /^\/([a-zA-Z0-9_]+)?(?:\s+([\s\S]*))?$/.exec(raw);
  if (!m) return null;
  return {
    comando: normalizar(m[1] || ""),
    resto: (m[2] || "").trim(),
  };
}

// Distancia de edicion con transposicion de letras vecinas (Damerau OSA).
export function distancia(a, b) {
  const s = String(a || "");
  const t = String(b || "");
  const n = s.length;
  const m = t.length;
  if (n === 0) return m;
  if (m === 0) return n;

  const d = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = 0; i <= n; i++) d[i][0] = i;
  for (let j = 0; j <= m; j++) d[0][j] = j;

  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const costo = s[i - 1] === t[j - 1] ? 0 : 1;
      d[i][j] = Math.min(
        d[i - 1][j] + 1,
        d[i][j - 1] + 1,
        d[i - 1][j - 1] + costo
      );
      if (
        i > 1 && j > 1 &&
        s[i - 1] === t[j - 2] &&
        s[i - 2] === t[j - 1]
      ) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[n][m];
}

// Devuelve la palabra conocida mas cercana a un error leve, o null.
export function corregirToken(token, candidatos) {
  const t = normalizar(token);
  if (!t || t.length < 4) return null;
  const max = t.length >= 8 ? 2 : 1;
  let mejor = null;
  let mejorDist = max + 1;
  for (const cand of candidatos || []) {
    if (!cand || Math.abs(cand.length - t.length) > max) continue;
    if (cand[0] !== t[0] && t.length <= 6) continue;
    const dist = distancia(t, cand);
    if (dist < mejorDist || (dist === mejorDist && mejor && cand.length > mejor.length)) {
      mejorDist = dist;
      mejor = cand;
    }
  }
  return mejorDist <= max ? mejor : null;
}

// Singular/plural sencillo en espanol para palabras nuevas del vocabulario.
export function variantesEspanol(palabra) {
  const p = normalizar(palabra);
  if (!p || p.includes(" ") || p.length < 4) return [];
  const out = new Set();
  if (/[aeiou]$/.test(p)) out.add(`${p}s`);
  if (/s$/.test(p)) {
    out.add(p.slice(0, -1));
    if (/es$/.test(p) && p.length > 4) out.add(p.slice(0, -2));
  } else if (/[rlndzj]$/.test(p)) {
    out.add(`${p}es`);
  }
  out.delete(p);
  return [...out];
}

export function etiquetaModulo(modulo) {
  if (modulo === "pedidos") return "pedidos";
  if (modulo === "clientes") return "clientes";
  if (modulo === "produccion") return "producción";
  return "inicio";
}
