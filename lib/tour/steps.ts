import type { TranslationKey } from "@/lib/i18n";

export const TOUR_KEYS = [
  "welcome",
  "sidebar",
  "dashboard",
  "tutor",
  "studio",
  "explorer",
  "concept-bridge",
  "library",
  "settings",
  "teacher-insights",
] as const;

export type TourKey = (typeof TOUR_KEYS)[number];

export interface TourStepDef {
  id: string;
  /** Optional CSS selector to spotlight. If missing or hidden, step renders centered cleanly. */
  selector?: string;
  titleKey: TranslationKey;
  bodyKey: TranslationKey;
}

export const STUDENT_REPLAY_PAGES: Array<{
  key: TourKey;
  labelKey: TranslationKey;
  href: string;
}> = [
  { key: "sidebar", labelKey: "tour.page.sidebar", href: "/dashboard" },
  { key: "dashboard", labelKey: "tour.page.dashboard", href: "/dashboard" },
  { key: "tutor", labelKey: "tour.page.tutor", href: "/tutor" },
  { key: "studio", labelKey: "tour.page.studio", href: "/studio" },
  { key: "explorer", labelKey: "tour.page.explorer", href: "/explorer" },
  { key: "concept-bridge", labelKey: "tour.page.bridge", href: "/concept-bridge" },
  { key: "library", labelKey: "tour.page.library", href: "/library" },
  { key: "settings", labelKey: "tour.page.settings", href: "/settings" },
];

export function pathnameToTourKey(pathname: string): TourKey | null {
  if (pathname === "/dashboard") return "dashboard";
  if (pathname === "/tutor" || pathname.startsWith("/tutor/")) return "tutor";
  if (pathname === "/studio" || pathname.startsWith("/studio/")) return "studio";
  if (pathname === "/explorer" || pathname.startsWith("/explorer/")) return "explorer";
  if (pathname === "/concept-bridge" || pathname.startsWith("/concept-bridge/")) {
    return "concept-bridge";
  }
  if (pathname === "/library" || pathname.startsWith("/library/")) return "library";
  if (pathname === "/settings" || pathname.startsWith("/settings/")) return "settings";
  if (pathname === "/teacher/insights") return "teacher-insights";
  return null;
}

export const TOUR_STEPS: Record<TourKey, TourStepDef[]> = {
  welcome: [
    {
      id: "welcome-intro",
      titleKey: "tour.welcome.title",
      bodyKey: "tour.welcome.body",
    },
  ],
  sidebar: [
    {
      id: "sidebar-dashboard",
      selector: 'aside a[href="/dashboard"]',
      titleKey: "tour.sidebar.dashboard.title",
      bodyKey: "tour.sidebar.dashboard.body",
    },
    {
      id: "sidebar-study",
      selector: 'aside a[href="/tutor"]',
      titleKey: "tour.sidebar.tutor.title",
      bodyKey: "tour.sidebar.tutor.body",
    },
    {
      id: "sidebar-visual",
      selector: 'aside a[href="/explorer"]',
      titleKey: "tour.sidebar.explorer.title",
      bodyKey: "tour.sidebar.explorer.body",
    },
    {
      id: "sidebar-library",
      selector: 'aside a[href="/library"]',
      titleKey: "tour.sidebar.library.title",
      bodyKey: "tour.sidebar.library.body",
    },
  ],
  dashboard: [
    {
      id: "dash-tabs",
      selector: '[role="tablist"][aria-label="Study material input type"]',
      titleKey: "tour.dashboard.tabs.title",
      bodyKey: "tour.dashboard.tabs.body",
    },
    {
      id: "dash-lang",
      selector: '[role="group"][aria-label="Summary language"]',
      titleKey: "tour.dashboard.lang.title",
      bodyKey: "tour.dashboard.lang.body",
    },
    {
      id: "dash-tracker",
      selector: "main section:last-of-type",
      titleKey: "tour.dashboard.tracker.title",
      bodyKey: "tour.dashboard.tracker.body",
    },
  ],
  tutor: [
    {
      id: "tutor-doc",
      selector: "main select",
      titleKey: "tour.tutor.doc.title",
      bodyKey: "tour.tutor.doc.body",
    },
    {
      id: "tutor-input",
      selector: "main textarea",
      titleKey: "tour.tutor.input.title",
      bodyKey: "tour.tutor.input.body",
    },
    {
      id: "tutor-submit",
      selector: 'main button[type="submit"]',
      titleKey: "tour.tutor.submit.title",
      bodyKey: "tour.tutor.submit.body",
    },
  ],
  studio: [
    {
      id: "studio-list",
      selector: "main select, main a[href^='/studio/']",
      titleKey: "tour.studio.list.title",
      bodyKey: "tour.studio.list.body",
    },
    {
      id: "studio-actions",
      selector: "main a[href^='/explorer'], main a[href^='/tutor']",
      titleKey: "tour.studio.actions.title",
      bodyKey: "tour.studio.actions.body",
    },
  ],
  explorer: [
    {
      id: "explorer-picker",
      selector: "#diagram-document-picker",
      titleKey: "tour.explorer.picker.title",
      bodyKey: "tour.explorer.picker.body",
    },
    {
      id: "explorer-saved",
      selector: "main a[href^='/explorer/']",
      titleKey: "tour.explorer.saved.title",
      bodyKey: "tour.explorer.saved.body",
    },
  ],
  "concept-bridge": [
    {
      id: "bridge-input",
      selector: "main form input",
      titleKey: "tour.bridge.input.title",
      bodyKey: "tour.bridge.input.body",
    },
    {
      id: "bridge-selects",
      selector: "main form select",
      titleKey: "tour.bridge.selects.title",
      bodyKey: "tour.bridge.selects.body",
    },
    {
      id: "bridge-map",
      selector: 'section[aria-label="Concept term map"]',
      titleKey: "tour.bridge.map.title",
      bodyKey: "tour.bridge.map.body",
    },
  ],
  library: [
    {
      id: "library-search",
      selector: 'main input[type="search"]',
      titleKey: "tour.library.search.title",
      bodyKey: "tour.library.search.body",
    },
    {
      id: "library-tabs",
      selector: 'main [role="tablist"]',
      titleKey: "tour.library.tabs.title",
      bodyKey: "tour.library.tabs.body",
    },
    {
      id: "library-log",
      selector: "#learning-log",
      titleKey: "tour.library.log.title",
      bodyKey: "tour.library.log.body",
    },
  ],
  settings: [
    {
      id: "settings-profile",
      selector: "main form",
      titleKey: "tour.settings.profile.title",
      bodyKey: "tour.settings.profile.body",
    },
    {
      id: "settings-help",
      selector: "#help-and-guide",
      titleKey: "tour.settings.help.title",
      bodyKey: "tour.settings.help.body",
    },
  ],
  "teacher-insights": [
    {
      id: "teacher-summary",
      selector: "main section, main .grid",
      titleKey: "tour.teacher.summary.title",
      bodyKey: "tour.teacher.summary.body",
    },
    {
      id: "teacher-cluster",
      selector: "main button",
      titleKey: "tour.teacher.cluster.title",
      bodyKey: "tour.teacher.cluster.body",
    },
    {
      id: "teacher-privacy",
      selector: "main",
      titleKey: "tour.teacher.privacy.title",
      bodyKey: "tour.teacher.privacy.body",
    },
  ],
};
