'use strict';

(function exposeFileMatcher(root) {
  function findOriginalVariant(target, hash) {
    if (target.originalSha256 === hash) return target;
    return (target.sourceVariants || []).find(variant => variant.originalSha256 === hash);
  }
  function matchesSourceSize(target, size) {
    return size === target.originalSize || (target.sourceVariants || []).some(variant => variant.originalSize === size);
  }
  function findCompleteSourceRoot(targets, files, directFolder) {
    if (!targets.length) return null;
    const sourceKey = target => {
      const path = (target.sourcePath || target.path).toUpperCase();
      return directFolder && path.startsWith(`${directFolder.toUpperCase()}/`) ? path.slice(directFolder.length + 1) : path;
    };
    const paths = new Set(files.map(entry => entry.path.toUpperCase()));
    const first = sourceKey(targets[0]);
    const roots = new Set();
    for (const path of paths) {
      if (path === first) roots.add('');
      else if (path.endsWith(`/${first}`)) roots.add(path.slice(0, -first.length));
    }
    const complete = [...roots].filter(prefix => targets.every(target => paths.has(prefix + sourceKey(target))));
    if (complete.includes('')) return '';
    return complete.length === 1 ? complete[0] : null;
  }
  async function matchMissingTargetsByHash(targets, files, digest) {
    const claimed = new Set(targets.map((item) => item.file).filter(Boolean));
    for (const item of targets) {
      if (item.file) continue;
      const matches = [];
      for (const { file } of files) {
        if (claimed.has(file) || (!matchesSourceSize(item.target, file.size) && file.size !== item.target.patchedSize)) continue;
        const hash = await digest(file);
        if (findOriginalVariant(item.target, hash) || hash === item.target.patchedSha256) matches.push(file);
      }
      if (matches.length === 1) {
        item.file = matches[0];
        item.matchedByHash = true;
        claimed.add(matches[0]);
      } else if (matches.length > 1) {
        item.ambiguous = true;
      }
    }
  }

  root.FileMatcher = { matchMissingTargetsByHash, findCompleteSourceRoot, findOriginalVariant, matchesSourceSize };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.FileMatcher;
})(typeof window !== 'undefined' ? window : globalThis);
