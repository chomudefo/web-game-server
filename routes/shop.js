const express = require('express');
const router = express.Router();
const { getDb, saveDatabase } = require('../services/dbService');

// 안전 마스터 데이터 로딩
let shopData = {};
try {
    const gameData = require('../gameData');
    shopData = gameData.shopData;
} catch (e) {
    try {
        const gameData = require('../data/gameData');
        shopData = gameData.shopData;
    } catch (err) {
        console.error("⚠️ 마스터 상점 로드 오류");
    }
}

// [API 13] 상점 아이템 조달 구매 (철벽 이름 매칭 및 스탯 포맷팅 정밀 정제)
router.post('/buy', (req, res) => {
    const { userId, itemType, itemId, itemName } = req.body;
    const db = getDb();
    
    if (!db || !db.users) {
        return res.status(500).json({ success: false, message: "데이터베이스 장부를 연결할 수 없습니다." });
    }

    const user = db.users.find(u => String(u.id) === String(userId));
    if (!user) {
        return res.status(400).json({ success: false, message: "영주 신원을 검출하지 못했습니다." });
    }

    let targetItem = null;
    let foundType = null;

    let cleanSearchName = "";
    if (itemName) {
        cleanSearchName = String(itemName).replace(/\[.*?\]|\(.*?\)/g, "").replace(/\s+/g, "").toLowerCase();
    }

    const categories = ['weapon', 'armor', 'accessory'];

    if (itemType && itemId) {
        if (shopData && shopData[itemType]) {
            targetItem = shopData[itemType].find(i => String(i.id) === String(itemId));
            foundType = itemType;
        }
    }

    if (!targetItem && cleanSearchName) {
        for (const type of categories) {
            if (shopData && shopData[type]) {
                const found = shopData[type].find(i => {
                    if (!i || !i.name) return false;
                    const dbClean = String(i.name).replace(/\[.*?\]|\(.*?\)/g, "").replace(/\s+/g, "").toLowerCase();
                    return dbClean === cleanSearchName || dbClean.includes(cleanSearchName) || cleanSearchName.includes(dbClean);
                });
                if (found) {
                    targetItem = found;
                    foundType = type;
                    break;
                }
            }
        }
    }

    if (!targetItem) {
        return res.status(400).json({ 
            success: false, 
            message: `⚠️ 병기창에 부재하거나 단종된 규격 상품입니다. (코드: ${itemId || itemName || 'N/A'})` 
        });
    }

    if (user.gold < targetItem.price) {
        return res.json({ success: false, message: `🪙 국고 보관액이 상점 물품 대금(${targetItem.price.toLocaleString()}G)보다 부족합니다!` });
    }

    user.gold -= targetItem.price;
    
    let itemCategoryType = targetItem.type || foundType || itemType || 'weapon';
    itemCategoryType = String(itemCategoryType).trim().toLowerCase();

    if (itemCategoryType.includes('weapon') || itemCategoryType === 'w') {
        itemCategoryType = 'weapon';
    } else if (itemCategoryType.includes('armor') || itemCategoryType === 'a') {
        itemCategoryType = 'armor';
    } else if (itemCategoryType.includes('accessory') || itemCategoryType.includes('acc') || itemCategoryType === 'ac') {
        itemCategoryType = 'accessory';
    } else {
        itemCategoryType = 'weapon';
    }

    // 🌟 [UI.JS 렌더링 무결성 패치]: 쓰이지 않는 스탯 필드는 undefined 처리하여 출력 가독성을 100% 클린하게 보호합니다.
    const sourceStats = targetItem.stats || {};
    const cleanStats = {};
    
    if (sourceStats.bonusStr) cleanStats.bonusStr = Number(sourceStats.bonusStr);
    if (sourceStats.bonusAgi) cleanStats.bonusAgi = Number(sourceStats.bonusAgi);
    if (sourceStats.bonusVit) cleanStats.bonusVit = Number(sourceStats.bonusVit);
    if (sourceStats.bonusInt) cleanStats.bonusInt = Number(sourceStats.bonusInt);
    if (sourceStats.bonusSpd) cleanStats.bonusSpd = Number(sourceStats.bonusSpd);

    const newItem = {
        id: Date.now() + Math.floor(Math.random() * 99999), 
        name: targetItem.name,
        type: itemCategoryType, 
        price: targetItem.price,
        stats: cleanStats 
    };

    user.inventory = user.inventory || [];
    user.inventory.push(newItem);

    saveDatabase();
    
    res.json({ 
        success: true, 
        message: `🛒 [${targetItem.name}]을 장비 보관함으로 무사히 조달 조치 완료했습니다!`, 
        data: { 
            gold: user.gold, 
            inventory: user.inventory 
        } 
    });
});

// [API 14] 보관함 장비 매각
router.post('/sell', (req, res) => {
    const { userId, itemId } = req.body;
    const db = getDb();
    
    if (!db || !db.users) {
        return res.status(500).json({ success: false, message: "데이터베이스 장부를 복구할 수 없습니다." });
    }

    const user = db.users.find(u => String(u.id) === String(userId));
    if (!user) return res.status(400).json({ success: false, message: "영주 신원을 검출하지 못했습니다." });

    user.inventory = user.inventory || [];
    const itemIdx = user.inventory.findIndex(i => Number(i.id) === Number(itemId));
    
    if (itemIdx === -1) {
        return res.json({ success: false, message: "매각 대상 물품을 조율할 수 없습니다." });
    }

    const item = user.inventory[itemIdx];
    const refund = Math.floor((item.price || 0) * 0.5); 
    
    user.gold += refund;
    user.inventory.splice(itemIdx, 1);

    saveDatabase();

    res.json({ 
        success: true, 
        message: `🪙 [${item.name}]을 수집 상인단에게 매각 처분하여 환전금 +${refund.toLocaleString()}G를 국고로 귀속했습니다.`, 
        data: { 
            gold: user.gold, 
            inventory: user.inventory 
        } 
    });
});

module.exports = router;