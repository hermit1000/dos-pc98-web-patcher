# DOS/PC-98 Web Patcher

PC-98과 IBM PC용 한국어 패치를 브라우저에서 적용하는 GitHub Pages 프로젝트다. 원본 파일은 서버로 전송하지 않으며, 파일 검사와 VCDIFF 적용 및 결과 검증은 모두 사용자 브라우저 안에서 처리한다.

사이트는 다음 두 화면으로 구성된다.

- `index.html`: 작품 목록, 검색, 플랫폼 필터와 정렬
- `patcher.html?game=<게임 ID>`: 작품 정보, 수정 이력과 실제 패치 화면

## 패치 사용법

1. 목록에서 작품을 선택한다.
2. 수정하지 않은 지원 원본 폴더 전체를 선택한다.
3. 대상 파일의 크기와 SHA-256 검사가 완료될 때까지 기다린다.
4. 패치 버튼을 눌러 검증된 결과 ZIP을 내려받는다.
5. 원본을 별도로 백업하고 ZIP의 게임 파일과 버전 확인용 `KPATCH.TXT`를 원본 게임 폴더에 함께 복사한다. 디스크 이미지를 사용하는 경우 `KPATCH.TXT`도 이미지 안에 넣는다.
6. `_emulator-font`에 포함된 BMP는 게임 파일이 아니라 에뮬레이터의 한글 폰트 설정에 사용한다.

웹 패처는 원본 폴더를 직접 수정하지 않는다. 파일이 누락됐거나 지원 버전과 해시가 다르면 패치를 시작하지 않는다.

`KPATCH.TXT`에는 게임명과 패키지의 `patchVersion`을 기록한다. 패치 실행 날짜가 아니라 배포 버전이며, 다음 패치 때 같은 파일을 덮어써서 최신 버전을 남긴다. 이 파일은 결과 ZIP의 최상위에 생성된다.

## 로컬 실행

### 유혹 본편·OMAKE 이미지 설치

유혹 페이지에서 본편 `Yuuwaku.hdi`와 `Yuuwaku (Omake disk).hdm` 또는
`YUWAKU`·`OMAKE` 원본 파일이 담긴 폴더를 선택한다. 공통 HDI에 315개 파일을
설치하고 본편·OMAKE의 58개 파일을 패치한다. 이 설치 방식은 두 폴더의 자료가
모두 필요하며, 직접 파일 패치는 기존처럼 한 폴더만 선택해도 된다.

기준 한글 HDI의 새 선택 메뉴는 `YUWAKU.BAT`에 보관하고 공통 `AUTOEXEC.BAT`의
초기화 후 호출한다. 루트의 `GSEL.COM`으로 1번 본편, 2번 OMAKE를 선택한다.
패치 결과는 `kor-pc98`를 기준으로 검증하며, 기존 `Yuuwaku_kor.hdi`의 39개
다른 패치 파일이나 진행 상태 `FLAG1`은 가져오지 않는다.

```powershell
node test/yuwaku-install.js C:\work_han\workspace0
```

`.tmp/yuwaku-installed.zip`을 생성한다. 실제 부팅·게임·음성 동작은 에뮬레이터에서
추가 확인해야 한다.

### 퀸 오브 듀얼 리스트 외전 알파 이미지 설치

외전 알파 페이지에서도 공통 HDI 설치를 지원한다. 외전·외전 알파의 원본 HDI
두 개 또는 합쳐진 원본 파일 폴더를 선택한다. 파일별 크기와 SHA-256으로
필요한 386개 파일을 모아 `DGA` 폴더에 설치하고 12개 파일을 패치한다.
한글 `README_A.DOC`는 HDI 내부와 ZIP에 포함한다. 비 ASCII 이름의 중복 README는
설치 대상에서 제외하며, `DGA.SAV`는 기준 한글 HDI의 진행 상태 대신 원본 상태를 쓴다.
`AUTOEXEC.BAT`에서 `DGA.BAT`를 호출해 `DGA.EXE`를 실행한다.

```powershell
node test/gaiden-install.js C:\work_han\workspace0
```

원본 폴더 `jpn-pc98`, 원본 HDI 두 개, 기준 `dga-PC98-KOR.hdi`로 검증하고
`.tmp/duellist-gaiden-alpha-installed.zip`을 생성한다. 실제 에뮬레이터 실행은 별도 확인한다.

### 퀸 오브 듀얼 리스트 파워업 이미지 설치

게임별 `game.json`의 `patchModes` 배열로 표시할 방식을 지정한다.
`files`는 직접 파일 패치, `hdi`는 기존 HDI 패치, `image-install`은
`installRecipe`에 따른 공통 HDI 설치다. 예: `["image-install", "files"]`.
생략하면 기존 기본 표시를 사용한다. 설치 방식에는 별도 설치 manifest가 필요하다.

해당 게임 페이지의 **디스크에서 HDI 설치·패치**에서 기본판 HDM A·B,
파워업 HDM A·B, 총 4장을 선택한다. 기본 HDI는 자동으로 불러온다.
이미지들이 담긴 폴더를 선택할 수도 있다. 각 이미지 전체의 해시 대신 내부 파일의
이름·크기·SHA-256을 검사해 필요한 파일을 모은다. 같은 내용의 중복 파일은 허용하고,
필요한 파일이 누락되거나 내용이 다르면 설치를 중단한다. 현재 제공된 HDM과
지원되는 HDI에서 읽을 수 있으며, 일반 FDI 컨테이너 변환은 지원하지 않는다.

`packages/queen-of-duellist-powerup-pc98/install.json`에 따라 기본판 A·B,
파워업 B·A 순서로 선택된 파일을 `DUEL` 폴더에 설치한 후 기존 패치를 적용한다.
`DUEL.CNF`는 기준 파일과 같은 초기 설정으로 생성한다. 게임이 이미 설치된
`DUEL` 폴더가 있는 기본 HDI는 거부한다. 공통 템플릿은
`assets/hdi/dos-base.hdi`이며, 제공된 예제에서 게임 폴더와 자동 실행 명령을
제거하고 미할당 클러스터를 정리한 이미지다. 설치 manifest에 기록된 크기와
SHA-256을 확인한 후 사본을 사용한다. 원본과 공통 템플릿은 수정하지 않고
새 HDI와 폰트를 ZIP으로 제공한다. 폴더 입력에 포함된 HDI도 원본 파일 검색에 사용한다.
결과 HDI를 에뮬레이터에 연결하면 `AUTOEXEC.BAT`에서 게임을 자동 실행한다.
기존 초기화 설정은 보존하며, 이미 실행 명령이 있으면 중복 추가하지 않는다.
수동 실행은 DOS에서 `A:\DUEL.BAT`로 가능하다.

로컬 기준 자료가 있는 경우 전체 파일 비교 검증:

```powershell
node test/duellist-install.js C:\work_han\workspace0
```

이 검증은 `.tmp/duellist-powerup-installed.zip`을 생성한다. 파일 일치 검증과
별개로 에뮬레이터 부팅 및 게임 실행 확인이 필요하다.

Node.js 18 이상이 설치된 PowerShell에서 실행한다.

```powershell
cd C:\work_han\dos-pc98-web-patcher
npm start
```

터미널에 출력된 주소를 브라우저에서 연다. 기본 주소는 `http://127.0.0.1:18080/`이며, 해당 포트를 사용할 수 없으면 다른 포트를 자동으로 선택한다. JSON을 `fetch`로 불러오므로 HTML 파일을 직접 더블클릭하지 말고 정적 서버를 사용해야 한다.

자동 테스트는 다음 명령으로 실행한다.

```powershell
npm test
```

## 패치 이용 조건

패치 자료의 이용 조건은 [PATCH-POLICY.md](PATCH-POLICY.md)를 따른다. 핵심 조건은 다음과 같다.

> 본 한글 패치와 이를 적용한 결과물의 판매, 유료 배포 및 영리 목적 이용을 금지한다.

## 저장소 구조

```text
games/
  catalog.json
  <게임 ID>/
    game.json
    images/
      cover.jpg
      screen-01.png
packages/
  <게임 ID>/
    manifest.json
    patches/
      <대상 파일>.xdelta
assets/
  fonts/source/
    ThinDungGeunMo.bmp
    BISCO.bmp
src/
  app.js
  patch-worker.js
  vcdiff.js
  zip.js
```

- `games/catalog.json`: 목록 화면에 필요한 제목, 플랫폼, 출시일과 정렬 정보
- 게임별 `game.json`: 소개, 제작사, 다국어 제목, 이미지, 제작진과 수정 이력
- 게임별 `manifest.json`: 대상 경로, 원본·결과 크기, SHA-256, VCDIFF 및 공용 에셋 정보
- `patches/`: `distribution_toolkit`으로 만든 브라우저 호환 VCDIFF 파일

작품마다 HTML을 복제하지 않는다. 모든 작품은 공통 `patcher.html`을 사용하고 게임별 JSON만 다르게 불러온다.

## 새 패치 등록

### 1. 패치 패키지 생성

`distribution_toolkit`에서 전체 원본 폴더와 변경 파일만 담긴 한글판 폴더를 비교한다.

```powershell
cd C:\work_han\distribution_toolkit
node .\bin\build.js `
  C:\work_han\workspace\jpn-pc98 `
  C:\work_han\workspace\kor-pc98 `
  C:\work_han\dos-pc98-web-patcher\packages\<게임 ID> `
  --game "작품명" `
  --version "YYYY.MM.DD" `
  --xdelta .\bin\xdelta3.exe
```

제작기는 xdelta3 보조 압축을 끈 `folder-patch-v1` 패키지를 생성한다. 수정본에만 존재하는 새 파일과 원본 파일 삭제는 현재 지원하지 않는다.

### 2. 작품 정보 추가

`games/<게임 ID>/game.json`과 이미지 폴더를 만들고 `games/catalog.json`에 목록 항목을 추가한다. 게임 ID에는 영문 소문자, 숫자와 하이픈을 사용한다.

날짜 필드는 의미를 구분한다.

- `release`: 원작 출시일 (`YYYY-MM-DD`)
- `year`: 원작 출시 연도
- `date`: 한글 패치 최신 배포일 (`YYYY.MM.DD`), 기본 배포순 정렬 기준
- `version`: 사용자에게 표시할 패치 버전

제작자의 원본 패치 소개 글을 패치 페이지에 표시하려면 `game.json`의 `references`에 `legacy-post` 항목을 추가한다.

```json
"references": [
  { "type": "legacy-post", "url": "https://cafe.naver.com/koeimod/944" }
]
```

이 주소는 패치 페이지의 **원본 패치 소개 보기** 링크로 표시된다. `creator-blog`나 `patch-source` 같은 다른 유형은 출처 정보로만 저장되며 해당 링크를 표시하지 않는다. HD판과 CD판이 별도 `game.json`을 사용하면 양쪽에 각각 등록한다. 링크는 제작자의 설명과 수정 이력을 안내하는 참고 자료이며, 패치 파일은 이 저장소에서 제공한다.

### 3. 공용 폰트 연결

필요한 에뮬레이터용 BMP를 manifest의 `sharedAssets`에 등록한다. `source`, 파일 크기와 SHA-256은 저장소의 실제 파일과 정확히 일치해야 한다. 결과 ZIP에서는 `_emulator-font/` 아래에 배치된다.

### 4. 검증

배포 전 다음 사항을 확인한다.

- 모든 JSON이 정상적으로 파싱되는지
- catalog의 모든 항목에 `game.json`과 실제 패키지가 존재하는지
- 모든 원본 SHA-256이 준비한 원본과 일치하는지
- 브라우저 VCDIFF 디코더 결과가 한글판 파일과 바이트 단위로 일치하는지
- 공용 에셋의 크기와 SHA-256이 manifest와 일치하는지
- 로컬 정적 서버에서 JSON, 이미지, manifest와 `.xdelta`가 HTTP 200으로 제공되는지
- `npm test`가 통과하는지

## 안전 원칙

- 원본 파일을 네트워크로 업로드하지 않는다.
- 모든 대상 원본을 검증한 뒤에만 패치를 시작한다.
- 결과 파일의 크기와 SHA-256을 다시 검증한다.
- 절대 경로, `..`, 빈 경로 요소와 중복 대상을 거부한다.
- 결과 ZIP에는 변경된 파일, manifest에 등록된 공용 에셋, 설치 안내(`PATCH-README.txt`)와 버전 기록(`KPATCH.TXT`)을 포함한다.
- 사용자가 원본을 별도로 백업하도록 안내한다.

패치 데이터가 GitHub Pages 저장소 크기에 부담을 줄 경우 `.xdelta`만 GitHub Releases로 옮기고 manifest에 다운로드 URL을 지정하는 방식을 검토한다.
