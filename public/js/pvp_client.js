/**
 * ⚔️ PVP 클라이언트 (pvp.js)
 */

async function loadPvpPanel() {
    if (!playerId) return;
    try {
        const res = await fetch('/api/pvp/info?userId=' + encodeURIComponent(playerId));
        const result = await res.json();
        if (!result.success) return;

        renderPvpRanking(result.ranking);
        renderPvpOpponents(result.opponents);

        // 도전횟수 갱신
        const chargeElem = document.getElementById('myPvpCharge');
        if (chargeElem) chargeElem.innerText = result.pvpCharge !== undefined ? result.pvpCharge : 10;
    } catch (e) {
        console.error('PVP 패널 로드 오류:', e);
    }
}

function renderPvpRanking(ranking) {
    const tbody = document.getElementById('pvpRankingBody');
    if (!tbody) return;
    tbody.innerHTML = '';
    ranking.forEach((r, idx) => {
        const medal = idx === 0 ? '👑 ' : idx === 1 ? '🥈 ' : idx === 2 ? '🥉 ' : '';
        const isMe = r.nickname === playerName;
        tbody.innerHTML += '<tr style="' + (isMe ? 'color:#fca311; font-weight:bold;' : '') + '">' +
            '<td style="padding:5px 8px;">' + (idx + 1) + '위</td>' +
            '<td style="padding:5px 8px;">' + medal + r.nickname + (isMe ? ' (나)' : '') + '</td>' +
            '<td style="padding:5px 8px; color:#ff6b6b; font-weight:bold;">' + r.pvpScore.toLocaleString() + ' pts</td>' +
            '<td style="padding:5px 8px; color:#ffd166;">' + r.pvpMedal.toLocaleString() + ' 🏅</td></tr>';
    });
}

function renderPvpOpponents(opponents) {
    const container = document.getElementById('pvpOpponentList');
    if (!container) return;
    container.innerHTML = '';

    var others = opponents.filter(function(u) { return String(u.userId) !== String(playerId); });
    if (others.length === 0) {
        container.innerHTML = '<div style="color:#666; padding:10px; font-size:0.9em;">도전 가능한 영주가 없습니다. (레벨 총합 50 이상 필요)</div>';
        return;
    }

    var myAliveChars = (characters || []).filter(function(c) { return c.hp > 0; });
    var myOptions = myAliveChars.map(function(c) { return '<option value="' + c.id + '">' + c.name + ' (Lv.' + c.level + ')</option>'; }).join('');

    others.forEach(function(u) {
        var aliveChars = u.characters.filter(function(c) { return c.hp > 0; });
        var charOptions = aliveChars.map(function(c) { return '<option value="' + c.id + '">' + c.name + ' (Lv.' + c.level + ')</option>'; }).join('');

        container.innerHTML += '<div style="background:#161622; border:1px solid #252535; border-radius:6px; padding:10px; margin-bottom:8px;">' +
            '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">' +
                '<span style="color:#ffd166; font-weight:bold;">🏴 ' + u.nickname + '</span>' +
                '<span style="color:#a8a8b3; font-size:0.82em;">명성: ' + u.pvpScore + ' pts</span>' +
            '</div>' +
            '<div style="background:#0c0c12; border-radius:4px; padding:8px; margin-bottom:6px; border:1px solid #1f1f2e;">' +
                '<div style="color:#ff9f1c; font-size:0.85em; font-weight:bold; margin-bottom:5px;">⚔️ 개인전</div>' +
                '<div style="display:flex; gap:5px; align-items:center; flex-wrap:wrap;">' +
                    '<span style="font-size:0.8em; color:#aaa;">내:</span>' +
                    '<select id="solo_my_' + u.userId + '" style="font-size:0.8em; padding:2px 4px; background:#050508; color:#fff; border:1px solid #333; border-radius:3px; flex:1;">' + (myOptions || '<option>영웅 없음</option>') + '</select>' +
                    '<span style="font-size:0.8em; color:#aaa;">상대:</span>' +
                    '<select id="solo_enemy_' + u.userId + '" style="font-size:0.8em; padding:2px 4px; background:#050508; color:#fff; border:1px solid #333; border-radius:3px; flex:1;">' + (charOptions || '<option>영웅 없음</option>') + '</select>' +
                    '<button class="btn" onclick="startSoloPvp(\'' + u.userId + '\')" style="font-size:0.8em; padding:3px 8px; background:#e63946; color:#fff;"' + (myOptions && charOptions ? '' : ' disabled') + '>도전!</button>' +
                '</div>' +
            '</div>' +
            '<div style="background:#0c0c12; border-radius:4px; padding:8px; border:1px solid #1f1f2e;">' +
                '<div style="color:#4da6ff; font-size:0.85em; font-weight:bold; margin-bottom:5px;">🚩 소대전</div>' +
                '<div style="font-size:0.8em; color:#a8a8b3; margin-bottom:5px;">상대 영웅: ' + (aliveChars.length > 0 ? aliveChars.map(function(c) { return c.name + '(Lv.' + c.level + ')'; }).join(', ') : '없음') + '</div>' +
                '<button class="btn" onclick="startSquadPvp(\'' + u.userId + '\')" style="width:100%; font-size:0.82em; padding:4px; background:#4da6ff; color:#000;"' + (myAliveChars.length > 0 && aliveChars.length > 0 ? '' : ' disabled') + '>소대전 도전!</button>' +
            '</div>' +
        '</div>';
    });
}

async function startSoloPvp(targetUserId) {
    var mySelElem = document.getElementById('solo_my_' + targetUserId);
    var enemySelElem = document.getElementById('solo_enemy_' + targetUserId);
    if (!mySelElem || !enemySelElem) return;
    var myCharId = mySelElem.value;
    var targetCharId = enemySelElem.value;
    if (!myCharId || !targetCharId) return alert('⚠️ 영웅을 선택해주세요.');
    setPvpLogLoading('개인전 결투 중...');
    try {
        var res = await fetch('/api/pvp/solo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId: playerId, myCharId: myCharId, targetUserId: targetUserId, targetCharId: targetCharId }) });
        var result = await res.json();
        if (!result.success) return alert(result.message || '❌ PVP 오류');
        renderPvpLog(result.logs);
        updatePvpMyInfo(result);
        loadPvpPanel();
    } catch (e) { console.error('개인전 PVP 오류:', e); }
}

async function startSquadPvp(targetUserId) {
    setPvpLogLoading('소대전 진행 중...');
    try {
        var res = await fetch('/api/pvp/squad', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId: playerId, targetUserId: targetUserId }) });
        var result = await res.json();
        if (!result.success) return alert(result.message || '❌ PVP 오류');
        renderPvpLog(result.logs);
        updatePvpMyInfo(result);
        loadPvpPanel();
    } catch (e) { console.error('소대전 PVP 오류:', e); }
}

function setPvpLogLoading(msg) { var box = document.getElementById('pvpLogConsole'); if (box) box.innerHTML = '<p style="color:#ffd166;">' + msg + '</p>'; }
function renderPvpLog(logs) { var box = document.getElementById('pvpLogConsole'); if (!box) return; box.innerHTML = (logs || []).join(''); box.scrollTop = box.scrollHeight; }
function updatePvpMyInfo(result) {
    var scoreE = document.getElementById('myPvpScore');
    var medalE = document.getElementById('myPvpMedal');
    var chargeE = document.getElementById('myPvpCharge');
    if (scoreE) scoreE.innerText = (result.myPvpScore || 0).toLocaleString();
    if (medalE) medalE.innerText = (result.myPvpMedal || 0).toLocaleString();
    if (chargeE) chargeE.innerText = (result.pvpCharge !== undefined ? result.pvpCharge : '?');
}

window.loadPvpPanel = loadPvpPanel;
window.startSoloPvp = startSoloPvp;
window.startSquadPvp = startSquadPvp;