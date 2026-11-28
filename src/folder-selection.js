'use strict';

(function exposeFolderSelection(root) {
  function selectAvailableTargets(manifest, fileEntries, folderName) {
    if (!manifest.optionalFolders?.length) return { targets: manifest.targets, directFolder: null };
    const folders = manifest.optionalFolders.map((name) => name.toLocaleUpperCase('en-US'));
    const selectedName = folderName.toLocaleUpperCase('en-US');
    const directFolder = folders.includes(selectedName) ? selectedName : null;
    const present = new Set();
    for (const { path } of fileEntries) {
      const first = path.split('/')[0].toLocaleUpperCase('en-US');
      if (folders.includes(first)) present.add(first);
    }
    if (directFolder) present.add(directFolder);
    const targets = manifest.targets.filter((target) => present.has(target.path.split('/')[0].toLocaleUpperCase('en-US')));
    return { targets, directFolder };
  }

  root.FolderSelection = { selectAvailableTargets };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.FolderSelection;
})(typeof window !== 'undefined' ? window : globalThis);
