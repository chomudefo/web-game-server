/**
 * ==========================================
 * 🔮 영지 쟁탈전: 스킬 트리 및 장착 시스템 코어 (skills.js)
 * ==========================================
 * - 영웅의 스킬 포인트 소모, 배움(학습) 검증 및 예외 환원 처리를 전담합니다.
 * - 배운 스킬을 패시브, 액티브1, 액티브2, 궁극기 슬롯에 장착 및 해제하는 연동 장치입니다.
 * - 5대 갈래(공격/신속/방어/마법/회복)의 시각적인 마인드맵 그래프 트리를 동적으로 렌더링합니다.
 * - 각 스킬 고유의 아이덴티티를 살린 아름다운 인라인 SVG 그래픽 아이콘 시스템을 내장하고 있습니다.
 * - [요구사항 5 & 6] 스킬 전면 초기화 및 레벨에 상응한 복구 가동 장치를 추가로 보강했습니다.
 */

// 1. 스킬 시스템 가변 상태 관리 변수
let currentSkillTab = 'attack'; // 현재 활성화된 마인드맵 탭 (기본: 공격)
let activeSkillCharId = null;   // 선택된 영웅 ID 전역 관리 변수

// 2. 스킬 고유 SVG 아이콘 생성기
function getSkillIcon(skillId) {
    const icons = {
        atk1: `
            <svg viewBox="0 0 64 64" width="46" height="46">
                <defs><linearGradient id="gAtk1" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#ffb703"/><stop offset="100%" stop-color="#ff4d4d"/></linearGradient></defs>
                <circle cx="32" cy="32" r="28" fill="none" stroke="url(#gAtk1)" stroke-width="2" stroke-dasharray="4,4"/>
                <path d="M44 20 L24 40 L20 44 L16 48 L20 48 L24 44 Z" fill="url(#gAtk1)"/>
                <path d="M40 16 L48 24 L45 27 L37 19 Z" fill="#fff"/>
                <circle cx="20" cy="44" r="3" fill="#ffb703"/>
            </svg>`,
        atk2: `
            <svg viewBox="0 0 64 64" width="46" height="46">
                <defs><linearGradient id="gAtk2" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#ff4d4d"/><stop offset="100%" stop-color="#800000"/></linearGradient></defs>
                <circle cx="32" cy="32" r="28" fill="#120505" stroke="url(#gAtk2)" stroke-width="2"/>
                <path d="M22 14 L30 14 L30 42 L22 42 Z" fill="url(#gAtk2)"/>
                <path d="M16 10 L36 10 L34 14 L18 14 Z" fill="#fff"/>
                <path d="M14 42 L38 42 L26 54 Z" fill="#ff4d4d"/>
            </svg>`,
        atk3: `
            <svg viewBox="0 0 64 64" width="46" height="46">
                <defs><linearGradient id="gAtk3" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#ff7b00"/><stop offset="100%" stop-color="#3a0f00"/></linearGradient></defs>
                <circle cx="32" cy="32" r="28" fill="#150a05" stroke="url(#gAtk3)" stroke-width="2"/>
                <path d="M10 44 L25 35 L35 44 L54 32" stroke="#ff7b00" stroke-width="3" fill="none" stroke-linecap="round"/>
                <path d="M20 44 L28 20 L36 44" stroke="#ff0000" stroke-width="2" fill="none" stroke-dasharray="2,2"/>
                <polygon points="28,14 31,22 25,22" fill="#fff"/>
            </svg>`,
        atk4: `
            <svg viewBox="0 0 64 64" width="46" height="46">
                <defs>
                    <linearGradient id="gAtk4" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#ff0000"/><stop offset="50%" stop-color="#ffd166"/><stop offset="100%" stop-color="#000000"/></linearGradient>
                    <filter id="glow"><feGaussianBlur stdDeviation="2" result="coloredBlur"/><feMerge><feMergeNode in="coloredBlur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
                </defs>
                <circle cx="32" cy="32" r="28" fill="#1a0000" stroke="url(#gAtk4)" stroke-width="3" filter="url(#glow)"/>
                <path d="M16 48 L48 16 M18 16 L48 48" stroke="#ff0000" stroke-width="4" stroke-linecap="round"/>
                <path d="M16 48 L48 16 M18 16 L48 48" stroke="#fff" stroke-width="1.5" stroke-linecap="round" filter="url(#glow)"/>
                <circle cx="32" cy="32" r="6" fill="#ffd166"/>
            </svg>`,
        spd1: `
            <svg viewBox="0 0 64 64" width="46" height="46">
                <defs><linearGradient id="gSpd1" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stop-color="#4da6ff"/><stop offset="100%" stop-color="#00f2fe"/></linearGradient></defs>
                <circle cx="32" cy="32" r="28" fill="none" stroke="url(#gSpd1)" stroke-width="2" stroke-dasharray="8,4"/>
                <path d="M14 26 L44 26 M20 32 L50 32 M16 38 L40 38" stroke="url(#gSpd1)" stroke-width="3" stroke-linecap="round"/>
                <path d="M42 22 L52 32 L42 42" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none"/>
            </svg>`,
        spd2: `
            <svg viewBox="0 0 64 64" width="46" height="46">
                <defs><linearGradient id="gSpd2" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#00f2fe"/><stop offset="100%" stop-color="#4facfe"/></linearGradient></defs>
                <circle cx="32" cy="32" r="28" fill="#05101a" stroke="url(#gSpd2)" stroke-width="2"/>
                <path d="M20 20 L44 44 M44 20 L20 44" stroke="url(#gSpd2)" stroke-width="3" stroke-linecap="round"/>
                <path d="M24 20 L40 36 M40 24 L24 40" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/>
            </svg>`,
        spd3: `
            <svg viewBox="0 0 64 64" width="46" height="46">
                <defs><linearGradient id="gSpd3" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#7209b7"/><stop offset="100%" stop-color="#f72585"/></linearGradient></defs>
                <circle cx="32" cy="32" r="28" fill="#0e0514" stroke="url(#gSpd3)" stroke-width="2"/>
                <path d="M32 14 C44 20 44 44 32 50 C20 44 20 20 32 14 Z" fill="none" stroke="url(#gSpd3)" stroke-width="3"/>
                <path d="M32 20 C38 24 38 40 32 44 C26 40 26 24 32 20 Z" fill="url(#gSpd3)" opacity="0.6"/>
                <circle cx="32" cy="32" r="4" fill="#fff"/>
            </svg>`,
        spd4: `
            <svg viewBox="0 0 64 64" width="46" height="46">
                <defs><linearGradient id="gSpd4" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#000000"/><stop offset="50%" stop-color="#7209b7"/><stop offset="100%" stop-color="#00f2fe"/></linearGradient></defs>
                <circle cx="32" cy="32" r="28" fill="#040108" stroke="url(#gSpd4)" stroke-width="3"/>
                <circle cx="32" cy="32" r="16" fill="none" stroke="#7209b7" stroke-width="2" stroke-dasharray="5,3"/>
                <path d="M12 32 L52 32 M32 12 L32 52" stroke="#00f2fe" stroke-width="1.5" opacity="0.8"/>
                <polygon points="32,24 36,32 32,40 28,32" fill="#fff"/>
            </svg>`,
        def1: `
            <svg viewBox="0 0 64 64" width="46" height="46">
                <defs><linearGradient id="gDef1" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#a8dadc"/><stop offset="100%" stop-color="#457b9d"/></linearGradient></defs>
                <circle cx="32" cy="32" r="28" fill="none" stroke="url(#gDef1)" stroke-width="2"/>
                <path d="M20 18 L44 18 L44 32 C44 42 32 48 32 48 C32 48 20 42 20 32 Z" fill="url(#gDef1)"/>
                <path d="M24 22 L40 22 L40 32 C40 38 32 43 32 43 C32 43 24 38 24 32 Z" fill="#11111a"/>
                <path d="M30 25 L34 25 L34 37 L30 37 Z" fill="url(#gDef1)"/>
            </svg>`,
        def2: `
            <svg viewBox="0 0 64 64" width="46" height="46">
                <defs><linearGradient id="gDef2" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#e63946"/><stop offset="100%" stop-color="#1d3557"/></linearGradient></defs>
                <circle cx="32" cy="32" r="28" fill="#0a0505" stroke="url(#gDef2)" stroke-width="2"/>
                <path d="M18 18 L46 18 L46 32 C46 44 32 50 32 50 C32 50 18 44 18 32 Z" fill="url(#gDef2)"/>
                <path d="M26 28 L38 28 M32 22 L32 34" stroke="#fff" stroke-width="4" stroke-linecap="round"/>
            </svg>`,
        def3: `
            <svg viewBox="0 0 64 64" width="46" height="46">
                <defs><linearGradient id="gDef3" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#00f2fe"/><stop offset="100%" stop-color="#1d3557"/></linearGradient></defs>
                <circle cx="32" cy="32" r="28" fill="#020e1a" stroke="url(#gDef3)" stroke-width="2"/>
                <polygon points="32,12 48,20 48,44 32,52 16,44 16,20" fill="none" stroke="url(#gDef3)" stroke-width="2"/>
                <polygon points="32,18 42,24 42,40 32,46 22,40 22,24" fill="url(#gDef3)" opacity="0.3"/>
                <circle cx="32" cy="32" r="5" fill="#fff"/>
            </svg>`,
        def4: `
            <svg viewBox="0 0 64 64" width="46" height="46">
                <defs>
                    <linearGradient id="gDef4" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#ffd166"/><stop offset="100%" stop-color="#f77f00"/></linearGradient>
                    <filter id="goldGlow"><feGaussianBlur stdDeviation="2" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
                </defs>
                <circle cx="32" cy="32" r="28" fill="#1a1202" stroke="url(#gDef4)" stroke-width="3" filter="url(#goldGlow)"/>
                <path d="M16 46 L16 30 L22 30 L22 24 L28 24 L28 18 L36 18 L36 24 L42 24 L42 30 L48 30 L48 46 Z" fill="url(#gDef4)"/>
                <path d="M26 34 L38 34 L38 46 L26 46 Z" fill="#1a1202"/>
                <path d="M30 30 L34 30 L34 34 L30 34 Z" fill="#ffd166" filter="url(#goldGlow)"/>
            </svg>`,
        mag1: `
            <svg viewBox="0 0 64 64" width="46" height="46">
                <defs><linearGradient id="gMag1" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#b5179e"/><stop offset="100%" stop-color="#7209b7"/></linearGradient></defs>
                <circle cx="32" cy="32" r="28" fill="none" stroke="url(#gMag1)" stroke-width="2"/>
                <path d="M44 20 L24 36 L28 40 L48 24 Z" fill="url(#gMag1)"/>
                <circle cx="44" cy="20" r="6" fill="#fff"/>
                <circle cx="20" cy="44" r="4" fill="url(#gMag1)"/>
            </svg>`,
        mag2: `
            <svg viewBox="0 0 64 64" width="46" height="46">
                <defs><linearGradient id="gMag2" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#ff4d4d"/><stop offset="100%" stop-color="#ff9f1c"/></linearGradient></defs>
                <circle cx="32" cy="32" r="28" fill="#150505" stroke="url(#gMag2)" stroke-width="2"/>
                <path d="M32 14 Q36 24 44 28 Q34 34 32 48 Q30 34 20 28 Q28 24 32 14 Z" fill="url(#gMag2)"/>
                <circle cx="32" cy="31" r="5" fill="#fff"/>
            </svg>`,
        mag3: `
            <svg viewBox="0 0 64 64" width="46" height="46">
                <defs>
                    <linearGradient id="gMag3" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#ff0055"/><stop offset="50%" stop-color="#ffb700"/><stop offset="100%" stop-color="#4a001a"/></linearGradient>
                    <filter id="meteorGlow"><feGaussianBlur stdDeviation="3" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
                </defs>
                <circle cx="32" cy="32" r="28" fill="#120005" stroke="url(#gMag3)" stroke-width="3" filter="url(#meteorGlow)"/>
                <path d="M12 12 Q28 28 42 42" stroke="url(#gMag3)" stroke-width="6" stroke-linecap="round"/>
                <circle cx="42" cy="42" r="10" fill="url(#gMag3)" filter="url(#meteorGlow)"/>
                <circle cx="40" cy="40" r="4" fill="#fff"/>
            </svg>`,
        heal1: `
            <svg viewBox="0 0 64 64" width="46" height="46">
                <defs><linearGradient id="gHeal1" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#55ff55"/><stop offset="100%" stop-color="#00aa00"/></linearGradient></defs>
                <circle cx="32" cy="32" r="28" fill="none" stroke="url(#gHeal1)" stroke-width="2"/>
                <path d="M28 16 L36 16 L36 28 L48 28 L48 36 L36 36 L36 48 L28 48 L28 36 L16 36 L16 28 L28 28 Z" fill="url(#gHeal1)"/>
                <circle cx="32" cy="32" r="20" fill="none" stroke="#fff" stroke-width="1" stroke-dasharray="4,4"/>
            </svg>`,
        heal2: `
            <svg viewBox="0 0 64 64" width="46" height="46">
                <defs><linearGradient id="gHeal2" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#ffd166"/><stop offset="100%" stop-color="#ffffff"/></linearGradient></defs>
                <circle cx="32" cy="32" r="28" fill="#051205" stroke="url(#gHeal2)" stroke-width="2"/>
                <path d="M32 12 L32 52 M12 32 L52 32" stroke="url(#gHeal2)" stroke-width="3" stroke-linecap="round"/>
                <path d="M20 20 L44 44 M44 20 L20 44" stroke="url(#gHeal2)" stroke-width="1.5" stroke-linecap="round" opacity="0.6"/>
                <circle cx="32" cy="32" r="6" fill="#fff"/>
            </svg>`,
        heal3: `
            <svg viewBox="0 0 64 64" width="46" height="46">
                <defs><linearGradient id="gHeal3" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#ff85a1"/><stop offset="100%" stop-color="#fbb1bd"/></linearGradient></defs>
                <circle cx="32" cy="32" r="28" fill="#15080e" stroke="url(#gHeal3)" stroke-width="2"/>
                <path d="M32 46 C16 32 20 16 32 22 C44 16 48 32 32 46 Z" fill="url(#gHeal3)"/>
                <path d="M32 42 C20 30 24 18 32 25 C40 18 44 30 32 42 Z" fill="#fff" opacity="0.6"/>
            </svg>`,
        heal4: `
            <svg viewBox="0 0 64 64" width="46" height="46">
                <defs>
                    <linearGradient id="gHeal4" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#ffd166"/><stop offset="50%" stop-color="#55ff55"/><stop offset="100%" stop-color="#ffffff"/></linearGradient>
                    <filter id="healGlow"><feGaussianBlur stdDeviation="3" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
                </defs>
                <circle cx="32" cy="32" r="28" fill="#001a00" stroke="url(#gHeal4)" stroke-width="3" filter="url(#healGlow)"/>
                <path d="M24 20 C24 20 14 30 32 48 C50 30 40 20 40 20 C40 20 32 28 32 28 C32 28 24 20 24 20 Z" fill="url(#gHeal4)"/>
                <circle cx="32" cy="24" r="16" fill="none" stroke="#fff" stroke-width="1.5" stroke-dasharray="6,4" filter="url(#healGlow)"/>
                <circle cx="32" cy="24" r="4" fill="#ffd166"/>
            </svg>`
    };
    return icons[skillId] || `
        <svg viewBox="0 0 64 64" width="46" height="46">
            <circle cx="32" cy="32" r="28" fill="none" stroke="#666" stroke-width="2"/>
            <text x="32" y="38" font-size="16" text-anchor="middle" fill="#666">?</text>
        </svg>`;
}

// 3. 스킬 전당(모달) 개방 제어부
function openSkillModal(charId) {
    activeSkillCharId = charId;
    const modal = document.getElementById('skillModal');
    if (modal) {
        modal.style.display = 'flex';
    }
    setSkillTab('attack'); 
}

// 4. 스킬 전당(모달) 폐쇄 제어부
function closeSkillModal() {
    const modal = document.getElementById('skillModal');
    if (modal) {
        modal.style.display = 'none';
    }
    activeSkillCharId = null;
}

// 5. 스킬 마인드맵 탭 교체 엔진
function setSkillTab(tabKey) {
    currentSkillTab = tabKey;
    const tabs = ['attack', 'speed', 'defense', 'magic', 'heal'];
    
    tabs.forEach(t => {
        const btn = document.getElementById('tab_' + t);
        if (btn) {
            if (t === tabKey) {
                btn.classList.add('active');
            } else {
                btn.classList.remove('active');
            }
        }
    });
    renderSkillTree();
}

// 6. 능력치 요구 조건 일치 검사기
function meetsStatRequirements(char, req) {
    if (!req) return true;
    if (req.str && char.str < req.str) return false;
    if (req.agi && char.agi < req.agi) return false;
    if (req.vit && char.vit < req.vit) return false;
    if (req.int && char.int < req.int) return false;
    return true;
}

// 7. 스킬 포인트 안전 반환 검증형 학습 엔진 (Req 5)
async function learnSkillServer(skillId, branch) {
    const char = characters.find(c => c.id === activeSkillCharId);
    if (!char) return;

    const skill = skillBranchDetails[branch].find(s => s.id === skillId);
    if (!skill) return;

    const list = skillBranchDetails[branch];
    const sIdx = list.findIndex(s => s.id === skillId);
    
    const isPrevLearned = sIdx === 0 || char.learnedSkills.includes(list[sIdx - 1].id);
    const statsMet = meetsStatRequirements(char, skill.req);

    if (!isPrevLearned) {
        alert("⚠️ 선행 연계 스킬을 먼저 습득해야만 배울 수 있습니다. 스킬 포인트가 보존되었습니다.");
        return;
    }
    if (!statsMet) {
        alert("⚠️ 해당 스킬을 터득하기 위한 영웅 능력치(스탯)가 부족합니다. 스킬 포인트는 차감되지 않고 안전하게 보존되었습니다.");
        return;
    }
    if (char.skillPoints < 1) {
        alert("⚠️ 보유하고 계신 스킬 포인트가 부족합니다.");
        return;
    }

    try {
        const response = await fetch('/api/character/learn-skill', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: playerId, charId: activeSkillCharId, skillId, branch })
        });
        const result = await response.json();
        if (result.success) {
            characters = result.characters.map(c => {
                c.learnedSkills = c.learnedSkills || [];
                c.equippedSkills = c.equippedSkills || { passive: null, active1: null, active2: null, ultimate: null };
                return c;
            });
            renderSkillTree();
            updateUI();
        } else {
            alert(`❌ 스킬 습득 실패: ${result.message || '조건 불일치'}. 포인트가 정상 환원되었습니다.`);
            await fetchWorldData(); 
        }
    } catch (e) {
        console.error("⚠️ 스킬 학습 통신 오류:", e);
        alert("⚠️ 서버 통신 중 오류가 발생했습니다. 포인트 꼬임 방지를 위해 최신 전황을 동기화합니다.");
        await fetchWorldData();
    }
}

// 8. 스킬 원터치 실시간 적용(장착) 모듈
async function equipSkillSlotDirect(skillId, type) {
    const char = characters.find(c => c.id === activeSkillCharId);
    if (!char) return;

    let slot = 'passive';
    if (type === 'active1') slot = 'active1';
    if (type === 'active2') slot = 'active2';
    if (type === 'ultimate') slot = 'ultimate';

    char.equippedSkills = char.equippedSkills || { passive: null, active1: null, active2: null, ultimate: null };
    char.equippedSkills[slot] = skillId;

    await saveDataToServer();
    renderSkillTree();
    updateUI();
}

// 9. 스킬 원터치 실시간 해제 모듈
async function unequipSkillSlotDirect(skillId) {
    const char = characters.find(c => c.id === activeSkillCharId);
    if (!char) return;

    const slots = char.equippedSkills || { passive: null, active1: null, active2: null, ultimate: null };
    for (let key in slots) {
        if (slots[key] === skillId) {
            slots[key] = null; 
        }
    }

    await saveDataToServer();
    renderSkillTree();
    updateUI();
}

// 10. 스킬 마인드맵 스킬 트리 시각적 렌더러
function renderSkillTree() {
    const char = characters.find(c => c.id === activeSkillCharId);
    if (!char) return;

    const modalTitle = document.getElementById('skillModalTitle');
    if (modalTitle) {
        modalTitle.innerText = `🔮 [${char.name}]의 스킬 전당 (보유 포인트: ${char.skillPoints || 0}P / 레벨: ${char.level})`;
    }

    const slots = char.equippedSkills || { passive: null, active1: null, active2: null, ultimate: null };
    const passiveName = getSkillNameById(slots.passive);
    const active1Name = getSkillNameById(slots.active1);
    const active2Name = getSkillNameById(slots.active2);
    const ultimateName = getSkillNameById(slots.ultimate);

    const slotsDisplay = document.getElementById('equippedSlotsDisplay');
    if (slotsDisplay) {
        slotsDisplay.innerHTML = `
            <div style="display:grid; grid-template-columns:repeat(4, 1fr); gap:12px; text-align:center;">
                <div style="background:#171725; padding:8px; border-radius:6px; border:1px solid #2d2d3d; display: flex; flex-direction: column; justify-content: space-between; min-height: 80px;">
                    <div>
                        <small style="color:#ffb703; font-weight:bold; font-size:0.85em;">[패시브]</small>
                        <div style="font-weight:bold; margin-top:4px; color:#fff; font-size:0.93em; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${passiveName || '비어 있음'}</div>
                    </div>
                    ${slots.passive ? `<button class="btn btn-danger" style="padding:2px 8px; font-size:0.75em; margin-top:6px; align-self:center;" onclick="unequipSkillSlotDirect('${slots.passive}')">해제</button>` : ''}
                </div>
                <div style="background:#171725; padding:8px; border-radius:6px; border:1px solid #2d2d3d; display: flex; flex-direction: column; justify-content: space-between; min-height: 80px;">
                    <div>
                        <small style="color:#4da6ff; font-weight:bold; font-size:0.85em;">[액티브1]</small>
                        <div style="font-weight:bold; margin-top:4px; color:#fff; font-size:0.93em; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${active1Name || '비어 있음'}</div>
                    </div>
                    ${slots.active1 ? `<button class="btn btn-danger" style="padding:2px 8px; font-size:0.75em; margin-top:6px; align-self:center;" onclick="unequipSkillSlotDirect('${slots.active1}')">해제</button>` : ''}
                </div>
                <div style="background:#171725; padding:8px; border-radius:6px; border:1px solid #2d2d3d; display: flex; flex-direction: column; justify-content: space-between; min-height: 80px;">
                    <div>
                        <small style="color:#4da6ff; font-weight:bold; font-size:0.85em;">[액티브2]</small>
                        <div style="font-weight:bold; margin-top:4px; color:#fff; font-size:0.93em; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${active2Name || '비어 있음'}</div>
                    </div>
                    ${slots.active2 ? `<button class="btn btn-danger" style="padding:2px 8px; font-size:0.75em; margin-top:6px; align-self:center;" onclick="unequipSkillSlotDirect('${slots.active2}')">해제</button>` : ''}
                </div>
                <div style="background:#171725; padding:8px; border-radius:6px; border:1px solid #2d2d3d; display: flex; flex-direction: column; justify-content: space-between; min-height: 80px;">
                    <div>
                        <small style="color:#ff4d4d; font-weight:bold; font-size:0.85em;">[궁극기]</small>
                        <div style="font-weight:bold; margin-top:4px; color:#fff; font-size:0.93em; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${ultimateName || '비어 있음'}</div>
                    </div>
                    ${slots.ultimate ? `<button class="btn btn-danger" style="padding:2px 8px; font-size:0.75em; margin-top:6px; align-self:center;" onclick="unequipSkillSlotDirect('${slots.ultimate}')">해제</button>` : ''}
                </div>
            </div>
        `;
    }

    const container = document.getElementById('skillTreeContainer');
    if (container) {
        container.innerHTML = '';
        const list = skillBranchDetails[currentSkillTab];
        if (!list) return;

        list.forEach((s, idx) => {
            const isLearned = char.learnedSkills.includes(s.id);
            const isEquipped = Object.values(slots).includes(s.id);
            const isPrevLearned = idx === 0 || char.learnedSkills.includes(list[idx - 1].id);
            const statsMet = meetsStatRequirements(char, s.req);
            const canLearn = !isLearned && (char.skillPoints >= 1) && isPrevLearned && statsMet;

            let nodeClass = 'mindmap-node';
            if (isEquipped) nodeClass += ' equipped';
            else if (isLearned) nodeClass += ' learned';

            let prevSkillName = idx > 0 ? `선행: [${list[idx - 1].name}]` : "";

            // ⚡ [요구사항 7] 렌더링에 노출되는 능력치 요구량을 백엔드 기준과 정확히 같은 '2배 수치'로 조율 변경 완료했습니다.
            let statTexts = [];
            if (s.id.startsWith('atk')) {
                const thresholds = [20, 40, 80, 120];
                statTexts.push(`필요 힘: ${thresholds[idx]}`);
            } else if (s.id.startsWith('spd')) {
                const thresholds = [40, 80, 100, 140];
                statTexts.push(`필요 민첩: ${thresholds[idx]}`);
                if (idx === 2) statTexts.push(`필요 속도: 40`);
                if (idx === 3) statTexts.push(`필요 속도: 100`);
            } else if (s.id.startsWith('def')) {
                const thresholds = [40, 70, 100, 140];
                statTexts.push(`필요 체력: ${thresholds[idx]}`);
            } else if (s.id.startsWith('mag')) {
                const thresholds = [40, 90, 140];
                statTexts.push(`필요 지능: ${thresholds[idx]}`);
            } else if (s.id.startsWith('heal')) {
                const thresholds = [30, 70, 80, 110];
                statTexts.push(`필요 지능: ${thresholds[idx]}`);
                if (idx === 0) statTexts.push(`필요 체력: 30`);
                if (idx === 3) statTexts.push(`필요 체력: 80`);
            }
            const requirementText = statTexts.join(", ") + (prevSkillName ? ` / ${prevSkillName}` : "");

            let cooldownText = "상시 패시브";
            if (s.type !== 'passive') {
                const cooldowns = {
                    active1: "2턴 소모 필요 (쿨타임)",
                    active2: s.id === 'spd3' ? "4턴 소모 필요 (쿨타임)" : s.id === 'def3' ? "4턴 소모 필요 (쿨타임)" : s.id === 'heal3' ? "4턴 소모 필요 (쿨타임)" : "3턴 소모 필요 (쿨타임)",
                    ultimate: "5턴 소모 필요 (쿨타임)"
                };
                cooldownText = cooldowns[s.type] || "3턴 소모 필요";
            }

            let nodeBtnHtml = "";
            if (isEquipped) {
                nodeBtnHtml = `<button class="btn btn-danger" style="width:100%; margin-top:8px; font-size:0.82em; padding:4px;" onclick="unequipSkillSlotDirect('${s.id}')">해제 ❌</button>`;
            } else if (isLearned) {
                nodeBtnHtml = `<button class="btn" style="width:100%; margin-top:8px; font-size:0.82em; padding:4px; background:#55ff55; color:#000;" onclick="equipSkillSlotDirect('${s.id}', '${s.type}')">적용 (장착) ⚔️</button>`;
            } else if (canLearn) {
                nodeBtnHtml = `<button class="btn" style="width:100%; margin-top:8px; font-size:0.82em; padding:4px;" onclick="learnSkillServer('${s.id}', '${currentSkillTab}')">배우기 (1P) 🔮</button>`;
            } else {
                nodeBtnHtml = `<button class="btn" style="width:100%; margin-top:8px; font-size:0.82em; padding:4px; background:#333; color:#777; cursor:not-allowed;" disabled>조건 잠금 🔒</button>`;
            }

            container.innerHTML += `
                <div class="${nodeClass}">
                    <div style="display: flex; justify-content: center; align-items: center; margin-bottom: 12px; height: 74px; background: #0b0b14; border-radius: 6px; border: 1px dashed #2d2d3f; padding: 4px; box-shadow: inset 0 0 10px rgba(0,0,0,0.8);">
                        ${getSkillIcon(s.id)}
                    </div>
                    <div class="mindmap-node-title">${s.name}</div>
                    <div class="mindmap-node-details">
                        <div style="color: #ffd166; font-size:0.82em; margin-bottom:4px; font-weight:bold;">스킬 효과:</div>
                        <span style="color:#eee;">${s.desc}</span>
                        
                        <div class="mindmap-node-meta">
                            <div style="color: #ff4d4d;"><small>요구 조건:</small> <b style="font-size:0.9em;">${requirementText}</b></div>
                            <div style="color: #4da6ff; margin-top:2px;"><small>발동 조건:</small> <b style="font-size:0.9em;">${s.desc.includes('패시브') || s.type==='passive' ? '상시 자동 발동' : '턴 마다 자동 연산 발동'}</b></div>
                            <div style="color: #ffb703; margin-top:2px;"><small>사용 제한:</small> <b style="font-size:0.9em;">${cooldownText}</b></div>
                        </div>
                    </div>
                    ${nodeBtnHtml}
                </div>
            `;

            if (idx < list.length - 1) {
                const isNextAvailable = char.learnedSkills.includes(s.id);
                container.innerHTML += `
                    <div class="mindmap-arrow ${isNextAvailable ? '' : 'locked'}">➔</div>
                `;
            }
        });
    }
}

// ----------------------------------------------------
// ⚡ [요구사항 5 & 6] 스킬 포인트 전면 초기화 & 복구 핸들러
// ----------------------------------------------------
async function resetSkills() {
    if (!activeSkillCharId) return;
    const char = characters.find(c => c.id === activeSkillCharId);
    if (!char) return;
    
    const confirmReset = confirm(`⚠️ 정말로 [${char.name}] 영웅이 습득한 모든 무술(스킬)을 전면 백지화하고, 소진된 스킬 포인트를 전액 환수하시겠습니까?`);
    if (!confirmReset) return;

    try {
        const response = await fetch('/api/character/reset-skills', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: playerId, charId: activeSkillCharId })
        });
        const result = await response.json();
        
        if (result.success) {
            characters = result.characters.map(c => {
                c.learnedSkills = c.learnedSkills || [];
                c.equippedSkills = c.equippedSkills || { passive: null, active1: null, active2: null, ultimate: null };
                return c;
            });
            alert(result.message);
            renderSkillTree();
            updateUI();
        } else {
            alert(result.message);
        }
    } catch (e) {
        console.error("스킬 포인트 초기화 오류:", e);
        alert("⚠️ 서버와 통신하는 과정에서 에러가 발생했습니다.");
    }
}