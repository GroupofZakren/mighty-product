import { X } from 'lucide-react';

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-[#1c080d]/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-title"
      onClick={onCancel}
    >
      <div
        className="animate-modal-in relative w-full max-w-md border border-[#e5dbd0] bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onCancel}
          aria-label="Close dialog"
          className="absolute right-4 top-4 p-1 text-[#6f5e5b] transition-colors hover:text-[#231518]"
        >
          <X size={18} />
        </button>
        <h3 id="confirm-title" className="font-display text-2xl font-semibold text-[#3b0a16]">
          {title}
        </h3>
        <p className="mt-2 text-sm leading-relaxed text-[#6f5e5b]">{description}</p>
        <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="border border-[#e5dbd0] px-4 py-2 text-xs font-medium text-[#231518] transition-colors hover:bg-[#f3ede5]"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-4 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90 ${
              destructive ? 'bg-[#9b2226]' : 'bg-[#3b0a16]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
