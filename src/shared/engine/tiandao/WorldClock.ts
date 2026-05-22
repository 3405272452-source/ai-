export function parseWorldTime(time: string): { era: string; year: number; month: number } {
  const match = time.match(/^(.+?)(\d+)年(.+?)$/);
  if (!match) return { era: '元年', year: 1, month: 1 };

  return {
    era: match[1] || '元年',
    year: parseInt(match[2], 10) || 1,
    month: parseMonth(match[3]) || 1,
  };
}

function parseMonth(monthStr: string): number {
  const monthNames = [
    '一月', '二月', '三月', '四月', '五月', '六月',
    '七月', '八月', '九月', '十月', '十一月', '十二月',
  ];
  const idx = monthNames.indexOf(monthStr.trim());
  return idx >= 0 ? idx + 1 : parseInt(monthStr, 10) || 1;
}

const MONTH_NAMES = [
  '一月', '二月', '三月', '四月', '五月', '六月',
  '七月', '八月', '九月', '十月', '十一月', '十二月',
];

export function advanceWorldTime(current: string, months: number = 1): string {
  const t = parseWorldTime(current);
  let newMonth = t.month + months;
  let newYear = t.year;

  while (newMonth > 12) {
    newMonth -= 12;
    newYear += 1;
  }

  return `${t.era}${newYear}年${MONTH_NAMES[newMonth - 1]}`;
}

export function formatWorldTimeRange(start: string, end: string): string {
  return `${start} — ${end}`;
}

export function estimateRoundsFromYears(years: number, roundsPerYear: number = 12): number {
  return years * roundsPerYear;
}
