import { CheckCircle2, Clock, ShieldCheck, XCircle, CircleDot } from 'lucide-react';
import type { ClaimStatus, ItemStatus, ModerationStatus, ReportType } from '../types.ts';
import {
  labelClaimStatus,
  labelItemStatus,
  labelModeration,
  labelReportType,
} from '../lib/format.ts';

export function ReportTypeText({ type }: { type: ReportType }) {
  const isLost = type === 'hilang';
  return (
    <span className={`font-semibold ${isLost ? 'text-rose-700' : 'text-emerald-700'}`}>
      {labelReportType(type)}
    </span>
  );
}

export function ItemStatusText({ status }: { status: ItemStatus }) {
  switch (status) {
    case 'aktif':
      return (
        <span className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
          <CircleDot className="w-3.5 h-3.5 text-teal-700 shrink-0" />
          {labelItemStatus(status)}
        </span>
      );
    case 'dalam_klaim':
      return (
        <span className="inline-flex items-center gap-1.5 text-amber-800 font-medium">
          <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          {labelItemStatus(status)}
        </span>
      );
    case 'dikembalikan':
      return (
        <span className="inline-flex items-center gap-1.5 text-emerald-800 font-medium">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          {labelItemStatus(status)}
        </span>
      );
    case 'ditutup':
      return (
        <span className="inline-flex items-center gap-1.5 text-slate-500 font-medium">
          <XCircle className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          {labelItemStatus(status)}
        </span>
      );
  }
}

export function ModerationText({ status }: { status: ModerationStatus }) {
  switch (status) {
    case 'menunggu':
      return (
        <span className="inline-flex items-center gap-1.5 text-amber-800 font-medium">
          <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          {labelModeration(status)}
        </span>
      );
    case 'disetujui':
      return (
        <span className="inline-flex items-center gap-1.5 text-emerald-800 font-medium">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          {labelModeration(status)}
        </span>
      );
    case 'ditolak':
      return (
        <span className="inline-flex items-center gap-1.5 text-rose-800 font-medium">
          <XCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
          {labelModeration(status)}
        </span>
      );
  }
}

export function ClaimStatusText({ status }: { status: ClaimStatus }) {
  switch (status) {
    case 'menunggu':
      return (
        <span className="inline-flex items-center gap-1.5 text-amber-800 font-medium">
          <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          {labelClaimStatus(status)}
        </span>
      );
    case 'disetujui':
      return (
        <span className="inline-flex items-center gap-1.5 text-emerald-800 font-medium">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          {labelClaimStatus(status)}
        </span>
      );
    case 'ditolak':
      return (
        <span className="inline-flex items-center gap-1.5 text-rose-800 font-medium">
          <XCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
          {labelClaimStatus(status)}
        </span>
      );
  }
}
