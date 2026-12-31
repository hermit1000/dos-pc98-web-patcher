'use strict';

let games = [];

async function loadJson(url) {
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`데이터를 불러오지 못했습니다: ${url} (${response.status})`);
  return response.json();
}

function escapeHtml(value) {
  return String(value).replace(/[&<>'"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[char]);
}

function gameCard(game, index) {
  return `<a class="game-card" href="patcher.html?game=${encodeURIComponent(game.id)}" style="--delay:${index * 55}ms">
    <div class="card-art palette-${escapeHtml(game.palette)}${game.cover ? ' has-cover' : ''}">
      ${game.cover ? `<img src="${escapeHtml(game.cover)}" alt="${escapeHtml(game.title)} 타이틀 화면" loading="lazy">` : ''}
      <span class="card-platform">${escapeHtml(game.platform)}</span>
      <b>${escapeHtml(game.mark)}</b>
      <span class="card-year">${escapeHtml(game.year)}</span>
    </div>
    <div class="card-body">
      <div class="card-kicker"><span>${escapeHtml(game.genre)}</span><span>${escapeHtml(game.status)}</span></div>
      <h3>${escapeHtml(game.title)}</h3>
      <p class="card-original-title">${escapeHtml(game.originalTitle)}</p>
      <p class="card-developer">${escapeHtml(game.developer || '')}</p>
      <div class="card-footer"><span>${escapeHtml(game.version)}</span><span>패치 페이지로 <b>↗</b></span></div>
    </div>
  </a>`;
}

function initializeCatalog() {
  const grid = document.querySelector('#game-grid');
  const search = document.querySelector('#search-input');
  const sortSelect = document.querySelector('#sort-select');
  const genreFilter = document.querySelector('#genre-filter');
  const developerFilter = document.querySelector('#developer-filter');
  for (const [select, field] of [[genreFilter, 'genre'], [developerFilter, 'developer']]) {
    const values = [...new Set(games.map(game => game[field]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko'));
    for (const value of values) select.add(new Option(value, value));
  }
  const filters = [...document.querySelectorAll('.filter-button')];
  const empty = document.querySelector('#empty-state');
  const resultCount = document.querySelector('#result-count');
  let platform = 'all';

  document.querySelector('#game-count').textContent = games.length;

  function render() {
    const query = search.value.trim().toLocaleLowerCase('ko');
    const visible = games.filter((game) => {
      const matchesPlatform = platform === 'all' || game.platform === platform;
      const haystack = `${game.title} ${game.originalTitle} ${game.englishTitle || ''} ${game.developer || ''} ${game.genre}`.toLocaleLowerCase('ko');
      const matchesGenre = !genreFilter.value || game.genre === genreFilter.value;
      const matchesDeveloper = !developerFilter.value || game.developer === developerFilter.value;
      return matchesPlatform && matchesGenre && matchesDeveloper && haystack.includes(query);
    });
    const sorters = {
      released: (a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title, 'ko'),
      title: (a, b) => a.title.localeCompare(b.title, 'ko'),
      year: (a, b) => Number(b.year) - Number(a.year) || a.title.localeCompare(b.title, 'ko'),
      platform: (a, b) => a.platform.localeCompare(b.platform, 'en') || a.title.localeCompare(b.title, 'ko')
    };
    visible.sort(sorters[sortSelect.value] || sorters.released);
    grid.innerHTML = visible.map(gameCard).join('');
    empty.hidden = visible.length !== 0;
    resultCount.textContent = `${visible.length} / ${games.length} TITLES`;
  }

  search.addEventListener('input', render);
  sortSelect.addEventListener('change', render);
  genreFilter.addEventListener('change', render);
  developerFilter.addEventListener('change', render);
  filters.forEach((button) => button.addEventListener('click', () => {
    platform = button.dataset.platform;
    filters.forEach((item) => item.classList.toggle('active', item === button));
    render();
  }));
  render();
}

function normalizeRelativePath(value) {
  const normalized = String(value).replaceAll('\\', '/');
  if (!normalized || /[:\x00-\x1f\x7f]/.test(normalized) || normalized.startsWith('/') || normalized.split('/').some((part) => !part || part === '..' || part === '.')) {
    throw new Error(`안전하지 않은 상대 경로입니다: ${value}`);
  }
  return normalized;
}

async function sha256(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((value) => value.toString(16).padStart(2, '0')).join('');
}

function validateManifest(manifest) {
  if (!manifest || manifest.format !== 'folder-patch-v1' || !Array.isArray(manifest.targets)) throw new Error('지원하지 않는 패치 manifest입니다.');
  if (manifest.matchByHash !== undefined && typeof manifest.matchByHash !== 'boolean') throw new Error('파일 해시 검색 설정이 잘못되었습니다.');
  if (manifest.optionalFolders !== undefined) {
    if (!Array.isArray(manifest.optionalFolders) || !manifest.optionalFolders.length || manifest.optionalFolders.some((name) => typeof name !== 'string' || !/^[A-Za-z0-9_-]+$/.test(name))) throw new Error('선택 폴더 설정이 잘못되었습니다.');
    if (new Set(manifest.optionalFolders.map((name) => name.toLocaleUpperCase('en-US'))).size !== manifest.optionalFolders.length) throw new Error('선택 폴더 이름이 중복되었습니다.');
    if (manifest.targets.some((target) => !manifest.optionalFolders.some((name) => target.path.split('/')[0].toLocaleUpperCase('en-US') === name.toLocaleUpperCase('en-US')))) throw new Error('선택 폴더 밖에 패치 대상이 있습니다.');
  }
  const paths = new Set();
  for (const target of manifest.targets) {
    target.path = normalizeRelativePath(target.path);
    target.patch = normalizeRelativePath(target.patch);
    if (target.sourcePath) target.sourcePath = normalizeRelativePath(target.sourcePath);
    const key = target.path.toLocaleUpperCase('en-US');
    if (paths.has(key)) throw new Error(`중복 패치 대상입니다: ${target.path}`);
    paths.add(key);
    if (!/^[a-f0-9]{64}$/.test(target.originalSha256) || !/^[a-f0-9]{64}$/.test(target.patchedSha256)) throw new Error(`SHA-256 정보가 잘못되었습니다: ${target.path}`);
    if (!Number.isSafeInteger(target.originalSize) || !Number.isSafeInteger(target.patchedSize) || target.originalSize < 0 || target.patchedSize < 0) throw new Error(`파일 크기 정보가 잘못되었습니다: ${target.path}`);
    if (target.sourceVariants !== undefined && !Array.isArray(target.sourceVariants)) throw Error('원본 판본 설정이 잘못되었습니다.');
    for (const variant of target.sourceVariants || []) {
      variant.patch = normalizeRelativePath(variant.patch);
      if (!/^[a-f0-9]{64}$/.test(variant.originalSha256) || !Number.isSafeInteger(variant.originalSize) || variant.originalSize < 0) throw Error('원본 판본 정보가 잘못되었습니다.');
    }
  }
  for (const asset of manifest.sharedAssets || []) {
    asset.source = normalizeRelativePath(asset.source);
    asset.outputPath = normalizeRelativePath(asset.outputPath || `_emulator-font/${asset.fileName}`);
    if (!/^[a-f0-9]{64}$/.test(asset.sha256) || !Number.isSafeInteger(asset.size) || asset.size < 0) throw new Error(`공용 에셋 정보가 잘못되었습니다: ${asset.id}`);
  }
  return manifest;
}

function createPatchWorker() {
  const worker = new Worker('src/patch-worker.js');
  let sequence = 0;
  const pending = new Map();
  worker.addEventListener('message', (event) => {
    const request = pending.get(event.data.id);
    if (!request) return;
    pending.delete(event.data.id);
    if (event.data.error) request.reject(new Error(event.data.error));
    else request.resolve(new Uint8Array(event.data.result));
  });
  worker.addEventListener('error', (event) => {
    for (const request of pending.values()) request.reject(new Error(event.message || '패치 작업자 오류입니다.'));
    pending.clear();
  });
  return {
    apply(source, patch, expectedSize) {
      const id = ++sequence;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        worker.postMessage({ id, source, patch, expectedSize }, [source, patch]);
      });
    },
    close() { worker.terminate(); }
  };
}

function downloadBytes(bytes, fileName, type) {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

async function initializeDetail() {
  const requestedId = new URLSearchParams(location.search).get('game');
  const catalogEntry = games.find((item) => item.id === requestedId) || games[0];
  if (!catalogEntry) return;
  const game = catalogEntry.data ? { ...catalogEntry, ...await loadJson(catalogEntry.data) } : catalogEntry;

  document.title = `${game.title} 한국어 패치 — 2KOR LAB`;
  const values = {
    'detail-platform-top': game.platform,
    'detail-platform': game.platform,
    'detail-status': game.status,
    'detail-title': game.title,
    'detail-subtitle': `${game.developer || game.originalTitle} · ${game.platform} · ${game.year}`,
    'detail-version': game.version,
    'detail-date': game.date,
    'detail-release': game.release || game.year,
    'detail-developer': game.developer || '-',
    'detail-original': game.original,
    'detail-story': game.story,
    'art-monogram': game.mark,
    'requirement-platform': game.platform === 'PC-98' ? 'NEC PC-9801 · MS-DOS' : 'IBM PC 호환기종 · MS-DOS',
    'requirement-files': `${game.files}개`
  };
  Object.entries(values).forEach(([id, value]) => { document.querySelector(`#${id}`).textContent = value; });
  document.querySelector('#detail-art').classList.add(`palette-${game.palette}`);
  if (game.koreanTitle || game.originalTitle || game.englishTitle) {
    const titles = document.querySelector('#detail-titles');
    const titleRows = [
      ['KO', game.koreanTitle || game.title],
      ['JP', game.originalTitle],
      ['EN', game.englishTitle]
    ].filter(([, value]) => value);
    titles.innerHTML = titleRows.map(([language, value]) => `<span><b>${language}</b>${escapeHtml(value)}</span>`).join('');
    titles.hidden = false;
  }
  if (game.cover) {
    const detailArt = document.querySelector('#detail-art');
    const detailCover = document.querySelector('#detail-cover');
    detailCover.src = game.cover;
    detailCover.alt = `${game.title} 타이틀 화면`;
    detailArt.classList.add('has-cover');
    detailArt.removeAttribute('aria-hidden');
  }

  if (game.verifiedOriginals?.length) {
    const verified = document.querySelector('#verified-originals');
    if (game.verifiedOriginalsIntro) verified.querySelector('#verified-originals-intro').textContent = game.verifiedOriginalsIntro;
    verified.querySelector('ul').innerHTML = game.verifiedOriginals.map((original) => `<li><span aria-hidden="true">✓</span><code>${escapeHtml(original.label)}</code></li>`).join('');
    verified.hidden = false;
  }
  if (game.screenshots?.length) {
    const screenshotGrid = document.querySelector('#screenshot-grid');
    screenshotGrid.classList.toggle('single', game.screenshots.length === 1);
    screenshotGrid.innerHTML = game.screenshots.map((shot) => `<figure class="screen">
      <img src="${escapeHtml(shot.src)}" alt="${escapeHtml(shot.alt)}" loading="lazy">
      <figcaption>${escapeHtml(shot.caption)}</figcaption>
    </figure>`).join('');
  }
  if (game.credits?.length) {
    const introCredits = document.querySelector('#intro-credits');
    const names = [];
    game.credits.forEach((credit) => {
      credit.name.split(',').map((name) => name.trim()).filter(Boolean).forEach((name) => {
        if (!names.includes(name)) names.push(name);
      });
    });
    introCredits.querySelector('p').textContent = names.join(' · ');
    introCredits.hidden = false;
  }
  const legacyPost = game.references?.find((reference) => reference.type === 'legacy-post');
  if (legacyPost?.url) {
    const originalPostLink = document.querySelector('#original-post-link');
    const url = new URL(legacyPost.url, document.baseURI);
    if (['http:', 'https:'].includes(url.protocol)) {
      originalPostLink.href = url.href;
      originalPostLink.hidden = false;
    }
  }
  const input = document.querySelector('#folder-input');
  const dropZone = document.querySelector('#drop-zone');
  if (game.folderGuide) {
    document.querySelector('#requirement-note').textContent = game.folderGuide;
    document.querySelector('#folder-help').textContent = game.folderGuide;
  }
  if (game.inputFiles?.length) {
    const fileGuide = document.querySelector('#target-file-guide');
    fileGuide.querySelector('ul').innerHTML = game.inputFiles.map((name) => `<li>${escapeHtml(name)}</li>`).join('');
    fileGuide.hidden = false;
  }
  game.installSteps?.forEach((step, index) => {
    const element = document.querySelector(`#install-step-${index + 1}`);
    if (element) element.textContent = step;
  });
  const result = document.querySelector('#dummy-result');
  const patchButton = document.querySelector('#patch-button');
  const fileResults = document.querySelector('#file-results');
  const progress = document.querySelector('#patch-progress');
  const progressBar = progress.querySelector('span');
  const progressText = progress.querySelector('b');
  let manifest;
  let manifestUrl;
  let fileManifest, fileManifestUrl, fdManifest, fdManifestUrl;
  let selectedTargets = [];
  let lastZip = null;
  let selectedHdi = null;
  let selectionId = 0;
  let busy = false;
  const hdiInput = document.querySelector('#hdi-input');
  const fdInput = document.querySelector('#fd-folder-input');
  const modes = game.patchModes || ['files', ...(game.platform === 'PC-98' ? ['hdi'] : []), ...(game.installRecipe ? ['image-install'] : [])];
  document.querySelector('#existing-hdi-option').hidden = !modes.includes('hdi');
  document.querySelector('#direct-file-option').hidden = !modes.includes('files');
  document.querySelector('#fd-patch-option').hidden = !modes.includes('fd') || !game.fdPackage;
  if (game.hdiPatchGuide) document.querySelector('#hdi-patch-guide').textContent = game.hdiPatchGuide;
  if (game.filePatchTitle) document.querySelector('#direct-file-option .patch-mode-title').textContent = game.filePatchTitle;
  if (game.filePatchGuide) document.querySelector('#file-patch-guide').textContent = game.filePatchGuide;
  const installInputs = [document.querySelector('#install-folder-input')];
  let installRecipe;
  if (game.installRecipe && modes.includes('image-install')) {
    installRecipe = await loadJson(game.installRecipe);
    if (installRecipe.title) document.querySelector('#image-install-option .patch-mode-title').textContent = installRecipe.title;
    if (installRecipe.inputTypes) document.querySelector('#install-input-help').textContent = '클릭해 원본 이미지가 담긴 폴더를 선택하거나, 원본 이미지 파일들을 이곳에 끌어다 놓으세요.';
    document.querySelector('#install-description').textContent = installRecipe.description || `원본 이미지 또는 필요한 파일이 담긴 폴더를 선택하세요. 공통 DOS HDI 사본의 ${installRecipe.folder} 폴더에 설치하고 자동 실행을 설정합니다. 새 HDI와 폰트를 ZIP으로 제공합니다.`;
    document.querySelector('#image-install-option').hidden = false;
  }
  let modeNumber = 0;
  document.querySelector('.hdi-option').hidden = document.querySelector('#existing-hdi-option').hidden && document.querySelector('#image-install-option').hidden && document.querySelector('#fd-patch-option').hidden;
  for (const id of ['fd-patch-option', 'image-install-option', 'existing-hdi-option', 'direct-file-option']) {
    const section = document.querySelector(`#${id}`);
    if (!section.hidden) {
      const heading = section.querySelector('.patch-mode-title');
      heading.textContent = `${++modeNumber}. ${heading.textContent}`;
    }
  }
  fdInput.addEventListener('change', () => showSelection(fdInput.files, false, false, true).catch(error => setResult('FD 원본 오류', game.title, error.message)));
  const fdDropZone = document.querySelector('#fd-drop-zone');
  fdDropZone.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); fdInput.click(); }
  });
  for (const name of ['dragenter','dragover','dragleave','drop']) fdDropZone.addEventListener(name, event => {
    event.preventDefault();
    fdDropZone.classList.toggle('dragging', name === 'dragenter' || name === 'dragover');
    if (name === 'drop' && fdManifest && !busy) collectDroppedFiles(event.dataTransfer)
      .then(files => showSelection(files, false, false, true))
      .catch(error => setResult('FD 원본 오류', game.title, error.message));
  });
  for (const picker of installInputs) picker.addEventListener('change', () => {
    showSelection(picker.files, false, true).catch(error => setResult('설치 원본 오류', game.title, error.message));
  });
  const installDropZone = document.querySelector('#install-drop-zone');
  installDropZone.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); installInputs[0].click(); }
  });
  for (const name of ['dragenter', 'dragover', 'dragleave', 'drop']) installDropZone.addEventListener(name, event => {
    event.preventDefault();
    installDropZone.classList.toggle('dragging', name === 'dragenter' || name === 'dragover');
    if (name === 'drop' && installRecipe && !busy) collectDroppedFiles(event.dataTransfer)
      .then(files => showSelection(files, false, true))
      .catch(error => setResult('설치 원본 오류', game.title, error.message));
  });

  function setResult(label, summary, message) {
    document.querySelector('#result-label').textContent = label;
    document.querySelector('#selected-summary').textContent = summary;
    document.querySelector('#result-message').textContent = message;
    result.hidden = false;
  }

  function renderTargetResults() {
    fileResults.innerHTML = selectedTargets.map(({ target, file, matchedByHash, status }) => {
      const labels = { ready: ['✓', '패치 가능'], patched: ['✓', '이미 패치됨'], missing: ['×', '파일 없음'], ambiguous: ['×', '같은 원본 후보 여러 개'], mismatch: ['×', '다른 원본'], checking: ['…', '검사 중'], applied: ['✓', '완료'] };
      const [symbol, label] = labels[status] || ['!', '오류'];
      const className = ['ready', 'patched', 'applied'].includes(status) ? (status === 'patched' ? 'patched' : 'ready') : status === 'checking' ? '' : 'error';
      const sourceLabel = matchedByHash && file ? ` · 입력: ${escapeHtml(file.name)}` : '';
      return `<div class="file-result ${className}" data-target="${escapeHtml(target.path)}"><span>${symbol}</span><b>${escapeHtml(target.path)}</b><small>${label}${sourceLabel}</small></div>`;
    }).join('');
    fileResults.hidden = false;
  }

  function updateTargetStatus(path, status) {
    const item = selectedTargets.find((entry) => entry.target.path === path);
    if (item) item.status = status;
    renderTargetResults();
  }

  function updateProgress(done, total, message) {
    progress.hidden = false;
    progressBar.style.width = `${total ? Math.round(done / total * 100) : 0}%`;
    progressText.textContent = `${message} · ${done}/${total}`;
  }

  async function loadManifest() {
    if (!game.package) {
      input.disabled = true;
      setResult('준비 중', game.title, '이 게임은 UI 예시이며 실제 패치 패키지가 아직 등록되지 않았습니다.');
      return;
    }
    try {
      manifestUrl = new URL(game.package, document.baseURI);
      const response = await fetch(manifestUrl, { cache: 'no-cache' });
      if (!response.ok) throw new Error(`manifest 다운로드 실패 (${response.status})`);
      manifest = validateManifest(await response.json());
      fileManifest = manifest;
      fileManifestUrl = manifestUrl;
      if (game.fdPackage && modes.includes('fd')) {
        fdManifestUrl = new URL(game.fdPackage, document.baseURI);
        fdManifest = validateManifest(await loadJson(fdManifestUrl));
        fdInput.disabled = false;
        if (!modes.includes('files') && !modes.includes('hdi') && !modes.includes('image-install')) {
          manifest = fdManifest;
          manifestUrl = fdManifestUrl;
        }
      }
      document.querySelector('#requirement-files').textContent = `${manifest.targets.length}개`;
      input.disabled = !modes.includes('files');
      hdiInput.disabled = !modes.includes('hdi');
      installInputs.forEach(picker => { picker.disabled = !installRecipe; });
    } catch (error) {
      input.disabled = true;
      setResult('패키지 오류', game.title, error.message);
    }
  }

  async function showSelection(fileList, imageOnly = false, installMode = false, fdMode = false) {
    if (busy) return;
    const currentSelection = ++selectionId;
    selectedHdi = null;
    patchButton.disabled = true;
    lastZip = null;
    manifest = fdMode ? fdManifest : fileManifest;
    manifestUrl = fdMode ? fdManifestUrl : fileManifestUrl;
    if (manifest) document.querySelector('#requirement-files').textContent = `${manifest.targets.length}개`;
    if (!fileList.length || !manifest) return;
    let hdi = null;
    if (installMode) {
      setResult('설치 원본 검사', game.title, '디스크를 확인하고 HDI 사본에 게임 파일을 설치하고 있습니다.');
      hdi = installRecipe.type === 'fd-cd'
        ? await window.CdInstall.prepare([...fileList], installRecipe, sha256)
        : await window.ImageInstall.prepare([...fileList], installRecipe, sha256);
      if (currentSelection !== selectionId) return;
      const image = hdi.image;
      fileList = image.files.map(entry => ({ name: entry.name, size: entry.size, webkitRelativePath: `HDI/${entry.path}`, hdiEntry: entry, arrayBuffer: async () => image.read(entry).buffer }));
    }
    if (imageOnly && fileList.length && !/\.hdi$/i.test(fileList[0].name)) {
      throw Error('지원하지 않는 이미지 형식입니다. PC-98 FAT12/16 HDI만 직접 패치할 수 있습니다. 게임 파일을 추출한 뒤 기존 폴더 선택 방식으로 패치해 주세요.');
    }
    window.HdiInput.validate(fileList, game.platform, manifest);
    if (fileList.length === 1 && /\.hdi$/i.test(fileList[0].name)) {
      if (!manifest) return;
      if (fileList[0].size > window.HdiImage.MAX_BYTES) throw Error('HDI는 최대 256 MiB까지 지원합니다. 파일을 추출한 뒤 직접 파일 패치를 이용해 주세요.');
      let image;
      try { image = new window.HdiImage(await fileList[0].arrayBuffer()); }
      catch (error) { throw Error(`HDI를 읽을 수 없습니다: ${error.message} 지원되는 PC-98 FAT12/16 HDI인지 확인하거나, 게임 파일을 추출한 뒤 폴더 선택을 이용해 주세요.`); }
      if (currentSelection !== selectionId) return;
      hdi = { image, name: fileList[0].name };
      fileList = image.files.map(entry => ({ name: entry.name, size: entry.size, webkitRelativePath: `HDI/${entry.path}`, hdiEntry: entry, arrayBuffer: async () => image.read(entry).buffer }));
    }
    const files = [...fileList];
    if (!files.length || !manifest) return;
    const firstPath = files[0].webkitRelativePath || files[0].name;
    const folderName = firstPath.includes('/') ? firstPath.split('/')[0] : '선택한 항목';
    document.querySelector('#folder-title').textContent = folderName;
    document.querySelector('#folder-help').textContent = `${files.length.toLocaleString('ko-KR')}개 파일을 선택했습니다.`;
    dropZone.classList.add('has-files');
    patchButton.disabled = true;
    lastZip = null;
    patchButton.textContent = '파일 검사 중…';
    setResult('SHA-256 검사', `${folderName} · ${files.length.toLocaleString('ko-KR')} files`, '패치 대상 파일을 확인하고 있습니다.');

    const fileMap = new Map();
    const fileEntries = [];
    const duplicatePaths = new Set();
    for (const file of files) {
      const suppliedPath = (file.webkitRelativePath || file.name).replaceAll('\\', '/');
      const relative = suppliedPath.includes('/') ? suppliedPath.split('/').slice(1).join('/') : suppliedPath;
      const key = relative.toLocaleUpperCase('en-US');
      if (fileMap.has(key)) duplicatePaths.add(relative);
      fileMap.set(key, file);
      fileEntries.push({ path: relative, file });
    }
    if (duplicatePaths.size) {
      setResult('폴더 오류', folderName, `대소문자만 다른 중복 경로가 있습니다: ${[...duplicatePaths][0]}`);
      return;
    }

    const { targets: activeTargets, directFolder } = window.FolderSelection.selectAvailableTargets(manifest, fileEntries, folderName);
    if (!activeTargets.length) {
      selectedTargets = [];
      setResult('폴더 오류', folderName, `패치 대상 폴더(${manifest.optionalFolders.join(', ')})를 찾지 못했습니다.`);
      patchButton.textContent = '폴더를 다시 선택해 주세요';
      return;
    }
    const sourceRoot = window.FileMatcher.findCompleteSourceRoot(activeTargets, fileEntries, directFolder);
    selectedTargets = activeTargets.map((target) => {
      const sourcePath = target.sourcePath || target.path;
      const relativeSource = directFolder && sourcePath.toLocaleUpperCase('en-US').startsWith(`${directFolder}/`)
        ? sourcePath.slice(directFolder.length + 1) : sourcePath;
      const targetKey = relativeSource.toLocaleUpperCase('en-US');
      let file = fileMap.get(sourceRoot === null ? targetKey : sourceRoot + targetKey);
      let ambiguous = false;
      if (!file) {
        const suffix = `/${targetKey}`;
        const matches = fileEntries.filter((entry) => entry.path.toLocaleUpperCase('en-US').endsWith(suffix));
        if (matches.length === 1) file = matches[0].file;
        else if (matches.length > 1) ambiguous = true;
      }
      return { target, file, ambiguous, status: 'checking' };
    });
    const hashes = new WeakMap();
    const hashFile = (file) => {
      if (!hashes.has(file)) hashes.set(file, file.arrayBuffer().then(sha256));
      return hashes.get(file);
    };
    if (manifest.matchByHash) await window.FileMatcher.matchMissingTargetsByHash(selectedTargets, fileEntries, hashFile);
    renderTargetResults();
    let checked = 0;
    for (const item of selectedTargets) {
      if (!item.file) {
        item.status = item.ambiguous ? 'ambiguous' : 'missing';
      } else if (!window.FileMatcher.matchesSourceSize(item.target, item.file.size) && item.file.size !== item.target.patchedSize) {
        item.status = 'mismatch';
      } else {
        const hash = await hashFile(item.file);
        if (currentSelection !== selectionId) return;
        item.sourceVariant = window.FileMatcher.findOriginalVariant(item.target, hash);
        item.status = item.sourceVariant ? 'ready' : hash === item.target.patchedSha256 ? 'patched' : 'mismatch';
      }
      checked += 1;
      renderTargetResults();
      setResult('SHA-256 검사', `${folderName} · ${checked}/${selectedTargets.length}`, '선택한 게임 파일은 브라우저 밖으로 전송되지 않습니다.');
    }
    const errors = selectedTargets.filter((item) => ['missing', 'ambiguous', 'mismatch'].includes(item.status));
    const ready = selectedTargets.filter((item) => item.status === 'ready');
    if (errors.length) {
      setResult('패치 불가', `${errors.length}개 파일 확인 필요`, '지원되는 일본어판 원본 폴더인지 확인해 주세요. 어떤 파일도 변경되지 않았습니다.');
      patchButton.textContent = '원본을 확인해 주세요';
      return;
    }
    if (currentSelection !== selectionId) return;
    selectedHdi = hdi;
    setResult('검사 완료', `${ready.length}개 패치 가능`, ready.length ? '모든 대상 파일이 확인됐습니다. 결과는 ZIP으로 내려받습니다.' : '모든 대상 파일이 이미 패치되어 있습니다.');
    patchButton.disabled = false;
    patchButton.textContent = manifest.outputKind === 'fd' ? '한글 FD ZIP 만들기' : ready.length ? '한국어 패치 ZIP 만들기' : '공용 폰트 ZIP 받기';
  }

  input.disabled = true;
  hdiInput.addEventListener('change', () => { showSelection(hdiInput.files, true).catch(error => setResult('HDI 검사 오류', game.title, error.message)); });
  const hdiDropZone = document.querySelector('#hdi-drop-zone');
  hdiDropZone.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); hdiInput.click(); }
  });
  for (const name of ['dragenter', 'dragover', 'dragleave', 'drop']) hdiDropZone.addEventListener(name, event => {
    event.preventDefault();
    hdiDropZone.classList.toggle('dragging', name === 'dragenter' || name === 'dragover');
    if (name === 'drop' && !hdiInput.disabled && !busy) {
      showSelection([...event.dataTransfer.files], true)
        .catch(error => setResult('HDI 검사 오류', game.title, error.message));
    }
  });
  input.addEventListener('change', () => { showSelection(input.files).catch((error) => setResult('검사 오류', game.title, error.message)); });
  async function collectDroppedFiles(dataTransfer) {
    const items = [...(dataTransfer.items || [])];
    const entries = items.map((item) => item.webkitGetAsEntry?.()).filter(Boolean);
    if (!entries.length) return [...dataTransfer.files];
    const files = [];
    const readDirectory = (directory) => new Promise((resolve, reject) => {
      const reader = directory.createReader();
      const collected = [];
      const readBatch = () => reader.readEntries((batch) => {
        if (!batch.length) return resolve(collected);
        collected.push(...batch);
        readBatch();
      }, reject);
      readBatch();
    });
    const walk = async (entry, prefix) => {
      const relativePath = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isFile) {
        const file = await new Promise((resolve, reject) => entry.file(resolve, reject));
        Object.defineProperty(file, 'webkitRelativePath', { value: relativePath, configurable: true });
        files.push(file);
        return;
      }
      for (const child of await readDirectory(entry)) await walk(child, relativePath);
    };
    for (const entry of entries) await walk(entry, '');
    return files;
  }
  dropZone.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); input.click(); }
  });
  ['dragenter', 'dragover'].forEach((name) => dropZone.addEventListener(name, (event) => {
    event.preventDefault(); dropZone.classList.add('dragging');
  }));
  ['dragleave', 'drop'].forEach((name) => dropZone.addEventListener(name, (event) => {
    event.preventDefault(); dropZone.classList.remove('dragging');
    if (name === 'drop' && (event.dataTransfer.items.length || event.dataTransfer.files.length)) {
      collectDroppedFiles(event.dataTransfer)
        .then((files) => showSelection(files))
        .catch((error) => setResult('검사 오류', game.title, error.message));
    }
  }));
  patchButton.addEventListener('click', async () => {
    if (lastZip) {
      downloadBytes(lastZip, `${game.id}${manifest.outputKind === 'fd' ? '-fd' : ''}-${manifest.patchVersion}.zip`, 'application/zip');
      return;
    }
    const ready = selectedTargets.filter((item) => ['ready', 'applied'].includes(item.status));
    busy = true;
    input.disabled = hdiInput.disabled = fdInput.disabled = true;
    installInputs.forEach(picker => { picker.disabled = true; });
    patchButton.disabled = true;
    const worker = createPatchWorker();
    const zipEntries = [];
    const outputHdi = selectedHdi ? new window.HdiImage(selectedHdi.image.bytes) : null;
    const hdiEntry = item => outputHdi.files.find(entry => entry.p === item.file.hdiEntry.p);
    const total = ready.length + (manifest.sharedAssets || []).length;
    let done = 0;
    try {
      for (const item of ready) {
        updateProgress(done, total, item.target.path);
        const response = await fetch(new URL(item.sourceVariant?.patch || item.target.patch, manifestUrl));
        if (!response.ok) throw new Error(`패치 다운로드 실패: ${item.target.path}`);
        const sourceBuffer = await item.file.arrayBuffer();
        const patchBuffer = await response.arrayBuffer();
        const patched = await worker.apply(sourceBuffer, patchBuffer, item.target.patchedSize);
        if (patched.length !== item.target.patchedSize || await sha256(patched) !== item.target.patchedSha256) throw new Error(`패치 결과 검증 실패: ${item.target.path}`);
        if (outputHdi) {
          const entry = hdiEntry(item);
          outputHdi.write(entry, patched);
          if (await sha256(outputHdi.read(entry)) !== item.target.patchedSha256) throw Error('HDI 기록 검증 실패');
        } else zipEntries.push({ name: item.target.path, data: patched });
        updateTargetStatus(item.target.path, 'applied');
        done += 1;
      }
      for (const asset of manifest.sharedAssets || []) {
        updateProgress(done, total, asset.fileName);
        const response = await fetch(new URL(asset.source, document.baseURI));
        if (!response.ok) throw new Error(`공용 에셋 다운로드 실패: ${asset.fileName}`);
        const bytes = new Uint8Array(await response.arrayBuffer());
        if (bytes.length !== asset.size || await sha256(bytes) !== asset.sha256) throw new Error(`공용 에셋 검증 실패: ${asset.fileName}`);
        const outputPath = outputHdi && asset.type === 'emulator-font'
          ? asset.outputPath.split('/').pop() : asset.outputPath;
        if (zipEntries.some(entry => entry.name.toUpperCase() === outputPath.toUpperCase())) throw Error(`중복 결과 파일입니다: ${outputPath}`);
        if (!(outputHdi && installRecipe?.assetPaths?.[asset.id])) {
          zipEntries.push({ name: outputPath, data: bytes });
        }
        if (outputHdi && asset.type === 'supplement' && installRecipe) {
          outputHdi.putFile(`${installRecipe.folder}/${asset.fileName}`, bytes);
        }
        if (outputHdi && installRecipe?.assetPaths?.[asset.id]) {
          const destinations = installRecipe.assetPaths[asset.id];
          for (const destination of Array.isArray(destinations) ? destinations : [destinations]) {
            outputHdi.putFile(destination, bytes);
          }
        }
        done += 1;
      }
      const assets = manifest.sharedAssets || [];
      const fontGuide = [
        assets.some((asset) => asset.type === 'emulator-font') ? (outputHdi || manifest.outputKind === 'fd'
          ? '디스크 이미지와 같은 위치의 BMP는 에뮬레이터용 공용 한글 폰트입니다. 에뮬레이터의 폰트 설정에서 선택해 주세요.'
          : '_emulator-font 폴더의 BMP는 에뮬레이터용 공용 한글 폰트입니다. 게임 폴더에 덮어쓰지 마세요.') : '',
        assets.some((asset) => asset.type === 'game-font') ? '_font-options 폴더의 FNT는 게임용 선택 글꼴입니다. 사용할 파일을 JIS.FNT로 이름을 바꾸어 게임 폴더에 덮어쓰세요.' : ''
      ].filter(Boolean).join('\r\n');
      if (manifest.outputKind === 'fd') {
        for (const item of selectedTargets.filter(item => item.status === 'patched')) {
          const bytes = new Uint8Array(await item.file.arrayBuffer());
          if (bytes.length !== item.target.patchedSize || await sha256(bytes) !== item.target.patchedSha256) throw Error('이미 패치된 FD의 재검증에 실패했습니다.');
          zipEntries.push({name:item.target.path,data:bytes});
        }
      }
      const placementGuide = selectedHdi?.finish ? '새 FD로 부팅하고 새 HDI와 원본 음원 CD를 함께 연결하세요. 원본 이미지는 보존되어 있습니다.' : outputHdi ? 'ZIP의 새 HDI를 에뮬레이터에서 여세요. 원본 HDI는 보존되어 있습니다.' : manifest.outputGuide || game.outputGuide || 'ZIP 안의 게임 파일을 원본 게임 폴더에 덮어쓰기 전에 반드시 백업해 주세요.';
      const versionGuide = selectedHdi?.finish ? 'KPATCH.TXT는 새 HDI의 최상위에 기록되어 있습니다. 새 FD로 부팅하고 HDI는 C:로 연결하세요. CD는 기존 음원 CD를 그대로 사용하세요.' : manifest.outputKind === 'fd' ? 'KPATCH.TXT는 ZIP의 패치 버전 안내입니다. HDM 내부에 따로 넣을 필요는 없습니다.' : outputHdi ? `KPATCH.TXT는 HDI 내부의 패치 대상 폴더에 기록되어 있습니다.${installRecipe ? ` DOS에서 A:\\${installRecipe.launcher || 'DUEL.BAT'}를 실행할 수도 있습니다.` : ''}` : '버전 확인용 KPATCH.TXT를 게임 폴더에 함께 복사해 주세요. 디스크 이미지를 사용하는 경우 이미지 안에도 넣어 주세요.';
      const versionRecord = new TextEncoder().encode(`게임: ${game.title}\r\n한글 패치 버전: ${manifest.patchVersion}\r\n`);
      if (outputHdi) {
        if (game.hdiStartup) window.ImageInstall.redirectCdStartup(outputHdi, game.hdiStartup);
        const parents = new Set();
        for (const item of selectedTargets) {
          const entry = hdiEntry(item);
          const key = `${entry.volume.start}:${entry.path.split('/').slice(0,-1).join('/')}`;
          if (!parents.has(key)) { outputHdi.putVersion(entry, versionRecord); parents.add(key); }
        }
        const verified = new window.HdiImage(outputHdi.bytes);
        for (const item of selectedTargets) {
          const entry = verified.files.find(e => e.p === item.file.hdiEntry.p);
          if (!entry || await sha256(verified.read(entry)) !== item.target.patchedSha256) throw Error('최종 HDI 검증 실패');
        }
        if (selectedHdi.finish) zipEntries.push(...await selectedHdi.finish(outputHdi));
        else zipEntries.push({ name: `${selectedHdi.name.replace(/\.hdi$/i, '')}-korean-${String(manifest.patchVersion).replace(/[^a-zA-Z0-9._-]/g,'_')}.hdi`, data: outputHdi.bytes });
      }
      zipEntries.push({ name: 'KPATCH.TXT', data: versionRecord });
      const guide = new TextEncoder().encode(`${game.title} 한국어 패치 ${manifest.patchVersion}\r\n\r\n[상업적 이용 금지]\r\n본 한글 패치와 이를 적용한 결과물을 판매, 유료 배포하거나 영리 목적으로 이용하지 마십시오.\r\n이를 위반하여 발생하는 법적·금전적 책임은 이용자 본인에게 있습니다.\r\n\r\n${placementGuide}\r\n${versionGuide}${fontGuide ? `\r\n${fontGuide}` : ''}\r\n`);
      zipEntries.push({ name: 'PATCH-README.txt', data: guide });
      updateProgress(total, total, 'ZIP 생성 완료');
      const zip = window.SimpleZip.createZip(zipEntries);
      lastZip = zip;
      downloadBytes(zip, `${game.id}${manifest.outputKind === 'fd' ? '-fd' : ''}-${manifest.patchVersion}.zip`, 'application/zip');
      setResult('패치 완료', `${ready.length}개 파일 · 공용 폰트 포함`, `검증된 결과 ZIP 다운로드를 시작했습니다. 원본을 백업한 뒤 압축을 해제해 주세요. ${versionGuide}`);
      patchButton.textContent = 'ZIP 다시 다운로드';
      patchButton.disabled = false;
    } catch (error) {
      setResult('패치 실패', game.title, error.message);
      patchButton.textContent = '다시 시도';
      patchButton.disabled = false;
    } finally {
      worker.close();
      busy = false;
      input.disabled = !modes.includes('files');
      hdiInput.disabled = !modes.includes('hdi');
      fdInput.disabled = !fdManifest;
      installInputs.forEach(picker => { picker.disabled = !installRecipe; });
    }
  });
  loadManifest();
}

async function bootstrap() {
  games = await loadJson('games/catalog.json');
  const page = document.body.dataset.page;
  if (page === 'catalog') initializeCatalog();
  if (page === 'detail') await initializeDetail();
}

bootstrap().catch((error) => {
  console.error(error);
  const root = document.querySelector('#game-grid, #detail-root');
  if (root) root.innerHTML = `<p class="load-error">${escapeHtml(error.message)}</p>`;
});
