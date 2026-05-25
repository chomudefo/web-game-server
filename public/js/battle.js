/**
 * ==========================================
 * ⚔️ 영지 쟁탈전: 전투 및 공성 시뮬레이션 시스템 (battle.js)
 * ==========================================
 * - 개인 던전의 턴제 토벌을 서버와 조율하여 실행하고 실시간 시네마 로그를 출력합니다.
 * - [중요 대개편]: 서버가 완전히 연산하여 전달한 캐릭터 데이터를 그대로 100% 동기화하도록 이중 연산 버그를 정정했습니다.
 */

// 1. 공성전 및 격전 가변 타이머 상태값
let nextSiegeTime = 0; 
let isSiegeRunning = false;

/**
 * ⏰ 다음 공성 정산 시간(매시간 정각)을 계산하는 함수
 */
function getNextSiegeTime() {
    const now = new Date();
    const next = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
        now.getHours() + 1,
        0,
        0,
        0
    );
    return next.getTime();
}

// ----------------------------------------------------
// 🦇 [개인 던전 토벌 실행 및 실시간 연동 처리]
// ----------------------------------------------------
async function exploreDungeon(dId) {
    // A. 해당 던전 전용 참전 소대 선택기 수집 (컨테이너 기준 탐색 + 가변 클래스명/네임 속성 폴백 지원으로 100% 무결성 작동 보장)
    let checkBoxes = [];
    const container = document.getElementById(`dungeon_chars_container_${dId}`);
    if (container) {
        checkBoxes = container.querySelectorAll('input[type="checkbox"]:checked');
    }
    
    // 만약 컨테이너가 매칭되지 않을 경우를 위한 다양한 폴백 탐색기 가동
    if (checkBoxes.length === 0) {
        checkBoxes = document.querySelectorAll(`input[name="dungeon_party_${dId}"]:checked`);
    }
    if (checkBoxes.length === 0) {
        checkBoxes = document.querySelectorAll('.char-select-checkbox:checked');
    }
    if (checkBoxes.length === 0) {
        checkBoxes = document.querySelectorAll('.char-checkbox:checked');
    }

    let charIds = [];
    checkBoxes.forEach(cb => {
        charIds.push(Number(cb.value));
    });

    if (charIds.length === 0) {
        // 드롭다운 방식 호환성 복구
        const sel = document.getElementById('activeCharSelect');
        if (sel && sel.value) charIds.push(Number(sel.value));
    }

    if (charIds.length === 0) {
        return alert("⚠️ 전투에 참여할 영웅을 최소 1명 이상 선택하십시오.");
    }

    const dungeon = dungeonsData.find(d => d.id === dId);
    if (!dungeon) return alert("❌ 던전 정보를 찾을 수 없습니다.");

    // 스태미너 및 생사 여부 클라이언트 1차 사전 필터 검사
    for (let cid of charIds) {
        const char = characters.find(c => Number(c.id) === Number(cid));
        if (char) {
            if (char.hp <= 0) {
                return alert(`☠️ 사망한 영웅(${char.name})은 부활 치료 전까지 참전할 수 없습니다.`);
            }
            if (char.stamina < dungeon.costStamina) {
                return alert(`⚡ 영웅(${char.name})의 스태미너가 파견 기준보다 부족합니다.`);
            }
        }
    }

    try {
        const response = await fetch('/api/dungeon/explore', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: playerId, charIds, dungeonId: dId })
        });
        const result = await response.json();
        
        if (result.success) {
            // [대규모 동기화 정정]
            // 서버에서 레벨업 연산(기본 능력치 전체 +1 및 자유 분배 +5)이 완전히 적용되어 반환된 
            // 최신 캐릭터 데이터를 클라이언트 상태에 그대로 동기화 이식합니다.
            playerGold = result.data.gold;
            characters = result.data.characters;
            inventory = result.data.inventory;

            // 실시간 턴제 시뮬레이션 전투 연출 로그 렌더링
            const consoleDiv = document.getElementById('battleLogConsole');
            if (consoleDiv && result.data.logs) {
                consoleDiv.innerHTML = result.data.logs.join("");
                consoleDiv.scrollTop = consoleDiv.scrollHeight;
            }

            // 전설적인 드롭 이벤트 알림
            if (result.data.rareDropped) {
                alert(`🎉 [초희귀 장비 발견!] ${result.data.dungeonName}에서 극악의 확률을 뚫고 전설 전리품 [${result.data.rareItemName}]을 획득했습니다! 무기고를 살펴보세요!`);
            }

            // ⚡ [중요 - 동시성 버그 방어]: 서버가 전투 핸들러 완료 시점 가동 DB 파일에 직접 영구 보존(saveDatabase)을 마쳤으므로,
            // 클라이언트에서 굳이 saveDataToServer()를 역호출하여 연이어 덮어씌울 이유가 전혀 없습니다.
            // 역호출 시 발생할 수 있는 데이터 혼선(Race Condition)을 원천 차단하기 위해 세이브 요청을 비우고 UI 화면만 즉각 갱신합니다.
            updateUI();
        } else {
            alert(result.message || "❌ 토벌 연동 오류 발생");
        }
    } catch (e) {
        console.error("⚠️ 개인 던전 통신 실패:", e);
    }
}

// ----------------------------------------------------
// 🏰 [실시간 정각 공성전 격전 시뮬레이션 연동]
// ----------------------------------------------------
async function triggerSiege() {
    if (!playerId) return;
    if (isSiegeRunning) return;
    isSiegeRunning = true;

    try {
        const response = await fetch('/api/dungeon/siege', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: playerId })
        });
        const result = await response.json();

        if (result.success) {
            const siegeConsole = document.getElementById('siegeLogConsole');
            if (siegeConsole && result.battleLogs) {
                let printLogs = [];
                result.battleLogs.forEach(log => {
                    if (log.includes("공성 혈전 개시")) {
                        printLogs.push(`<p style="color:#ffd166; font-weight:bold; margin-top:10px; border-top:1px dashed #444; padding-top:6px;">▶ ${log}</p>`);
                    } else if (log.includes("성문 함락") || log.includes("수비 실패") || log.includes("전투력")) {
                        printLogs.push(`<p style="color:#ff3333; margin:4px 0; padding-left:10px; font-weight:bold;">▶ ${log}</p>`);
                    } else if (log.includes("성주 교체") || log.includes("신임 성주") || log.includes("지배권")) {
                        printLogs.push(`<p style="color:#ffd166; margin:4px 0; padding-left:10px; font-weight:bold;">▶ 👑 ${log}</p>`);
                    } else if (log.includes("방어 성공") || log.includes("영지 유지") || log.includes("수성 성공") || log.includes("세금")) {
                        printLogs.push(`<p style="color:#ffd166; margin:4px 0; padding-left:10px; font-weight:bold;">▶ 🏰 ${log}</p>`);
                    } else {
                        printLogs.push(`<p style="color:#ddd; margin:2px 0; padding-left:10px;">▶ ${log}</p>`);
                    }
                });
                
                if (siegeConsole.innerHTML.includes("다음 정각 공성전")) {
                    siegeConsole.innerHTML = printLogs.join("");
                } else {
                    siegeConsole.innerHTML += printLogs.join("");
                }
                siegeConsole.scrollTop = siegeConsole.scrollHeight;
            }

            // 공성전 정산 결과에 따른 세무 배금 자원 동기화
            if (result.updatedUser) {
                playerGold = result.updatedUser.gold;
                characters = result.updatedUser.characters;
                occupiedTerritories = result.updatedUser.occupiedTerritories || [];
                inventory = result.updatedUser.inventory || [];
                updateUI();
            }
        }
    } catch (e) {
        console.error("⚠️ 공성전 통신 에러:", e);
    } finally {
        isSiegeRunning = false;
    }
}

// 공성 정산 자동 타이머 및 관리자 수성 즉시 시뮬레이션 호환 래핑 트리거 함수
function executeSiegeLogic() {
    triggerSiege();
    nextSiegeTime = getNextSiegeTime();
}

function triggerSiegeEvent() {
    triggerSiege();
}