import { readRows } from '../repositories/googleSheets';
import { calculateDashboard, FinanceData } from './model';
import type { Scope } from './profiles';
export async function dashboard(scope: Scope) {
  const [income,expenses,recurring,installments,reimbursements,ledger]=await Promise.all(['income!A2:I','expenses!A2:O','recurring_expenses!A2:M','installments!A2:L','reimbursements!A2:L','shared_ledger!A2:L'].map(readRows));
  const data: FinanceData={income,expenses,recurring,installments,reimbursements,ledger};
  return calculateDashboard(data,scope);
}
