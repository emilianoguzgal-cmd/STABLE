import AsyncStorage from '@react-native-async-storage/async-storage';

import { addDays, type ISODate } from '@/lib/finance';

/** Hitos de metas alcanzados (25/50/75/100) para el aviso del día. Solo en el teléfono. */
export interface MilestoneRecord {
  date: ISODate;
  goalName: string;
  percent: number;
}

const KEY = 'stabl.goalMilestones';

export async function recordMilestones(records: MilestoneRecord[]): Promise<void> {
  if (records.length === 0) return;
  const prev = await getMilestones();
  const all = [...prev, ...records].filter((r) => r.date >= addDays(records[0]?.date ?? '', -14));
  await AsyncStorage.setItem(KEY, JSON.stringify(all.slice(-30)));
}

export async function getMilestones(): Promise<MilestoneRecord[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (r): r is MilestoneRecord =>
        typeof r === 'object' &&
        r !== null &&
        typeof (r as MilestoneRecord).date === 'string' &&
        typeof (r as MilestoneRecord).goalName === 'string' &&
        typeof (r as MilestoneRecord).percent === 'number',
    );
  } catch {
    return [];
  }
}
