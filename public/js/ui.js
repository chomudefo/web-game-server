/**
 * ==========================================
 * 🏰 영지 쟁탈전: 인터페이스 렌더링 및 UI 엔진 (ui.js)
 * ==========================================
 * - 게임의 모든 데이터(영웅, 던전, 상점, 영지, 랭킹)를 화면에 HTML로 렌더링합니다.
 * - ⚡ [체크박스 풀림 방지 특수 설계]: updateUI가 실행되기 전 체크된 파티 리스트를 메모리에 기록하고, 
 * 렌더링 후 Checked 속성으로 복원해 3초 갱신 시 체크박스가 풀리는 극적인 문제를 해결했습니다.
 * - 🎨 [인간형 전설 캐릭터 아바타 패치]: 14가지 RPG 전설 직업의 외형(헤어, 눈코입, 헬멧/후드, 장갑 등)을 SVG로 구현한 인간형 초상화 엔진을 탑재했습니다.
 * - 🖼️ [고해상도 이미지 로딩 및 Fallback 복원 엔진]: 준비된 고품질 캐릭터 이미지를 1순위로 로딩하며, 이미지 유실 시 SVG가 자가 치유 작동하도록 설계했습니다.
 * - 🏰 [대륙 5대 요새 영주 배너 이미지 바인딩]: 준비하신 영지별 풍경 일러스트를 세련된 그라디언트 테두리와 융합하여 시네마틱 배너 형태로 출력합니다.
 * - 🏆 [최강 영웅 상세 정보 팝업 모달]: 최강 영웅 랭킹 누르면 장비, 능력치, 스킬 현황을 실시간 분석해 띄워주는 고풍격 팝업 창을 구현했습니다.
 * - 🔄 [실시간 초상화 변경 엔진]: 초상화 클릭 시 14가지 테마 팔레트가 카드 내부에서 부드럽게 열리며 원하는 초상화로 즉각 변경 및 서버 자동 저장됩니다.
 * - 🛡️ [무결성 방어 패치]: 데이터 누락이나 예기치 못한 에러 발생 시 렌더링이 멈추지 않도록 예외(try-catch) 샌드박스를 대입했습니다.
 */

// ----------------------------------------------------
// ⚙️ [초상화 선택 및 영주명 동기화 제어 전역 상태값]
// ----------------------------------------------------
let openPortraitSelectCharId = null; // 초상화 팔레트가 열려있는 캐릭터 ID
let savedDeployValues = {};          // 영지 배치 셀렉트 선택값 유지용 전역 버퍼
let savedInvHeroSelects = {};        // 인벤토리 영웅 선택값 유지용 전역 버퍼

// ----------------------------------------------------
// ⚙️ [공통 경험치 연산 유틸리티]
// ----------------------------------------------------
function getRequiredExp(level) {
    const lvl = Number(level) || 1;
    return Math.floor(100 * Math.pow(lvl, 1.5));
}

// ----------------------------------------------------
// ⚙️ [스킬 이름 변환 헬퍼 유틸리티]
// ----------------------------------------------------
function getSkillNameById(skillId) {
    if (!skillId) return null;
    try {
        const branches = typeof skillBranchDetails !== 'undefined' ? skillBranchDetails : (typeof skillTree !== 'undefined' ? skillTree : null);
        if (branches) {
            for (const branch in branches) {
                if (Array.isArray(branches[branch])) {
                    const skill = branches[branch].find(s => s && s.id === skillId);
                    if (skill) return skill.name;
                }
            }
        }
    } catch (e) {
        console.error("스킬 이름 변환 중 에러 방어 완료:", e);
    }
    return null;
}

// ----------------------------------------------------
// ⚙️ [아이템 스탯 출력 문자열 연산 엔진]
// ----------------------------------------------------
function getStatsDisplayString(stats) {
    if (!stats) return "";
    let statTexts = [];
    if (stats.bonusStr) statTexts.push(`힘+${stats.bonusStr}`);
    if (stats.bonusAgi) statTexts.push(`민첩+${stats.bonusAgi}`);
    if (stats.bonusVit) statTexts.push(`체력+${stats.bonusVit}`);
    if (stats.bonusInt) statTexts.push(`지능+${stats.bonusInt}`);
    if (stats.bonusSpd) statTexts.push(`속도+${stats.bonusSpd}`);
    return statTexts.length > 0 ? ` (${statTexts.join(", ")})` : "";
}

// ----------------------------------------------------
// ⚙️ [장착 장비 스탯 탐색 헬퍼]
// ----------------------------------------------------
function getItemStatsText(itemName) {
    if (!itemName) return "";
    try {
        let matchedItem = null;
        if (typeof dungeonsData !== 'undefined') {
            matchedItem = dungeonsData.map(d => d ? d.rareItem : null).filter(Boolean).find(i => i && i.name === itemName);
        }
        if (!matchedItem && typeof shopData !== 'undefined') {
            matchedItem = [...(shopData.weapon || []), ...(shopData.armor || []), ...(shopData.accessory || [])].find(i => i && i.name === itemName);
        }
        if (matchedItem && matchedItem.stats) {
            return getStatsDisplayString(matchedItem.stats);
        }
    } catch (e) {
        console.error("장비 스탯 탐색 중 에러 방어 완료:", e);
    }
    return "";
}

// ----------------------------------------------------
// ⚙️ [공통 능력치 연산 유틸리티]
// - 민첩성(bAgi)과 그에 파생된 실제 회피 지표(actualDodge)를 가산하여 전투력을 서버와 완전 일체화합니다.
// ----------------------------------------------------
function calcDerivedStats(c) {
    if (!c) {
        return { maxHp: 100, phyAtk: 10, phyDef: 5, magAtk: 10, magDef: 5, actualSpeed: 10, actualDodge: 5, totalPower: 50, bStr: 5, bAgi: 5, bVit: 5, bInt: 5, bSpd: 5 };
    }
    try {
        const charLvl = Number(c.level) || 1;
        const bStr = (Number(c.str) || 5) + (Number(c.bonusStr) || 0); 
        const bAgi = (Number(c.agi) || 5) + (Number(c.bonusAgi) || 0); 
        const bVit = (Number(c.vit) || 5) + (Number(c.bonusVit) || 0); 
        const bInt = (Number(c.int) || 5) + (Number(c.bonusInt) || 0); 
        const bSpd = (Number(c.spd) || 5) + (Number(c.bonusSpd) || 0);
        const maxHp = Math.floor(bVit * 20 + charLvl * 10);
        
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
        const totalPower = Math.floor(phyAtk + phyDef + magAtk + magDef + actualSpeed + actualDodge + maxHp / 5);
        
        return { maxHp, phyAtk, phyDef, magAtk, magDef, actualSpeed, actualDodge, totalPower, bStr, bAgi, bVit, bInt, bSpd };
    } catch (e) {
        console.error("능력치 연산 중 예외 발생, 기본값 대체 연동:", e);
        return { maxHp: 100, phyAtk: 10, phyDef: 5, magAtk: 10, magDef: 5, actualSpeed: 10, actualDodge: 5, totalPower: 50, bStr: 5, bAgi: 5, bVit: 5, bInt: 5, bSpd: 5 };
    }
}

// ----------------------------------------------------
// ⚙️ [초상화 고유 명칭 매핑 장부]
// ----------------------------------------------------
function getPortraitName(portraitId) {
    const names = {
        1: "붉은 사자 전사",
        2: "비전 대마법사",
        3: "바람의 저격수",
        4: "그림자 침입자",
        5: "태양 빛 성기사",
        6: "새벽의 치유사",
        7: "파괴의 폭주족",
        8: "불꽃 용 사냥꾼",
        9: "은빛 발키리",
        10: "숲의 야생 드루이드",
        11: "공허 차원소환사",
        12: "서리 기사단장",
        13: "신참 모험가 (남)",
        14: "신참 모험가 (여)"
    };
    return names[portraitId] || "신령 영웅";
}

// ----------------------------------------------------
// ⚙️ [초상화 파일명 매핑 장부]
// ----------------------------------------------------
function getPortraitFilename(portraitId) {
    const filenames = {
        1: "warrior",
        2: "archmage",
        3: "sniper",
        4: "assassin",
        5: "paladin",
        6: "priest",
        7: "berserker",
        8: "dragonslayer",
        9: "valkyrie",
        10: "druid",
        11: "summoner",
        12: "frostknight",
        13: "newbie1",
        14: "newbie2"
    };
    return filenames[portraitId] || "warrior";
}

// ----------------------------------------------------
// 🏰 [영지별 전용 배너 이미지 및 고품격 Fallback 렌더러]
// - 영지 풍경 이미지를 1순위로 로드하며, 부재 시 시각적으로 훌륭한 환경 테마 그라디언트로 대체 복원됩니다.
// ----------------------------------------------------
function getTerritoryBannerHTML(tId, tName) {
    const id = Number(tId);
    const filenames = {
        1: "The fertile plains",
        2: "The silent moonlit forest",
        3: "The scorching lava lands",
        4: "The frozen northwind fortress",
        5: "The abandoned ancient kingdom"
    };
    const filename = filenames[id] || "The fertile plains";

    // 지형의 환경적 특성을 반영한 미려한 그라디언트 리스트
    const fallbacks = {
        1: "linear-gradient(135deg, #11998e, #38ef7d)", // 풍요로운 평원 (생명력 있는 녹색)
        2: "linear-gradient(135deg, #0f2027, #203a43, #2c5364)", // 고요한 달빛 숲 (신비로운 야간 짙은 청색)
        3: "linear-gradient(135deg, #ed213a, #93291e)", // 작열하는 용암 지대 (이글거리는 붉은 용암)
        4: "linear-gradient(135deg, #2193b0, #6dd5ed)", // 얼어붙은 북풍의 요새 (새하얗고 매서운 빙결 하늘색)
        5: "linear-gradient(135deg, #2c3e50, #000000)" // 버려진 고대 왕국 (황폐화된 제국의 잿빛 철갑색)
    };
    const activeFallback = fallbacks[id] || fallbacks[1];

    return `
        <div style="position: relative; width: 100%; height: 95px; border-radius: 6px; overflow: hidden; margin-bottom: 8px; border: 1px solid #2d2d3d; display: flex; align-items: center; justify-content: center; background: ${activeFallback}; box-shadow: inset 0 0 15px rgba(0,0,0,0.6);">
            <!-- 📸 준비해 주신 고해상도 영지 PNG 일러스트 -->
            <img src="images/${filename}.png" 
                 style="width: 100%; height: 100%; object-fit: cover; display: block;" 
                 onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';" />
            
            <!-- 🎨 이미지 파일 유실/로딩 실패 시 부드럽게 대체 구동되는 백업 텍스트 배너 -->
            <div style="display: none; width: 100%; height: 100%; align-items: center; justify-content: center; flex-direction: column; text-shadow: 0 2px 4px rgba(0,0,0,0.85); font-weight: bold; color: #fff; letter-spacing: 1px; opacity: 0.8;">
                <span style="font-size: 1.6em; margin-bottom: 2px;">🏰</span>
                <span style="font-size: 0.8em; text-transform: uppercase;">Ancient Territory</span>
            </div>

            <!-- 하단부 검은 안개 그라디언트 필터 처리를 통한 텍스트 입체 가독성 증폭 -->
            <div style="position: absolute; bottom: 0; left: 0; right: 0; height: 35px; background: linear-gradient(to top, rgba(0,0,0,0.85), transparent); display: flex; align-items: flex-end; padding: 6px 10px; pointer-events: none;">
                <strong style="color: #ffd166; font-size: 1.05em; text-shadow: 0 1px 3px rgba(0,0,0,0.9); letter-spacing: 0.5px;">${tName}</strong>
            </div>
        </div>
    `;
}

// ----------------------------------------------------
// 🎨 [14가지 테마별 고성능 SVG 영웅 초상화 백업 드로잉 엔진]
// - 이미지 불러오기에 실패(Fallback)했을 때 실행되어 캐릭터 디자인을 직접 그려냅니다.
// ----------------------------------------------------
function getFallbackSVG(id, charId) {
    let characterDrawing = "";
    switch(id) {
        case 1: // 붉은 사자 전사
            characterDrawing = `
                <rect x="29" y="38" width="6" height="8" fill="#e09e75"/>
                <rect x="20" y="20" width="24" height="20" rx="3" fill="#ffd1b3"/>
                <rect x="20" y="21" width="24" height="3" fill="#e63946"/>
                <line x1="22" y1="26" x2="27" y2="28" stroke="#333" stroke-width="2" stroke-linecap="round"/>
                <line x1="42" y1="26" x2="37" y2="28" stroke="#333" stroke-width="2" stroke-linecap="round"/>
                <rect x="23" y="29" width="3" height="3" fill="#1d3557"/>
                <rect x="38" y="29" width="3" height="3" fill="#1d3557"/>
                <polygon points="32,29 30,34 32,34" fill="#e09e75"/>
                <line x1="28" y1="36" x2="36" y2="36" stroke="#b22222" stroke-width="1.5" stroke-linecap="round"/>
                <path d="M17 21 L12 11 L21 15 L32 8 L43 15 L52 11 L47 21 L44 18 L32 19 L20 18 Z" fill="#c1121f"/>
                <path d="M12 44 Q32 38 52 44 L46 54 L18 54 Z" fill="#457b9d"/>
                <circle cx="20" cy="46" r="1.5" fill="#f1faee"/>
                <circle cx="44" cy="46" r="1.5" fill="#f1faee"/>`;
            break;
        case 2: // 비전 대마법사
            characterDrawing = `
                <rect x="29" y="38" width="6" height="8" fill="#e2b49a"/>
                <rect x="20" y="20" width="24" height="20" rx="3" fill="#ffdfd0"/>
                <rect x="23" y="28" width="4" height="3" rx="1.5" fill="#00f2fe" filter="url(#pGlow_${id})"/>
                <rect x="37" y="28" width="4" height="3" rx="1.5" fill="#00f2fe" filter="url(#pGlow_${id})"/>
                <path d="M16 16 L48 16 L44 38 L20 38 Z" fill="#0c0c16" opacity="0.3"/>
                <path d="M20 34 C20 48 44 48 44 34 L32 46 Z" fill="#e9ecef"/>
                <path d="M28 34 L32 42 L36 34 Z" fill="#ced4da"/>
                <path d="M16 18 Q32 4 48 18 L44 46 L20 46 Z" fill="#5c3d91" stroke="#ffb703" stroke-width="1"/>`;
            break;
        case 3: // 바람의 저격수
            characterDrawing = `
                <rect x="29" y="38" width="6" height="8" fill="#e09e75"/>
                <rect x="21" y="21" width="22" height="19" rx="3" fill="#ffcca3"/>
                <path d="M21 21 Q30 25 36 21 Q41 28 43 24 Z" fill="#e9ecef"/>
                <rect x="23" y="28" width="4" height="3" fill="#a8dadc"/>
                <line x1="22" y1="26" x2="28" y2="28" stroke="#111" stroke-width="1.5"/>
                <polygon points="34,26 41,29 36,32" fill="#2d1c10"/>
                <line x1="30" y1="29" x2="43" y2="29" stroke="#1b120c" stroke-width="1.5"/>
                <path d="M27 36 Q32 39 37 36" stroke="#a30000" stroke-width="1.5" fill="none" stroke-linecap="round"/>
                <path d="M15 20 Q32 8 49 20 L44 48 L20 48 Z" fill="#2a9d8f"/>
                <path d="M18 45 L32 38 L46 45 L32 54 Z" fill="#1d3557"/>`;
            break;
        case 4: // 그림자 침입자
            characterDrawing = `
                <rect x="29" y="38" width="6" height="8" fill="#1f2d3d"/>
                <rect x="21" y="20" width="22" height="14" rx="2" fill="#e2b49a"/>
                <rect x="23" y="25" width="4" height="2" fill="#ec008c" filter="url(#pGlow_${id})"/>
                <rect x="37" y="25" width="4" height="2" fill="#ec008c" filter="url(#pGlow_${id})"/>
                <rect x="23" y="21" width="18" height="3" fill="#7f8c8d" rx="1"/>
                <circle cx="32" cy="22.5" r="0.7" fill="#fff"/>
                <path d="M20 31 L44 31 L41 40 L23 40 Z" fill="#141e30"/>
                <path d="M16 18 Q32 8 48 18 L44 46 L20 46 Z" fill="#111c24"/>
                <path d="M20 44 L32 38 L44 44 L32 50 Z" fill="#e63946" opacity="0.8"/>`;
            break;
        case 5: // 태양 빛 성기사
            characterDrawing = `
                <rect x="29" y="38" width="6" height="8" fill="#dfaa8a"/>
                <rect x="21" y="22" width="22" height="17" rx="3" fill="#ffe3d1"/>
                <path d="M21 22 L26 25 L32 22 L38 25 L43 22 Z" fill="#ffb703"/>
                <rect x="24" y="27" width="3" height="3" fill="#4facfe" filter="url(#pGlow_${id})"/>
                <rect x="37" y="27" width="3" height="3" fill="#4facfe" filter="url(#pGlow_${id})"/>
                <line x1="32" y1="28" x2="32" y2="31" stroke="#dfaa8a" stroke-width="1.5"/>
                <line x1="28" y1="34" x2="36" y2="34" stroke="#ff4e50" stroke-width="1.5"/>
                <path d="M15 15 L22 8 L32 12 L42 8 L49 15 L46 45 L18 45 Z" fill="#fb8500" stroke="#ffd166" stroke-width="1.5"/>
                <path d="M18 18 L46 18 L32 23 Z" fill="#ffb703"/>
                <path d="M12 43 L52 43 L45 54 L19 54 Z" fill="#fb8500" stroke="#ffd166" stroke-width="1"/>
                <circle cx="32" cy="48" r="3" fill="#ffd166"/>`;
            break;
        case 6: // 새벽의 치유사
            characterDrawing = `
                <rect x="29" y="38" width="6" height="8" fill="#ffe3d1"/>
                <rect x="22" y="21" width="20" height="18" rx="4" fill="#fff0e5"/>
                <path d="M21 21 C18 30 22 41 22 41 L25 41 C25 41 24 30 27 24 Z" fill="#ffb703"/>
                <path d="M43 21 C46 30 42 41 42 41 L39 41 C39 41 40 30 37 24 Z" fill="#ffb703"/>
                <path d="M22 21 L32 15 L42 21 L32 23 Z" fill="#ffb703"/>
                <path d="M23 28 Q26 31 28 28" stroke="#1a1a24" stroke-width="1.5" fill="none" stroke-linecap="round"/>
                <path d="M36 28 Q38 31 41 28" stroke="#1a1a24" stroke-width="1.5" fill="none" stroke-linecap="round"/>
                <path d="M29 34 Q32 37 35 34" stroke="#ff4e50" stroke-width="1.5" fill="none" stroke-linecap="round"/>
                <path d="M17 18 Q32 6 47 18 L42 46 L22 46 Z" fill="#ffffff" stroke="#70e000" stroke-width="1"/>
                <path d="M20 44 L32 38 L44 44 L32 51 Z" fill="#70e000"/>`;
            break;
        case 7: // 파괴의 폭주족
            characterDrawing = `
                <rect x="29" y="38" width="6" height="8" fill="#b07654"/>
                <rect x="20" y="20" width="24" height="20" rx="3" fill="#c68a64"/>
                <rect x="20" y="27" width="24" height="3" fill="#ba181b" opacity="0.9"/>
                <rect x="23" y="25" width="4" height="4" fill="#ffffff"/>
                <circle cx="25" cy="27" r="1" fill="#000"/>
                <rect x="37" y="25" width="4" height="4" fill="#ffffff"/>
                <circle cx="39" cy="27" r="1" fill="#000"/>
                <rect x="27" y="33" width="10" height="5" rx="2" fill="#3a0404" stroke="#ff4e50" stroke-width="1"/>
                <polygon points="29,33 30,35 31,33" fill="#fff"/>
                <polygon points="33,33 34,35 35,33" fill="#fff"/>
                <path d="M16 22 L8 12 L19 16 L25 5 L32 14 L39 5 L45 16 L56 12 L48 22 L42 19 L32 22 L22 19 Z" fill="#fb8500"/>
                <path d="M13 44 Q32 39 51 44 L45 54 L19 54 Z" fill="#3f2314"/>
                <path d="M16 44 L19 38 L22 44 M42 44 L45 38 L48 44" stroke="#fff" stroke-width="2"/>`;
            break;
        case 8: // 불꽃 용 사냥꾼
            characterDrawing = `
                <rect x="29" y="38" width="6" height="8" fill="#e09e75"/>
                <rect x="21" y="22" width="22" height="18" rx="3" fill="#ffd1b3"/>
                <rect x="24" y="28" width="3" height="3" fill="#f9d423" filter="url(#pGlow_${id})"/>
                <rect x="37" y="28" width="3" height="3" fill="#f9d423" filter="url(#pGlow_${id})"/>
                <path d="M21 24 L29 27 L35 27 L43 24" stroke="#d90429" stroke-width="1.5" fill="none"/>
                <line x1="28" y1="35" x2="36" y2="35" stroke="#ef233c" stroke-width="1.5"/>
                <path d="M15 17 L21 8 Q32 4 43 8 L49 17 L44 42 L20 42 Z" fill="#370617" stroke="#dc2f02" stroke-width="1"/>
                <path d="M20 8 L16 1 L24 6 Z M44 8 L48 1 L40 6 Z" fill="#dc2f02"/>
                <path d="M13 43 L51 43 L45 54 L19 54 Z" fill="#d00000"/>
                <rect x="25" y="43" width="14" height="4" fill="#ffba08" opacity="0.8"/>`;
            break;
        case 9: // 은빛 발키리
            characterDrawing = `
                <rect x="29" y="38" width="6" height="8" fill="#ffdfd0"/>
                <rect x="22" y="20" width="20" height="19" rx="4" fill="#fff3ec"/>
                <path d="M18 16 L22 8 L32 11 L42 8 L46 16 L44 38 L20 38 Z" fill="#e9ecef" stroke="#adb5bd" stroke-width="1"/>
                <path d="M18 18 Q5 12 12 28 L19 21 Z" fill="#ffffff" stroke="#adb5bd" stroke-width="1"/>
                <path d="M46 18 Q59 12 52 28 L45 21 Z" fill="#ffffff" stroke="#adb5bd" stroke-width="1"/>
                <path d="M20 30 Q16 38 18 46 L21 46 Q19 38 22 30 Z" fill="#ffd166"/>
                <path d="M44 30 Q48 38 46 46 L43 46 Q45 38 42 30 Z" fill="#ffd166"/>
                <rect x="25" y="26" width="3" height="3" fill="#4facfe"/>
                <rect x="36" y="26" width="3" height="3" fill="#4facfe"/>
                <line x1="29" y1="33" x2="35" y2="33" stroke="#e07a5f" stroke-width="1.5" stroke-linecap="round"/>
                <path d="M14 43 L50 43 L44 54 L20 54 Z" fill="#ced4da" stroke="#ffffff" stroke-width="1"/>
                <circle cx="32" cy="48" r="2.5" fill="#00f2fe" filter="url(#pGlow_${id})"/>`;
            break;
        case 10: // 숲의 야생 드루이드
            characterDrawing = `
                <rect x="29" y="38" width="6" height="8" fill="#e2b49a"/>
                <rect x="21" y="20" width="22" height="19" rx="3" fill="#ffdfd0"/>
                <rect x="24" y="27" width="3" height="3" fill="#38ef7d" filter="url(#pGlow_${id})"/>
                <rect x="37" y="27" width="3" height="3" fill="#38ef7d" filter="url(#pGlow_${id})"/>
                <polygon points="32,21 30,24 34,24" fill="#11998e"/>
                <line x1="28" y1="33" x2="36" y2="33" stroke="#11998e" stroke-width="1.5" stroke-linecap="round"/>
                <path d="M17 21 L22 13 L32 17 L42 13 L47 21 L43 38 L21 38 Z" fill="#6f4e37"/>
                <path d="M22 14 L14 6 L18 5 L22 10 Z" fill="#a0522d"/>
                <path d="M42 14 L50 6 L46 5 L42 10 Z" fill="#a0522d"/>
                <path d="M14 43 L50 43 L44 54 L20 54 Z" fill="#11998e" stroke="#38ef7d" stroke-width="1"/>
                <path d="M26 43 L32 54 L38 43 Z" fill="#ffd166" opacity="0.8"/>`;
            break;
        case 11: // 공허 차원소환사
            characterDrawing = `
                <rect x="29" y="38" width="6" height="8" fill="#ffdfd0"/>
                <rect x="22" y="21" width="20" height="18" rx="4" fill="#fff5f5"/>
                <path d="M21 21 C18 28 20 38 20 38 L24 38 C24 38 22 28 25 24 Z" fill="#ec008c"/>
                <path d="M43 21 C45 28 41 38 41 38 L37 38 C37 38 39 28 35 24 Z" fill="#ec008c"/>
                <path d="M22 21 L32 14 L42 21 C36 21 30 26 21 21 Z" fill="#ec008c"/>
                <path d="M21 21 Q27 34 29 36 Z" fill="#fc6767"/>
                <rect x="24" y="27" width="3" height="3" fill="#fc6767" filter="url(#pGlow_${id})"/>
                <rect x="35" y="27" width="3" height="3" fill="#fc6767" filter="url(#pGlow_${id})"/>
                <circle cx="37" cy="32" r="1.5" fill="#ffd166"/>
                <line x1="28" y1="34" x2="34" y2="34" stroke="#ec008c" stroke-width="1" stroke-linecap="round"/>
                <path d="M14 43 L50 43 L44 54 L20 54 Z" fill="#5c0032" stroke="#fc6767" stroke-width="1"/>
                <path d="M30 43 L32 49 L34 43 Z" fill="#ffd166"/>`;
            break;
        case 12: // 서리 기사단장
            characterDrawing = `
                <rect x="29" y="38" width="6" height="8" fill="#e0f7fa"/>
                <rect x="21" y="20" width="22" height="19" rx="3" fill="#e0f7fa"/>
                <rect x="24" y="26" width="3" height="3" fill="#00f2fe" filter="url(#pGlow_${id})"/>
                <rect x="37" y="26" width="3" height="3" fill="#00f2fe" filter="url(#pGlow_${id})"/>
                <line x1="32" y1="27" x2="32" y2="30" stroke="#80deea" stroke-width="1.5"/>
                <line x1="28" y1="33" x2="36" y2="33" stroke="#0077b6" stroke-width="1.5" stroke-linecap="round"/>
                <path d="M17 21 L11 13 L20 16 L32 9 L44 16 L53 13 L47 21 L43 38 L21 38 Z" fill="#90e0ef"/>
                <polygon points="26,10 32,4 38,10" fill="#0077b6" stroke="#00f2fe" stroke-width="1"/>
                <path d="M13 43 L51 43 L44 54 L20 54 Z" fill="#03045e" stroke="#00b4db" stroke-width="1"/>
                <line x1="25" y1="48" x2="39" y2="48" stroke="#00f2fe" stroke-width="2"/>`;
            break;
        case 13: // 신참 모험가 (남)
            characterDrawing = `
                <rect x="29" y="38" width="6" height="8" fill="#e09e75"/>
                <rect x="21" y="21" width="22" height="19" rx="3" fill="#ffd1b3"/>
                <path d="M19 22 L24 16 L32 18 L40 16 L45 22 L40 24 L32 23 L24 24 Z" fill="#6f4e37"/>
                <rect x="24" y="28" width="3" height="3" fill="#2a9d8f"/>
                <rect x="37" y="28" width="3" height="3" fill="#2a9d8f"/>
                <path d="M28 34 Q32 37 36 34" stroke="#ff4e50" stroke-width="1.5" fill="none" stroke-linecap="round"/>
                <path d="M15 44 L49 44 L44 54 L20 54 Z" fill="#a8dadc"/>`;
            break;
        case 14: // 신참 모험가 (여)
            characterDrawing = `
                <rect x="29" y="38" width="6" height="8" fill="#ffe3d1"/>
                <rect x="22" y="21" width="20" height="18" rx="4" fill="#fff0e5"/>
                <path d="M21 21 C18 28 17 38 17 38 L21 38 C21 38 20 28 23 23 Z" fill="#fca311"/>
                <path d="M43 21 C46 28 47 38 47 38 L43 38 C43 38 44 28 41 23 Z" fill="#fca311"/>
                <path d="M22 21 L32 16 L42 21 L32 23 Z" fill="#fca311"/>
                <rect x="25" y="27" width="3" height="3" fill="#70e000"/>
                <rect x="36" y="27" width="3" height="3" fill="#70e000"/>
                <path d="M29 33 Q32 36 35 33" stroke="#e63946" stroke-width="1.5" fill="none" stroke-linecap="round"/>
                <path d="M15 44 L49 44 L44 54 L20 54 Z" fill="#ef476f"/>`;
            break;
    }

    const gradients = {
        1: ['#e63946', '#f15a24'], 2: ['#833ab4', '#243b55'], 3: ['#00b4db', '#0083b0'],
        4: ['#141e30', '#243b55'], 5: ['#ffb703', '#fb8500'], 6: ['#70e000', '#38b000'],
        7: ['#ba181b', '#660708'], 8: ['#ff4e50', '#f9d423'], 9: ['#4facfe', '#00f2fe'],
        10: ['#11998e', '#38ef7d'], 11: ['#ec008c', '#fc6767'], 12: ['#185a9d', '#43cea2'],
        13: ['#bdc3c7', '#2c3e50'], 14: ['#ffd166', '#ef476f']
    };
    const activeGrad = gradients[id] || gradients[1];

    return `
        <svg viewBox="0 0 64 64" width="100%" height="100%" style="display: block;">
            <defs>
                <linearGradient id="pGrad_${id}_${charId}" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="${activeGrad[0]}"/>
                    <stop offset="100%" stop-color="${activeGrad[1]}"/>
                </linearGradient>
                <filter id="pGlow_${id}">
                    <feGaussianBlur stdDeviation="1.2" result="coloredBlur"/>
                    <feMerge>
                        <feMergeNode in="coloredBlur"/>
                        <feMergeNode in="SourceGraphic"/>
                    </feMerge>
                </filter>
            </defs>
            <circle cx="32" cy="32" r="30" fill="#0c0c14" stroke="url(#pGrad_${id}_${charId})" stroke-width="2.5"/>
            <circle cx="32" cy="32" r="26" fill="url(#pGrad_${id}_${charId})" opacity="0.22"/>
            ${characterDrawing}
            <circle cx="32" cy="32" r="28" fill="none" stroke="#ffffff" stroke-width="0.5" opacity="0.25"/>
        </svg>
    `;
}

// ----------------------------------------------------
// 🎨 [14가지 테마별 고성능 SVG 영웅 초상화 드로잉 엔진]
// - 외부 파일 유실 리스크가 없도록 순수 벡터 및 색조 그라디언트로 구성된 초상화 앰블럼을 인라인 반환합니다.
// - 클래식 RPG 느낌의 헤어스타일, 정교한 눈코입, 직업별 의상/갑옷을 섬세하게 담은 '인간 캐릭터 얼굴 아바타'입니다.
// ----------------------------------------------------
function getHeroPortraitSVG(portraitId, charId) {
    let id = parseInt(portraitId);
    if (isNaN(id) || id < 1 || id > 14) {
        const numericCharId = parseInt(charId);
        id = isNaN(numericCharId) ? 1 : (Math.abs(numericCharId) % 14) + 1;
    }
    
    // 직업별 테마 배경 그라디언트 설정
    const gradients = {
        1: ['#e63946', '#f15a24'], // 전사 (강렬한 불꽃)
        2: ['#833ab4', '#243b55'], // 법사 (비전 공허)
        3: ['#00b4db', '#0083b0'], // 궁수 (바람 하늘)
        4: ['#141e30', '#243b55'], // 도적 (그림자 심연)
        5: ['#ffb703', '#fb8500'], // 성기사 (태양 영광)
        6: ['#70e000', '#38b000'], // 사제 (새벽 생명)
        7: ['#ba181b', '#660708'], // 버서커 (폭주 핏빛)
        8: ['#ff4e50', '#f9d423'], // 용사수 (용화염 포효)
        9: ['#4facfe', '#00f2fe'], // 발키리 (빛나는 천상)
        10: ['#11998e', '#38ef7d'], // 드루이드 (울창한 대지)
        11: ['#ec008c', '#fc6767'], // 소환사 (황홀한 별빛)
        12: ['#185a9d', '#43cea2'],  // 서리기사 (매서운 빙결)
        13: ['#bdc3c7', '#2c3e50'],  // 신참 모험가 남
        14: ['#ffd166', '#ef476f']   // 신참 모험가 여
    };

    const activeGrad = gradients[id] || gradients[1];
    const filename = getPortraitFilename(id);

    // [하이브리드 아바타 통합 조립 HTML 반환]
    // - 1차적으로 public/images/ 폴더에서 이미지를 탐색하고, 로딩에 실패할 시 onerror 이벤트가 감지되어 백업 벡터 일러스트레이션으로 자동 부드럽게 복구 전환됩니다.
    return `
        <div style="position: relative; width: 76px; height: 76px; border-radius: 50%; padding: 2.5px; background: linear-gradient(135deg, ${activeGrad[0]}, ${activeGrad[1]}); box-shadow: 0 4px 10px rgba(0,0,0,0.55); cursor: pointer; display: flex; align-items: center; justify-content: center;" title="${getPortraitName(id)}">
            <div style="width: 100%; height: 100%; border-radius: 50%; background: #0c0c14; overflow: hidden; display: flex; align-items: center; justify-content: center; position: relative;">
                <!-- 📸 고해상도 PNG 원본 일러스트 레이어 -->
                <img src="images/${filename}.png" 
                     style="width: 100%; height: 100%; object-fit: cover; border-radius: 50%; display: block;" 
                     onerror="this.style.display='none'; this.nextElementSibling.style.display='block';" />
                
                <!-- 🎨 로딩 실패 시 자동 백업용 명품 백터 그래픽 레이어 -->
                <div class="avatar-fallback-layer" style="display: none; width: 100%; height: 100%;">
                    ${getFallbackSVG(id, charId)}
                </div>
            </div>
        </div>
    `;
}

// ----------------------------------------------------
// ⚙️ [초상화 실시간 선택 및 서버 자동 동기화 기능]
// ----------------------------------------------------
function togglePortraitSelector(charId) {
    if (openPortraitSelectCharId === charId) {
        openPortraitSelectCharId = null;
    } else {
        openPortraitSelectCharId = charId;
    }
    updateUI();
}

async function selectHeroPortrait(charId, portraitId) {
    try {
        const char = characters.find(c => Number(c.id) === Number(charId));
        if (char) {
            char.portraitId = Number(portraitId);
            openPortraitSelectCharId = null; // 변경 완료 시 창 닫기
            updateUI();
            
            // 세션 상태 변경 및 서버 DB로 비동기 고속 영구 자동 세이브
            if (typeof saveDataToServer === 'function') {
                await saveDataToServer();
            }
        }
    } catch (e) {
        console.error("초상화 변경 및 서버 세이브 중 예외 격리 완료:", e);
    }
}

// ----------------------------------------------------
// 🏆 [전 대륙 최강 영웅 TOP 10 상세 정보창 팝업 엔진]
// - 영웅 클릭 시, 모달 뷰포트를 화면 중앙에 동적으로 생성하고, 장비/스탯/스킬 전체를 실시간 조립하여 출력합니다.
// ----------------------------------------------------
function viewRankedHeroDetail(idx) {
    try {
        if (!window.currentHeroRankList || !window.currentHeroRankList[idx]) return;
        let hero = window.currentHeroRankList[idx];
        
        // 🔮 [스펙 무결성 패치]: 서버에서 랭킹을 가져올 때 풀 스냅샷 데이터(전체 능력치, 장착 장비, 스킬)를 동봉하므로 window.currentHeroRankList[idx]를 통해 완벽 보정합니다.
        // 추가로 worldData에 있는 최신 유저 세션이 있다면 역추적하여 수치를 한 번 더 검증(실시간성 100% 보장)합니다.
        if (typeof worldData !== 'undefined' && Array.isArray(worldData)) {
            for (const u of worldData) {
                if (u && u.characters && Array.isArray(u.characters)) {
                    const found = u.characters.find(c => c && Number(c.id) === Number(hero.id));
                    if (found) {
                        hero = { ...found, owner: u.nickname };
                        break;
                    }
                }
            }
        }
        
        // 실제 장비를 포함한 최종 능력치 연산 가동
        const d = calcDerivedStats(hero);
        
        // 장착 스킬 무공 명칭 매핑
        const passiveName = getSkillNameById(hero.equippedSkills?.passive) || '장착 없음';
        const active1Name = getSkillNameById(hero.equippedSkills?.active1) || '장착 없음';
        const active2Name = getSkillNameById(hero.equippedSkills?.active2) || '장착 없음';
        const ultimateName = getSkillNameById(hero.equippedSkills?.ultimate) || '장착 없음';

        // 모달 전용 엘리먼트 수립 및 렌더 가동
        let modal = document.getElementById('heroRankDetailModal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'heroRankDetailModal';
            modal.style.position = 'fixed';
            modal.style.top = '0';
            modal.style.left = '0';
            modal.style.width = '100vw';
            modal.style.height = '100vh';
            modal.style.backgroundColor = 'rgba(0, 0, 0, 0.85)';
            modal.style.display = 'flex';
            modal.style.alignItems = 'center';
            modal.style.justifyContent = 'center';
            modal.style.zIndex = '10000';
            document.body.appendChild(modal);
        }

        // 반응형 전사 아바타 및 스탯 보정 모달 템플릿 주입 (등급 표기를 "레벨: Lv.XX"로 명확히 정정)
        modal.style.display = 'flex';
        modal.innerHTML = `
            <div style="background: #161622; border: 2px solid #fca311; box-shadow: 0 0 25px rgba(252, 163, 17, 0.4); border-radius: 12px; width: 450px; max-width: 90%; padding: 20px; color: #ddd; font-family: sans-serif; position: relative; animation: modalFadeIn 0.2s ease;">
                
                <!-- 닫기 트리거 버튼 -->
                <span onclick="closeRankHeroDetail()" style="position: absolute; top: 12px; right: 16px; cursor: pointer; color: #ff4d4d; font-size: 1.5em; font-weight: bold; transition: color 0.2s;" onmouseover="this.style.color='#ff1a1a'" onmouseout="this.style.color='#ff4d4d'">✕</span>
                
                <h3 style="color: #ffd166; border-bottom: 2px solid #252538; padding-bottom: 8px; margin-top: 0; margin-bottom: 15px; font-size: 1.22em; display: flex; align-items: center; gap: 6px;">
                    🏆 전 대륙 최강 영웅 상세 정보
                </h3>
                
                <!-- 1층: 영웅 식별구역 (초상화 및 신원) -->
                <div style="display: flex; gap: 15px; align-items: center; background: #0c0c14; padding: 12px; border-radius: 8px; border: 1px solid #252535; margin-bottom: 12px;">
                    <div style="flex-shrink: 0;">
                        ${getHeroPortraitSVG(hero.portraitId, hero.id)}
                    </div>
                    <div style="flex-grow: 1; min-width: 0;">
                        <div style="color: #ffd166; font-size: 1.2em; font-weight: bold; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                            ${hero.name || '미명의 전사'}
                        </div>
                        <div style="font-size: 0.9em; color: #a8a8b3; margin-top: 3px;">
                            영주: <span style="color: #ffffff; font-weight: bold;">${hero.owner || '알 수 없음'}</span>
                        </div>
                        <div style="font-size: 0.85em; color: #55ff55; margin-top: 2px; font-weight: bold;">
                            레벨: Lv.${hero.level || 1}
                        </div>
                    </div>
                </div>
                
                <!-- 2층: 종합 전투력 및 생명 수치 -->
                <div style="background: #0c0c14; padding: 10px; border-radius: 6px; border: 1px solid #1f1f2e; margin-bottom: 12px;">
                    <div style="display: flex; justify-content: space-between; font-weight: bold; font-size: 0.95em; color: #ff6b6b; margin-bottom: 5px;">
                        <span>❤️ 최대 체력 (HP):</span>
                        <span>${d.maxHp.toLocaleString()}</span>
                    </div>
                    <div style="display: flex; justify-content: space-between; font-weight: bold; font-size: 1.1em; color: #fca311;">
                        <span>⚔️ 종합 전투력:</span>
                        <span>${d.totalPower.toLocaleString()}</span>
                    </div>
                </div>
                
                <!-- 3층: 상세 스탯 구조 -->
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; background: #0a0a0f; padding: 10px; border-radius: 8px; border: 1px solid #1c1c28; margin-bottom: 12px; font-size: 0.88em;">
                    <div>💪 힘: <b style="color: #ff4d4d;">${hero.str || 5}</b> ${hero.bonusStr > 0 ? `<span style="color:#ff4d4d; font-size:0.85em;">(+${hero.bonusStr})</span>` : ''} <small style="color: #888;">(물공:${d.phyAtk})</small></div>
                    <div>🎯 민첩: <b style="color: #ffd166;">${hero.agi || 5}</b> ${hero.bonusAgi > 0 ? `<span style="color:#ffd166; font-size:0.85em;">(+${hero.bonusAgi})</span>` : ''} <small style="color: #888;">(회피:${d.actualDodge})</small></div>
                    <div>🩺 체력: <b style="color: #4da6ff;">${hero.vit || 5}</b> ${hero.bonusVit > 0 ? `<span style="color:#4da6ff; font-size:0.85em;">(+${hero.bonusVit})</span>` : ''} <small style="color: #888;">(물방:${d.phyDef})</small></div>
                    <div>🧠 지능: <b style="color: #ff708d;">${hero.int || 5}</b> ${hero.bonusInt > 0 ? `<span style="color:#ff708d; font-size:0.85em;">(+${hero.bonusInt})</span>` : ''} <small style="color: #888;">(마공:${d.magAtk})</small></div>
                    <div style="grid-column: span 2;">👟 속도: <b style="color: #55ff55;">${hero.spd || 5}</b> ${hero.bonusSpd > 0 ? `<span style="color:#55ff55; font-size:0.85em;">(+${hero.bonusSpd})</span>` : ''} <small style="color: #888;">(실제속도:${d.actualSpeed})</small></div>
                </div>
                
                <!-- 4층: 무장 병기 슬롯 정보 -->
                <div style="font-size: 0.85em; background: #0c0c12; padding: 10px; border-radius: 6px; border: 1px solid #1f1f2e; margin-bottom: 12px;">
                    <div style="color: #ffd166; font-weight: bold; border-bottom: 1px dashed #2d2d3d; padding-bottom: 4px; margin-bottom: 6px;">🛡️ 장착 중인 무구 장비</div>
                    <div style="margin-bottom: 3px;">⚔️ 무기: <span style="color: #fff; font-weight: bold;">${hero.equippedWeapon || '없음'}</span> <span style="color: #ffd166;">${getItemStatsText(hero.equippedWeapon)}</span></div>
                    <div style="margin-bottom: 3px;">🛡️ 방어구: <span style="color: #fff; font-weight: bold;">${hero.equippedArmor || '없음'}</span> <span style="color: #ffd166;">${getItemStatsText(hero.equippedArmor)}</span></div>
                    <div>💍 장신구: <span style="color: #fff; font-weight: bold;">${hero.equippedAccessory || '없음'}</span> <span style="color: #ffd166;">${getItemStatsText(hero.equippedAccessory)}</span></div>
                </div>
                
                <!-- 5층: 장착 스킬 현황 -->
                <div style="font-size: 0.85em; background: #0c0c12; padding: 10px; border-radius: 6px; border: 1px solid #1f1f2e;">
                    <div style="color: #a8a8b3; font-weight: bold; border-bottom: 1px dashed #2d2d3d; padding-bottom: 4px; margin-bottom: 6px;">🔮 장착 중인 스킬</div>
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px;">
                        <div><b>패시브:</b> <span style="color: #4da6ff;">${passiveName}</span></div>
                        <div><b>액티브1:</b> <span style="color: #55ff55;">${active1Name}</span></div>
                        <div><b>액티브2:</b> <span style="color: #ffd166;">${active2Name}</span></div>
                        <div><b>궁극기:</b> <span style="color: #ff708d; font-weight: bold;">${ultimateName}</span></div>
                    </div>
                </div>
                
            </div>
        `;
    } catch (e) {
        console.error("🏆 랭킹 영웅 상세조회창 빌드 실패:", e);
    }
}

// 모달창 닫기 처리기
function closeRankHeroDetail() {
    const modal = document.getElementById('heroRankDetailModal');
    if (modal) modal.style.display = 'none';
}

// 전역 범위 바인딩 등록
window.viewRankedHeroDetail = viewRankedHeroDetail;
window.closeRankHeroDetail = closeRankHeroDetail;


// ----------------------------------------------------
// 🛒 [상점 상품 옵션 렌더러]
// ----------------------------------------------------
function buildShopItemOptions() {
    try {
        if (typeof shopData === 'undefined') return;
        
        let wHtml = ""; 
        (shopData.weapon || []).forEach(i => { 
            const statsStr = getStatsDisplayString(i.stats);
            wHtml += `<option value="${i.id}">${i.name}${statsStr} - ${i.price.toLocaleString()}G</option>`; 
        }); 
        const selectW = document.getElementById('shop_item_weapon');
        if (selectW) selectW.innerHTML = wHtml;

        let aHtml = ""; 
        (shopData.armor || []).forEach(i => { 
            const statsStr = getStatsDisplayString(i.stats);
            aHtml += `<option value="${i.id}">${i.name}${statsStr} - ${i.price.toLocaleString()}G</option>`; 
        }); 
        const selectA = document.getElementById('shop_item_armor');
        if (selectA) selectA.innerHTML = aHtml;

        let acHtml = ""; 
        (shopData.accessory || []).forEach(i => { 
            const statsStr = getStatsDisplayString(i.stats);
            acHtml += `<option value="${i.id}">${i.name}${statsStr} - ${i.price.toLocaleString()}G</option>`; 
        }); 
        const selectAC = document.getElementById('shop_item_accessory');
        if (selectAC) selectAC.innerHTML = acHtml;
    } catch (e) {
        console.error("상점 아이템 목록 조립 중 에러 방어 완료:", e);
    }
}

// ----------------------------------------------------
// 🐉 [개인 모험 던전 카드 초기 렌더러]
// ----------------------------------------------------
function buildDungeonCardsFirst() {
    try {
        const dungeonList = document.getElementById('dungeonList'); 
        if (!dungeonList || typeof dungeonsData === 'undefined') return;
        
        dungeonList.innerHTML = '';
        dungeonsData.forEach(d => {
            let m = d.monster; 
            let monHp = m.vit * 20 + m.level * 10; 
            let monActualSpd = Math.floor(10 + Math.sqrt(m.spd * 2));
            let pAtk = m.str * 2; 
            let mAtk = m.int * 2;
            let pDef = m.vit * 1;
            let mDef = m.int * 1;
            
            const rareStatsStr = getStatsDisplayString(d.rareItem ? d.rareItem.stats : null);
            const rareName = d.rareItem ? d.rareItem.name : "미지의 유물";
            
            dungeonList.innerHTML += `
                <div style="background:#161622; padding:10px; border-radius:4px; border:1px solid #252535; margin-bottom: 6px;">
                    <span style="font-weight:bold; color:#ffffd1; font-size:1.02em;">${d.name}</span><br>
                    <div style="background:#0c0c12; padding:5px; border-radius:3px; color:#ccc; margin-top:4px; font-size:0.85em; line-height:1.4; display:grid; grid-template-columns:1fr 1fr; gap:3px;">
                        <div style="grid-column: span 2;">👿 보스: <span style="color:#ff6b6b; font-weight:bold;">${m.name} (Lv.${m.level})</span></div>
                        <div style="grid-column: span 2;">❤️ 체력(HP): <b>${monHp.toLocaleString()}</b></div>
                        <div>💪 힘: ${m.str} <small style="color:#aaa;">(물공:${pAtk.toLocaleString()})</small></div>
                        <div>🎯 민첩: ${m.agi}</div>
                        <div>🩺 체력: ${m.vit} <small style="color:#aaa;">(물방:${pDef.toLocaleString()})</small></div>
                        <div>🧠 지능: ${m.int} <small style="color:#aaa;">(마공:${mAtk.toLocaleString()} / 마방:${mDef.toLocaleString()})</small></div>
                        <div>👟 속도: ${m.spd}</div>
                        <div>👟 실제속도: ${monActualSpd}</div>
                        <div style="grid-column: span 2;">🎁 <span style="color:#ffb703; font-weight:bold;">레어드랍(0.01%):</span> <span style="color:#55ff55; font-weight:bold;">${rareName}${rareStatsStr}</span></div>
                    </div>
                    <div style="margin-top:6px; padding:5px 8px; background:#1b1b22; border-radius:3px; font-size:0.83em; display:flex; justify-content:space-between; color:#a8a8b3; border: 1px solid #2d2d38;">
                        <span>⚡ 스태미너: <b style="color:#55ff55;">${d.costStamina}</b></span>
                        <span>💰 골드: <b style="color:#ffd166;">${d.rewardGold.toLocaleString()}G</b></span>
                        <span>✨ 경험치: <b style="color:#4da6ff;">${d.rewardExp.toLocaleString()}</b></span>
                    </div>
                    <div style="margin-top:6px; background:#0c0c12; padding:6px; border-radius:3px; border:1px solid #222;">
                        <div style="font-size:0.8em; color:#aaa; margin-bottom:4px; font-weight:bold;">⚔️ 참전 파티원 선택 (중복 체크 시 동시 참전):</div>
                        <div id="dungeon_chars_container_${d.id}" style="display:flex; flex-direction:column; gap:4px;"></div>
                        <button class="btn" onclick="exploreDungeon('${d.id}')" style="width:100%; margin-top:6px; padding:4px; font-size:0.85em; font-weight:bold;">⚔️ 소대 토벌 개시</button>
                    </div>
                </div>`;
        });
    } catch (e) {
        console.error("던전 카드 초기 조립 중 에러 방어 완료:", e);
    }
}

// ----------------------------------------------------
// 💻 [종합 유저 인터페이스 갱신 코어]
// ----------------------------------------------------
function updateUI(rankList, heroRankList) {
    // 샌드박스화 및 전역 데이터 존재 안전 가드 수립
    const safeCharacters = Array.isArray(characters) ? characters : [];
    const safeInventory = Array.isArray(inventory) ? inventory : [];
    const safeWorldData = Array.isArray(worldData) ? worldData : [];

    // [전역 CSS 주입 및 스타일 안전 확보]
    try {
        if (!document.getElementById('rankingInteractionStyle')) {
            const style = document.createElement('style');
            style.id = 'rankingInteractionStyle';
            style.innerHTML = `
                @keyframes modalFadeIn {
                    from { transform: scale(0.95); opacity: 0; }
                    to { transform: scale(1); opacity: 1; }
                }
                .ranked-hero-row {
                    cursor: pointer;
                    transition: background-color 0.2s, transform 0.2s;
                }
                .ranked-hero-row:hover {
                    background-color: #2b2318 !important;
                    transform: translateX(4px);
                }
            `;
            document.head.appendChild(style);
        }
    } catch (e) {
        console.error("스타일 동적 인젝션 예외 격리:", e);
    }

    let checkedDungeonParties = {};
    try {
        if (typeof dungeonsData !== 'undefined') {
            dungeonsData.forEach(d => {
                checkedDungeonParties[d.id] = [];
                const checkboxes = document.querySelectorAll(`input[name="dungeon_party_${d.id}"]:checked`);
                checkboxes.forEach(cb => {
                    checkedDungeonParties[d.id].push(parseInt(cb.value));
                });
            });
        }
    } catch (e) {
        console.error("체크박스 버퍼 저장 실패 예외 격리 완료:", e);
    }

    savedDeployValues = {}; 
    try {
        if (typeof territoriesData !== 'undefined') {
            territoriesData.forEach(t => { 
                const selectElem = document.getElementById(`deploySelect${t.id}`); 
                if (selectElem) savedDeployValues[t.id] = selectElem.value; 
            });
        }
    } catch (e) {
        console.error("영지 선택 값 복원 임시 임포트 실패 예외 격리 완료:", e);
    }

    savedInvHeroSelects = {}; 
    try {
        safeInventory.forEach(item => { 
            const selectElem = document.getElementById(`target_hero_${item.id}`); 
            if (selectElem) savedInvHeroSelects[item.id] = selectElem.value; 
        });
    } catch (e) {
        console.error("창고 영웅 타겟 선택 버퍼 저장 실패 예외 격리 완료:", e);
    }

    const countDisplay = document.getElementById('charCount'); 
    if (countDisplay) countDisplay.innerText = safeCharacters.length;

    let aliveCharOptions = '<option value="">선택...</option>';
    let deployOptions = '<option value="">선택...</option>';
    
    try {
        safeCharacters.forEach(char => { 
            if (char && char.hp > 0) { 
                aliveCharOptions += `<option value="${char.id}">${char.name} (Lv.${char.level || 1})</option>`; 
                const isDeployed = char.deployedTo !== null && char.deployedTo !== undefined && String(char.deployedTo).trim() !== '';
                if (!isDeployed) { 
                    deployOptions += `<option value="${char.id}">${char.name} (전투력:${calcDerivedStats(char).totalPower.toLocaleString()})</option>`; 
                } 
            } 
        });
    } catch (e) {
        console.error("영웅 선택지 조립 중 예외 격리 완료:", e);
    }

    // [던전 파티 선택 패널 갱신]
    try {
        if (typeof dungeonsData !== 'undefined') {
            dungeonsData.forEach(d => {
                const container = document.getElementById(`dungeon_chars_container_${d.id}`);
                if (container) {
                    let html = "";
                    safeCharacters.forEach(char => {
                        if (!char) return;
                        const isDead = (Number(char.hp) || 0) <= 0;
                        const isDeployed = char.deployedTo !== null && char.deployedTo !== undefined && String(char.deployedTo).trim() !== '';
                        const statusText = isDeployed ? ` <span style="color:#4da6ff; font-size:0.92em;">[배치수호 중]</span>` : "";
                        
                        if (isDead) {
                            html += `
                                <label style="display:flex; align-items:center; gap:6px; color:#555; font-size:0.83em; cursor:not-allowed;">
                                    <input type="checkbox" disabled style="cursor:not-allowed;">
                                    <span>💀 ${char.name} (Lv.${char.level || 1}) - 사망 및 혼수 상태</span>
                                </label>
                            `;
                        } else {
                            const wasChecked = checkedDungeonParties[d.id] && checkedDungeonParties[d.id].includes(char.id) ? "checked" : "";
                            html += `
                                <label style="display:flex; align-items:center; gap:6px; color:#ddd; font-size:0.83em; cursor:pointer;">
                                    <input type="checkbox" name="dungeon_party_${d.id}" value="${char.id}" ${wasChecked} style="cursor:pointer;">
                                    <span style="color:#ffd166; font-weight:bold;">${char.name}</span> 
                                    <span style="color:#aaa;">(Lv.${char.level || 1} / HP:${char.hp} / ⚡:${char.stamina})${statusText}</span>
                                </label>
                            `;
                        }
                    });
                    if (safeCharacters.length === 0) {
                        html = `<div style="color:#666; font-size:0.8em; padding:4px;">소환된 군단 영웅이 없습니다.</div>`;
                    }
                    container.innerHTML = html;
                }
            });
        }
    } catch (e) {
        console.error("던전 참전 체크박스 갱신 실패 격리 완료:", e);
    }

    // [나의 영웅단 카드 그리기 핵심 연사 샌드박스]
    try {
        const charList = document.getElementById('characterList'); 
        if (charList) {
            charList.innerHTML = '';
            
            // 🛡️ [무결성 안내 패치]: 소환된 영웅이 전혀 없을 때 띄워줄 미려한 환영 안내 카드 탑재
            if (safeCharacters.length === 0) {
                charList.innerHTML = `
                    <div style="background:#161622; border:1px dashed #3d3d60; padding:24px; border-radius:8px; text-align:center; color:#8a8a9e; font-size:0.95em; box-shadow: 0 4px 10px rgba(0,0,0,0.25);">
                        <span style="font-size:2.5em; display:block; margin-bottom:10px; filter: drop-shadow(0 0 5px rgba(255,209,102,0.4));">🏰</span>
                        아직 대륙에 등록된 군단 영웅이 없습니다.<br>
                        <span style="color:#ffd166; font-weight:bold; font-size:1.02em;">[영웅 소환]</span> 버튼을 눌러 첫 번째 전설 영웅을 소환해 보세요!
                    </div>
                `;
            } else {
                safeCharacters.forEach(char => {
                    if (!char) return; // 미세 널 가드 작동
                    const charLvl = Number(char.level) || 1;
                    const isDead = (Number(char.hp) || 0) <= 0; 
                    const isDeployed = char.deployedTo !== null && char.deployedTo !== undefined && String(char.deployedTo).trim() !== '';
                    
                    let matchedTerritory = null;
                    if (isDeployed && typeof territoriesData !== 'undefined') {
                        matchedTerritory = territoriesData.find(t => Number(t.id) === Number(char.deployedTo));
                    }
                    const territoryName = matchedTerritory ? matchedTerritory.name : "대기 중";
                    const d = calcDerivedStats(char); 
                    const reqExp = getRequiredExp(charLvl);
                    const maxStamina = 100 + charLvl * 10; 

                    let statAllocationBlock = char.statPoints > 0 ? `
                        <div style="background:#1b1b2d; padding:8px; border-radius:6px; margin-top:6px; border:1px solid #3d3d60;">
                            <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px dashed #3d3d60; padding-bottom:5px; margin-bottom:5px;">
                                <span style="color:#ffd166; font-weight:bold; font-size:0.88em;">⭐ 미분배 포인트: <b>${char.statPoints} P</b></span>
                                <button class="btn" onclick="resetStats(${char.id})" style="padding:1px 5px; font-size:0.75em; background:#d9534f; color:#fff; border:none; border-radius:3px; margin:0;">🔄 초기화</button>
                            </div>
                            <div style="display:flex; flex-direction:column; gap:4px;">
                                ${['str', 'agi', 'vit', 'int', 'spd'].map(statType => {
                                    const statNameMap = { str: '💪 힘', agi: '🎯 민첩', vit: '🩺 체력', int: '🧠 지능', spd: '👟 속도' };
                                    const statColorMap = { str: '#ff4d4d', agi: '#ffd166', vit: '#4da6ff', int: '#ff708d', spd: '#55ff55' };
                                    return `
                                        <div style="display:flex; justify-content:space-between; align-items:center; background:#0c0c16; padding:3px 6px; border-radius:4px; border:1px solid #1f1f35;">
                                            <span style="font-weight:bold; font-size:0.82em; color:${statColorMap[statType]}; min-width:45px;">${statNameMap[statType]}</span>
                                            <div style="display:flex; gap:3px;">
                                                <button onclick="allocateStat(${char.id}, '${statType}', 1)" style="padding:2px 6px; font-size:0.75em; background:#2a2a44; border:1px solid #3d3d60; color:#fff; border-radius:3px; cursor:pointer;">+1</button>
                                                <button onclick="allocateStat(${char.id}, '${statType}', 10)" style="padding:2px 6px; font-size:0.75em; background:#d97706; border:1px solid #f59e0b; color:#fff; border-radius:3px; cursor:pointer;">+10</button>
                                                <button onclick="allocateStat(${char.id}, '${statType}', ${Number(char.statPoints) || 0})" style="padding:2px 6px; font-size:0.75em; background:#7c3aed; border:1px solid #8b5cf6; color:#fff; border-radius:3px; cursor:pointer; font-weight:bold;">ALL</button>
                                            </div>
                                        </div>
                                    `;
                                }).join('')}
                            </div>
                        </div>` : "";

                    const hpHealCost = charLvl * 50;
                    const staminaRestoreCost = charLvl * 50;
                    const reviveCost = charLvl * 100;

                    let actionButtons = isDead ? `<button class="btn btn-revive" onclick="reviveCharacter(${char.id})">소생 (${reviveCost.toLocaleString()}G)</button><button class="btn btn-danger" onclick="deleteCharacter(${char.id})">🗑️ 삭제</button>` 
                    : `<button class="btn btn-heal-hp" onclick="healCharacter(${char.id}, 'hp')" style="padding: 4px 8px; font-size: 0.85em;">❤️ 치료 (${hpHealCost.toLocaleString()}G)</button>
                       <button class="btn btn-heal-sp" onclick="healCharacter(${char.id}, 'stamina')" style="padding: 4px 8px; font-size: 0.85em;">⚡ 회복 (${staminaRestoreCost.toLocaleString()}G)</button>
                       <button class="btn" onclick="resetStats(${char.id})" style="padding: 4px 8px; font-size: 0.85em; background: #e53935; color: #fff;">🔄 능력치 초기화</button>
                       <button class="btn btn-danger" onclick="deleteCharacter(${char.id})" style="padding: 4px 8px; font-size: 0.85em;">🗑️ 삭제</button>`;

                    // [초상화 클릭 인터랙티브 트리거 패치]: 클릭하면 변경 팔레트가 열린다는 시각 표식 장치 추가
                    const portraitHTML = `
                        <div onclick="togglePortraitSelector(${char.id})" style="position:relative; display:inline-block; transition: transform 0.2s; cursor:pointer;" class="portrait-clickable-container" title="클릭하여 영웅 초상화 변경">
                            ${getHeroPortraitSVG(char.portraitId, char.id)}
                            <div style="position:absolute; bottom:-1px; right:-1px; background:#fca311; color:#000; border-radius:50%; width:18px; height:18px; display:flex; align-items:center; justify-content:center; font-size:0.75em; font-weight:bold; box-shadow:0 2px 4px rgba(0,0,0,0.5); border:1.5px solid #161622;">
                                🎨
                            </div>
                        </div>
                    `;

                    // [실시간 초상화 테마 팔레트 뷰 렌더러 - 14대 수집품 지원]
                    let portraitSelectorBlock = "";
                    if (openPortraitSelectCharId === char.id) {
                        let optionsHtml = "";
                        for (let pId = 1; pId <= 14; pId++) {
                            const currentPortId = Number(char.portraitId) || (char.id % 14 + 1);
                            const isSelected = currentPortId === pId;
                            optionsHtml += `
                                <div onclick="selectHeroPortrait(${char.id}, ${pId})" style="cursor:pointer; padding:5px; border-radius:6px; background:#0c0c14; border:2px solid ${isSelected ? '#fca311' : '#222232'}; transition: all 0.2s; display:flex; flex-direction:column; align-items:center; gap:2px;" class="portrait-option-node">
                                    <div style="transform: scale(0.72); margin: -8px 0;">
                                        ${getHeroPortraitSVG(pId, char.id)}
                                    </div>
                                    <span style="font-size:0.7em; color:${isSelected ? '#ffd166' : '#9a9aa8'}; font-weight:bold; text-align:center; white-space:nowrap; max-width:55px; overflow:hidden; text-overflow:ellipsis;">
                                        ${getPortraitName(pId)}
                                    </span>
                                </div>
                            `;
                        }
                        
                        portraitSelectorBlock = `
                            <div style="background:#0c0c16; padding:10px; border-radius:8px; border:1px solid #3d3d60; margin:10px 0; animation: fadeIn 0.25s ease;">
                                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; border-bottom:1px dashed #3d3d60; padding-bottom:4px;">
                                    <span style="color:#ffd166; font-weight:bold; font-size:0.85em;">🎨 새로운 군단 영웅 초상화 선택</span>
                                    <span onclick="togglePortraitSelector(${char.id})" style="cursor:pointer; color:#ff4d4d; font-size:0.83em; font-weight:bold;">닫기 ✕</span>
                                </div>
                                <div style="display:grid; grid-template-columns: repeat(4, 1fr); gap:8px; max-height: 200px; overflow-y: auto; padding-right:4px;">
                                    ${optionsHtml}
                                </div>
                            </div>
                        `;
                    }

                    charList.innerHTML += `
                        <div style="background:#161622; border:1px solid #252535; padding:12px; border-radius:8px; margin-bottom:12px; line-height:1.45; font-size:0.85em; box-shadow: 0 4px 10px rgba(0,0,0,0.3);">
                            <!-- 1층: 영웅 기본 헤더부 (초상화 좌측 배치, 유틸 정보 우측 배치) -->
                            <div style="display:flex; gap:12px; align-items:center; margin-bottom:8px; border-bottom:1px solid #252535; padding-bottom:8px;">
                                <div style="flex-shrink:0;">
                                    ${portraitHTML}
                                </div>
                                <div style="flex:1; min-width:0;">
                                    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:4px;">
                                        <span onclick="editCharName(${char.id})" style="cursor:pointer; color:#ffd166; font-weight:bold; font-size:1.15em; text-shadow: 0 0 5px rgba(255,209,102,0.2);" title="이름을 변경하려면 클릭하십시오.">
                                            [Lv.${charLvl}] ${char.name || '미명의 전사'} ✏️
                                        </span>
                                        <span class="${isDead?'char-status dead':'char-status'}" style="margin-left:auto;">
                                            ${isDead?'☠️ 사망':`배치: ${territoryName}`}
                                        </span>
                                    </div>
                                    <div style="font-size:0.82em; color:#8a8a9e; margin-top:2px;">
                                        경험치 성장률: ${(char.exp || 0).toLocaleString()} / ${reqExp.toLocaleString()} (${Math.floor((char.exp || 0)/reqExp*100)}%)
                                    </div>
                                    <div style="margin-top:4px;">
                                        <button class="btn" onclick="openSkillModal(${char.id})" style="padding:2px 8px; font-size:0.75em; background:#800080; color:#fff; border-radius:4px; box-shadow: 0 0 8px rgba(128,0,128,0.4);">
                                            🔮 스킬전당 (${char.skillPoints || 0}P)
                                        </button>
                                    </div>
                                </div>
                            </div>

                            <!-- 초상화 실시간 팝다운 제어기 장입 슬롯 -->
                            ${portraitSelectorBlock}

                            <!-- 2층: 장착 병기 무기고 상황 -->
                            <div style="font-size:0.83em; background:#0c0c12; padding:6px; margin:4px 0 8px 0; border-radius:4px; color:#ddd; line-height:1.5; border: 1px solid #1f1f2e;">
                                <div style="display:flex; justify-content:space-between; align-items:center;">
                                    <span>⚔️ 무기: <span style="font-weight:bold; color:#ffffff;">${char.equippedWeapon || '없음'}</span><span style="color:#ffd166; font-size:0.92em; font-weight:bold;">${getItemStatsText(char.equippedWeapon)}</span></span>
                                    ${char.equippedWeapon?`<button onclick="unequipItem(${char.id}, 'weapon')" style="padding:1px 4px;font-size:0.75em;background:#3f3f4e;color:#ff4d4d;border:1px solid #555;cursor:pointer;border-radius:3px;">❌ 탈착</button>`:''}
                                </div>
                                <div style="display:flex; justify-content:space-between; align-items:center; margin-top:3px;">
                                    <span>🛡️ 방어구: <span style="font-weight:bold; color:#ffffff;">${char.equippedArmor || '없음'}</span><span style="color:#ffd166; font-size:0.92em; font-weight:bold;">${getItemStatsText(char.equippedArmor)}</span></span>
                                    ${char.equippedArmor?`<button onclick="unequipItem(${char.id}, 'armor')" style="padding:1px 4px;font-size:0.75em;background:#3f3f4e;color:#ff4d4d;border:1px solid #555;cursor:pointer;border-radius:3px;">❌ 탈착</button>`:''}
                                </div>
                                <div style="display:flex; justify-content:space-between; align-items:center; margin-top:3px;">
                                    <span>💍 장신구: <span style="font-weight:bold; color:#ffffff;">${char.equippedAccessory || '없음'}</span><span style="color:#ffd166; font-size:0.92em; font-weight:bold;">${getItemStatsText(char.equippedAccessory)}</span></span>
                                    ${char.equippedAccessory?`<button onclick="unequipItem(${char.id}, 'accessory')" style="padding:1px 4px;font-size:0.75em;background:#3f3f4e;color:#ff4d4d;border:1px solid #555;cursor:pointer;border-radius:3px;">❌ 탈착</button>`:''}
                                </div>
                            </div>

                            <!-- 3층: 상세 능력치(스탯) 및 실시간 가치 산정 구역 -->
                            <div style="background:#0a0a0f; padding:8px; border-radius:6px; font-size:0.92em; color:#eee; margin-top:5px; display:grid; grid-template-columns:1fr 1fr; gap:4px; border: 1px solid #1c1c28;">
                                <div style="grid-column: span 2; border-bottom: 1px dashed #222; padding-bottom:4px; margin-bottom:2px; font-weight:bold; color:#ffffff; display:flex; justify-content:space-between;">
                                    <span>❤️ 체력(HP): <b style="color:#ff6b6b;">${(char.hp || 0).toLocaleString()} / ${d.maxHp.toLocaleString()}</b></span>
                                    <span>⚡ 기력: <b style="color:#55ff55;">${char.stamina || 0} / ${maxStamina}</b></span>
                                </div>
                                <div>💪 힘: <b>${char.str || 5}</b> ${char.bonusStr>0?`<span style="color:#ff4d4d;">(+${char.bonusStr})</span>`:''} <small style="color:#aaa;">(물공:${d.phyAtk.toLocaleString()})</small></div>
                                <div>🎯 민첩: <b>${char.agi || 5}</b> ${char.bonusAgi>0?`<span style="color:#ffd166;">(+${char.bonusAgi})</span>`:''} <small style="color:#aaa;">(회피:${d.actualDodge.toLocaleString()})</small></div>
                                <div>🩺 체력: <b>${char.vit || 5}</b> ${char.bonusVit>0?`<span style="color:#4da6ff;">(+${char.bonusVit})</span>`:''} <small style="color:#aaa;">(물방:${d.phyDef.toLocaleString()})</small></div>
                                <div>🧠 지능: <b>${char.int || 5}</b> ${char.bonusInt>0?`<span style="color:#ff708d;">(+${char.bonusInt})</span>`:''} <small style="color:#aaa;">(마공:${d.magAtk.toLocaleString()} / 마방:${d.magDef.toLocaleString()})</small></div>
                                <div style="grid-column: span 2;">👟 속도: <b>${char.spd || 5}</b> ${char.bonusSpd>0?`<span style="color:#55ff55;">(+${char.bonusSpd})</span>`:''} <small style="color:#aaa;">(실제속도:${d.actualSpeed})</small></div>
                            </div>

                            <!-- 4층: 실시간 대륙 전투력 -->
                            <div style="display:flex; justify-content:space-between; align-items:center; margin-top:8px; padding-top:4px; border-top:1px solid #222;">
                                <div style="color:#fca311; font-weight:bold; font-size:1.05em; display:flex; align-items:center; gap:4px;">
                                    ⚔️ 종합 전투력: <span style="font-size:1.15em; text-shadow:0 0 10px rgba(252,163,17,0.3);">${d.totalPower.toLocaleString()}</span>
                                </div>
                            </div>

                            ${statAllocationBlock}
                            <!-- 5층: 캐릭터 수동 액션 제어 패널 -->
                            <div style="margin-top:8px; display:flex; flex-wrap:wrap; gap:4px;">${actionButtons}</div>
                        </div>`;
                });
            }
        }
    } catch (e) {
        console.error("나의 영웅단 목록 그리기 에러 격리 완료:", e);
    }

    // [아이템 창고 보관함 상황 개편 샌드박스]
    try {
        const invContainer = document.getElementById('inventoryContainer');
        if (invContainer) {
            if (safeInventory.length === 0) { 
                invContainer.innerHTML = `<div style="color: #666; font-size: 0.9em; padding: 10px; width: 100%;">아이템칸이 비어 있습니다.</div>`; 
            } else {
                invContainer.innerHTML = '';
                safeInventory.forEach(item => {
                    if (!item) return;
                    const statsText = item.stats ? getStatsDisplayString(item.stats) : "";
                    invContainer.innerHTML += `
                        <div class="inv-card" style="background:#161622; padding:6px; border-radius:4px; border:1px solid #252535;">
                            <div style="font-weight: bold; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${item.name}${statsText}">
                                <span>${item.name}</span><br>
                                <span style="color:#ffd166; font-size:0.88em; font-weight:bold;">${statsText || '스탯 없음'}</span>
                            </div>
                            <div style="display:flex; gap:3px; margin-top:4px; align-items: center;">
                                <select id="target_hero_${item.id}" style="flex:1; font-size:0.8em; padding:2px; background:#0c0c12; color:#fff; border:1px solid #333; border-radius:3px;"></select>
                                <button class="btn" onclick="equipFromInventory('${item.id}')" style="padding:2px 6px; font-size:0.8em; background:#55ff55; color:#000; font-weight:bold; border-radius:3px;">장착</button>
                                <button class="btn btn-danger" onclick="sellEquipmentFromInventory('${item.id}')" style="padding:2px 6px; font-size:0.8em; font-weight:bold; border-radius:3px;">판매</button>
                            </div>
                        </div>`;
                });
                safeInventory.forEach(item => { 
                    if (!item) return;
                    const sSelect = document.getElementById(`target_hero_${item.id}`); 
                    if (sSelect) { 
                        sSelect.innerHTML = aliveCharOptions; 
                        if (savedInvHeroSelects[item.id] !== undefined) sSelect.value = savedInvHeroSelects[item.id]; 
                    } 
                });
            }
        }
    } catch (e) {
        console.error("아이템 보관함 렌더링 에러 격리 완료:", e);
    }

    // [공성 요새 지배 구조 갱신 패널 샌드박스 - 시네마틱 이미지 배너 탑재 개편]
    try {
        const tList = document.getElementById('territoryList'); 
        if (tList && typeof territoriesData !== 'undefined' && typeof npcTemplates !== 'undefined') {
            tList.innerHTML = '';
            territoriesData.forEach(t => {
                const ownerData = safeWorldData.find(u => u && u.occupiedTerritories && u.occupiedTerritories.includes(t.name));
                let defH = "", atkH = "";
                let dP = 0, aP = 0;

                const npc = npcTemplates[t.id];
                const npcHp = npc.vit * 20 + npc.level * 10;
                const npcPhyAtk = npc.str * 2;
                const npcPhyDef = npc.vit * 1;
                const npcMagAtk = npc.int * 2;
                const npcMagDef = npc.int * 1;
                const npcActualSpd = Math.floor(10 + Math.sqrt(npc.spd * 2));
                const npcActualDodge = Math.floor(npc.agi * 1.5);
                const npcPower = Math.floor(npcPhyAtk + npcPhyDef + npcMagAtk + npcMagDef + npcActualSpd + npcActualDodge + npcHp / 5);

                if (!ownerData) {
                    dP = npcPower;
                    defH = `
                        <div style="background:#0c0c12; padding:5px; border:1px solid #1f1f2e; border-radius:4px; margin-top:3px; font-size:0.83em; line-height:1.45;">
                            <span style="color:#ff6b6b; font-weight:bold;">👾 ${npc.name} (Lv.${npc.level})</span><br>
                            HP: ${npcHp.toLocaleString()} | 실제속도: ${npcActualSpd}<br>
                            물공:${npcPhyAtk.toLocaleString()} | 물방:${npcPhyDef.toLocaleString()}<br>
                            마공:${npcMagAtk.toLocaleString()} | 마방:${npcMagDef.toLocaleString()}
                        </div>
                    `;
                }

                safeWorldData.forEach(user => {
                    if (!user) return;
                    const userChars = Array.isArray(user.characters) ? user.characters : [];
                    const charsHere = userChars.filter(c => c && c.deployedTo && Number(c.deployedTo) === Number(t.id) && c.hp > 0);
                    if (charsHere.length > 0) {
                        const cStr = charsHere.map(c => {
                            let targetChar = c;
                            if (String(user.userId) === String(playerId)) {
                                const localChar = safeCharacters.find(lc => Number(lc.id) === Number(c.id));
                                if (localChar) targetChar = localChar;
                            }

                            const d = calcDerivedStats(targetChar);
                            if (ownerData && String(user.userId) === String(ownerData.userId)) { 
                                dP += d.totalPower; 
                            } else { 
                                aP += d.totalPower; 
                            }
                            return user.nickname === playerName 
                                ? `${c.name} <button onclick="undeployCharacter(${c.id})" style="background:#ff4d4d; color:#fff; border:none; cursor:pointer; padding:1px 4px; border-radius:2px; font-size:0.8em;">해제</button>` 
                                : c.name;
                        }).join(", ");

                        const row = `<div style="font-size:0.83em; margin:2px 0;"><b>${user.nickname}</b>: ${cStr}</div>`;
                        if (ownerData && String(user.userId) === String(ownerData.userId)) {
                            defH += row; 
                        } else {
                            atkH += row;
                        }
                    }
                });

                // [고도화 렌더링]: 영주 풍경 이미지 배너를 카드 최상단에 배치하여 카드 퀄리티 극대화
                tList.innerHTML += `
                    <div style="background:#161622; padding:10px; border-radius:8px; margin-bottom:10px; border:1px solid #252535; box-shadow: 0 4px 10px rgba(0,0,0,0.3); transition: transform 0.25s;">
                        <!-- 🏰 고품격 영지 배너 이미지 렌더러 주입 -->
                        ${getTerritoryBannerHTML(t.id, t.name)}
                        
                        <div style="display:flex; justify-content:space-between; align-items:center; margin-top: 4px;">
                            <span style="color:#a8a8b3; font-size:0.83em;">성주: <strong style="color: #fff;">${ownerData ? ownerData.nickname : 'NPC 수호 중'}</strong></span>
                            <span style="color:#ffd166; font-size:0.83em; font-weight:bold;">💰 수익: +${t.tax.toLocaleString()}G</span>
                        </div>
                        <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; margin-top:8px; border-top:1px dashed #2d2d3d; padding-top:8px;">
                            <div>🛡️ 수비 (전투력: ${dP.toLocaleString()})${defH}</div>
                            <div>⚔️ 공격 (전투력: ${aP.toLocaleString()})${atkH||'<div style="color:#444; font-size:0.8em;">공백</div>'}</div>
                        </div>
                        <div style="display:flex; gap:5px; margin-top:8px;">
                            <select id="deploySelect${t.id}" style="font-size:0.82em; flex:1; background:#0c0c12; color:#fff; border:1px solid #333; border-radius:3px;"></select>
                            <button class="btn" onclick="deployCharacter(${t.id})" style="font-size:0.8em; padding:2px 8px;">배치</button>
                        </div>
                    </div>`;
            });

            territoriesData.forEach(t => { 
                const tSelect = document.getElementById(`deploySelect${t.id}`); 
                if (tSelect) { 
                    tSelect.innerHTML = deployOptions; 
                    if (savedDeployValues[t.id] !== undefined) tSelect.value = savedDeployValues[t.id]; 
                } 
            });
        }
    } catch (e) {
        console.error("공성 영령 배치도 조립 중 에러 격리 완료:", e);
    }

    // [랭킹 및 골드 상태 통합 동기화 샌드박스]
    try {
        // 🛡️ [영주명 로딩 중 버그 전면 치료]: 랭킹 존재 유무와 아예 무관하게 영주명 디렉트 항시 출력 갱신
        const pNameDisp = document.getElementById('playerNameDisplay');
        if (pNameDisp) {
            if (playerName) {
                let rankText = "";
                if (rankList && Array.isArray(rankList)) {
                    const myRankIndex = rankList.findIndex(u => u && u.nickname === playerName);
                    const rankDisplayIndex = myRankIndex !== -1 ? myRankIndex + 1 : 1;
                    rankText = ` (서버 영주 서열: ${rankDisplayIndex}위)`;
                }
                pNameDisp.innerText = `${playerName}${rankText}`;
            } else {
                pNameDisp.innerText = "비로그인 상태";
            }
        }

        if (rankList && Array.isArray(rankList)) {
            const mainRankBody = document.getElementById('mainRankingBody'); 
            if (mainRankBody) {
                mainRankBody.innerHTML = "";
                rankList.slice(0, 10).forEach((r, idx) => { 
                    if (!r) return;
                    mainRankBody.innerHTML += `<tr style="${r.nickname === playerName ? 'color: #fca311; font-weight:bold;' : ''}"><td style="padding:4px;">${idx + 1}등</td><td style="padding:4px;">${r.nickname}</td><td style="padding:4px;">Lv.${(r.totalLevel || 0).toLocaleString()}</td></tr>`; 
                });
            }
        }
        
        // 🏆 [전 대륙 최강 영웅 TOP 10 실시간 렌더링 및 클릭 상호작용 바인딩]
        if (heroRankList && Array.isArray(heroRankList)) {
            window.currentHeroRankList = heroRankList; // 상세 조회를 위해 글로벌 메모리 공간에 적재
            const heroRankBody = document.getElementById('heroRankingBody'); 
            if (heroRankBody) {
                heroRankBody.innerHTML = "";
                heroRankList.slice(0, 10).forEach((h, idx) => { 
                    if (!h) return;
                    // 클릭 이벤트 및 마우스 피드백 클래스(class="ranked-hero-row") 바인딩
                    heroRankBody.innerHTML += `
                        <tr class="ranked-hero-row" style="${h.owner === playerName ? 'color: #ffd166; font-weight:bold;' : ''}" onclick="viewRankedHeroDetail(${idx})">
                            <td style="padding:4px;">${idx + 1}위</td>
                            <td><b>${h.name}</b> (${h.owner})</td>
                            <td style="padding:4px;"><span style="color:#fca311; font-weight:bold;">${(h.power || 0).toLocaleString()}</span><span style="color:#aaa; font-size:0.85em;">(레벨 ${h.level || 1})</span></td>
                        </tr>`; 
                });
            }
        }

        const shopGold = document.getElementById('shopGoldDisplay');
        if (shopGold) {
            shopGold.innerText = (playerGold || 0).toLocaleString();
        }
        
        const territoriesDisp = document.getElementById('playerTerritories');
        if (territoriesDisp) {
            territoriesDisp.innerText = (occupiedTerritories && occupiedTerritories.length > 0) ? occupiedTerritories.join(", ") : "없음";
        }
    } catch (e) {
        console.error("랭킹 및 서명 장부 동기화 중 에러 격리 완료:", e);
    }
}