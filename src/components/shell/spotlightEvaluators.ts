/**
 * Zero-dependency, eval-free scientific math parser & unit converter for Spotlight.
 * Keeps the main desktop shell bundle tiny while supporting functions, powers,
 * constants, degrees, factorials, and common SI/imperial/data unit conversions.
 */

export interface UnitConversionResult {
  inputLabel: string;
  outputValue: string;
  outputUnit: string;
  summary: string;
  category: string;
}

const LENGTH_TO_M: Record<string, { factor: number; label: string }> = {
  mm: { factor: 0.001, label: 'mm' },
  cm: { factor: 0.01, label: 'cm' },
  m: { factor: 1, label: 'm' },
  km: { factor: 1000, label: 'km' },
  in: { factor: 0.0254, label: 'in' },
  inch: { factor: 0.0254, label: 'in' },
  ft: { factor: 0.3048, label: 'ft' },
  yd: { factor: 0.9144, label: 'yd' },
  mi: { factor: 1609.344, label: 'mi' },
};

const MASS_TO_G: Record<string, { factor: number; label: string }> = {
  mg: { factor: 0.001, label: 'mg' },
  g: { factor: 1, label: 'g' },
  kg: { factor: 1000, label: 'kg' },
  t: { factor: 1_000_000, label: 't' },
  oz: { factor: 28.349523125, label: 'oz' },
  lb: { factor: 453.59237, label: 'lb' },
  lbs: { factor: 453.59237, label: 'lb' },
};

const DATA_TO_BYTES: Record<string, { factor: number; label: string }> = {
  b: { factor: 1, label: 'B' },
  kb: { factor: 1024, label: 'KB' },
  mb: { factor: 1024 ** 2, label: 'MB' },
  gb: { factor: 1024 ** 3, label: 'GB' },
  tb: { factor: 1024 ** 4, label: 'TB' },
};

const TIME_TO_SEC: Record<string, { factor: number; label: string }> = {
  ms: { factor: 0.001, label: 'ms' },
  s: { factor: 1, label: 's' },
  sec: { factor: 1, label: 's' },
  min: { factor: 60, label: 'min' },
  h: { factor: 3600, label: 'h' },
  hr: { factor: 3600, label: 'h' },
  d: { factor: 86400, label: 'd' },
  day: { factor: 86400, label: 'd' },
};

const SPEED_TO_MPS: Record<string, { factor: number; label: string }> = {
  'm/s': { factor: 1, label: 'm/s' },
  mps: { factor: 1, label: 'm/s' },
  'km/h': { factor: 1000 / 3600, label: 'km/h' },
  kph: { factor: 1000 / 3600, label: 'km/h' },
  mph: { factor: 1609.344 / 3600, label: 'mph' },
  kn: { factor: 1852 / 3600, label: 'kn' },
};

const VOL_TO_ML: Record<string, { factor: number; label: string }> = {
  ml: { factor: 1, label: 'mL' },
  l: { factor: 1000, label: 'L' },
  gal: { factor: 3785.411784, label: 'gal' },
};

const LINEAR_TABLES: {
  category: string;
  table: Record<string, { factor: number; label: string }>;
}[] = [
  { category: '길이 변환', table: LENGTH_TO_M },
  { category: '무게 변환', table: MASS_TO_G },
  { category: '데이터 용량 변환', table: DATA_TO_BYTES },
  { category: '시간 변환', table: TIME_TO_SEC },
  { category: '속도 변환', table: SPEED_TO_MPS },
  { category: '부피 변환', table: VOL_TO_ML },
];

function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return 'NaN';
  if (Number.isInteger(n)) return n.toLocaleString('en-US', { useGrouping: false });
  if (Math.abs(n) >= 1e12 || (Math.abs(n) > 0 && Math.abs(n) < 1e-6)) {
    return n.toExponential(6);
  }
  return Number(n.toFixed(6)).toString();
}

export function tryConvertUnit(raw: string): UnitConversionResult | null {
  const m = raw
    .trim()
    .match(/^(-?\d+(?:\.\d+)?)\s*([a-zA-Z/]+)\s*(?:to|in|->|=>)\s*([a-zA-Z/]+)$/i);
  if (!m) return null;

  const val = Number(m[1]);
  if (!Number.isFinite(val)) return null;
  const from = m[2].toLowerCase();
  const to = m[3].toLowerCase();

  // Temperature special case
  const tempUnits = new Set(['c', 'f', 'k']);
  if (tempUnits.has(from) && tempUnits.has(to)) {
    let celsius = val;
    if (from === 'f') celsius = ((val - 32) * 5) / 9;
    else if (from === 'k') celsius = val - 273.15;

    let out = celsius;
    if (to === 'f') out = (celsius * 9) / 5 + 32;
    else if (to === 'k') out = celsius + 273.15;

    const unitLabel = (u: string) => (u === 'c' ? '°C' : u === 'f' ? '°F' : 'K');
    const outStr = formatNumber(out);
    return {
      inputLabel: `${val} ${unitLabel(from)}`,
      outputValue: outStr,
      outputUnit: unitLabel(to),
      summary: `${val} ${unitLabel(from)} = ${outStr} ${unitLabel(to)}`,
      category: '온도 변환',
    };
  }

  for (const { category, table } of LINEAR_TABLES) {
    const fDef = table[from];
    const tDef = table[to];
    if (fDef && tDef) {
      const converted = (val * fDef.factor) / tDef.factor;
      const outStr = formatNumber(converted);
      return {
        inputLabel: `${val} ${fDef.label}`,
        outputValue: outStr,
        outputUnit: tDef.label,
        summary: `${val} ${fDef.label} = ${outStr} ${tDef.label}`,
        category,
      };
    }
  }

  return null;
}

// --- Safe Recursive-Descent Scientific Math Parser ---

type Token =
  | { type: 'num'; value: number }
  | { type: 'id'; value: string }
  | { type: 'op'; value: string }
  | { type: 'paren'; value: '(' | ')' }
  | { type: 'comma' };

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
  tau: Math.PI * 2,
};

const FUNCTIONS: Record<string, (...args: number[]) => number> = {
  sin: (x) => Math.sin(x),
  cos: (x) => Math.cos(x),
  tan: (x) => Math.tan(x),
  asin: (x) => Math.asin(x),
  acos: (x) => Math.acos(x),
  atan: (x) => Math.atan(x),
  sqrt: (x) => Math.sqrt(x),
  cbrt: (x) => Math.cbrt(x),
  abs: (x) => Math.abs(x),
  log: (x) => Math.log10(x),
  log10: (x) => Math.log10(x),
  log2: (x) => Math.log2(x),
  ln: (x) => Math.log(x),
  exp: (x) => Math.exp(x),
  floor: (x) => Math.floor(x),
  ceil: (x) => Math.ceil(x),
  round: (x) => Math.round(x),
  pow: (a, b) => Math.pow(a, b),
  min: (...xs) => Math.min(...xs),
  max: (...xs) => Math.max(...xs),
};

function factorial(n: number): number {
  if (!Number.isInteger(n) || n < 0 || n > 170) return Number.NaN;
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

function tokenize(src: string): Token[] | null {
  const tokens: Token[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      let seenDot = false;
      while (i < src.length && /[0-9.]/.test(src[i])) {
        if (src[i] === '.') {
          if (seenDot) return null;
          seenDot = true;
        }
        numStr += src[i++];
      }
      if (i < src.length && (src[i] === 'e' || src[i] === 'E')) {
        const next = src[i + 1];
        if (next && /[0-9+-]/.test(next)) {
          numStr += src[i++];
          if (src[i] === '+' || src[i] === '-') numStr += src[i++];
          while (i < src.length && /[0-9]/.test(src[i])) numStr += src[i++];
        }
      }
      const val = Number(numStr);
      if (!Number.isFinite(val)) return null;
      tokens.push({ type: 'num', value: val });
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      let id = '';
      while (i < src.length && /[a-zA-Z0-9]/.test(src[i])) id += src[i++];
      tokens.push({ type: 'id', value: id.toLowerCase() });
      continue;
    }
    if ('+-*/%^!'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }
    if (ch === '(' || ch === ')') {
      tokens.push({ type: 'paren', value: ch });
      i++;
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'comma' });
      i++;
      continue;
    }
    return null;
  }
  return tokens;
}

export function tryEvaluateScientificMath(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const forced = trimmed.startsWith('=');
  const expr = (forced ? trimmed.slice(1) : trimmed)
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/\b(\d+(?:\.\d+)?)\s*deg\b/gi, '($1 * pi / 180)')
    .trim();

  if (!expr) return null;
  // Require at least one operator, factorial, or function call unless prefixed with '='
  const hasMathSignal =
    forced ||
    /[+\-*/%^!]/.test(expr) ||
    /\b(sin|cos|tan|asin|acos|atan|sqrt|cbrt|abs|log|log10|log2|ln|exp|pow|min|max)\s*\(/i.test(expr);
  if (!hasMathSignal) return null;

  const tokens = tokenize(expr);
  if (!tokens || tokens.length === 0) return null;

  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const parseExpr = (): number => {
    let left = parseTerm();
    while (peek()?.type === 'op' && (peek() as { value: string }).value.match(/^[+-]$/)) {
      const op = (consume() as { value: string }).value;
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const parseTerm = (): number => {
    let left = parsePower();
    while (peek()?.type === 'op' && (peek() as { value: string }).value.match(/^[*/%]$/)) {
      const op = (consume() as { value: string }).value;
      const right = parsePower();
      if (op === '*') left *= right;
      else if (op === '/') left /= right;
      else left %= right;
    }
    return left;
  };

  const parsePower = (): number => {
    const base = parseUnary();
    if (peek()?.type === 'op' && (peek() as { value: string }).value === '^') {
      consume();
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
  };

  const parseUnary = (): number => {
    if (peek()?.type === 'op' && (peek() as { value: string }).value === '+') {
      consume();
      return parseUnary();
    }
    if (peek()?.type === 'op' && (peek() as { value: string }).value === '-') {
      consume();
      return -parseUnary();
    }
    return parsePostfix();
  };

  const parsePostfix = (): number => {
    let val = parsePrimary();
    while (peek()?.type === 'op' && (peek() as { value: string }).value === '!') {
      consume();
      val = factorial(val);
    }
    return val;
  };

  const parsePrimary = (): number => {
    const t = peek();
    if (!t) return Number.NaN;
    if (t.type === 'num') {
      consume();
      return t.value;
    }
    if (t.type === 'paren' && t.value === '(') {
      consume();
      const val = parseExpr();
      const close = consume();
      if (!close || close.type !== 'paren' || close.value !== ')') return Number.NaN;
      return val;
    }
    if (t.type === 'id') {
      consume();
      const name = t.value;
      if (peek()?.type === 'paren' && (peek() as { value: string }).value === '(') {
        const fn = FUNCTIONS[name];
        if (!fn) return Number.NaN;
        consume(); // '('
        const args: number[] = [];
        if (!(peek()?.type === 'paren' && (peek() as { value: string }).value === ')')) {
          args.push(parseExpr());
          while (peek()?.type === 'comma') {
            consume();
            args.push(parseExpr());
          }
        }
        const close = consume();
        if (!close || close.type !== 'paren' || close.value !== ')') return Number.NaN;
        if (args.length === 0) return Number.NaN;
        return fn(...args);
      }
      if (name in CONSTANTS) return CONSTANTS[name];
      return Number.NaN;
    }
    return Number.NaN;
  };

  const val = parseExpr();
  if (pos !== tokens.length || !Number.isFinite(val)) return null;
  return formatNumber(val);
}
