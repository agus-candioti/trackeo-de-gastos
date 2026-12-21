import { round } from './profiles';
import type { Rows } from './model';
export const kinds=['expense','contribution','opening','goal_expense'] as const;
export const ledgerFields=['id','payment_month','date','description','amount','currency','kind','goal_id','paid_by','notes','created_by','updated_by'] as const;
export const goalFields=['id','name','currency','target','created_by','updated_by'] as const;
export function goalBalance(rows: Rows, id: unknown, through?: string): number {
  return round(rows.filter(r=>r[0]&&r[7]===id&&(!through||String(r[1])<=through)).reduce((sum,r)=>sum+(r[6]==='goal_expense'?-Number(r[4]):['opening','contribution'].includes(String(r[6]))?Number(r[4]):0),0));
}
// Test balances at every affected month, including future withdrawals.
export function validBalances(goals: Rows, ledger: Rows): boolean {
  return goals.filter(g=>g[0]).every(g=>{
    const keys=[...new Set(ledger.filter(r=>r[0]&&r[7]===g[0]).map(r=>String(r[1])))];
    return keys.every(k=>goalBalance(ledger,g[0],k)>=0);
  });
}
