import { computeSnapBounds, useWindowStore } from '../../os/store/useWindowStore';

export function SnapPreviewOverlay() {
  const activeSnapPreview = useWindowStore((s) => s.activeSnapPreview);
  if (!activeSnapPreview) return null;

  const bounds = computeSnapBounds(activeSnapPreview);
  return (
    <div
      className="snap-preview-ghost"
      style={{
        left: bounds.x,
        top: bounds.y,
        width: bounds.width,
        height: bounds.height,
      }}
    />
  );
}
