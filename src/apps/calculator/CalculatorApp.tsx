import { Copy, Delete } from 'lucide-react';
import { useState } from 'react';
import { useSystemStore } from '../../os/store/useSystemStore';

export function CalculatorApp() {
  const notify = useSystemStore((s) => s.notify);
  const [expr, setExpr] = useState('');
  const [display, setDisplay] = useState('0');
  const [justEvaluated, setJustEvaluated] = useState(false);

  const pressToken = (token: string) => {
    if (token === 'C') {
      setExpr('');
      setDisplay('0');
      setJustEvaluated(false);
      return;
    }

    if (token === 'DEL') {
      if (justEvaluated) {
        setDisplay('0');
        setJustEvaluated(false);
        return;
      }
      const next = display.length > 1 ? display.slice(0, -1) : '0';
      setDisplay(next);
      return;
    }

    if (token === '=') {
      const fullExpr = `${expr}${display}`.replace(/×/g, '*').replace(/÷/g, '/');
      try {
        if (!/^[0-9+\-*/().%\s]+$/.test(fullExpr)) return;
        const val = new Function(`return (${fullExpr})`)();
        const formatted =
          typeof val === 'number' && Number.isFinite(val)
            ? Number.isInteger(val)
              ? String(val)
              : Number(val.toFixed(8)).toString()
            : '오류';
        setExpr(`${expr}${display} =`);
        setDisplay(formatted);
        setJustEvaluated(true);
      } catch {
        setDisplay('오류');
        setJustEvaluated(true);
      }
      return;
    }

    if (['+', '-', '×', '÷', '%'].includes(token)) {
      setExpr(`${justEvaluated ? '' : expr}${display} ${token} `);
      setDisplay('0');
      setJustEvaluated(false);
      return;
    }

    if (justEvaluated) {
      setExpr('');
      setDisplay(token === '.' ? '0.' : token);
      setJustEvaluated(false);
      return;
    }

    if (token === '.' && display.includes('.')) return;
    setDisplay(display === '0' && token !== '.' ? token : display + token);
  };

  const buttons = [
    ['C', 'DEL', '%', '÷'],
    ['7', '8', '9', '×'],
    ['4', '5', '6', '-'],
    ['1', '2', '3', '+'],
    ['0', '.', '='],
  ];

  return (
    <div
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        padding: 14,
        gap: 12,
      }}
    >
      {/* Display Screen */}
      <div
        style={{
          padding: '14px 16px',
          borderRadius: 14,
          background: 'var(--surface-input)',
          border: '1px solid var(--border-subtle)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          minHeight: 96,
        }}
      >
        <div
          style={{
            width: '100%',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: 12,
            color: 'var(--text-muted)',
            fontFamily: 'var(--font-mono)',
          }}
        >
          <button
            type="button"
            className="win-tool-btn"
            title="결과 복사"
            onClick={() => {
              void navigator.clipboard?.writeText(display);
              notify('복사됨', `${display} 값이 클립보드에 복사되었습니다.`, 'info');
            }}
          >
            <Copy size={13} />
          </button>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {expr || ' '}
          </span>
        </div>

        <div
          style={{
            fontSize: 30,
            fontWeight: 700,
            fontFamily: 'var(--font-mono)',
            letterSpacing: '-0.03em',
            wordBreak: 'break-all',
          }}
        >
          {display}
        </div>
      </div>

      {/* Keypad */}
      <div
        style={{
          flex: 1,
          display: 'grid',
          gridTemplateRows: 'repeat(5, 1fr)',
          gap: 8,
        }}
      >
        {buttons.map((row, rIdx) => (
          <div
            key={rIdx}
            style={{
              display: 'grid',
              gridTemplateColumns: rIdx === 4 ? '2fr 1fr 1fr' : 'repeat(4, 1fr)',
              gap: 8,
            }}
          >
            {row.map((btn) => {
              const isOp = ['÷', '×', '-', '+', '='].includes(btn);
              const isAction = ['C', 'DEL', '%'].includes(btn);
              return (
                <button
                  key={btn}
                  type="button"
                  onClick={() => pressToken(btn)}
                  style={{
                    borderRadius: 12,
                    border: '1px solid var(--border-subtle)',
                    background:
                      btn === '='
                        ? 'var(--accent)'
                        : isOp
                          ? 'var(--accent-soft)'
                          : isAction
                            ? 'var(--surface-panel-active)'
                            : 'var(--surface-panel)',
                    color: btn === '=' ? '#ffffff' : 'var(--text-primary)',
                    fontSize: 17,
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {btn === 'DEL' ? <Delete size={17} /> : btn}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
