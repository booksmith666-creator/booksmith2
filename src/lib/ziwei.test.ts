import { describe, expect, it } from 'vitest';
import {
  BRANCHES_FROM_YIN, BRANCH_GRID, DEFAULT_INPUT,
  buildChart, chartToText, sanFangSiZheng, scopeOverlay, timeIndexFromClock,
} from './ziwei';

describe('時辰換算（含早/晚子）', () => {
  it.each([
    ['00:00', 0], ['00:59', 0], ['01:00', 1], ['02:59', 1], ['03:00', 2],
    ['08:30', 4], ['12:59', 6], ['13:00', 7], ['22:59', 11], ['23:00', 12], ['23:59', 12],
  ])('%s → 索引 %i', (clock, idx) => expect(timeIndexFromClock(clock)).toBe(idx));
  it('格式錯誤拋出友善訊息', () => {
    expect(() => timeIndexFromClock('25:00')).toThrow(/超出範圍/);
    expect(() => timeIndexFromClock('abc')).toThrow(/格式/);
  });
});

describe('宮位地支座標（4×4 方盤）', () => {
  it('第一列巳午未申、第四列寅丑子亥', () => {
    expect(['巳', '午', '未', '申'].map((b) => BRANCH_GRID[b])).toEqual([
      { row: 1, col: 1 }, { row: 1, col: 2 }, { row: 1, col: 3 }, { row: 1, col: 4 },
    ]);
    expect(['寅', '丑', '子', '亥'].map((b) => BRANCH_GRID[b])).toEqual([
      { row: 4, col: 1 }, { row: 4, col: 2 }, { row: 4, col: 3 }, { row: 4, col: 4 },
    ]);
    expect(BRANCH_GRID['辰']).toEqual({ row: 2, col: 1 });
    expect(BRANCH_GRID['酉']).toEqual({ row: 2, col: 4 });
    expect(BRANCH_GRID['卯']).toEqual({ row: 3, col: 1 });
    expect(BRANCH_GRID['戌']).toEqual({ row: 3, col: 4 });
  });
  it('十二地支座標不重複且不佔中央 2×2', () => {
    const cells = Object.values(BRANCH_GRID).map((g) => `${g.row},${g.col}`);
    expect(new Set(cells).size).toBe(12);
    for (const g of Object.values(BRANCH_GRID)) {
      expect(g.row === 2 || g.row === 3 ? g.col === 1 || g.col === 4 : true).toBe(true);
    }
  });
});

describe('三方四正', () => {
  it('本宮/對宮(+6)/三合(+4,+8)，且互為三方', () => {
    for (let i = 0; i < 12; i++) {
      const sf = sanFangSiZheng(i);
      expect(new Set(sf.all).size).toBe(4);
      expect(sf.opposite).toBe((i + 6) % 12);
      expect(sf.trines).toEqual([(i + 4) % 12, (i + 8) % 12]);
      // 三合宮的三方四正包含本宮
      expect(sanFangSiZheng(sf.trines[0]).all).toContain(i);
      expect(sanFangSiZheng(sf.opposite).all).toContain(i);
    }
  });
  it('與 iztro surroundedPalaces 一致（範例命盤命宮）', () => {
    const chart = buildChart(DEFAULT_INPUT);
    const soul = chart.palace('命宮')!;
    const sf = sanFangSiZheng(soul.index);
    const names = sf.all.map((i) => chart.palaces[i].name).sort();
    const engine = chart.surroundedPalaces('命宮');
    expect(names).toEqual([engine.target.name, engine.opposite.name, engine.wealth.name, engine.career.name].sort());
    expect(names).toEqual(['命宮', '官祿', '遷移', '財帛'].sort());
  });
});

describe('iztro 固定範例（1990-05-15 08:30 男，實測值）', () => {
  const chart = buildChart(DEFAULT_INPUT);
  it('基本盤面欄位', () => {
    expect(chart.lunarDate).toBe('一九九〇年四月廿一');
    expect(chart.chineseDate).toBe('庚午 辛巳 庚辰 庚辰');
    expect(chart.time).toBe('辰時');
    expect(chart.fiveElementsClass).toBe('火六局');
    expect(chart.soul).toBe('巨門');
    expect(chart.body).toBe('火星');
    expect(chart.earthlyBranchOfSoulPalace).toBe('丑');
    expect(chart.earthlyBranchOfBodyPalace).toBe('酉');
  });
  it('命宮主星與生年四化落宮', () => {
    const soul = chart.palace('命宮')!;
    expect(soul.heavenlyStem + soul.earthlyBranch).toBe('己丑');
    expect(soul.majorStars.map((s) => s.name)).toEqual(['天機']);
    expect(soul.majorStars[0].brightness).toBe('陷');
    expect(soul.decadal.range).toEqual([6, 15]);
    const mutagens = chart.palaces.flatMap((p) =>
      [...p.majorStars, ...p.minorStars].filter((s) => s.mutagen).map((s) => `${s.name}化${s.mutagen}@${p.name}`));
    expect(mutagens.sort()).toEqual(['天同化忌@財帛', '太陰化科@福德', '太陽化祿@夫妻', '武曲化權@子女'].sort());
  });
  it('palaces 依寅起序、身宮/來因宮標示', () => {
    expect(chart.palaces.map((p) => p.earthlyBranch)).toEqual([...BRANCHES_FROM_YIN]);
    expect(chart.palaces.find((p) => p.isBodyPalace)?.name).toBe('財帛');
    expect(chart.palaces.find((p) => p.isOriginalPalace)?.name).toBe('田宅');
  });
  it('農曆輸入與公曆同盤', () => {
    const lunar = buildChart({ ...DEFAULT_INPUT, calendar: 'lunar', date: '1990-04-21' });
    expect(lunar.solarDate).toBe('1990-5-15');
    expect(lunar.palace('命宮')!.majorStars.map((s) => s.name)).toEqual(['天機']);
  });
  it('晚子時農曆日進一日（引擎口徑）', () => {
    const late = buildChart({ ...DEFAULT_INPUT, clock: '23:30' });
    expect(late.time).toBe('晚子時');
    expect(late.lunarDate).toBe('一九九〇年四月廿二');
    const early = buildChart({ ...DEFAULT_INPUT, clock: '00:30' });
    expect(early.time).toBe('早子時');
    expect(early.lunarDate).toBe('一九九〇年四月廿一');
  });
  it('不存在的公曆日期給友善錯誤', () => {
    expect(() => buildChart({ ...DEFAULT_INPUT, date: '1990-02-30' })).toThrow(/不存在/);
  });
});

describe('運限疊加（2026，實測值）', () => {
  const chart = buildChart(DEFAULT_INPUT);
  it('流年：丙午、天同祿/天機權/文昌科/廉貞忌，流年命宮在本命僕役', () => {
    const ov = scopeOverlay(chart, 'yearly', 2026);
    expect(ov.stemBranch).toBe('丙午');
    expect(ov.mutagenSummary).toBe('天同化祿、天機化權、文昌化科、廉貞化忌');
    const mingIdx = ov.palaceNames.indexOf('命宮');
    expect(chart.palaces[mingIdx].name).toBe('僕役');
    // 天機在本命命宮，流年化權徽章應落在命宮
    const soul = chart.palace('命宮')!;
    expect(ov.mutagensByPalace[soul.index]).toContainEqual({ star: '天機', label: '權' });
  });
  it('大限：2026 在田宅大限（庚辰），太陽祿/武曲權/太陰科/天同忌', () => {
    const ov = scopeOverlay(chart, 'decadal', 2026);
    expect(ov.stemBranch).toBe('庚辰');
    expect(ov.mutagenSummary).toBe('太陽化祿、武曲化權、太陰化科、天同化忌');
    const mingIdx = ov.palaceNames.indexOf('命宮');
    expect(chart.palaces[mingIdx].name).toBe('田宅');
  });
  it('複製文字包含關鍵結構', () => {
    const text = chartToText(DEFAULT_INPUT, chart, 'yearly', 2026);
    expect(text).toContain('五行局：火六局');
    expect(text).toContain('命宮（己丑）');
    expect(text).toContain('三方四正');
    expect(text).toContain('流年 2026');
  });
});
