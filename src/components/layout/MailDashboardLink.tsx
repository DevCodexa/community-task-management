import type { User } from '@supabase/supabase-js';
import { Mail } from 'lucide-react';
import { memberPortalUrl as deploymentOrigin } from '../../lib/memberPortalUrl';

type Props = {
  user: Pick<User, 'app_metadata' | 'is_anonymous'> | null;
  origin: unknown;
};

export function MailDashboardLink({ user, origin }: Props) {
  const role = user?.app_metadata?.mail_role;
  if (!user || user.is_anonymous || (role !== 'admin' && role !== 'operator')) return null;
  const href = deploymentOrigin(origin);
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"
      className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-[var(--text-primary)] hover:bg-white/[0.04] transition-colors">
      <Mail className="h-4 w-4" aria-hidden="true" />
      <span>E-posta paneli<span className="sr-only"> (yeni sekmede açılır)</span></span>
    </a>
  );
}
