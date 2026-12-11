import { useEffect, useRef } from 'react';

/**
 * Single-line auto-wrapping textarea that starts as one compact line and grows
 * vertically as text wraps. Submits on Enter (unless Shift is held).
 */
export function AutoWrapInput({
  value,
  onChange,
  onSubmit,
  onCancel,
  onKeyDown,
  inputRef: externalRef,
  className = '',
  autoFocus = false,
  ...rest
}) {
  const internalRef = useRef(null);
  const ref = externalRef || internalRef;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value, ref]);

  function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onSubmit?.(e);
      return;
    }
    if (e.key === 'Escape') {
      onCancel?.(e);
    }
    onKeyDown?.(e);
  }

  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      onChange={onChange}
      onKeyDown={handleKeyDown}
      autoFocus={autoFocus}
      className={`auto-wrap-input ${className}`.trim()}
      {...rest}
    />
  );
}
