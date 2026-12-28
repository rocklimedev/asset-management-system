import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface Job { size: string; margin: string; node: ReactNode }

/**
 * Prints only what it is given, at an exact paper size, without leaving the page.
 * Render `sheet` somewhere in the component and call `print`.
 */
export function usePrinter() {
  const [job, setJob] = useState<Job | null>(null);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!job) return;
    let live = true;
    const done = () => setJob(null);
    window.addEventListener('afterprint', done);
    const images = [...(root.current?.querySelectorAll('img') ?? [])];
    // Wait for photos, or they print blank.
    void Promise.all(images.map((image) => image.decode().catch(() => undefined))).then(() =>
      requestAnimationFrame(() => live && window.print()),
    );
    return () => { live = false; window.removeEventListener('afterprint', done); };
  }, [job]);

  const sheet = job && createPortal(
    <div id="print-sheet" ref={root}>
      <style>{`
        #print-sheet { display: none; }
        @media print {
          @page { size: ${job.size}; margin: ${job.margin}; }
          html, body { height: auto !important; margin: 0 !important; background: #fff !important; }
          body > *:not(#print-sheet) { display: none !important; }
          #print-sheet { display: block; }
          #print-sheet * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
      `}</style>
      {job.node}
    </div>,
    document.body,
  );
  return { sheet, printing: Boolean(job), print: (node: ReactNode, size = 'A4', margin = '0') => setJob({ node, size, margin }) };
}
