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
  win: { target: [{ target: 'nsis', arch: ['x64'] }] },
  nsis: { oneClick: true, perMachine: false, artifactName: 'ContentOS-Setup.${ext}', deleteAppDataOnUninstall: false }
};
