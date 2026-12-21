import { app, HttpResponseInit } from '@azure/functions';
import { randomUUID } from 'crypto';
import { sheets, readRows } from '../repositories/googleSheets';
import { actor, isProfile, round, validAmount, validMonth } from '../services/profiles';
import { goalBalance, goalFields, kinds, ledgerFields, validBalances } from '../services/savings';
const fail=(status:number,error:string):HttpResponseInit=>({status,jsonBody:{error}});
let queue:Promise<unknown>=Promise.resolve();
const currency=(v:unknown)=>v==='ARS'||v==='USD';
const label=(v:unknown):v is string=>typeof v==='string'&&!!v.trim()&&v.length<=300;
const date=(v:unknown)=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
app.http('shared',{route:'shared/{kind?}/{id?}',methods:['GET','POST','PUT','DELETE'],authLevel:'anonymous',handler:async(req,ctx)=>{
 const run=async():Promise<HttpResponseInit>=>{try{
 const spreadsheetId=process.env.GOOGLE_SPREADSHEET_ID;if(!spreadsheetId)throw Error('Missing spreadsheet ID');
 const [goals,ledger]=await Promise.all([readRows('savings_goals!A2:F'),readRows('shared_ledger!A2:L')]);
 const kind=req.params.kind,id=req.params.id;
 if(req.method==='GET'){
   if(kind||id)return fail(404,'Ruta inválida');
   const month=req.query.get('month');if(!validMonth(month))return fail(400,'Mes inválido');
   return {jsonBody:{goals:goals.filter(r=>r[0]).map(r=>({...Object.fromEntries(goalFields.map((f,i)=>[f,r[i]??''])),balance:goalBalance(ledger,r[0],month)})),transactions:ledger.filter(r=>r[0]&&r[1]===month).map(r=>Object.fromEntries(ledgerFields.map((f,i)=>[f,r[i]??'']))) }};
 }
 if(kind!=='goals'&&kind!=='transactions')return fail(404,'Ruta inválida');
 const isGoal=kind==='goals',rows=isGoal?goals:ledger,tab=isGoal?'savings_goals':'shared_ledger',end=isGoal?'F':'L';
 if(req.method==='POST'&&id)return fail(400,'Ruta inválida');
 const pos=rows.findIndex(r=>r[0]&&r[0]===id),old=rows[pos];
 if(req.method!=='POST'&&(!id||pos<0))return fail(404,'Registro inexistente');
 if(req.method==='DELETE'){
   if(isGoal&&ledger.some(r=>r[0]&&r[7]===id))return fail(409,'La meta tiene movimientos vinculados');
   if(!isGoal&&!validBalances(goals,ledger.filter((_,i)=>i!==pos)))return fail(409,'Eliminarlo dejaría una meta sin saldo suficiente');
   await sheets.spreadsheets.values.clear({spreadsheetId,range:`${tab}!A${pos+2}:${end}${pos+2}`});return {status:204};
 }
 let b:any;try{b=await req.json()}catch{return fail(400,'JSON inválido')}
 if(!b||typeof b!=='object')return fail(400,'Datos inválidos');
 const key=req.method==='POST'?randomUUID():id,by=actor(req);
 let row:(string|number)[];
 if(isGoal){
   if(!label(b.name)||!currency(b.currency)||!validAmount(b.target))return fail(400,'Nombre, moneda y objetivo válidos obligatorios');
   if(old&&old[2]!==b.currency&&ledger.some(r=>r[0]&&r[7]===key))return fail(409,'No se puede cambiar la moneda de una meta con movimientos');
   row=[key,b.name.trim(),b.currency,round(b.target),String(old?.[4]??by),by];
 }else{
   if(!validMonth(b.payment_month)||!date(b.date)||!label(b.description)||!validAmount(b.amount)||!currency(b.currency)||!kinds.includes(b.kind)||!isProfile(b.paid_by))return fail(400,'Datos inválidos');
   const goal=b.kind==='expense'?null:goals.find(r=>r[0]&&r[0]===b.goal_id);
   if(b.kind!=='expense'&&(!goal||goal[2]!==b.currency))return fail(400,'Elegí una meta con la misma moneda');
   row=[key,b.payment_month,b.date,b.description.trim(),round(b.amount),b.currency,b.kind,goal?String(goal[0]):'',b.paid_by,String(b.notes??'').slice(0,1000),String(old?.[10]??by),by];
   if(!validBalances(goals,[...ledger.filter((_,i)=>i!==pos),row]))return fail(409,'La meta no tiene saldo suficiente en el mes indicado o en uno posterior');
 }
 const values=[row];
 if(req.method==='POST')await sheets.spreadsheets.values.append({spreadsheetId,range:`${tab}!A1:${end}`,valueInputOption:'RAW',insertDataOption:'INSERT_ROWS',requestBody:{values}});
 else await sheets.spreadsheets.values.update({spreadsheetId,range:`${tab}!A${pos+2}:${end}${pos+2}`,valueInputOption:'RAW',requestBody:{values}});
 return {status:req.method==='POST'?201:200,jsonBody:{id:key}};
 }catch(e){ctx.error(e instanceof Error?e.message:'Shared operation failed');return fail(503,'No se pudo acceder a Google Sheets. Verificá la migración.')}};
 const result=queue.then(run,run);queue=result.then(()=>undefined,()=>undefined);return result;
}});
