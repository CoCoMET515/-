# 영어공부앱

빌드 없이 GitHub Pages로 바로 열리는 정적 웹앱입니다. (v35.7까지는 `index.html` 한 파일)

- `index.html` 상단 바·탭, PDF 문제지, OMR·오답노트, 설정 창
- `vocab.html` 단어장, `lc.html` 받아쓰기: `index.html` 안에 iframe으로 열리고 `postMessage`로 주고받음 (`js/shell.js`)
- `js/translate.js` 번역 공통 모듈 (세 화면 공용)
- `js/core.js` → `omr` → `pdf` → `translate-ui` → `cloud-files` → `cloud` → `shell` 순서로 읽고, 전역 변수를 함께 씀
- `css/theme.css` 공통 색·모양. 색은 여기서 바꿈
- `css/tailwind.css`는 생성된 파일. HTML·JS에 새 Tailwind 클래스를 쓰면 다시 만들어야 함:
  `echo '@tailwind base;@tailwind components;@tailwind utilities;' | npx tailwindcss@3 -i - -o css/tailwind.css --content './index.html,./js/*.js' --minify`

## 고칠 때 주의
- localStorage 키(`vocab_v72_*`, `toeic_*`, `vocab_*`)에 사용자 데이터가 있으므로 이름을 바꾸지 않음
- 버전을 올릴 때: `index.html`의 `<title>`과 `#appVersionBadge`, `sw.js`의 `CACHE`
- 파일을 추가하면 `sw.js`의 `FILES`에도 추가
