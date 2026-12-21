import { requestedProfile, matchesProfile, actor, Profile } from '../services/profiles';
import { sheets } from '../repositories/googleSheets';
import { app, HttpResponseInit } from '@azure/functions';
import { randomUUID } from 'crypto';
const fields=['id','payment_month','purchase_date','description','amount','currency','category','payment_method','owner','recurring_id','installment_id','notes','profile_id','created_by','updated_by'] as const;
const options={currency:['ARS','USD'],category:['Extraordinario','Fijo','Fijo débito','Impuesto','Patricio'],payment_method:['Visa','Mastercard','Debito'],owner:['Agustin','Patricio']};
function validMonth(v:unknown){return typeof v==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(v)}
function parse(body:unknown, profile:Profile): (string|number)[] | null {
 if(!body||typeof body!=='object')return null;
 const b=body as Record<string,unknown>;
 if(!validMonth(b.payment_month)||typeof b.description!=='string'||!b.description.trim()||b.description.length>300||typeof b.amount!=='number'||!Number.isFinite(b.amount)||b.amount<=0)return null;
 for(const [k,v] of Object.entries(options))if(k!=='owner'&&!v.includes(String(b[k])))return null;
 if(!(profile==='agustin'?['Agustin','Patricio']:['Pauli']).includes(String(b.owner))||(profile==='pauli'&&b.category==='Patricio'))return null;
 const date=String(b.purchase_date??''); if(date&&(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date))return null;
 if((b.payment_method==='Debito')!==(b.category==='Fijo débito')&&b.category!=='Extraordinario'&&b.category!=='Patricio'&&b.category!=='Impuesto')return null;
 return [String(b.payment_month),date,b.description.trim(),Math.round(b.amount*100)/100,String(b.currency),String(b.category),String(b.payment_method),String(b.owner),'','',String(b.notes??'').slice(0,1000)];
}
let queue:Promise<unknown>=Promise.resolve();
app.http('expenses',{route:'expenses/{id?}',methods:['GET','POST','PUT','DELETE'],authLevel:'anonymous',handler:async(req,ctx):Promise<HttpResponseInit>=>{
 const profile=requestedProfile(req);if(!profile)return {status:400,jsonBody:{error:'Perfil inválido'}};
 const run=async():Promise<HttpResponseInit>=>{try{
 const spreadsheetId=process.env.GOOGLE_SPREADSHEET_ID;if(!spreadsheetId)throw Error('Missing spreadsheet ID');
 const rows=(await sheets.spreadsheets.values.get({spreadsheetId,range:'expenses!A2:O',valueRenderOption:'UNFORMATTED_VALUE'})).data.values??[];
 const id=req.params.id;
 if(req.method==='GET'){const month=req.query.get('month');return {jsonBody:{expenses:rows.filter(r=>r[0]&&matchesProfile(r,12,profile)&&(!month||r[1]===month)).map(r=>Object.fromEntries(fields.map((f,i)=>[f,r[i]??''])))}};}
 const fail=(status:number,error:string)=>({status,jsonBody:{error}});
 if(req.method==='POST'&&id)return fail(400,'Ruta inválida');
 const idx=rows.findIndex(r=>r[0]===id&&matchesProfile(r,12,profile));
 if(req.method!=='POST'&&(!id||idx<0))return fail(404,'Gasto inexistente');
 if(req.method!=='POST'&&(rows[idx][9]||rows[idx][10]||rows[idx][6]==='Cuota'))return fail(409,'Movimiento vinculado: gestionarlo desde cuotas o recurrentes');
 if(req.method==='DELETE'){
 await sheets.spreadsheets.values.clear({spreadsheetId,range:`expenses!A${idx+2}:O${idx+2}`});return {status:204};
 }
 let body:unknown;try{body=await req.json()}catch{return fail(400,'JSON inválido')}
 const data=parse(body,profile);if(!data)return fail(400,'Datos inválidos');
 const key=req.method==='POST'?randomUUID():id!;const values=[[key,...data,profile,req.method==='POST'?actor(req):rows[idx][13]??'',actor(req)]];
 if(req.method==='POST')await sheets.spreadsheets.values.append({spreadsheetId,range:'expenses!A1:O',valueInputOption:'RAW',insertDataOption:'INSERT_ROWS',requestBody:{values}});
 else await sheets.spreadsheets.values.update({spreadsheetId,range:`expenses!A${idx+2}:O${idx+2}`,valueInputOption:'RAW',requestBody:{values}});
 return {status:req.method==='POST'?201:200,jsonBody:{id:key}};
 }catch(e){ctx.error(e instanceof Error?e.message:'Expenses failed');return {status:503,jsonBody:{error:'No se pudo acceder a Google Sheets'}}}};
 const result=queue.then(run,run);queue=result.then(()=>undefined,()=>undefined);return result;
}});
