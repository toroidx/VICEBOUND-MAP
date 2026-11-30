import { Settings2, X, AlertCircle, CheckCircle2, ChevronDown, ChevronUp } from 'lucide-react';
import { useEffect, useState } from 'react';
import { previewTileUrlPath, type DatasetValidationResult } from '../map-engine/core/DatasetValidator';
import type { TileSetDescriptor, TileOriginConvention } from '../map-engine/core/types';

export type DatasetPresetId = 'vicebound' | 'synthetic';

export interface DatasetConfigPanelProps {
  isOpen: boolean;
  onClose: () => void;
  activePreset: DatasetPresetId;
  onSelectPreset: (preset: DatasetPresetId) => void;
  descriptor: TileSetDescriptor;
  onUpdateDescriptor: (next: TileSetDescriptor) => void;
}

export function DatasetConfigPanel({
  isOpen,
  onClose,
  activePreset,
  onSelectPreset,
  descriptor,
  onUpdateDescriptor,
}: DatasetConfigPanelProps) {
  const [draft, setDraft] = useState<TileSetDescriptor>(() => ({ ...descriptor }));
  const [isCollapsed, setIsCollapsed] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setDraft({
        ...descriptor,
        tileIndexOffset: descriptor.tileIndexOffset
          ? { ...descriptor.tileIndexOffset }
          : { x: 0, y: 0 },
      });
    }
  }, [isOpen, descriptor]);

  if (!isOpen) return null;

  const offset = draft.tileIndexOffset ?? { x: 0, y: 0 };
  const preview = previewTileUrlPath(draft);
  const validation: DatasetValidationResult = preview.validation;

  const handleChange = <K extends keyof TileSetDescriptor>(
    key: K,
    value: TileSetDescriptor[K],
  ) => {
    const next = { ...draft, [key]: value };
    setDraft(next);
  };

  const handleApply = () => {
    if (validation.isValid) {
      onUpdateDescriptor(draft);
    }
  };

  return (
    <>
      {/* Mobile backdrop */}
      <div
        onClick={onClose}
        aria-hidden="true"
        className="fixed inset-0 z-30 bg-black/55 backdrop-blur-[2px] md:hidden"
      />

      <aside
        aria-label="Dataset Configuration panel"
        className={`fixed inset-x-0 bottom-0 z-40 flex flex-col rounded-t-2xl border-t border-white/10 bg-[#12141A] pb-safe shadow-2xl shadow-black/70 transition-all duration-300 md:absolute md:right-4 md:top-16 md:bottom-auto md:w-96 md:rounded-2xl md:border md:border-white/15 ${
          isCollapsed ? 'max-h-[56px]' : 'max-h-[85dvh] md:max-h-[80vh]'
        }`}
      >
        {/* Mobile grab handle */}
        <div className="flex justify-center pt-2.5 md:hidden" aria-hidden="true">
          <div className="h-1 w-10 rounded-full bg-white/15" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2">
            <Settings2 className="h-4 w-4 text-[#E5484D]" strokeWidth={2} />
            <h2 className="font-display text-sm font-semibold text-[#F3F4F6]">
              Dataset Configuration
            </h2>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setIsCollapsed((prev) => !prev)}
              aria-label={isCollapsed ? 'Expand panel' : 'Collapse panel'}
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#949AA8] transition-colors hover:bg-white/10 hover:text-[#F3F4F6]"
            >
              {isCollapsed ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close configuration panel"
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#949AA8] transition-colors hover:bg-white/10 hover:text-[#F3F4F6]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {!isCollapsed && (
          <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-4 text-xs">
            {/* Active Dataset Source Selector */}
            <div>
              <span className="block text-[#949AA8] font-medium mb-1.5">Dataset Source</span>
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#090A0D] p-1 border border-white/10">
                <button
                  type="button"
                  onClick={() => onSelectPreset('vicebound')}
                  className={`min-h-[36px] rounded-md px-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    activePreset === 'vicebound'
                      ? 'bg-[#E5484D] text-white'
                      : 'text-[#949AA8] hover:text-[#F3F4F6]'
                  }`}
                >
                  VICEBOUND (GitHub)
                </button>
                <button
                  type="button"
                  onClick={() => onSelectPreset('synthetic')}
                  className={`min-h-[36px] rounded-md px-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    activePreset === 'synthetic'
                      ? 'bg-[#E5484D] text-white'
                      : 'text-[#949AA8] hover:text-[#F3F4F6]'
                  }`}
                >
                  Synthetic Fallback
                </button>
              </div>
            </div>

            {/* Dataset Name */}
            <div>
              <label className="block text-[#949AA8] font-medium mb-1">Dataset ID</label>
              <input
                type="text"
                value={draft.id}
                onChange={(e) => handleChange('id', e.target.value)}
                className="h-9 w-full rounded-md border border-white/10 bg-[#090A0D] px-3 text-xs text-[#F3F4F6] focus:border-[#E5484D] focus:outline-none"
              />
            </div>

            {/* Tile Size & Zoom Range */}
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[#949AA8] font-medium mb-1">Tile Size</label>
                <input
                  type="number"
                  value={draft.tileWidth}
                  onChange={(e) => handleChange('tileWidth', parseInt(e.target.value) || 256)}
                  className="h-9 w-full rounded-md border border-white/10 bg-[#090A0D] px-2 text-xs text-[#F3F4F6] focus:border-[#E5484D] focus:outline-none tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[#949AA8] font-medium mb-1">Min Zoom</label>
                <input
                  type="number"
                  value={draft.minZoom}
                  onChange={(e) => handleChange('minZoom', parseInt(e.target.value) || 0)}
                  className="h-9 w-full rounded-md border border-white/10 bg-[#090A0D] px-2 text-xs text-[#F3F4F6] focus:border-[#E5484D] focus:outline-none tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[#949AA8] font-medium mb-1">Max Zoom</label>
                <input
                  type="number"
                  value={draft.maxZoom}
                  onChange={(e) => handleChange('maxZoom', parseInt(e.target.value) || 3)}
                  className="h-9 w-full rounded-md border border-white/10 bg-[#090A0D] px-2 text-xs text-[#F3F4F6] focus:border-[#E5484D] focus:outline-none tabular-nums"
                />
              </div>
            </div>

            {/* Image Format & Origin Convention */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[#949AA8] font-medium mb-1">Image Format</label>
                <select
                  value={draft.imageFormat ?? 'png'}
                  onChange={(e) => handleChange('imageFormat', e.target.value)}
                  className="h-9 w-full rounded-md border border-white/10 bg-[#090A0D] px-2 text-xs text-[#F3F4F6] focus:border-[#E5484D] focus:outline-none"
                >
                  <option value="png">PNG</option>
                  <option value="jpg">JPG</option>
                  <option value="webp">WebP</option>
                  <option value="gif">GIF</option>
                </select>
              </div>
              <div>
                <label className="block text-[#949AA8] font-medium mb-1">Origin Convention</label>
                <select
                  value={draft.origin}
                  onChange={(e) => handleChange('origin', e.target.value as TileOriginConvention)}
                  className="h-9 w-full rounded-md border border-white/10 bg-[#090A0D] px-2 text-xs text-[#F3F4F6] focus:border-[#E5484D] focus:outline-none"
                >
                  <option value="top-left">Top-Left (XYZ)</option>
                  <option value="bottom-left">Bottom-Left (TMS)</option>
                </select>
              </div>
            </div>

            {/* Tile Index Offset X & Y */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[#949AA8] font-medium mb-1">
                  Tile Offset X (Max Zoom)
                </label>
                <input
                  type="number"
                  step={1}
                  value={offset.x}
                  onChange={(e) => {
                    const parsed = Number(e.target.value);
                    handleChange('tileIndexOffset', {
                      x: Number.isFinite(parsed) ? parsed : 0,
                      y: offset.y,
                    });
                  }}
                  className="h-9 w-full rounded-md border border-white/10 bg-[#090A0D] px-2 text-xs font-mono text-[#F3F4F6] focus:border-[#E5484D] focus:outline-none tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[#949AA8] font-medium mb-1">
                  Tile Offset Y (Max Zoom)
                </label>
                <input
                  type="number"
                  step={1}
                  value={offset.y}
                  onChange={(e) => {
                    const parsed = Number(e.target.value);
                    handleChange('tileIndexOffset', {
                      x: offset.x,
                      y: Number.isFinite(parsed) ? parsed : 0,
                    });
                  }}
                  className="h-9 w-full rounded-md border border-white/10 bg-[#090A0D] px-2 text-xs font-mono text-[#F3F4F6] focus:border-[#E5484D] focus:outline-none tabular-nums"
                />
              </div>
            </div>

            {/* Base URL */}
            <div>
              <label className="block text-[#949AA8] font-medium mb-1">Base URL</label>
              <input
                type="text"
                value={draft.baseUrl ?? ''}
                onChange={(e) => handleChange('baseUrl', e.target.value)}
                placeholder="(local or remote URL)"
                className="h-9 w-full rounded-md border border-white/10 bg-[#090A0D] px-3 text-xs font-mono text-[#F3F4F6] focus:border-[#E5484D] focus:outline-none"
              />
            </div>

            {/* Directory Pattern & Filename Pattern */}
            <div>
              <label className="block text-[#949AA8] font-medium mb-1">Directory Pattern</label>
              <input
                type="text"
                value={draft.directoryPattern ?? '{z}/{x}'}
                onChange={(e) => handleChange('directoryPattern', e.target.value)}
                className="h-9 w-full rounded-md border border-white/10 bg-[#090A0D] px-3 text-xs font-mono text-[#F3F4F6] focus:border-[#E5484D] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[#949AA8] font-medium mb-1">Filename Pattern</label>
              <input
                type="text"
                value={draft.filenamePattern ?? '{y}.{ext}'}
                onChange={(e) => handleChange('filenamePattern', e.target.value)}
                className="h-9 w-full rounded-md border border-white/10 bg-[#090A0D] px-3 text-xs font-mono text-[#F3F4F6] focus:border-[#E5484D] focus:outline-none"
              />
            </div>

            {/* Resolved URL Preview */}
            <div className="rounded-lg border border-white/10 bg-[#090A0D] p-3">
              <span className="block text-[11px] font-medium text-[#949AA8] mb-1">
                Resolved Sample Tile URL (Z{preview.coord.z} X{preview.coord.x} Y{preview.coord.y}):
              </span>
              <code className="block font-mono text-[11px] text-[#38BDF8] break-all">
                {preview.url || '(empty URL)'}
              </code>
            </div>

            {/* Validation Feedback */}
            {validation.isValid ? (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-emerald-400">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Configuration descriptor is valid.</span>
              </div>
            ) : (
              <div className="flex flex-col gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-red-400">
                <div className="flex items-center gap-2 font-medium">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>Validation Errors ({validation.errors.length}):</span>
                </div>
                <ul className="list-disc pl-5 text-[11px] space-y-0.5 text-red-300">
                  {validation.errors.map((err) => (
                    <li key={err.field}>
                      <strong className="font-mono">{err.field}:</strong> {err.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Apply Button */}
            <button
              type="button"
              disabled={!validation.isValid}
              onClick={handleApply}
              className="mt-2 h-10 w-full rounded-lg bg-[#E5484D] font-medium text-white transition-colors hover:bg-[#d43b40] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Apply Configuration
            </button>
          </div>
        )}
      </aside>
    </>
  );
}
