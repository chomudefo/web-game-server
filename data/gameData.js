// [마스터 스킬 트리 데이터베이스]
const skillTree = {
    attack: [
        { id: 'atk1', name: "공격력 강화", type: 'passive', effect: 'atkUp10', req: { str: 20 } },
        { id: 'atk2', name: "강격", type: 'active1', power: 1.5, req: { str: 40, prev: 'atk1' } },
        { id: 'atk3', name: "대지가르기", type: 'active2', power: 2.0, req: { str: 80, prev: 'atk2' } },
        { id: 'atk4', name: "분노의 파멸참", type: 'ultimate', power: 2.5, req: { str: 120, prev: 'atk3' } }
    ],
    speed: [
        { id: 'spd1', name: "잔상효과", type: 'passive', effect: 'spdUp10', req: { agi: 40 } },
        { id: 'spd2', name: "이연격", type: 'active1', power: 1.3, req: { agi: 80, prev: 'spd1' } },
        { id: 'spd3', name: "신속의춤", type: 'active2', effect: 'speedBuff', req: { agi: 100, prev: 'spd2' } },
        { id: 'spd4', name: "환영암살참", type: 'ultimate', power: 2.2, req: { agi: 140, prev: 'spd3' } }
    ],
    defense: [
        { id: 'def1', name: "강철의요새", type: 'passive', effect: 'dmgRed20', req: { vit: 40 } },
        { id: 'def2', name: "도발의방패", type: 'active1', power: 1.0, req: { vit: 70, prev: 'def1' } },
        { id: 'def3', name: "방벽구축", type: 'active2', effect: 'shieldBuff', req: { vit: 100, prev: 'def2' } },
        { id: 'def4', name: "성벽의 수호자", type: 'ultimate', power: 1.0, req: { vit: 140, prev: 'def3' } }
    ],
    magic: [
        { id: 'mag1', name: "마력화살", type: 'active1', power: 1.3, req: { int: 40 } },
        { id: 'mag2', name: "화염폭발", type: 'active2', power: 1.6, req: { int: 90, prev: 'mag1' } },
        { id: 'mag3', name: "메테오 스트라이크", type: 'ultimate', power: 2.6, req: { int: 140, prev: 'mag2' } }
    ],
    heal: [
        { id: 'heal1', name: "치유의 오라", type: 'passive', effect: 'healPassive', req: { int: 30, vit: 30 } },
        { id: 'heal2', name: "기도의 빛", type: 'active1', power: 1.2, req: { int: 70, prev: 'heal1' } },
        { id: 'heal3', name: "여신의 가호", type: 'active2', effect: 'healBuff', req: { int: 80, prev: 'heal2' } },
        { id: 'heal4', name: "구원의 찬가", type: 'ultimate', power: 2.0, req: { int: 110, vit: 80, prev: 'heal3' } }
    ]
};

// [마스터 영지 데이터베이스]
const territoriesData = [
    { id: 1, name: "풍요로운 평원", tax: 2000 }, 
    { id: 2, name: "고요한 달빛 숲", tax: 3000 }, 
    { id: 3, name: "작열하는 용암 지대", tax: 4000 }, 
    { id: 4, name: "얼어붙은 북풍의 요새", tax: 5000 }, 
    { id: 5, name: "버려진 고대 왕국", tax: 6000 }
];

// [NPC 능력치 템플릿]
const npcTemplates = {
    1: { name: "평원의 골렘대장", level: 15, str: 20, vit: 20, int: 5, spd: 12, agi: 15 },
    2: { name: "달빛숲의 수호대장 엘프", level: 30, str: 32, vit: 25, int: 15, spd: 22, agi: 35 },
    3: { name: "지옥 화염 악마구울", level: 45, str: 54, vit: 48, int: 25, spd: 18, agi: 38 },
    4: { name: "서리한한한 얼음골렘", level: 60, str: 72, vit: 80, int: 35, spd: 20, agi: 45 },
    5: { name: "리치왕의 언데드 정예장군", level: 80, str: 110, vit: 100, int: 70, spd: 32, agi: 80 }
};

// [개인 던전 토벌 구역 10단계 마스터 카탈로그 및 경제 밸런스 가격 시트]
const dungeonsData = [
    { 
        id: 'd1', 
        name: "초기 던전 (여우굴) [Lv.1~10]", 
        costStamina: 10, 
        rewardGold: 300, 
        rewardExp: 110, 
        monster: { 
            name: "붉은 여우", 
            level: 3, 
            str: 10, vit: 10, int: 5, spd: 10, agi: 10, 
            bonusStr: 2, bonusVit: 2, bonusSpd: 2, bonusAgi: 1, 
            equippedSkills: { passive: null, active1: null, active2: null, ultimate: null } 
        }, 
        rareItem: { 
            id: 101, 
            name: "여우 가죽 반지", 
            type: "accessory", 
            price: 500, 
            stats: { bonusSpd: 6, bonusAgi: 4 } 
        } 
    },
    { 
        id: 'd2', 
        name: "고블린 탄광 [Lv.11~20]", 
        costStamina: 15, 
        rewardGold: 600, 
        rewardExp: 600, 
        monster: { 
            name: "고블린 전사", 
            level: 12, 
            str: 35, vit: 35, int: 15, spd: 25, agi: 25, 
            bonusStr: 4, bonusVit: 4, bonusSpd: 3, bonusAgi: 2, 
            equippedSkills: { passive: null, active1: 'atk2', active2: null, ultimate: null } 
        }, 
        rareItem: { 
            id: 102, 
            name: "녹슨 철퇴", 
            type: "weapon", 
            price: 1000, 
            stats: { bonusStr: 16 } 
        } 
    },
    { 
        id: 'd3', 
        name: "사막의 피라미드 [Lv.21~30]", 
        costStamina: 20, 
        rewardGold: 1200, 
        rewardExp: 1250, 
        monster: { 
            name: "미라 수호자", 
            level: 22, 
            str: 55, vit: 65, int: 25, spd: 45, agi: 45, 
            bonusStr: 6, bonusVit: 6, bonusSpd: 3, bonusAgi: 3, 
            equippedSkills: { passive: null, active1: 'def2', active2: null, ultimate: null } 
        }, 
        rareItem: { 
            id: 103, 
            name: "파라오의 갑옷", 
            type: "armor", 
            price: 2500, 
            stats: { bonusVit: 20 } 
        } 
    },
    { 
        id: 'd4', 
        name: "저주받은 숲 [Lv.31~40]", 
        costStamina: 25, 
        rewardGold: 1800, 
        rewardExp: 2070, 
        monster: { 
            name: "타락한 엔트", 
            level: 32, 
            str: 75, vit: 95, int: 55, spd: 55, agi: 55, 
            bonusStr: 8, bonusVit: 8, bonusSpd: 4, bonusAgi: 3, 
            equippedSkills: { passive: 'heal1', active1: null, active2: 'heal3', ultimate: null } 
        }, 
        rareItem: { 
            id: 104, 
            name: "나무 정령의 반지", 
            type: "accessory", 
            price: 3500, 
            stats: { bonusSpd: 16, bonusAgi: 12 } 
        } 
    },
    { 
        id: 'd5', 
        name: "고대 기사의 분묘 [Lv.41~50]", 
        costStamina: 30, 
        rewardGold: 2500, 
        rewardExp: 3020, 
        monster: { 
            name: "데스 나이트", 
            level: 42, 
            str: 125, vit: 115, int: 35, spd: 80, agi: 80, 
            bonusStr: 10, bonusVit: 10, bonusSpd: 5, bonusAgi: 4, 
            equippedSkills: { passive: 'atk1', active1: 'atk3', active2: null, ultimate: null } 
        }, 
        rareItem: { 
            id: 105, 
            name: "망령 기사의 대검", 
            type: "weapon", 
            price: 5000, 
            stats: { bonusStr: 40 } 
        } 
    },
    { 
        id: 'd6', 
        name: "정령의 호수 [Lv.51~60]", 
        costStamina: 35, 
        rewardGold: 3500, 
        rewardExp: 4080, 
        monster: { 
            name: "수정 골렘", 
            level: 52, 
            str: 105, vit: 180, int: 80, spd: 85, agi: 85, 
            bonusStr: 12, bonusVit: 12, bonusSpd: 6, bonusAgi: 5, bonusInt: 2, 
            equippedSkills: { passive: 'def1', active1: 'def2', active2: 'def3', ultimate: null } 
        }, 
        rareItem: { 
            id: 106, 
            name: "정령의 흉갑", 
            type: "armor", 
            price: 7000, 
            stats: { bonusVit: 48 } 
        } 
    },
    { 
        id: 'd7', 
        name: "고요한 지하 신전 [Lv.61~70]", 
        costStamina: 40, 
        rewardGold: 5000, 
        rewardExp: 5240, 
        monster: { 
            name: "지옥 사냥개", 
            level: 62, 
            str: 135, vit: 130, int: 70, spd: 150, agi: 150, 
            bonusStr: 14, bonusVit: 14, bonusSpd: 7, bonusAgi: 6, bonusInt: 2, 
            equippedSkills: { passive: 'spd1', active1: 'spd2', active2: 'spd3', ultimate: null } 
        }, 
        rareItem: { 
            id: 107, 
            name: "암흑 사냥꾼의 반지", 
            type: "accessory", 
            price: 10000, 
            stats: { bonusSpd: 28, bonusAgi: 24, bonusInt: 8 } 
        } 
    },
    { 
        id: 'd8', 
        name: "악마의 요새 [Lv.71~80]", 
        costStamina: 45, 
        rewardGold: 7000, 
        rewardExp: 6500, 
        monster: { 
            name: "타락 도살자", 
            level: 72, 
            str: 235, vit: 190, int: 70, spd: 120, agi: 120, 
            bonusStr: 16, bonusVit: 16, bonusSpd: 8, bonusAgi: 7, bonusInt: 3, 
            equippedSkills: { passive: 'atk1', active1: 'atk2', active2: 'atk3', ultimate: null } 
        }, 
        rareItem: { 
            id: 108, 
            name: "지옥불 학살도", 
            type: "weapon", 
            price: 15000, 
            stats: { bonusStr: 64 } 
        } 
    },
    { 
        id: 'd9', 
        name: "불타는 하늘 계곡 [Lv.81~90]", 
        costStamina: 50, 
        rewardGold: 10000, 
        rewardExp: 7840, 
        monster: { 
            name: "심연의 와이번", 
            level: 82, 
            str: 150, vit: 180, int: 225, spd: 140, agi: 140, 
            bonusStr: 20, bonusVit: 20, bonusSpd: 9, bonusAgi: 8, bonusInt: 3, 
            equippedSkills: { passive: 'spd1', active1: 'mag1', active2: 'mag2', ultimate: 'spd4' } 
        }, 
        rareItem: { 
            id: 109, 
            name: "와이번 비늘 로브", 
            type: "armor", 
            price: 22000, 
            stats: { bonusVit: 80 } 
        } 
    },
    { 
        id: 'd10', 
        name: "드래곤의 둥지 [Lv.91~100]", 
        costStamina: 60, 
        rewardGold: 15000, 
        rewardExp: 9260, 
        monster: { 
            name: "레드 드래곤", 
            level: 95, 
            str: 245, vit: 250, int: 170, spd: 150, agi: 150, 
            bonusStr: 24, bonusVit: 24, bonusSpd: 10, bonusAgi: 9, bonusInt: 5, 
            equippedSkills: { passive: 'heal1', active1: 'mag1', active2: 'mag2', ultimate: 'mag3' } 
        }, 
        rareItem: { 
            id: 110, 
            name: "용비늘 목걸이", 
            type: "accessory", 
            price: 30000, 
            stats: { bonusSpd: 40, bonusAgi: 36, bonusInt: 20 } 
        } 
    }
];

// 상점 아이템 마스터 카탈로그
const shopData = {
    weapon: [
        { id: "w1", name: "견습 기사의 롱소드", type: "weapon", price: 1000, stats: { bonusStr: 4 } },
        { id: "w2", name: "견습 무사의 녹슨 철퇴", type: "weapon", price: 2400, stats: { bonusStr: 8 } },
        { id: "w3", name: "용병의 정련된 철검", type: "weapon", price: 6000, stats: { bonusStr: 12 } },
        { id: "w4", name: "강철 그레이트소드", type: "weapon", price: 10800, stats: { bonusStr: 16 } },
        { id: "w5", name: "고대 병사의 장검", type: "weapon", price: 17500, stats: { bonusStr: 20 } },
        { id: "w6", name: "정교한 미스릴 롱소드", type: "weapon", price: 28000, stats: { bonusStr: 24 } },
        { id: "w7", name: "파괴의 양손도끼", type: "weapon", price: 42500, stats: { bonusStr: 28 } },
        { id: "w8", name: "지옥불 미스릴 소드", type: "weapon", price: 63000, stats: { bonusStr: 32 } },
        { id: "w9", name: "룬 새겨진 마검", type: "weapon", price: 95000, stats: { bonusStr: 40 } },
        { id: "w10", name: "빛나는 아스칼론", type: "weapon", price: 150000, stats: { bonusStr: 48 } }
    ],
    armor: [
        { id: "a1", name: "훈련병 가죽 가슴보호대", type: "armor", price: 1000, stats: { bonusVit: 4 } },
        { id: "a2", name: "강화 기사의 가죽보호대", type: "armor", price: 2400, stats: { bonusVit: 8 } },
        { id: "a3", name: "가드 패트롤 철제 흉갑", type: "armor", price: 6000, stats: { bonusVit: 12 } },
        { id: "a4", name: "정예병 훈련용 사슬 갑옷", type: "armor", price: 10800, stats: { bonusVit: 16 } },
        { id: "a5", name: "정교한 강철 플레이트", type: "armor", price: 17500, stats: { bonusVit: 20 } },
        { id: "a6", name: "수호대의 미스릴 플레이트", type: "armor", price: 28000, stats: { bonusVit: 24 } },
        { id: "a7", name: "대륙 거인의 가슴보호대", type: "armor", price: 42500, stats: { bonusVit: 28 } },
        { id: "a8", name: "정예 기사의 헤비 중갑", type: "armor", price: 63000, stats: { bonusVit: 32 } },
        { id: "a9", name: "국왕 친위대 도금 갑옷", type: "armor", price: 100000, stats: { bonusVit: 40 } },
        { id: "a10", name: "영광의 팔라딘 아머", type: "armor", price: 150000, stats: { bonusVit: 48 } }
    ],
    accessory: [
        { id: "ac1", name: "바람의 철제 귀걸이", type: "accessory", price: 1000, stats: { bonusSpd: 3, bonusAgi: 2 } },
        { id: "ac2", name: "대지의 청동 반지", type: "accessory", price: 2400, stats: { bonusSpd: 5, bonusAgi: 3 } },
        { id: "ac3", name: "순발의 은빛 팔찌", type: "accessory", price: 6000, stats: { bonusSpd: 6, bonusAgi: 5 } },
        { id: "ac4", name: "사냥꾼의 미스릴 반지", type: "accessory", price: 10800, stats: { bonusSpd: 8, bonusAgi: 6 } },
        { id: "ac5", name: "신비한 지혜의 마법 부적", type: "accessory", price: 17500, stats: { bonusSpd: 10, bonusAgi: 8 } },
        { id: "ac6", name: "대정령의 미스릴 벨트", type: "accessory", price: 28000, stats: { bonusSpd: 12, bonusAgi: 10, bonusInt: 3 } },
        { id: "ac7", name: "심연의 룬 마력 구슬", type: "accessory", price: 42500, stats: { bonusSpd: 14, bonusAgi: 12, bonusInt: 4 } },
        { id: "ac8", name: "드래곤의 눈빛 귀걸이", type: "accessory", price: 63000, stats: { bonusSpd: 16, bonusAgi: 14, bonusInt: 5 } },
        { id: "ac9", name: "고대 황실 군주의 인장", type: "accessory", price: 100000, stats: { bonusSpd: 18, bonusAgi: 16, bonusInt: 6 } },
        { id: "ac10", name: "천상의 신성 보석 목걸이", type: "accessory", price: 150000, stats: { bonusSpd: 20, bonusAgi: 18, bonusInt: 10 } }
    ]
};

module.exports = {
    skillTree,
    territoriesData,
    npcTemplates,
    dungeonsData,
    shopData
};