import React, { useEffect } from 'react';
import { Delete, CornerDownLeft } from 'lucide-react';

export default function PinNumpad({ value, onChange, onSubmit, maxLength = 6, disabled = false }) {
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (disabled) return;
      if (/^\d$/.test(e.key) && value.length < maxLength) {
        onChange(value + e.key);
      } else if (e.key === 'Backspace') {
        onChange(value.slice(0, -1));
      } else if (e.key === 'Enter' && value.length >= 4) {
        onSubmit?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [value, onChange, onSubmit, maxLength, disabled]);

  const pressDigit = (d) => {
    if (disabled || value.length >= maxLength) return;
    onChange(value + d);
  };

  const pressBackspace = () => {
    if (disabled) return;
    onChange(value.slice(0, -1));
  };

  const digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  return (
    <div className="w-full max-w-[380px] mx-auto select-none">
      {/* PIN dots indicator */}
      <div className="flex items-center justify-center gap-3.5 mb-5">
        {Array.from({ length: maxLength }).map((_, idx) => {
          const filled = idx < value.length;
          return (
            <div
              key={idx}
              className={`w-4 h-4 rounded-full border-2 transition-all duration-150 ${
                filled
                  ? 'bg-blue-600 border-blue-600 scale-125 shadow-[0_0_10px_rgba(37,99,235,0.55)]'
                  : idx < 4
                    ? 'border-sky-300 bg-white'
                    : 'border-slate-200 bg-slate-50'
              }`}
            />
          );
        })}
      </div>

      {/* Generous Glossy Keypad */}
      <div className="grid grid-cols-3 gap-3">
        {digits.map((d) => (
          <button
            key={d}
            type="button"
            disabled={disabled}
            onClick={() => pressDigit(d)}
            className="h-14 rounded-2xl pin-key-btn text-xl font-heading font-bold text-[#0d3b7d] cursor-pointer disabled:opacity-50"
          >
            {d}
          </button>
        ))}

        <button
          type="button"
          disabled={disabled || value.length === 0}
          onClick={pressBackspace}
          aria-label="ลบตัวเลข"
          className="h-14 rounded-2xl bg-rose-50 hover:bg-rose-100 hover:text-rose-700 active:scale-95 border border-rose-200 flex items-center justify-center text-rose-600 transition-all cursor-pointer disabled:opacity-40"
        >
          <Delete className="w-5 h-5" />
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={() => pressDigit('0')}
          className="h-14 rounded-2xl pin-key-btn text-xl font-heading font-bold text-[#0d3b7d] cursor-pointer disabled:opacity-50"
        >
          0
        </button>

        <button
          type="button"
          disabled={disabled || value.length < 4}
          onClick={onSubmit}
          aria-label="ยืนยันรหัส PIN"
          className="h-14 rounded-2xl btn-glossy-green flex items-center justify-center gap-1.5 font-heading font-bold text-sm cursor-pointer disabled:opacity-40"
        >
          <CornerDownLeft className="w-4 h-4" />
          <span>Enter</span>
        </button>
      </div>
    </div>
  );
}
