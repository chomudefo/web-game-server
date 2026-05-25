const express = require('express');
const router = express.Router();
const { getDb, saveDatabase } = require('../services/dbService');
const { findItemByName, recalculateCharacterEquipmentBonus } = require('../utils/gameUtils');

// 안전한 스킬 트리 로드 (경로 에러 완벽 차단)
let skillTree = {};
try {
    const gameData = require('../gameData');
    skillTree = gameData.skillTree;
} catch (e) {
    try {
        const gameData = require('../data/gameData');
        skillTree = gameData.skillTree;
    } catch (err) {
        console.error("⚠️ 마스터 스킬 데이터 로드 실패. 빈 템플릿 사용");
    }
}

// [API 06] 영웅 소환 생성 (신규 영웅 소환 시 13번, 14번 신참 모험가 중 무작위 배정)
router.post('/create', (req, res) => {
    try {
        const { userId } = req.body;
        const db = getDb();
        if (!db || !db.users) {
            return res.status(500).json({ success: false, message: "⚠️ 데이터베이스 연결에 실패했습니다." });
        }
        
        const user = db.users.find(u => String(u.id) === String(userId));
        if (!user) {
            return res.status(400).json({ success: false, message: "⚠️ 영주 정보를 찾을 수 없습니다." });
        }
        
        if (!user.characters) user.characters = [];
        
        if (user.characters.length >= 2) {
            return res.json({ success: false, message: "⚠️ 영웅은 최대 2명까지만 소환 가능합니다." });
        }

        const assignedPortraitId = Math.random() < 0.5 ? 13 : 14;

        const newChar = {
            id: Date.now() + Math.floor(Math.random() * 1000), 
            portraitId: assignedPortraitId, 
            name: `신참 영웅 #${Math.floor(Math.random() * 900) + 100}`,
            level: 1,
            exp: 0,
            hp: 110, 
            stamina: 110, 
            str: 5,
            agi: 5,
            vit: 5,
            int: 5,
            spd: 5,
            bonusStr: 0,
            bonusAgi: 0,
            bonusVit: 0,
            bonusInt: 0,
            bonusSpd: 0,
            statPoints: 0,
            skillPoints: 0,
            learnedSkills: [],
            equippedSkills: { passive: null, active1: null, active2: null, ultimate: null },
            equippedWeapon: null,
            equippedArmor: null,
            equippedAccessory: null,
            deployedTo: null
        };

        user.characters.push(newChar);
        saveDatabase();
        
        res.json({ 
            success: true, 
            message: `🎉 영웅 [${newChar.name}]이 소환되었습니다!`, 
            characters: user.characters,
            data: { characters: user.characters } 
        });
    } catch (error) {
        console.error("⚠️ 영웅 소환 실패:", error);
        res.status(500).json({ success: false, message: "서버 오류로 인해 소환에 실패했습니다." });
    }
});

// [API 07] 캐릭터 치료/회복 (hp & stamina 정밀 스펙 연산)
router.post('/heal', (req, res) => {
    try {
        const { userId, charId, healType } = req.body;
        const db = getDb();
        const user = db.users.find(u => String(u.id) === String(userId));
        if (!user) return res.status(400).json({ success: false, message: "유저를 찾을 수 없습니다." });
        const char = user.characters.find(c => Number(c.id) === Number(charId));
        if (!char) return res.status(400).json({ success: false, message: "캐릭터를 찾을 수 없습니다." });

        const cost = char.level * 50;
        if (user.gold < cost) {
            return res.json({ success: false, message: `💰 국고의 자금이 부족합니다! (필요 자금: ${cost.toLocaleString()}G)` });
        }

        const actualHealType = healType || 'hp';

        if (actualHealType === 'hp') {
            const bVit = char.vit + (char.bonusVit || 0);
            const maxHp = bVit * 20 + char.level * 10;
            if (char.hp >= maxHp) {
                return res.json({ success: false, message: "❤️ 이미 생명력 수치가 가득 찬 상태입니다." });
            }
            char.hp = maxHp;
            user.gold -= cost;
            saveDatabase();
            res.json({ success: true, message: `🩹 [${char.name}]의 체력을 완치했습니다! (-${cost}G)`, data: { gold: user.gold, characters: user.characters } });
        } else if (actualHealType === 'stamina') {
            const maxStamina = 100 + char.level * 10; 
            if (char.stamina >= maxStamina) {
                return res.json({ success: false, message: "⚡ 이미 기력이 가득 충전된 상태입니다." });
            }
            char.stamina = maxStamina;
            user.gold -= cost;
            saveDatabase();
            res.json({ success: true, message: `⚡ [${char.name}]의 기력을 완충했습니다! (-${cost}G)`, data: { gold: user.gold, characters: user.characters } });
        } else {
            res.status(400).json({ success: false, message: "올바르지 않은 정산 타입입니다." });
        }
    } catch (error) {
        console.error("⚠️ 캐릭터 회복 오류:", error);
        res.status(500).json({ success: false, message: "치료 중 서버 내 연산 오류가 발생했습니다." });
    }
});

// [API 08] 캐릭터 부활
router.post('/revive', (req, res) => {
    try {
        const { userId, charId } = req.body;
        const db = getDb();
        const user = db.users.find(u => String(u.id) === String(userId));
        if (!user) return res.status(400).json({ success: false });
        const char = user.characters.find(c => Number(c.id) === Number(charId));
        if (!char) return res.status(400).json({ success: false });

        if (char.hp > 0) return res.json({ success: false, message: "현재 살아있는 영웅입니다." });

        const cost = char.level * 100;
        if (user.gold < cost) {
            return res.json({ success: false, message: `💰 소생 비용(${cost.toLocaleString()}G)이 부족합니다!` });
        }

        user.gold -= cost;
        const bVit = char.vit + (char.bonusVit || 0);
        char.hp = bVit * 20 + char.level * 10;
        char.stamina = 100 + char.level * 10; 
        saveDatabase();
        res.json({ success: true, message: `👼 영웅 [${char.name}]이 신성한 가호로 부활했습니다! (-${cost}G)`, data: { gold: user.gold, characters: user.characters } });
    } catch (error) {
        console.error("⚠️ 캐릭터 부활 오류:", error);
        res.status(500).json({ success: false });
    }
});

// [API 09] 영웅 은퇴 (안전 장비 환원 연동)
router.post('/delete', (req, res) => {
    try {
        const { userId, charId } = req.body;
        const db = getDb();
        const user = db.users.find(u => String(u.id) === String(userId));
        if (!user) return res.status(400).json({ success: false, message: "유저를 찾을 수 없습니다." });
        
        const charIdx = user.characters.findIndex(c => Number(c.id) === Number(charId));
        if (charIdx === -1) return res.status(400).json({ success: false, message: "은퇴할 대원을 찾을 수 없습니다." });

        const char = user.characters[charIdx];

        if (char.deployedTo) {
            char.deployedTo = null;
        }

        const returnSlots = [
            { name: char.equippedWeapon, type: 'weapon' },
            { name: char.equippedArmor, type: 'armor' },
            { name: char.equippedAccessory, type: 'accessory' }
        ];

        user.inventory = user.inventory || [];
        returnSlots.forEach(slot => {
            if (slot.name) {
                const matchedItem = findItemByName(slot.name);
                user.inventory.push({
                    id: Date.now() + Math.floor(Math.random() * 9999) + 1,
                    name: slot.name,
                    type: slot.type,
                    price: matchedItem ? matchedItem.price : 1000,
                    stats: matchedItem ? matchedItem.stats : {}
                });
            }
        });

        user.characters.splice(charIdx, 1);
        saveDatabase();

        res.json({ 
            success: true, 
            message: `📜 영웅 [${char.name}]이 영예롭게 은퇴했습니다. 무장 장비는 무기고 보관함으로 환수되었습니다.`, 
            data: { gold: user.gold, characters: user.characters, inventory: user.inventory } 
        });
    } catch (error) {
        console.error("⚠️ 은퇴 중 에러 발생:", error);
        res.status(500).json({ success: false, message: "은퇴 처리 중 서버 에러가 발생했습니다." });
    }
});

// [스탯 분배]
router.post('/allocate-stat', (req, res) => {
    try {
        const { userId, charId, statType, amount } = req.body;
        const db = getDb();
        const user = db.users.find(u => String(u.id) === String(userId));
        if (!user) return res.status(400).json({ success: false });
        const char = user.characters.find(c => Number(c.id) === Number(charId));
        if (!char) return res.status(400).json({ success: false });

        const allocAmount = Number(amount) || 1;

        if (char.statPoints < allocAmount) {
            return res.json({ success: false, message: "⚠️ 분배 가능한 스탯 포인트가 부족합니다." });
        }

        if (statType === 'str') {
            char.str += allocAmount;
        } else if (statType === 'agi') {
            char.agi += allocAmount;
        } else if (statType === 'vit') {
            char.vit += allocAmount;
            char.hp += (allocAmount * 20); 
        } else if (statType === 'int') {
            char.int += allocAmount;
        } else if (statType === 'spd') {
            char.spd += allocAmount;
        } else {
            return res.status(400).json({ success: false, message: "잘못된 능력치 타입입니다." });
        }

        char.statPoints -= allocAmount;
        saveDatabase();
        res.json({ success: true, data: { characters: user.characters } });
    } catch (error) {
        console.error("⚠️ 스탯 투자 오류:", error);
        res.status(500).json({ success: false });
    }
});

// [API 10] 캐릭터 스킬 습득
router.post('/learn-skill', (req, res) => {
    try {
        const { userId, charId, skillId, branch } = req.body;
        const db = getDb();
        const user = db.users.find(u => String(u.id) === String(userId));
        if (!user) return res.status(400).json({ success: false });
        const char = user.characters.find(c => Number(c.id) === Number(charId));
        if (!char) return res.status(400).json({ success: false });

        const list = skillTree[branch];
        if (!list) return res.status(400).json({ success: false, message: "해당 스킬 계열이 존재하지 않습니다." });
        
        const skill = list.find(s => s.id === skillId);
        if (!skill) return res.status(400).json({ success: false });

        if (char.skillPoints < 1) return res.json({ success: false, message: "보유하신 스킬 포인트가 부족합니다." });

        char.learnedSkills = char.learnedSkills || [];
        if (char.learnedSkills.includes(skillId)) return res.json({ success: false, message: "이미 완벽하게 습득한 무공입니다." });

        char.learnedSkills.push(skillId);
        char.skillPoints--;
        saveDatabase();
        res.json({ success: true, characters: user.characters });
    } catch (error) {
        console.error("⚠️ 스킬 학습 실패:", error);
        res.status(500).json({ success: false });
    }
});

// [API 11] 무기고 장비 장착
router.post('/equip', (req, res) => {
    try {
        const { userId, charId, itemId } = req.body;
        const db = getDb();
        const user = db.users.find(u => String(u.id) === String(userId));
        if (!user) return res.status(400).json({ success: false });
        const char = user.characters.find(c => Number(c.id) === Number(charId));
        if (!char) return res.status(400).json({ success: false });

        const itemIdx = user.inventory.findIndex(i => Number(i.id) === Number(itemId));
        if (itemIdx === -1) return res.json({ success: false, message: "창고에 장비가 존재하지 않습니다." });

        const item = user.inventory[itemIdx];

        let oldItemName = "";
        let oldItemType = "";
        if (item.type === 'weapon') {
            if (char.equippedWeapon) oldItemName = char.equippedWeapon;
            char.equippedWeapon = item.name;
            oldItemType = "weapon";
        } else if (item.type === 'armor') {
            if (char.equippedArmor) oldItemName = char.equippedArmor;
            char.equippedArmor = item.name;
            oldItemType = "armor";
        } else if (item.type === 'accessory') {
            if (char.equippedAccessory) oldItemName = char.equippedAccessory;
            char.equippedAccessory = item.name;
            oldItemType = "accessory";
        }

        user.inventory.splice(itemIdx, 1);
        if (oldItemName) {
            const matchedItem = findItemByName(oldItemName);
            if (matchedItem) {
                user.inventory.push({
                    id: Date.now() + Math.floor(Math.random() * 9999) + 1,
                    name: matchedItem.name,
                    type: matchedItem.type,
                    price: matchedItem.price,
                    stats: matchedItem.stats
                });
            } else {
                user.inventory.push({
                    id: Date.now() + Math.floor(Math.random() * 9999) + 1,
                    name: oldItemName,
                    type: oldItemType,
                    price: 1000,
                    stats: {}
                });
            }
        }

        recalculateCharacterEquipmentBonus(char);
        saveDatabase();
        res.json({ success: true, message: `⚔️ [${char.name}]에게 [${item.name}]을 장착했습니다!`, data: { characters: user.characters, inventory: user.inventory } });
    } catch (error) {
        console.error("⚠️ 장비 장착 오류:", error);
        res.status(500).json({ success: false });
    }
});

// [API 12] 장착 장비 해제 탈착
router.post('/unequip', (req, res) => {
    try {
        const { userId, charId, slotType } = req.body;
        const db = getDb();
        const user = db.users.find(u => String(u.id) === String(userId));
        if (!user) return res.status(400).json({ success: false });
        const char = user.characters.find(c => Number(c.id) === Number(charId));
        if (!char) return res.status(400).json({ success: false });

        let unequippedName = "";
        let unequippedType = "";
        if (slotType === 'weapon') { unequippedName = char.equippedWeapon; char.equippedWeapon = null; unequippedType = "weapon"; }
        else if (slotType === 'armor') { unequippedName = char.equippedArmor; char.equippedArmor = null; unequippedType = "armor"; }
        else if (slotType === 'accessory') { unequippedName = char.equippedAccessory; char.equippedAccessory = null; unequippedType = "accessory"; }

        if (!unequippedName) return res.json({ success: false, message: "해당 슬롯이 비어 있습니다." });

        const matchedItem = findItemByName(unequippedName);

        if (matchedItem) {
            user.inventory.push({
                id: Date.now() + Math.floor(Math.random() * 9999),
                name: matchedItem.name,
                type: matchedItem.type,
                price: matchedItem.price,
                stats: matchedItem.stats
            });
        } else {
            user.inventory.push({
                id: Date.now() + Math.floor(Math.random() * 9999),
                name: unequippedName,
                type: unequippedType,
                price: 1000,
                stats: {}
            });
        }

        recalculateCharacterEquipmentBonus(char);
        saveDatabase();
        res.json({ success: true, message: `🎒 [${unequippedName}] 장비를 무기고 보관함으로 복귀시켰습니다.`, data: { characters: user.characters, inventory: user.inventory } });
    } catch (error) {
        console.error("⚠️ 장비 탈거 오류:", error);
        res.status(500).json({ success: false });
    }
});

// [스킬 전면 리셋 및 환원]
router.post('/reset-skills', (req, res) => {
    try {
        const { userId, charId } = req.body;
        const db = getDb();
        const user = db.users.find(u => String(u.id) === String(userId));
        if (!user) return res.status(400).json({ success: false, message: "유저를 찾을 수 없습니다." });
        const char = user.characters.find(c => Number(c.id) === Number(charId));
        if (!char) return res.status(400).json({ success: false, message: "캐릭터를 찾을 수 없습니다." });

        char.learnedSkills = [];
        char.equippedSkills = { passive: null, active1: null, active2: null, ultimate: null };
        char.skillPoints = Math.floor(char.level / 10);

        saveDatabase();
        res.json({ success: true, message: `🔮 [${char.name}]의 무술 수련 상태가 백지화되었으며, 기운에 맞추어 스킬 포인트가 ${char.skillPoints}P로 온전히 환원되었습니다.`, characters: user.characters });
    } catch (error) {
        console.error("⚠️ 스킬 전면 청소 오류:", error);
        res.status(500).json({ success: false });
    }
});

// [능력치 초기화 환원]
router.post('/reset-stats', (req, res) => {
    try {
        const { userId, charId } = req.body;
        const db = getDb();
        const user = db.users.find(u => String(u.id) === String(userId));
        if (!user) return res.status(400).json({ success: false, message: "유저를 찾을 수 없습니다." });
        const char = user.characters.find(c => Number(c.id) === Number(charId));
        if (!char) return res.status(400).json({ success: false, message: "캐릭터를 찾을 수 없습니다." });

        const baseStat = 5 + (char.level - 1);

        const spentStr = Math.max(0, char.str - baseStat);
        const spentAgi = Math.max(0, char.agi - baseStat);
        const spentVit = Math.max(0, char.vit - baseStat);
        const spentInt = Math.max(0, char.int - baseStat);
        const spentSpd = Math.max(0, char.spd - baseStat);

        const spentPoints = spentStr + spentAgi + spentVit + spentInt + spentSpd;
        if (spentPoints <= 0) {
            return res.json({ success: false, message: "⚠️ 아직 배분하여 소모한 스탯 포인트가 존재하지 않습니다." });
        }

        char.str = baseStat;
        char.agi = baseStat;
        char.vit = baseStat;
        char.int = baseStat;
        char.spd = baseStat;

        char.statPoints += spentPoints;

        const bVit = char.vit + (char.bonusVit || 0);
        const maxHp = bVit * 20 + char.level * 10;
        if (char.hp > maxHp) char.hp = maxHp;

        saveDatabase();
        res.json({ 
            success: true, 
            message: `🛡️ [${char.name}]의 능력치가 완벽히 원복되었습니다. 레벨 업 성장치(전 능력치 +${char.level - 1})는 완벽 보호되며 투자하셨던 스탯 ${spentPoints}P가 자유 포인트로 안전하게 복구되었습니다.`, 
            characters: user.characters 
        });
    } catch (error) {
        console.error("⚠️ 능력치 리셋 오류:", error);
        res.status(500).json({ success: false });
    }
});

module.exports = router;
// [API 24] 영웅 영지 배치
router.post('/deploy', (req, res) => {
    try {
        const { userId, charId, territoryId } = req.body;
        const db = getDb();
        const user = db.users.find(u => String(u.id) === String(userId));
        if (!user) return res.status(400).json({ success: false, message: '유저를 찾을 수 없습니다.' });

        const char = user.characters.find(c => Number(c.id) === Number(charId));
        if (!char) return res.status(400).json({ success: false, message: '영웅을 찾을 수 없습니다.' });
        if (char.hp <= 0) return res.json({ success: false, message: `☠️ [${char.name}]은(는) 사망 상태라 배치할 수 없습니다.` });

        // 이미 같은 영지에 배치된 경우
        if (Number(char.deployedTo) === Number(territoryId)) {
            return res.json({ success: false, message: `⚠️ [${char.name}]은(는) 이미 해당 영지에 배치되어 있습니다.` });
        }

        char.deployedTo = Number(territoryId);
        saveDatabase();

        res.json({
            success: true,
            message: `🏰 [${char.name}]을(를) 영지에 배치했습니다!`,
            data: { characters: user.characters }
        });
    } catch (e) {
        console.error('⚠️ 영웅 배치 오류:', e);
        res.status(500).json({ success: false });
    }
});

// [API 25] 영웅 영지 배치 해제
router.post('/undeploy', (req, res) => {
    try {
        const { userId, charId } = req.body;
        const db = getDb();
        const user = db.users.find(u => String(u.id) === String(userId));
        if (!user) return res.status(400).json({ success: false, message: '유저를 찾을 수 없습니다.' });

        const char = user.characters.find(c => Number(c.id) === Number(charId));
        if (!char) return res.status(400).json({ success: false, message: '영웅을 찾을 수 없습니다.' });

        char.deployedTo = null;
        saveDatabase();

        res.json({
            success: true,
            message: `✅ [${char.name}]의 배치를 해제했습니다.`,
            data: { characters: user.characters }
        });
    } catch (e) {
        console.error('⚠️ 영웅 배치 해제 오류:', e);
        res.status(500).json({ success: false });
    }
});