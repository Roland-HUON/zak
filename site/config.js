/* Official project URLs: the only place to change if the repository moves or a build is renamed
   (the pages also carry these links in their HTML, for visitors without JavaScript). */
(() => {
  const repo = 'https://github.com/guillaumevergano/zak';
  // Stable file names (electron-builder.yml → artifactName): always the latest release.
  const latest = file => `${repo}/releases/latest/download/${file}`;
  window.ZAK_CONFIG = {
    githubUrl: repo,
    downloadUrl: `${repo}/releases/latest`,
    downloads: {
      macArm: latest('Zak-mac-arm64.dmg'),
      macIntel: latest('Zak-mac-x64.dmg'),
      win: latest('Zak-Setup-x64.exe')
    }
  };
})();
