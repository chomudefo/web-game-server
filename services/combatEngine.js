const { getRequiredExp } = require('../utils/gameUtils');

/**
 * 턴제 전투를 실제로 계산하고 결과를 로그와 상태 정보로 반환하는 가상 전투 시뮬레이터입니다.
 */
function runDungeonCombat(participants, dungeon) {
    let logs = [];
    let turn = 1;

    // 1. 소대 전투원(Player Party) 실전 수치 변환
    const players = participants.map(char => {
        const bStr = char.str + (char.bonusStr || 0);
        const bAgi = char.agi + (char.bonusAgi || 0);
        const bVit = char.vit + (char.bonusVit || 0);
        const bInt = char.int + (char.bonusInt || 0);
        const bSpd = char.spd + (char.bonusSpd || 0);
        const maxHp = Math.floor(bVit * 20 + char.level * 10);

        const eq = char.equippedSkills || {};
        let atkMultiplier = 1.0;
        if (eq.passive === 'atk1') atkMultiplier = 1.1;

        const phyAtk = Math.floor(bStr * 2 * atkMultiplier);
        const phyDef = Math.floor(bVit * 1);
        const magAtk = Math.floor(bInt * 2);
        const magDef = Math.floor(bInt * 1);
        const spd = Math.floor(10 + Math.sqrt(bSpd * 2));

        return {
            type: 'player',
            char,
            name: char.name,
            maxHp,
            hp: char.hp,
            phyAtk,
            phyDef,
            magAtk,
            magDef,
            spd,
            eq,
            active1Cooldown: 0,
            active2Cooldown: 0,
            ultimateCooldown: 0,
            speedBuffTurns: 0,
            shieldAmount: 0,
            defenseBuffTurns: 0,
            dotHealTurns: 0,
            tauntTurns: 0 
        };
    });

    // 2. 보스 몬스터 속성 수치 연동
    const m = dungeon.monster;
    const mBStr = m.str + (m.bonusStr || 0);
    const mBAgi = m.agi + (m.bonusAgi || 0);
    const mBVit = m.vit + (m.bonusVit || 0);
    const mBInt = m.int + (m.bonusInt || 0);
    const mBSpd = m.spd + (m.bonusSpd || 0);
    const mMaxHp = Math.floor(mBVit * 20 + m.level * 10);
    
    const mEq = m.equippedSkills || {};
    let mAtkMultiplier = 1.0;
    if (mEq.passive === 'atk1') mAtkMultiplier = 1.1;

    const mPhyAtk = Math.floor(mBStr * 2 * mAtkMultiplier);
    const mPhyDef = Math.floor(mBVit * 1);
    const mMagAtk = Math.floor(mBInt * 2);
    const mMagDef = Math.floor(mBInt * 1);
    const mSpdVal = Math.floor(10 + Math.sqrt(mBSpd * 2));

    const boss = {
        type: 'monster',
        name: m.name,
        maxHp: mMaxHp,
        hp: mMaxHp,
        phyAtk: mPhyAtk,
        phyDef: mPhyDef,
        magAtk: mMagAtk,
        magDef: mMagDef,
        spd: mSpdVal,
        eq: mEq,
        active1Cooldown: 0,
        active2Cooldown: 0,
        ultimateCooldown: 0,
        speedBuffTurns: 0,
        shieldAmount: 0,
        defenseBuffTurns: 0,
        dotHealTurns: 0
    };

    logs.push(`<p style="color:#ffd166; font-weight:bold; border-bottom:1px solid #333; padding-bottom:4px;">⚔️ [${dungeon.name}] 진입 - 영웅 연합 소대 편성! 보스 [${m.name}] (Lv.${m.level}) 조우!</p>`);
    players.forEach(p => {
        logs.push(`<p style="color:#55ff55; font-size:0.9em;">👥 [참전 소대원] <b>${p.name}</b> (Lv.${p.char.level} / HP: ${p.hp}/${p.maxHp})</p>`);
    });

    const deductPlayerHp = (targetPlayer, dmg, successLog) => {
        let dr = 0.0;
        const pEq = targetPlayer.eq || {};
        if (pEq.passive === 'def1') dr += 0.20;
        if (targetPlayer.defenseBuffTurns > 0) {
            if (pEq.ultimate === 'def4') dr += 0.40;
            else if (pEq.active2 === 'def3' || pEq.active2 === 'heal3') dr += 0.20;
        }

        let finalDmg = Math.floor(dmg * (1 - dr));
        finalDmg = Math.max(1, finalDmg);

        if (pEq.passive === 'spd1' && Math.random() < 0.10) {
            logs.push(`<p style="color:#4da6ff; margin:2px 0;">🌀 [패시브: 잔상효과] <b>${targetPlayer.name}</b>이 신속의 잔상을 남겨 공격을 완전 회피했습니다! (피해: 0)</p>`);
            return;
        }

        const hit1 = Math.floor(finalDmg / 2);
        const hit2 = finalDmg - hit1;
        const hit = Math.floor(finalDmg / 3);
        const hit3 = finalDmg - (hit * 2);

        let finalLog = successLog
            .split('${dmg}').join(finalDmg)
            .split('${hit1}').join(hit1)
            .split('${hit2}').join(hit2)
            .split('${hit}').join(hit)
            .split('${hit3}').join(hit3)
            .split('${totalDmg}').join(finalDmg)
            .split('${targetPlayer.name}').join(targetPlayer.name)
            .split('${boss.name}').join(boss.name);

        logs.push(`<p style="color:#aaa; margin:2px 0;">${finalLog}</p>`);

        if (targetPlayer.shieldAmount > 0) {
            if (targetPlayer.shieldAmount >= finalDmg) {
                targetPlayer.shieldAmount -= finalDmg;
                logs.push(`<p style="color:#8a8af8; margin:2px 0;">🛡️ [흡수] <b>${targetPlayer.name}</b>의 비전 아머 실드가 충격 ${finalDmg}을 완벽 흡수했습니다. (남은 장막: ${targetPlayer.shieldAmount})</p>`);
            } else {
                const remainder = finalDmg - targetPlayer.shieldAmount;
                logs.push(`<p style="color:#ff5555; margin:2px 0;">🛡️ [파쇄] <b>${targetPlayer.name}</b>의 비전 보호 장벽이 산산조각 나며 잔여 관통 피해 <span style="color:#ff5555; font-weight:bold;">${remainder}</span>가 타격을 가했습니다.</p>`);
                targetPlayer.shieldAmount = 0;
                targetPlayer.hp = Math.max(0, targetPlayer.hp - remainder);
            }
        } else {
            targetPlayer.hp = Math.max(0, targetPlayer.hp - finalDmg);
        }
        
        logs.push(`<p style="color:#888; font-size:0.85em; margin:1px 0 5px 15px;">➡️ [${targetPlayer.name}] 남은 HP: ${targetPlayer.hp}/${targetPlayer.maxHp}</p>`);
        if (targetPlayer.hp <= 0) {
            logs.push(`<p style="color:#ff3333; font-weight:bold; margin:2px 0;">☠️ [기절] <b>${targetPlayer.name}</b>이 더는 버티지 못하고 전장에서 쓰러졌습니다!</p>`);
        }
    };

    const deductMonsterHp = (dmg, successLog) => {
        let mDr = 0.0;
        const bEq = boss.eq || {};
        if (bEq.passive === 'def1') mDr += 0.20;
        if (boss.defenseBuffTurns > 0) {
            if (bEq.ultimate === 'def4') mDr += 0.40;
            else if (bEq.active2 === 'def3' || bEq.active2 === 'heal3') mDr += 0.20;
        }

        let finalDmg = Math.floor(dmg * (1 - mDr));
        finalDmg = Math.max(1, finalDmg);

        if (bEq.passive === 'spd1' && Math.random() < 0.10) {
            logs.push(`<p style="color:#4da6ff; margin:2px 0;">🌀 [패시브: 잔상효과] <b>[${boss.name}]</b>이 가속 환영을 그려 공격을 흔적 없이 회피했습니다! (피해: 0)</p>`);
            return;
        }

        const hit1 = Math.floor(finalDmg / 2);
        const hit2 = finalDmg - hit1;
        const hit = Math.floor(finalDmg / 3);
        const hit3 = finalDmg - (hit * 2);

        let finalLog = successLog
            .split('${dmg}').join(finalDmg)
            .split('${hit1}').join(hit1)
            .split('${hit2}').join(hit2)
            .split('${hit}').join(hit)
            .split('${hit3}').join(hit3)
            .split('${totalDmg}').join(finalDmg)
            .split('${boss.name}').join(boss.name);

        logs.push(`<p style="color:#eee; margin:2px 0;">${finalLog}</p>`);

        if (boss.shieldAmount > 0) {
            if (boss.shieldAmount >= finalDmg) {
                boss.shieldAmount -= finalDmg;
                logs.push(`<p style="color:#aaa; margin:2px 0;">🛡️ [흡수] <b>[${boss.name}]</b>의 마력 수정 보호막이 충격 ${finalDmg}을 상쇄 흡수했습니다. (남은 보호막: ${boss.shieldAmount})</p>`);
            } else {
                const remainder = finalDmg - boss.shieldAmount;
                logs.push(`<p style="color:#aaa; margin:2px 0;">🛡️ [파쇄] <b>[${boss.name}]</b>의 보호막이 부서져 잔여 관통 대미지 <span style="color:#ff6b6b; font-weight:bold;">${remainder}</span>가 생명력에 전이되었습니다.</p>`);
                boss.shieldAmount = 0;
                boss.hp = Math.max(0, boss.hp - remainder);
            }
        } else {
            boss.hp = Math.max(0, boss.hp - finalDmg);
        }
        logs.push(`<p style="color:#888; font-size:0.85em; margin:1px 0 5px 15px;">➡️ [${boss.name}] 남은 HP: ${boss.hp}/${boss.maxHp}</p>`);
    };

    const playerAction = (p) => {
        if (p.hp <= 0) return;

        if (p.active1Cooldown > 0) p.active1Cooldown--;
        if (p.active2Cooldown > 0) p.active2Cooldown--;
        if (p.ultimateCooldown > 0) p.ultimateCooldown--;
        if (p.tauntTurns > 0) p.tauntTurns--;

        if (p.eq.passive === 'heal1' && p.hp > 0) {
            const healAmt = Math.floor(p.maxHp * 0.03);
            p.hp = Math.min(p.maxHp, p.hp + healAmt);
            logs.push(`<p style="color:#55ff55; margin:2px 0;">✨ [패시브: 치유의 오라] <b>${p.name}</b>의 신체에 마력이 흘러넘치며 <span style="font-weight:bold;">${healAmt}</span>의 체력이 재생되었습니다. (HP: ${p.hp}/${p.maxHp})</p>`);
        }

        if (p.dotHealTurns > 0 && p.hp > 0) {
            const dotAmt = Math.floor(p.maxHp * 0.05);
            p.hp = Math.min(p.maxHp, p.hp + dotAmt);
            p.dotHealTurns--;
            logs.push(`<p style="color:#55ff55; margin:2px 0;">🌿 [여신의 가호 도트힐] 대지의 은총이 활성화되며 <span style="font-weight:bold;">${dotAmt}</span>의 HP가 치료되었습니다. (HP: ${p.hp}/${p.maxHp})</p>`);
        }

        let skillUsed = false;

        if (p.eq.ultimate && p.ultimateCooldown === 0 && !skillUsed) {
            if (Math.random() < 0.35) {
                p.ultimateCooldown = 5;
                skillUsed = true;
                if (p.eq.ultimate === 'atk4') {
                    const dmg = Math.max(1, Math.floor(p.phyAtk * 2.5));
                    deductMonsterHp(dmg, '🌟 [궁극기: 분노의 파멸참] 대검에 성난 투기를 모은 <b>' + p.name + '</b>이 폭멸 일격을 작렬하여 <span style="font-size:1.15em; font-weight:bold; color:#ff007f;">${dmg}</span>의 분쇄 대미지를 입혔습니다!');
                }
                else if (p.eq.ultimate === 'spd4') {
                    const dmg = Math.max(1, Math.floor(p.phyAtk * 2.2));
                    deductMonsterHp(dmg, '🌟 [궁극기: 환영암살참] <b>' + p.name + '</b>이 어둠 속에 숨어 번뜩이는 섬광과 함께 연속 타격을 가합니다! (1타: ${hit} / 2타: ${hit} / 3타: ${hit3} 피해) 총 <span style="font-size:1.15em; font-weight:bold; color:#ff007f;">${dmg}</span>의 피해!');
                }
                else if (p.eq.ultimate === 'def4') {
                    const healAmt = Math.floor(p.maxHp * 0.20);
                    p.hp = Math.min(p.maxHp, p.hp + healAmt);
                    p.defenseBuffTurns = 2;
                    p.tauntTurns = 2; 
                    logs.push(`<p style="color:#ffd166; font-weight:bold; margin:2px 0;">🏰 [궁극기: 성벽의 수호자] 영웅 <b>${p.name}</b>의 방패가 금빛 수호벽으로 변형되어 2턴간 피격 피해 40% 감쇄 및 도발 오라를 전개하고 자신의 체력을 <span style="color:#55ff55;">${healAmt}</span> 회복했습니다. (HP: ${p.hp}/${p.maxHp})</p>`);
                }
                else if (p.eq.ultimate === 'mag3') {
                    const dmg = Math.max(1, Math.floor(p.magAtk * 2.6));
                    deductMonsterHp(dmg, '🌟 [궁극기: 메테오 스트라이크] 우주 결계를 연 <b>' + p.name + '</b>이 파멸의 비전 은하운석을 낙하시켜 <span style="font-size:1.15em; font-weight:bold; color:#ff007f;">${dmg}</span>의 참격을 입혔습니다!');
                }
                else if (p.eq.ultimate === 'heal4') {
                    players.forEach(pAlly => {
                        if (pAlly.hp > 0) pAlly.hp = pAlly.maxHp;
                    });
                    logs.push(`<p style="color:#55ff55; font-weight:bold; margin:2px 0;">🌟 [궁극기: 구원의 찬가] 대세례 오라가 울려 퍼져 <span style="font-size:1.1em;">생존해 있는 아군 소대원 전체의 체력이 100% 치료</span>되었습니다!</p>`);
                }
            }
        }

        if (p.eq.active2 && p.active2Cooldown === 0 && !skillUsed) {
            if (Math.random() < 0.20) {
                const isUtil = (p.eq.active2 === 'spd3' || p.eq.active2 === 'def3' || p.eq.active2 === 'heal3');
                p.active2Cooldown = isUtil ? 4 : 3;
                skillUsed = true;

                if (p.eq.active2 === 'atk3') { 
                    const dmg = Math.max(1, Math.floor(p.phyAtk * 2.0));
                    deductMonsterHp(dmg, '💥 [비술: 대지가르기] 노호하며 무거운 하중으로 땅을 파쇄한 <b>' + p.name + '</b>이 파동 참격을 가해 <span style="color:#ff4d4d; font-weight:bold;">${dmg}</span>의 피해를 입혔습니다!');
                }
                else if (p.eq.active2 === 'spd3') {
                    p.speedBuffTurns = 2;
                    logs.push(`<p style="color:#7209b7; font-weight:bold; margin:2px 0;">⚡ [비술: 신속의춤] 영웅 신체 가속 연무가 가동되어 2턴간 선제 턴 획득 속도가 25% 가중됩니다!</p>`);
                }
                else if (p.eq.active2 === 'def3') {
                    p.shieldAmount = Math.floor(p.maxHp * 0.10);
                    p.defenseBuffTurns = 2;
                    logs.push(`<p style="color:#7209b7; font-weight:bold; margin:2px 0;">🛡️ [비술: 방벽구축] 결정 방패막을 전개한 <b>${p.name}</b>이 2턴간 수비력을 20% 늘리고 <span style="color:#4da6ff; font-weight:bold;">${p.shieldAmount}</span>의 아머 실드를 획득했습니다!</p>`);
                }
                else if (p.eq.active2 === 'mag2') {
                    const dmg = Math.max(1, Math.floor(p.magAtk * 1.6));
                    deductMonsterHp(dmg, '🔥 [비술: 화염폭발] 비전 정령 불꽃을 터트린 <b>' + p.name + '</b>이 격렬한 기운으로 <span style="color:#ff4d4d; font-weight:bold;">${dmg}</span>의 타격을 안겼습니다!');
                }
                else if (p.eq.active2 === 'heal3') {
                    players.forEach(pAlly => {
                        if (pAlly.hp > 0) {
                            pAlly.dotHealTurns = 2;
                            pAlly.defenseBuffTurns = 2;
                        }
                    });
                    logs.push(`<p style="color:#7209b7; font-weight:bold; margin:2px 0;">🌿 [비술: 여신의 가호] 아군의 장벽 오라가 가동되어 생존한 모든 대원들이 2턴간 피격 20% 피해 감소와 매 턴 5% 도트힐 오라를 장착합니다!</p>`);
                }
            }
        }

        if (p.eq.active1 && p.active1Cooldown === 0 && !skillUsed) {
            if (Math.random() < 0.25) {
                p.active1Cooldown = 2;
                skillUsed = true;

                if (p.eq.active1 === 'atk2') { 
                    const dmg = Math.max(1, Math.floor(p.phyAtk * 1.5));
                    deductMonsterHp(dmg, '🗡️ [비술: 강격] 집중하여 검을 찔러넣은 <b>' + p.name + '</b>이 급소를 타격하여 <span style="color:#ff4d4d; font-weight:bold;">${dmg}</span>의 격심한 상해 대미지를 주었습니다!');
                }
                else if (p.eq.active1 === 'spd2') { 
                    const hit1 = Math.max(1, Math.floor(p.phyAtk * 1.3));
                    const hit2 = Math.max(1, Math.floor(p.phyAtk * 1.3));
                    const totalDmg = hit1 + hit2;
                    deductMonsterHp(totalDmg, '⚡ [비술: 이연격] 전광석화 같은 무영검술 연속 2타가 뿜어집니다! (1타: ${hit1} / 2타: ${hit2}) 총 <span style="color:#ff4d4d; font-weight:bold;">${dmg}</span>의 데미지!');
                }
                else if (p.eq.active1 === 'def2') {
                    const dmg = Math.max(1, p.phyAtk);
                    p.shieldAmount = Math.max(p.shieldAmount, Math.floor(p.maxHp * 0.05));
                    p.tauntTurns = 1; 
                    deductMonsterHp(dmg, '🛡️ [비술: 도발의방패] 방패 타격을 내리쳐 <span style="color:#ff4d4d; font-weight:bold;">${dmg}</span>의 타격을 얹고, 최대 HP의 5% 보호막 및 도발 오라를 획득했습니다!');
                }
                else if (p.eq.active1 === 'mag1') {
                    const dmg = Math.max(1, Math.floor(p.magAtk * 1.3));
                    deductMonsterHp(dmg, '🔮 [비술: 마력화살] 비전 에너지 탄환을 발사하여 [' + boss.name + ']에게 <span style="color:#ff4d4d; font-weight:bold;">${dmg}</span>의 대미지를 꽂았습니다!');
                }
                else if (p.eq.active1 === 'heal2') {
                    let lowestAlly = null;
                    let lowestPct = 1.01;
                    players.forEach(pAlly => {
                        if (pAlly.hp > 0) {
                            const pct = pAlly.hp / pAlly.maxHp;
                            if (pct < lowestPct) {
                                lowestPct = pct;
                                lowestAlly = pAlly;
                            }
                        }
                    });
                    if (lowestAlly) {
                        const healAmt = Math.floor(lowestAlly.maxHp * 0.20);
                        lowestAlly.hp = Math.min(lowestAlly.maxHp, lowestAlly.hp + healAmt);
                        logs.push(`<p style="color:#55ff55; font-weight:bold; margin:2px 0;">✨ [비술: 기도의 빛] 구원의 빛으로 가장 아픈 대원 <b>${lowestAlly.name}</b>의 체력을 <span style="color:#00ff00;">${healAmt}</span> 즉각 치료했습니다. (HP: ${lowestAlly.hp}/${lowestAlly.maxHp})</p>`);
                    }
                }
            }
        }

        if (!skillUsed) {
            let isCrit = Math.random() < 0.15;
            let dmg = Math.max(1, p.phyAtk);
            if (isCrit) {
                dmg = Math.floor(dmg * 1.5);
                deductMonsterHp(dmg, '▶ <b>' + p.name + '</b>의 공습! -> [' + boss.name + ']에게 <span style="color:#ff3333; font-weight:bold;">크리티컬! ${dmg}</span>의 절명 타격을 가했습니다!');
            } else {
                deductMonsterHp(dmg, '▶ <b>' + p.name + '</b>의 공습! -> [' + boss.name + ']에게 <span style="color:#ff4d4d;">${dmg}</span>의 타격을 얹었습니다!');
            }
        }
    };

    const monsterAction = () => {
        if (boss.hp <= 0) return;

        if (boss.active1Cooldown > 0) boss.active1Cooldown--;
        if (boss.active2Cooldown > 0) boss.active2Cooldown--;
        if (boss.ultimateCooldown > 0) boss.ultimateCooldown--;

        if (boss.eq.passive === 'heal1' && boss.hp > 0) {
            const healAmt = Math.floor(boss.maxHp * 0.03);
            boss.hp = Math.min(boss.maxHp, boss.hp + healAmt);
            logs.push('<p style="color:#55ff55; margin:2px 0;">✨ [패시브: 치유의 오라] <b>[' + boss.name + ']</b>의 상처가 자가 정화되며 <span style="font-weight:bold;">' + healAmt + '</span>의 체력이 상시 재생되었습니다. (HP: ' + boss.hp + '/' + boss.maxHp + ')</p>');
        }

        if (boss.dotHealTurns > 0 && boss.hp > 0) {
            const dotAmt = Math.floor(boss.maxHp * 0.05);
            boss.hp = Math.min(boss.maxHp, boss.hp + dotAmt);
            boss.dotHealTurns--;
            logs.push('<p style="color:#55ff55; margin:2px 0;">🌿 [여신의 가호 도트힐] 대지의 은총이 활성화되며 <b>[' + boss.name + ']</b>의 체력이 <span style="font-weight:bold;">' + dotAmt + '</span> 자동 치유되었습니다. (HP: ' + boss.hp + '/' + boss.maxHp + ')</p>');
        }

        const alivePlayers = players.filter(p => p.hp > 0);
        if (alivePlayers.length === 0) return;

        let targetPlayer = null;
        const tauntedPlayers = alivePlayers.filter(p => p.tauntTurns > 0);
        if (tauntedPlayers.length > 0) {
            targetPlayer = tauntedPlayers[0]; 
        } else {
            targetPlayer = alivePlayers[Math.floor(Math.random() * alivePlayers.length)];
        }

        let mSkillUsed = false;

        if (boss.eq.ultimate && boss.ultimateCooldown === 0 && !mSkillUsed) {
            if (Math.random() < 0.35) {
                boss.ultimateCooldown = 5;
                mSkillUsed = true;

                if (boss.eq.ultimate === 'atk4') {
                    const dmg = Math.max(1, Math.floor(mPhyAtk * 2.5));
                    deductPlayerHp(targetPlayer, dmg, '🌟 [궁극기: 분노의 파멸참] <b>[' + boss.name + ']</b>이 무쌍 참격으로 영웅 <b>${targetPlayer.name}</b>에게 <span style="font-size:1.15em; font-weight:bold; color:#ff007f;">${dmg}</span>의 파멸 타격을 선사했습니다!');
                }
                else if (boss.eq.ultimate === 'spd4') {
                    const dmg = Math.max(1, Math.floor(mPhyAtk * 2.2));
                    deductPlayerHp(targetPlayer, dmg, '🌟 [궁극기: 환영암살참] <b>[' + boss.name + ']</b>이 기이한 가속으로 난사격을 감행하여 영웅 <b>${targetPlayer.name}</b>에게 (1타: ${hit} / 2타: ${hit} / 3타: ${hit3}) 총 <span style="font-size:1.15em; font-weight:bold; color:#ff007f;">${dmg}</span>의 피해!');
                }
                else if (boss.eq.ultimate === 'def4') {
                    const healAmt = Math.floor(boss.maxHp * 0.20);
                    boss.hp = Math.min(boss.maxHp, boss.hp + healAmt);
                    boss.defenseBuffTurns = 2;
                    logs.push('<p style="color:#ffd166; font-weight:bold; margin:2px 0;">🏰 [궁극기: 성벽의 수호자] <b>[' + boss.name + ']</b>이 수호 외벽을 둘러 2턴 피해 감소 40% 버프를 두르고 체력을 <span style="color:#55ff55;">' + healAmt + '</span> 재생했습니다. (HP: ' + boss.hp + '/' + boss.maxHp + ')</p>');
                }
                else if (boss.eq.ultimate === 'mag3') {
                    const dmg = Math.max(1, Math.floor(mMagAtk * 2.6));
                    deductPlayerHp(targetPlayer, dmg, '🌟 [궁극기: 메테오 스트라이크] <b>[' + boss.name + ']</b>의 대지 마도진이 메테오를 낙하시켜 영웅 <b>${targetPlayer.name}</b>에게 <span style="font-size:1.15em; font-weight:bold; color:#ff007f;">${dmg}</span>의 피해를 가했습니다!');
                }
                else if (boss.eq.ultimate === 'heal4') {
                    boss.hp = boss.maxHp;
                    logs.push('<p style="color:#55ff55; font-weight:bold; margin:2px 0;">🌟 [궁극기: 구원의 찬가] <b>[' + boss.name + ']</b>의 머리 위에 세례가 내리쬐며 체력이 <span style="font-size:1.15em;">100% 회복</span>되었습니다! (HP: ' + boss.hp + '/' + boss.maxHp + ')</p>');
                }
            }
        }

        if (boss.eq.active2 && boss.active2Cooldown === 0 && !mSkillUsed) {
            if (Math.random() < 0.20) {
                const isUtil = (boss.eq.active2 === 'spd3' || boss.eq.active2 === 'def3' || boss.eq.active2 === 'heal3');
                boss.active2Cooldown = isUtil ? 4 : 3;
                mSkillUsed = true;

                if (boss.eq.active2 === 'atk3') { 
                    const dmg = Math.max(1, Math.floor(mPhyAtk * 2.0));
                    deductPlayerHp(targetPlayer, dmg, '💥 [비술: 대지가르기] <b>[' + boss.name + ']</b>이 지면을 폭쇄해 영웅 <b>${targetPlayer.name}</b>에게 <span style="color:#ff4d4d; font-weight:bold;">${dmg}</span>의 피해를 주었습니다!');
                }
                else if (boss.eq.active2 === 'spd3') {
                    boss.speedBuffTurns = 2;
                    logs.push('<p style="color:#7209b7; font-weight:bold; margin:2px 0;">⚡ [비술: 신속의춤] 무영 가속 오라가 소출되어 <b>[' + boss.name + ']</b>의 기동 타격 지수가 2턴간 25% 가속 증강됩니다!</p>');
                }
                else if (boss.eq.active2 === 'def3') {
                    boss.shieldAmount = Math.floor(boss.maxHp * 0.10);
                    boss.defenseBuffTurns = 2;
                    logs.push('<p style="color:#7209b7; font-weight:bold; margin:2px 0;">🛡️ [비술: 방벽구축] 2티어 장막을 형성한 <b>[' + boss.name + ']</b>이 피해 20%를 감쇄하며 <span style="color:#4da6ff; font-weight:bold;">' + boss.shieldAmount + '</span>의 수호 장벽을 획득했습니다!</p>');
                }
                else if (boss.eq.active2 === 'mag2') {
                    const dmg = Math.max(1, Math.floor(mMagAtk * 1.6));
                    deductPlayerHp(targetPlayer, dmg, '🔥 [비술: 화염폭발] 열병 화염 격파 폭발시킨 <b>[' + boss.name + ']</b>이 영웅 <b>${targetPlayer.name}</b>에게 <span style="color:#ff4d4d; font-weight:bold;">${dmg}</span>의 마도 피해를 입혔습니다!');
                }
                else if (boss.eq.active2 === 'heal3') {
                    boss.dotHealTurns = 2;
                    boss.defenseBuffTurns = 2;
                    logs.push('<p style="color:#7209b7; font-weight:bold; margin:2px 0;">🌿 [비술: 여신의 가호] <b>[' + boss.name + ']</b>이 2턴간 피격 피해 20%를 줄이고 매 턴 5% 재생 오라를 켭니다!</p>');
                }
            }
        }

        if (boss.eq.active1 && boss.active1Cooldown === 0 && !mSkillUsed) {
            if (Math.random() < 0.25) {
                boss.active1Cooldown = 2;
                mSkillUsed = true;

                if (boss.eq.active1 === 'atk2') { 
                    const dmg = Math.max(1, Math.floor(mPhyAtk * 1.5));
                    deductPlayerHp(targetPlayer, dmg, '🗡️ [비술: 강격] 급습 가격을 감행한 <b>[' + boss.name + ']</b>이 영웅 <b>${targetPlayer.name}</b>의 방어를 뚫고 <span style="color:#ff4d4d; font-weight:bold;">${dmg}</span>의 물리 타격을 가했습니다!');
                }
                else if (boss.eq.active1 === 'spd2') { 
                    const hit1 = Math.max(1, Math.floor(mPhyAtk * 1.3));
                    const hit2 = Math.max(1, Math.floor(mPhyAtk * 1.3));
                    const totalDmg = hit1 + hit2;
                    deductPlayerHp(targetPlayer, totalDmg, '⚡ [비술: 이연격] <b>[' + boss.name + ']</b>의 연속 2단 격타가 영웅 <b>${targetPlayer.name}</b>을 가격했습니다! (1타: ${hit1} / 2타: ${hit2}) 총 <span style="color:#ff4d4d; font-weight:bold;">${dmg}</span>의 피해!');
                }
                else if (boss.eq.active1 === 'def2') { 
                    const dmg = Math.max(1, mPhyAtk);
                    boss.shieldAmount = Math.max(boss.shieldAmount || 0, Math.floor(boss.maxHp * 0.05));
                    deductPlayerHp(targetPlayer, dmg, '🛡️ [비술: 도발의방패] <b>[' + boss.name + ']</b>이 철방패로 영웅 <b>' + targetPlayer.name + '</b>을 가격하여 ' + dmg + '의 피해를 입히고 자가 체력의 5% 아머를 복원했습니다!');
                }
                else if (boss.eq.active1 === 'mag1') {
                    const dmg = Math.max(1, Math.floor(mMagAtk * 1.3));
                    deductPlayerHp(targetPlayer, dmg, '🔮 [비술: 마력화살] <b>[' + boss.name + ']</b>의 마도 유도탄이 영웅 <b>${targetPlayer.name}</b>에게 <span style="color:#ff4d4d; font-weight:bold;">${dmg}</span>의 마도 피해를 가했습니다!');
                }
                else if (boss.eq.active1 === 'heal2') {
                    const healAmt = Math.floor(boss.maxHp * 0.20);
                    boss.hp = Math.min(boss.maxHp, boss.hp + healAmt);
                    logs.push('<p style="color:#55ff55; font-weight:bold; margin:2px 0;">✨ [비술: 기도의 빛] <b>[' + boss.name + ']</b>이 치유 기운을 가동하여 자신의 체력을 즉각 <span style="color:#00ff00;">' + healAmt + '</span> 재생했습니다. (HP: ' + boss.hp + '/' + boss.maxHp + ')</p>');
                }
            }
        }

        if (!mSkillUsed) {
            let isCrit = Math.random() < 0.15;
            let dmg = Math.max(1, mPhyAtk);
            if (isCrit) {
                dmg = Math.floor(dmg * 1.5);
                deductPlayerHp(targetPlayer, dmg, '▶ [' + boss.name + ']의 보복 치명 참격 공격! -> 영웅 <b>${targetPlayer.name}</b>에게 <span style="color:#ff3333; font-weight:bold;">크리티컬! ${dmg}</span>의 피해를 유발했습니다!');
            } else {
                deductPlayerHp(targetPlayer, dmg, '▶ [' + boss.name + ']의 보복 공격! -> 영웅 <b>${targetPlayer.name}</b>에게 <span style="color:#ff6b6b;">${dmg}</span>의 강한 가격을 꽂았습니다!');
            }
        }
    };

    // 실시간 다대일 전투 시뮬레이션 개시 (속도값 비례 선제 순위 턴 루프)
    while (players.some(p => p.hp > 0) && boss.hp > 0 && turn <= 50) {
        logs.push(`<p style="color:#555; margin: 4px 0 2px 0;">[턴 ${turn}] ---------------------------------</p>`);

        players.forEach(p => {
            p.currentSpd = p.spd;
            if (p.speedBuffTurns > 0) {
                p.currentSpd = Math.floor(p.spd * 1.25);
                p.speedBuffTurns--;
            }
        });
        let currentMSpd = boss.spd;
        if (boss.speedBuffTurns > 0) {
            currentMSpd = Math.floor(boss.spd * 1.25);
            boss.speedBuffTurns--;
        }

        const combatants = [
            ...players.filter(p => p.hp > 0),
            boss
        ];
        combatants.sort((a, b) => {
            const spdA = a.type === 'player' ? a.currentSpd : currentMSpd;
            const spdB = b.type === 'player' ? b.currentSpd : currentMSpd;
            return spdB - spdA;
        });

        for (let comb of combatants) {
            if (comb.type === 'player') {
                if (comb.hp > 0 && boss.hp > 0) playerAction(comb);
            } else {
                if (boss.hp > 0 && players.some(p => p.hp > 0)) monsterAction();
            }
        }
        turn++;
    }

    const win = players.some(p => p.hp > 0) && boss.hp <= 0;
    
    // 플레이어의 실제 HP 갱신값을 캐릭터 객체에 재반영
    participants.forEach(char => {
        const combatState = players.find(p => p.char.id === char.id);
        if (combatState) {
            char.hp = combatState.hp;
        }
    });

    return {
        win,
        logs,
        players
    };
}

module.exports = {
    runDungeonCombat
};