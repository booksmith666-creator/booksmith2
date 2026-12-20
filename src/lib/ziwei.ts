import { astro} from 'iztro';

export type Gender = '男' | '女';
export type CalendarType = 'solar' | 'lunar';
export type ScopeMode = 'natal' | 'decadal' | 'yearly';

export interface BirthInput {
name: string;
gender: Gender;
calendar: CalendarType;
/** YYYY-MM-DD，依 calendar 為公曆或農曆日期 */
date: string;
/** HH:MM 精確出生時間 */
clock: string;
isLeapMonth: boolean;
fixLeap: boolean;
}

export const DEFAULT_INPUT: BirthInput = {
name: '範例命盤',
gender: '男',
calendar: 'solar',
date: '1990-05-15',
clock: '08:30',
isLeapMonth: false,
fixLeap: true,
};

/**
* 精確時間 → iztro 時辰索引（0=早子時 00:00–01:00，1=丑時，…，11=亥時，12=晚子時 23:00–24:00）。
* 晚子時由引擎依其口徑處理（探測結果：晚子時農曆日進一日）。
*/
export function timeIndexFromClock(clock: string): number {
const m = /^(\d{1,2}):(\d{2})$/.exec(clock.trim());
if (!m) throw new Error('出生時間格式不正確，請輸入 HH:MM。');
const hour = Number(m[1]);
const minute = Number(m[2]);
if (hour > 23 || minute > 59) throw new Error('出生時間超出範圍，請確認時與分。');
if (hour === 23) return 12; // 晚子時
if (hour === 0) return 0; // 早子時
return Math.floor((hour + 1) / 2);
}

export const TIME_LABELS = [
'早子時 00:00–01:00', '丑時 01:00–03:00', '寅時 03:00–05:00', '卯時 05:00–07:00',
'辰時 07:00–09:00', '巳時 09:00–11:00', '午時 11:00–13:00', '未時 13:00–15:00',
'申時 15:00–17:00', '酉時 17:00–19:00', '戌時 19:00–21:00', '亥時 21:00–23:00',
'晚子時 23:00–24:00',
] as const;

/** iztro palaces 陣列順序：index 0 = 寅宮，依地支順序遞增。 */
export const BRANCHES_FROM_YIN = ['寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥', '子', '丑'] as const;

/** 傳統 4×4 方盤座標（row/col 皆 1 起）：巳午未申／辰·酉／卯·戌／寅丑子亥，中央 2×2 為命盤資訊。 */
export const BRANCH_GRID: Record<string, { row: number; col: number}> = {
巳: { row: 1, col: 1}, 午: { row: 1, col: 2}, 未: { row: 1, col: 3}, 申: { row: 1, col: 4},
辰: { row: 2, col: 1}, 酉: { row: 2, col: 4},
卯: { row: 3, col: 1}, 戌: { row: 3, col: 4},
寅: { row: 4, col: 1}, 丑: { row: 4, col: 2}, 子: { row: 4, col: 3}, 亥: { row: 4, col: 4},
};

export interface SanFang {
target: number;
opposite: number;
/** 三合兩宮（+4、+8） */
trines: [number, number];
all: number[];
}

/** 三方四正：本宮、對宮（+6）、三合兩宮（+4、+8），以寅起序的宮位索引計算。 */
export function sanFangSiZheng(index: number): SanFang {
const mod = (n: number) => ((n % 12) + 12) % 12;
const target = mod(index);
const opposite = mod(target + 6);
const trines: [number, number] = [mod(target + 4), mod(target + 8)];
return { target, opposite, trines, all: [target, opposite,...trines]};
}

export type Astrolabe = ReturnType<typeof astro.bySolar>;
export type Palace = Astrolabe['palaces'][number];

export function buildChart(input: BirthInput): Astrolabe {
if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) throw new Error('出生日期格式不正確，請選擇日期。');
const [y, mo, d] = input.date.split('-').map(Number);
if (y < 1900 || y > 2100) throw new Error('出生年份請介於 1900–2100 之間。');
if (mo < 1 || mo > 12 || d < 1 || d > 31) throw new Error('出生日期不正確，請確認月與日。');
if (input.calendar === 'solar') {
const dt = new Date(Date.UTC(y, mo - 1, d));
if (dt.getUTCFullYear()!== y || dt.getUTCMonth()!== mo - 1 || dt.getUTCDate()!== d) {
throw new Error('這個公曆日期不存在（例如 2 月 30 日），請重新確認。');
}
}
const timeIndex = timeIndexFromClock(input.clock);
try {
return input.calendar === 'solar'
? astro.bySolar(input.date, timeIndex, input.gender, input.fixLeap, 'zh-TW')
: astro.byLunar(input.date, timeIndex, input.gender, input.isLeapMonth, input.fixLeap, 'zh-TW');
} catch {
throw new Error('排盤失敗：日期可能不存在（農曆該月無此日或無閏月），請確認後再試。');
}
}

export const MUTAGEN_LABELS = ['祿', '權', '科', '忌'] as const;

export interface ScopeOverlay {
/** 每個本命宮位（依 index）在此運限層的宮名 */
palaceNames: string[];
/** 每個本命宮位上的運限四化徽章：星名 + 化別 */
mutagensByPalace: { star: string; label: string}[][];
/** 每個本命宮位上的運限流耀（運/流字頭星） */
scopeStarsByPalace: string[][];
stemBranch: string;
mutagenSummary: string;
}

/**
* 運限疊加：iztro horoscope(date) 回傳 decadal/yearly，
* palaceNames 與 palaces 同序（寅起），mutagen 為 [祿,權,科,忌] 四顆星名，
* stars 為各宮流耀。將四化星定位回其所在本命宮位顯示徽章。
*/
export function scopeOverlay(chart: Astrolabe, mode: Exclude<ScopeMode, 'natal'>, year: number): ScopeOverlay {
const horo = chart.horoscope(`${year}-6-1`, 6);
const item = mode === 'decadal'? horo.decadal: horo.yearly;
const starPalace = new Map<string, number>();
for (const p of chart.palaces) {
for (const s of [...p.majorStars,...p.minorStars,...p.adjectiveStars]) {
if (!starPalace.has(s.name)) starPalace.set(s.name, p.index);
}
}
const mutagensByPalace: ScopeOverlay['mutagensByPalace'] = chart.palaces.map(() => []);
item.mutagen.forEach((star, i) => {
const idx = starPalace.get(star);
if (idx!== undefined) mutagensByPalace[idx].push({ star, label: MUTAGEN_LABELS[i]});
});
return {
palaceNames: [...item.palaceNames],
mutagensByPalace,
scopeStarsByPalace: chart.palaces.map((_, i) => (item.stars?.[i]?? []).map((s) => s.name)),
stemBranch: `${item.heavenlyStem}${item.earthlyBranch}`,
mutagenSummary: item.mutagen.map((s, i) => `${s}化${MUTAGEN_LABELS[i]}`).join('、'),
};
}

/** 結構化命盤文字，供複製貼給 AI 分析。 */
export function chartToText(input: BirthInput, chart: Astrolabe, mode: ScopeMode, year: number): string {
const lines: string[] = [];
lines.push(`「紫微斗數命盤」${input.name || '未命名'}（${input.gender}）`);
lines.push(`公曆：${chart.solarDate} ${input.clock}（${chart.time} ${chart.timeRange}）`);
lines.push(`農曆：${chart.lunarDate}；干支：${chart.chineseDate}`);
lines.push(`五行局：${chart.fiveElementsClass}；命主：${chart.soul}；身主：${chart.body}；生肖：${chart.zodiac}；星座：${chart.sign}`);
lines.push(`命宮地支：${chart.earthlyBranchOfSoulPalace}；身宮地支：${chart.earthlyBranchOfBodyPalace}`);
lines.push('排盤口徑：iztro 引擎、三合派呈現、四化依引擎預設表。');
lines.push('');
const starText = (p: Palace) => {
const fmt = (s: Palace['majorStars'][number]) =>
`${s.name}${s.brightness? `(${s.brightness})`: ''}${s.mutagen? `[生年化${s.mutagen}]`: ''}`;
const parts = [
p.majorStars.length? `主星：${p.majorStars.map(fmt).join('、')}`: '主星：無（空宮）',
p.minorStars.length? `輔星：${p.minorStars.map(fmt).join('、')}`: '',
p.adjectiveStars.length? `雜曜：${p.adjectiveStars.map(fmt).join('、')}`: '',
].filter(Boolean);
return parts.join('；');
};
// 依宮名順序（命宮起）輸出，方便閱讀
const soul = chart.palaces.find((p) => p.name === '命宮');
const ordered = soul
? Array.from({ length: 12}, (_, i) => chart.palaces[(soul.index - i + 12) % 12])
: chart.palaces;
for (const p of ordered) {
const marks = [p.isBodyPalace? '身宮': '', p.isOriginalPalace? '來因宮': ''].filter(Boolean).join('/');
lines.push(
`${p.name}（${p.heavenlyStem}${p.earthlyBranch}${marks? `・${marks}`: ''}）大限${p.decadal.range[0]}–${p.decadal.range[1]}歲 小限${p.ages.join(',')}`,
);
lines.push(` ${starText(p)}`);
lines.push(` 長生十二神：${p.changsheng12}；博士：${p.boshi12}；將前：${p.jiangqian12}；歲前：${p.suiqian12}`);
const sf = sanFangSiZheng(p.index);
const sfNames = sf.all.map((i) => chart.palaces[i].name).join('、');
lines.push(` 三方四正：${sfNames}`);
}
if (mode!== 'natal') {
const ov = scopeOverlay(chart, mode, year);
lines.push('');
lines.push(`「${mode === 'decadal' ? '大限' : '流年'} ${year}」干支：${ov.stemBranch}；四化：${ov.mutagenSummary}`);
chart.palaces.forEach((p, i) => {
lines.push(` 本命${p.name}（${p.earthlyBranch}）= ${mode === 'decadal'? '大限': '流年'}${ov.palaceNames[i]}`);
});
}
lines.push('');
lines.push('（本命盤僅供參考與娛樂，不構成任何決策建議。）');
return lines.join('\n');
}
