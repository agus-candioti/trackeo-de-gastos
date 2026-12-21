import { app, HttpResponseInit } from '@azure/functions';
import { dashboard } from '../services/finance';
import { isProfile } from '../services/profiles';
app.http('dashboard',{methods:['GET'],authLevel:'anonymous',route:'dashboard',handler:async(req,context):Promise<HttpResponseInit>=>{
  const scope=req.query.get('profile')??'agustin';
  if(scope!=='household'&&!isProfile(scope))return {status:400,jsonBody:{error:'Perfil inválido'}};
  try{return {jsonBody:{months:await dashboard(scope)}}}catch(error){context.error(error instanceof Error?error.message:'Dashboard failed');return {status:503,jsonBody:{error:'Dashboard unavailable; verificá la migración de Google Sheets'}}}
}});
