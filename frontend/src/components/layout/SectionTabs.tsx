import { useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';

import { ChevronDown } from 'lucide-react';

import { cn } from '@/lib/utils';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { sectionOf } from './nav-config';

/** Tabs for the current section. Hidden on detail and action pages, which have a back link. */
export function SectionTabs() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const section = sectionOf(pathname);
  const active = useRef<HTMLAnchorElement>(null);
  const shown = section?.tabs?.some((tab) => tab.to === pathname);

  // On a phone the row scrolls, so keep the open tab in view.
  useEffect(() => {
    active.current?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [pathname]);

  if (!section?.tabs || !shown) return null;
  const more = section.tabs.filter((tab) => tab.more);
  const open = more.find((tab) => tab.to === pathname);

  return (
    <nav
      aria-label={section.label}
      className="shrink-0 overflow-x-auto border-b border-border bg-background px-4 [scrollbar-width:none] sm:px-6 lg:px-8 print:hidden [&::-webkit-scrollbar]:hidden"
    >
      <div className="mx-auto flex max-w-[1536px] gap-6">
        {section.tabs
          .filter((tab) => !tab.more)
          .map((tab) => {
            const on = tab.to === pathname;
            return (
              <Link
                key={tab.to}
                ref={on ? active : undefined}
                to={tab.to}
                aria-current={on ? 'page' : undefined}
                className={cn(
                  '-mb-px whitespace-nowrap border-b-2 py-3 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                  on
                    ? 'border-highlight text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                {tab.label}
              </Link>
            );
          })}
        {more.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-current={open ? 'page' : undefined}
              className={cn(
                '-mb-px flex items-center gap-1 whitespace-nowrap border-b-2 py-3 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                open
                  ? 'border-highlight text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              {open?.label ?? 'More'}
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-44">
              {more.map((tab) => (
                <DropdownMenuItem key={tab.to} onSelect={() => navigate(tab.to)} className="py-2">
                  {tab.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </nav>
  );
}
