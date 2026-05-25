/**
 * ==========================================
 * 🎮 영지 쟁탈전: 메인 진입 및 타이머 작동 시스템 (main.js)
 * ==========================================
 * - 게임 가동, 로그인/회원가입 트랜잭션, 계정 로그아웃을 처리합니다.
 * - 실시간 월드 폴링 타이머, 공성 타이머, 자연 스태미너 회복 타이머를 주관합니다.
 * - 이 모듈은 가장 마지막에 로딩되어 전반적인 인게임 라이프 사이클을 시작합니다.
 */

// 1. 회원가입 신청 트랜잭션 (공백 아이디 방지)
async function attemptSignup() {
    const id = document.getElementById('loginId').value;
    const pw = document.getElementById('loginPw').value;

    if (!id || id.trim() === "") {
        return alert("❌ 공백이나 빈칸으로만 구성된 아이디로는 가입이 불가합니다.");
    }
    if (!pw || pw.trim() === "") {
        return alert("❌ 비밀번호를 입력해 주세요.");
    }

    try {
        const res = await fetch('/api/signup', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id, password: pw })
        });
        const result = await res.json();
        alert(result.message);
    } catch (e) {
        console.error("⚠️ 회원가입 통신 중 에러 발생:", e);
        alert("⚠️ 회원가입 요청 중 통신 오류가 발생했습니다.");
    }
}

// 2. 로그인 인증 처리 및 상태 복원
async function attemptLogin() {
    const id = document.getElementById('loginId').value;
    const pw = document.getElementById('loginPw').value;

    if (!id || id.trim() === "") {
        return alert("❌ 아이디를 입력해 주세요.");
    }
    if (!pw || pw.trim() === "") {
        return alert("❌ 비밀번호를 입력해 주세요.");
    }

    try {
        const response = await fetch('/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id, password: pw })
        });
        const result = await response.json();

        if (result.success) {
            // 전역 플레이 상태 설정
            playerId = result.data.id;
            playerName = result.data.nickname;
            playerGold = result.data.gold;
            occupiedTerritories = result.data.occupiedTerritories || [];
            characters = result.data.characters || [];
            inventory = result.data.inventory || [];

            // PVP 정보 초기 반영
            var pvpScoreE = document.getElementById('myPvpScore');
            var pvpMedalE = document.getElementById('myPvpMedal');
            var pvpChargeE = document.getElementById('myPvpCharge');
            if (pvpScoreE) pvpScoreE.innerText = (result.data.pvpScore || 0).toLocaleString();
            if (pvpMedalE) pvpMedalE.innerText = (result.data.pvpMedal || 0).toLocaleString();
            if (pvpChargeE) pvpChargeE.innerText = (result.data.pvpCharge !== undefined ? result.data.pvpCharge : 10);

            // UI 표시 전환
            document.getElementById('loginScreen').style.display = 'none';
            document.getElementById('gameScreen').style.display = 'block';

            // 어드민 검사 ('test' 계정이 어드민)
            if (playerId === 'test') {
                const adminBtn = document.getElementById('adminToolBtn');
                if (adminBtn) adminBtn.style.display = 'inline-block';
                const adminCtrl = document.getElementById('adminControls');
                if (adminCtrl) adminCtrl.style.display = 'block';
            } else {
                const adminBtn = document.getElementById('adminToolBtn');
                if (adminBtn) adminBtn.style.display = 'none';
                const adminCtrl = document.getElementById('adminControls');
                if (adminCtrl) adminCtrl.style.display = 'none';
            }

            // 상점 목록 채우기 및 전황 갱신
            buildShopItemOptions();
            if (typeof loadPvpPanel === 'function') loadPvpPanel();
            buildDungeonCardsFirst();
            
            // 공성전 다음 정산 시간 설정
            nextSiegeTime = getNextSiegeTime();

            // 백엔드 데이터 불러오기 및 실시간 타이머 가동
            await fetchWorldData();
            startIntervals();

            // 세션 기억 (자동 로그인을 위함)
            localStorage.setItem('siege_playerId', id);
            localStorage.setItem('siege_playerPw', pw);
        } else {
            alert(result.message);
        }
    } catch (e) {
        console.error("⚠️ 로그인 통신 중 에러 발생:", e);
        alert("⚠️ 로그인 서버 연결에 실패했습니다.");
    }
}

// 3. 주기적 실시간 타이머 및 월드 폴링 통합 제어
let worldInterval = null;
let siegeTimerInterval = null;
let staminaInterval = null;

function startIntervals() {
    if (worldInterval) clearInterval(worldInterval);
    if (siegeTimerInterval) clearInterval(siegeTimerInterval);
    if (staminaInterval) clearInterval(staminaInterval);

    // 3초 간격으로 월드 정보 및 랭킹 폴링 동기화
    worldInterval = setInterval(() => {
        if (playerId) fetchWorldData();
    }, 3000);

    // 1초 간격으로 공성 정산 타이머 및 정각 트리거 연산
    siegeTimerInterval = setInterval(() => {
        if (!playerId) return;
        const now = Date.now();
        const diff = nextSiegeTime - now;

        if (diff <= 0) {
            // 정각 시간 도래 시 공성전 자동 가동 및 타이머 갱신
            executeSiegeLogic();
        } else {
            const h = Math.floor(diff / (1000 * 60 * 60));
            const m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
            const s = Math.floor((diff % (1000 * 60)) / 1000);
            const timerElem = document.getElementById('siegeTimer');
            if (timerElem) {
                timerElem.innerText = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
            }
        }
    }, 1000);

    // 10초 간격으로 스태미너 자연 회복
    staminaInterval = setInterval(() => {
        if (playerId) recoverStamina();
    }, 10000);
}

// 4. 자연 스태미너 실시간 회복 모듈 (⚡ 최대 상한: 100 + Level * 10)
function recoverStamina() {
    let changed = false;
    characters.forEach(c => {
        const maxStamina = 100 + c.level * 10;
        if (c.stamina < maxStamina && c.hp > 0) {
            c.stamina = Math.min(maxStamina, c.stamina + 10);
            changed = true;
        }
    });
    if (changed) {
        updateUI();
        saveDataToServer();
    }
}

// 5. 대륙 로그아웃 트랜잭션
function logout() {
    localStorage.removeItem('siege_playerId');
    localStorage.removeItem('siege_playerPw');
    
    playerId = "";
    playerName = "";
    playerGold = 0;
    occupiedTerritories = [];
    characters = [];
    inventory = [];

    // 타이머 작동 정지
    if (worldInterval) clearInterval(worldInterval);
    if (siegeTimerInterval) clearInterval(siegeTimerInterval);
    if (staminaInterval) clearInterval(staminaInterval);

    document.getElementById('gameScreen').style.display = 'none';
    document.getElementById('loginScreen').style.display = 'block';
}

// 6. 페이지 최초 진입 시 자동 로그인 처리
window.onload = async function() {
    const savedId = localStorage.getItem('siege_playerId');
    const savedPw = localStorage.getItem('siege_playerPw');

    if (savedId && savedPw) {
        document.getElementById('loginId').value = savedId;
        document.getElementById('loginPw').value = savedPw;
        await attemptLogin();
    }
};