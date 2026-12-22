import { History, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { create, all, type MathJsInstance } from 'mathjs';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const math: MathJsInstance = create(all, {
  number: 'number',
  precision: 14,
});

type CalcMode = 'scientific' | 'calculus' | 'matrix' | 'units';
type AngleUnit = 'RAD' | 'DEG';

interface HistoryEntry {
  id: string;
  expr: string;
  result: string;
}

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

function formatMathValue(val: unknown): string {
  if (val === undefined || val === null) return '0';
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return String(val);
    if (Math.abs(val) < 1e-13) return '0';
    return math.format(val, { precision: 12 });
  }
  if (typeof val === 'boolean') return val ? 'true' : 'false';
  try {
    return math.format(val as math.MathType, { precision: 10 });
  } catch {
    return String(val);
  }
}

function createEvalScope(angleUnit: AngleUnit, ansValue: unknown) {
  const isDeg = angleUnit === 'DEG';
  return {
    Ans: ansValue ?? 0,
    ans: ansValue ?? 0,
    ln: (x: unknown) => math.log(x as number),
    log10: (x: unknown) => math.log10(x as number),
    log2: (x: unknown) => math.log2(x as number),
    nCr: (n: number, r: number) => math.combinations(n, r),
    nPr: (n: number, r: number) => math.permutations(n, r),
    sin: (x: unknown) =>
      isDeg && typeof x === 'number' ? Math.sin(x * DEG_TO_RAD) : math.sin(x as number),
    cos: (x: unknown) =>
      isDeg && typeof x === 'number' ? Math.cos(x * DEG_TO_RAD) : math.cos(x as number),
    tan: (x: unknown) =>
      isDeg && typeof x === 'number' ? Math.tan(x * DEG_TO_RAD) : math.tan(x as number),
    asin: (x: unknown) =>
      isDeg && typeof x === 'number' ? Math.asin(x) * RAD_TO_DEG : math.asin(x as number),
    acos: (x: unknown) =>
      isDeg && typeof x === 'number' ? Math.acos(x) * RAD_TO_DEG : math.acos(x as number),
    atan: (x: unknown) =>
      isDeg && typeof x === 'number' ? Math.atan(x) * RAD_TO_DEG : math.atan(x as number),
  };
}

function normalizeExpression(raw: string): string {
  return raw
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/π/g, 'pi')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3');
}

/* ==========================================================================
   Unit Conversion Catalog
   ========================================================================== */
const UNIT_CATEGORIES: Record<string, { label: string; units: { code: string; name: string }[] }> = {
  length: {
    label: '길이',
    units: [
      { code: 'm', name: '미터 (m)' },
      { code: 'km', name: '킬로미터 (km)' },
      { code: 'cm', name: '센티미터 (cm)' },
      { code: 'mm', name: '밀리미터 (mm)' },
      { code: 'um', name: '마이크로미터 (µm)' },
      { code: 'nm', name: '나노미터 (nm)' },
      { code: 'in', name: '인치 (in)' },
      { code: 'ft', name: '피트 (ft)' },
      { code: 'mi', name: '마일 (mi)' },
    ],
  },
  mass: {
    label: '질량',
    units: [
      { code: 'kg', name: '킬로그램 (kg)' },
      { code: 'g', name: '그램 (g)' },
      { code: 'mg', name: '밀리그램 (mg)' },
      { code: 'tonne', name: '톤 (t)' },
      { code: 'lb', name: '파운드 (lb)' },
      { code: 'oz', name: '온스 (oz)' },
    ],
  },
  temp: {
    label: '온도',
    units: [
      { code: 'degC', name: '섭씨 (°C)' },
      { code: 'degF', name: '화씨 (°F)' },
      { code: 'K', name: '켈빈 (K)' },
    ],
  },
  energy: {
    label: '에너지',
    units: [
      { code: 'J', name: '줄 (J)' },
      { code: 'kJ', name: '킬로줄 (kJ)' },
      { code: 'Wh', name: '와트시 (Wh)' },
      { code: 'kWh', name: '킬로와트시 (kWh)' },
      { code: 'eV', name: '전자볼트 (eV)' },
    ],
  },
  pressure: {
    label: '압력',
    units: [
      { code: 'Pa', name: '파스칼 (Pa)' },
      { code: 'kPa', name: '킬로파스칼 (kPa)' },
      { code: 'bar', name: '바 (bar)' },
      { code: 'atm', name: '기압 (atm)' },
      { code: 'psi', name: 'PSI (psi)' },
    ],
  },
  speed: {
    label: '속도',
    units: [
      { code: 'm/s', name: 'm/s' },
      { code: 'km/h', name: 'km/h' },
      { code: 'mi/h', name: 'mph' },
    ],
  },
  angle: {
    label: '각도',
    units: [
      { code: 'deg', name: '도 (deg)' },
      { code: 'rad', name: '라디안 (rad)' },
      { code: 'grad', name: '그라디안 (grad)' },
    ],
  },
};

/* ==========================================================================
   Main University-Grade Scientific Calculator
   ========================================================================== */
export function CalculatorApp() {
  const [mode, setMode] = useState<CalcMode>('scientific');
  const [angleUnit, setAngleUnit] = useState<AngleUnit>('RAD');
  const [secondFn, setSecondFn] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  // Scientific state
  const [expr, setExpr] = useState('');
  const [display, setDisplay] = useState('0');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [ansVal, setAnsVal] = useState<unknown>(0);
  const [memoryVal, setMemoryVal] = useState<number>(0);
  const [hasMemory, setHasMemory] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [justEvaluated, setJustEvaluated] = useState(false);

  // Calculus & Graph state
  const [fxExpr, setFxExpr] = useState('x^3 - 3*x');
  const [x0Input, setX0Input] = useState('1.5');
  const [intAInput, setIntAInput] = useState('-2');
  const [intBInput, setIntBInput] = useState('2');
  const [showDerivativeCurve, setShowDerivativeCurve] = useState(true);
  const [shadeIntegral, setShadeIntegral] = useState(true);
  const [graphRange, setGraphRange] = useState(5);
  const [hoverPoint, setHoverPoint] = useState<{ x: number; y: number } | null>(null);
  const graphCanvasRef = useRef<HTMLCanvasElement>(null);

  // Matrix state
  const [matSize, setMatSize] = useState<2 | 3 | 4>(3);
  const [matA, setMatA] = useState<string[][]>([
    ['2', '1', '0'],
    ['1', '3', '1'],
    ['0', '1', '2'],
  ]);
  const [matB, setMatB] = useState<string[][]>([
    ['1', '0', '2'],
    ['0', '1', '1'],
    ['2', '1', '0'],
  ]);
  const [matResult, setMatResult] = useState<{ title: string; body: string } | null>(null);

  // Unit & Base state
  const [unitCat, setUnitCat] = useState<string>('length');
  const [unitVal, setUnitVal] = useState('1');
  const [unitFrom, setUnitFrom] = useState('km');
  const [unitTo, setUnitTo] = useState('m');
  const [baseDec, setBaseDec] = useState('255');

  /* ------------------ Scientific Evaluation ------------------ */
  const evaluateExpression = useCallback(
    (source?: string) => {
      const target = (source ?? expr).trim();
      if (!target) return;
      try {
        const normalized = normalizeExpression(target);
        const scope = createEvalScope(angleUnit, ansVal);
        const rawResult = math.evaluate(normalized, scope);
        const formatted = formatMathValue(rawResult);
        setDisplay(formatted);
        setAnsVal(rawResult);
        setErrorMsg(null);
        setJustEvaluated(true);
        setHistory((prev) => [
          { id: `h-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, expr: target, result: formatted },
          ...prev.slice(0, 39),
        ]);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : '수식 오류');
      }
    },
    [angleUnit, ansVal, expr]
  );

  const appendToken = useCallback(
    (token: string, isOperator = false) => {
      setErrorMsg(null);
      if (justEvaluated) {
        if (isOperator) {
          setExpr(`Ans${token}`);
        } else {
          setExpr(token);
        }
        setJustEvaluated(false);
        return;
      }
      setExpr((prev) => prev + token);
    },
    [justEvaluated]
  );

  const applyUnaryImmediate = useCallback(
    (wrapper: (current: string) => string) => {
      const target = expr.trim() || display;
      const nextExpr = wrapper(target);
      setExpr(nextExpr);
      evaluateExpression(nextExpr);
    },
    [display, evaluateExpression, expr]
  );

  const handleMemory = (op: 'mc' | 'm+' | 'm-' | 'mr') => {
    const currentNum = Number(display);
    if (op === 'mc') {
      setMemoryVal(0);
      setHasMemory(false);
    } else if (op === 'mr') {
      appendToken(String(memoryVal));
    } else if (!Number.isNaN(currentNum)) {
      const next = op === 'm+' ? memoryVal + currentNum : memoryVal - currentNum;
      setMemoryVal(next);
      setHasMemory(true);
    }
  };

  /* ------------------ Calculus & Graph Computations ------------------ */
  const calculusResults = useMemo(() => {
    const clean = normalizeExpression(fxExpr.trim());
    if (!clean) return { error: '함수를 입력하세요.' };
    try {
      const compiledF = math.compile(clean);
      const evalF = (x: number) => {
        const v = compiledF.evaluate({ x });
        return typeof v === 'number' && Number.isFinite(v) ? v : NaN;
      };

      // Symbolic derivative
      let derivativeStr = '';
      let compiledDf: math.EvalFunction | null = null;
      try {
        const dNode = math.derivative(clean, 'x');
        const simplified = math.simplify(dNode);
        derivativeStr = simplified.toString();
        compiledDf = simplified.compile();
      } catch {
        derivativeStr = '해석적 미분 불가 (수치 미분 사용)';
      }

      const evalDf = (x: number) => {
        if (compiledDf) {
          const v = compiledDf.evaluate({ x });
          if (typeof v === 'number' && Number.isFinite(v)) return v;
        }
        const h = 1e-6;
        return (evalF(x + h) - evalF(x - h)) / (2 * h);
      };

      const x0 = Number(x0Input);
      const fx0 = Number.isFinite(x0) ? evalF(x0) : NaN;
      const dfx0 = Number.isFinite(x0) ? evalDf(x0) : NaN;

      // Composite Simpson's rule for definite integral [a, b]
      const a = Number(intAInput);
      const b = Number(intBInput);
      let integralVal = NaN;
      if (Number.isFinite(a) && Number.isFinite(b) && a !== b) {
        const N = 1000;
        const h = (b - a) / N;
        let sum = evalF(a) + evalF(b);
        for (let i = 1; i < N; i++) {
          const xi = a + i * h;
          const yi = evalF(xi);
          if (!Number.isFinite(yi)) {
            sum = NaN;
            break;
          }
          sum += (i % 2 === 0 ? 2 : 4) * yi;
        }
        integralVal = (sum * h) / 3;
      } else if (Number.isFinite(a) && a === b) {
        integralVal = 0;
      }

      // Root finder in [min(a,b), max(a,b)] via sign-change + bisection
      const roots: number[] = [];
      if (Number.isFinite(a) && Number.isFinite(b) && a !== b) {
        const lo = Math.min(a, b);
        const hi = Math.max(a, b);
        const samples = 400;
        const step = (hi - lo) / samples;
        let prevX = lo;
        let prevY = evalF(prevX);
        for (let i = 1; i <= samples; i++) {
          const curX = lo + i * step;
          const curY = evalF(curX);
          if (Number.isFinite(prevY) && Number.isFinite(curY)) {
            if (Math.abs(prevY) < 1e-9) {
              roots.push(prevX);
            } else if (prevY * curY < 0) {
              let l = prevX;
              let r = curX;
              let fl = prevY;
              for (let iter = 0; iter < 50; iter++) {
                const mid = (l + r) / 2;
                const fm = evalF(mid);
                if (!Number.isFinite(fm)) break;
                if (fl * fm <= 0) {
                  r = mid;
                } else {
                  l = mid;
                  fl = fm;
                }
              }
              roots.push((l + r) / 2);
            }
          }
          prevX = curX;
          prevY = curY;
        }
      }

      // Deduplicate nearby roots
      const uniqueRoots: number[] = [];
      for (const r of roots) {
        if (!uniqueRoots.some((u) => Math.abs(u - r) < 1e-4)) {
          uniqueRoots.push(Math.abs(r) < 1e-9 ? 0 : r);
        }
      }

      return {
        error: null,
        evalF,
        evalDf,
        derivativeStr,
        fx0,
        dfx0,
        integralVal,
        roots: uniqueRoots.slice(0, 8),
      };
    } catch (err) {
      return { error: err instanceof Error ? err.message : '함수 파싱 오류' };
    }
  }, [fxExpr, intAInput, intBInput, x0Input]);

  // Draw 2D function graph
  useEffect(() => {
    if (mode !== 'calculus') return;
    const canvas = graphCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(240, rect.width);
    const h = Math.max(180, rect.height);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const isDark = document.querySelector('.os-root')?.getAttribute('data-theme') !== 'light';
    ctx.fillStyle = isDark ? '#18181a' : '#fafafa';
    ctx.fillRect(0, 0, w, h);

    const xMin = -graphRange;
    const xMax = graphRange;
    const aspect = h / w;
    const yMax = graphRange * aspect;
    const yMin = -yMax;

    const toPxX = (x: number) => ((x - xMin) / (xMax - xMin)) * w;
    const toPxY = (y: number) => ((yMax - y) / (yMax - yMin)) * h;

    // Grid lines
    const gridStep = graphRange <= 3 ? 0.5 : graphRange <= 8 ? 1 : graphRange <= 20 ? 2 : 5;
    ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.07)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let gx = Math.ceil(xMin / gridStep) * gridStep; gx <= xMax; gx += gridStep) {
      const px = toPxX(gx);
      ctx.moveTo(px, 0);
      ctx.lineTo(px, h);
    }
    for (let gy = Math.ceil(yMin / gridStep) * gridStep; gy <= yMax; gy += gridStep) {
      const py = toPxY(gy);
      ctx.moveTo(0, py);
      ctx.lineTo(w, py);
    }
    ctx.stroke();

    // Axes
    ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.32)' : 'rgba(0,0,0,0.34)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(0, toPxY(0));
    ctx.lineTo(w, toPxY(0));
    ctx.moveTo(toPxX(0), 0);
    ctx.lineTo(toPxX(0), h);
    ctx.stroke();

    // Axis numbers
    ctx.fillStyle = isDark ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.5)';
    ctx.font = '10px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    for (let gx = Math.ceil(xMin / gridStep) * gridStep; gx <= xMax; gx += gridStep) {
      if (Math.abs(gx) < 1e-6) continue;
      ctx.fillText(String(Number(gx.toFixed(1))), toPxX(gx), toPxY(0) + 12);
    }

    if ('evalF' in calculusResults && calculusResults.evalF) {
      const { evalF, evalDf, roots } = calculusResults;

      // Shaded definite integral [a, b]
      const a = Number(intAInput);
      const b = Number(intBInput);
      if (shadeIntegral && Number.isFinite(a) && Number.isFinite(b) && a !== b) {
        const lo = Math.max(xMin, Math.min(a, b));
        const hi = Math.min(xMax, Math.max(a, b));
        if (hi > lo) {
          ctx.fillStyle = isDark ? 'rgba(10, 132, 255, 0.22)' : 'rgba(0, 122, 255, 0.16)';
          ctx.beginPath();
          ctx.moveTo(toPxX(lo), toPxY(0));
          const steps = 160;
          for (let i = 0; i <= steps; i++) {
            const x = lo + ((hi - lo) * i) / steps;
            const y = evalF(x);
            if (Number.isFinite(y)) {
              ctx.lineTo(toPxX(x), Math.max(-50, Math.min(h + 50, toPxY(y))));
            }
          }
          ctx.lineTo(toPxX(hi), toPxY(0));
          ctx.closePath();
          ctx.fill();
        }
      }

      // Plot f'(x)
      if (showDerivativeCurve && evalDf) {
        ctx.strokeStyle = '#ff9f0a';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        let penDown = false;
        for (let px = 0; px <= w; px += 1.5) {
          const x = xMin + (px / w) * (xMax - xMin);
          const y = evalDf(x);
          const py = toPxY(y);
          if (Number.isFinite(y) && py > -h && py < h * 2) {
            if (!penDown) {
              ctx.moveTo(px, py);
              penDown = true;
            } else {
              ctx.lineTo(px, py);
            }
          } else {
            penDown = false;
          }
        }
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Plot f(x)
      ctx.strokeStyle = '#0a84ff';
      ctx.lineWidth = 2.25;
      ctx.beginPath();
      let penDown = false;
      for (let px = 0; px <= w; px += 1) {
        const x = xMin + (px / w) * (xMax - xMin);
        const y = evalF(x);
        const py = toPxY(y);
        if (Number.isFinite(y) && py > -h && py < h * 2) {
          if (!penDown) {
            ctx.moveTo(px, py);
            penDown = true;
          } else {
            ctx.lineTo(px, py);
          }
        } else {
          penDown = false;
        }
      }
      ctx.stroke();

      // Plot real roots
      if (roots) {
        ctx.fillStyle = '#30d158';
        for (const r of roots) {
          if (r >= xMin && r <= xMax) {
            ctx.beginPath();
            ctx.arc(toPxX(r), toPxY(0), 4, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Hover crosshair
      if (hoverPoint) {
        const px = toPxX(hoverPoint.x);
        const py = toPxY(hoverPoint.y);
        if (Number.isFinite(py) && py >= 0 && py <= h) {
          ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.28)' : 'rgba(0,0,0,0.28)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(px, 0);
          ctx.lineTo(px, h);
          ctx.stroke();

          ctx.fillStyle = '#0a84ff';
          ctx.beginPath();
          ctx.arc(px, py, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }, [calculusResults, graphRange, hoverPoint, intAInput, intBInput, mode, shadeIntegral, showDerivativeCurve]);

  const handleGraphMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = graphCanvasRef.current;
    if (!canvas || !('evalF' in calculusResults) || !calculusResults.evalF) return;
    const rect = canvas.getBoundingClientRect();
    const rx = (e.clientX - rect.left) / rect.width;
    const x = -graphRange + rx * (graphRange * 2);
    const y = calculusResults.evalF(x);
    if (Number.isFinite(y)) {
      setHoverPoint({ x, y });
    }
  };

  /* ------------------ Matrix Operations ------------------ */
  const resizeMatrix = (nextSize: 2 | 3 | 4) => {
    setMatSize(nextSize);
    const makeGrid = (prev: string[][], identityBias: boolean) =>
      Array.from({ length: nextSize }, (_, r) =>
        Array.from({ length: nextSize }, (_, c) =>
          prev[r]?.[c] !== undefined ? prev[r][c] : identityBias && r === c ? '1' : '0'
        )
      );
    setMatA((prev) => makeGrid(prev, true));
    setMatB((prev) => makeGrid(prev, false));
    setMatResult(null);
  };

  const parseMat = (grid: string[][]): number[][] =>
    grid.slice(0, matSize).map((row) =>
      row.slice(0, matSize).map((cell) => {
        const v = Number(cell);
        return Number.isFinite(v) ? v : 0;
      })
    );

  const formatMatrixOutput = (val: unknown): string => {
    if (Array.isArray(val)) {
      return val
        .map((row) =>
          Array.isArray(row)
            ? '[ ' + row.map((n) => formatMathValue(n).padStart(8)).join('  ') + ' ]'
            : formatMathValue(row)
        )
        .join('\n');
    }
    return formatMathValue(val);
  };

  const runMatrixOp = (op: 'add' | 'sub' | 'mul' | 'det' | 'inv' | 'trans' | 'trace' | 'eigs') => {
    try {
      const A = parseMat(matA);
      const B = parseMat(matB);
      if (op === 'add') {
        setMatResult({ title: 'A + B', body: formatMatrixOutput(math.add(A, B)) });
      } else if (op === 'sub') {
        setMatResult({ title: 'A − B', body: formatMatrixOutput(math.subtract(A, B)) });
      } else if (op === 'mul') {
        setMatResult({ title: 'A × B', body: formatMatrixOutput(math.multiply(A, B)) });
      } else if (op === 'det') {
        setMatResult({ title: 'det(A)', body: formatMathValue(math.det(A)) });
      } else if (op === 'inv') {
        setMatResult({ title: 'A⁻¹ (역행렬)', body: formatMatrixOutput(math.inv(A)) });
      } else if (op === 'trans') {
        setMatResult({ title: 'Aᵀ (전치행렬)', body: formatMatrixOutput(math.transpose(A)) });
      } else if (op === 'trace') {
        setMatResult({ title: 'trace(A)', body: formatMathValue(math.trace(A)) });
      } else if (op === 'eigs') {
        const res = math.eigs(A);
        const vals = Array.isArray(res.values)
          ? res.values
          : (res.values as math.Matrix).toArray();
        setMatResult({
          title: '고유값 λ (Eigenvalues of A)',
          body: (vals as unknown[]).map((v, idx) => `λ${idx + 1} = ${formatMathValue(v)}`).join('\n'),
        });
      }
    } catch (err) {
      setMatResult({
        title: '행렬 연산 오류',
        body: err instanceof Error ? err.message : '계산할 수 없습니다 (특이행렬 등).',
      });
    }
  };

  /* ------------------ Unit & Base Conversion ------------------ */
  const unitConverted = useMemo(() => {
    const n = Number(unitVal);
    if (!Number.isFinite(n)) return '—';
    try {
      const converted = math.unit(n, unitFrom).toNumber(unitTo);
      return formatMathValue(converted);
    } catch {
      return '변환 불가';
    }
  }, [unitFrom, unitTo, unitVal]);

  const baseValues = useMemo(() => {
    try {
      const cleaned = baseDec.trim();
      if (!cleaned) return { dec: '0', hex: '0', bin: '0', oct: '0' };
      const big = BigInt(cleaned);
      const isNeg = big < 0n;
      const absBig = isNeg ? -big : big;
      const sign = isNeg ? '-' : '';
      return {
        dec: big.toString(10),
        hex: `${sign}0x${absBig.toString(16).toUpperCase()}`,
        bin: `${sign}0b${absBig.toString(2)}`,
        oct: `${sign}0o${absBig.toString(8)}`,
      };
    } catch {
      return { dec: '오류', hex: '—', bin: '—', oct: '—' };
    }
  }, [baseDec]);

  /* ------------------ Render ------------------ */
  return (
    <div className="sci-calc-shell">
      {/* Top macOS Sonoma Segmented Bar */}
      <div className="sci-calc-topbar">
        <div className="sci-calc-segmented" role="tablist">
          {(
            [
              ['scientific', '공학용'],
              ['calculus', '미적분 · 그래프'],
              ['matrix', '행렬'],
              ['units', '단위 · 진법'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={mode === id}
              className={`sci-seg-btn ${mode === id ? 'is-active' : ''}`}
              onClick={() => setMode(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="sci-calc-top-actions">
          {mode === 'scientific' && (
            <>
              <button
                type="button"
                className={`sci-pill-btn ${angleUnit === 'DEG' ? 'is-accent' : ''}`}
                onClick={() => setAngleUnit((u) => (u === 'RAD' ? 'DEG' : 'RAD'))}
                title="각도 단위 전환 (RAD / DEG)"
              >
                {angleUnit}
              </button>
              <button
                type="button"
                className={`sci-pill-btn ${showHistory ? 'is-accent' : ''}`}
                onClick={() => setShowHistory((v) => !v)}
                title="계산 기록"
              >
                <History size={13} />
                <span>기록</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* ================================================================
          MODE 1: UNIVERSITY SCIENTIFIC CALCULATOR (macOS 10×5 Keypad)
         ================================================================ */}
      {mode === 'scientific' && (
        <div className="sci-calc-main">
          <div className="sci-calc-left">
            {/* Formula Input + Big Numeric Display */}
            <div className="sci-display-panel">
              <div className="sci-formula-row">
                <input
                  id="sci-formula-input"
                  className="sci-formula-input"
                  value={expr}
                  onChange={(e) => {
                    setExpr(e.target.value);
                    setJustEvaluated(false);
                    setErrorMsg(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      evaluateExpression();
                    } else if (e.key === 'Escape') {
                      setExpr('');
                      setDisplay('0');
                      setErrorMsg(null);
                    }
                  }}
                  placeholder="수식 입력 (예: (3+4i)^2, sin(pi/6), nCr(10,3))"
                  aria-label="수식 입력"
                />
                {hasMemory && <span className="sci-mem-badge">M</span>}
              </div>

              <div className="sci-result-readout" id="sci-result-readout" title={display}>
                {errorMsg ? <span className="sci-error-text">{errorMsg}</span> : display}
              </div>

              {/* University Quick Chips: Complex & Combinatorics */}
              <div className="sci-quick-chips">
                {[
                  ['i', 'i'],
                  ['Ans', 'Ans'],
                  ['nCr', 'nCr('],
                  ['nPr', 'nPr('],
                  ['abs', 'abs('],
                  ['re', 're('],
                  ['im', 'im('],
                  ['arg', 'arg('],
                  ['⌫', 'BACK'],
                ].map(([label, tok]) => (
                  <button
                    key={label}
                    type="button"
                    className="sci-chip"
                    onClick={() => {
                      if (tok === 'BACK') {
                        setExpr((prev) => prev.slice(0, -1));
                      } else {
                        appendToken(tok);
                      }
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Authentic macOS 10×5 Scientific Keypad */}
            <div className="sci-keypad-grid">
              {/* Row 1 */}
              <button type="button" className="sci-key is-fn" onClick={() => appendToken('(')}>(</button>
              <button type="button" className="sci-key is-fn" onClick={() => appendToken(')')}>)</button>
              <button type="button" className="sci-key is-fn" onClick={() => handleMemory('mc')}>mc</button>
              <button type="button" className="sci-key is-fn" onClick={() => handleMemory('m+')}>m+</button>
              <button type="button" className="sci-key is-fn" onClick={() => handleMemory('m-')}>m−</button>
              <button type="button" className="sci-key is-fn" onClick={() => handleMemory('mr')}>mr</button>
              <button
                type="button"
                className="sci-key is-util"
                onClick={() => {
                  setExpr('');
                  setDisplay('0');
                  setErrorMsg(null);
                  setJustEvaluated(false);
                }}
              >
                AC
              </button>
              <button
                type="button"
                className="sci-key is-util"
                onClick={() => applyUnaryImmediate((cur) => `-(${cur})`)}
              >
                ±
              </button>
              <button
                type="button"
                className="sci-key is-util"
                onClick={() => applyUnaryImmediate((cur) => `(${cur})/100`)}
              >
                %
              </button>
              <button type="button" className="sci-key is-op" onClick={() => appendToken('÷', true)}>÷</button>

              {/* Row 2 */}
              <button
                type="button"
                className={`sci-key is-fn ${secondFn ? 'is-toggled' : ''}`}
                onClick={() => setSecondFn((v) => !v)}
              >
                2nd
              </button>
              <button type="button" className="sci-key is-fn" onClick={() => appendToken('^2', true)}>x²</button>
              <button type="button" className="sci-key is-fn" onClick={() => appendToken('^3', true)}>x³</button>
              <button type="button" className="sci-key is-fn" onClick={() => appendToken('^', true)}>xʸ</button>
              <button
                type="button"
                className="sci-key is-fn"
                onClick={() => appendToken(secondFn ? '2^(' : 'e^(')}
              >
                {secondFn ? '2ˣ' : 'eˣ'}
              </button>
              <button
                type="button"
                className="sci-key is-fn"
                onClick={() => appendToken(secondFn ? 'log(' : '10^(')}
              >
                {secondFn ? 'logᵧ' : '10ˣ'}
              </button>
              <button type="button" className="sci-key is-num" onClick={() => appendToken('7')}>7</button>
              <button type="button" className="sci-key is-num" onClick={() => appendToken('8')}>8</button>
              <button type="button" className="sci-key is-num" onClick={() => appendToken('9')}>9</button>
              <button type="button" className="sci-key is-op" onClick={() => appendToken('×', true)}>×</button>

              {/* Row 3 */}
              <button
                type="button"
                className="sci-key is-fn"
                onClick={() => applyUnaryImmediate((cur) => `1/(${cur})`)}
              >
                1/x
              </button>
              <button type="button" className="sci-key is-fn" onClick={() => appendToken('sqrt(')}>²√x</button>
              <button type="button" className="sci-key is-fn" onClick={() => appendToken('cbrt(')}>³√x</button>
              <button type="button" className="sci-key is-fn" onClick={() => appendToken('nthRoot(')}>ʸ√x</button>
              <button
                type="button"
                className="sci-key is-fn"
                onClick={() => appendToken(secondFn ? 'log2(' : 'ln(')}
              >
                {secondFn ? 'log₂' : 'ln'}
              </button>
              <button type="button" className="sci-key is-fn" onClick={() => appendToken('log10(')}>log₁₀</button>
              <button type="button" className="sci-key is-num" onClick={() => appendToken('4')}>4</button>
              <button type="button" className="sci-key is-num" onClick={() => appendToken('5')}>5</button>
              <button type="button" className="sci-key is-num" onClick={() => appendToken('6')}>6</button>
              <button type="button" className="sci-key is-op" onClick={() => appendToken('−', true)}>−</button>

              {/* Row 4 */}
              <button type="button" className="sci-key is-fn" onClick={() => appendToken('!', true)}>x!</button>
              <button
                type="button"
                className="sci-key is-fn"
                onClick={() => appendToken(secondFn ? 'asin(' : 'sin(')}
              >
                {secondFn ? 'sin⁻¹' : 'sin'}
              </button>
              <button
                type="button"
                className="sci-key is-fn"
                onClick={() => appendToken(secondFn ? 'acos(' : 'cos(')}
              >
                {secondFn ? 'cos⁻¹' : 'cos'}
              </button>
              <button
                type="button"
                className="sci-key is-fn"
                onClick={() => appendToken(secondFn ? 'atan(' : 'tan(')}
              >
                {secondFn ? 'tan⁻¹' : 'tan'}
              </button>
              <button type="button" className="sci-key is-fn" onClick={() => appendToken('e')}>e</button>
              <button type="button" className="sci-key is-fn" onClick={() => appendToken('e', true)}>EE</button>
              <button type="button" className="sci-key is-num" onClick={() => appendToken('1')}>1</button>
              <button type="button" className="sci-key is-num" onClick={() => appendToken('2')}>2</button>
              <button type="button" className="sci-key is-num" onClick={() => appendToken('3')}>3</button>
              <button type="button" className="sci-key is-op" onClick={() => appendToken('+', true)}>+</button>

              {/* Row 5 */}
              <button
                type="button"
                className="sci-key is-fn"
                onClick={() => setAngleUnit((u) => (u === 'RAD' ? 'DEG' : 'RAD'))}
              >
                {angleUnit === 'RAD' ? 'Deg' : 'Rad'}
              </button>
              <button
                type="button"
                className="sci-key is-fn"
                onClick={() => appendToken(secondFn ? 'asinh(' : 'sinh(')}
              >
                {secondFn ? 'sinh⁻¹' : 'sinh'}
              </button>
              <button
                type="button"
                className="sci-key is-fn"
                onClick={() => appendToken(secondFn ? 'acosh(' : 'cosh(')}
              >
                {secondFn ? 'cosh⁻¹' : 'cosh'}
              </button>
              <button
                type="button"
                className="sci-key is-fn"
                onClick={() => appendToken(secondFn ? 'atanh(' : 'tanh(')}
              >
                {secondFn ? 'tanh⁻¹' : 'tanh'}
              </button>
              <button type="button" className="sci-key is-fn" onClick={() => appendToken('π')}>π</button>
              <button
                type="button"
                className="sci-key is-fn"
                onClick={() => appendToken(Math.random().toFixed(6))}
              >
                Rand
              </button>
              <button type="button" className="sci-key is-num is-zero" onClick={() => appendToken('0')}>0</button>
              <button type="button" className="sci-key is-num" onClick={() => appendToken('.')}>.</button>
              <button type="button" className="sci-key is-op" onClick={() => evaluateExpression()}>=</button>
            </div>
          </div>

          {/* Collapsible Calculation History Tape */}
          {showHistory && (
            <aside className="sci-history-drawer">
              <div className="sci-history-head">
                <span>계산 기록</span>
                {history.length > 0 && (
                  <button
                    type="button"
                    className="sci-link-btn"
                    onClick={() => setHistory([])}
                  >
                    지우기
                  </button>
                )}
              </div>
              {history.length === 0 ? (
                <div className="sci-history-empty">최근 계산 내역이 없습니다.</div>
              ) : (
                <div className="sci-history-list">
                  {history.map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      className="sci-history-item"
                      onClick={() => {
                        setExpr(h.expr);
                        setDisplay(h.result);
                        setJustEvaluated(false);
                      }}
                    >
                      <span className="sci-history-expr">{h.expr}</span>
                      <span className="sci-history-res">= {h.result}</span>
                    </button>
                  ))}
                </div>
              )}
            </aside>
          )}
        </div>
      )}

      {/* ================================================================
          MODE 2: CALCULUS, ROOT SOLVER & 2D FUNCTION GRAPH
         ================================================================ */}
      {mode === 'calculus' && (
        <div className="sci-calculus-layout">
          <div className="sci-calc-controls-row">
            <label className="sci-field" style={{ flex: 2 }}>
              <span>함수 f(x)</span>
              <input
                id="sci-calculus-fx"
                className="os-input"
                value={fxExpr}
                onChange={(e) => setFxExpr(e.target.value)}
                placeholder="예: x^3 - 3*x, sin(x)*exp(-0.2*x^2)"
              />
            </label>
            <label className="sci-field" style={{ width: 72 }}>
              <span>평가 x₀</span>
              <input
                className="os-input"
                value={x0Input}
                onChange={(e) => setX0Input(e.target.value)}
              />
            </label>
            <label className="sci-field" style={{ width: 72 }}>
              <span>구간 a</span>
              <input
                className="os-input"
                value={intAInput}
                onChange={(e) => setIntAInput(e.target.value)}
              />
            </label>
            <label className="sci-field" style={{ width: 72 }}>
              <span>구간 b</span>
              <input
                className="os-input"
                value={intBInput}
                onChange={(e) => setIntBInput(e.target.value)}
              />
            </label>
          </div>

          <div className="sci-preset-bar">
            {[
              ['다항함수', 'x^3 - 3*x'],
              ['삼각합성', 'sin(x) + 0.5*cos(2*x)'],
              ['가우시안', 'exp(-x^2)'],
              ['감쇠진동', 'exp(-0.3*abs(x))*cos(3*x)'],
            ].map(([label, fn]) => (
              <button
                key={label}
                type="button"
                className="sci-chip"
                onClick={() => setFxExpr(fn)}
              >
                {label}
              </button>
            ))}
            <div style={{ flex: 1 }} />
            <label className="sci-check-label">
              <input
                type="checkbox"
                checked={showDerivativeCurve}
                onChange={(e) => setShowDerivativeCurve(e.target.checked)}
              />
              <span>f&apos;(x) 표시</span>
            </label>
            <label className="sci-check-label">
              <input
                type="checkbox"
                checked={shadeIntegral}
                onChange={(e) => setShadeIntegral(e.target.checked)}
              />
              <span>적분 면적</span>
            </label>
          </div>

          {/* 2D Graph Canvas */}
          <div className="sci-graph-box">
            <canvas
              ref={graphCanvasRef}
              className="sci-graph-canvas"
              onMouseMove={handleGraphMouseMove}
              onMouseLeave={() => setHoverPoint(null)}
            />
            <div className="sci-graph-tools">
              <button
                type="button"
                className="sci-pill-btn"
                onClick={() => setGraphRange((r) => Math.max(1.5, Number((r * 0.7).toFixed(1))))}
                title="확대"
              >
                <ZoomIn size={13} />
              </button>
              <button
                type="button"
                className="sci-pill-btn"
                onClick={() => setGraphRange((r) => Math.min(40, Number((r * 1.4).toFixed(1))))}
                title="축소"
              >
                <ZoomOut size={13} />
              </button>
              <button
                type="button"
                className="sci-pill-btn"
                onClick={() => setGraphRange(5)}
                title="초기화"
              >
                <RotateCcw size={13} />
              </button>
            </div>
            {hoverPoint && (
              <div className="sci-graph-coord">
                x = {hoverPoint.x.toFixed(3)}, f(x) = {hoverPoint.y.toFixed(3)}
              </div>
            )}
          </div>

          {/* Symbolic & Numerical Results */}
          <div className="sci-cas-cards">
            {calculusResults.error ? (
              <div className="sci-cas-card is-error">{calculusResults.error}</div>
            ) : (
              <>
                <div className="sci-cas-card">
                  <div className="sci-cas-label">기호 도함수 d/dx</div>
                  <div className="sci-cas-val" id="sci-cas-derivative">
                    {calculusResults.derivativeStr}
                  </div>
                  <div className="sci-cas-sub">
                    f({x0Input}) = {formatMathValue(calculusResults.fx0)} · f&apos;({x0Input}) ={' '}
                    {formatMathValue(calculusResults.dfx0)}
                  </div>
                </div>
                <div className="sci-cas-card">
                  <div className="sci-cas-label">
                    정적분 ∫({intAInput} → {intBInput}) f(x) dx
                  </div>
                  <div className="sci-cas-val" id="sci-cas-integral">
                    {formatMathValue(calculusResults.integralVal)}
                  </div>
                  <div className="sci-cas-sub">복합 심슨 공식 (N=1000)</div>
                </div>
                <div className="sci-cas-card">
                  <div className="sci-cas-label">방정식 실근 f(x) = 0</div>
                  <div className="sci-cas-val" id="sci-cas-roots">
                    {calculusResults.roots && calculusResults.roots.length > 0
                      ? calculusResults.roots.map((r) => r.toFixed(4)).join(', ')
                      : '구간 내 실근 없음'}
                  </div>
                  <div className="sci-cas-sub">이분법 정밀 탐색</div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ================================================================
          MODE 3: MATRIX & LINEAR ALGEBRA
         ================================================================ */}
      {mode === 'matrix' && (
        <div className="sci-matrix-layout">
          <div className="sci-matrix-toolbar">
            <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 600 }}>행렬 차원</span>
            {([2, 3, 4] as const).map((n) => (
              <button
                key={n}
                type="button"
                className={`sci-pill-btn ${matSize === n ? 'is-accent' : ''}`}
                onClick={() => resizeMatrix(n)}
              >
                {n}×{n}
              </button>
            ))}
            <div style={{ flex: 1 }} />
            <button
              type="button"
              className="sci-chip"
              onClick={() =>
                setMatA(
                  Array.from({ length: matSize }, (_, r) =>
                    Array.from({ length: matSize }, (_, c) => (r === c ? '1' : '0'))
                  )
                )
              }
            >
              A = 단위행렬 I
            </button>
          </div>

          <div className="sci-matrices-pair">
            {(
              [
                ['행렬 A', matA, setMatA],
                ['행렬 B', matB, setMatB],
              ] as const
            ).map(([label, grid, setter]) => (
              <div key={label} className="sci-matrix-box">
                <div className="sci-cas-label">{label}</div>
                <div
                  className="sci-matrix-grid"
                  style={{ gridTemplateColumns: `repeat(${matSize}, minmax(0, 1fr))` }}
                >
                  {Array.from({ length: matSize }, (_, r) =>
                    Array.from({ length: matSize }, (_, c) => (
                      <input
                        key={`${r}-${c}`}
                        className="sci-matrix-cell"
                        value={grid[r]?.[c] ?? '0'}
                        onChange={(e) => {
                          const val = e.target.value;
                          setter((prev) =>
                            prev.map((row, ri) =>
                              ri === r ? row.map((cell, ci) => (ci === c ? val : cell)) : row
                            )
                          );
                        }}
                      />
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="sci-matrix-ops">
            {(
              [
                ['add', 'A + B'],
                ['sub', 'A − B'],
                ['mul', 'A × B'],
                ['det', 'det(A)'],
                ['inv', 'A⁻¹ (역행렬)'],
                ['trans', 'Aᵀ (전치)'],
                ['trace', 'trace(A)'],
                ['eigs', '고유값 (eigs)'],
              ] as const
            ).map(([op, label]) => (
              <button
                key={op}
                type="button"
                className="os-btn"
                onClick={() => runMatrixOp(op)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="sci-matrix-output" id="sci-matrix-output">
            <div className="sci-cas-label">{matResult ? matResult.title : '연산 결과'}</div>
            <pre className="sci-matrix-pre">
              {matResult ? matResult.body : '위 연산 버튼을 눌러 행렬 결과를 확인하세요.'}
            </pre>
          </div>
        </div>
      )}

      {/* ================================================================
          MODE 4: ENGINEERING UNITS & PROGRAMMER BASE CONVERTER
         ================================================================ */}
      {mode === 'units' && (
        <div className="sci-units-layout">
          <div className="sci-unit-card">
            <div className="sci-cas-label">공학 단위 변환</div>
            <div className="sci-preset-bar" style={{ marginTop: 6 }}>
              {Object.entries(UNIT_CATEGORIES).map(([key, cfg]) => (
                <button
                  key={key}
                  type="button"
                  className={`sci-pill-btn ${unitCat === key ? 'is-accent' : ''}`}
                  onClick={() => {
                    setUnitCat(key);
                    setUnitFrom(cfg.units[0].code);
                    setUnitTo(cfg.units[1]?.code ?? cfg.units[0].code);
                  }}
                >
                  {cfg.label}
                </button>
              ))}
            </div>

            <div className="sci-unit-grid">
              <label className="sci-field">
                <span>값</span>
                <input
                  className="os-input"
                  value={unitVal}
                  onChange={(e) => setUnitVal(e.target.value)}
                />
              </label>
              <label className="sci-field">
                <span>원본 단위</span>
                <select
                  className="os-input"
                  value={unitFrom}
                  onChange={(e) => setUnitFrom(e.target.value)}
                >
                  {UNIT_CATEGORIES[unitCat].units.map((u) => (
                    <option key={u.code} value={u.code}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="sci-field">
                <span>대상 단위</span>
                <select
                  className="os-input"
                  value={unitTo}
                  onChange={(e) => setUnitTo(e.target.value)}
                >
                  {UNIT_CATEGORIES[unitCat].units.map((u) => (
                    <option key={u.code} value={u.code}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="sci-unit-result" id="sci-unit-result">
              {unitVal || '0'} {unitFrom} = <strong>{unitConverted}</strong> {unitTo}
            </div>
          </div>

          <div className="sci-unit-card">
            <div className="sci-cas-label">프로그래머 진법 변환 (64-bit 정수)</div>
            <div style={{ marginTop: 8, display: 'flex', gap: 8, alignItems: 'center' }}>
              <input
                className="os-input"
                style={{ flex: 1 }}
                value={baseDec}
                onChange={(e) => setBaseDec(e.target.value)}
                placeholder="정수 입력 (예: 255, 0xFF, 0b1010)"
              />
            </div>
            <div className="sci-base-grid">
              <div className="sci-base-row">
                <span>DEC (10진)</span>
                <code>{baseValues.dec}</code>
              </div>
              <div className="sci-base-row">
                <span>HEX (16진)</span>
                <code>{baseValues.hex}</code>
              </div>
              <div className="sci-base-row">
                <span>OCT (8진)</span>
                <code>{baseValues.oct}</code>
              </div>
              <div className="sci-base-row">
                <span>BIN (2진)</span>
                <code>{baseValues.bin}</code>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default CalculatorApp;
