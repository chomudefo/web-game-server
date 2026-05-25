/**
 * ==========================================
 * 🏰 영지 쟁탈전: 전역 상태(State) 및 서버 연동 코어 (state.js)
 * ==========================================
 * - 영주의 자금, 영웅 리스트, 영지 점령 데이터, 공용 창고 상태를 전역으로 유지합니다.
 * - 클라이언트의 행동 결과나 세션 상태를 서버 DB에 안전하게 동기화하고 백업합니다.
 */

// 1. 실시간 영주 플레이 전역 상태값 (가변 변수)
let playerId = "";             
let playerName = "";           
let playerGold = 0;            
let occupiedTerritories = [];  
let characters = [];           
let inventory = [];             
let worldData = [];            

// 2. 조작 감지 전용 상태값
let isUserInteracting = false;
let isSummoningInProgress = false; 

// ----------------------------------------------------
// 🌐 [실시간 월드/랭킹 데이터 동기화 엔진]
// ----------------------------------------------------
async function fetchWorldData() {
    try {
        const res = await fetch('/api/world');
        const result = await res.json();
        
        if (result.success) {
            worldData = result.data || [];
            
            if (playerId) {
                const myData = worldData.find(u => String(u.userId) === String(playerId));
                if (myData) {
                    playerGold = Number(myData.gold) || 0;
                    characters = myData.characters || [];
                    occupiedTerritories = myData.occupiedTerritories || [];
                    inventory = myData.inventory || []; // 실시간 인벤토리 무결성 유지
                }
            }
            
            if (typeof updateUI === 'function') {
                updateUI(result.ranking, result.heroRanking);
            }
        }
    } catch (e) {
        console.error("⚠️ 월드 데이터 실시간 동기화 통신 실패:", e);
    }
}

// ----------------------------------------------------
// 💾 [서버 세이브 백업 엔진]
// ----------------------------------------------------
async function saveDataToServer() {
    if (!playerId) return;
    try {
        await fetch('/api/save', { 
            method: 'POST', 
            headers: { 'Content-Type': 'application/json' }, 
            body: JSON.stringify({ 
                id: playerId, 
                nickname: playerName, 
                gold: playerGold, 
                characters: characters, 
                occupiedTerritories: occupiedTerritories, 
                inventory: inventory 
            })
        });
    } catch (e) {
        console.error("⚠️ 서버 세이브 백업 통신 실패:", e);
    }
}

// ----------------------------------------------------
// 🔮 신참 영웅 소환 클라이언트 통신 함수
// ----------------------------------------------------
async function createCharacter() {
    if (!playerId) {
        alert("⚠️ 먼저 영주 로그인을 완료해 주십시오.");
        return;
    }
    if (isSummoningInProgress) return;
    isSummoningInProgress = true;

    try {
        const res = await fetch('/api/character/create', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: playerId })
        });
        const result = await res.json();
        
        if (result.success) {
            characters = result.characters || (result.data && result.data.characters) || [];
            alert(result.message);
            updateUI(); 
        } else {
            alert(result.message);
        }
    } catch (e) {
        console.error("⚠️ 영웅 소환 중 통신 오류 발생:", e);
        alert("⚠️ 서버와 연결하지 못했습니다.");
    } finally {
        isSummoningInProgress = false;
    }
}

// ----------------------------------------------------
// 📜 영웅 은퇴(삭제) 및 안전 장비 환수 처리 함수
// ----------------------------------------------------
async function deleteCharacter(charId) {
    if (!playerId) {
        alert("⚠️ 먼저 영주 로그인을 완료해 주십시오.");
        return;
    }

    const char = characters.find(c => Number(c.id) === Number(charId));
    const charName = char ? char.name : "해당 영웅";

    if (!confirm(`📜 정말로 [${charName}] 영웅을 대륙에서 은퇴시키겠습니까?\n장착 중인 모든 장비는 무기고 보관함으로 안전하게 회수되며, 이 결정은 절대 되돌릴 수 없습니다.`)) {
        return;
    }

    try {
        const res = await fetch('/api/character/delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                userId: playerId, 
                charId: Number(charId) 
            })
        });
        const result = await res.json();
        
        if (result.success) {
            alert(result.message);
            if (result.data) {
                playerGold = result.data.gold;
                characters = result.data.characters || [];
                inventory = result.data.inventory || [];
                updateUI();
            }
            fetchWorldData(); 
        } else {
            alert("❌ 은퇴 실패: " + result.message);
        }
    } catch (e) {
        console.error("⚠️ 영웅 은퇴 처리 중 통신 오류 발생:", e);
        alert("⚠️ 서버와 연결하지 못했습니다.");
    }
}

// ----------------------------------------------------
// 🩹 영웅 치료/회복 (HP 또는 기력) 제어 함수
// ----------------------------------------------------
async function healCharacter(charId, healType) {
    if (!playerId) {
        alert("⚠️ 먼저 영주 로그인을 완료해 주십시오.");
        return;
    }
    try {
        const res = await fetch('/api/character/heal', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                userId: playerId, 
                charId: Number(charId), 
                healType: healType 
            })
        });
        const result = await res.json();
        if (result.success) {
            alert(result.message);
            if (result.data) {
                playerGold = result.data.gold;
                characters = result.data.characters || [];
                updateUI();
            }
            fetchWorldData();
        } else {
            alert(result.message);
        }
    } catch (e) {
        console.error("⚠️ 영웅 치료 회복 통신 중 오류 발생:", e);
        alert("⚠️ 서버와의 치료 통신에 실패했습니다.");
    }
}

// ----------------------------------------------------
// 👼 영웅 부활 제어 함수
// ----------------------------------------------------
async function reviveCharacter(charId) {
    if (!playerId) {
        alert("⚠️ 먼저 영주 로그인을 완료해 주십시오.");
        return;
    }
    try {
        const res = await fetch('/api/character/revive', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                userId: playerId, 
                charId: Number(charId) 
            })
        });
        const result = await res.json();
        if (result.success) {
            alert(result.message);
            if (result.data) {
                playerGold = result.data.gold;
                characters = result.data.characters || [];
                updateUI();
            }
            fetchWorldData();
        } else {
            alert(result.message);
        }
    } catch (e) {
        console.error("⚠️ 영웅 부활 통신 중 오류 발생:", e);
        alert("⚠️ 서버와의 부활 통신에 실패했습니다.");
    }
}

// ----------------------------------------------------
// 🛡️ 영웅 스탯 초기화(환원) 제어 함수
// ----------------------------------------------------
async function resetStats(charId) {
    if (!playerId) {
        alert("⚠️ 먼저 영주 로그인을 완료해 주십시오.");
        return;
    }
    if (!confirm("🛡️ 정말로 이 영웅의 능력치를 초기화하시겠습니까?\n레벨업 성장 기본치를 제외하고 직접 투자한 모든 스탯 포인트가 안전하게 반환됩니다.")) {
        return;
    }
    try {
        const res = await fetch('/api/character/reset-stats', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                userId: playerId, 
                charId: Number(charId) 
            })
        });
        const result = await res.json();
        if (result.success) {
            alert(result.message);
            if (result.characters) {
                characters = result.characters;
                updateUI();
            }
            fetchWorldData();
        } else {
            alert(result.message);
        }
    } catch (e) {
        console.error("⚠️ 능력치 복원 통신 중 오류 발생:", e);
        alert("⚠️ 서버와의 스탯 환원 통신에 실패했습니다.");
    }
}

// ----------------------------------------------------
// ⚡ 영웅 성장 스탯 배분 제어 함수
// ----------------------------------------------------
async function allocateStat(charId, statType, amount = 1) {
    if (!playerId) {
        alert("⚠️ 로그인 후 이용해 주세요.");
        return;
    }
    try {
        const res = await fetch('/api/character/allocate-stat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                userId: playerId, 
                charId: Number(charId), 
                statType: statType, 
                amount: Number(amount) 
            })
        });
        const result = await res.json();
        if (result.success) {
            if (result.data && result.data.characters) {
                characters = result.data.characters;
            } else if (result.characters) {
                characters = result.characters;
            }
            updateUI();
            fetchWorldData();
        } else {
            alert(result.message);
        }
    } catch (e) {
        console.error("⚠️ 능력치 투자 배분 중 오류 발생:", e);
    }
}

// ----------------------------------------------------
// ⚔️ 영웅 장비 장착 제어 (선택기 연동에 따른 무팝업 즉시 장착형 개편 완료)
// ----------------------------------------------------
async function equipFromInventory(param1, param2) {
    if (!playerId) return;
    try {
        let charId = null;
        let itemId = null;

        // 🌟 [무결성 타입 매치 전수조사]
        const p1InChars = characters.find(c => String(c.id) === String(param1));
        const p2InChars = characters.find(c => String(c.id) === String(param2));
        
        const p1InInv = inventory.find(i => String(i.id) === String(param1));
        const p2InInv = inventory.find(i => String(i.id) === String(param2));

        // Case A: 인자가 순서대로 잘 들어왔을 때 (param1: 캐릭터, param2: 아이템)
        if (p1InChars && p2InInv) {
            charId = p1InChars.id;
            itemId = p2InInv.id;
        } 
        // Case B: 인자가 반대로 들어왔을 때 (param2: 캐릭터, param1: 아이템) - 보관함 UI 호출 표준
        else if (p2InChars && p1InInv) {
            charId = p2InChars.id;
            itemId = p1InInv.id;
        } 
        // Case C: 인자 유실 및 폴백 발생 시 자가 수렴 가드 작동
        else {
            if (param1 && (param2 === undefined || param2 === null || param2 === 'undefined' || param2 === 'null')) {
                if (p1InInv) {
                    itemId = p1InInv.id;
                } else if (p1InChars) {
                    charId = p1InChars.id;
                } else {
                    itemId = param1;
                }
            } else if (param2 && (param1 === undefined || param1 === null || param1 === 'undefined' || param1 === 'null')) {
                if (p2InInv) {
                    itemId = p2InInv.id;
                } else if (p2InChars) {
                    charId = p2InChars.id;
                } else {
                    itemId = param2;
                }
            } else {
                charId = p1InChars ? p1InChars.id : ((param1 && !isNaN(Number(param1))) ? Number(param1) : param1);
                itemId = p2InInv ? p2InInv.id : ((param2 && !isNaN(Number(param2))) ? Number(param2) : param2);
            }

            // 만약 캐릭터 ID를 검출하지 못했다면 안전 폴백
            if (!charId) {
                if (!characters || characters.length === 0) {
                    alert("⚠️ 무구를 장착할 영웅이 존재하지 않습니다. 먼저 선술집 주점에서 영웅을 소환해 주십시오.");
                    return;
                }
                charId = characters[0].id;
            }

            if (!itemId) {
                alert("⚠️ 장착할 대상 장비 아이템이 올바르게 검출되지 않았습니다.");
                return;
            }
        }

        // 전송 데이터 최종 규격 정합성 가공
        const parsedItemId = (itemId && !isNaN(Number(itemId))) ? Number(itemId) : itemId;
        const parsedCharId = (charId && !isNaN(Number(charId))) ? Number(charId) : charId;

        const res = await fetch('/api/character/equip', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                userId: playerId, 
                charId: parsedCharId, 
                itemId: parsedItemId 
            })
        });
        const result = await res.json();
        if (result.success) {
            alert(result.message);
            if (result.data) {
                characters = result.data.characters || [];
                inventory = result.data.inventory || [];
                updateUI();
            }
            fetchWorldData();
        } else {
            alert("❌ 장착 실패: " + result.message);
        }
    } catch (e) {
        console.error("⚠️ 무기 장착 통신 중 오류 발생:", e);
    }
}

// 기존 참조 유지를 위한 별칭(Alias) 정의
const equipItem = equipFromInventory;

// 🎒 영웅 장착 장비 수동 탈착 제어 함수
async function unequipItem(charId, slotType) {
    if (!playerId) return;
    try {
        const res = await fetch('/api/character/unequip', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                userId: playerId, 
                charId: Number(charId), 
                slotType: slotType 
            })
        });
        const result = await res.json();
        if (result.success) {
            alert(result.message);
            if (result.data) {
                characters = result.data.characters || [];
                inventory = result.data.inventory || [];
                updateUI();
            }
            fetchWorldData();
        } else {
            alert(result.message);
        }
    } catch (e) {
        console.error("⚠️ 무기 탈착 통신 중 오류 발생:", e);
    }
}

// ----------------------------------------------------
// 🛠️ [어드민 핵심 도구 엔진 전면 복구 및 인터페이스 연결]
// ----------------------------------------------------
function toggleAdminModal() {
    const adminModal = document.getElementById('adminModal') || document.getElementById('adminScreen');
    if (!adminModal) {
        alert("⚠️ index.html 내에 어드민 관제 팝업창 레이아웃(id: adminModal 또는 adminScreen)을 찾을 수 없습니다.");
        return;
    }

    if (adminModal.style.display === 'none' || adminModal.style.display === '') {
        adminModal.style.display = 'block';
        loadAdminUserData(); 
    } else {
        adminModal.style.display = 'none';
    }
}

function openAdminModal() {
    toggleAdminModal();
}

// ----------------------------------------------------
// 👑 [어드민 전용: 자금 조정 연동 함수]
// ----------------------------------------------------
async function modifyUserGold(targetUserId, direction) {
    const input = document.getElementById(`gold_mod_${targetUserId}`);
    if (!input) return;
    
    const val = parseInt(input.value);
    if (isNaN(val) || val <= 0) {
        alert("⚠️ 지급하거나 회수할 자금(골드)을 1G 이상 정수로 정확히 입력하십시오.");
        return;
    }

    const amount = val * direction; 
    try {
        const res = await fetch('/api/admin/modify-gold', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ adminId: 'test', targetUserId, amount })
        });
        const result = await res.json();
        
        if (result.success) {
            alert(result.message);
            input.value = ""; 
            loadAdminUserData();
            fetchWorldData();
        } else {
            alert(result.message);
        }
    } catch (e) {
        console.error("⚠️ 어드민 자금 조정 에러:", e);
    }
}

// ----------------------------------------------------
// 👑 [어드민 전용: 영웅 장착 아이템 강제 탈착 해제]
// ----------------------------------------------------
async function adminUnequipItem(targetUserId, charId, slotType) {
    try {
        const res = await fetch('/api/admin/unequip-item', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ adminId: 'test', targetUserId, charId, slotType })
        });
        const result = await res.json();
        
        if (result.success) {
            alert(result.message);
            loadAdminUserData();
            fetchWorldData();
        } else {
            alert(result.message);
        }
    } catch (e) {
        console.error("⚠️ 어드민 아이템 강제 탈착 에러:", e);
    }
}

// ----------------------------------------------------
// 👑 [어드민 전용: 영웅 장착 아이템 강제 영구 삭제 파괴]
// ----------------------------------------------------
async function adminDeleteEquippedItem(targetUserId, charId, slotType) {
    if (!confirm("⚠️ [치명적 결정]: 해당 영웅이 무장 중인 장비를 대륙에서 영구적으로 완전히 소멸시키겠습니까?\n이 명령은 번복할 수 없습니다.")) return;
    
    try {
        const res = await fetch('/api/admin/delete-equipped-item', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ adminId: 'test', targetUserId, charId, slotType })
        });
        const result = await res.json();
        
        if (result.success) {
            alert(result.message);
            loadAdminUserData();
            fetchWorldData();
        } else {
            alert(result.message);
        }
    } catch (e) {
        console.error("⚠️ 어드민 아이템 강제 파괴 에러:", e);
    }
}

// ----------------------------------------------------
// 🛠️ [어드민 유저 리스트 실시간 대장부 출력]
// ----------------------------------------------------
async function loadAdminUserData() {
    try {
        const res = await fetch(`/api/admin/users?adminId=test`);
        const result = await res.json();
        
        const adminUserList = document.getElementById('adminUserList');
        if (!adminUserList) return;
        
        if (result.success && result.users) {
            adminUserList.innerHTML = result.users.map(u => {
                if (!u) return '';
                const safeChars = Array.isArray(u.characters) ? u.characters : [];
                const safeGold = Number(u.gold || 0);

                const charDetailsHtml = safeChars.map(c => {
                    if (!c) return '';
                    return `
                        <div style="background:#11111a; padding:6px 10px; border-radius:6px; margin-top:5px; border:1px solid #222232; font-size:0.92em;">
                            <div style="font-weight:bold; color:#ffd166; border-bottom:1px solid #252538; padding-bottom:3px; margin-bottom:5px; display:flex; justify-content:space-between;">
                                <span>🛡️ ${c.name || '미명 영웅'}</span>
                                <span style="color:#55ff55;">Lv.${c.level || 1}</span>
                            </div>
                            <div style="display:grid; grid-template-columns:1fr; gap:4px; font-size:0.88em; color:#bbb;">
                                <div style="display:flex; justify-content:space-between; align-items:center; background:#08080f; padding:3px 6px; border-radius:3px;">
                                    <span>⚔️ 무기: <strong style="color:#fff;">${c.equippedWeapon || '없음'}</strong></span>
                                    ${c.equippedWeapon ? `
                                        <div style="display:flex; gap:3px;">
                                            <button onclick="adminUnequipItem('${u.id}', '${c.id}', 'weapon')" style="padding:1px 5px; font-size:0.75em; background:#55ff55; color:#000; border:none; border-radius:2px; font-weight:bold; cursor:pointer;">해제</button>
                                            <button onclick="adminDeleteEquippedItem('${u.id}', '${c.id}', 'weapon')" style="padding:1px 5px; font-size:0.75em; background:#ff4d4d; color:#fff; border:none; border-radius:2px; font-weight:bold; cursor:pointer;">삭제</button>
                                        </div>
                                    ` : ''}
                                </div>
                                <div style="display:flex; justify-content:space-between; align-items:center; background:#08080f; padding:3px 6px; border-radius:3px;">
                                    <span>🛡️ 방어구: <strong style="color:#fff;">${c.equippedArmor || '없음'}</strong></span>
                                    ${c.equippedArmor ? `
                                        <div style="display:flex; gap:3px;">
                                            <button onclick="adminUnequipItem('${u.id}', '${c.id}', 'armor')" style="padding:1px 5px; font-size:0.75em; background:#55ff55; color:#000; border:none; border-radius:2px; font-weight:bold; cursor:pointer;">해제</button>
                                            <button onclick="adminDeleteEquippedItem('${u.id}', '${c.id}', 'armor')" style="padding:1px 5px; font-size:0.75em; background:#ff4d4d; color:#fff; border:none; border-radius:2px; font-weight:bold; cursor:pointer;">삭제</button>
                                        </div>
                                    ` : ''}
                                </div>
                                <div style="display:flex; justify-content:space-between; align-items:center; background:#08080f; padding:3px 6px; border-radius:3px;">
                                    <span>💍 장신구: <strong style="color:#fff;">${c.equippedAccessory || '없음'}</strong></span>
                                    ${c.equippedAccessory ? `
                                        <div style="display:flex; gap:3px;">
                                            <button onclick="adminUnequipItem('${u.id}', '${c.id}', 'accessory')" style="padding:1px 5px; font-size:0.75em; background:#55ff55; color:#000; border:none; border-radius:2px; font-weight:bold; cursor:pointer;">해제</button>
                                            <button onclick="adminDeleteEquippedItem('${u.id}', '${c.id}', 'accessory')" style="padding:1px 5px; font-size:0.75em; background:#ff4d4d; color:#fff; border:none; border-radius:2px; font-weight:bold; cursor:pointer;">삭제</button>
                                        </div>
                                    ` : ''}
                                </div>
                            </div>
                        </div>
                    `;
                }).join('');

                return `
                    <div style="background:#1b1b26; padding:12px; border-radius:8px; margin-bottom:10px; border:1px solid #2d2d3f; font-size:0.88em; line-height:1.5; box-shadow:0 3px 8px rgba(0,0,0,0.25);">
                        <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px dashed #3d3d52; padding-bottom:6px; margin-bottom:8px; flex-wrap:wrap; gap:6px;">
                            <strong style="color:#ffd166; font-size:1.02em;">👤 ${u.nickname || '알 수 없음'} <small style="color:#888;">(ID: ${u.id || ''})</small></strong>
                            
                            <div style="display:flex; align-items:center; gap:3px; background:#0c0c14; padding:2px 6px; border-radius:4px; border:1px solid #333;">
                                <span style="color:#55ff55; font-weight:bold; margin-right:4px;">💰 ${safeGold.toLocaleString()}G</span>
                                <input type="number" id="gold_mod_${u.id}" placeholder="골드량" style="width:72px; background:#14141e; color:#fff; border:1px solid #3d3d60; padding:1px 4px; font-size:0.8em; border-radius:3px; text-align:right;">
                                <button onclick="modifyUserGold('${u.id}', 1)" style="padding:2px 6px; font-size:0.78em; background:#28a745; color:#fff; border:none; border-radius:3px; font-weight:bold; cursor:pointer; box-shadow:0 1px 3px rgba(0,0,0,0.3);">지급</button>
                                <button onclick="modifyUserGold('${u.id}', -1)" style="padding:2px 6px; font-size:0.78em; background:#dc3545; color:#fff; border:none; border-radius:3px; font-weight:bold; cursor:pointer; box-shadow:0 1px 3px rgba(0,0,0,0.3);">회수</button>
                            </div>
                        </div>
                        
                        <div style="color:#ccc; margin-bottom:8px;">
                            <span style="font-weight:bold; color:#a8a8b3; font-size:0.85em;">🔹 보유한 군단 수하 명단 (실시간 장비 통제):</span>
                            ${charDetailsHtml || '<div style="color:#555; font-size:0.85em; padding:4px 0 4px 10px;">소환된 소대 전사가 없습니다.</div>'}
                        </div>
                        
                        <div style="display:flex; gap:4px; flex-wrap:wrap; margin-top:8px; border-top:1px solid #2d2d3f; padding-top:8px;">
                            <button onclick="triggerAdminStaminaHeal('${u.id}')" style="padding:3px 8px; font-size:0.78em; background:#343a40; border:1px solid #454d55; color:#55ff55; border-radius:4px; cursor:pointer; font-weight:bold;">⚡ 기력전체완충</button>
                            <button onclick="deleteUserAdmin('${u.id}')" style="padding:3px 8px; font-size:0.78em; background:#bd1d1d; border:none; color:#fff; border-radius:4px; cursor:pointer; font-weight:bold; margin-left:auto; box-shadow:0 2px 4px rgba(0,0,0,0.25);">❌ 영주 영구 추방</button>
                        </div>
                    </div>
                `;
            }).join('');
        } else {
            adminUserList.innerHTML = `<div style="color:#666; text-align:center; padding:10px;">영주 명부를 불러오지 못했습니다.</div>`;
        }
    } catch (e) {
        console.error("⚠️ 어드민 영주 데이터 로드 에러:", e);
    }
}

async function deleteUserAdmin(targetUserId) {
    if (!confirm("⚠️ 경고: 해당 영주의 기틀과 계정을 대륙 장부에서 영구 박탈 추방하시겠습니까?")) return;
    try {
        const res = await fetch('/api/admin/delete-user', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ adminId: 'test', targetUserId })
        });
        const result = await res.json();
        alert(result.message);
        loadAdminUserData();
        fetchWorldData();
    } catch (e) {
        console.error(e);
    }
}

async function deleteCharAdmin(targetUserId, charId) {
    if (!confirm("⚠️ 정말로 해당 영웅의 혼을 강제 분해하여 소멸시키겠습니까?")) return;
    try {
        const res = await fetch('/api/admin/delete-character', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ adminId: 'test', targetUserId, charId })
        });
        const result = await res.json();
        alert(result.message);
        loadAdminUserData();
        fetchWorldData();
    } catch (e) {
        console.error(e);
    }
}

async function triggerAdminStaminaHeal(targetUserId) {
    try {
        const res = await fetch('/api/admin/recover-stamina', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ adminId: 'test', targetUserId })
        });
        const result = await res.json();
        alert(result.message);
        loadAdminUserData();
        fetchWorldData();
    } catch (e) {
        console.error(e);
    }
}

// ----------------------------------------------------
// ⚡ [누락 복구 추가]: 인게임 메인 화면의 기력완충 정산 연동 헬퍼
// ----------------------------------------------------
function triggerAdminRecovery() {
    const testTargetUser = playerId || 'test';
    triggerAdminStaminaHeal(testTargetUser);
}

// ----------------------------------------------------
// 🎯 [유저 조작 감지 보초병 수립]
// ----------------------------------------------------
document.addEventListener('focusin', (e) => {
    if (e.target && (e.target.tagName === 'SELECT' || e.target.type === 'checkbox')) {
        isUserInteracting = true;
    }
});
document.addEventListener('focusout', (e) => {
    if (e.target && (e.target.tagName === 'SELECT' || e.target.type === 'checkbox')) {
        isUserInteracting = false;
    }
});

// ----------------------------------------------------
// 🛒 [상점 아이템 정밀 구매 트랜잭션]
// ----------------------------------------------------
async function buyEquipmentToInventory(itemType) {
    if (!playerId) {
        alert("⚠️ 로그인 후 이용해 주세요.");
        return;
    }
    
    const selectElem = document.getElementById(`shop_item_${itemType}`);
    if (!selectElem) {
        alert("⚠️ 상점 인터페이스 요소를 찾을 수 없습니다.");
        return;
    }
    
    const itemId = selectElem.value;
    if (!itemId) {
        alert("⚠️ 조달 구매할 아이템을 먼저 선택해 주십시오.");
        return;
    }

    try {
        const res = await fetch('/api/shop/buy', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                userId: playerId, 
                itemType: itemType, 
                itemId: itemId 
            })
        });
        const result = await res.json();
        if (result.success) {
            alert(result.message);
            if (result.data) {
                playerGold = result.data.gold;
                inventory = result.data.inventory || [];
                updateUI();
            }
            fetchWorldData(); 
        } else {
            alert("❌ 조달 실패: " + result.message);
        }
    } catch (e) {
        console.error("⚠️ 아이템 구매 통신 에러:", e);
    }
}

// ----------------------------------------------------
// 🛒 [신규 추가]: 창고 보관함 아이템 반환 매각 처리 엔진
// ----------------------------------------------------
async function sellEquipmentFromInventory(itemId) {
    if (!playerId) {
        alert("⚠️ 로그인 후 매각을 이용해 주십시오.");
        return;
    }
    if (!confirm("🪙 정말로 이 장비를 매각하시겠습니까? 구매 정가의 50%를 국고 환전금으로 돌려받습니다.")) {
        return;
    }

    try {
        const matchedItem = inventory.find(i => String(i.id) === String(itemId));
        const parsedItemId = matchedItem ? matchedItem.id : ((itemId && !isNaN(Number(itemId))) ? Number(itemId) : itemId);

        const res = await fetch('/api/shop/sell', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                userId: playerId, 
                itemId: parsedItemId 
            })
        });
        const result = await res.json();
        if (result.success) {
            alert(result.message);
            if (result.data) {
                playerGold = result.data.gold;
                inventory = result.data.inventory || [];
                updateUI();
            }
            fetchWorldData(); 
        } else {
            alert("❌ 매각 실패: " + result.message);
        }
    } catch (e) {
        console.error("⚠️ 아이템 매각 통신 에러:", e);
        alert("⚠️ 서버와의 매각 거래 통신 중 오류가 발생했습니다.");
    }
}

// 어드민 제어 및 월드 데이터 함수 웹 UI 전역 노출 바인딩
window.toggleAdminModal = toggleAdminModal;
window.openAdminModal = openAdminModal;   
window.createCharacter = createCharacter;
window.deleteCharacter = deleteCharacter; 
window.healCharacter = healCharacter;       
window.reviveCharacter = reviveCharacter;   
window.resetStats = resetStats;             
window.allocateStat = allocateStat;         
window.equipItem = equipItem;               
window.equipFromInventory = equipFromInventory; 
window.unequipItem = unequipItem;           
window.deleteUserAdmin = deleteUserAdmin;
window.deleteCharAdmin = deleteCharAdmin;
window.triggerAdminStaminaHeal = triggerAdminStaminaHeal;
window.triggerAdminRecovery = triggerAdminRecovery;
window.fetchWorldData = fetchWorldData; 
window.modifyUserGold = modifyUserGold;
window.adminUnequipItem = adminUnequipItem;
window.adminDeleteEquippedItem = adminDeleteEquippedItem;
window.buyEquipmentToInventory = buyEquipmentToInventory;
window.sellEquipmentFromInventory = sellEquipmentFromInventory;
// ============================================================
// 🏰 영지 배치 / 해제 함수
// ============================================================
async function deployCharacter(territoryId) {
    if (!playerId) return;
    const sel = document.getElementById('deploySelect' + territoryId);
    if (!sel || !sel.value) return alert('⚠️ 배치할 영웅을 선택해주세요.');
    const charId = sel.value;

    try {
        const res = await fetch('/api/character/deploy', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: playerId, charId: Number(charId), territoryId: Number(territoryId) })
        });
        const result = await res.json();
        if (result.success) {
            characters = result.data.characters;
            updateUI();
            saveDataToServer();
        } else {
            alert(result.message || '❌ 배치 실패');
        }
    } catch (e) {
        console.error('⚠️ 영웅 배치 오류:', e);
    }
}

async function undeployCharacter(charId) {
    if (!playerId) return;
    try {
        const res = await fetch('/api/character/undeploy', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: playerId, charId: Number(charId) })
        });
        const result = await res.json();
        if (result.success) {
            characters = result.data.characters;
            updateUI();
            saveDataToServer();
        } else {
            alert(result.message || '❌ 해제 실패');
        }
    } catch (e) {
        console.error('⚠️ 영웅 배치 해제 오류:', e);
    }
}

function closeAdminModal() {
    const adminModal = document.getElementById('adminModal') || document.getElementById('adminScreen');
    if (adminModal) adminModal.style.display = 'none';
}

window.deployCharacter = deployCharacter;
window.closeAdminModal = closeAdminModal;
window.undeployCharacter = undeployCharacter;