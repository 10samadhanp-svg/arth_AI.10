import { OfflineView } from "@/components/features/offline/offline-view";

// Pure static page with zero server user data or auth redirects so it opens offline.
export default function OfflinePage() {
  return <OfflineView />;
}
