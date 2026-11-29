import type { PanelAction, PanelTab } from "./control-panel-model";

const PHONE =
  "M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1";

/**
 * One path per icon, drawn for a 24 by 24 grid with a rounded 1.8 stroke and no
 * fill. The record types make a missing icon a type error.
 */
export const ACTION_ICONS: Record<PanelAction, string> = {
  start: "M8 5.5v13l10-6.5z",
  stop: "M7 7h10v10H7z",
  restart: "M19 12a7 7 0 1 1-2.1-5M19 4v4h-4",
  web: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18",
  serviceLogs: "M5 6h14M5 10h14M5 14h9M5 18h12",
  toggleReload: "M13 3 5 13h6l-1 8 8-10h-6z",
  serviceReload: "M9 6v12M15 6v12",
  scan: "M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13M15.5 15.5 20 20",
  generateManifest: "M13 3H6v18h12V8zM13 3v5h5M12 11v6M9 14h6",
  review:
    "M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5",
  android: `${PHONE}M9.5 12l2 2 3.5-4`,
  bootAvd: "M12 4v8M7.8 6.8a7 7 0 1 0 8.4 0",
  createAvd: `${PHONE}M12 9v6M9 12h6`,
  listAvds: "M9 7h11M9 12h11M9 17h11M4.5 7h.01M4.5 12h.01M4.5 17h.01",
  androidImages: "m12 3 9 5-9 5-9-5zM3 13l9 5 9-5",
  buildAndroid:
    "M14.5 5.5a4 4 0 0 0-5 5L4 16v4h4l5.5-5.5a4 4 0 0 0 5-5L16 12l-4-4z",
  deployAndroid: "M12 4v11M7.5 10.5 12 15l4.5-4.5M5 20h14",
  androidSmartReload:
    "M5 11a7 7 0 0 1 12-4.5M19 13a7 7 0 0 1-12 4.5M17 3v4h-4M7 21v-4h4",
  androidLiveView: "M4 5h16v11H4zM9 20h6M10 8.5v4l3.5-2z",
  androidSnapshot:
    "M4 8h3l2-2.5h6L17 8h3v11H4zM12 10.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6",
  androidSaveScreenshot: "M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6",
  androidNavigate: "M15 6l-6 6 6 6",
  androidExternalViewer: "M14 4h6v6M20 4l-8 8M18 14v6H4V6h6",
  androidFollowLogcat: "M3 12h4l3-7 4 14 3-7h4",
  androidLogcat: "M4 5h16v14H4zM7 9l3 3-3 3M12.5 15h4.5",
  inspectDatabase:
    "M12 3c4.4 0 8 1.3 8 3s-3.6 3-8 3-8-1.3-8-3 3.6-3 8-3M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3",
  databaseCredentials: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3M12 14.5v2",
  composePull:
    "M7 18a4.5 4.5 0 0 1-.5-9 6 6 0 0 1 11.6 1.5A3.8 3.8 0 0 1 17 18M12 11v8M9 16l3 3 3-3",
  doctor: "M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6zM12 8.5v6M9 11.5h6",
  exportDiagnostics: "M13 3H6v18h12V8zM13 3v5h5M9 13h6M9 17h6",
};

export const TAB_ICONS: Record<PanelTab, string> = {
  project: "M4 6h6l2 2h8v11H4z",
  android: `${PHONE}M11 18h2`,
  data: ACTION_ICONS.inspectDatabase,
  help: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01",
};
