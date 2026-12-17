export class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = "ValidationError";
  }
}

const MAX_ROWS = 200;

const FORBIDDEN = [
  "insert", "update", "delete", "drop", "alter", "truncate", "create",
  "grant", "revoke", "copy", "call", "do", "execute", "vacuum", "analyze",
  "comment", "set", "reset", "listen", "notify", "prepare", "deallocate",
  "commit", "rollback", "begin", "savepoint", "lock", "reindex", "refresh",
  "cluster", "discard", "import", "security",
  "lo_import", "lo_export", "dblink", "current_setting"
];

/**
 * Replaces string literals, quoted identifiers and dollar-quoted blocks with
 * spaces, keeping the original length so indexes still line up.
 */
function maskLiterals(sql) {
  let out = "";
  let i = 0;
  while (i < sql.length) {
    const ch = sql[i];

    if (ch === "'" || ch === '"') {
      const quote = ch;
      out += " ";
      i++;
      while (i < sql.length) {
        if (sql[i] === quote) {
          if (sql[i + 1] === quote) {
            out += "  ";
            i += 2;
            continue;
          }
          out += " ";
          i++;
          break;
        }
        out += " ";
        i++;
      }
      continue;
    }

    if (ch === "$") {
      const m = /^\$[A-Za-z_0-9]*\$/.exec(sql.slice(i));
      if (m) {
        const tag = m[0];
        const end = sql.indexOf(tag, i + tag.length);
        const stop = end === -1 ? sql.length : end + tag.length;
        out += " ".repeat(stop - i);
        i = stop;
        continue;
      }
    }

    out += ch;
    i++;
  }
  return out;
}

export function validateSql(raw) {
  if (typeof raw !== "string") {
    throw new ValidationError("La consulta no es texto");
  }

  let sql = raw.trim();

  if (sql.startsWith("```")) {
    throw new ValidationError("La consulta no debe venir en bloque de código");
  }

  if (sql.endsWith(";")) {
    sql = sql.slice(0, -1).trim();
  }

  if (!sql) {
    throw new ValidationError("Consulta vacía");
  }

  if (sql.includes("--") || sql.includes("/*") || sql.includes("*/")) {
    throw new ValidationError("Comentarios no permitidos");
  }

  const masked = maskLiterals(sql);

  if (masked.includes(";")) {
    throw new ValidationError("Solo se permite una sentencia");
  }

  if (!/^\s*(select|with)\b/i.test(masked)) {
    throw new ValidationError("Solo se permite SELECT o WITH...SELECT");
  }

  if (/\binto\b/i.test(masked)) {
    throw new ValidationError("SELECT INTO no permitido");
  }

  const lower = masked.toLowerCase();

  for (const word of FORBIDDEN) {
    const re = new RegExp(`\\b${word}\\b`, "i");
    if (re.test(lower)) {
      throw new ValidationError(`Palabra prohibida: ${word}`);
    }
  }

  if (/\bpg_[a-z_]+/i.test(lower) || /\binformation_schema\b/i.test(lower)) {
    throw new ValidationError("Acceso a catálogo del sistema no permitido");
  }

  if (/\bfor\s+(update|share|no\s+key\s+update|key\s+share)\b/i.test(lower)) {
    throw new ValidationError("Bloqueos no permitidos");
  }

  if (/\bcopy\b|\bexecute\b/i.test(lower)) {
    throw new ValidationError("Operación no permitida");
  }

  let finalSql = sql;

  const limitMatch = /\blimit\s+(\d+|all)\b/i.exec(masked);
  if (limitMatch) {
    const n = limitMatch[1].toLowerCase() === "all" ? Infinity : Number(limitMatch[1]);
    if (!Number.isFinite(n) || n > MAX_ROWS) {
      finalSql = finalSql.replace(/\blimit\s+(\d+|all)\b/i, `LIMIT ${MAX_ROWS}`);
    }
  } else if (/\bfetch\s+(first|next)\b/i.test(masked)) {
    // FETCH FIRST cannot be combined with LIMIT; leave it but cap it.
    finalSql = finalSql.replace(
      /\bfetch\s+(first|next)\s+(\d+)\s+rows?\s+only\b/i,
      `FETCH FIRST ${MAX_ROWS} ROWS ONLY`
    );
  } else {
    finalSql = `${finalSql}\nLIMIT ${MAX_ROWS}`;
  }

  return finalSql;
}

export { MAX_ROWS };
