import { ArrowUpRight, MapPin } from 'lucide-react';
import type { Item } from '../types.ts';
import { formatJakartaDate } from '../lib/format.ts';
import { ItemImage } from './ItemImage.tsx';
import { ItemStatusText, ReportTypeText } from './StatusText.tsx';

interface ItemCardProps {
  item: Item;
  onSelect: (item: Item) => void;
}

export function ItemCard({ item, onSelect }: ItemCardProps) {
  return (
    <article className="group bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col hover:border-teal-300 hover:shadow-md hover:-translate-y-0.5 transition-all duration-200">
      <button
        type="button"
        onClick={() => onSelect(item)}
        className="w-full text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-600 flex-1 flex flex-col"
      >
        <div className="relative overflow-hidden border-b border-slate-100">
          <ItemImage
            src={item.image_path}
            alt={item.title}
            className="aspect-[4/3] w-full transition-transform duration-300 group-hover:scale-[1.02]"
          />
        </div>

        <div className="p-5 flex-1 flex flex-col">
          {/* Quiet unboxed metadata line */}
          <div className="flex items-center justify-between gap-2 text-xs text-slate-600 mb-2">
            <div className="flex items-center flex-wrap gap-x-1.5 min-w-0">
              <ReportTypeText type={item.report_type} />
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="truncate">{item.category}</span>
            </div>
            <ArrowUpRight className="w-4 h-4 text-slate-300 group-hover:text-teal-700 transition-colors shrink-0" />
          </div>

          <h3 className="text-base font-semibold text-slate-900 leading-snug group-hover:text-teal-800 transition-colors line-clamp-2 mb-1.5">
            {item.title}
          </h3>

          <p className="text-sm text-slate-600 line-clamp-2 mb-4 flex-1 leading-relaxed">
            {item.description}
          </p>

          <div className="pt-3.5 border-t border-slate-100 flex items-center justify-between gap-3 text-xs">
            <div className="inline-flex items-center gap-1 text-slate-600 min-w-0 truncate">
              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="truncate">{item.location}</span>
              <span aria-hidden="true" className="text-slate-300 shrink-0">·</span>
              <span className="tabular-nums shrink-0">{formatJakartaDate(item.incident_date)}</span>
            </div>
            <span className="shrink-0">
              <ItemStatusText status={item.status} />
            </span>
          </div>
        </div>
      </button>
    </article>
  );
}
