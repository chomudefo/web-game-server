const express = require('express');
const router = express.Router();
const { getDb, saveDatabase } = require('../services/dbService');

// ============================================================
// PVP 전투 엔진
// ============================================================
function calcFighter(char) {
    const bStr = (char.str || 5) + (char.bonusStr || 0);
    const bAgi = (char.agi || 5) + (char.bonusAgi || 0);
    const bVit = (char.vit || 5) + (char.bonusVit || 0);
    const bInt = (char.int || 5) + (char.bonusInt || 0);
    const bSpd = (char.spd || 5) + (char.bonusSpd || 0);
    const eq = char.equippedSkills || {};
    let atkMul = 1.0;
    if (eq.passive === 'atk1') atkMul = 1.1;
    const maxHp  = Math.floor(bVit * 20 + (char.level || 1) * 10);
    const phyAtk = Math.floor(bStr * 2 * atkMul);
    const phyDef = Math.floor(bVit * 1);
    const magAtk = Math.floor(bInt * 2);
    const magDef = Math.floor(bInt * 1);
    const spd    = Math.floor(10 + Math.sqrt(bSpd * 2));
    return { name: char.name, level: char.level || 1, maxHp, hp: Math.min(char.hp > 0 ? char.hp : maxHp, maxHp), phyAtk, phyDef, magAtk, magDef, spd, eq, active1Cd: 0, active2Cd: 0, ultimateCd: 0, speedBuffTurns: 0, shieldAmount: 0, defenseBuffTurns: 0, dotHealTurns: 0 };
}

function runPvpCombat(atkChar, defChar) {
    const logs = [];
    const A = calcFighter(atkChar);
    const D = calcFighter(defChar);
    logs.push('<p style="color:#ffd166; font-weight:bold; border-bottom:1px solid #333; padding-bottom:4px;">⚔️ <span style="color:#ff6b6b;">' + A.name + '</span> (Lv.' + A.level + ') vs <span style="color:#4da6ff;">' + D.name + '</span> (Lv.' + D.level + ')</p>');

    const dealDmg = (atk, def, baseDmg, label) => {
        if (def.eq.passive === 'spd1' && Math.random() < 0.10) { logs.push('<p style="color:#4da6ff; margin:2px 0;">🌀 <b>' + def.name + '</b> 회피!</p>'); return; }
        let dr = 0;
        if (def.eq.passive === 'def1') dr += 0.20;
        if (def.defenseBuffTurns > 0) dr += 0.20;
        let dmg = Math.max(1, Math.floor(baseDmg * (1 - dr)));
        if (def.shieldAmount > 0) { if (def.shieldAmount >= dmg) { def.shieldAmount -= dmg; return; } dmg -= def.shieldAmount; def.shieldAmount = 0; }
        def.hp = Math.max(0, def.hp - dmg);
        logs.push('<p style="color:#ccc; margin:2px 0;">' + label + ' <b>' + atk.name + '</b> → <b>' + def.name + '</b> <span style="color:#ff6b6b; font-weight:bold;">-' + dmg + '</span> (HP: ' + def.hp + '/' + def.maxHp + ')</p>');
        if (def.hp <= 0) logs.push('<p style="color:#ff3333; font-weight:bold;">☠️ <b>' + def.name + '</b> 쓰러짐!</p>');
    };

    const doAction = (atk, def) => {
        let used = false;
        if (atk.eq.ultimate && atk.ultimateCd === 0 && Math.random() < 0.30) {
            atk.ultimateCd = 5; used = true;
            const u = atk.eq.ultimate;
            if (u === 'atk4') dealDmg(atk, def, Math.floor(atk.phyAtk * 2.5), '🌟 [파멸참]');
            else if (u === 'spd4') dealDmg(atk, def, Math.floor(atk.phyAtk * 2.2), '🌟 [환영암살참]');
            else if (u === 'mag3') dealDmg(atk, def, Math.floor(atk.magAtk * 2.6), '🌟 [메테오]');
            else if (u === 'heal4') { atk.hp = atk.maxHp; logs.push('<p style="color:#55ff55;">🌟 [구원의찬가] <b>' + atk.name + '</b> HP 완전 회복!</p>'); }
            else if (u === 'def4') { atk.defenseBuffTurns = 2; atk.hp = Math.min(atk.maxHp, atk.hp + Math.floor(atk.maxHp * 0.20)); logs.push('<p style="color:#8a8af8;">🌟 [성벽의수호자] <b>' + atk.name + '</b> 방어 + 회복!</p>'); }
        }
        if (!used && atk.eq.active2 && atk.active2Cd === 0 && Math.random() < 0.20) {
            atk.active2Cd = 3; used = true;
            const a2 = atk.eq.active2;
            if (a2 === 'atk3') dealDmg(atk, def, Math.floor(atk.phyAtk * 2.0), '💥 [대지가르기]');
            else if (a2 === 'mag2') dealDmg(atk, def, Math.floor(atk.magAtk * 1.6), '🔥 [화염폭발]');
            else if (a2 === 'spd3') { atk.speedBuffTurns = 2; logs.push('<p style="color:#7209b7;">⚡ [신속의춤] <b>' + atk.name + '</b> 가속!</p>'); }
            else if (a2 === 'def3') { atk.shieldAmount = Math.floor(atk.maxHp * 0.10); atk.defenseBuffTurns = 2; logs.push('<p style="color:#7209b7;">🛡️ [방벽구축] <b>' + atk.name + '</b> 방벽!</p>'); }
            else if (a2 === 'heal3') { atk.dotHealTurns = 2; logs.push('<p style="color:#55ff55;">🌿 [여신의가호] <b>' + atk.name + '</b> 재생!</p>'); }
        }
        if (!used && atk.eq.active1 && atk.active1Cd === 0 && Math.random() < 0.25) {
            atk.active1Cd = 2; used = true;
            const a1 = atk.eq.active1;
            if (a1 === 'atk2') dealDmg(atk, def, Math.floor(atk.phyAtk * 1.5), '🗡️ [강격]');
            else if (a1 === 'spd2') dealDmg(atk, def, Math.floor(atk.phyAtk * 1.3) * 2, '⚡ [이연격]');
            else if (a1 === 'mag1') dealDmg(atk, def, Math.floor(atk.magAtk * 1.3), '🔮 [마력화살]');
            else if (a1 === 'def2') { dealDmg(atk, def, atk.phyAtk, '🛡️ [도발]'); atk.shieldAmount = Math.floor(atk.maxHp * 0.05); }
            else if (a1 === 'heal2') { atk.hp = Math.min(atk.maxHp, atk.hp + Math.floor(atk.maxHp * 0.20)); logs.push('<p style="color:#55ff55;">✨ [기도의빛] <b>' + atk.name + '</b> 회복!</p>'); }
        }
        if (!used) {
            const crit = Math.random() < 0.15;
            dealDmg(atk, def, Math.floor(atk.phyAtk * (crit ? 1.5 : 1)), crit ? '💥 [크리티컬]' : '▶ [공격]');
        }
        if (atk.active1Cd > 0) atk.active1Cd--;
        if (atk.active2Cd > 0) atk.active2Cd--;
        if (atk.ultimateCd > 0) atk.ultimateCd--;
        if (atk.dotHealTurns > 0) { atk.hp = Math.min(atk.maxHp, atk.hp + Math.floor(atk.maxHp * 0.05)); atk.dotHealTurns--; }
        if (atk.defenseBuffTurns > 0) atk.defenseBuffTurns--;
        if (atk.speedBuffTurns > 0) atk.speedBuffTurns--;
    };

    let turn = 1;
    while (A.hp > 0 && D.hp > 0 && turn <= 30) {
        logs.push('<p style="color:#444; margin:3px 0 1px 0; font-size:0.85em;">[턴 ' + turn + ']</p>');
        const aSp = A.speedBuffTurns > 0 ? Math.floor(A.spd * 1.25) : A.spd;
        const dSp = D.speedBuffTurns > 0 ? Math.floor(D.spd * 1.25) : D.spd;
        if (aSp >= dSp) { if (A.hp > 0 && D.hp > 0) doAction(A, D); if (A.hp > 0 && D.hp > 0) doAction(D, A); }
        else { if (A.hp > 0 && D.hp > 0) doAction(D, A); if (A.hp > 0 && D.hp > 0) doAction(A, D); }
        turn++;
    }
    let winner = null;
    if (A.hp > 0 && D.hp <= 0) winner = 'attacker';
    else if (D.hp > 0 && A.hp <= 0) winner = 'defender';
    else winner = (A.hp / A.maxHp) >= (D.hp / D.maxHp) ? 'attacker' : 'defender';
    logs.push('<p style="color:' + (winner === 'attacker' ? '#ff6b6b' : '#4da6ff') + '; font-weight:bold; font-size:1.05em; border-top:1px solid #333; margin-top:6px; padding-top:4px;">🏆 ' + (winner === 'attacker' ? A.name : D.name) + ' 승리!</p>');
    return { winner, logs };
}

// ============================================================
// PVP 도전횟수 충전 헬퍼
// ============================================================
function rechargePvp(user) {
    if (user.pvpCharge === undefined) user.pvpCharge = 10;
    if (!user.pvpLastRecharge) user.pvpLastRecharge = Date.now();
    const now = Date.now();
    const hoursPassed = Math.floor((now - user.pvpLastRecharge) / (1000 * 60 * 60));
    if (hoursPassed > 0 && user.pvpCharge < 10) {
        user.pvpCharge = Math.min(10, user.pvpCharge + hoursPassed);
        user.pvpLastRecharge = now;
    }
}

// ============================================================
// [API P1] 개인전 PVP
// ============================================================
router.post('/solo', (req, res) => {
    const { userId, myCharId, targetUserId, targetCharId } = req.body;
    const db = getDb();
    const me = db.users.find(u => String(u.id) === String(userId));
    const target = db.users.find(u => String(u.id) === String(targetUserId));
    if (!me || !target) return res.status(400).json({ success: false, message: '유저를 찾을 수 없습니다.' });

    rechargePvp(me);
    if (me.pvpCharge <= 0) return res.json({ success: false, message: '⚡ 도전 횟수가 모두 소진되었습니다. 1시간마다 1회 충전됩니다.' });

    const myChar = (me.characters || []).find(c => Number(c.id) === Number(myCharId));
    const targetChar = (target.characters || []).find(c => Number(c.id) === Number(targetCharId));
    if (!myChar || !targetChar) return res.status(400).json({ success: false, message: '영웅을 찾을 수 없습니다.' });
    if (myChar.hp <= 0) return res.json({ success: false, message: '☠️ ' + myChar.name + '은(는) 사망 상태입니다.' });

    me.pvpCharge--;
    const result = runPvpCombat(myChar, targetChar);
    const win = result.winner === 'attacker';

    me.pvpScore = (me.pvpScore || 0) + (win ? 30 : -10);
    if (me.pvpScore < 0) me.pvpScore = 0;
    me.pvpMedal = (me.pvpMedal || 0) + (win ? 15 : 3);
    target.pvpScore = (target.pvpScore || 0) + (win ? -10 : 30);
    if (target.pvpScore < 0) target.pvpScore = 0;
    target.pvpMedal = (target.pvpMedal || 0) + (win ? 3 : 15);

    saveDatabase();
    res.json({ success: true, win, logs: result.logs, myPvpScore: me.pvpScore, myPvpMedal: me.pvpMedal, pvpCharge: me.pvpCharge, medalGain: win ? 15 : 3, scoreGain: win ? 30 : -10 });
});

// ============================================================
// [API P2] 소대전 PVP
// ============================================================
router.post('/squad', (req, res) => {
    const { userId, targetUserId } = req.body;
    const db = getDb();
    const me = db.users.find(u => String(u.id) === String(userId));
    const target = db.users.find(u => String(u.id) === String(targetUserId));
    if (!me || !target) return res.status(400).json({ success: false, message: '유저를 찾을 수 없습니다.' });

    rechargePvp(me);
    if (me.pvpCharge <= 0) return res.json({ success: false, message: '⚡ 도전 횟수가 모두 소진되었습니다.' });

    const myChars = (me.characters || []).filter(c => c.hp > 0);
    const targetChars = (target.characters || []).filter(c => c.hp > 0);
    if (myChars.length === 0) return res.json({ success: false, message: '⚠️ 출전 가능한 영웅이 없습니다.' });
    if (targetChars.length === 0) return res.json({ success: false, message: '⚠️ 상대에게 출전 가능한 영웅이 없습니다.' });

    me.pvpCharge--;
    const logs = [];
    logs.push('<p style="color:#ffd166; font-weight:bold; border-bottom:1px solid #333; padding-bottom:4px;">🚩 소대전! <span style="color:#ff6b6b;">' + me.nickname + '</span> vs <span style="color:#4da6ff;">' + target.nickname + '</span></p>');

    let myWins = 0, tWins = 0;
    const rounds = Math.max(myChars.length, targetChars.length);
    for (let i = 0; i < rounds; i++) {
        const mf = myChars[i % myChars.length];
        const tf = targetChars[i % targetChars.length];
        logs.push('<p style="color:#aaa; font-size:0.88em; margin:6px 0 2px 0;">── ' + (i+1) + '라운드: ' + mf.name + ' vs ' + tf.name + ' ──</p>');
        const r = runPvpCombat(mf, tf);
        r.logs.forEach(l => logs.push(l));
        if (r.winner === 'attacker') myWins++; else tWins++;
    }
    const win = myWins > tWins;
    logs.push('<p style="color:#fff; font-weight:bold; margin-top:8px; border-top:1px solid #333; padding-top:6px;">📊 ' + me.nickname + ' ' + myWins + '승 vs ' + target.nickname + ' ' + tWins + '승</p>');
    logs.push('<p style="color:' + (win ? '#ff6b6b' : '#4da6ff') + '; font-weight:bold; font-size:1.1em;">🏆 ' + (win ? me.nickname : target.nickname) + ' 소대 최종 승리!</p>');

    me.pvpScore = (me.pvpScore || 0) + (win ? 50 : -15);
    if (me.pvpScore < 0) me.pvpScore = 0;
    me.pvpMedal = (me.pvpMedal || 0) + (win ? 25 : 5);
    target.pvpScore = (target.pvpScore || 0) + (win ? -15 : 50);
    if (target.pvpScore < 0) target.pvpScore = 0;
    target.pvpMedal = (target.pvpMedal || 0) + (win ? 5 : 25);

    saveDatabase();
    res.json({ success: true, win, logs, myPvpScore: me.pvpScore, myPvpMedal: me.pvpMedal, pvpCharge: me.pvpCharge, medalGain: win ? 25 : 5, scoreGain: win ? 50 : -15 });
});

// ============================================================
// [API P3] PVP 정보 조회 (레벨 총합 50 이상만 목록 표시)
// ============================================================
router.get('/info', (req, res) => {
    const db = getDb();
    const requesterId = req.query.userId;

    // 요청자 도전횟수 자동 충전
    if (requesterId) {
        const requester = db.users.find(u => String(u.id) === String(requesterId));
        if (requester) {
            rechargePvp(requester);
            saveDatabase();
        }
    }

    const ranking = db.users.map(u => ({
        nickname: u.nickname,
        pvpScore: u.pvpScore || 0,
        pvpMedal: u.pvpMedal || 0
    })).sort((a, b) => b.pvpScore - a.pvpScore).slice(0, 10);

    // 레벨 총합 50 이상인 유저만 상대 목록에 표시
    const opponents = db.users
        .filter(u => {
            const totalLevel = (u.characters || []).reduce((sum, c) => sum + (Number(c.level) || 1), 0);
            return totalLevel >= 50;
        })
        .map(u => ({
            userId: u.id,
            nickname: u.nickname,
            pvpScore: u.pvpScore || 0,
            characters: (u.characters || []).map(c => ({ id: c.id, name: c.name, level: c.level, hp: c.hp }))
        }));

    const requester = requesterId ? db.users.find(u => String(u.id) === String(requesterId)) : null;

    res.json({
        success: true,
        ranking,
        opponents,
        pvpCharge: requester ? (requester.pvpCharge !== undefined ? requester.pvpCharge : 10) : 10
    });
});

module.exports = router;