// Bauplan für electron-builder: was in die App kommt und welcher Installer entsteht.
// Die Versionsnummer kommt aus der package.json im Hauptordner.
export default {
  appId: 'de.contentos.app',
  productName: 'ContentOS',
  directories: { app: '..', output: 'fertig', buildResources: 'build' },
  files: ['package.json', 'app/**/*', 'src/**/*', 'supabase/schema.sql', 'desktop/main.js'],
  extraMetadata: { main: 'desktop/main.js' },
  // Die Dateien bleiben einzeln lesbar, damit Claude src/mcp.js direkt starten kann
  asar: false,
  npmRebuild: false,
  electronLanguages: ['de', 'en-US'],
  // Eine Datei für Apple-Chips und Intel. Ohne Apple-Entwicklerkonto bekommt die App nur eine einfache Signatur ohne Namen.
  // Ganz ohne würde der Mac sie als „beschädigt“ ablehnen, so lässt sie sich in den Systemeinstellungen freigeben
  mac: { target: [{ target: 'dmg', arch: ['universal'] }], category: 'public.app-category.video', identity: '-', hardenedRuntime: false,
    extendInfo: { NSCameraUsageDescription: 'ContentOS nimmt damit deine Videos auf.', NSMicrophoneUsageDescription: 'ContentOS nimmt damit den Ton zu deinen Videos auf.' } },
  dmg: { artifactName: 'ContentOS-Mac.${ext}', title: 'ContentOS' },
  win: { target: [{ target: 'nsis', arch: ['x64'] }] },
  nsis: { oneClick: true, perMachine: false, artifactName: 'ContentOS-Setup.${ext}', deleteAppDataOnUninstall: false }
};
