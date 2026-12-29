import { useState } from 'react';
import { Pencil, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { request, useAct, useAny } from './api';
import { Box, Foot, Head, Nothing, Page, Panel, Problem, TABLE, TD, Text, TH, Wait } from './kit';

export function Companies() {
  const q = useAny<{ id: string; name: string }[]>('/organisations');
  const [open, setOpen] = useState<string | null>(null);
  const [name, setName] = useState('');
  const save = useAct(() =>
    open === 'new'
      ? request('POST', '/organisations', { name: name.trim() })
      : request('PATCH', `/organisations/${open}`, { name: name.trim() }),
  );
  if (!q.data) return <Wait q={q} />;
  const start = (id: string, n = '') => {
    save.reset();
    setName(n);
    setOpen(id);
  };
  return (
    <Page>
      <Head
        title="Companies"
        description="The organisations your team and equipment belong to."
        actions={
          <Button onClick={() => start('new')}>
            <Plus aria-hidden="true" />
            Add company
          </Button>
        }
      />
      <Panel flush>
        {q.data.length ? (
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>Company</th>
                <th className={TH}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {q.data.map((c) => (
                <tr key={c.id} className="hover:bg-muted/40">
                  <td className={`${TD} font-medium text-foreground`}>{c.name}</td>
                  <td className={`${TD} text-right`}>
                    <Button
                      size="sm"
                      variant="outline"
                      aria-label={`Edit ${c.name}`}
                      onClick={() => start(c.id, c.name)}
                    >
                      <Pencil aria-hidden="true" />
                      Edit
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Nothing>No companies yet.</Nothing>
        )}
      </Panel>
      {open && (
        <Box title={open === 'new' ? 'Add company' : 'Edit company'} onClose={() => setOpen(null)}>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate(undefined, { onSuccess: () => setOpen(null) });
            }}
          >
            <Text label="Name" required maxLength={150} value={name} onChange={setName} />
            <Problem>{save.error?.message}</Problem>
            <Foot yes="Save" busy={save.isPending} onClose={() => setOpen(null)} />
          </form>
        </Box>
      )}
    </Page>
  );
}
