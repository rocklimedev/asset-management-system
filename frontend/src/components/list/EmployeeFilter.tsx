import { useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { ChevronDown } from 'lucide-react';
import { useGetEmployeesQuery, type Employee } from '../../services/api/employees.api';
import { Input } from '../ui/input';
import { Button } from '../ui/button';

export type EmployeeOption = Pick<Employee, 'id' | 'name' | 'employeeCode'>;

export function EmployeeFilter({
  value,
  onChange,
  forAssignment = false,
}: {
  forAssignment?: boolean;
  value: EmployeeOption | null;
  onChange: (employee: EmployeeOption | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const label = forAssignment ? 'Assign to employee' : 'Filter by employee';
  const placeholder = forAssignment ? 'Choose employee' : 'All employees';
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const { currentData, isFetching, isError, refetch } = useGetEmployeesQuery(
    { search: search.trim() || undefined, page },
    { skip: !open },
  );
  const employees = Array.isArray(currentData) ? currentData : (currentData?.items ?? []);
  const pages = Array.isArray(currentData)
    ? 1
    : Math.ceil((currentData?.total ?? 0) / (currentData?.pageSize || 24));

  function choose(employee: EmployeeOption | null) {
    onChange(employee);
    setOpen(false);
  }

  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setSearch('');
          setPage(1);
        }
        setOpen(next);
      }}
    >
      <Popover.Trigger asChild>
        <Button
          type="button"
          variant="outline"
          className="w-full justify-between sm:w-48"
          aria-label={label + ', ' + (value?.name ?? placeholder)}
        >
          <span className="truncate">{value?.name ?? placeholder}</span>
          <ChevronDown className="size-4 text-muted-foreground" />
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={5}
          collisionPadding={10}
          aria-label={label}
          className="z-50 flex max-h-[min(26rem,var(--radix-popover-content-available-height))] w-80 max-w-[calc(100vw-20px)] flex-col gap-1 rounded-lg border border-border bg-card p-2 text-sm text-card-foreground shadow-lg"
        >
          <Input
            placeholder="Search employees"
            aria-label="Search employees"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
          {!forAssignment && (
            <button
              type="button"
              className="rounded-md px-2 py-2 text-left hover:bg-muted aria-pressed:bg-muted"
              aria-pressed={!value}
              onClick={() => choose(null)}
            >
              All employees
            </button>
          )}
          <div className="min-h-0 overflow-y-auto border-t border-border">
            {isError ? (
              <Button type="button" variant="outline" onClick={() => refetch()}>
                Retry loading employees
              </Button>
            ) : employees.length ? (
              employees.map(({ id, name, employeeCode, status }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={value?.id === id}
                  disabled={forAssignment && !['ACTIVE', 'ON_LEAVE'].includes(status)}
                  className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-2 text-left hover:bg-muted aria-pressed:bg-muted"
                  onClick={() => choose({ id, name, employeeCode })}
                >
                  <span className="break-words">{name}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {employeeCode}
                    {forAssignment && ['INACTIVE', 'EXITED'].includes(status) && ' · ' + status}
                  </span>
                </button>
              ))
            ) : (
              <p role="status" className="p-2 text-muted-foreground">
                {isFetching ? 'Loading…' : 'No employees found'}
              </p>
            )}
          </div>
          {(pages > 1 || page > 1) && (
            <div className="flex items-center justify-between border-t border-border pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
              >
                Previous
              </Button>
              <span>Page {page}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page >= pages}
                onClick={() => setPage(page + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
