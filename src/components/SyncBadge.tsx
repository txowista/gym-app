import React from 'react';
import { Cloud, CloudOff, Clock, Loader2, AlertCircle, Check } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { isGitHubConfigured } from '../sync/github';

export const SyncBadge: React.FC<{ onClick?: () => void }> = ({ onClick }) => {
  const { syncConfig, syncStatus, hasPendingChanges } = useApp();
  const configured = isGitHubConfigured(syncConfig);

  if (!configured) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
      >
        <CloudOff className="h-3.5 w-3.5 text-slate-400" />
        Solo local
      </button>
    );
  }

  if (syncStatus === 'syncing') {
    return (
      <button
        type="button"
        onClick={onClick}
        className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700"
      >
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        Sincronizando
      </button>
    );
  }

  if (syncStatus === 'error') {
    return (
      <button
        type="button"
        onClick={onClick}
        className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700"
      >
        <AlertCircle className="h-3.5 w-3.5" />
        Error sync
      </button>
    );
  }

  if (syncStatus === 'offline') {
    return (
      <button
        type="button"
        onClick={onClick}
        className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800"
      >
        <CloudOff className="h-3.5 w-3.5" />
        {hasPendingChanges ? 'Offline (pend.)' : 'Offline'}
      </button>
    );
  }

  if (syncStatus === 'pending' || hasPendingChanges) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800"
      >
        <Clock className="h-3.5 w-3.5" />
        Pendiente
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700"
    >
      {syncStatus === 'synced' ? (
        <Check className="h-3.5 w-3.5" />
      ) : (
        <Cloud className="h-3.5 w-3.5" />
      )}
      GitHub
    </button>
  );
};
