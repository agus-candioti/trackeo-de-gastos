
import { google } from 'googleapis';

const auth = new google.auth.GoogleAuth({
  scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  ...(process.env.GOOGLE_CREDENTIALS_JSON
    ? {
        credentials: JSON.parse(
          process.env.GOOGLE_CREDENTIALS_JSON
        ),
      }
    : {}),
});

export const sheets = google.sheets({
  version: 'v4',
  auth,
});

function getSpreadsheetId(): string {
  const id = process.env.GOOGLE_SPREADSHEET_ID;

  if (!id) {
    throw new Error('GOOGLE_SPREADSHEET_ID is not configured');
  }

  return id;
}

export async function readRows(
  range: string
): Promise<unknown[][]> {
  const response = await sheets.spreadsheets.values.get({
    spreadsheetId: getSpreadsheetId(),
    range,
    valueRenderOption: 'UNFORMATTED_VALUE',
  });

  return response.data.values ?? [];
}

export async function appendRow(
  range: string,
  values: (string | number | boolean)[]
): Promise<void> {
  await sheets.spreadsheets.values.append({
    spreadsheetId: getSpreadsheetId(),
    range,
    valueInputOption: 'RAW',
    insertDataOption: 'INSERT_ROWS',
    requestBody: {
      values: [values],
    },
  });
}

console.log('Google configuration:', {
    hasCredentials: !!process.env.GOOGLE_CREDENTIALS_JSON,
    hasSpreadsheetId: !!process.env.GOOGLE_SPREADSHEET_ID,
    credentialsLength: process.env.GOOGLE_CREDENTIALS_JSON?.length
});
