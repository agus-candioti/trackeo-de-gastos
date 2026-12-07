export interface Month { name: string; income: number; rate: number; expenses: number[]; total: number; available: number }
export async function getDashboard(signal?: AbortSignal): Promise<Month[]> {
  const response = await fetch('/api/dashboard', { signal });
  if (!response.ok) throw new Error(`API: HTTP ${response.status}`);
  const data = await response.json() as { months: Month[] };
  if (!Array.isArray(data.months) || !data.months.length) throw new Error('La API no devolvió meses');
  return data.months;
}
