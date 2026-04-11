/**
 * Google Apps Script — Meeting Notes Sheet bootstrap.
 *
 * HOW TO USE:
 * 1. Create a new Google Sheet.
 * 2. Extensions → Apps Script.
 * 3. Paste this file, save, and run `setupSheets` once.
 * 4. Approve the permissions prompt.
 * 5. Copy the Sheet ID from the URL into GOOGLE_SHEETS_ID.
 */

function setupSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  buildMeetingLog_(ss);
  buildActionItems_(ss);
  SpreadsheetApp.getUi().alert('✅ Meeting Notes sheets ready.');
}

function buildMeetingLog_(ss) {
  const name = 'MeetingLog';
  const sheet = ss.getSheetByName(name) || ss.insertSheet(name);
  sheet.clear();

  const headers = [
    'Date (ISO)',
    'Channel ID',
    'Channel Name',
    'Guild ID',
    'Trigger Type',
    'Participant Count',
    'Duration (mins)',
    'Summary Snippet',
    'Action Item Count',
    'Decision Count',
    'Open Question Count',
    'Gemini Tokens Used',
    'Thread URL',
    'Processed At',
  ];

  sheet.getRange(1, 1, 1, headers.length).setValues([headers])
    .setFontWeight('bold').setBackground('#1F2937').setFontColor('#FFFFFF');
  sheet.setFrozenRows(1);
  sheet.setColumnWidths(1, headers.length, 160);

  // Alternate row colors via banding.
  sheet.getRange(1, 1, Math.max(sheet.getMaxRows(), 100), headers.length)
    .applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY);

  // Validation on Trigger Type column.
  const triggerRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['slash_command', 'vc_end', 'scheduled'], true)
    .build();
  sheet.getRange('E2:E').setDataValidation(triggerRule);
}

function buildActionItems_(ss) {
  const name = 'ActionItems';
  const sheet = ss.getSheetByName(name) || ss.insertSheet(name);
  sheet.clear();

  const headers = [
    'Date',
    'Channel Name',
    'Task',
    'Owner',
    'Priority',
    'Due Date',
    'Status',
    'Meeting Thread URL',
  ];

  sheet.getRange(1, 1, 1, headers.length).setValues([headers])
    .setFontWeight('bold').setBackground('#1F2937').setFontColor('#FFFFFF');
  sheet.setFrozenRows(1);
  sheet.setColumnWidths(1, headers.length, 160);

  sheet.getRange(1, 1, Math.max(sheet.getMaxRows(), 100), headers.length)
    .applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY);

  const priorityRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['high', 'medium', 'low'], true).build();
  const statusRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['open', 'in-progress', 'done'], true).build();

  sheet.getRange('E2:E').setDataValidation(priorityRule);
  sheet.getRange('G2:G').setDataValidation(statusRule);
}
