/** Loading text for a pane that is visible on first paint (matches the `role="status"` pattern of the map's route step). */
export function PaneFallback() {
  return (
    <p role="status" className="p-3 text-sm text-neutral-400">
      불러오는 중…
    </p>
  );
}
