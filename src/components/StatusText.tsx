import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Navigation,
  ShieldAlert,
  Wrench,
  XCircle,
} from 'lucide-react';

interface StatusTextProps {
  status: string;
}

export function StatusText({ status }: StatusTextProps) {
  const norm = status.trim();

  if (norm === 'Available' || norm === 'Completed' || norm === 'Open' || norm === 'Resolved') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{norm}</span>
      </span>
    );
  }

  if (norm === 'In Transit' || norm === 'In Progress') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-400 whitespace-nowrap">
        <Navigation className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{norm}</span>
      </span>
    );
  }

  if (
    norm === 'Assigned' ||
    norm === 'Scheduled' ||
    norm === 'Restricted' ||
    norm === 'Allocated' ||
    norm === 'High'
  ) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400 whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{norm}</span>
      </span>
    );
  }

  if (norm === 'Maintenance' || norm === 'Pending') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-orange-400 whitespace-nowrap">
        <Wrench className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{norm}</span>
      </span>
    );
  }

  if (
    norm === 'Conflict' ||
    norm === 'Closed' ||
    norm === 'Active' ||
    norm === 'Critical' ||
    norm === 'Urgent'
  ) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-400 whitespace-nowrap">
        {norm === 'Critical' || norm === 'Urgent' ? (
          <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        ) : (
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        )}
        <span>{norm}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 whitespace-nowrap">
      <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{norm}</span>
    </span>
  );
}
