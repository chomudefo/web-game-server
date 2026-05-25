const express = require('express');
const path = require('path');
const app = express();
const PORT = process.env.PORT || 3000;

// 글로벌 공통 미들웨어 등록
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// 라우터 마운트 및 연동
const characterRouter = require('./routes/character');
const dungeonRouter = require('./routes/dungeon');
const shopRouter = require('./routes/shop');
const adminRouter = require('./routes/admin');
const pvpRouter = require('./routes/pvp');

app.use('/api/character', characterRouter);
app.use('/api/dungeon', dungeonRouter);
app.use('/api/shop', shopRouter);
app.use('/api/admin', adminRouter);
app.use('/api/pvp', pvpRouter);

// 데이터베이스 래퍼 서비스 임포트
const { getDb, saveDatabase } = require('./services/dbService');

// 전투력 계산을 위한 내부 공식 로직 (ui.js와 100% 동기화)
function calculatePower(c) {
    const bStr = (Number(c.str) || 5) + (Number(c.bonusStr) || 0); 
    const bAgi = (Number(c.agi) || 5) + (Number(c.bonusAgi) || 0); 
    const bVit = (Number(c.vit) || 5) + (Number(c.bonusVit) || 0); 
    const bInt = (Number(c.int) || 5) + (Number(c.bonusInt) || 0); 
    const bSpd = (Number(c.spd) || 5) + (Number(c.bonusSpd) || 0);
    const maxHp = Math.floor(bVit * 20 + (Number(c.level) || 1) * 10);
    
    let atkMultiplier = 1.0;
    if (c.equippedSkills && c.equippedSkills.passive === 'atk1') {
        atkMultiplier = 1.1; 
    }

    const phyAtk = Math.floor(bStr * 2 * atkMultiplier); 
    const phyDef = Math.floor(bVit * 1);
    const magAtk = Math.floor(bInt * 2); 
    const magDef = Math.floor(bInt * 1);
    const actualSpeed = Math.floor(10 + Math.sqrt(bSpd * 2));
    const actualDodge = Math.floor(bAgi * 1.5); 
    return Math.floor(phyAtk + phyDef + magAtk + magDef + actualSpeed + actualDodge + maxHp / 5);
}

// [API 01] 회원가입
app.post('/api/signup', (req, res) => {
    const { id, password } = req.body;
    if (!id || !password) {
        return res.status(400).json({ success: false, message: "아이디와 패스워드가 빈칸일 수 없습니다." });
    }
    const db = getDb();
    const exists = db.users.find(u => u.id === id);
    if (exists) {
        return res.json({ success: false, message: "⚠️ 이미 존재하는 아이디입니다." });
    }

    // 신규 유저 생성
    const newUser = {
        id,
        password,
        nickname: `초보성주_${Math.floor(Math.random() * 9000) + 1000}`,
        gold: 10000,
        characters: [],
        occupiedTerritories: [],
        inventory: []
    };
    db.users.push(newUser);
    saveDatabase();

    res.json({ success: true, message: "🎉 회원가입이 완료되었습니다! 대륙의 성주가 되신 것을 축하합니다." });
});

// [API 02] 로그인
app.post('/api/login', (req, res) => {
    const { id, password } = req.body;
    const db = getDb();
    const user = db.users.find(u => u.id === id && u.password === password);
    if (!user) {
        return res.json({ success: false, message: "⚠️ 아이디 또는 비밀번호가 일치하지 않습니다." });
    }
    res.json({
        success: true,
        message: `🏰 [${user.nickname || id}] 영주님, 대륙 관제실에 오신 것을 환영합니다!`,
        data: {
            id: user.id,
            nickname: user.nickname,
            gold: user.gold,
            characters: user.characters || [],
            occupiedTerritories: user.occupiedTerritories || [],
            inventory: user.inventory || [],
            pvpScore: user.pvpScore || 0,
            pvpMedal: user.pvpMedal || 0,
            pvpCharge: user.pvpCharge !== undefined ? user.pvpCharge : 10
        }
    });
});

// [API 03] 실시간 저장 (서버 세이브 백업)
app.post('/api/save', (req, res) => {
    const { id, nickname, gold, characters, occupiedTerritories, inventory } = req.body;
    const db = getDb();
    const user = db.users.find(u => String(u.id) === String(id));
    if (!user) {
        return res.status(400).json({ success: false, message: "영주를 찾을 수 없습니다." });
    }
    user.nickname = nickname;
    user.gold = Number(gold) || 0;
    user.characters = characters || [];
    user.occupiedTerritories = occupiedTerritories || [];
    user.inventory = inventory || [];
    saveDatabase();
    res.json({ success: true });
});

// [API 04] 전 월드 영주 상황 동기화 (인벤토리 유실 방지 가드 탑재)
app.get('/api/world', (req, res) => {
    const db = getDb();
    
    // 월드 유저 리스트 (인벤토리(inventory) 정보를 누출 없이 추가 전달하여 무기고 초기화 버그 전면 해결!)
    const worldUsers = db.users.map(u => ({
        userId: u.id,
        nickname: u.nickname,
        gold: u.gold,
        occupiedTerritories: u.occupiedTerritories || [],
        inventory: u.inventory || [], // 🌟 이 부분이 추가되어 실시간 인벤토리 동기화가 정상 작동합니다!
        characters: (u.characters || []).map(c => ({
            ...c // 풀 속성 전송
        }))
    }));

    // 영주 랭킹 산정 (소유 영웅들의 총 레벨 합산 기준)
    const ranking = db.users.map(u => {
        let totalLevel = 0;
        (u.characters || []).forEach(c => {
            totalLevel += (Number(c.level) || 1);
        });
        return {
            nickname: u.nickname,
            totalLevel: totalLevel
        };
    }).sort((a, b) => b.totalLevel - a.totalLevel).slice(0, 10);

    // 최강 영웅 랭킹 산정 (단일 영웅 최고 전투력 기준, 정보창 연동을 위한 풀 속성 보존)
    const allHeroes = [];
    db.users.forEach(u => {
        (u.characters || []).forEach(c => {
            const power = calculatePower(c);
            allHeroes.push({
                ...c, // 캐릭터의 모든 장비, 능력치, 스킬 정보 풀 복사 보존!
                power: power,
                owner: u.nickname
            });
        });
    });
    const heroRanking = allHeroes.sort((a, b) => b.power - a.power).slice(0, 10);

    res.json({ success: true, data: worldUsers, ranking, heroRanking });
});

// [API 05] 영주명 중복 검사 및 변경
app.post('/api/user/change-nickname', (req, res) => {
    const { userId, newNickname } = req.body;
    if (!newNickname || newNickname.trim() === "") return res.status(400).json({ success: false, message: "영주명은 빈칸일 수 없습니다." });

    const db = getDb();
    const exists = db.users.find(u => u.nickname === newNickname.trim());
    if (exists) return res.json({ success: false, message: "⚠️ 대륙에 동일한 영주명이 이미 사용되고 있습니다." });

    const user = db.users.find(u => String(u.id) === String(userId));
    if (!user) return res.status(400).json({ success: false, message: "영주를 찾지 못했습니다." });

    user.nickname = newNickname.trim();
    saveDatabase();
    res.json({ success: true, nickname: user.nickname, message: "📜 영주 작위 장부 개정이 성공적으로 승인되었습니다." });
});

// 폴백 미들웨어 적용
app.use((req, res, next) => {
    res.status(404).send('Not Found');
});

app.listen(PORT, () => {
    console.log("====================================================");
    console.log(`🏰 대륙 주권 영지 쟁탈전 게임 서버가 활성화되었습니다!`);
    console.log(`⚡ 포트 주소: http://localhost:${PORT}`);
    console.log("====================================================");
});