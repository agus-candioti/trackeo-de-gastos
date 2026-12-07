import { app, HttpResponseInit } from '@azure/functions';
import { dashboard } from '../services/finance';
app.http('dashboard',{methods:['GET'],authLevel:'anonymous',route:'dashboard',handler:async(_request,context):Promise<HttpResponseInit>=>{try{return {jsonBody:{months:await dashboard()}}}catch(error){context.error(error);return {status:503,jsonBody:{error:'Dashboard unavailable'}}}}});
