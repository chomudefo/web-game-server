const { dungeonsData, shopData } = require('../data/gameData');

// [철벽 안전 아이템 검색 및 매치업 유틸리티]
function findItemByName(itemName) {
    if (!itemName) return null;
    const cleanName = itemName.replace(/\s+/g, '').toLowerCase();

    for (const d of dungeonsData) {
        if (d && d.rareItem && d.rareItem.name) {
            const dCleanName = d.rareItem.name.replace(/\s+/g, '').toLowerCase();
            if (dCleanName === cleanName) {
                return d.rareItem;
            }
        }
    }

    const allShopItems = [
        ...(shopData.weapon || []),
        ...(shopData.armor || []),
        ...(shopData.accessory || [])
    ];
    for (const item of allShopItems) {
        if (item && item.name) {
            const sCleanName = item.name.replace(/\s+/g, '').toLowerCase();
            if (sCleanName === cleanName) {
                return item;
            }
        }
    }
    return null;
}

// [공통 경험치 요구량 계산 공식 유틸리티]
function getRequiredExp(level) {
    return Math.floor(100 * Math.pow(level, 1.5));
}

// 캐릭터 장비 스펙 보너스 재정산 연산
function recalculateCharacterEquipmentBonus(char) {
    char.bonusStr = 0; 
    char.bonusAgi = 0; 
    char.bonusVit = 0; 
    char.bonusInt = 0; 
    char.bonusSpd = 0;
    
    const slots = [char.equippedWeapon, char.equippedArmor, char.equippedAccessory].filter(Boolean);

    slots.forEach(name => {
        const matchedItem = findItemByName(name);
        if (matchedItem && matchedItem.stats) {
            if (matchedItem.stats.bonusStr) char.bonusStr += matchedItem.stats.bonusStr;
            if (matchedItem.stats.bonusAgi) char.bonusAgi += matchedItem.stats.bonusAgi;
            if (matchedItem.stats.bonusVit) char.bonusVit += matchedItem.stats.bonusVit;
            if (matchedItem.stats.bonusInt) char.bonusInt += matchedItem.stats.bonusInt;
            if (matchedItem.stats.bonusSpd) char.bonusSpd += matchedItem.stats.bonusSpd;
        }
    });
}

module.exports = {
    findItemByName,
    getRequiredExp,
    recalculateCharacterEquipmentBonus
};