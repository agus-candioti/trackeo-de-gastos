import { sheets, readRows } from '../repositories/googleSheets';
import { app, HttpResponseInit } from '@azure/functions';
import { randomUUID } from 'crypto';
import { requestedProfile, matchesProfile, actor, validMonth } from '../services/profiles';
let queue:Promise<unknown>=Promise.resolve();
app.http('settings',{route:'settings',methods:['GET','PUT'],authLevel:'anonymous',handler:async(req,ctx)=>{
 const profile=requestedProfile(req);if(!profile)return {status:400,jsonBody:{error:'Perfil inválido'}};
 const run=async():Promise<HttpResponseInit>=>{try{
 const rows=await readRows('income!A2:I');
 if(req.method==='GET')return {jsonBody:{rows:rows.filter(r=>r[0]&&matchesProfile(r,5,profile))}};
 let b:any;try{b=await req.json()}catch{return {status:400,jsonBody:{error:'JSON inválido'}}}
 const valid=(n:unknown)=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=Number.MAX_SAFE_INTEGER/100;
 if(!b||!validMonth(b.month)||!valid(b.salary)||!valid(b.salaryArs??0)||(profile==='agustin'&&(!valid(b.rate)||b.rate<=0)))return {status:400,jsonBody:{error:'Datos inválidos'}};
 const lastActual=rows.filter(r=>r[4]==='actual'&&matchesProfile(r,5,profile)).map(r=>String(r[1])).sort().pop()??'';
 if(b.month<=lastActual)return {status:409,jsonBody:{error:'Mes histórico protegido'}};
 const pos=rows.findIndex(r=>r[1]===b.month&&matchesProfile(r,5,profile));const spreadsheetId=process.env.GOOGLE_SPREADSHEET_ID;
 if(!spreadsheetId)throw Error('Missing spreadsheet ID');
 const values=[[pos<0?randomUUID():rows[pos][0],b.month,b.salary,profile==='agustin'?b.rate:'','projected',profile,b.salaryArs??0,pos<0?actor(req):rows[pos][7]??'',actor(req)]];
 if(pos<0)await sheets.spreadsheets.values.append({spreadsheetId,range:'income!A1:I',valueInputOption:'RAW',insertDataOption:'INSERT_ROWS',requestBody:{values}});
 else await sheets.spreadsheets.values.update({spreadsheetId,range:`income!A${pos+2}:I${pos+2}`,valueInputOption:'RAW',requestBody:{values}});
 return {jsonBody:{ok:true}};
 }catch(e){ctx.error(e instanceof Error?e.message:'Settings failed');return {status:503,jsonBody:{error:'No se pudo guardar o leer la configuración'}}}};
 const result=queue.then(run,run);queue=result.then(()=>undefined,()=>undefined);return result;
}});
