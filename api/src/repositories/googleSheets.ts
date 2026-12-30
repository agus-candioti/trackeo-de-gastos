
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

// Each database tab is a fixed-width table beginning in column A.
const appendWidths = {
  expenses: 15,
  income: 9,
  recurring_expenses: 13,
  installments: 12,
  savings_goals: 6,
  shared_ledger: 12,
} as const;

export async function appendRow(
  tab: keyof typeof appendWidths,
  values: readonly unknown[]
): Promise<void> {
  if (values.length !== appendWidths[tab]) {
    throw new Error('Unexpected row width for ' + tab);
  }
  const cells = values.map(value => {
    if (typeof value === 'number' && Number.isFinite(value)) {
      return { userEnteredValue: { numberValue: value } };
    }
    if (typeof value === 'boolean') {
      return { userEnteredValue: { boolValue: value } };
    }
    if (typeof value === 'string') {
      return { userEnteredValue: { stringValue: value } };
    }
    throw new Error('Unsupported cell value for ' + tab);
  });

  const spreadsheetId = getSpreadsheetId();
  const metadata = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: 'sheets(properties(sheetId,title))',
  });
  const sheetId = metadata.data.sheets?.find(
    sheet => sheet.properties?.title === tab
  )?.properties?.sheetId;
  if (sheetId == null) {
    throw new Error('Missing sheet: ' + tab);
  }

  // values.append discovers a logical table and can start in a later column.
  // appendCells targets the physical sheet, always writing the row from A.
  await sheets.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: {
      requests: [{
        appendCells: {
          sheetId,
          rows: [{ values: cells }],
          fields: 'userEnteredValue',
        },
      }],
    },
  });
}

console.log('Google configuration:', {
    hasCredentials: !!process.env.GOOGLE_CREDENTIALS_JSON,
    hasSpreadsheetId: !!process.env.GOOGLE_SPREADSHEET_ID,
    credentialsLength: process.env.GOOGLE_CREDENTIALS_JSON?.length
});
