import { useEffect, useState } from 'react';
import { Icon, type IconName } from './Visual';
import { Modal, Button, Input } from './ui';
import { tr } from '../i18n';
export function Rail({
  role,
  links,
}: {
  role: string;
  links: { id: string; label: string; icon: IconName }[];
}) {
  const [compact, toggle] = useState(false),
    [open, setOpen] = useState(false),
    [query, find] = useState('');
  useEffect(() => {
    const shortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        find('');
        setOpen(true);
      }
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);
  return (
    <aside className="desk-rail" data-small={compact}>
      <p className="eyebrow">Workspace</p>
      <strong>{role.toLowerCase().replace('_', ' ')}</strong>
      <nav aria-label="Workspace sections">
        {links.map((d) => (
          <a key={d.id} aria-label={d.label} title={d.label} href={`#${d.id}`}>
            <Icon name={d.icon} />
            <span>{tr(d.label)}</span>
          </a>
        ))}
      </nav>
      {role !== 'PATIENT' && (
        <>
          <Button
            aria-label={compact ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!compact}
            onClick={() => toggle(!compact)}
          >
            {compact ? '»' : '« Collapse'}
          </Button>
          <Button
            aria-label={compact ? 'Find command' : undefined}
            onClick={() => {
              find('');
              setOpen(true);
            }}
          >
            {compact ? '⌕' : 'Find · Ctrl K'}
          </Button>
        </>
      )}
      {open && (
        <Modal title="Go to section" close={() => setOpen(false)}>
          <label>
            Search
            <Input
              autoFocus
              value={query}
              onChange={(e) => find(e.target.value)}
            />
          </label>
          {links
            .filter((d) => d.label.toLowerCase().includes(query.toLowerCase()))
            .map((d) => (
              <Button
                key={d.id}
                onClick={() => {
                  setOpen(false);
                  document.getElementById(d.id)?.scrollIntoView();
                }}
              >
                {d.label}
              </Button>
            ))}
        </Modal>
      )}
    </aside>
  );
}
