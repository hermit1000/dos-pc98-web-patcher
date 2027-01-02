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

### 번개의 전사 라이디 FD판·CD판 HDI 패치

`raidy-pc98`(일반/FD판)과 `raidy-cd-pc98`(CD판)은 모두 1번 HDI → HDI 패치만 제공한다.
- FD판: `ZyX/Ikazuchi no Senshi Raidy/Ikazuchi no Senshi Raidy (FD version) [HD]`의 `LAIDI` 폴더에서 `MOG00`, `ZSD00`, `ZVA.EXE` 3개 파일을 검사하고 패치한다.
- CD판: `ZyX/Ikazuchi no Senshi Raidy/Ikazuchi no Senshi Raidy (CD version) [HD]`의 `LAIDI` 폴더에서 `MOG`, `ZSD`, `ZVA21.EXE` 3개 파일을 검사하고 패치한다. CD 이미지는 패치하지 않으며, 음성 모드 시 텍스트가 출력되도록 수정했다.
- CD판 실행(Neko Project 기준): FD는 `FDD1`, 패치된 새 HDI는 `IDE #0`, 원본 CD는 `IDE #2`에 연결한다.
배포 버전은 `2027.01.01`이며 PC-98 공용 폰트와 캡처 5장을 두 페이지에서 함께 사용한다.

```powershell
node test/raidy-hdi.js C:\work_han\workspace4 .tmp\raidy-src
```

두 번째 인수는 원본 FD/CD HD ZIP에서 추출한 HDI가 들어 있는 폴더다.
각 3개 패치 결과와 한글판 일치, 원본 폴더(FD 23개·CD 11개)와 HDI 일치,
나머지 HDI 파일 및 원본 보존을 검증한다. 확인용 ZIP은 `.tmp/raidy-patched.zip`,
`.tmp/raidy-cd-patched.zip`이며 에뮬레이터 실행은 별도 확인한다.

### 크러셔 조 - 환락 행성의 음모 HDI 및 직접 파일 패치

`crusher-joe-pc98`는 1번 HDI → HDI와 2번 직접 파일 패치를 제공한다.
지원 원본은 `Family Soft/Crusher Joe - Kanraku Wakusei no Inbou/Crusher Joe - Kanraku Wakusei no Inbou [HD]`이며
HDI의 `CJ` 폴더에서 `CJXSD.EXE`와 대사·그래픽 데이터 등 81개 변경 파일을 검사하고 패치한다.
배포 버전은 `2026.12.30`이며 PC-98 공용 폰트와 캡처 5장을 사용한다.

```powershell
node test/crusher-joe-hdi.js C:\work_han\workspace1
```

81개 패치 결과와 한글판 일치, 원본 폴더 377개 파일과 HDI 일치, 나머지 339개
HDI 파일 및 원본 보존을 검증한다. 확인용 ZIP은 `.tmp/crusher-joe-patched.zip`이다.
에뮬레이터 실행은 별도 확인한다.

### 음수환몽2 - 브레인 버스트!! HDI 및 직접 파일 패치

`injuu-genmu-2-pc98`는 1번 HDI → HDI와 2번 직접 파일 패치를 제공한다.
지원 원본은 `Ringer Bell/Injuu Genmu II - Brain Burst!!/Injuu Genmu II - Brain Burst!! [HD]`이며
HDI의 `GENMU2` 폴더에서 `BB.EXE`, `BB1.NSX` 2개를 검사하고 패치한다.
한글판 폴더의 `BB2.NSX`, `BB3.NSX`, `BB4.NSX`는 원본과 같아 그대로 유지한다.
배포 버전은 `2026.12.29`이며 PC-98 공용 폰트와 캡처 5장을 사용한다.

```powershell
node test/injuu-genmu-2-hdi.js C:\work_han\workspace5 .tmp\genmu2-original.hdi
```

두 번째 인수는 제공된 ZIP에서 추출한 원본 HDI다. 모든 한글판 파일 5개의 일치,
원본 폴더 10개와 HDI 일치, 나머지 52개 HDI 파일 및 원본 보존을 검증한다.
확인용 ZIP은 `.tmp/injuu-genmu-2-patched.zip`이며 에뮬레이터 실행은 별도 확인한다.

### 화선궁 - 라이카 HDI 및 직접 파일 패치

`raika-pc98`는 1번 HDI → HDI와 2번 직접 파일 패치를 제공한다.
지원 원본은 `Ringer Bell/Raika - Kasenkyuu/Raika - Kasenkyuu [HD]`이며
HDI의 `RAIKA` 폴더에서 `RK.EXE`, `RK1.NSX`, `RK2.NSX`, `RK3.NSX`를 검사한다.
배포 버전은 `2026.12.29`이며 PC-98 공용 폰트와 캡처 5장을 사용한다.

```powershell
node test/raika-hdi.js C:\work_han\workspace6
```

4개 패치 결과와 한글판 일치, 원본 폴더 14개 파일과 HDI 일치, 나머지 54개
HDI 파일 및 원본 보존을 검증한다. 확인용 ZIP은 `.tmp/raika-patched.zip`이다.
에뮬레이터 실행은 별도 확인한다.

### 음수환몽 HDI 및 직접 파일 패치

`injuu-genmu-pc98`는 1번 HDI → HDI와 2번 직접 파일 패치를 제공한다.
지원 원본은 `Ringer Bell/Injuu Genmu/Injuu Genmu [HD]`이며 원본 HDI의
`GENMU` 폴더에서 `GENM.EXE`, `GENM1.NSX`, `GENM2.NSX` 3개 파일을 검사한다.
배포 버전은 `2026.12.29`이며 이름 미입력 메시지 수정과 한글화 참여자 소울님 추가를 반영했다.
기존 원본과 이번 `jpn-pc98`의 별도 `GENM2.NSX`를 모두 지원한다.
PC-98 공용 ThinDungGeunMo 폰트와 캡처 5장을 사용한다.

```powershell
node test/injuu-genmu-hdi.js C:\work_han\workspace4
```

제공된 한글 파일과 모든 패치 결과의 일치, 나머지 HDI 파일 및 원본 보존을 검증한다.
확인용 결과는 `.tmp/injuu-genmu-patched.zip`이다. 에뮬레이터 실행은 별도 확인한다.

### 마리아에게 바치는 발라드 CD판 FD + CD 설치 패치

1번은 원본 CD 부팅 HDM/FDI와 CD IMG/BIN(MODE1/2352) 또는 ISO가 담긴 폴더를
선택한다. 네크로노미콘 CD판과 같은 부분 읽기 방식으로 CD의 48개 원본 파일을
확인하고 46개 패치를 적용한다. 제공된 한글 이미지와 같은 배치로 FD 26개 파일과
HDI 게임 파일 47개를 구성한다. `HOSTDRV.COM`, AUTOEXEC 및 초기 데이터 차이도
설치 설정으로 반영한다. `MARIA21.TXT`는 원본 CD에 그대로 남겨 두고 HDI에는
게임 폴더만 설치한다. 약 40MB로 확장한 공용 DOS HDI 사본을 사용하며 약 20MiB가 남는다.

새 FD로 부팅하고 새 HDI를 C:로 연결하며 원본 CD와 전용 폰트를 함께 사용한다.
원본 매체는 변경하지 않는다. 기존 직접 파일 패치는 2번으로 유지한다.

```powershell
node test/ballade-cd-install.js C:\work_han\workspace0
```

모든 패치 결과와 제공된 한글 FD/HDI의 파일 일치, 부트 섹터 및 공용 템플릿 파일
보존, 전용 폰트를 검증한다. 확인용 결과는 `.tmp/ballade-cd-patched.zip`이다.
실제 에뮬레이터에서 새 출력 이미지의 부팅과 음원 재생은 별도 확인한다.

### 네크로노미콘 CD판 FD + CD 설치 패치

1번은 원본 CD 부팅 HDM/FDI와 CD IMG/BIN(MODE1/2352) 또는 ISO가 담긴 폴더를
선택한다. CCD/SUB는 읽거나 변경하지 않는다. ISO 9660 데이터 영역의 필요한
161개 파일만 부분 읽기로 추출하며 CD 음원은 읽지 않는다. FD 내부 파일과
부트 섹터, CD 파일의 해시를 검사한다. 이미지 전체 해시는 사용하지 않는다.
original FD에 없는 DOS 파일 7개는 검증된 설치 자료로 보충한다.

기존 10MB 공용 DOS HDI의 사본을 약 40MB로 확장하고 FAT12와 클러스터 크기를
다시 구성한다. 기존 템플릿 파일을 재배치해 보존하며 공용 템플릿은 변경하지 않는다.
게임 파일을 설치하고 159개 패치를 적용한다. FD의 AUTOEXEC 및 초기 저장 파일은
제공된 한글 FD와 맞춘다. 새 FD와 HDI, 전용 폰트를 ZIP으로 제공하고 기존 직접
파일 패치는 2번으로 유지한다. 실행은 새 FD로 부팅하고 HDI를 C:로 연결하며
기존 CD를 음원으로 연결한다.

```powershell
node test/necronomicon-cd-install.js C:\work_han\workspace0
```

original/installed FD 모두에서 한글 FD 24개와 HDI 162개 파일 일치, 부트 섹터와
원본 보존, 약 4MiB 여유 공간을 검증한다. 결과는 `.tmp/necronomicon-cd-*-patched.zip`이다.
실제 에뮬레이터에서 새 출력 이미지의 부팅과 음원 재생은 별도 확인한다.

### 과학닌자대 갓챠맨 HDI 패치

`gatchaman-pc98` 페이지는 제공된 일본어 HDI의 `GACCHA` 폴더를 대상으로
1번 HDI → HDI 패치와 2번 직접 파일 패치를 제공한다. 원본 이미지 전체 해시 대신 내부 대상 115개 파일의
크기·SHA-256을 확인하고, 결과 파일을 다시 검증한 뒤 새 HDI를 ZIP으로 제공한다.
초기 실행 설정과 저장 파일을 포함한 나머지 파일은 보존하며, 공용
`ThinDungGeunMo.bmp`는 HDI와 같은 위치에 넣는다. 배포 버전은 `2026.12.24`다.

작품 정보는 제공된 PC-98 목록과 제작자 README를 기준으로 등록했으며, 캡처 5장을
목록·상세 페이지에 사용한다. 새 패키지는 `distribution_toolkit`으로 생성했다.

```powershell
node test/gatchaman-hdi.js C:\work_han\workspace4
```

원본 폴더 440개와 HDI 내부 파일 일치, 모든 변경 파일과 한글판 117개 일치,
다른 367개 파일 및 원본 보존을 검증하고 `.tmp/gatchaman-patched.zip`을 생성한다.
실제 에뮬레이터 부팅과 게임 실행은 별도로 확인한다.

### 로열블러드 1 FD → HDI 전용 설치

원본 FDI A·B에서 27개 파일을 읽어 공통 HDI의 `RB1` 폴더에 설치하고 HDD판 패치
5개를 적용한다. 초기 `SAVEDATA.RBD`, `USERDISK.DIR`, `ALLBLANK.COM`은 HDI 내부에
설치하므로 User 디스크는 필요하지 않다. 입력 폴더에 User 디스크가 함께 있어도
동일한 결과를 만든다. 예제 HDI 루트의 다른 `MAIN.EXE`는 설치하지 않는다.

화면에는 FD → HDI만 표시한다. 부팅 시 `RB1.BAT`에서 `ALLBLANK.COM`, `KOEI.COM`
순으로 실행하고 ZIP에는 HDI와 `RB1-BISCO.bmp`를 함께 제공한다.

```powershell
node test/royal-blood-install.js C:\work_han\workspace0
```

`.tmp/royal-blood-installed.zip`을 생성한다. 예제의 게임 파일 30개와 일치함을
검증하며 실제 부팅·게임 실행은 에뮬레이터에서 별도 확인한다.

### 랑페뢰르 FD → HDI 전용 설치

랑페뢰르는 원본 FDI A·B에서 29개 파일을 읽어 공통 HDI의 DOS 짧은 경로
`L'EMPERE`에 설치하는 방식만 표시한다. 직접 파일 패치와 기존 HDI 패치는 숨긴다.
14개 패치의 결과는 HDD판이며, `MAIN.EXE`는 `kor-pc98-hdi`와 동일하고 데이터·저장
경로는 A 드라이브다. 현재 제공된 원본의 `MAIN.EXE`·`END.EXE`는 `sourceVariants`로
추가 검증하며 기존 원본 해시와 패치는 유지한다.

`LEMPERE.BAT`에서 게임 폴더로 이동해 `ALLBLANK.COM`, `KOEI.COM` 순으로 실행한다.
초기 `SAVDATA.DAT`와 보조 파일은 HDI 내부에만 설치하고 전용 폰트를 ZIP에 함께 넣는다.

```powershell
node test/lempereur-install.js C:\work_han\workspace0
```

`.tmp/lempereur-installed.zip`을 생성한다. 실제 게임 실행은 에뮬레이터에서 별도 확인한다.

### 이인도 FD → HDI 설치

원본 FDI A·B·C의 51개 파일을 공통 HDI의 `ININDO` 폴더에 설치하고 20개 파일을
패치한다. Data 디스크는 필요하지 않다. 초기 저장 데이터는 `SAVEDATA.DAT`와
초기화용 `OS.DAT`에 함께 설치한다. `assetPaths`는 한 에셋의 복수 설치 경로도 지원한다.

예제 HDI의 실행·저장 초기화 메뉴는 원래 바이트 인코딩을 보존한 `ININDO.BAT`로
제공하고, DOS 초기화 후 호출한다. 메뉴가 사용하는 `DOS/CHOICE.COM`과
`ININDO/ALLBLANK.COM`도 설치한다. 저장 데이터 초기화 메뉴는 진행 데이터를 지운다.
게임 보조 파일은 HDI 내부에만 두고 ZIP에는 HDI·전용 폰트와 안내를 넣는다.

```powershell
node test/inindo-install.js C:\work_han\workspace0
```

`.tmp/inindo-installed.zip`을 생성한다. 실제 메뉴·게임·저장 기능은 에뮬레이터에서
별도로 확인한다.

### 수호전 FD → FD 패치

수호전은 FD → FD만 표시한다. Set 2 원본 HDM A·B 각각의 전체 크기·SHA-256을
검사하고 이미지 전체 VCDIFF를 적용한다. 내부 파일만 일치하거나 저장 상태가 다른
이미지는 지원 원본으로 간주하지 않는다. 파일명이 바뀐 경우는 해시로 식별한다.
원본은 수정하지 않고 한글 HDM A·B와 폰트를 새 ZIP으로 제공한다.

A 디스크의 `OPEN.EXE`는 B 드라이브를 참조하며, B 디스크에 초기 `SAVEDATA`를
포함한다. 별도 Save 디스크는 필요하지 않다. 직접 파일 패치는 화면에서 제거했다.

```powershell
node test/suikoden-fd.js C:\work_han\workspace0
```

`.tmp/suikoden-fd-patched.zip`을 생성한다. 실제 실행·저장·로드는 에뮬레이터에서
별도로 확인해야 한다.

### 신들의 대지 - 고사기 외전 FD → HDI 설치

Set 1 원본 FDI A·B·C·Visual 네 장을 입력받아 37개 원본 파일을 공통 HDI의
`KAMI` 폴더에 설치하고 8개 파일을 패치한다. 현재 지원하는 FDI는 1024바이트 섹터,
8섹터·2헤드·77실린더의 1.2MB PC-98 형식이다. 헤더 크기와 이미지 길이·기하 정보를
검사한 뒤 FAT 파일 시스템을 읽는다.

초기 저장 파일은 HDI 내부의 `SAVEDATA.DAT`로 설치하며 0바이트 `USERDISK.DIR`을
생성한다. 부팅 시 `KAMI.BAT`에서 `KAMI.COM`을 실행한다. 저장 파일은 ZIP에
별도로 넣지 않으며 기존 패키지의 BISCO·ThinDungGeunMo 폰트를 함께 제공한다.

```powershell
node test/kamigami-no-daichi-install.js C:\work_han\workspace0
```

`.tmp/kamigami-no-daichi-installed.zip`을 생성한다. 실제 게임 실행은 에뮬레이터에서 별도 확인한다.

### 노부나가의 야망 3 FD → HDI 설치

Set 1 원본 HDM A·B 두 장에서 20개 파일을 읽어 공통 HDI의 `NB3` 폴더에 설치하고
7개 파일을 패치한다. `NB3.COM`, `GRPDRV.EXE`, `OPED.EXE`는 HDI 내부에 설치한다.
`SAVEDATA_backup.DAT`는 `NB3/SAVEDATA.DAT`로 설치하며 ZIP에 별도로 넣지 않는다.
일본어 디렉터리 자료 파일은 예제 HDI의 DOS 파일명으로 기록한다. 부팅 시
`NB3.BAT`가 `NB3.COM`을 실행한다. 직접 파일 패치도 유지한다.

```powershell
node test/nobunaga-3-install.js C:\work_han\workspace0
```

`.tmp/nobunaga-3-installed.zip`에 HDI와 전용 폰트를 제공한다.
실제 부팅과 게임 실행은 에뮬레이터에서 별도 확인한다.

### 유럽전선 FD → HDI 설치

원본 HDM A·B·C의 31개 파일을 공통 HDI의 `EUROPE` 폴더에 설치하고 6개 파일을
패치한다. 루트에 `SUBST.EXE`를 설치하고, `EUROPE.BAT`에서 게임 폴더를 C 드라이브로
연결한 뒤 `ALLBLANK.COM`, `KOEI.COM` 순으로 실행한다. `empty_SAVEDATA`는 HDI 내부의
`SAVEDATA`로 설치한다. ZIP에는 HDI와 전용 폰트 두 개를 넣으며 보조 게임 파일은
HDI 내부에만 배치한다. 직접 파일 패치도 유지한다.

```powershell
node test/europe-sensen-install.js C:\work_han\workspace0
```

`.tmp/europe-sensen-installed.zip`을 생성한다. 실제 게임 실행은 에뮬레이터에서 별도 확인한다.

### 태합입지전 1 FD → HDI 설치

Set 2 원본 HDM A·B·C 세 장에서 원본 32개를 읽어 공통 HDI의 `TAIKOU1` 폴더에
설치하고 11개 파일을 패치한다. `ALLBLANK.COM`과 초기 저장 파일은 HDI 내부의
`ALLBLANK.COM`, `SAVE.DAT`로 설치하며 ZIP에 별도로 넣지 않는다. 부팅 시
`TAIKOU1.BAT`가 `ALLBLANK.COM`, `KOEI.COM` 순으로 실행한다.

```powershell
node test/taikou-risshiden-1-install.js C:\work_han\workspace0
```

`.tmp/taikou-risshiden-1-installed.zip`에 HDI와 전용 폰트를 제공한다.
실제 부팅과 게임 실행은 에뮬레이터에서 별도 확인한다.

### 노부나가의 야망 2 두 판본 FD → HDI 설치

BGM 지원 384KB판과 BGM 없는 v1.0 Set 1은 각 게임 페이지의 설치 manifest를
사용한다. 해당 판본의 원본 HDM A·B 두 장을 선택하면 공통 HDI의 `NB2` 폴더에
설치한다. BGM판은 원본 23개와 패치 11개, BGM 없는 판은 원본 32개와 패치 17개를
검증한다. 같은 폴더에 두 판본이 섞여 있어도 파일별 크기와 SHA-256으로 구별한다.

기준 HDI의 실행 구성에 맞춰 `SUBST.EXE`를 루트에 넣고 `NB2.BAT`에서
`SUBST C: A:\NB2`, `C:`, `ODAMAIN.EXE` 순으로 실행한다. 공통 템플릿 사본의
DOS 설정은 가상 86 메모리 관리자를 사용하지 않도록 구성한다. 두 페이지 모두
직접 파일 패치를 유지하며, 결과 ZIP에는 HDI와 `nobu2-BISCO.bmp`를 함께 넣는다.

```powershell
node test/nobunaga-2-install.js C:\work_han\workspace0
```

`.tmp/nobunaga-2-bgm-installed.zip`, `.tmp/nobunaga-2-no-bgm-installed.zip`을
생성한다. 실제 부팅·게임·BGM 동작은 에뮬레이터에서 별도 확인한다.

### 마크로스 1 FD → HDI 설치

`2027.01.03`판은 풀네임 지원과 대사 전수 조사·수정을 반영했다. 기존 FD용
`MAC.EXE` 원본 검증값을 유지하며, 추가 원본 실행 파일도 별도 해시로 확인한다.
두 실행 파일은 같은 최신 한글 결과를 생성한다. 공용 패키지를 사용하므로 직접
파일 패치와 FD → HDI 설치 패치 모두 최신 110개 파일을 적용한다.

원본 HDM 디스크 1·2·3·4(오프닝)에서 필요한 493개 파일을 읽어 공통 HDI의
`MAC1` 폴더에 설치하고 현재 패치 110개를 적용한다. 예제 HDI는 B 드라이브를
사용하지만 현재 패치는 C 드라이브 기준이므로 `MAC1.BAT`에서
`SUBST C: A:\MAC1`, `C:`, `MAC.EXE` 순으로 실행한다. 예제의 `SUBST.EXE`를
결과 HDI 루트에 함께 설치한다. 예제와 다른 패치 파일 4개도 현재 manifest를 따른다.

오프닝 디스크에는 파일 끝 뒤로 공유된 FAT 연결이 남아 있다. 입력 플로피는 읽기
전용으로 처리하고 실제 파일 크기 안에서 사용하는 클러스터의 중복을 검사한다.
쓰기 대상 HDI의 전체 FAT 연결 중복 검사는 유지한다.

```powershell
node test/macross-1-install.js C:\work_han\workspace0
```

`.tmp/macross-1-installed.zip`을 생성한다. 실제 에뮬레이터 실행은 별도 확인한다.

### 데드 오브 더 브레인 1 FD → HDI 설치

원본 HDM A·B·C·D 네 장에서 464개 파일을 읽어 공통 HDI의 `DOB` 폴더에 설치하고
기존 82개 한글 패치를 적용한다. FAT 한 개와 32개 루트 항목을 사용하는 HDM도 읽는다.
실행 엔진은 원본 디스크의 `ADV98V.OVL`을 사용한다. 원본 FLAG 상태를 보존하고
256바이트 영 초기화 `FLAG0`을 추가한다. 부팅 시 `DOB1.BAT`가 `ADVSHELL.COM`을
실행한다. 폰트는 결과 HDI와 같은 위치에 둔다.

```powershell
node test/dead-of-the-brain-1-install.js C:\work_han\workspace0
```

`.tmp/dead-of-the-brain-1-installed.zip`을 생성한다. 부팅·게임 실행은 에뮬레이터에서
별도로 확인해야 한다.

### 칭기스 칸 HDM 설치

칭기스 칸 페이지의 이미지 설치는 원본 HDM A·B·C(User) 세 장만 입력받는다.
`jpn-pc98`와 `kor-pc98` 폴더는 로컬 검증용이며 브라우저 설치에는 사용하지 않는다.
HDM의 원본 21개 파일을 공통 HDI의 `GK2`에 복사하고 4개 파일을 패치한다.
일본어 DOS 파일명을 보존하고 `ALLBLANK.COM`을 추가한다. 새 HDI의 `SAVEDATA`는
`empty_SAVEDATA`로 초기화한다. 두 파일은 HDI 내부에만 넣고 ZIP에는 별도로 넣지 않는다.
부팅 시 `GK2.BAT`에서 `ALLBLANK.COM`, `KOEI.COM` 순으로 실행한다.
전용 `gkhan2-BISCO.bmp`는 결과 HDI와 같은 위치에 제공한다.

```powershell
node test/genghis-khan-2-install.js C:\work_han\workspace0
```

`.tmp/genghis-khan-2-installed.zip`을 생성한다. 에뮬레이터 실행 확인은 별도로 필요하다.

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
