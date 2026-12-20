import { useEffect, useMemo, useState } from 'react';
import {
  BRANCH_GRID, DEFAULT_INPUT, MUTAGEN_LABELS, TIME_LABELS,
  buildChart, chartToText, sanFangSiZheng, scopeOverlay, timeIndexFromClock,
  type BirthInput, type Palace, type ScopeMode,
} from './lib/ziwei';

const HISTORY_KEY = 'booksmith2-history-v1';
interface HistoryItem { id: string; savedAt: string; input: BirthInput }

function loadHistory(): HistoryItem[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const parsed = raw ? (JSON.parse(raw) as HistoryItem[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}

function MutagenBadge({ label }: { label: string }) {
  return <span className={`badge badge-${label}`}>{label}</span>;
}

function StarLine({ stars, kind }: { stars: Palace['majorStars']; kind: string }) {
  if (!stars.length) return null;
  return (
    <div className={`stars stars-${kind}`}>
      {stars.map((s) => (
        <span key={s.name} className="star">
          {s.name}
          {s.brightness ? <small className="brightness">{s.brightness}</small> : null}
          {s.mutagen ? <MutagenBadge label={s.mutagen} /> : null}
        </span>
      ))}
    </div>
  );
}

export default function App() {
  const [form, setForm] = useState<BirthInput>(DEFAULT_INPUT);
  const [input, setInput] = useState<BirthInput>(DEFAULT_INPUT);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<number | null>(null);
  const [mode, setMode] = useState<ScopeMode>('natal');
  const [year, setYear] = useState(2026);
  const [copied, setCopied] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>(loadHistory);

  const chartResult = useMemo(() => {
    try { return { chart: buildChart(input), err: '' }; }
    catch (e) { return { chart: null, err: e instanceof Error ? e.message : '排盤失敗' }; }
  }, [input]);
  const chart = chartResult.chart;

  // 預設選命宮
  useEffect(() => {
    if (chart) {
      const soul = chart.palaces.find((p) => p.name === '命宮');
      setSelected(soul ? soul.index : 0);
    }
  }, [chart]);

  const overlay = useMemo(() => {
    if (!chart || mode === 'natal') return null;
    try { return scopeOverlay(chart, mode, year); } catch { return null; }
  }, [chart, mode, year]);

  const sf = selected !== null ? sanFangSiZheng(selected) : null;
  const roleOf = (idx: number): string => {
    if (!sf) return '';
    if (idx === sf.target) return 'is-target';
    if (idx === sf.opposite) return 'is-opposite';
    if (sf.trines.includes(idx)) return 'is-trine';
    return 'is-dim';
  };

  // 三方四正連線：以宮位格中心（4×4 座標換算百分比）連本宮-對宮、本宮-三合兩宮
  const center = (idx: number) => {
    const branch = chart?.palaces[idx]?.earthlyBranch ?? '';
    const g = BRANCH_GRID[branch] ?? { row: 1, col: 1 };
    return { x: (g.col - 0.5) * 25, y: (g.row - 0.5) * 25 };
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      buildChart(form); // 先驗證，錯誤不覆蓋現有命盤
      setError('');
      setInput({ ...form });
    } catch (err) {
      setError(err instanceof Error ? err.message : '輸入有誤，請確認。');
    }
  };

  const saveHistory = () => {
    const item: HistoryItem = { id: `${Date.now()}`, savedAt: new Date().toLocaleString('zh-TW'), input };
    const next = [item, ...history].slice(0, 20);
    setHistory(next);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  };
  const deleteHistory = (id: string) => {
    const next = history.filter((h) => h.id !== id);
    setHistory(next);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  };

  const copyText = async () => {
    if (!chart) return;
    const text = chartToText(input, chart, mode, year);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text; document.body.appendChild(ta); ta.select();
      document.execCommand('copy'); ta.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const decadals = chart ? chart.decadalList() : [];
  const selPalace = chart && selected !== null ? chart.palaces[selected] : null;
  const formTimeLabel = (() => {
    try { return TIME_LABELS[timeIndexFromClock(form.clock)]; } catch { return '時間格式不正確'; }
  })();

  return (
    <div className="page">
      <header className="topbar no-print">
        <div>
          <h1>紫微斗數排盤</h1>
          <p className="subtitle">三合派呈現 · 本命十二宮 · 三方四正 · 大限／流年</p>
        </div>
        <div className="top-actions">
          <button type="button" onClick={copyText} disabled={!chart}>{copied ? '已複製 ✓' : '複製命盤文字'}</button>
          <button type="button" onClick={() => window.print()} disabled={!chart}>列印／存 PDF</button>
        </div>
      </header>

      <section className="panel no-print" aria-label="出生資料">
        <form onSubmit={submit} className="form">
          <label>姓名（選填）
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="例如：王小明" />
          </label>
          <label>性別
            <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value as BirthInput['gender'] })}>
              <option value="男">男</option><option value="女">女</option>
            </select>
          </label>
          <label>曆法
            <select value={form.calendar} onChange={(e) => setForm({ ...form, calendar: e.target.value as BirthInput['calendar'] })}>
              <option value="solar">公曆</option><option value="lunar">農曆</option>
            </select>
          </label>
          <label>{form.calendar === 'solar' ? '出生日期（公曆）' : '出生日期（農曆年月日）'}
            <input type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          </label>
          <label>出生時間
            <input type="time" required value={form.clock} onChange={(e) => setForm({ ...form, clock: e.target.value })} />
            <small className="hint">{formTimeLabel}</small>
          </label>
          {form.calendar === 'lunar' && (
            <label className="check">
              <input type="checkbox" checked={form.isLeapMonth} onChange={(e) => setForm({ ...form, isLeapMonth: e.target.checked })} />
              閏月出生
            </label>
          )}
          <label className="check" title="閏月前半月算上月、後半月算下月（引擎 fixLeap）">
            <input type="checkbox" checked={form.fixLeap} onChange={(e) => setForm({ ...form, fixLeap: e.target.checked })} />
            閏月修正（fixLeap）
          </label>
          <button type="submit" className="primary">排盤</button>
          <button type="button" onClick={saveHistory} disabled={!chart}>存入紀錄</button>
        </form>
        {(error || chartResult.err) && <p className="error" role="alert">{error || chartResult.err}</p>}
        {history.length > 0 && (
          <div className="history">
            <span>歷史紀錄：</span>
            {history.map((h) => (
              <span key={h.id} className="history-item">
                <button type="button" onClick={() => { setForm(h.input); setInput(h.input); setError(''); }}>
                  {h.input.name || '未命名'} {h.input.date} {h.input.clock}（{h.input.gender}）
                </button>
                <button type="button" aria-label="刪除紀錄" onClick={() => deleteHistory(h.id)}>✕</button>
              </span>
            ))}
          </div>
        )}
      </section>

      {chart && (
        <>
          <section className="modebar no-print" aria-label="運限切換">
            {([['natal', '本命'], ['decadal', '大限'], ['yearly', '流年']] as [ScopeMode, string][]).map(([m, label]) => (
              <button key={m} type="button" className={mode === m ? 'active' : ''} onClick={() => setMode(m)}>{label}</button>
            ))}
            {mode !== 'natal' && (
              <label className="year">年份
                <input type="number" min={1900} max={2200} value={year}
                  onChange={(e) => setYear(Math.min(2200, Math.max(1900, Number(e.target.value) || 2026)))} />
              </label>
            )}
            {overlay && (
              <span className="overlay-info">
                {mode === 'decadal' ? '大限' : '流年'} {year}（{overlay.stemBranch}）四化：{overlay.mutagenSummary}
              </span>
            )}
            <span className="legend">
              {MUTAGEN_LABELS.map((l) => <span key={l}><MutagenBadge label={l} />化{l}</span>)}
            </span>
          </section>

          <main className="layout">
            <section className="board-wrap" aria-label="命盤">
              <div className="board">
                {sf && (
                  <svg className="lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                    {[sf.opposite, ...sf.trines].map((idx) => {
                      const a = center(sf.target); const b = center(idx);
                      return <line key={idx} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />;
                    })}
                  </svg>
                )}
                {chart.palaces.map((p) => {
                  const g = BRANCH_GRID[p.earthlyBranch];
                  return (
                    <button
                      key={p.index} type="button"
                      className={`palace ${roleOf(p.index)} ${p.name === '命宮' ? 'is-soul' : ''}`}
                      style={{ gridRow: g.row, gridColumn: g.col }}
                      onClick={() => setSelected(p.index)}
                      aria-pressed={selected === p.index}
                    >
                      <span className="palace-head">
                        <span className="palace-name">{p.name}</span>
                        {p.isBodyPalace && <span className="mark">身</span>}
                        {p.isOriginalPalace && <span className="mark mark-orig">來因</span>}
                        <span className="ganzhi">{p.heavenlyStem}{p.earthlyBranch}</span>
                      </span>
                      {overlay && (
                        <span className="scope-name">
                          {mode === 'decadal' ? '限' : '年'}·{overlay.palaceNames[p.index]}
                          {overlay.mutagensByPalace[p.index].map((m) => (
                            <span key={m.label} className="scope-mutagen">{m.star}<MutagenBadge label={m.label} /></span>
                          ))}
                        </span>
                      )}
                      <StarLine stars={p.majorStars} kind="major" />
                      {p.majorStars.length === 0 && <span className="empty-palace">空宮</span>}
                      <StarLine stars={p.minorStars} kind="minor" />
                      <StarLine stars={p.adjectiveStars} kind="adj" />
                      {overlay && overlay.scopeStarsByPalace[p.index].length > 0 && (
                        <span className="scope-stars">{overlay.scopeStarsByPalace[p.index].join(' ')}</span>
                      )}
                      <span className="palace-foot">
                        <span>{p.changsheng12}</span>
                        <span>限 {p.decadal.range[0]}–{p.decadal.range[1]}</span>
                      </span>
                    </button>
                  );
                })}
                <div className="center">
                  <div className="center-name">{input.name || '未命名'}（{input.gender}）</div>
                  <dl>
                    <div><dt>公曆</dt><dd>{chart.solarDate} {input.clock}</dd></div>
                    <div><dt>農曆</dt><dd>{chart.lunarDate}</dd></div>
                    <div><dt>干支</dt><dd>{chart.chineseDate}</dd></div>
                    <div><dt>時辰</dt><dd>{chart.time} {chart.timeRange}</dd></div>
                    <div><dt>五行局</dt><dd>{chart.fiveElementsClass}</dd></div>
                    <div><dt>命主／身主</dt><dd>{chart.soul}／{chart.body}</dd></div>
                    <div><dt>命宮／身宮</dt><dd>{chart.earthlyBranchOfSoulPalace}宮／{chart.earthlyBranchOfBodyPalace}宮</dd></div>
                    <div><dt>生肖／星座</dt><dd>{chart.zodiac}／{chart.sign}</dd></div>
                  </dl>
                  {overlay && <div className="center-scope">{mode === 'decadal' ? '大限' : '流年'} {year} · {overlay.stemBranch}</div>}
                </div>
              </div>

              <div className="decadal-bar no-print" aria-label="大限區間">
                {decadals.map((d) => {
                  const midYear = Math.floor((d.yearRange[0] + d.yearRange[1]) / 2);
                  const active = year >= d.yearRange[0] && year <= d.yearRange[1] && mode !== 'natal';
                  return (
                    <button key={d.palaceName + d.ageRange[0]} type="button" className={active ? 'active' : ''}
                      title={`點選以 ${midYear} 年看流年`}
                      onClick={() => { setYear(midYear); setMode('yearly'); }}>
                      <strong>{d.palaceName}</strong>
                      <span>{d.ageRange[0]}–{d.ageRange[1]}歲</span>
                      <span>{d.yearRange[0]}–{d.yearRange[1]}</span>
                    </button>
                  );
                })}
              </div>
              <p className="hint no-print">點選任一宮位看三方四正（本宮、對宮、三合兩宮）；下方大限列點選跳至該大限中間年份看流年。</p>
            </section>

            {selPalace && sf && (
              <aside className="detail" aria-label="宮位詳情">
                <h2>{selPalace.name}（{selPalace.heavenlyStem}{selPalace.earthlyBranch}）
                  {selPalace.isBodyPalace && <span className="mark">身宮</span>}
                  {selPalace.isOriginalPalace && <span className="mark mark-orig">來因宮</span>}
                </h2>
                <DetailRow label="主星" stars={selPalace.majorStars} empty="無主星（空宮，宜借對宮參看）" />
                <DetailRow label="輔星" stars={selPalace.minorStars} />
                <DetailRow label="雜曜" stars={selPalace.adjectiveStars} />
                <p>長生十二神：{selPalace.changsheng12}｜博士：{selPalace.boshi12}｜將前：{selPalace.jiangqian12}｜歲前：{selPalace.suiqian12}</p>
                <p>大限：{selPalace.decadal.range[0]}–{selPalace.decadal.range[1]} 歲（{selPalace.decadal.heavenlyStem}{selPalace.decadal.earthlyBranch}）</p>
                <p>小限歲數：{selPalace.ages.join('、')}</p>
                {overlay && (
                  <p>{mode === 'decadal' ? '大限' : '流年'}宮名：{overlay.palaceNames[selPalace.index]}
                    {overlay.mutagensByPalace[selPalace.index].length > 0 &&
                      `；運限四化落此宮：${overlay.mutagensByPalace[selPalace.index].map((m) => `${m.star}化${m.label}`).join('、')}`}
                  </p>
                )}
                <h3>三方四正</h3>
                <ul className="sanfang">
                  {([
                    ['本宮', sf.target], ['對宮', sf.opposite],
                    ['三合', sf.trines[0]], ['三合', sf.trines[1]],
                  ] as [string, number][]).map(([role, idx]) => {
                    const p = chart.palaces[idx];
                    return (
                      <li key={role + idx}>
                        <button type="button" onClick={() => setSelected(idx)}>
                          <span className="role">{role}</span> {p.name}（{p.heavenlyStem}{p.earthlyBranch}）：
                          {p.majorStars.length
                            ? p.majorStars.map((s) => `${s.name}${s.brightness ?? ''}${s.mutagen ? `化${s.mutagen}` : ''}`).join('、')
                            : '空宮'}
                          {p.minorStars.length ? `；輔：${p.minorStars.map((s) => s.name).join('、')}` : ''}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </aside>
            )}
          </main>
        </>
      )}

      <footer className="footer">
        排盤引擎：iztro（MIT 授權）；三合派呈現，四化表依引擎預設。版式參考傳統方盤與常見專業排盤 App 的呈現方式。
        本程式僅供參考與娛樂，不構成醫療、財務或人生決策建議。
      </footer>
    </div>
  );
}

function DetailRow({ label, stars, empty }: { label: string; stars: Palace['majorStars']; empty?: string }) {
  return (
    <p><strong>{label}：</strong>
      {stars.length ? stars.map((s) => (
        <span key={s.name} className="detail-star">
          {s.name}{s.brightness ? `（${s.brightness}）` : ''}{s.mutagen ? <MutagenBadge label={s.mutagen} /> : null}
        </span>
      )) : (empty ?? '無')}
    </p>
  );
}
