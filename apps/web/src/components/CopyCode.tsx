import { useEffect, useRef, useState } from 'react';
import { UI } from '@/lib/ui.ts';
import { Icon } from './Icon.tsx';
import styles from './CopyCode.module.css';

async function copyText(text: string, fallbackNode: HTMLElement | null): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers / insecure contexts: select the code so a long-press copies it.
    if (fallbackNode) {
      const range = document.createRange();
      range.selectNodeContents(fallbackNode);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
    }
    return false;
  }
}

/** Coupon code with a copy button; the result is announced politely. */
export function CopyCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const codeRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(false), 2400);
    return () => window.clearTimeout(id);
  }, [copied]);

  return (
    <div className={styles.wrap}>
      <span className={styles.label}>{UI.couponCode}</span>
      <code ref={codeRef} className={styles.code}>
        {code}
      </code>
      <button
        type="button"
        className={styles.button}
        onClick={() => {
          void copyText(code, codeRef.current).then(setCopied);
        }}
      >
        <Icon name={copied ? 'check' : 'copy'} size={16} />
        <span>{copied ? UI.copied : UI.copyCode}</span>
      </button>
      <span className="visually-hidden" role="status" aria-live="polite">
        {copied ? `${UI.copied}: ${code}` : ''}
      </span>
    </div>
  );
}
