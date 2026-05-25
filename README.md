# 대륙 주권 영지 쟁탈전 — 게임 서버

웹 브라우저 기반 영지 쟁탈 전략 게임의 백엔드 서버입니다.

## 기술 스택

- **런타임**: Node.js
- **프레임워크**: Express v5
- **데이터 저장**: JSON 파일 기반 (database.json)
- **외부 접속**: ngrok

## 서버 실행 방법

```bash
# 의존성 설치 (최초 1회)
npm install

# 서버 실행
node server.js
```

서버가 실행되면 `http://localhost:3000` 에서 접속 가능합니다.

## 외부 접속 설정 (ngrok)

```bash
ngrok http 3000
```

출력된 외부 URL을 클라이언트에 배포하면 외부에서 접속할 수 있습니다.

## API 엔드포인트

| 메서드 | 경로 | 설명 |
|--------|------|------|
| POST | `/api/signup` | 회원가입 |
| POST | `/api/login` | 로그인 |
| POST | `/api/save` | 게임 데이터 저장 |
| GET | `/api/world` | 전체 월드 동기화 |
| POST | `/api/user/change-nickname` | 영주명 변경 |
| — | `/api/character/*` | 캐릭터 관련 |
| — | `/api/dungeon/*` | 던전 관련 |
| — | `/api/shop/*` | 상점 관련 |
| — | `/api/pvp/*` | PvP 관련 |
| — | `/api/admin/*` | 관리자 |

## 프로젝트 구조

```
server/
├── server.js          # 진입점, 공통 API
├── routes/            # 라우터
│   ├── character.js
│   ├── dungeon.js
│   ├── pvp.js
│   ├── shop.js
│   └── admin.js
├── services/
│   ├── combatEngine.js  # 전투 엔진
│   └── dbService.js     # DB 래퍼
├── utils/
│   └── gameUtils.js     # 공통 유틸리티
└── data/
    └── gameData.js      # 게임 데이터 (던전, 상점)
```
