import { requestedProfile, matchesProfile, actor } from '../services/profiles';
import { sheets } from '../repositories/googleSheets';
import { app, HttpResponseInit } from '@azure/functions';
import { randomUUID } from 'crypto';
const month=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(v);
const idx=(v:string)=>Number(v.slice(0,4))*12+Number(v.slice(5))-1;
const fmt=(i:number)=>`${Math.floor(i/12)}-${String(i%12+1).padStart(2,'0')}`;
const fail=(status:number,error:string):HttpResponseInit=>({status,jsonBody:{error}});
let queue:Promise<unknown>=Promise.resolve();
app.http('plans',{route:'plans/{kind}',methods:['GET','POST'],authLevel:'anonymous',handler:async(req,ctx)=>{
 const profile=requestedProfile(req);if(!profile)return fail(400,'Perfil inválido');
 const run=async():Promise<HttpResponseInit>=>{try{
 const recurring=req.params.kind==='recurring';if(!recurring&&req.params.kind!=='installments')return fail(404,'Tipo inválido');
 const spreadsheetId=process.env.GOOGLE_SPREADSHEET_ID;if(!spreadsheetId)throw Error('Missing spreadsheet ID');
 const tab=recurring?'recurring_expenses':'installments',end=recurring?'M':'L';
 const rows=(await sheets.spreadsheets.values.get({spreadsheetId,range:`${tab}!A2:${end}`,valueRenderOption:'UNFORMATTED_VALUE'})).data.values??[];
 if(req.method==='GET')return {jsonBody:{rows:rows.filter(r=>r[0]&&matchesProfile(r,recurring?10:9,profile))}};
 let b:Record<string,unknown>;try{b=await req.json() as Record<string,unknown>;if(!b||typeof b!=='object')return fail(400,'JSON inválido')}catch{return fail(400,'JSON inválido')}
 const incomes=(await sheets.spreadsheets.values.get({spreadsheetId,range:'income!A2:I',valueRenderOption:'UNFORMATTED_VALUE'})).data.values??[];
 const lastActual=incomes.filter(r=>r[4]==='actual'&&matchesProfile(r,5,profile)).map(r=>String(r[1])).sort().pop()??'';
 const start=b.start;if(!month(start)||start<=lastActual)return fail(400,'Elegí un mes posterior al último mes real');
 const amount=b.amount;const validAmount=typeof amount==='number'&&Number.isFinite(amount)&&amount>0&&Math.round(amount*100)>0;
 const append=async(row:unknown[])=>sheets.spreadsheets.values.append({spreadsheetId,range:`${tab}!A1:${end}`,valueInputOption:'RAW',insertDataOption:'INSERT_ROWS',requestBody:{values:[row]}});
 if(b.action==='create'){
 if(!validAmount||typeof b.description!=='string'||!b.description.trim()||b.description.length>300||!['ARS','USD'].includes(String(b.currency))||!['Visa','Mastercard',...(recurring?['Debito']:[])].includes(String(b.method))||!(profile==='agustin'?['Agustin','Patricio']:['Pauli']).includes(String(b.owner)))return fail(400,'Datos inválidos');
 const id=randomUUID(),common=[id,b.description.trim(),Math.round(Number(amount)*100)/100,b.currency];
 if(recurring)await append([...common,b.method==='Debito'?'Fijo débito':'Fijo',b.method,b.owner,start,'','Creado desde la app',profile,actor(req),actor(req)]);
 else {if(typeof b.count!=='number'||!Number.isInteger(b.count)||b.count<1||b.count>120)return fail(400,'Cantidad de cuotas inválida');await append([...common,b.method,b.owner,start,b.count,'Creado desde la app',profile,actor(req),actor(req)]);}
 return {status:201,jsonBody:{id}};
 }
 if(!recurring||!['change','cancel'].includes(String(b.action)))return fail(400,'Operación inválida');
 const pos=rows.findIndex(r=>r[0]===b.id&&matchesProfile(r,10,profile));if(pos<0)return fail(404,'Registro inexistente');const old=rows[pos];
 if(start<=String(old[7])||(old[8]&&start>String(old[8])))return fail(400,'El mes debe estar dentro de la vigencia y ser posterior al inicio');
 if(b.action==='change'&&!validAmount)return fail(400,'Importe inválido');
 const meta=await sheets.spreadsheets.get({spreadsheetId,fields:'sheets(properties(sheetId,title))'});const sheetId=meta.data.sheets?.find(s=>s.properties?.title===tab)?.properties?.sheetId;if(sheetId==null)throw Error('Missing sheet');
 const cell=(v:unknown)=>({userEnteredValue:typeof v==='number'?{numberValue:v}:{stringValue:String(v??'')}});
 const requests:any[]=[{updateCells:{start:{sheetId,rowIndex:pos+1,columnIndex:8},rows:[{values:[cell(fmt(idx(start)-1))]}],fields:'userEnteredValue'}},{updateCells:{start:{sheetId,rowIndex:pos+1,columnIndex:12},rows:[{values:[cell(actor(req))]}],fields:'userEnteredValue'}}];
 if(b.action==='change'){const next=[randomUUID(),old[1],Math.round(Number(amount)*100)/100,old[3],old[4],old[5],old[6],start,old[8]??'',`Reemplaza ${old[0]}`,profile,actor(req),actor(req)];requests.push({appendCells:{sheetId,rows:[{values:next.map(cell)}],fields:'userEnteredValue'}});}
 await sheets.spreadsheets.batchUpdate({spreadsheetId,requestBody:{requests}});return {jsonBody:{ok:true}};
 }catch(e){ctx.error(e instanceof Error?e.message:'Plans failed');return fail(503,'No se pudo acceder a Google Sheets')}};
 const result=queue.then(run,run);queue=result.then(()=>undefined,()=>undefined);return result;
}});
