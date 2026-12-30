const {test}=require('node:test');
const assert=require('node:assert/strict');
const {app}=require('@azure/functions');
const handlers={};
app.http=(name,config)=>{handlers[name]=config.handler};
const db={
  income:[['legacy','2026-12',4000,1600,'actual']],
  expenses:[['legacy-exp','2027-01','','Pato',100,'ARS','Patricio','Visa','Patricio','','','']],
  recurring_expenses:[],installments:[],reimbursements:[],savings_goals:[],shared_ledger:[]
};
function parseRange(range) {const [name,cells]=range.split('!');const n=Number(cells.match(/[A-Z]+(\d+)/)?.[1]??2);return {name,i:n-2}}
const repoPath=require.resolve('../dist/src/repositories/googleSheets');
const fake={
  spreadsheets:{
    values:{
      get:async({range})=>({data:{values:db[parseRange(range).name].map(r=>r.slice())}}),
      append:async()=>{throw Error('Unsafe values.append must never be called')},
      update:async({range,requestBody})=>{const {name,i}=parseRange(range);db[name][i]=requestBody.values[0].slice()},
      clear:async({range})=>{const {name,i}=parseRange(range);db[name][i]=[]}
    },
    get:async()=>({data:{sheets:Object.keys(db).map((title,sheetId)=>({properties:{title,sheetId}}))}}),
    batchUpdate:async({requestBody})=>{
      for(const r of requestBody.requests){
        if(r.updateCells){const {start,rows}=r.updateCells;const tab=Object.keys(db)[start.sheetId];rows[0].values.forEach((c,i)=>{db[tab][start.rowIndex-1][start.columnIndex+i]=c.userEnteredValue.numberValue??c.userEnteredValue.stringValue})}
        if(r.appendCells){const {sheetId,rows}=r.appendCells;db[Object.keys(db)[sheetId]].push(...rows.map(r=>r.values.map(c=>c.userEnteredValue.numberValue??c.userEnteredValue.stringValue)))}
      }
    }
  }
};
process.env.GOOGLE_SPREADSHEET_ID='fake';
const repository=require(repoPath);
repository.sheets=fake;
for(const fn of ['expenses','plans','settings','shared','dashboard'])require('../dist/src/functions/'+fn);
async function call(name,method,profile,body,params={},query={}){
  return handlers[name]({method,params,query:new URLSearchParams({...query,...(profile?{profile}:{})}),headers:new Headers(),json:async()=>body},{error:err=>console.error(err)});
}
test('Profile isolation applies to read and write; legacy owner Pato remains separate from Pauli',async()=>{
 const base={payment_month:'2027-01',purchase_date:'',description:'Super',amount:1000,currency:'ARS',category:'Extraordinario',payment_method:'Debito',owner:'Pauli'};
 const added=await call('expenses','POST','pauli',base);assert.equal(added.status,201);
 const id=added.jsonBody.id;
 assert.equal((await call('expenses','GET','pauli',null,{}, {month:'2027-01'})).jsonBody.expenses.length,1);
 assert.equal((await call('expenses','GET','agustin')).jsonBody.expenses[0].owner,'Patricio');
 assert.equal((await call('expenses','PUT','agustin',{...base,owner:'Agustin'},{id})).status,404);
 assert.equal((await call('expenses','POST','pauli',{...base,owner:'Patricio'})).status,400);
 assert.equal((await call('expenses','GET','bogus')).status,400);
 assert.equal((await call('expenses','DELETE','pauli',null,{id})).status,204);
});
test('Salary records for identical months are independent and plans stay scoped after amount changes',async()=>{
 assert.equal((await call('settings','PUT','agustin',{month:'2027-01',salary:4000,rate:1600})).jsonBody.ok,true);
 assert.equal((await call('settings','PUT','pauli',{month:'2027-01',salary:0,salaryArs:1800000})).jsonBody.ok,true);
 assert.equal((await call('settings','GET','pauli')).jsonBody.rows[0][6],1800000);
 const p={action:'create',description:'Gym',amount:30000,currency:'ARS',method:'Debito',owner:'Pauli',start:'2027-01'};
 const added=await call('plans','POST','pauli',p,{kind:'recurring'});assert.equal(added.status,201);
 const id=added.jsonBody.id;
 assert.equal((await call('plans','POST','agustin',{action:'change',id,start:'2027-02',amount:35000},{kind:'recurring'})).status,404);
 assert.equal((await call('plans','POST','pauli',{action:'change',id,start:'2027-02',amount:35000},{kind:'recurring'})).jsonBody.ok,true);
 const {rows}= (await call('plans','GET','pauli',null,{kind:'recurring'})).jsonBody;assert.equal(rows.length,2);assert.equal(rows[0][8],'2027-01');assert.equal(rows[1][10],'pauli');assert.equal(rows[1][2],35000);
});
test('Shared goal deposits and expenses validate balances and update the household projection',async()=>{
 const goal=await call('shared','POST',null,{name:'Disney',currency:'USD',target:3000},{kind:'goals'});assert.equal(goal.status,201);const goal_id=goal.jsonBody.id;
 const base={payment_month:'2027-01',date:'2027-01-02',description:'Disney',amount:100,currency:'USD',kind:'contribution',goal_id,paid_by:'agustin'};
 const added=await call('shared','POST',null,base,{kind:'transactions'});assert.equal(added.status,201);
 const withdrawal=await call('shared','POST',null,{...base,kind:'goal_expense',amount:40},{kind:'transactions'});assert.equal(withdrawal.status,201);
 assert.equal((await call('shared','POST',null,{...base,kind:'goal_expense',amount:61},{kind:'transactions'})).status,409);
 assert.equal((await call('shared','DELETE',null,null,{kind:'transactions',id:added.jsonBody.id})).status,409);
 assert.equal((await call('shared','GET',null,null,{}, {month:'2027-01'})).jsonBody.goals[0].balance,60);
 const r=await call('dashboard','GET','household');assert.ok(r.jsonBody.months);
 const m=r.jsonBody.months.find(m=>m.key==='2027-01');assert.equal(m.savings,160000);assert.equal(m.fromSavings,64000);
 assert.equal(m.available,m.income-m.total-m.savings);
});

test('Append writes a full row starting in A even when a shifted row exists; literal input is not a formula',async()=>{
 const shifted=[...Array(12).fill(''),'previous-bad-id','2027-02','','Old shifted expense',10,'ARS','Extraordinario','Debito','Pauli','','','','pauli','local','local'];
 db.expenses.push(shifted.slice());
 const base={payment_month:'2027-02',purchase_date:'2027-02-01',description:'=1+1',amount:1234.56,currency:'ARS',category:'Extraordinario',payment_method:'Debito',owner:'Pauli',notes:'test'};
 const added=await call('expenses','POST','pauli',base);assert.equal(added.status,201);
 const raw=db.expenses.at(-1);
 assert.equal(raw.length,15);assert.equal(raw[0],added.jsonBody.id);
 assert.equal(raw[3],'=1+1');assert.equal(raw[4],1234.56);
 assert.equal(raw[12],'pauli');assert.deepEqual(db.expenses.at(-2),shifted);
 const result=await call('expenses','GET','pauli',null,{}, {month:'2027-02'});
 assert.equal(result.jsonBody.expenses.length,1);assert.equal(result.jsonBody.expenses[0].id,added.jsonBody.id);
 assert.equal((await call('expenses','DELETE','pauli',null,{id:added.jsonBody.id})).status,204);
});
test('Append guards the expected width and invalid cell values before mutating data',async()=>{
 const before=db.expenses.length;
 await assert.rejects(repository.appendRow('expenses',['not-a-full-row']),/Unexpected row width/);
 await assert.rejects(repository.appendRow('expenses',Array(15).fill({bad:true})),/Unsupported cell value/);
 assert.equal(db.expenses.length,before);
});
test('Installments also use appendCells and retain the correct profile column',async()=>{
 const added=await call('plans','POST','pauli',{action:'create',description:'Compra',amount:1000,currency:'ARS',method:'Visa',owner:'Pauli',start:'2027-02',count:3},{kind:'installments'});
 assert.equal(added.status,201);assert.equal(db.installments.at(-1).length,12);assert.equal(db.installments.at(-1)[0],added.jsonBody.id);assert.equal(db.installments.at(-1)[9],'pauli');
});
