# RPG Maker MV / MZ Cheat UI Plugin Plus

[简体中文](README.md) | [English](README.en.md) | [日本語](README.ja.md) | [한국어](README.ko.md)

**RPG Maker MV / MZ**를 위한 현대적이고 완전 오프라인인 인게임 치트 및 디버그 UI 플러그인입니다.
[Justype/RPG-Maker-MV-MZ-Cheat-UI-Plugin](https://github.com/Justype/RPG-Maker-MV-MZ-Cheat-UI-Plugin),
[paramonos/RPG-Maker-MV-MZ-Cheat-UI-Plugin](https://github.com/paramonos/RPG-Maker-MV-MZ-Cheat-UI-Plugin),
[notch1p/RPG-Maker-MV-MZ-Cheat-UI-Plugin](https://github.com/notch1p/RPG-Maker-MV-MZ-Cheat-UI-Plugin)을 기반으로
재구성했습니다.

UI를 **Vue 3 + Vuetify 4**로 마이그레이션했고, 소스 코드 전체를 **TypeScript + Vue 싱글 파일 컴포넌트**(Options API)로
전환했습니다. Go 원클릭 설치 프로그램, 맵 이벤트 시각화, 이벤트 분석기, 스냅샷 비교, 세이브 타임머신, 메시지 로그,
워치 오버레이 등 다양한 기능을 추가했습니다. UI는 간체 중국어, English, 日本語, 한국어를 지원하며 인터넷 연결 없이
사용할 수 있습니다.

![General panel](assets/screenshot-general.png)

## 목차

- [하이라이트](#하이라이트)
- [기능 개요](#기능-개요)
- [스크린샷](#스크린샷)
- [설치](#설치)
- [시작하기 및 단축키](#시작하기-및-단축키)
- [핵심 모듈](#핵심-모듈)
- [브라우저 UI 미리보기](#브라우저-ui-미리보기)
- [빌드](#빌드)
- [테스트](#테스트)
- [프로젝트 구조](#프로젝트-구조)
- [설정 및 데이터 디렉터리](#설정-및-데이터-디렉터리)
- [동작 원리](#동작-원리)
- [문제 해결](#문제-해결)
- [버전 및 릴리스](#버전-및-릴리스)
- [라이선스 및 크레딧](#라이선스-및-크레딧)

## 하이라이트

- **현대화된 소스**: TypeScript + Vue 3 싱글 파일 컴포넌트 + Vuetify 4. 템플릿은 빌드 시 render 함수로 컴파일되며
  runtime-only Vue를 사용하고 `tsc` + `vue-tsc`로 엄격한 타입 검사를 수행합니다.
- **두 가지 설치 방법**: 압축을 풀어 바로 쓰는 MV / MZ 아카이브, 또는 엔진을 자동 감지해 기존 `main.js`에 로더를
  주입하는 Go 원클릭 설치 프로그램. 설치 프로그램을 다시 실행하면 다른 플러그인의 `main.js` 수정을 깨뜨리지 않고 업그레이드됩니다.
- **완성된 액터 및 데이터베이스 편집기**: 액터, 파티, 아이템, 무기, 방어구, 스킬, 적, 적 그룹, 직업, 스위치, 변수를 편집할 수
  있으며 드래프트, 타입 필터, 즐겨찾기, 잠금, 아이콘 / 걷기 그래픽 / 프로필 미리보기, 호버 상세 카드를 지원합니다.
- **맵 이벤트 및 이벤트 분석**: 실제 타일셋 맵 렌더링, 확대 / 추적 / 레이어, 플로팅 미니맵, 실제 걷기 그래픽, 이벤트 브라우저,
  이벤트 분석기, 전체 맵 검색.
- **세이브 보호**: 세이브 타임머신은 자동 스냅샷, 롤백, 다른 슬롯으로 복원, 가져오기 / 내보내기를 지원합니다. 스냅샷 비교로
  게임 상태 차이를 확인할 수 있으며 모든 설정과 데이터는 원자적 쓰기와 손상 파일 보존을 사용합니다.
- **전역 변수 및 디버그 도구**: 게임 / 플러그인 JS 전역을 폴더 트리로 탐색하고 편집하며 JSON 편집, 즐겨찾기, 실행 취소,
  이벤트 명령 트리, 디버그 REPL, 개발자 도구를 제공합니다.
- **워치 및 인게임 오버레이**: 모든 패널에서 스위치, 변수, 이벤트, 액터, 전투 수치, 아이템, 통계를 워치 목록에 추가할 수 있으며,
  치트 창을 닫아도 게임 화면 위에 오버레이가 유지됩니다.
- **UI 및 다국어**: 드래그 / 크기 조절 / 유휴 시 페이드되는 메인 창, 팝아웃 창, 기능 찾기(Ctrl+P), 포터블 설정 백업,
  패널 상태 영구 저장, 간체 중국어 / English / 日本語 / 한국어 UI.

## 기능 개요

| 그룹 | 패널 | 주요 기능 |
| --- | --- | --- |
| 일반 | 일반 | 벽 통과, 파티 무적, 마우스 클릭 이동 / 순간이동, 골드 및 잠금, 이동 속도 / 고정 속도 / 강제 잠금, 게임 속도(전체 장면 / 전투 중 / Ctrl 누르고 있으면 임시 가속), 빠른 작업, 디버그 REPL, 이벤트 검사, 디버그 메뉴, 개발자 도구, 팝아웃 창 |
| 전투 및 액터 | 전투 | 랜덤 인카운터 비활성화, 일격 필살, 인카운터 카운트 동결, 인카운터 걸음 수 변경, 인카운터 / 승리 / 패배 / 도주 / 중단, 적과 파티의 HP / MP / TP 일괄 또는 행별 편집 및 잠금, 아군 상태 추가 / 삭제, 아군 TP 편집 |
| 전투 및 액터 | 게임 통계 | 플레이 시간, 걸음 수, 골드, 세이브 / 전투 / 승리 / 도주 횟수 확인 및 수정, 현재 맵, 좌표, 파티 인원, 엔진 표시, 통계 초기화 |
| 전투 및 액터 | 레벨 / 능력치 | 액터별 이름, 직업, 레벨, 경험치, 8개 능력치, 장비, 스킬, 상태, 능력치 강화 / 약화(단계와 남은 턴), 스킬 타입 활성 / 봉인 편집, 무적 모드, 레벨 유지 전직, 직업 습득 스킬 미리보기 |
| 전투 및 액터 | 파티 | 현재 파티와 전투 순서 관리, 멤버 추가 / 제거, 전투 멤버 전환, 액터 클릭 시 편집기 열기 |
| 전투 및 액터 | 액터 | 파티에 없는 액터를 포함한 데이터베이스 전체 액터 탐색, 검색 / 필터(전체 / 파티 / 기타), 장비 · 스킬 · 상태 편집, 파티에 추가 |
| 아이템 및 스킬 | 아이템 / 무기 / 방어구 / 스킬 | 보유 수량 / 보유 상태 수정, 수량 잠금, 원본 타입으로 필터, 즐겨찾기 및 필터, ID / 아이콘 숨기기, 스킬 추가 · 삭제 · 조정 |
| 데이터베이스 | 적 / 적 그룹 · 전투 / 아이템 / 무기 / 방어구 / 스킬 / 직업 / 상태 DB | 드래프트 편집, 적용, 폐기, 초기화, 검색, 다열 목록, 아이템 / 무기 / 방어구의 유형, 가격, 소모품, 사용 설정, 피해, 효과, 특성, 능력치 보정 편집, 아이콘 / 적 이미지 미리보기, 호버 상세 카드, TCG 정보 카드, 적 그룹 패널에서 일반 / 사용자 지정 전투 시작 및 전투 중 증원 소환 |
| 변수 및 스위치 | 변수 / 스위치 | 검색(공백으로 구분한 여러 키워드), 잠금 / 해제, 미리보기 및 필터, 즐겨찾기, ID 숨기기, 일괄 작업, 페이지네이션, 대용량 테이블 최적화 |
| 변수 및 스위치 | 전역 변수 | `$dataXxx`, 게임 전역, 플러그인 전역을 폴더 트리로 탐색, 중첩 객체로 진입, 숫자 / 문자열 / 불리언 직접 편집, 배열과 객체 JSON 편집, 속성 추가 / 삭제, 현재 레벨 및 재귀 심층 검색, 전체 경로로 즐겨찾기, 최근 50회 실행 취소 |
| 맵 및 이벤트 | 맵 이벤트 | 실제 타일셋 맵 / 레이더 보기, 확대 / 이동 / 추적 / 전체 맵, 레이어 토글(통행 불가 타일, 저장 지점, 실제 걷기 그래픽 포함), 플로팅 미니맵(Alt+N), 이벤트 브라우저(검색 / 필터 / 정렬 / 양방향 연동), 독립 맵 창, A-D 셀프 스위치, 공통 이벤트, 현재 이벤트 강제 실행, 지우기 / 복원, 이벤트 이동, 이벤트 옆으로 이동 |
| 맵 및 이벤트 | 순간이동 / 저장 위치 | 맵 선택 및 좌표 미리보기, "맵 중앙" 버튼, 명시적 순간이동, 저장 위치와 단축키 관리, 미니맵 셀 클릭 선택, 더블 클릭 순간이동 |
| 맵 및 이벤트 | 이벤트 분석기 | 바라보는 방향 / 근처 / 탐색으로 이벤트 찾기, 트리거, 페이지 조건, 스위치 / 변수 현재 값, 펼칠 수 있는 명령 트리(공통 이벤트 재귀 및 루프 표시) 확인, 단일 명령에서 실행, 워치 추가, 대사 / 선택지 / 스크립트 / 주석 / 플러그인 명령 / 이벤트 이름으로 전체 맵 검색 |
| 세이브 및 안전 | 저장 위치 / 세이브 슬롯 / 세이브 타임머신 | 각 슬롯의 맵 / 플레이 시간 / 저장 시각 / 크기 확인, 직접 불러오기 또는 덮어쓰기, 세이브 자동 스냅샷, 같은 슬롯 / 다른 슬롯으로 복원, 가져오기 / 내보내기, 비우기 |
| 세이브 및 안전 | 스냅샷 비교 | 변수, 스위치, 이벤트, 셀프 스위치, 액터, 적, 파티, 위치, 화면, 플러그인 값, 아이템 기록, 현재 게임 또는 다른 스냅샷과 비교해 추가 / 제거 / 변경을 그룹으로 표시, 이름 · 메모 편집, 교체, 개요 |
| 로그 및 도구 | 메시지 로그 | 최근 1000개 대화(화자, 얼굴 / 초상화, 맵, 시각, 플레이어 선택지) 캡처, 검색, 텍스트 내보내기, 비우기, 글꼴과 크기 조정, 선택적 디스크 저장 및 보관 / 비우기 규칙 |
| 로그 및 도구 | 워치 / 유틸리티 | 모든 패널에서 워치 항목 추가, 별칭, 정렬, 원본 패널로 이동, 인게임 오버레이(드래그 / 접기 / 불투명도), 유틸리티에서 그림, 화면 효과, 오디오, 게임 타이머(동결 / 종료) 관리 |
| 설정 | 게임 옵션 / 외관 / 단축키 / 정보 | 항상 달리기 / 명령 기억 / 볼륨 / MZ 터치 UI 변경 및 고정, 테마, 색상 스타일, 강조 색상, 불투명도, 사이드바, UI 언어, 그룹별 단축키 편집, 버전 / 엔진 / 장면 / 맵 / 실행 환경 정보 및 복사 가능한 진단, 포터블 설정 내보내기 / 가져오기 |

## 스크린샷

> 아래 스크린샷은 모두 브라우저 UI 미리보기(`pnpm preview`)의 데모 데이터로 촬영했으며, 실제 치트 UI 컴포넌트를 표시합니다.

| 일반 | 전투 |
| --- | --- |
| ![General panel](assets/screenshot-general.png) | ![Battle panel](assets/screenshot-battle.png) |

| 레벨 / 능력치 | 적 데이터베이스 |
| --- | --- |
| ![Level / Stats panel](assets/screenshot-stats.png) | ![Enemy database](assets/screenshot-database.png) |

| 맵 이벤트 | 전역 변수 |
| --- | --- |
| ![Map event panel](assets/screenshot-map-event.png) | ![Global variable panel](assets/screenshot-global-variable.png) |

| 게임 통계 | 유틸리티 |
| --- | --- |
| ![Game stats panel](assets/screenshot-game-system.png) | ![Utility panel](assets/screenshot-utility.png) |

| 게임 옵션 | 외관 |
| --- | --- |
| ![Game options panel](assets/screenshot-game-options.png) | ![Appearance panel](assets/screenshot-appearance.png) |

## 설치

둘 중 하나를 선택하면 됩니다. 두 방법 모두 최종적으로 `cheat/init/import.js`를 로드합니다.

### 방법 1: 아카이브

1. `mv-*.zip` 또는 `mz-*.zip`(`mv-latest.zip` / `mz-latest.zip`도 가능)을 다운로드합니다.
2. 게임 루트 디렉터리(`Game.exe`가 있는 폴더)에 바로 압축을 풀어 덮어씁니다.

| 아카이브 | 최상위 디렉터리 | 압축 해제 결과 |
| --- | --- | --- |
| `mv-*.zip` | `www/cheat/`, `www/js/main.js` | MV 파일은 자동으로 `www/`에 배치 |
| `mz-*.zip` | `cheat/`, `js/main.js` | MZ 파일은 루트에 바로 배치 |

아카이브 방식은 게임 원본 `main.js`를 교체합니다. 업그레이드 전에 원본 파일을 보관하는 것을 권장합니다.

**MZ + FOSSIL**: [FOSSIL](https://github.com/FossilMZ/fossil-MV-MZ) 게임은 `FOSSILindex.html`로 시작하며 `js/main.js`를
실행하지 않습니다. 게임 루트의 `index.html`과 이미 존재하는 `FOSSILindex.html`의 시작 `<script>` 앞에 다음 한 줄을 추가하세요:

```html
<script type="text/javascript" src="cheat/init/import.js"></script>
```

### 방법 2: Go 원클릭 설치 프로그램

`make installer`는 현재 플랫폼용 `cheat-installer`(Windows는 `cheat-installer.exe`)를 생성하며 현재 프로덕션 `cheat/` 파일을
내장합니다. 게임 루트(`Game.exe`가 있는 폴더)에 두고 더블 클릭하면 수동 압축 해제나 폴더 선택 없이 설치됩니다:

- `index.html` + `js/main.js`를 자동으로 찾고(루트 또는 `www/`, `package.json`의 `main`도 지원) `js/rmmz_core.js` /
  `js/rpg_core.js`로 MV / MZ를 판별합니다.
- 내장 `cheat/`를 웹 루트로 복사합니다.
- `js/main.js`를 교체하지 않고 **수정**하여 파일 끝에 `cheat/init/import.js` 로더를 주입합니다. MZ는 `main.run()` 전에
  오류 격리도 주입해 치트 모듈 로드 실패가 게임 시작을 막지 않습니다.
- MZ는 `index.html`과 이미 존재하는 `FOSSILindex.html` 둘 다에 진입 태그를 삽입해 FOSSIL이 진입 페이지를 재생성해도 유지됩니다.
- 첫 수정 전에 각 원본 파일을 `<파일>.cheat-backup`으로 백업합니다(`js/main.js`, `index.html`, `FOSSILindex.html` 각각 백업,
  기존 백업은 덮어쓰지 않음).
- 진입 파일에 이미 치트 로더가 있으면(구버전 아카이브가 통째로 교체한 파일 포함) 수정을 건너뛰고 `cheat/`만 업데이트하므로
  설치 프로그램을 다시 실행하는 것만으로 업그레이드됩니다.
- 기본적으로 실행 파일이 있는 폴더를 사용하며 `-path <디렉터리>`, `-engine mv|mz`, `-no-pause`, `--version`도 지원합니다.

`make installer-all`은 아래를 한꺼번에 생성합니다:

| 산출물 | 플랫폼 |
| --- | --- |
| `cheat-installer-windows-amd64.exe` / `cheat-installer-windows-arm64.exe` | Windows x64 / ARM64 |
| `cheat-installer-linux-amd64` / `cheat-installer-linux-arm64` | Linux x64 / ARM64 |
| `cheat-installer-darwin-amd64` / `cheat-installer-darwin-arm64` | macOS Intel / Apple Silicon |

설치 프로그램은 `CGO_ENABLED=0` 정적 바이너리이며 크로스 컴파일에도 대상 툴체인이 필요 없습니다. macOS에서 서명되지 않은
프로그램이 처음 실행되지 않으면 "시스템 설정 > 개인 정보 보호 및 보안"에서 허용하거나
`xattr -d com.apple.quarantine ./cheat-installer-darwin-arm64`를 실행하세요.

원래 진입 파일로 되돌리려면 해당 `.cheat-backup`을 원래 파일 이름으로 복사하면 됩니다.

### 업그레이드

1.4 또는 2.0에서 덮어쓰기 설치 / 설치 프로그램 재실행으로 업그레이드할 수 있습니다. 기존 설정, 단축키, 세이브 스냅샷과
호환되며 구버전 설정 디렉터리는 첫 로드 시 자동 마이그레이션됩니다.

### RPG Maker Online(RMO)에서 사용

이 플러그인은 브라우저 기반 관리자 [RPG-Maker-Online](https://github.com/233lol/RPG-Maker-Online)도 지원합니다:

- RMO를 `-cheat-dir <이 저장소의 cheat-engine/www/cheat 폴더>`(또는 `RMO_CHEAT_DIR` 환경 변수)로 시작하면 게임 디렉터리를
  수정하지 않고 모든 게임에 `/cheat/`를 제공합니다. 게임 web 루트에 `cheat/` 폴더만 복사한 경우에도 RMO가
  `cheat/init/import.js`를 감지해 로더를 자동 주입합니다(`main.js` 수정 불필요).
- RMO 런타임은 NW.js 호환 계층과 가상 파일 시스템을 제공합니다. 설정, 세이브 타임머신, 스냅샷은 `<webroot>/cheat-settings/`에
  저장되며 RMO에서는 게임 서브도메인의 브라우저 `localStorage`에 미러링됩니다(새로고침 후에도 유지되지만 브라우저별 저장이며
  용량 제한이 있습니다).
- 독립 치트 창과 지도 창도 사용할 수 있습니다. DevTools처럼 실제 NW.js가 필요한 기능은 브라우저 환경에서 제한됩니다.

## 시작하기 및 단축키

게임 안에서 <kbd>Ctrl</kbd>+<kbd>C</kbd>를 누르면 치트 창을 열고 닫을 수 있습니다. 제목 표시줄을 드래그해 이동하고 가장자리를
드래그해 크기를 조절할 수 있으며 크기와 위치가 기억됩니다. 열리면 자동으로 포커스되고 게임 키 입력을 차단해 텍스트를 입력하는 동안
캐릭터가 움직이거나 메뉴가 열리지 않습니다. <kbd>Esc</kbd>로 닫습니다. 버전과 커밋은 창 하단에 표시됩니다. 사이드바는 접거나
숨길 수 있고 독립 창으로 팝아웃할 수도 있습니다.

기본 단축키(모두 설정 > 단축키에서 변경하거나 비울 수 있음):

| 단축키 | 동작 |
| --- | --- |
| <kbd>Ctrl</kbd>+<kbd>C</kbd> | 치트 창 열기 / 닫기 |
| <kbd>Ctrl</kbd>+<kbd>P</kbd> | 기능 찾기(패널 / 설정 항목 / 단축키 동작) |
| <kbd>Ctrl</kbd>+<kbd>B</kbd> | 세이브 타임머신 |
| <kbd>Ctrl</kbd>+<kbd>H</kbd> | 메시지 로그 |
| <kbd>Ctrl</kbd>+<kbd>M</kbd> | 저장 위치 |
| <kbd>Alt</kbd>+<kbd>N</kbd> | 플로팅 미니맵 표시 전환 |
| <kbd>Ctrl</kbd>+<kbd>S</kbd> / <kbd>Ctrl</kbd>+<kbd>Q</kbd> | 빠른 저장 / 빠른 불러오기(기본 슬롯 1) |
| <kbd>Ctrl</kbd>+<kbd>T</kbd> | 타이틀로 돌아가기 |
| <kbd>Alt</kbd>+<kbd>W</kbd> | 벽 통과 전환 |
| <kbd>Alt</kbd>+<kbd>M</kbd> | 마우스 클릭 순간이동 전환 |
| <kbd>Alt</kbd>+<kbd>1</kbd> / <kbd>Alt</kbd>+<kbd>0</kbd> | 적 HP 1 / 적 완전 회복 |
| <kbd>Alt</kbd>+<kbd>2</kbd> / <kbd>Alt</kbd>+<kbd>9</kbd> | 아군 피해 / 아군 완전 회복 |
| <kbd>F12</kbd> | 개발자 도구 |

기타 참고:

- 내비게이션은 일반, 액터 / 아이템, 데이터베이스, 세이브, 설정으로 구성되며 "설정"과 "세이브" 그룹은 기본적으로 접혀 있고
  펼침 상태를 기억합니다.
- 검색은 공백으로 구분한 여러 키워드를 순서와 무관하게 지원합니다. 검색어, 필터 토글, 페이지 크기, 페이지 번호, 마지막으로
  연 패널은 영구 저장됩니다.
- 불러오기, 새 게임, 전투 종료, 맵 이동 후 현재 패널이 자동으로 새로고침됩니다.
- 행의 눈 아이콘으로 워치에 추가할 수 있고, 기능 찾기로 어디서든 바로 이동할 수 있습니다.
- UI 언어는 설정 > 외관에서 바꿉니다(간체 중국어 / English / 日本語 / 한국어).

## 핵심 모듈

### 세이브 타임머신

기본 단축키 <kbd>Ctrl</kbd>+<kbd>B</kbd>. 세이브를 망가뜨리는 것이 가장 무섭기 때문에 이 패널이 되돌리기를 제공합니다.

- **두 가지 자동 스냅샷 시점**: **게임 내 저장 후**(직접 켜야 함, 기본 꺼짐)와 **매 복원 전**(항상 켜짐, 토글과 무관).
  "수동 새로 만들기"나 메모 입력은 없습니다.
- **보관 개수**: 슬롯당 최근 N개만 보관(조정 가능, 기본 5개).
- **원래 슬롯으로 복원**: 스냅샷을 원래 슬롯에 되돌립니다. 덮어쓰기 전에 덮어씌워지는 세이브의 스냅샷을 자동으로 남기므로 복원
  자체도 되돌릴 수 있습니다. 이 백업이 실패하면 복원을 중단하며, 안전장치 없이 덮어쓰지 않습니다.
- **다른 슬롯으로 복원**: 원래 슬롯을 건드리지 않고 다른 슬롯으로 복사합니다.
- **가져오기 / 내보내기**: 모든 스냅샷을 하나의 JSON(데이터 포함)으로 내보내 다른 기기 / 슬롯에서 가져올 수 있습니다.
  가져오기는 기존 스냅샷을 덮어쓰지 않습니다. 파일 64 MB, 1회 최대 5000개 제한이며 형식 버전 불일치나 검증 실패는 해당 항목을
  거부 / 건너뜁니다.
- **비우기**: 모든 스냅샷을 삭제합니다.

각 행에는 슬롯, 현재 불러온 표시, 저장 횟수, 맵 이름, 저장 내 플레이 시간, 파일 크기, 저장 시각, 스냅샷 캡처 시각과 상대 시각이
표시되며 복원된 스냅샷에는 복원 횟수가 표시됩니다. 자동 스냅샷은 `$gameSystem._saveCount`로 중복을 제거해 "한 번의 저장 = 최대 한 개의
스냅샷"을 보장하고 새 게임 / 불러오기 후 표시를 초기화합니다. 저장 실패 시 스냅샷을 남기지 않으며 훅 내 예외는 경고만 출력하고
게임 저장 흐름에 영향을 주지 않습니다. 복원 전 스냅샷은 저장 횟수로 정확히 판단해 이미 스냅샷이 있는 세이브는 중복 생성하지 않습니다.

스냅샷 파일은 엔진 원본 형식(MV: `<id>.rpgsave`, MZ: `<id>.rmmzsave`)으로 저장되므로 이름을 바꿔 `save/`에 되돌릴 수도 있습니다.
복원 시 MV `global.rpgsave` / MZ `global.rmmzsave` 세이브 인덱스도 갱신되어 "다른 슬롯으로 복원"한 세이브가 게임 불러오기 목록에
즉시 보입니다. 복원 대상은 **디스크의 세이브**입니다. 현재 그 슬롯을 플레이 중이라면 게임에서 한 번 저장(또는 다른 슬롯으로 전환해
불러오기)한 뒤 다시 불러와야 반영됩니다.

데이터는 `<설정 디렉터리>/save-backups/`에 있습니다:

```
index.json          # 스냅샷 인덱스(메타데이터), 손상 / 누락 시 <id>.json으로 재구성
<id>.json           # 스냅샷 하나의 메타데이터
<id>.rpgsave        # MV 스냅샷 데이터(JSON + LZString)
<id>.rmmzsave       # MZ 스냅샷 데이터(pako)
```

자동 스냅샷 설정은 `save-backups/config.json`(기본값):

```json
{ "autoOnSave": false, "autoSaveInterval": 1, "autoKeep": 5 }
```

`autoSaveInterval`은 "저장 횟수가 N의 배수일 때 저장"을 뜻하며 N=1이면 매번 저장합니다.

### 스냅샷 비교

언제든 현재 게임 상태를 스냅샷으로 기록하고 현재 게임 또는 다른 스냅샷과 비교합니다. 최대 30개를 보관하며 각 스냅샷은
`cheat-settings/snapshots/`에 별도 JSON 파일로 저장됩니다. 비교 범위:

- 변수, 스위치, 맵 이벤트와 셀프 스위치;
- 액터(직업, 이명, 강화, 슬롯별 장비, 이미지 이름, 플러그인 필드), 파티 시스템, 위치와 탈것;
- 전투 중인 적(양쪽이 같은 전투에 있지 않으면 안내만 표시하고 적은 비교하지 않음);
- 화면(날씨 / 타이머 / 픽처), 플러그인 값, 아이템.

결과는 추가 / 제거 / 변경으로 그룹화하고 상단에 합계를 표시하며 "개요" 탭에서 그룹별 건수와 상위 3개 변경을 보여줍니다.
스위치 / 시스템 스위치 / 타이머는 켜짐 / 꺼짐으로 표시하고 골드는 통화 단위를 포함합니다. 이름과 메모 편집, 양쪽 교체, 현재 게임과
일괄 비교, 스냅샷 단축키를 지원합니다. 그룹당 최대 200개 변경과 남은 개수를 표시하며 읽기 실패 시 안내를 표시합니다.

### 맵 이벤트 및 이벤트 분석기

맵 이벤트 패널은 치트 UI를 상호작용 가능한 맵 브라우저로 바꿉니다:

- **맵 보기**: 실제 타일셋 렌더링(지면, 오토타일, 그림자, 상층 타일)과 드래그 확대, 이동, 플레이어 추적, 전체 맵, 명시적 순간이동,
  맵 크기 옵션. 리소스가 없으면 레이더 그리드로 자동 대체됩니다. 레이어로 그리드, 그림자, 통행 불가 타일, 저장 지점, 실제 걷기
  그래픽을 개별 전환할 수 있습니다.
- **플로팅 미니맵**: 모서리, 추적 / 전체, 불투명도, 마커, 걷기 그래픽 설정 가능. 상단 핸들을 드래그하거나 방향키로 위치를 미세
  조정(Shift 가속)하며 `map-minimap.json`에 저장합니다. 셀 클릭으로 선택·위치 저장, 빈 땅 더블 클릭으로 이동, 이벤트 / 액터
  마커 클릭으로 해당 패널을 엽니다.
- **이벤트 브라우저**: 이름 / ID / 좌표 검색, 타입 / 상태 필터, ID / 거리 / 이름 정렬, 활성 페이지, 트리거, 우선순위, 이동 타입,
  걷기 그래픽, 메모, 명령 수, 첫 텍스트, A-D 셀프 스위치, 페이지 조건, 페이지 미리보기, 페이지 강제 전환 확인. 이벤트 지우기 / 복원,
  지정 셀로 이동, 이벤트 옆으로 이동, 페이지 새로고침, 공통 이벤트 실행, 현재 이벤트 강제 실행을 지원하며 목록과 맵 마커가 양방향으로
  연동됩니다.
- **독립 맵 창**: 맵 이벤트 패널만 표시하며 크기 조절과 실시간 새로고침을 지원합니다.

이벤트 분석기는 "바라보는 방향 / 근처 / 탐색"으로 맵 이벤트, 공통 이벤트, 적 그룹 이벤트를 찾고 트리거, 페이지 조건, 스위치 / 변수
현재 값, 명령 트리(공통 이벤트 재귀 및 루프 표시), 참조, 워치를 표시합니다. 단일 명령 실행도 지원합니다. 새로 추가된 "전체 맵 검색"은
대사 / 선택지, 스크립트 / 주석, 플러그인 명령, 이벤트 이름으로 모든 맵·공통 이벤트·적 그룹 이벤트를 스캔하며 진행률, 중지, 결과
페이지네이션을 지원하고 결과를 클릭하면 해당 이벤트 페이지로 바로 이동합니다.

### 전역 변수

RPG Maker 및 서드파티 플러그인이 정의한 JS 전역(`$dataSystem`, `$gameParty`, 플러그인 자체 전역 등)을 폴더 트리로 탐색하며
함수 / 메서드는 자동으로 필터링합니다. 중첩 객체 / 배열로 들어가고(레벨 진입 시 검색을 자동으로 비워 내부 변수가 숨겨지지 않음)
숫자 / 문자열 / 불리언을 직접 수정, 배열과 객체를 JSON으로 편집, 속성 추가 / 삭제가 가능합니다. 현재 레벨 검색과 재귀 심층 검색,
전체 경로 즐겨찾기, 최근 50회 실행 취소를 지원합니다.

### 워치 및 인게임 오버레이

스위치, 변수, 이벤트 분석기, 액터 능력치, 전투 HP·MP·TP, 아이템, 무기, 방어구, 전역 변수, 게임 통계, 파티 패널 모두 눈 아이콘으로
원클릭 워치 추가를 지원합니다. 워치 패널은 검색, 별칭, 정렬, 원본 패널로 이동을 지원하며 값은 현재 게임에서 실시간으로 읽습니다.

인게임 오버레이를 켜면 치트 창을 닫아도 화면 왼쪽 위에 작은 카드가 유지됩니다. 드래그 / 방향키 조정, 접기, 행 클릭으로 워치 패널
열기, 불투명도 조정, "클릭 허용"(끄면 클릭 통과)을 지원하며 위치와 상호작용 설정은 `watcher.json`에 저장됩니다.

### 포터블 설정 백업

설정 > 게임 옵션에서 외관, 단축키, 이 패널에서 명시적으로 변경한 게임 옵션을 내보내기 / 가져오기할 수 있습니다. 가져오기 전에
검증 오류, 경고, 항목별 변경 미리보기를 보여주고 그룹별로 적용 범위를 선택할 수 있습니다. 세이브, 잠금 / 즐겨찾기, 워치 목록,
맵 저장 위치는 포함하지 않습니다.

### 게임 옵션 고정

치트 패널에서 변경한 항상 달리기, 명령 기억, 각종 볼륨, MZ 터치 UI 옵션은 항목별로 "시작 시 고정"을 켤 수 있으며 게임을 시작할
때마다 플러그인이 다시 씁니다. 각 항목은 개별적으로 해제할 수 있습니다.

### 데이터 보호 및 자가 복구

- 설정과 스냅샷은 "임시 파일 + `fsync` + rename" 원자적 쓰기를 사용하며 MZ 세이브 복원도 동기 원자적 쓰기입니다.
- JSON이 손상되면 먼저 `<파일>.corrupt-<타임스탬프>`로 보존한 뒤 새 파일을 쓰며 원본을 바로 덮어쓰지 않습니다.
- `index.json`이 손상되거나 사라지면 `<id>.json` 메타데이터로 스냅샷 인덱스를 재구성하고 가져오기 도중 실패해도 이미 쓴 항목은
  인덱스에 등록합니다.
- 원자적 쓰기는 하루 이상 지난 오래된 `.tmp` 파일을 정리합니다.
- 구버전 `shortcuts.json`에 없는 `param` 필드는 자동으로 채워지고 직렬화할 수 없는 키 코드는 거부됩니다.
- 변수 잠금은 `structuredClone`으로 `Date` / `Map` / `Set` 타입을 보존합니다.
- NW.js에서는 설정을 항상 게임 디렉터리 파일에 쓰고 공유 `localStorage`를 사용하지 않습니다. 브라우저 모드만 설정 파일 경로별로
  분리된 `localStorage`로 대체합니다.

## 브라우저 UI 미리보기

테스트 게임이 없거나 NW.js를 설치하고 싶지 않다면 일반 브라우저에서 전체 UI를 확인할 수 있습니다:

```shell
pnpm preview          # 개발 빌드 미리보기(기본); http://127.0.0.1:8080/preview/
pnpm preview --prod   # 프로덕션 빌드 미리보기(vendor + 앱 코드가 make와 동일)
pnpm preview --port 9000
pnpm preview --port 9000 --host 0.0.0.0   # LAN 내 다른 기기에서 접속
```

- `pnpm preview`는 선택한 모드에 따라 Vue / Vuetify / Shiki / CSS와 앱 코드를 다시 생성합니다. `--prod`는 프로덕션 빌드와 같은
  화면을 보여주며 `pnpm preview:prod`도 사용할 수 있습니다.
- `preview/mock-game.js`의 데모 데이터(액터 / 아이템 / 이벤트 / 스위치 변수 / 이미지 / 타이머 등)와 실제 `cheat/init/setup.js`로
  치트 UI를 마운트하며 상단 도구 모음에서 패널과 UI 언어를 전환합니다.
- **UI를 눈으로 확인하기 위한 용도이며 기능 테스트가 아닙니다**: 세이브 슬롯 / 타임머신은 NW.js 파일 접근이 필요해 안내를
  표시하며, 맵은 타일셋 리소스가 없으면 레이더 보기로 대체됩니다. 메시지 로그는 처음에 비어 있습니다.
- 설정은 미리보기 페이지 자체의 `localStorage`를 사용해 실제 게임에 영향을 주지 않으며 `preview/`는 MV / MZ 아카이브에 포함되지
  않습니다.
- 페이지 하단에 진단 바가 내장되어 UI 미마운트 / 창 숨김 / 페이지 오류 시 URL, 뷰포트, 창 형상, 계산 스타일, 최근 오류를 표시하고
  원클릭 복사를 제공합니다. `?debug=1`로 강제로 펼칠 수 있습니다.
- 미리보기 페이지는 HTTP로 접근해야 합니다(ES Module 제한). `preview/index.html`을 직접 열지 마세요. 화면이 비거나 요소가 사라지면
  번역 / 광고 차단 브라우저 확장을 끄고 새로고침하세요.

## 빌드

### 사전 요구 사항

- [Node.js](https://nodejs.org/) >= 22(빌드 및 헤드리스 테스트, 테스트 스크립트는 내장 `WebSocket` 사용)
- [pnpm](https://pnpm.io/)
- GNU Make(Windows는 `winget install GnuWin32.Make`, `choco install make`, `scoop install make`)
- [Go](https://go.dev/) >= 1.22(Go 설치 프로그램 빌드 시에만 필요)

빌드 스크립트는 POSIX 셸 도구(`find` / `ln` / `printf` / `rm`은 `tools/*.mjs`로 대체)에 의존하지 않으므로 Windows /
macOS / Linux에서 Git Bash나 WSL 없이 `make`를 바로 실행할 수 있습니다.

### 주요 명령

```shell
# 의존성 설치 후 MV + MZ 패키지
pnpm i && make

make mv                 # MV만 패키지
make mz                 # MZ만 패키지
make dev                # Vue 개발 빌드로 패키지(경고 + Devtools)
make prod               # Vue 프로덕션 빌드로 전환 후 재패키지
make installer          # 현재 플랫폼용 Go 설치 프로그램 빌드
make installer-all      # Windows / Linux / macOS(amd64 + arm64) 빌드
make test-installer     # 설치 프로그램 테스트만 실행
make clean              # 빌드 산출물 정리
make check              # lint + format:check + test:unit + typecheck
```

`make` / `make mv` / `make mz`는 매번 Vue 프로덕션 빌드를 강제하므로 이전에 `make dev`를 실행했더라도 개발 빌드가 산출물에
섞이지 않습니다.

### 개발 검사

```shell
pnpm run lint             # ESLint
pnpm run format           # Prettier 자동 포맷
pnpm run format:check     # 포맷 검사만(CI)
pnpm run typecheck        # tsc(.ts) + vue-tsc(.vue) + 엄격 타입 검사
pnpm run build:cheat      # src 변환, 패널별 청크 분리, 공유 모듈 병합
pnpm run test:unit        # node --test 단위 테스트(게임 / nwjs-sdk 불필요)
pnpm run test:coverage    # 커버리지 리포트(Node.js >= 22.8)
pnpm run test:coverage:check # 커버리지 기준(CI)
pnpm run test:packaging   # 아카이브 구조 테스트, 먼저 make로 vendor 생성 필요
```

Vue 컴포넌트는 싱글 파일 컴포넌트(`.vue`, Options API)를 사용하며 `<template>`은 빌드 시 `@vue/compiler-sfc`로 render 함수로
컴파일되고 스타일은 `css/main.css`에 모입니다. `.vue` 스크립트와 템플릿은 `vue-tsc`(`tools/vue-typecheck/`의 격리된
TypeScript 6 API)로 검사합니다. `strictNullChecks` / `strictFunctionTypes` / `strictPropertyInitialization` /
`strictBindCallApply` / `useUnknownInCatchVariables` / `noUnusedLocals` / `noUnusedParameters` / `noUncheckedIndexedAccess`를
켜고 `noImplicitAny` / `noImplicitThis`는 디렉터리별로 단계적으로 적용 중입니다. 스타일 설정은 `.editorconfig`,
`.prettierrc.json`, `eslint.config.mjs`를 참고하세요.

공유 UI 문구는 `cheat-engine/src/js/strings.ts`와 `locales/`에 있으며 `t("common.search")`로 읽습니다.

### Vendor 빌드

| 명령 | 산출물 | 설명 |
| --- | --- | --- |
| `pnpm run vendor:shiki` | `cheat/libs/shiki.bundle.mjs` | Shiki 구문 강조(esbuild, 프로덕션 압축) |
| `pnpm run vendor:shiki:dev` | 동일 | 비압축 + 인라인 소스맵 |
| `pnpm run vendor:vuetify` | `cheat/libs/vuetify.js` | Vuetify 4 ESM(프로덕션 압축) |
| `pnpm run vendor:vuetify:dev` | 동일 | 비압축(스택 트레이스 가독) |
| `pnpm run vendor:vue` | `cheat/libs/vue.js` | runtime-only 프로덕션 빌드(SFC 템플릿 사전 컴파일) |
| `pnpm run vendor:vue:dev` | 동일 | runtime-only 개발 빌드(경고 + Devtools) |
| `pnpm run vendor:assets` | `css/vuetify.css`, `css/materialdesignicons.css`, `fonts/*` | npm 패키지에서 CSS와 글꼴 복사(아이콘은 사용 분량만 서브셋) |
| `pnpm run vendor:libs` | - | `vendor:vuetify` + `vendor:vue` + `vendor:assets` 실행 |

`make vendor`로 모든 vendor 파일을 생성할 수 있고 Makefile 의존성으로 자동 실행됩니다. `libs/`, `css/`, `fonts/`의 vendor 파일은
git 추적 대상이 아니므로 clone 후 `pnpm i && make`만 하면 자동으로 채워집니다.

### 빌드 산출물 및 아카이브 구조

빌드 산출물은 저장소 루트에 생성됩니다:

- `mv-<commit-hash>.zip` / `mz-<commit-hash>.zip`
- `mv-latest.zip` / `mz-latest.zip`(최신 빌드 심볼릭 링크, Windows에서 권한이 없으면 복사본으로 대체)
- Go 설치 프로그램 산출물(`make installer*`)

아카이브는 `tools/pack.mjs`로 생성합니다. MV 아카이브는 `www/` 접두사가 있고(MV 게임 루트), MZ 아카이브는 접두사가 없습니다.

## 테스트

### 단위 테스트 및 타입 검사

```shell
pnpm run test:unit            # node --test 단위 테스트
pnpm run test:coverage:check  # 단위 테스트 + 커버리지 기준(CI)
pnpm run typecheck            # tsc + vue-tsc
```

단위 테스트는 순수 함수, 설정 마이그레이션, i18n 가드, 패널 render 스모크 테스트, 세이브 스냅샷, 맵 이벤트, 전역 변수, 아이템
잠금, 단축키 경계, 창 형상 등을 다룹니다. `tests/unit/import-bootstrap.test.mjs`는 `node:vm`에서 classic `init/import.js`를
실행해 구버전 NW.js 안내, ResizeObserver 루프 오류 필터링, 중복 로드 방지를 검증합니다. 맵 이벤트 패널이 설정 파일만 쓰고
`localStorage`를 건드리지 않는지 확인하는 회귀 테스트도 있습니다.

### 헤드리스 E2E 테스트(NW.js)

테스트 게임은 저장소에 커밋하지 않습니다. 의존성과 `nwjs-sdk`를 준비한 뒤 다음 명령으로 고정 버전의 무료 테스트 게임 두 개를 `.gitignore` 대상인 `mv/`, `mz/`에 내려받을 수 있습니다:

```shell
pnpm run fetch:games         # MV: GameDev: The Beginning(고정 commit sparse checkout) + MZ: Hitori(SHA-256 검증)
pnpm run fetch:games:hp-bar  # 선택적 소형 MV 스모크 게임 HP Bar(mv/ 덮어쓰기)
HTTPS_PROXY=http://127.0.0.1:7890 pnpm run fetch:games  # 로컬에서 프록시가 필요할 때
```

다운로드물은 `.cache/test-games/`에 캐시되어 로컬에서는 한 번만 내려받고 재사용합니다. CI는 매 실행마다 새로 내려받습니다. 직접 배치해도 됩니다:

```
mv/   # MV 게임, www/index.html 필요
mz/   # MZ 게임, index.html 필요
```

```shell
pnpm test             # MV + MZ + 아카이브 구조
pnpm test:mv          # MV만
pnpm test:mz          # MZ만
pnpm test:packaging   # 아카이브 구조 테스트만
make test-installer   # Go 설치 프로그램 테스트
```

GameDev는 실제 MV 플러그인을 다수 포함해 NW.js bridge, 플러그인 로딩, 세이브, 터치 / 치트 레이어를 검증합니다. Hitori는 암호화된 MZ 리소스와 VisuStella 플러그인을 포함해 암호화 이미지 / 오디오와 실제 MZ 플러그인 호환성을 검증합니다. `node tools/fetch-test-games.mjs [all|mv|mz]`는 `--mv hp-bar`, `--force`, `--cache <dir>`, `--proxy <url>`도 지원합니다.

| 환경 변수 | 설명 |
| --- | --- |
| `NWJS_PATH` | `nw` 실행 파일 지정, 기본값은 scoop / PATH의 `nwjs-sdk` 자동 검색 |
| `NW_TEST_GPU=1` | 실제 GPU 사용, 기본값은 SwiftShader 소프트웨어 WebGL로 디스플레이 없이도 MZ 실행 가능 |
| `NWJS_ARGS` | nw.js에 추가로 전달할 인자 |
| `NW_TEST_KEEP_PROFILE=1` | 테스트 종료 후 임시 사용자 디렉터리 보존 |

각 실행은 현재 `cheat-engine/www/cheat`을 테스트 게임으로 동기화하고 `main.js`를 교체합니다. 설정 디렉터리와 `save/global.*`은
백업 후 테스트 종료 시 복원되며 테스트는 빈 세이브 슬롯만 사용해 기존 세이브를 덮어쓰지 않습니다. 시작 및 UI 마운트, 모든 패널,
단축키, 벽 통과 / 속도 / 게임 속도 / 랜덤 인카운터 / 무적, 골드 / 레벨 / 변수 / 스위치 / 순간이동 / 맵 이벤트 / 게임 통계,
디스크 영구 저장, 세이브 타임머신의 저장 / 스냅샷 / 복원 / 다른 슬롯 복사 / 빠른 불러오기 / 가져오기·내보내기, 데이터베이스
드래프트, 메시지 로그, 이벤트 분석기, 실제 맵 보기 / 미니맵 / 독립 맵 창, 다수의 안정성 회귀를 다룹니다.

### 성능 테스트

```shell
pnpm run test:perf              # 브라우저 UI 성능 테스트(Chromium / Chrome 필요)
pnpm run test:perf:compare      # 기준 커밋과 비교(기본 4e71ddd^)
pnpm run test:perf:js           # 순수 JS 로직 벤치마크(선택, 브라우저 불필요)
pnpm run test:perf:compare:js   # 순수 JS 벤치마크 최적화 전후 비교
```

브라우저 성능 테스트는 헤드리스 Chromium으로 `preview/`를 열고 데모 데이터를 확대한 뒤 내비게이션, 검색, 페이지네이션, 정렬,
필터, 데이터베이스 드래프트, 메시지 로그 가상 목록, 이벤트 브라우저, 이벤트 분석기, 전역 변수 심층 검색, 스냅샷 비교, 기능 찾기,
다이얼로그를 실제로 조작합니다. 조작부터 Vue 렌더링 / 레이아웃 완료 / 다음 프레임 그리기까지의 시간, 롱 태스크, 레이아웃·스타일
재계산 횟수, DOM 노드 수를 측정하고 두 번의 전체 내비게이션 사이클로 keep-alive 후 DOM / JS Heap 증가를 점검합니다.
`CHROME_PATH`로 브라우저를 지정하고 `PERF_SAMPLES`로 샘플 횟수(기본 5), `PERF_BUDGET_SCALE`로 예산 배율(CI 1.5)을 조정합니다.

## 프로젝트 구조

| 경로 | 설명 |
| --- | --- |
| `cheat-engine/src/` | Cheat UI 소스: TypeScript + Vue 3 싱글 파일 컴포넌트 + Vuetify 4 |
| `cheat-engine/src/panels/` | 기능 패널(`.vue` / 설정 패널 `.ts`) |
| `cheat-engine/src/components/` | 공용 컴포넌트(`SearchField`, `RefreshButton`, `PaginationFooter`, `PageJump` 등) |
| `cheat-engine/src/js/` | 유틸리티, Cheat API, 설정 및 상태 서비스 |
| `cheat-engine/src/js/locales/` | 간체 중국어 / English / 日本語 / 한국어 문구표 |
| `cheat-engine/src/js/map/`, `map-event/` | 실제 맵 / 미니맵 렌더링, 마커, 이벤트 분류, 이벤트 도구 |
| `cheat-engine/src/js/save-backup/` | 세이브 타임머신 모듈(형식 / 코덱 / 인덱스 / 가져오기·내보내기 / 설정) |
| `cheat-engine/src/js/snapshot/` | 스냅샷 수집, 저장, 차이 계산 |
| `cheat-engine/src/js/global-object/`, `actor/`, `message/`, `event-analyzer/`, `battle/`, `watch/` | 도메인 로직 모듈 |
| `cheat-engine/src/js/SettingsPath.ts`, `AtomicFile.ts`, `KeyValueStorage.ts` | 설정 경로 마이그레이션, 원자적 파일 쓰기, 키-값 저장 |
| `cheat-engine/src/js/LockService.ts`, `PanelState.ts`, `GameDataState.ts` | 잠금 서비스, 패널 상태 영구 저장, 게임 데이터 새로고침 이벤트 |
| `cheat-engine/src/js/EngineBridge.ts`, `CrossWindowState.ts`, `EngineStateSync.ts` | 메인 / 팝아웃 / 자식 창 통신 |
| `cheat-engine/src/init/` | 플러그인 진입점 및 초기화 |
| `cheat-engine/www/cheat/` | 빌드 산출물(`tools/build-cheat.mjs` 생성, gitignore) + 정적 리소스 |
| `cheat-engine/www/_cheat_initialize/mv|mz/` | 아카이브 방식 교체용 `main.js` |
| `installer/` | Go 원클릭 설치 프로그램: 게임 감지, 멱등 패치, 내장 payload 추출 |
| `tools/` | Vendor 스크립트, `build-cheat.mjs`, `pack.mjs`, `build-installer.mjs`, `preview.mjs` 등 |
| `tools/vue-typecheck/` | 격리된 `vue-tsc` + TypeScript 6 API 워크스페이스 |
| `preview/` | 브라우저 UI 미리보기 페이지와 mock 게임 데이터(아카이브 미포함) |
| `tests/`, `tests/unit/`, `tests/perf/` | NW.js E2E, 단위 테스트, 성능 테스트 |
| `assets/` | README 스크린샷 |
| `CHANGELOG.md` | 릴리스 변경 기록 |

## 설정 및 데이터 디렉터리

치트 플러그인의 영구 데이터는 게임 세이브 디렉터리가 아닌 게임 루트 아래에 저장됩니다:

| 엔진 | 설정 디렉터리 |
| --- | --- |
| MV | `www/cheat-settings/` |
| MZ | `cheat-settings/`(게임 루트) |

| 파일 | 내용 |
| --- | --- |
| `shortcuts.json` | 단축키 바인딩과 매개변수 |
| `gameSpeed.json` | 게임 속도 및 적용 장면 |
| `speed.json` | 이동 속도 / 고정 속도 |
| `locale.json` | UI 언어 |
| `appearance.json` | 테마, 색상 스타일, 강조 색상, 불투명도, 사이드바 / 내비 접기 / 페이드 및 표시 설정 |
| `panel-state.json` | 패널 검색, 필터, 페이지네이션, 마지막 패널, 창 형상, 펼친 그룹 |
| `game-options-meta.json` / `game-options-pinned.json` | 포터블 설정에서 기록한 게임 옵션과 "시작 시 고정" 설정 |
| `map-event.json` | 맵 이벤트 패널 보기 모드, 맵 크기, 제한 보기, 클릭 순간이동, 새로고침 간격 등 |
| `map-layers.json` | 맵 레이어 표시(그리드, 그림자, 통행 불가 타일, 저장 지점, 실제 걷기 그래픽) |
| `map-minimap.json` | 플로팅 미니맵 위치, 범위, 불투명도, 표시 설정 |
| `watcher.json` | 워치 목록, 오버레이 위치, 상호작용 설정 |
| `message-log.json` | 메시지 로그 기록(패널에서 영구 저장을 켤 때만 기록) |
| `switch-locks.json` / `variable-locks.json` | 스위치 / 변수 잠금 |
| `item-locks.json` | 아이템 / 무기 / 방어구 수량 잠금 |
| `kv-storage.json` | 저장한 순간이동 위치 등 키-값 데이터 |
| `save-backups/` | 세이브 타임머신 스냅샷, 인덱스, `config.json` |
| `snapshots/` | 스냅샷 비교용 스냅샷(스냅샷당 JSON 파일 하나) |

참고:

- 경로는 `nw.App.startPath`를 기준으로 해석해 런처 / 바로가기의 작업 디렉터리가 달라도 게임 외부에 쓰지 않습니다.
- 구버전 MZ의 `www/cheat-settings/`는 첫 로드 시 루트 `cheat-settings/`로 자동 마이그레이션되며 중단 지점부터 이어서 진행합니다.
- NW.js에서는 모든 설정을 게임 디렉터리 파일에 쓰고 `localStorage`를 사용하지 않습니다. NW.js는 모든 게임이 같은 사용자 디렉터리를
  공유하므로 `localStorage`를 쓰면 게임 간에 설정이 섞입니다.
- 쓰기는 "임시 파일 + `fsync` + rename" 원자적 쓰기를 사용하며 JSON이 손상되면 `<파일>.corrupt-<타임스탬프>`로 보존한 뒤 새로
  씁니다.
- 브라우저 모드(NW.js 파일 시스템 없음)만 설정 파일 경로별로 키를 분리한 `localStorage`로 대체합니다.

## 동작 원리

아카이브 방식은 게임 원본 `main.js`를 교체하고, Go 설치 프로그램은 기존 `main.js`에 작은 로더 코드를 주입해 다른 플러그인의 수정을
보존합니다. 두 방법 모두 최종적으로 다음을 로드합니다:

`cheat/init/import.js` → `cheat/init/setup.js`(ES Module) → `MainComponent`(Vue 3 앱) 마운트.

버튼이나 단축키로 치트 메뉴를 열고 닫을 수 있습니다. 메인 창과 독립 맵 창은 `EngineBridge`로 엔진 작업을 전달하고
`CrossWindowState`로 설정 변경을 동기화합니다.

## 문제 해결

- **치트 창이 열리지 않음**: <kbd>Ctrl</kbd>+<kbd>C</kbd>를 누르세요. 반응이 없으면 "단축키" 패널에서 `toggleCheatModal`이 다른
  키로 바뀌지 않았는지 확인하고 개발자 도구(<kbd>F12</kbd>)에서 `[cheat plugin]` 로그를 확인하세요.
- **설정이 저장되지 않음**: 게임 디렉터리(`nw.App.startPath`)가 쓰기 가능한지 확인하세요. Program Files 같은 읽기 전용 위치나
  보안 프로그램 잠금으로 쓰기가 실패하며 콘솔에 `[cheat plugin]` 경고가 나옵니다. 손상된 JSON은 `*.corrupt-<타임스탬프>`로
  보존됩니다.
- **세이브 복원 후 변화가 없음**: 복원은 디스크 세이브에 적용됩니다. 현재 플레이 중인 슬롯이라면 게임에서 한 번 저장하거나
  다른 슬롯으로 전환해 불러온 뒤 다시 불러오세요.
- **MZ 복원 실패 안내**: 세이브 디렉터리가 쓰기 가능한지, 파일이 잠기지 않았는지 확인하세요. 쓰기 실패 시 세이브 인덱스를
  갱신하지 않으며 성공 안내도 하지 않습니다.
- **단축키가 작동하지 않거나 충돌함**: "단축키" 패널에서 중복 바인딩을 확인하세요. 중복 시 먼저 등록한 쪽이 적용됩니다.
  구버전 설정의 누락된 매개변수는 자동으로 채워지고 직렬화할 수 없는 키는 무시됩니다.
- **미리보기 페이지가 비거나 요소가 사라짐**: 번역 / 광고 차단 브라우저 확장을 끄고 새로고침하거나 페이지 하단 진단 바를 확인하거나
  URL에 `?debug=1`을 추가하세요.

## 버전 및 릴리스

- `package.json`의 `version`이 유일한 시맨틱 버전 소스입니다(현재 버전 `2.1.0`, 릴리스 날짜와 이력은
  [`CHANGELOG.md`](CHANGELOG.md) 참고).
- 빌드 시 `tools/gen-version.mjs`가 버전과 커밋을 `cheat/version.js`(`RPGSEMVER` / `RPGVERSION`)에 기록하며 패널 오른쪽 아래에
  `v<버전> · <커밋>`으로 표시됩니다.
- 릴리스마다 `package.json`과 `CHANGELOG.md`를 함께 갱신하고 `vX.Y.Z` 태그를 붙입니다. 아카이브 이름은 계속 짧은 커밋 해시입니다.
- GitHub Actions는 `main` / `vue-3` 푸시와 관련 `pull_request`에서 `lint`, `format:check`, `test:coverage:check`(단위 테스트 포함),
  `typecheck`, `make`, `test:packaging`을 실행하고 MV / MZ `.zip` 산출물을 업로드합니다. 브라우저 성능 예산 스위트도 CI에서
  실행됩니다. 별도의 브라우저 성능 워크플로는 수동 실행만 지원합니다. CI는 MV / MZ 매트릭스에서 매번 테스트 게임과 NW.js SDK를 새로 내려받아 헤드리스 E2E 테스트도 실행합니다.

## 라이선스 및 크레딧

본 프로젝트는 업스트림의 [MIT License](LICENSE)를 따릅니다.
[Justype/RPG-Maker-MV-MZ-Cheat-UI-Plugin](https://github.com/Justype/RPG-Maker-MV-MZ-Cheat-UI-Plugin),
[paramonos/RPG-Maker-MV-MZ-Cheat-UI-Plugin](https://github.com/paramonos/RPG-Maker-MV-MZ-Cheat-UI-Plugin),
[notch1p/RPG-Maker-MV-MZ-Cheat-UI-Plugin](https://github.com/notch1p/RPG-Maker-MV-MZ-Cheat-UI-Plugin) 등 업스트림 프로젝트의
기여에 감사드립니다.
