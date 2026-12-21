import { matchesProfile, profiles, Profile, Scope, round, validMonth } from './profiles';
export type Rows = unknown[][];
export type FinanceData = { income: Rows; expenses: Rows; recurring: Rows; installments: Rows; reimbursements: Rows; ledger: Rows };
const names = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
export function monthIndex(m: unknown): number { if (!validMonth(m)) return NaN; const [y,n] = m.split('-').map(Number); return y*12+n-1; }
export function monthKey(i: number): string { return `${Math.floor(i/12)}-${String(i%12+1).padStart(2,'0')}`; }
export function currentMonth(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {timeZone:'America/Argentina/Buenos_Aires', year:'numeric', month:'2-digit'}).formatToParts(new Date());
  return `${parts.find(p=>p.type==='year').value}-${parts.find(p=>p.type==='month').value}`;
}
export function monthRate(income: Rows, key: string): number {
  const configured = income.filter(r=>matchesProfile(r,5,'agustin') && validMonth(r[1]) && Number.isFinite(Number(r[3])) && Number(r[3])>0).sort((a,b)=>String(a[1]).localeCompare(String(b[1])));
  const base = configured.filter(r=>String(r[1])<=key).pop() ?? configured[0];
  return base ? Number(base[3]) : 0;
}
function converted(v: unknown, currency: unknown, rate: number) {
  const n = Number(v);
  if (!Number.isFinite(n) || (currency==='USD' && rate<=0 && n!==0)) throw Error('Invalid amount or missing USD rate');
  return n*(currency==='USD'?rate:1);
}
export type Month = { key:string;name:string;income:number;rate:number;expenses:number[];total:number;available:number;status:string;savings:number;fromSavings:number;incomeConfigured:boolean;breakdown?:{agustin:Month;pauli:Month} };
export function calculateProfile(data: FinanceData, profile: Profile, i: number): Month {
  const key = monthKey(i), rate = monthRate(data.income,key);
  const incomeRows = data.income.filter(r=>matchesProfile(r,5,profile)&&validMonth(r[1])).sort((a,b)=>String(a[1]).localeCompare(String(b[1])));
  const exact = incomeRows.find(r=>r[1]===key), base = incomeRows.filter(r=>String(r[1])<=key).pop();
  const income = round(converted(base?.[2]??0,'USD',rate)+converted(base?.[6]??0,'ARS',rate));
  const actual = exact?.[4]==='actual';
  const values = Array<number>(8).fill(0);
  const add = (amount:unknown,currency:unknown,category:unknown,method:unknown,owner:unknown) => {
    const k = category==='Fijo débito'||method==='Debito'?5:owner==='Patricio'||category==='Patricio'?4:category==='Fijo'?0:category==='Cuota'?method==='Mastercard'?2:1:category==='Impuesto'?6:3;
    values[k]+=converted(amount,currency,rate);
  };
  const recorded = data.expenses.filter(r=>matchesProfile(r,12,profile)&&r[1]===key);
  recorded.forEach(r=>add(r[4],r[5],r[6],r[7],r[8]));
  if (!actual) {
    data.recurring.filter(r=>matchesProfile(r,10,profile)&&monthIndex(r[7])<=i&&(!r[8]||monthIndex(r[8])>=i)&&!recorded.some(e=>e[9]===r[0])).forEach(r=>add(r[2],r[3],r[4],r[5],r[6]));
    data.installments.filter(r=>matchesProfile(r,9,profile)&&monthIndex(r[6])<=i&&i<monthIndex(r[6])+Number(r[7])&&!recorded.some(e=>e[10]===r[0])).forEach(r=>add(r[2],r[3],'Cuota',r[4],r[5]));
  }
  data.reimbursements.filter(r=>matchesProfile(r,9,profile)&&r[1]===key).forEach(r=>{values[4]-=converted(r[4],r[5],rate)});
  let savings=0, fromSavings=0;
  data.ledger.filter(r=>r[1]===key&&r[8]===profile).forEach(r=>{
    if(r[6]==='opening')return;
    const n=converted(r[4],r[5],rate);
    if(r[6]==='expense') values[7]+=n;
    if(r[6]==='contribution') savings+=n;
    if(r[6]==='goal_expense') fromSavings+=n;
  });
  const expenses=values.map(round),total=round(expenses.reduce((a,b)=>a+b,0));
  return {key,name:`${names[i%12]} ${Math.floor(i/12)}`,income,rate,expenses,total,savings:round(savings),fromSavings:round(fromSavings),available:round(income-total-savings),status:actual?'actual':'projected',incomeConfigured:!!base};
}
export function calculateDashboard(data: FinanceData, scope: Scope, today=currentMonth()): Month[] {
  const now=monthIndex(today);
  const dates=[...data.income.map(r=>r[1]),...data.expenses.map(r=>r[1]),...data.reimbursements.map(r=>r[1]),...data.ledger.map(r=>r[1])].filter(validMonth).map(monthIndex);
  // Keep historical months accessible and always project the next 12 months.
  const first=Math.min(now,...dates), last=now+11;
  return Array.from({length:last-first+1},(_,offset)=>{
    const i=first+offset;
    if(scope!=='household') return calculateProfile(data,scope,i);
    const [agustin,pauli]=profiles.map(p=>calculateProfile(data,p,i));
    const expenses=agustin.expenses.map((n,k)=>round(n+pauli.expenses[k]));
    return {...agustin,income:round(agustin.income+pauli.income),expenses,total:round(agustin.total+pauli.total),savings:round(agustin.savings+pauli.savings),fromSavings:round(agustin.fromSavings+pauli.fromSavings),available:round(agustin.available+pauli.available),status:agustin.status==='actual'&&pauli.status==='actual'?'actual':'projected',incomeConfigured:agustin.incomeConfigured&&pauli.incomeConfigured,breakdown:{agustin,pauli}};
  });
}
