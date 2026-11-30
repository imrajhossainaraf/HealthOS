// Executive light & dark ambient canvas (zero loud blobs).
export default function AppBackground() {
  return (
    <div aria-hidden className="app-canvas fixed inset-0 -z-10 overflow-hidden">
      <div className="app-canvas-wash absolute inset-0" />
    </div>
  );
}
