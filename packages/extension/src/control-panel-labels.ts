import { selectedLanguage, t } from "./language";
import type { PanelLabels } from "./control-panel-html";

/**
 * The words of the Control Panel, in the selected language. Actions are named
 * by what the person gets, not by the tool that does it.
 */
export function panelLabels(): PanelLabels {
  const action = (name: string, hint: string) => ({ name, hint });
  return {
    brand: "Vivativo",
    language: t("Language"),
    languageAuto: t("Automatic (VS Code language)"),
    selectedLanguage: selectedLanguage(),
    detach: t("Open in a new window"),
    detachHint: t("Use the editor tab to bring the panel back."),
    noProject: t("No project open"),
    nextEyebrow: t("Your next step"),
    live: t("Live"),
    progress: t("Project progress"),
    stages: [t("Set up"), t("Start"), t("Running")],
    services: t("Your services"),
    noServices: t(
      "Nothing is running. Services appear here when you start the project.",
    ),
    devices: t("Emulators"),
    noDevices: t("No emulator chosen yet."),
    views: t("Open right now"),
    profile: t("Active profile"),
    androidReload: t("Android auto-update"),
    tabs: {
      project: t("Project"),
      android: "Android",
      data: t("Databases"),
      help: t("Help"),
    },
    groups: {
      run: action(t("Run"), t("Start, stop and look at your project.")),
      reload: action(
        t("Automatic reload"),
        t("Restart only what changed when you save."),
      ),
      setup: action(
        t("Setup"),
        t("Tell Vivativo how your project starts. Nothing here runs it."),
      ),
      emulator: action(
        t("1. Emulator"),
        t("Choose the virtual phone you will work with."),
      ),
      app: action(t("2. Your app"), t("Build it and put it on the emulator.")),
      screen: action(t("3. Screen"), t("See and control the emulator.")),
      logs: action(t("4. App messages"), t("Find out what your app reports.")),
      database: action(
        t("Your databases"),
        t("Local connections. Vivativo never changes or deletes your data."),
      ),
      support: action(
        t("Something not working?"),
        t("Find the cause and prepare a report."),
      ),
    },
    actions: {
      start: action(
        t("Start project"),
        t("You review the commands before they run."),
      ),
      stop: action(t("Stop"), t("Ends only what Vivativo started.")),
      restart: action(t("Restart a service"), t("Choose one and restart it.")),
      web: action(t("View website"), t("Inside VS Code or in your browser.")),
      serviceLogs: action(
        t("View logs"),
        t("What your services printed, in order."),
      ),
      toggleReload: action(
        t("Turn on automatic reload"),
        t("Saving a file restarts the affected service."),
      ),
      serviceReload: action(
        t("Pause one service"),
        t("Pause or resume its reload."),
      ),
      scan: action(
        t("Analyze project"),
        t("Detects what your project uses. Runs nothing."),
      ),
      generateManifest: action(
        t("Create configuration"),
        t("A draft of vivativo.yaml for you to review and save."),
      ),
      review: action(
        t("Preview what will run"),
        t("Commands and order, without starting."),
      ),
      android: action(
        t("Choose emulator"),
        t("Among the ones already running."),
      ),
      bootAvd: action(
        t("Start emulator"),
        t("Turn on one you already created."),
      ),
      createAvd: action(
        t("Create emulator"),
        t("From an Android image you installed."),
      ),
      listAvds: action(t("See my emulators"), t("The ones installed here.")),
      androidImages: action(
        t("Check Android images"),
        t("Whether an installed version fits your app."),
      ),
      buildAndroid: action(t("Build app"), t("With your project's Gradle.")),
      deployAndroid: action(
        t("Install and open app"),
        t("Keeps the data the app already has."),
      ),
      androidSmartReload: action(
        t("Turn on Android auto-update"),
        t("Saving rebuilds and reinstalls the app."),
      ),
      androidLiveView: action(
        t("Live screen"),
        t("Watch or touch the emulator here. Experimental."),
      ),
      androidSnapshot: action(
        t("Take a picture"),
        t("Shows the screen in VS Code."),
      ),
      androidSaveScreenshot: action(
        t("Save a screenshot"),
        t("In the emulator's gallery."),
      ),
      androidNavigate: action(
        t("Back, Home or Recents"),
        t("Press a system button."),
      ),
      androidExternalViewer: action(
        t("Open in scrcpy"),
        t("Uses the program you installed."),
      ),
      androidFollowLogcat: action(
        t("Follow app messages"),
        t("Shows them as they happen."),
      ),
      androidLogcat: action(
        t("Get recent messages"),
        t("Up to the last 200 lines."),
      ),
      inspectDatabase: action(
        t("View structure"),
        t("Table and collection names. No records are read."),
      ),
      databaseCredentials: action(
        t("Database passwords"),
        t("Kept in VS Code's secure storage."),
      ),
      composePull: action(
        t("Download Docker image"),
        t("Only after you approve its name."),
      ),
      doctor: action(
        t("Check my computer"),
        t("Reviews your Android tools and explains how to fix them."),
      ),
      exportDiagnostics: action(
        t("Prepare a report"),
        t("Hides secrets. You review it before sharing."),
      ),
    },
    toggled: {
      toggleReload: t("Turn off automatic reload"),
      androidSmartReload: t("Turn off Android auto-update"),
      androidFollowLogcat: t("Stop following messages"),
      androidExternalViewer: t("Close scrcpy"),
    },
    reasons: {
      restricted: t("Trust this folder to use it."),
      noFolder: t("Open a project folder first."),
      noConfig: t("Create the configuration first."),
      alreadyRunning: t("The project is already running."),
      notRunning: t("Start the project first."),
      nothingToStop: t("Nothing is running."),
      reloadOn: t("Turn off automatic reload first."),
      reloadOff: t("Turn on automatic reload first."),
      noRun: t("Start the project to get logs."),
      noWeb: t("No service declares a web address."),
      noEmulator: t("Choose an emulator first."),
      managedEmulator: t("Vivativo already started an emulator."),
    },
    next: {
      openFolder: {
        title: t("Open your project"),
        body: t(
          "Use File, then Open Folder. Vivativo works with the folder open in VS Code.",
        ),
      },
      restricted: {
        title: t("Explore safely"),
        body: t(
          "This folder is not trusted, so nothing can run. You can analyze it; trust it in VS Code to start it.",
        ),
      },
      configure: {
        title: t("Set up your project"),
        body: t(
          "Vivativo needs to know how your project starts. It writes a draft; you review it and save it as vivativo.yaml.",
        ),
      },
      start: {
        title: t("Ready to start"),
        body: t(
          "You will see every command and approve it before anything runs.",
        ),
      },
      starting: {
        title: t("Starting your project"),
        body: t(
          "Waiting for every service to be ready. You can stop at any time.",
        ),
      },
      attention: {
        title: t("A service needs attention"),
        body: t("Open the logs to see what happened."),
      },
      running: {
        title: t("Your project is running"),
        body: t(
          "Everything is ready. Stop it when you finish; only what Vivativo started is closed.",
        ),
      },
    },
  };
}
