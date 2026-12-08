import {
  app,
  HttpRequest,
  HttpResponseInit,
  InvocationContext,
} from '@azure/functions';

import { readRows } from '../repositories/googleSheets';

async function health(
  request: HttpRequest,
  context: InvocationContext
): Promise<HttpResponseInit> {
  try {
    const rows = await readRows('settings!A1:B1');

    return {
      status: 200,
      jsonBody: {
        status: 'healthy',
        database: 'google-sheets',
        connected: true,
        headers: rows[0] ?? [],
      },
    };
  } catch (error) {
    context.error(
      'Google Sheets connection failed:',
      error instanceof Error ? error.message : String(error)
    );

    return {
      status: 503,
      jsonBody: {
        status: 'unhealthy',
        connected: false,
      },
    };
  }
}

app.http('health', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'health',
  handler: health,
});