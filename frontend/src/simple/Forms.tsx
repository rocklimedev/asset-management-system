import { useEffect } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAny } from './api';
import { Wait } from './kit';
import { day, sentence } from './look';
import { FORM } from './terms';

interface FormItem { name: string; type: string; serial: string | null; code: string | null; unitId?: string | null; systemTag?: string; details?: string[] }
export interface FormDoc { id: string | null; number: number | null; kind: 'HANDOVER' | 'RETURN'; person: { name: string; code: string | null; designation: string | null; company: string | null }; items: FormItem[]; byName: string; byTitle: string | null; createdAt: string }

export const formNumber = (f: { kind: 'HANDOVER' | 'RETURN'; number: number }) => `${FORM[f.kind].code}-${String(f.number).padStart(4, '0')}`;

const Tick = ({ children }: { children: string }) => <span className="mr-2.5 inline-flex items-center gap-1.5 whitespace-nowrap"><span className="inline-block h-3 w-3 border border-[#424453]" aria-hidden="true" />{children}</span>;

/** A4 paper: always black on white, whatever the theme. */
function Paper({ f }: { f: FormDoc }) {
  const w = FORM[f.kind], company = f.person.company ?? 'the company';
  const cell = 'border border-[#d7d7d7] px-2.5 py-2 text-left align-top print:px-2 print:py-1';
  const fact = (k: string, v?: string | null) => <div key={k}><dt className="text-[11px] text-[#424453]">{k}</dt><dd className="font-semibold">{v || '—'}</dd></div>;
  return (
    <article className="mx-auto max-w-[210mm] bg-white p-6 text-[13px] leading-snug text-black shadow-raised print:max-w-none print:p-0 print:text-[11.5px] print:shadow-none sm:p-[14mm]">
      <header className="flex items-end justify-between gap-4 border-b-[3px] border-highlight pb-3">
        <div><p className="font-semibold text-[#424453]">{f.person.company ?? 'Company'}</p><h1 className="mt-0.5 text-2xl font-semibold tracking-tight print:text-[22px]">{w.title}</h1></div>
        <div className="shrink-0 text-right">{f.number !== null && <p className="font-semibold tabular-nums">{formNumber({ kind: f.kind, number: f.number })}</p>}<p>{day(f.createdAt)}</p></div>
      </header>
      <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4 print:grid-cols-4">
        {fact('Assigned person', f.person.name)}{fact('Employee code', f.person.code)}{fact('Designation', f.person.designation)}{fact('Company', f.person.company)}
      </dl>
      <p className="mt-4">{w.intro(company)}</p>
      <div className="mt-3 overflow-x-auto print:overflow-visible print:px-px"><table className="w-full border-collapse">
        <thead><tr className="bg-[#d7d7d7]">{['No.', 'Item', 'Serial number', 'Unit code', 'Condition', 'Remarks'].map((h) => <th key={h} className={`${cell} font-semibold`}>{h}</th>)}</tr></thead>
        <tbody>{f.items.map((i, n) => (
          <tr key={`${i.code}-${n}`} className="break-inside-avoid">
            <td className={cell}>{n + 1}</td>
            <td className={`${cell} break-words`}>
              <span className="font-semibold">{i.name}</span>
              <span className="block text-[#424453]">{sentence(i.type)}</span>
              {i.systemTag && <span className="block text-[#424453]">Workstation: {i.systemTag}</span>}
              {i.details?.map((detail, index) => <span key={index} className="block whitespace-pre-wrap text-[#424453]">{detail}</span>)}
            </td>
            <td className={cell}>{i.serial ?? '—'}</td>
            <td className={`${cell} whitespace-nowrap`}>{i.code ?? '—'}</td>
            <td className={`${cell} whitespace-nowrap`}><Tick>{f.kind === 'RETURN' ? 'Good' : 'New'}</Tick><Tick>{f.kind === 'RETURN' ? 'Damaged' : 'Used'}</Tick></td>
            <td className={`${cell} w-[18%]`} />
          </tr>
        ))}</tbody>
      </table></div>
      <section className="mt-5 print:mt-3">
        <h2 className="text-sm font-semibold print:text-[13px]">Terms and conditions</h2>
        <ol className="mt-2 list-decimal space-y-1 pl-5 print:space-y-0.5">{w.terms.map((t) => <li key={t} className="break-inside-avoid pl-1">{t}</li>)}</ol>
      </section>
      <section className="break-inside-avoid">
        <p className="mt-4 font-semibold">{w.agree}</p>
        <div className="mt-4 grid grid-cols-2 gap-8 print:mt-2 print:px-px">{w.signs.map(([role, how], n) => (
          <div key={role} className="border border-[#d7d7d7] p-3">
            <p className="font-semibold">{role}</p><p className="text-[#424453]">{how}</p>
            <div className="mt-14 border-t border-black print:mt-10 pt-1.5 text-[#424453]">Signature</div>
            <p className="mt-2">Name: <span className="font-semibold">{n ? f.byName : f.person.name}</span></p>
            <p className="mt-1">Designation: {(n ? f.byTitle : f.person.designation) || '____________________'}</p>
            <p className="mt-1">Date: ____ / ____ / ________</p>
          </div>))}</div>
      </section>
    </article>
  );
}

function Shell({ f }: { f: FormDoc }) {
  const go = useNavigate();
  const w = FORM[f.kind];
  // The browser uses the page title as the file name when saving a PDF.
  useEffect(() => { document.title = `${w.title}${f.number !== null ? ` ${formNumber({ kind: f.kind, number: f.number })}` : ''} ${f.person.name}`; }, [f, w]);
  return (
    <div className="min-h-dvh bg-muted p-4 print:bg-white print:p-0 md:p-8">
      <style>{'@media print { @page { size: A4; margin: 12mm 14mm; } html, body { background: #fff !important; } article * { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }'}</style>
      <div className="mx-auto mb-5 flex max-w-[210mm] justify-between print:hidden"><Button variant="outline" onClick={() => (window.history.length > 1 ? go(-1) : go('/'))}><ArrowLeft aria-hidden="true" />Back</Button><Button onClick={() => window.print()}><Printer aria-hidden="true" />Print form</Button></div>
      <Paper f={f} />
    </div>
  );
}

/** A saved handover or return form. */
export function SavedForm() {
  const { id } = useParams();
  const q = useAny<FormDoc>(`/simple/forms/${id}`);
  return q.data ? <Shell f={q.data} /> : <Wait q={q} />;
}

/** Everything a person holds now, on one handover form. */
export function Slip() {
  const { id } = useParams();
  const only = useSearchParams()[0].get('pieces')?.split(',');
  const q = useAny<FormDoc>(`/simple/people/${id}/form`);
  return q.data ? <Shell f={{ ...q.data, items: q.data.items.filter((i) => !only || only.includes(i.unitId ?? '')) }} /> : <Wait q={q} />;
}
