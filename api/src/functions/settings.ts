import { app, HttpResponseInit } from '@azure/functions';
import { google } from 'googleapis';
import { randomUUID } from 'crypto';
import { readRows } from '../repositories/googleSheets';
const sheets=google.sheets({version:'v4',auth:new google.auth.GoogleAuth({scopes:['https://www.googleapis.com/auth/spreadsheets']})});
let queue:Promise<unknown>=Promise.resolve();
app.http('settings',{route:'settings',methods:['GET','PUT'],authLevel:'anonymous',handler:async(req,ctx)=>{
 const run=async():Promise<HttpResponseInit>=>{try{
 const rows=await readRows('income!A2:E');
 if(req.method==='GET')return {jsonBody:{rows:rows.filter(r=>r[0])}};
 let b:any;try{b=await req.json()}catch{return {status:400,jsonBody:{error:'JSON inválido'}}}
 if(!b||typeof b.month!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(b.month)||typeof b.salary!=='number'||!Number.isFinite(b.salary)||b.salary<0||typeof b.rate!=='number'||!Number.isFinite(b.rate)||b.rate<=0)return {status:400,jsonBody:{error:'Datos inválidos'}};
 const lastActual=rows.filter(r=>r[4]==='actual').map(r=>String(r[1])).sort().pop()??'';
 if(b.month<=lastActual)return {status:409,jsonBody:{error:'Mes histórico protegido'}};
 const pos=rows.findIndex(r=>r[1]===b.month);const spreadsheetId=process.env.GOOGLE_SPREADSHEET_ID;
 if(!spreadsheetId)throw Error('Missing spreadsheet ID');
 const values=[[pos<0?randomUUID():rows[pos][0],b.month,b.salary,b.rate,'projected']];
 if(pos<0)await sheets.spreadsheets.values.append({spreadsheetId,range:'income!A1:E',valueInputOption:'RAW',insertDataOption:'INSERT_ROWS',requestBody:{values}});
 else await sheets.spreadsheets.values.update({spreadsheetId,range:`income!A${pos+2}:E${pos+2}`,valueInputOption:'RAW',requestBody:{values}});
 return {jsonBody:{ok:true}};
 }catch(e){ctx.error(e);return {status:503,jsonBody:{error:'No se pudo guardar o leer la configuración'}}}};
 const result=queue.then(run,run);queue=result.then(()=>undefined,()=>undefined);return result;
}});
