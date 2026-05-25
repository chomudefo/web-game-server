const express = require('express');
const router = express.Router();
const { getDb, saveDatabase } = require('../services/dbService');
const { runDungeonCombat } = require('../services/combatEngine');
const { getRequiredExp } = require('../utils/gameUtils');

// 안전한 던전 및 마스터 데이터 덤프 로드 (순환 참조 방어형)
let dungeonsData = [];
let territoriesData = [];
let npcTemplates = {};
try {
    const gameData = require('../gameData');
    dungeonsData = gameData.dungeonsData;
    territoriesData = gameData.territoriesData;
    npcTemplates = gameData.npcTemplates;
} catch (e) {
    try {
        const gameData = require('../data/gameData');
        dungeonsData = gameData.dungeonsData;
        territoriesData = gameData.territoriesData;
        npcTemplates = gameData.npcTemplates;
    } catch (err) {
        console.error("⚠️ 마스터 데이터 로딩 오류");
    }
}

// [API 15] 개인 던전 토벌 모험 실행 및 레벨업 정산 (소대 다인 파견 스펙 100% 매칭 완료)
router.post('/explore', (req, res) => {
    const { userId, charIds, dungeonId } = req.body; 
    const db = getDb();
    const user = db.users.find(u => String(u.id) === String(userId));
    if (!user) return res.status(400).json({ success: false, message: "유저 정보가 존재하지 않습니다." });
    
    const dungeon = dungeonsData.find(d => d.id === dungeonId);
    if (!dungeon) return res.status(400).json({ success: false, message: "지정된 던전 토벌 구역을 식별하지 못했습니다." });

    // 전달인자 유무에 따른 동적 배열 파싱 안전 가드 수립
    let targetCharIds = Array.isArray(charIds) ? charIds : [];
    if (targetCharIds.length === 0 && req.body.charId) {
        targetCharIds = [req.body.charId];
    }

    if (targetCharIds.length === 0) {
        return res.json({ success: false, message: "⚠️ 토벌 전선에 투입할 영웅 대원을 선택해주십시오." });
    }

    const participants = [];
    for (let id of targetCharIds) {
        const char = user.characters.find(c => Number(c.id) === Number(id));
        if (char) {
            if (char.hp <= 0) {
                return res.json({ success: false, message: `☠️ [${char.name}]은(는) 부활 치료 전에는 전장 파견이 불가능합니다.` });
            }
            if (char.stamina < dungeon.costStamina) {
                return res.json({ success: false, message: `⚡ [${char.name}]의 기력이 파견에 필요한 기력(${dungeon.costStamina})보다 적습니다.` });
            }
            participants.push(char);
        }
    }

    if (participants.length === 0) {
        return res.json({ success: false, message: "⚠️ 소속 전투 군단에서 대원을 조회하지 못했습니다." });
    }

    // 전선 파견 기력 징수
    participants.forEach(char => {
        char.stamina -= dungeon.costStamina;
    });

    // 턴제 전투 기계 엔진 연동 시동
    const battleResult = runDungeonCombat(participants, dungeon);
    let logs = battleResult.logs;
    let rareDropped = false;
    let rareItemName = "";

    if (battleResult.win) {
        const sharedExp = Math.max(1, Math.floor(dungeon.rewardExp / participants.length));
        const expWord = participants.length > 1 ? `대원 1인당 경험치: +${sharedExp.toLocaleString()} Exp (소대 균등 분할)` : `경험치: +${sharedExp.toLocaleString()} Exp`;

        user.gold += dungeon.rewardGold;
        logs.push(`<p style="color:#55ff55; font-weight:bold; border-top:1px solid #333; padding-bottom:4px; margin-top:6px;">🏆 토벌 대성공! 국고 징수: +${dungeon.rewardGold.toLocaleString()}G / ${expWord}</p>`);

        // 대원별 기여도 합산 획득 및 레벨업 시스템 가동
        participants.forEach((char) => {
            char.exp += sharedExp; 
            let reqExp = getRequiredExp(char.level);

            while (char.exp >= reqExp) {
                char.exp -= reqExp;
                char.level++;
                
                // 레벨업 시 5대 기본 스탯 일괄 +1 강제 보너스
                char.str++;
                char.agi++;
                char.vit++;
                char.int++;
                char.spd++;

                // 자유롭게 분배할 스탯 포인트 추가 주입
                char.statPoints += 5;
                
                if (char.level % 10 === 0) {
                    char.skillPoints += 1;
                }
                
                // 스탯 상승 분 반영을 위한 HP 및 스태미너 완충 보정
                const bVitNew = char.vit + (char.bonusVit || 0);
                char.hp = bVitNew * 20 + char.level * 10;
                char.stamina = 100 + char.level * 10; 
                
                reqExp = getRequiredExp(char.level);
                
                const skillBonusLog = char.level % 10 === 0 ? ' 및 스킬포인트 +1 ' : ' ';
                logs.push(`<p style="color:#ffd166; font-weight:bold; font-size:1.05em; margin-top:4px;">⭐ Level UP! <b>${char.name}</b>이 Lv.${char.level}에 도달했습니다! (전 기본 스탯 +1 / 분배용 포인트 +5${skillBonusLog}획득 / 전 신체기력 완충 완료!)</p>`);
            }
        });

        // 0.01% 전설 드롭률 롤링 연산
        if (Math.random() < 0.0001 && dungeon.rareItem) {
            rareDropped = true;
            rareItemName = dungeon.rareItem.name;
            const newItem = {
                id: Date.now() + Math.floor(Math.random() * 1000),
                name: dungeon.rareItem.name,
                type: dungeon.rareItem.type,
                price: dungeon.rareItem.price,
                stats: dungeon.rareItem.stats
            };
            user.inventory = user.inventory || [];
            user.inventory.push(newItem);
        }
    } else {
        // 전투 중 참변 패배 시 전원 즉각 혼수 상태 진입 처리
        participants.forEach((char) => {
            char.hp = 0;
            char.deployedTo = null; // 영지 점령 대기 상태였다면 수성 해제
        });
        logs.push(`<p style="color:#ff3333; font-weight:bold; border-top:1px solid #333; padding-top:4px; margin-top:6px;">☠️ 토벌 전선 붕괴... 소대 전체가 침묵(기절) 상태에 빠졌습니다. 신속한 정화 요법이 요구됩니다.</p>`);
    }

    saveDatabase();
    res.json({
        success: true,
        data: {
            gold: user.gold,
            characters: user.characters,
            inventory: user.inventory || [],
            logs,
            rareDropped,
            rareItemName,
            dungeonName: dungeon.name
        }
    });
});

// [API 16] 공성전 전황 모의 연산기 (안전 비교 보강)
router.post('/siege', (req, res) => {
    let battleLogs = [];
    const db = getDb();
    
    territoriesData.forEach(t => {
        const owner = db.users.find(u => u.occupiedTerritories && u.occupiedTerritories.includes(t.name));
        
        let defenders = [];
        let attackers = [];

        db.users.forEach(u => {
            const chars = (u.characters || []).filter(c => c.deployedTo && Number(c.deployedTo) === Number(t.id) && c.hp > 0);
            chars.forEach(c => {
                const bStr = (c.str || 5) + (c.bonusStr || 0);
                const bAgi = (c.agi || 5) + (c.bonusAgi || 0);
                const bVit = (c.vit || 5) + (c.bonusVit || 0);
                const bInt = (c.int || 5) + (c.bonusInt || 0);
                const bSpd = (c.spd || 5) + (c.bonusSpd || 0);
                const maxHp = Math.floor(bVit * 20 + c.level * 10);
                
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
                const power = Math.floor(phyAtk + phyDef + magAtk + magDef + actualSpeed + actualDodge + maxHp / 5);
                
                const payload = { nickname: u.nickname, name: c.name, power, userRef: u, charRef: c };
                
                if (owner && String(u.id) === String(owner.id)) {
                    defenders.push(payload);
                } else {
                    attackers.push(payload);
                }
            });
        });

        const npc = npcTemplates[t.id];
        const npcHp = npc.vit * 20 + npc.level * 10;
        const npcPhyAtk = npc.str * 2;
        const npcPhyDef = npc.vit * 1;
        const npcMagAtk = npc.int * 2;
        const npcMagDef = npc.int * 1;
        const npcActualSpd = Math.floor(10 + Math.sqrt(npc.spd * 2));
        const npcActualDodge = Math.floor(npc.agi * 1.5);
        const npcPower = Math.floor(npcPhyAtk + npcPhyDef + npcMagAtk + npcMagDef + npcActualSpd + npcActualDodge + npcHp / 5);

        battleLogs.push(`⚔️ [${t.name}] 요새 주권 쟁탈 혈전이 선포되었습니다!`);

        let defPower = defenders.reduce((acc, x) => acc + x.power, 0);
        let atkPower = attackers.reduce((acc, x) => acc + x.power, 0);

        if (!owner) {
            defPower = npcPower;
            battleLogs.push(`🛡️ [수비 영령] 태고의 요새 괴수 [${npc.name}] (종합 가치력: ${Math.floor(npcPower).toLocaleString()} CP)`);
        } else {
            battleLogs.push(`🛡️ [수성 방어단] 성주 [${owner.nickname}] 군사 (방어 주권력: ${Math.floor(defPower).toLocaleString()} CP)`);
        }

        battleLogs.push(`⚔️ [공격 연합군] 영주 동맹 포위 타격 부대 (공습 분쇄력: ${Math.floor(atkPower).toLocaleString()} CP)`);

        if (atkPower > defPower) {
            let contributors = {};
            attackers.forEach(a => {
                contributors[a.userRef.id] = (contributors[a.userRef.id] || 0) + a.power;
            });

            let topSpoke = null;
            let maxContrib = -1;
            for (let uid in contributors) {
                if (contributors[uid] > maxContrib) {
                    maxContrib = contributors[uid];
                    topSpoke = uid;
                }
            }

            const newOwner = db.users.find(u => String(u.id) === String(topSpoke));
            if (newOwner) {
                if (owner) {
                    owner.occupiedTerritories = (owner.occupiedTerritories || []).filter(name => name !== t.name);
                }
                newOwner.occupiedTerritories = newOwner.occupiedTerritories || [];
                newOwner.occupiedTerritories.push(t.name);
                
                // 해당 성주 수비를 제외하고 타격에 실패한 다른 유저들의 공격 부대 배치 회복
                db.users.forEach(u => {
                    (u.characters || []).forEach(c => {
                        if (Number(c.deployedTo) === Number(t.id)) {
                            // 승리해서 지배 성주가 된 영주의 배치 캐릭터는 성지 수성을 위해 계속 남겨두고, 패배한 공격 세력들만 배치를 해제하여 복귀시킵니다.
                            if (String(u.id) !== String(newOwner.id)) {
                                c.deployedTo = null;
                            }
                        }
                    });
                });

                battleLogs.push(`💥 성문 함락! 요새 [${t.name}]의 수성 방어 진지가 잿더미로 내려앉았습니다.`);
                battleLogs.push(`👑 [주권 승계 완료] 기여도 1순위 전공을 세운 [${newOwner.nickname}] 성주가 영지 인장을 찬탈했습니다!`);
            }
        } else {
            battleLogs.push(`🏰 수성 단결 대성공! 영토 지배 장부 구조 유지 완료.`);
            if (owner) {
                owner.gold += t.tax;
                battleLogs.push(`💰 [세무 혜택] 수성을 이끈 [${owner.nickname}] 영주에게 관할 영지 통행 세금 +${t.tax.toLocaleString()}G 정산 지급 완료!`);
            }
        }
    });

    saveDatabase();
    
    const targetUser = db.users.find(u => String(u.id) === String(req.body.id));
    res.json({ success: true, battleLogs, updatedUser: targetUser });
});

module.exports = router;