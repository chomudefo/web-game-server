const express = require('express');
const router = express.Router();
const { getDb, saveDatabase } = require('../services/dbService');
const { findItemByName, recalculateCharacterEquipmentBonus } = require('../utils/gameUtils');

// [API 17] 어드민 영주 정보 수집 (유저별 영웅의 장착 중인 무기/방어구/장신구 정보까지 완전 동기화 탑재)
router.get('/users', (req, res) => {
    if (req.query.adminId !== 'test') return res.status(403).json({ success: false });
    const db = getDb();
    const userPayload = db.users.map(u => ({
        id: u.id,
        nickname: u.nickname,
        gold: u.gold,
        inventoryCount: u.inventory ? u.inventory.length : 0,
        characters: (u.characters || []).map(c => ({
            id: c.id,
            name: c.name,
            level: c.level,
            deployedTo: c.deployedTo,
            equippedWeapon: c.equippedWeapon,
            equippedArmor: c.equippedArmor,
            equippedAccessory: c.equippedAccessory
        }))
    }));
    res.json({ success: true, users: userPayload });
});

// [API 18] 어드민 작위 박탈 추방 (String 형변환 안전 비교 적용 완료)
router.post('/delete-user', (req, res) => {
    if (req.body.adminId !== 'test' || req.body.targetUserId === 'test') return res.status(403).json({ success: false });
    const db = getDb();
    db.users = db.users.filter(u => String(u.id) !== String(req.body.targetUserId)); 
    saveDatabase();
    res.json({ success: true, message: "🗑️ 계정 및 영주 자격이 대륙 장부에서 완전히 박탈 및 폐쇄되었습니다." });
});

// [API 19] 어드민 영웅 분해 삭제
router.post('/delete-character', (req, res) => {
    if (req.body.adminId !== 'test') return res.status(403).json({ success: false });
    const db = getDb();
    const user = db.users.find(u => String(u.id) === String(req.body.targetUserId));
    if (user) {
        user.characters = (user.characters || []).filter(c => Number(c.id) !== Number(req.body.charId));
        saveDatabase();
        res.json({ success: true, message: "🔥 영웅의 혼을 완전히 정화 후 영혼석으로 분해 처리했습니다." });
    } else {
        res.status(400).json({ success: false, message: "영주 유저를 찾지 못했습니다." });
    }
});

// [API 20] 어드민 스태미너 일괄 완충 (100 + 레벨 * 10 공식 탑재)
router.post('/recover-stamina', (req, res) => {
    if (req.body.adminId !== 'test') return res.status(403).json({ success: false });
    const db = getDb();
    const user = db.users.find(u => String(u.id) === String(req.body.targetUserId));
    if (user) {
        (user.characters || []).forEach(c => {
            c.stamina = 100 + c.level * 10;
        });
        saveDatabase();
        res.json({ success: true, message: "⚡ 해당 영주의 모든 전사 기력을 한계점까지 완충 완료했습니다." });
    } else {
        res.status(400).json({ success: false, message: "영주 유저를 찾지 못했습니다." });
    }
});

// [API 21] 👑 어드민 영주 자금(골드) 강제 조정 API
router.post('/modify-gold', (req, res) => {
    if (req.body.adminId !== 'test') return res.status(403).json({ success: false });
    const db = getDb();
    const user = db.users.find(u => String(u.id) === String(req.body.targetUserId));
    if (user) {
        const amount = Number(req.body.amount) || 0;
        user.gold = Math.max(0, (user.gold || 0) + amount); // 최소 0골드 보장
        saveDatabase();
        res.json({ 
            success: true, 
            message: `💰 [${user.nickname}] 영주의 자산이 ${amount > 0 ? '+' : ''}${amount.toLocaleString()}G 조정되었습니다. (현재 잔액: ${user.gold.toLocaleString()}G)` 
        });
    } else {
        res.status(400).json({ success: false, message: "영주 유저를 찾지 못했습니다." });
    }
});

// [API 22] 👑 어드민 영웅 장착 장비 원격 강제 탈착 API
router.post('/unequip-item', (req, res) => {
    if (req.body.adminId !== 'test') return res.status(403).json({ success: false });
    const db = getDb();
    const user = db.users.find(u => String(u.id) === String(req.body.targetUserId));
    if (!user) return res.status(400).json({ success: false, message: "영주 유저를 찾지 못했습니다." });

    const char = (user.characters || []).find(c => Number(c.id) === Number(req.body.charId));
    if (!char) return res.status(400).json({ success: false, message: "전투 대원을 찾지 못했습니다." });

    const slotType = req.body.slotType;
    let unequippedName = "";
    let unequippedType = "";

    if (slotType === 'weapon') {
        unequippedName = char.equippedWeapon;
        char.equippedWeapon = null;
        unequippedType = "weapon";
    } else if (slotType === 'armor') {
        unequippedName = char.equippedArmor;
        char.equippedArmor = null;
        unequippedType = "armor";
    } else if (slotType === 'accessory') {
        unequippedName = char.equippedAccessory;
        char.equippedAccessory = null;
        unequippedType = "accessory";
    }

    if (!unequippedName) {
        return res.json({ success: false, message: "⚠️ 해당 슬롯에 장착된 무구가 없습니다." });
    }

    const matchedItem = findItemByName(unequippedName);
    user.inventory = user.inventory || [];
    user.inventory.push({
        id: Date.now() + Math.floor(Math.random() * 9999),
        name: unequippedName,
        type: unequippedType,
        price: matchedItem ? matchedItem.price : 1000,
        stats: matchedItem ? matchedItem.stats : {}
    });

    recalculateCharacterEquipmentBonus(char);
    saveDatabase();

    res.json({ 
        success: true, 
        message: `🎒 [${char.name}]의 [${unequippedName}] 장비를 강제 무장 해제하여 보관함으로 안전하게 이송시켰습니다.` 
    });
});

// [API 23] 👑 어드민 영웅 장착 장비 영구 소멸(파괴) API
router.post('/delete-equipped-item', (req, res) => {
    if (req.body.adminId !== 'test') return res.status(403).json({ success: false });
    const db = getDb();
    const user = db.users.find(u => String(u.id) === String(req.body.targetUserId));
    if (!user) return res.status(400).json({ success: false, message: "영주 유저를 찾지 못했습니다." });

    const char = (user.characters || []).find(c => Number(c.id) === Number(req.body.charId));
    if (!char) return res.status(400).json({ success: false, message: "전투 대원을 찾지 못했습니다." });

    const slotType = req.body.slotType;
    let deletedName = "";

    if (slotType === 'weapon') {
        deletedName = char.equippedWeapon;
        char.equippedWeapon = null;
    } else if (slotType === 'armor') {
        deletedName = char.equippedArmor;
        char.equippedArmor = null;
    } else if (slotType === 'accessory') {
        deletedName = char.equippedAccessory;
        char.equippedAccessory = null;
    }

    if (!deletedName) {
        return res.json({ success: false, message: "⚠️ 파괴할 수 있는 장비가 무장되어 있지 않습니다." });
    }

    recalculateCharacterEquipmentBonus(char);
    saveDatabase();

    res.json({ 
        success: true, 
        message: `🔥 [${char.name}]이 장착하고 있던 [${deletedName}] 장비를 대륙에서 흔적 없이 완전히 소멸시켰습니다.` 
    });
});

module.exports = router;