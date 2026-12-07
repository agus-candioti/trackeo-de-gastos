import { readRows } from '../repositories/googleSheets';
const names=['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
function index(m: unknown): number { const [y,n]=String(m).split('-').map(Number); return y*12+n-1; }
function month(i:number):string {return `${Math.floor(i/12)}-${String(i%12+1).padStart(2,'0')}`;}
export async function dashboard(){
 const [income,expenses,recurring,installments,reimbursements]=await Promise.all(['income!A2:E','expenses!A2:L','recurring_expenses!A2:J','installments!A2:I','reimbursements!A2:I'].map(readRows));
 if(!income.length) throw Error('No income data');
 income.sort((a,b)=>index(a[1])-index(b[1]));
 const first=index(income[0][1]);
 return Array.from({length:12},(_,offset)=>{
  const i=first+offset,m=month(i),exact=income.find(r=>r[1]===m),base=exact??income.filter(r=>index(r[1])<=i).slice(-1)[0];
  const rate=Number(base[3]), salary=Number(base[2]); if(!Number.isFinite(rate)||rate<=0||!Number.isFinite(salary))throw Error('Invalid income');
  const values=Array<number>(7).fill(0); const actual=exact?.[4]==='actual';
  const add=(amount:unknown,currency:unknown,category:unknown,method:unknown,owner:unknown)=>{
   const n=Number(amount)*(currency==='USD'?rate:1); if(!Number.isFinite(n))throw Error('Invalid amount');
   const k=category==='Fijo débito'||method==='Debito'?5:owner==='Patricio'||category==='Patricio'?4:category==='Fijo'?0:category==='Cuota'?method==='Mastercard'?2:1:category==='Impuesto'?6:3; values[k]+=n;
  };
  const recorded=expenses.filter(r=>r[1]===m); recorded.forEach(r=>add(r[4],r[5],r[6],r[7],r[8]));
  if(!actual){
   recurring.filter(r=>index(r[7])<=i&&(!r[8]||index(r[8])>=i)&&!recorded.some(e=>e[9]===r[0])).forEach(r=>add(r[2],r[3],r[4],r[5],r[6]));
   installments.filter(r=>index(r[6])<=i&&i<index(r[6])+Number(r[7])&&!recorded.some(e=>e[10]===r[0])).forEach(r=>add(r[2],r[3],'Cuota',r[4],r[5]));
  }
  reimbursements.filter(r=>r[1]===m).forEach(r=>{values[4]-=Number(r[4])*(r[5]==='USD'?rate:1)});
  const rounded=values.map(n=>Math.round(n*100)/100),total=Math.round(rounded.reduce((a,b)=>a+b,0)*100)/100;
  return {name:`${names[i%12]} ${Math.floor(i/12)}`,income:salary*rate,rate,expenses:rounded,total,available:Math.round((salary*rate-total)*100)/100,status:actual?'actual':'projected'};
 });
}
