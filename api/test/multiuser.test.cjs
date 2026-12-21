const {test}=require('node:test');
const assert=require('node:assert/strict');
const {calculateDashboard,calculateProfile,monthIndex}=require('../dist/src/services/model');
const {goalBalance,validBalances}=require('../dist/src/services/savings');
const empty=()=>({income:[],expenses:[],recurring:[],installments:[],reimbursements:[],ledger:[]});
function fixture(){
 const d=empty();
 d.income=[['a','2026-12',4000,1600,'actual'],['a1','2027-01',4000,1600,'projected','agustin'],['p','2027-01',0,'','projected','pauli',1800000]];
 d.expenses=[['e1','2027-01','','Agus',200000,'ARS','Extraordinario','Visa','Agustin','','',''],['e2','2027-01','','Pato',100000,'ARS','Patricio','Visa','Patricio','','',''],['e3','2027-01','','Pauli',300000,'ARS','Extraordinario','Debito','Pauli','','','','pauli']];
 d.recurring=[['r','Internet',50000,'ARS','Fijo','Visa','Agustin','2027-01','','','agustin'],['rp','Gym',25000,'ARS','Fijo débito','Debito','Pauli','2027-01','','','pauli']];
 d.installments=[['i','Cuota',100000,'ARS','Visa','Agustin','2027-01',2],['ip','Cuota P',50000,'ARS','Mastercard','Pauli','2027-01',3,'','pauli']];
 d.reimbursements=[['rb','2027-01','','Reintegro',10000,'ARS','Patricio']];
 d.ledger=[['l1','2027-01','2027-01-02','Compras',40000,'ARS','expense','','pauli'],['l2','2027-01','2027-01-02','Aporte',100,'USD','contribution','disney','agustin'],['l3','2027-01','2027-01-03','Saldo previo',200,'USD','opening','disney','pauli'],['l4','2027-01','2027-01-04','Hotel',80,'USD','goal_expense','disney','pauli']];
 return d;
}
test('Legacy rows stay with Agustín; Pauli salary in ARS; household totals count each movement once',()=>{
 const data=fixture(),i=monthIndex('2027-01');
 const a=calculateProfile(data,'agustin',i),p=calculateProfile(data,'pauli',i),h=calculateDashboard(data,'household','2027-01').find(m=>m.key==='2027-01');
 assert.equal(a.income,6400000);assert.equal(a.total,440000);assert.equal(a.savings,160000);assert.equal(a.available,5800000);assert.equal(a.expenses[4],90000);
 assert.equal(p.income,1800000);assert.equal(p.total,415000);assert.equal(p.savings,0);assert.equal(p.fromSavings,128000);assert.equal(p.available,1385000);
 assert.equal(h.income,8200000);assert.equal(h.total,855000);assert.equal(h.available,7185000);assert.equal(h.expenses[7],40000);
});
test('Future installments expire independently, future months roll forward and missing income is not copied',()=>{
 const d=fixture(),m=calculateDashboard(d,'household','2027-03');
 assert.equal(m.at(-1).key,'2028-02');assert.equal(m.find(m=>m.key==='2027-03').breakdown.agustin.expenses[1],0);
 assert.equal(m.find(m=>m.key==='2027-03').breakdown.pauli.expenses[2],50000);
 assert.equal(m.find(m=>m.key==='2027-04').breakdown.pauli.expenses[2],0);
 const before=m.find(m=>m.key==='2026-12').breakdown.pauli;assert.equal(before.income,0);assert.equal(before.incomeConfigured,false);
});
test('Actual months do not add projected plans; linked expenses do not duplicate projected plans',()=>{
 const d=fixture();d.expenses.push(['linked','2027-01','','Internet pagado',50000,'ARS','Fijo','Visa','Agustin','r','','']);
 assert.equal(calculateProfile(d,'agustin',monthIndex('2026-12')).total,0);
 assert.equal(calculateProfile(d,'agustin',monthIndex('2027-01')).expenses[0],50000);
});
test('Goals preserve native currencies; spending from savings does not reduce salary again; negative balances prevented',()=>{
 const {ledger}=fixture(),goals=[['disney','Disney','USD',1000]];
 assert.equal(goalBalance(ledger,'disney','2027-01'),220);assert.equal(validBalances(goals,ledger),true);
 assert.equal(validBalances(goals,ledger.filter(r=>r[6]!=='opening'&&r[6]!=='contribution')),false);
 assert.equal(validBalances(goals,[...ledger,['l5','2027-02','','Excursión',230,'USD','goal_expense','disney','agustin']]),false);
});
test('Income of Pauli can be set in both currencies, using Agustín global rate',()=>{
 const d=fixture();d.income[2][2]=100;d.income[2][3]=5;
 assert.equal(calculateProfile(d,'pauli',monthIndex('2027-01')).income,1960000);
});
