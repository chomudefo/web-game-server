const fs = require('fs');
const path = require('path');

const DB_FILE = path.join(__dirname, '..', 'database.json');
const BACKUP_FILE = path.join(__dirname, '..', 'database.backup.json');

// 서버 메모리 장부 상태 초기화
let db = { users: [] };
let saveCount = 0;

function loadDatabase() {
    if (fs.existsSync(DB_FILE)) {
        try {
            const raw = fs.readFileSync(DB_FILE, 'utf8');
            const parsed = JSON.parse(raw);
            // 파싱된 데이터가 유효한지 검증
            if (parsed && Array.isArray(parsed.users) && parsed.users.length > 0) {
                db = parsed;
                console.log(`✅ 데이터베이스 로드 완료 (유저 ${db.users.length}명)`);
            } else if (parsed && Array.isArray(parsed.users)) {
                // users가 비어있으면 백업에서 복구 시도
                if (fs.existsSync(BACKUP_FILE)) {
                    console.warn("⚠️ database.json이 비어있습니다. 백업 파일로 복구를 시도합니다...");
                    const backupRaw = fs.readFileSync(BACKUP_FILE, 'utf8');
                    const backupParsed = JSON.parse(backupRaw);
                    if (backupParsed && Array.isArray(backupParsed.users) && backupParsed.users.length > 0) {
                        db = backupParsed;
                        saveDatabase(); // 복구된 데이터를 메인 파일에 저장
                        console.log(`✅ 백업 파일로 복구 완료 (유저 ${db.users.length}명)`);
                    } else {
                        db = parsed;
                    }
                } else {
                    db = parsed;
                }
            } else {
                db = { users: [] };
            }
        } catch (e) {
            console.error("⚠️ database.json 파싱 오류. 백업 복구 시도:", e);
            // JSON 파싱 실패 시 백업에서 복구
            if (fs.existsSync(BACKUP_FILE)) {
                try {
                    const backupRaw = fs.readFileSync(BACKUP_FILE, 'utf8');
                    db = JSON.parse(backupRaw);
                    saveDatabase();
                    console.log(`✅ 백업 파일로 복구 완료 (유저 ${db.users.length}명)`);
                } catch (e2) {
                    db = { users: [] };
                }
            } else {
                db = { users: [] };
            }
        }
    } else {
        saveDatabase();
    }
}

function saveDatabase() {
    try {
        const dataStr = JSON.stringify(db, null, 2);
        // 저장 전 데이터 유효성 검증 - 유저가 있는데 빈 데이터로 덮어쓰는 사고 방지
        if (!db || !Array.isArray(db.users)) return;

        fs.writeFileSync(DB_FILE, dataStr, 'utf8');

        // 10번 저장마다 백업 파일 갱신 (유저가 1명 이상일 때만)
        saveCount++;
        if (saveCount % 10 === 0 && db.users.length > 0) {
            fs.writeFileSync(BACKUP_FILE, dataStr, 'utf8');
            console.log(`💾 백업 저장 완료 (유저 ${db.users.length}명)`);
        }
    } catch (err) {
        console.error("데이터베이스 저장 오류:", err);
    }
}

// 최초 데이터베이스 로드 호출
loadDatabase();

module.exports = {
    getDb: () => db,
    saveDatabase
};
