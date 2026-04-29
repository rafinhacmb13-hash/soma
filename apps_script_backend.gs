/**
 * Backend Google Apps Script para usar Google Sheets como banco de dados
 * do gerador de propostas Somadatta.
 *
 * COMO USAR
 * 1) Crie uma planilha Google
 * 2) Copie o ID da planilha e substitua em SPREADSHEET_ID
 * 3) Abra Extensões > Apps Script
 * 4) Cole este arquivo inteiro
 * 5) Publique como Aplicativo da Web
 * 6) Permissão: "Qualquer pessoa com o link"
 * 7) Cole a URL gerada no frontend
 */

const SPREADSHEET_ID = '1HXMeW-X6ZslmxMmfhBEiTk7Wo5hTcIO3_fKeRcEKx3M';
const SHEET_NAME = 'propostas';

const HEADERS = [
  'proposalNumber',
  'proposalDate',
  'validityDays',
  'sellerName',
  'clientName',
  'clientContact',
  'clientDocument',
  'clientPhone',
  'clientEmail',
  'total',
  'updatedAt',
  'json'
];

function doGet(e) {
  try {
    const action = getAction_(e);

    if (action === 'ping') {
      return jsonResponse_({
        ok: true,
        message: 'Apps Script online',
        timestamp: new Date().toISOString()
      });
    }

    if (action === 'get') {
      const proposalNumber = getParam_(e, 'proposalNumber');
      if (!proposalNumber) {
        return jsonResponse_({ ok: false, message: 'proposalNumber não informado.' });
      }

      const draft = getDraft_(proposalNumber);
      return jsonResponse_({
        ok: true,
        draft: draft || null
      });
    }

    const drafts = listDrafts_();

    return jsonResponse_({
      ok: true,
      drafts
    });
  } catch (error) {
    return jsonResponse_({
      ok: false,
      message: error.message || 'Erro inesperado no Apps Script.'
    });
  }
}

function doPost(e) {
  try {
    const body = parseBody_(e);
    const action = String(body.action || '').trim().toLowerCase();

    if (action === 'ping') {
      return jsonResponse_({
        ok: true,
        message: 'Apps Script online',
        timestamp: new Date().toISOString()
      });
    }

    if (action === 'save') {
      const data = body.data || {};
      const saved = saveDraft_(data);

      return jsonResponse_({
        ok: true,
        message: 'Rascunho salvo com sucesso.',
        draft: saved
      });
    }

    if (action === 'delete') {
      const proposalNumber = String(body.proposalNumber || '').trim();
      if (!proposalNumber) {
        return jsonResponse_({
          ok: false,
          message: 'proposalNumber não informado para exclusão.'
        });
      }

      const deleted = deleteDraft_(proposalNumber);

      return jsonResponse_({
        ok: true,
        deleted
      });
    }

    return jsonResponse_({
      ok: false,
      message: 'Ação inválida. Use save, delete ou ping.'
    });
  } catch (error) {
    return jsonResponse_({
      ok: false,
      message: error.message || 'Erro inesperado no Apps Script.'
    });
  }
}

function getSheet_() {
  if (!SPREADSHEET_ID || SPREADSHEET_ID === 'COLE_AQUI_O_ID_DA_PLANILHA') {
    throw new Error('Defina o ID da planilha em SPREADSHEET_ID antes de publicar o Apps Script.');
  }

  const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID);
  let sheet = spreadsheet.getSheetByName(SHEET_NAME);

  if (!sheet) {
    sheet = spreadsheet.insertSheet(SHEET_NAME);
  }

  ensureHeader_(sheet);
  return sheet;
}

function ensureHeader_(sheet) {
  const currentHeader = sheet.getRange(1, 1, 1, HEADERS.length).getValues()[0];
  const hasHeader = HEADERS.every(function(header, index) {
    return String(currentHeader[index] || '') === header;
  });

  if (!hasHeader) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    sheet.setFrozenRows(1);
  }
}

function listDrafts_() {
  const sheet = getSheet_();
  const lastRow = sheet.getLastRow();

  if (lastRow <= 1) return [];

  const values = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getValues();

  const drafts = values.map(function(row) {
    return {
      proposalNumber: String(row[0] || ''),
      proposalDate: row[1] || '',
      validityDays: row[2] || '',
      sellerName: row[3] || '',
      clientName: row[4] || '',
      clientContact: row[5] || '',
      clientDocument: row[6] || '',
      clientPhone: row[7] || '',
      clientEmail: row[8] || '',
      total: row[9] || 0,
      updatedAt: row[10] || '',
      data: safeParse_(row[11])
    };
  }).filter(function(item) {
    return item.proposalNumber;
  });

  drafts.sort(function(a, b) {
    const aTime = new Date(a.updatedAt || 0).getTime();
    const bTime = new Date(b.updatedAt || 0).getTime();
    return bTime - aTime;
  });

  return drafts;
}

function getDraft_(proposalNumber) {
  const sheet = getSheet_();
  const lastRow = sheet.getLastRow();

  if (lastRow <= 1) return null;

  const values = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getValues();

  for (var i = 0; i < values.length; i += 1) {
    if (String(values[i][0] || '') === String(proposalNumber)) {
      return safeParse_(values[i][11]);
    }
  }

  return null;
}

function saveDraft_(data) {
  const sheet = getSheet_();
  const proposalNumber = String(data.proposalNumber || '').trim();

  if (!proposalNumber) {
    throw new Error('proposalNumber é obrigatório para salvar.');
  }

  const rowData = [
    proposalNumber,
    data.proposalDate || '',
    data.validityDays || '',
    data.sellerName || '',
    data.clientName || '',
    data.clientContact || '',
    data.clientDocument || '',
    data.clientPhone || '',
    data.clientEmail || '',
    Number(data.total || 0),
    data.updatedAt || new Date().toISOString(),
    JSON.stringify(data)
  ];

  const rowIndex = findRowByProposalNumber_(sheet, proposalNumber);

  if (rowIndex > 0) {
    sheet.getRange(rowIndex, 1, 1, HEADERS.length).setValues([rowData]);
  } else {
    sheet.appendRow(rowData);
  }

  return data;
}

function deleteDraft_(proposalNumber) {
  const sheet = getSheet_();
  const rowIndex = findRowByProposalNumber_(sheet, proposalNumber);

  if (rowIndex > 0) {
    sheet.deleteRow(rowIndex);
    return true;
  }

  return false;
}

function findRowByProposalNumber_(sheet, proposalNumber) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return -1;

  const values = sheet.getRange(2, 1, lastRow - 1, 1).getValues();

  for (var i = 0; i < values.length; i += 1) {
    if (String(values[i][0] || '') === String(proposalNumber)) {
      return i + 2;
    }
  }

  return -1;
}

function getAction_(e) {
  return String(getParam_(e, 'action') || 'list').trim().toLowerCase();
}

function getParam_(e, key) {
  if (!e || !e.parameter) return '';
  return e.parameter[key] || '';
}

function parseBody_(e) {
  const raw = e && e.postData && e.postData.contents
    ? String(e.postData.contents)
    : '{}';

  try {
    return JSON.parse(raw);
  } catch (error) {
    throw new Error('JSON inválido enviado ao Apps Script.');
  }
}

function safeParse_(value) {
  try {
    return JSON.parse(value || '{}');
  } catch (error) {
    return {};
  }
}

function jsonResponse_(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
