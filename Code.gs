const AUDITEE_ALLOWED_ACTIONS_SERVER = [
  'login', 'logout', 'getAuditSessions', 'getAuditSessionDetail',
  'getTrialReports', 'getTrialReportDetail', 'getMeetingMinutes', 'getMeetingMinuteDetail'
];

function doGet(e) {
  return jsonResponse_({ success: true, message: 'YUNAKO Audit & Task Hub API Aktif', timestamp: formatNow_() });
}

function doPost(e) {
  try {
    const rawBody = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    const req = JSON.parse(rawBody);
    const action = String(req.action || '').trim();
    const token = String(req.token || '').trim();
    const payload = req.payload || {};

    if (!action) return jsonResponse_({ success: false, message: 'Parameter action wajib diisi.' });
    if (action === 'login') return jsonResponse_({ success: true, message: 'Login berhasil.', data: handleLogin_(payload) });

    const user = getSessionUser_(token);
    if (!user) return jsonResponse_({ success: false, errorCode: 'UNAUTHORIZED', message: 'Sesi berakhir atau tidak valid.' });
    if (String(user.Role).trim().toLowerCase() === 'auditee' && AUDITEE_ALLOWED_ACTIONS_SERVER.indexOf(action) === -1) {
      return jsonResponse_({ success: false, message: 'Akses ditolak: Role Auditee hanya memiliki akses lihat.' });
    }

    let resultData = null;
    let resultMessage = 'Berhasil.';
    switch (action) {
      case 'logout': CacheService.getScriptCache().remove('SESSION_' + token); resultMessage = 'Logout berhasil.'; break;
      case 'changePassword': resultData = handleChangePassword_(user, payload); logActivity_(user, 'PASSWORD', 'Ubah password'); resultMessage = 'Password diperbarui.'; break;
      case 'getDashboardData': resultData = handleGetDashboardData_(user); break;
      case 'getSchedules': resultData = handleGetSchedules_(); break;
      case 'saveSchedule': resultData = handleSaveSchedule_(user, payload); logActivity_(user, 'SCHEDULE', 'Tambah jadwal: ' + payload.Judul_Agenda); resultMessage = 'Jadwal disimpan.'; break;
      case 'deleteSchedule': resultData = handleDeleteById_('Schedules', 'Schedule_ID', payload.Schedule_ID); logActivity_(user, 'SCHEDULE', 'Hapus jadwal: ' + payload.Schedule_ID); resultMessage = 'Jadwal dihapus.'; break;
      case 'getTasks': resultData = handleGetTasks_(); break;
      case 'saveTask': resultData = handleSaveTask_(user, payload); logActivity_(user, 'TASK', 'Buat tugas: ' + payload.Judul_Tugas); resultMessage = 'Tugas dibuat.'; break;
      case 'updateTaskStatus': resultData = handleUpdateTaskStatus_(user, payload); logActivity_(user, 'TASK', 'Update tugas: ' + payload.Task_ID); resultMessage = 'Progres tugas diperbarui.'; break;
      case 'getAuditTemplates': resultData = handleGetAuditTemplates_(); break;
      case 'getTemplateDetail': resultData = handleGetTemplateDetail_(payload.Template_ID); break;
      case 'saveAuditTemplate': resultData = handleSaveAuditTemplate_(user, payload); logActivity_(user, 'TEMPLATE', 'Simpan template: ' + payload.Nama_Checklist); resultMessage = 'Template disimpan.'; break;
      case 'getAuditSessions': resultData = handleGetAuditSessions_(); break;
      case 'createAuditSession': resultData = handleCreateAuditSession_(user, payload); logActivity_(user, 'AUDIT', 'Mulai audit: ' + resultData.Audit_ID); resultMessage = 'Sesi audit siap.'; break;
      case 'getAuditSessionDetail': resultData = handleGetAuditSessionDetail_(payload.Audit_ID); break;
      case 'saveAuditAnswer': resultData = handleSaveAuditAnswer_(payload); resultMessage = 'Jawaban tersimpan.'; break;
      case 'uploadAuditPhoto': resultData = handleUploadAuditPhoto_(payload); resultMessage = 'Foto audit terunggah.'; break;
      case 'submitAuditSession': resultData = handleSubmitAuditSession_(user, payload); logActivity_(user, 'AUDIT', 'Submit audit: ' + payload.Audit_ID); resultMessage = 'Audit disubmit.'; break;
      case 'getTrialReports': resultData = handleGetTrialReports_(); break;
      case 'getTrialReportDetail': resultData = handleGetTrialReportDetail_(payload.Trial_ID); break;
      case 'saveTrialReport': resultData = handleSaveTrialReport_(user, payload); logActivity_(user, 'TRIAL', 'Simpan Trial Report: ' + resultData.Trial_ID); resultMessage = 'Activity Trial Report disimpan.'; break;
      case 'uploadTrialPhoto': resultData = handleUploadTrialPhoto_(payload); resultMessage = 'Foto trial terunggah.'; break;
      case 'getMeetingMinutes': resultData = handleGetMeetingMinutes_(user); break;
      case 'getMeetingMinuteDetail': resultData = handleGetMeetingMinuteDetail_(user, payload.Meeting_ID); break;
      case 'generateMeetingDraftAI': resultData = handleGenerateMeetingDraftAI_(payload); resultMessage = 'Draft notulen disusun.'; break;
      case 'saveMeetingMinute': resultData = handleSaveMeetingMinute_(user, payload); logActivity_(user, 'MEETING', 'Simpan Notulen: ' + resultData.Meeting_ID); resultMessage = 'Notulen disimpan.'; break;
      case 'uploadMeetingPhoto': resultData = handleUploadMeetingPhoto_(payload); resultMessage = 'Foto meeting terunggah.'; break;
      case 'deleteMeetingMinute': resultData = handleDeleteById_('Meeting_Minutes', 'Meeting_ID', payload.Meeting_ID); logActivity_(user, 'MEETING', 'Hapus notulen: ' + payload.Meeting_ID); resultMessage = 'Notulen dihapus.'; break;
      case 'getUsers': if (user.Role !== 'Admin') throw new Error('Akses khusus Admin.'); resultData = handleGetUsers_(); break;
      case 'saveUser': if (user.Role !== 'Admin') throw new Error('Akses khusus Admin.'); resultData = handleSaveUser_(payload); logActivity_(user, 'USER', 'Simpan user: ' + payload.Username); resultMessage = 'User disimpan.'; break;
      case 'getActivityLogs': if (user.Role !== 'Admin') throw new Error('Akses khusus Admin.'); resultData = handleGetActivityLogs_(); break;
      default: throw new Error('Action tidak dikenali: ' + action);
    }
    return jsonResponse_({ success: true, message: resultMessage, data: resultData });
  } catch (err) {
    return jsonResponse_({ success: false, message: err && err.message ? err.message : String(err) });
  }
}

function jsonResponse_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }
function getSheet_(name) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!sheet) throw new Error('Sheet "' + name + '" tidak ditemukan.');
  return sheet;
}
function formatNow_() { return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss'); }
function formatToday_() { return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd'); }
function formatDateTag_() { return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMdd'); }

function normalizeCell_(val, headerName) {
  if (val === null || val === undefined) return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    const tz = Session.getScriptTimeZone(), h = String(headerName || '');
    if (h.indexOf('Waktu') > -1) return Utilities.formatDate(val, tz, 'HH:mm');
    if (h.indexOf('Timestamp') > -1 || h.indexOf('_At') > -1) return Utilities.formatDate(val, tz, 'yyyy-MM-dd HH:mm:ss');
    return Utilities.formatDate(val, tz, 'yyyy-MM-dd');
  }
  return val;
}

function sheetToObjects_(sheet) {
  const lastRow = sheet.getLastRow(), lastCol = sheet.getLastColumn();
  if (lastRow <= 1 || lastCol === 0) return [];
  const values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  const headers = values[0].map(function(h) { return String(h).trim(); });
  const list = [];
  for (let i = 1; i < values.length; i++) {
    const row = values[i], obj = {};
    let hasValue = false;
    for (let c = 0; c < headers.length; c++) {
      if (!headers[c]) continue;
      const v = normalizeCell_(row[c], headers[c]);
      if (v !== '') hasValue = true;
      obj[headers[c]] = v;
    }
    if (hasValue) list.push(obj);
  }
  return list;
}

function buildRowFromHeaders_(headers, dataObj) {
  return headers.map(function(h) {
    const key = String(h).trim();
    return Object.prototype.hasOwnProperty.call(dataObj, key) ? dataObj[key] : '';
  });
}

function generateNextId_(sheet, idHeader, prefix) {
  const fullPrefix = prefix + '-' + formatDateTag_() + '-';
  let maxSeq = 0;
  sheetToObjects_(sheet).forEach(function(r) {
    const id = String(r[idHeader] || '');
    if (id.indexOf(fullPrefix) === 0) {
      const num = parseInt(id.substring(fullPrefix.length), 10);
      if (!isNaN(num) && num > maxSeq) maxSeq = num;
    }
  });
  return fullPrefix + ('000' + (maxSeq + 1)).slice(-3);
}

function handleDeleteById_(sheetName, idHeader, targetId) {
  const sheet = getSheet_(sheetName), data = sheet.getDataRange().getValues();
  const headers = data[0].map(function(h) { return String(h).trim(); }), colId = headers.indexOf(idHeader);
  const cleanTarget = String(targetId || '').trim();
  for (let i = data.length - 1; i >= 1; i--) {
    if (String(data[i][colId]).trim() === cleanTarget) { sheet.deleteRow(i + 1); return { deleted: cleanTarget }; }
  }
  throw new Error('Data ' + cleanTarget + ' tidak ditemukan.');
}

function normalizePlainPassword_(val) { return val === null || val === undefined ? '' : String(val).trim(); }
function getPasswordColIndex_(headers) { const idx = headers.indexOf('Password'); return idx === -1 ? headers.indexOf('Password_Hash') : idx; }
function getUserMapById_() {
  const map = {};
  sheetToObjects_(getSheet_('Users')).forEach(function(u) { map[String(u.User_ID).trim()] = u; });
  return map;
}

function getSessionUser_(token) {
  if (!token) return null;
  const userId = CacheService.getScriptCache().get('SESSION_' + token);
  if (!userId) return null;
  const found = sheetToObjects_(getSheet_('Users')).find(function(u) { return String(u.User_ID).trim() === String(userId).trim(); });
  if (!found || !(found.Status_Aktif === true || String(found.Status_Aktif).toUpperCase() === 'TRUE' || found.Status_Aktif === 1)) return null;
  return { User_ID: found.User_ID, Username: found.Username, Nama_Lengkap: found.Nama_Lengkap, Role: found.Role, Departemen: found.Departemen };
}

function logActivity_(user, actionType, detail) {
  try {
    const sheet = getSheet_('Activity_Logs');
    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(function(h) { return String(h).trim(); });
    sheet.appendRow(buildRowFromHeaders_(headers, {
      Log_ID: 'LOG-' + Date.now(), Timestamp: formatNow_(),
      User_ID: user ? user.User_ID : 'SYSTEM', User_Nama: user ? user.Nama_Lengkap : 'System',
      Action_Type: actionType, Detail_Aktivitas: detail
    }));
  } catch (e) {}
}

function saveBase64ImageToDrive_(base64Data, mimeType, fileNamePrefix) {
  const scriptProps = PropertiesService.getScriptProperties();
  let folderId = scriptProps.getProperty('EVIDENCE_FOLDER_ID'), folder;
  if (folderId) { try { folder = DriveApp.getFolderById(folderId); } catch (e) { folder = null; } }
  if (!folder) {
    const folders = DriveApp.getFoldersByName('YUNAKO_Audit_Hub_Evidence');
    folder = folders.hasNext() ? folders.next() : DriveApp.createFolder('YUNAKO_Audit_Hub_Evidence');
    scriptProps.setProperty('EVIDENCE_FOLDER_ID', folder.getId());
  }
  const cleanBase64 = String(base64Data || '').replace(/^data:image\/\w+;base64,/, '');
  const blob = Utilities.newBlob(Utilities.base64Decode(cleanBase64), mimeType || 'image/jpeg', fileNamePrefix + '_' + Date.now() + '.jpg');
  const file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  const fileId = file.getId();
  return { fileId: fileId, url: 'https://drive.google.com/thumbnail?id=' + fileId + '&sz=w1200' };
}

function handleLogin_(payload) {
  const username = String(payload.username || '').trim().toLowerCase(), inputPassword = normalizePlainPassword_(payload.password);
  if (!username || !inputPassword) throw new Error('Username dan password wajib diisi.');
  const sheet = getSheet_('Users'), data = sheet.getDataRange().getValues();
  const headers = data[0].map(function(h) { return String(h).trim(); });
  const colId = headers.indexOf('User_ID'), colUser = headers.indexOf('Username'), colPass = getPasswordColIndex_(headers);
  const colNama = headers.indexOf('Nama_Lengkap'), colRole = headers.indexOf('Role'), colDept = headers.indexOf('Departemen'), colAktif = headers.indexOf('Status_Aktif');
  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    if (String(row[colUser] || '').trim().toLowerCase() === username) {
      if (!(row[colAktif] === true || String(row[colAktif]).toUpperCase() === 'TRUE' || row[colAktif] === 1)) throw new Error('Akun dinonaktifkan.');
      if (normalizePlainPassword_(row[colPass]) !== inputPassword) throw new Error('Password salah.');
      const token = Utilities.getUuid();
      CacheService.getScriptCache().put('SESSION_' + token, String(row[colId]).trim(), 21600);
      const userObj = { User_ID: row[colId], Username: row[colUser], Nama_Lengkap: row[colNama], Role: row[colRole], Departemen: row[colDept] };
      logActivity_(userObj, 'LOGIN', 'Login berhasil');
      return { token: token, user: userObj };
    }
  }
  throw new Error('Username tidak ditemukan.');
}

function handleChangePassword_(user, payload) {
  const oldPass = normalizePlainPassword_(payload.oldPassword), newPass = normalizePlainPassword_(payload.newPassword);
  if (!oldPass || !newPass || newPass.length < 4) throw new Error('Password baru minimal 4 karakter.');
  const sheet = getSheet_('Users'), data = sheet.getDataRange().getValues();
  const headers = data[0].map(function(h) { return String(h).trim(); });
  const colId = headers.indexOf('User_ID'), colPass = getPasswordColIndex_(headers);
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][colId]).trim() === String(user.User_ID).trim()) {
      if (normalizePlainPassword_(data[i][colPass]) !== oldPass) throw new Error('Password lama tidak sesuai.');
      const cell = sheet.getRange(i + 1, colPass + 1);
      cell.setNumberFormat('@');
      cell.setValue(newPass);
      return { updated: true };
    }
  }
  throw new Error('User tidak ditemukan.');
}

function handleGetUsers_() {
  return sheetToObjects_(getSheet_('Users')).map(function(u) {
    return { User_ID: u.User_ID, Username: u.Username, Nama_Lengkap: u.Nama_Lengkap, Role: u.Role, Departemen: u.Departemen, Status_Aktif: u.Status_Aktif === true || String(u.Status_Aktif).toUpperCase() === 'TRUE' };
  });
}

function handleSaveUser_(payload) {
  const sheet = getSheet_('Users'), data = sheet.getDataRange().getValues();
  const headers = data[0].map(function(h) { return String(h).trim(); });
  const colId = headers.indexOf('User_ID'), colUser = headers.indexOf('Username'), colPass = getPasswordColIndex_(headers);
  const colNama = headers.indexOf('Nama_Lengkap'), colRole = headers.indexOf('Role'), colDept = headers.indexOf('Departemen'), colAktif = headers.indexOf('Status_Aktif');
  const username = String(payload.Username || '').trim(), password = normalizePlainPassword_(payload.Password);
  if (payload.User_ID) {
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][colId]).trim() === String(payload.User_ID).trim()) {
        sheet.getRange(i + 1, colUser + 1).setValue(username);
        sheet.getRange(i + 1, colNama + 1).setValue(String(payload.Nama_Lengkap || '').trim());
        sheet.getRange(i + 1, colRole + 1).setValue(payload.Role);
        sheet.getRange(i + 1, colDept + 1).setValue(String(payload.Departemen || '').trim());
        sheet.getRange(i + 1, colAktif + 1).setValue(Boolean(payload.Status_Aktif));
        if (password) { const c = sheet.getRange(i + 1, colPass + 1); c.setNumberFormat('@'); c.setValue(password); }
        return { User_ID: payload.User_ID };
      }
    }
    throw new Error('User tidak ditemukan.');
  }
  if (!username || !password) throw new Error('Username dan Password wajib diisi.');
  for (let j = 1; j < data.length; j++) {
    if (String(data[j][colUser]).trim().toLowerCase() === username.toLowerCase()) throw new Error('Username sudah terdaftar.');
  }
  const newUserId = 'USR-' + ('000' + data.length).slice(-3);
  sheet.appendRow(buildRowFromHeaders_(headers, { User_ID: newUserId, Username: username, Password: password, Nama_Lengkap: String(payload.Nama_Lengkap || '').trim(), Role: payload.Role || 'Auditor', Departemen: String(payload.Departemen || '').trim(), Status_Aktif: true }));
  sheet.getRange(sheet.getLastRow(), colPass + 1).setNumberFormat('@');
  return { User_ID: newUserId };
}

function handleGetActivityLogs_() { return sheetToObjects_(getSheet_('Activity_Logs')).reverse().slice(0, 100); }

function handleGetDashboardData_(user) {
  const today = formatToday_(), tasks = handleGetTasks_(), schedules = handleGetSchedules_(), audits = sheetToObjects_(getSheet_('Audit_Sessions'));
  const activeTasks = tasks.filter(function(t) { return t.Status_Task !== 'Done'; });
  const urgentTasks = activeTasks.filter(function(t) { return t.Prioritas === 'Urgent' || t.Prioritas === 'High'; });
  const todaySchedules = schedules.filter(function(s) { return s.Tanggal_Mulai === today; });
  const draftAudits = audits.filter(function(a) { return a.Status_Audit === 'Draft'; });
  const submittedAudits = audits.filter(function(a) { return a.Status_Audit === 'Submitted'; });
  let avgCompliance = 0;
  if (submittedAudits.length > 0) {
    avgCompliance = Math.round((submittedAudits.reduce(function(acc, item) { return acc + Number(item.Persentase_Kepatuhan || 0); }, 0) / submittedAudits.length) * 10) / 10;
  }
  return { kpi: { activeTasksCount: activeTasks.length, urgentTasksCount: urgentTasks.length, todaySchedulesCount: todaySchedules.length, draftAuditsCount: draftAudits.length, avgCompliance: avgCompliance }, todaySchedules: todaySchedules, priorityTasks: activeTasks.slice(0, 6), users: handleGetUsers_() };
}

function handleGetSchedules_() {
  const userMap = getUserMapById_();
  return sheetToObjects_(getSheet_('Schedules')).map(function(s) {
    if (!s.PIC_Nama && s.PIC_User_ID && userMap[s.PIC_User_ID]) s.PIC_Nama = userMap[s.PIC_User_ID].Nama_Lengkap;
    return s;
  }).reverse();
}

function handleSaveSchedule_(user, payload) {
  const sheet = getSheet_('Schedules'), headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(function(h) { return String(h).trim(); });
  const userMap = getUserMapById_(), picId = String(payload.PIC_User_ID || user.User_ID).trim();
  const rowObj = { Schedule_ID: generateNextId_(sheet, 'Schedule_ID', 'SCH'), Judul_Agenda: String(payload.Judul_Agenda || '').trim(), Kategori: String(payload.Kategori || 'Audit Terjadwal').trim(), Tanggal_Mulai: String(payload.Tanggal_Mulai || formatToday_()).trim(), Waktu_Mulai: String(payload.Waktu_Mulai || '09:00').trim(), Waktu_Selesai: String(payload.Waktu_Selesai || '10:00').trim(), Lokasi_Area: String(payload.Lokasi_Area || '').trim(), PIC_User_ID: picId, PIC_Nama: userMap[picId] ? userMap[picId].Nama_Lengkap : user.Nama_Lengkap, Deskripsi: String(payload.Deskripsi || '').trim(), Status_Agenda: 'Terjadwal' };
  sheet.appendRow(buildRowFromHeaders_(headers, rowObj));
  return rowObj;
}

function handleGetTasks_() {
  const userMap = getUserMapById_();
  return sheetToObjects_(getSheet_('Tasks')).map(function(t) {
    if (!t.Assignee_Nama && t.Assignee_User_ID && userMap[t.Assignee_User_ID]) t.Assignee_Nama = userMap[t.Assignee_User_ID].Nama_Lengkap;
    if (!t.Status_Task) t.Status_Task = 'To Do';
    return t;
  }).reverse();
}

function handleSaveTask_(user, payload) {
  const sheet = getSheet_('Tasks'), headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(function(h) { return String(h).trim(); });
  const userMap = getUserMapById_(), assigneeId = String(payload.Assignee_User_ID || user.User_ID).trim(), nowStr = formatNow_();
  const rowObj = { Task_ID: generateNextId_(sheet, 'Task_ID', 'TSK'), Judul_Tugas: String(payload.Judul_Tugas || '').trim(), Deskripsi: String(payload.Deskripsi || '').trim(), Prioritas: String(payload.Prioritas || 'Medium').trim(), Due_Date: String(payload.Due_Date || formatToday_()).trim(), Assignee_User_ID: assigneeId, Assignee_Nama: userMap[assigneeId] ? userMap[assigneeId].Nama_Lengkap : user.Nama_Lengkap, Status_Task: 'To Do', Related_Audit_ID: String(payload.Related_Audit_ID || '').trim(), Catatan_Penyelesaian: '', Created_At: nowStr, Updated_At: nowStr };
  sheet.appendRow(buildRowFromHeaders_(headers, rowObj));
  return rowObj;
}

function handleUpdateTaskStatus_(user, payload) {
  const sheet = getSheet_('Tasks'), data = sheet.getDataRange().getValues(), headers = data[0].map(function(h) { return String(h).trim(); });
  const colId = headers.indexOf('Task_ID'), colStatus = headers.indexOf('Status_Task'), colNotes = headers.indexOf('Catatan_Penyelesaian'), colUpdated = headers.indexOf('Updated_At');
  const targetId = String(payload.Task_ID || '').trim(), newStatus = String(payload.Status_Task || '').trim();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][colId]).trim() === targetId) {
      sheet.getRange(i + 1, colStatus + 1).setValue(newStatus);
      if (colNotes > -1) sheet.getRange(i + 1, colNotes + 1).setValue(String(payload.Catatan_Penyelesaian || '').trim());
      if (colUpdated > -1) sheet.getRange(i + 1, colUpdated + 1).setValue(formatNow_());
      return { Task_ID: targetId, Status_Task: newStatus };
    }
  }
  throw new Error('Tugas ' + targetId + ' tidak ditemukan.');
}

function handleGetAuditTemplates_() {
  return sheetToObjects_(getSheet_('Audit_Templates')).filter(function(t) { return t.Status_Aktif === true || String(t.Status_Aktif).toUpperCase() === 'TRUE' || t.Status_Aktif === ''; });
}

function handleGetTemplateDetail_(templateId) {
  const tmpl = sheetToObjects_(getSheet_('Audit_Templates')).find(function(t) { return String(t.Template_ID).trim() === String(templateId).trim(); });
  if (!tmpl) throw new Error('Template tidak ditemukan.');
  tmpl.items = sheetToObjects_(getSheet_('Audit_Template_Items')).filter(function(it) { return String(it.Template_ID).trim() === String(templateId).trim(); }).sort(function(a, b) { return Number(a.Urutan || 0) - Number(b.Urutan || 0); });
  return tmpl;
}

function handleSaveAuditTemplate_(user, payload) {
  const tmplSheet = getSheet_('Audit_Templates'), itemSheet = getSheet_('Audit_Template_Items');
  const tmplHeaders = tmplSheet.getRange(1, 1, 1, tmplSheet.getLastColumn()).getValues()[0].map(function(h) { return String(h).trim(); });
  const itemHeaders = itemSheet.getRange(1, 1, 1, itemSheet.getLastColumn()).getValues()[0].map(function(h) { return String(h).trim(); });
  const items = Array.isArray(payload.items) ? payload.items : [];
  let templateId = String(payload.Template_ID || '').trim();
  if (templateId) {
    const data = tmplSheet.getDataRange().getValues(), colId = tmplHeaders.indexOf('Template_ID');
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][colId]).trim() === templateId) {
        tmplSheet.getRange(i + 1, 1, 1, tmplHeaders.length).setValues([buildRowFromHeaders_(tmplHeaders, { Template_ID: templateId, Kode_Dokumen: String(payload.Kode_Dokumen || '').trim(), Nama_Checklist: String(payload.Nama_Checklist || '').trim(), Kategori_Audit: String(payload.Kategori_Audit || 'Internal Quality').trim(), Deskripsi: String(payload.Deskripsi || '').trim(), Total_Items: items.length, Status_Aktif: true })]);
        break;
      }
    }
    const itemData = itemSheet.getDataRange().getValues(), colItemTmplId = itemHeaders.indexOf('Template_ID');
    for (let r = itemData.length - 1; r >= 1; r--) { if (String(itemData[r][colItemTmplId]).trim() === templateId) itemSheet.deleteRow(r + 1); }
  } else {
    templateId = 'TMPL-' + ('000' + tmplSheet.getLastRow()).slice(-3);
    tmplSheet.appendRow(buildRowFromHeaders_(tmplHeaders, { Template_ID: templateId, Kode_Dokumen: String(payload.Kode_Dokumen || 'FRM-AUD').trim(), Nama_Checklist: String(payload.Nama_Checklist || '').trim(), Kategori_Audit: String(payload.Kategori_Audit || 'Internal Quality').trim(), Deskripsi: String(payload.Deskripsi || '').trim(), Total_Items: items.length, Status_Aktif: true }));
  }
  items.forEach(function(it, idx) {
    itemSheet.appendRow(buildRowFromHeaders_(itemHeaders, { Item_ID: 'ITM-' + Date.now() + '-' + (idx + 1), Template_ID: templateId, Urutan: idx + 1, Klausul_Ref: String(it.Klausul_Ref || '').trim(), Pertanyaan_Audit: String(it.Pertanyaan_Audit || '').trim(), Panduan_Kriteria: String(it.Panduan_Kriteria || '').trim(), Wajib_Foto: Boolean(it.Wajib_Foto), Bobot_Skor: Number(it.Bobot_Skor || 1) }));
  });
  return { Template_ID: templateId };
}

function handleGetAuditSessions_() { return sheetToObjects_(getSheet_('Audit_Sessions')).reverse(); }

function handleCreateAuditSession_(user, payload) {
  const tmpl = handleGetTemplateDetail_(payload.Template_ID), sessSheet = getSheet_('Audit_Sessions'), ansSheet = getSheet_('Audit_Answers');
  const sessHeaders = sessSheet.getRange(1, 1, 1, sessSheet.getLastColumn()).getValues()[0].map(function(h) { return String(h).trim(); });
  const ansHeaders = ansSheet.getRange(1, 1, 1, ansSheet.getLastColumn()).getValues()[0].map(function(h) { return String(h).trim(); });
  const auditId = generateNextId_(sessSheet, 'Audit_ID', 'AUD');
  const sessObj = { Audit_ID: auditId, Template_ID: tmpl.Template_ID, Kode_Dokumen: tmpl.Kode_Dokumen, Nama_Checklist: tmpl.Nama_Checklist, Schedule_ID: String(payload.Schedule_ID || '').trim(), Area_Objek_Audit: String(payload.Area_Objek_Audit || '').trim(), Tanggal_Audit: String(payload.Tanggal_Audit || formatToday_()).trim(), Auditor_User_ID: user.User_ID, Auditor_Nama: user.Nama_Lengkap, Auditee_User_ID: String(payload.Auditee_User_ID || '').trim(), Auditee_Nama: String(payload.Auditee_Nama || '').trim(), Status_Audit: 'Draft', Persentase_Kepatuhan: 0, Ringkasan_Temuan: '', Created_At: formatNow_(), Submitted_At: '' };
  sessSheet.appendRow(buildRowFromHeaders_(sessHeaders, sessObj));
  tmpl.items.forEach(function(it, idx) {
    ansSheet.appendRow(buildRowFromHeaders_(ansHeaders, { Answer_ID: 'ANS-' + Date.now() + '-' + (idx + 1), Audit_ID: auditId, Item_ID: it.Item_ID, Urutan: it.Urutan, Klausul_Ref: it.Klausul_Ref, Pertanyaan_Audit: it.Pertanyaan_Audit, Panduan_Kriteria: it.Panduan_Kriteria, Wajib_Foto: it.Wajib_Foto, Bobot_Skor: Number(it.Bobot_Skor || 1), Jawaban_Status: 'PENDING', Catatan_Temuan: '', Bukti_Foto_URL: '', Bukti_Foto_Drive_ID: '', Task_ID_Terkait: '' }));
  });
  return sessObj;
}

function handleGetAuditSessionDetail_(auditId) {
  const session = sheetToObjects_(getSheet_('Audit_Sessions')).find(function(s) { return String(s.Audit_ID).trim() === String(auditId).trim(); });
  if (!session) throw new Error('Sesi audit tidak ditemukan.');
  session.answers = sheetToObjects_(getSheet_('Audit_Answers')).filter(function(a) { return String(a.Audit_ID).trim() === String(auditId).trim(); }).sort(function(a, b) { return Number(a.Urutan || 0) - Number(b.Urutan || 0); });
  return session;
}

function handleSaveAuditAnswer_(payload) {
  const sheet = getSheet_('Audit_Answers'), data = sheet.getDataRange().getValues(), headers = data[0].map(function(h) { return String(h).trim(); });
  const colAudit = headers.indexOf('Audit_ID'), colItem = headers.indexOf('Item_ID'), colStatus = headers.indexOf('Jawaban_Status'), colNotes = headers.indexOf('Catatan_Temuan');
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][colAudit]).trim() === String(payload.Audit_ID).trim() && String(data[i][colItem]).trim() === String(payload.Item_ID).trim()) {
      sheet.getRange(i + 1, colStatus + 1).setValue(String(payload.Jawaban_Status || 'PENDING').trim());
      if (colNotes > -1 && payload.Catatan_Temuan !== undefined) sheet.getRange(i + 1, colNotes + 1).setValue(String(payload.Catatan_Temuan || '').trim());
      return { updated: true };
    }
  }
  throw new Error('Item jawaban audit tidak ditemukan.');
}

function handleUploadAuditPhoto_(payload) {
  const uploaded = saveBase64ImageToDrive_(payload.base64Data, payload.mimeType, 'AUDIT_' + payload.Audit_ID + '_' + payload.Item_ID);
  const sheet = getSheet_('Audit_Answers'), data = sheet.getDataRange().getValues(), headers = data[0].map(function(h) { return String(h).trim(); });
  const colAudit = headers.indexOf('Audit_ID'), colItem = headers.indexOf('Item_ID'), colUrl = headers.indexOf('Bukti_Foto_URL'), colDriveId = headers.indexOf('Bukti_Foto_Drive_ID');
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][colAudit]).trim() === String(payload.Audit_ID).trim() && String(data[i][colItem]).trim() === String(payload.Item_ID).trim()) {
      if (colUrl > -1) sheet.getRange(i + 1, colUrl + 1).setValue(uploaded.url);
      if (colDriveId > -1) sheet.getRange(i + 1, colDriveId + 1).setValue(uploaded.fileId);
      break;
    }
  }
  return { Bukti_Foto_URL: uploaded.url, Bukti_Foto_Drive_ID: uploaded.fileId };
}

function handleSubmitAuditSession_(user, payload) {
  const auditId = String(payload.Audit_ID || '').trim(), detail = handleGetAuditSessionDetail_(auditId);
  let totalWeight = 0, okWeight = 0, createdTasksCount = 0;
  const ansSheet = getSheet_('Audit_Answers'), ansData = ansSheet.getDataRange().getValues(), ansHeaders = ansData[0].map(function(h) { return String(h).trim(); });
  const colAnsAudit = ansHeaders.indexOf('Audit_ID'), colAnsItem = ansHeaders.indexOf('Item_ID'), colAnsTask = ansHeaders.indexOf('Task_ID_Terkait');
  const dueWeek = Utilities.formatDate(new Date(Date.now() + 7 * 86400000), Session.getScriptTimeZone(), 'yyyy-MM-dd');

  detail.answers.forEach(function(ans) {
    const w = Number(ans.Bobot_Skor || 1);
    if (ans.Jawaban_Status === 'OK') { totalWeight += w; okWeight += w; }
    else if (ans.Jawaban_Status === 'NG') {
      totalWeight += w;
      if (payload.autoCreateTasks && !ans.Task_ID_Terkait) {
        const createdTask = handleSaveTask_(user, { Judul_Tugas: '[NG Audit] ' + detail.Area_Objek_Audit + ' - Item #' + ans.Urutan, Deskripsi: 'Pertanyaan: ' + ans.Pertanyaan_Audit + '\nTemuan: ' + (ans.Catatan_Temuan || 'Perlu perbaikan.'), Prioritas: 'High', Due_Date: dueWeek, Assignee_User_ID: detail.Auditee_User_ID || user.User_ID, Related_Audit_ID: auditId });
        createdTasksCount++;
        if (colAnsTask > -1) {
          for (let r = 1; r < ansData.length; r++) {
            if (String(ansData[r][colAnsAudit]).trim() === auditId && String(ansData[r][colAnsItem]).trim() === String(ans.Item_ID).trim()) { ansSheet.getRange(r + 1, colAnsTask + 1).setValue(createdTask.Task_ID); break; }
          }
        }
      }
    }
  });

  const scorePct = totalWeight > 0 ? Math.round((okWeight / totalWeight) * 1000) / 10 : 100;
  const sessSheet = getSheet_('Audit_Sessions'), sessData = sessSheet.getDataRange().getValues(), sessHeaders = sessData[0].map(function(h) { return String(h).trim(); });
  const colSessId = sessHeaders.indexOf('Audit_ID'), colSessStatus = sessHeaders.indexOf('Status_Audit'), colSessScore = sessHeaders.indexOf('Persentase_Kepatuhan'), colSessSummary = sessHeaders.indexOf('Ringkasan_Temuan'), colSessSubAt = sessHeaders.indexOf('Submitted_At');
  for (let i = 1; i < sessData.length; i++) {
    if (String(sessData[i][colSessId]).trim() === auditId) {
      if (colSessStatus > -1) sessSheet.getRange(i + 1, colSessStatus + 1).setValue('Submitted');
      if (colSessScore > -1) sessSheet.getRange(i + 1, colSessScore + 1).setValue(scorePct);
      if (colSessSummary > -1) sessSheet.getRange(i + 1, colSessSummary + 1).setValue(String(payload.Ringkasan_Temuan || '').trim());
      if (colSessSubAt > -1) sessSheet.getRange(i + 1, colSessSubAt + 1).setValue(formatNow_());
      break;
    }
  }
  if (detail.Schedule_ID) markScheduleCompleted_(detail.Schedule_ID);
  return { Audit_ID: auditId, Persentase_Kepatuhan: scorePct, createdTasksCount: createdTasksCount };
}

function markScheduleCompleted_(scheduleId) {
  try {
    const sheet = getSheet_('Schedules'), data = sheet.getDataRange().getValues(), headers = data[0].map(function(h) { return String(h).trim(); });
    const colId = headers.indexOf('Schedule_ID'), colStatus = headers.indexOf('Status_Agenda');
    for (let i = 1; i < data.length; i++) { if (String(data[i][colId]).trim() === String(scheduleId).trim()) { sheet.getRange(i + 1, colStatus + 1).setValue('Selesai'); break; } }
  } catch (e) {}
}

function parseTrialRow_(row) {
  try { row.Flow_Steps = row.Flow_Steps_JSON ? JSON.parse(row.Flow_Steps_JSON) : []; } catch (e) { row.Flow_Steps = []; }
  if (!Array.isArray(row.Flow_Steps)) row.Flow_Steps = [];
  return row;
}
function handleGetTrialReports_() { return sheetToObjects_(getSheet_('Trial_Reports')).map(parseTrialRow_).reverse(); }
function handleGetTrialReportDetail_(trialId) {
  const found = handleGetTrialReports_().find(function(r) { return String(r.Trial_ID).trim() === String(trialId).trim(); });
  if (!found) throw new Error('Laporan trial tidak ditemukan.');
  return found;
}

function handleSaveTrialReport_(user, payload) {
  const sheet = getSheet_('Trial_Reports'), headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(function(h) { return String(h).trim(); });
  const flowJson = JSON.stringify(Array.isArray(payload.Flow_Steps) ? payload.Flow_Steps : []);
  const existingId = String(payload.Trial_ID || '').trim(), inputPic = String(payload.Creator_Nama || payload.PIC_Nama || '').trim();
  if (existingId) {
    const data = sheet.getDataRange().getValues(), colId = headers.indexOf('Trial_ID');
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][colId]).trim() === existingId) {
        const currentObj = {};
        headers.forEach(function(h, idx) { currentObj[h] = data[i][idx]; });
        const updatedObj = Object.assign(currentObj, { Nama_Trial: String(payload.Nama_Trial || '').trim(), Tujuan_Trial: String(payload.Tujuan_Trial || '').trim(), Tanggal_Trial: String(payload.Tanggal_Trial || formatToday_()).trim(), Item_Trial: String(payload.Item_Trial || '').trim(), No_Lot: String(payload.No_Lot || '').trim(), Qty_Trial: Number(payload.Qty_Trial || 0), Flow_Steps_JSON: flowJson, Konsentrasi_Standar: String(payload.Konsentrasi_Standar || '').trim(), Konsentrasi_Trial: String(payload.Konsentrasi_Trial || '').trim(), Parameter_Proses_Lain: String(payload.Parameter_Proses_Lain || '').trim(), Qty_OK: Number(payload.Qty_OK || 0), Qty_NG: Number(payload.Qty_NG || 0), Catatan_Visual: String(payload.Catatan_Visual || '').trim(), Status_Keputusan: String(payload.Status_Keputusan || 'PASS / OK').trim(), Kesimpulan_Trial: String(payload.Kesimpulan_Trial || '').trim(), Next_Trial_Plan: String(payload.Next_Trial_Plan || '').trim(), Creator_Nama: inputPic || String(currentObj.Creator_Nama || user.Nama_Lengkap).trim() });
        sheet.getRange(i + 1, 1, 1, headers.length).setValues([buildRowFromHeaders_(headers, updatedObj)]);
        return { Trial_ID: existingId };
      }
    }
    throw new Error('Trial ID ' + existingId + ' tidak ditemukan.');
  }
  const newTrialId = generateNextId_(sheet, 'Trial_ID', 'TRL');
  sheet.appendRow(buildRowFromHeaders_(headers, { Trial_ID: newTrialId, Nama_Trial: String(payload.Nama_Trial || '').trim(), Tujuan_Trial: String(payload.Tujuan_Trial || '').trim(), Tanggal_Trial: String(payload.Tanggal_Trial || formatToday_()).trim(), Item_Trial: String(payload.Item_Trial || '').trim(), No_Lot: String(payload.No_Lot || '').trim(), Qty_Trial: Number(payload.Qty_Trial || 0), Flow_Steps_JSON: flowJson, Konsentrasi_Standar: String(payload.Konsentrasi_Standar || '').trim(), Konsentrasi_Trial: String(payload.Konsentrasi_Trial || '').trim(), Parameter_Proses_Lain: String(payload.Parameter_Proses_Lain || '').trim(), Qty_OK: Number(payload.Qty_OK || 0), Qty_NG: Number(payload.Qty_NG || 0), Catatan_Visual: String(payload.Catatan_Visual || '').trim(), Foto_Bukti_URL: '', Foto_Bukti_Drive_ID: '', Status_Keputusan: String(payload.Status_Keputusan || 'PASS / OK').trim(), Kesimpulan_Trial: String(payload.Kesimpulan_Trial || '').trim(), Next_Trial_Plan: String(payload.Next_Trial_Plan || '').trim(), Creator_User_ID: user.User_ID, Creator_Nama: inputPic || user.Nama_Lengkap, Created_At: formatNow_() }));
  return { Trial_ID: newTrialId };
}

function handleUploadTrialPhoto_(payload) {
  const uploaded = saveBase64ImageToDrive_(payload.base64Data, payload.mimeType, 'TRIAL_' + payload.Trial_ID);
  const sheet = getSheet_('Trial_Reports'), data = sheet.getDataRange().getValues(), headers = data[0].map(function(h) { return String(h).trim(); });
  const colId = headers.indexOf('Trial_ID'), colUrl = headers.indexOf('Foto_Bukti_URL'), colDriveId = headers.indexOf('Foto_Bukti_Drive_ID');
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][colId]).trim() === String(payload.Trial_ID).trim()) {
      if (colUrl > -1) sheet.getRange(i + 1, colUrl + 1).setValue(uploaded.url);
      if (colDriveId > -1) sheet.getRange(i + 1, colDriveId + 1).setValue(uploaded.fileId);
      break;
    }
  }
  return { Foto_Bukti_URL: uploaded.url };
}

function parseMeetingRow_(row) {
  try { row.Action_Items = row.Action_Items_JSON ? JSON.parse(row.Action_Items_JSON) : []; } catch (e) { row.Action_Items = []; }
  if (!Array.isArray(row.Action_Items)) row.Action_Items = [];
  return row;
}
function handleGetMeetingMinutes_(user) {
  const list = sheetToObjects_(getSheet_('Meeting_Minutes')).map(parseMeetingRow_).reverse();
  return (user && String(user.Role).trim().toLowerCase() === 'auditee') ? list.filter(function(m) { return m.Status_Notulen === 'Published'; }) : list;
}
function handleGetMeetingMinuteDetail_(user, meetingId) {
  const found = handleGetMeetingMinutes_(user).find(function(m) { return String(m.Meeting_ID).trim() === String(meetingId).trim(); });
  if (!found) throw new Error('Notulen tidak ditemukan.');
  return found;
}
function handleGenerateMeetingDraftAI_(payload) {
  const kategori = String(payload.Kategori_Meeting || 'Meeting').trim(), judul = String(payload.Judul_Meeting || '').trim(), peserta = String(payload.Daftar_Peserta || '').trim(), catatan = String(payload.Catatan_Mentah || '').trim();
  if (!catatan) throw new Error('Isi Catatan Mentah terlebih dahulu.');
  const next3Days = Utilities.formatDate(new Date(Date.now() + 3 * 86400000), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  const lines = catatan.split(/\r?\n/).map(function(l) { return l.trim(); }).filter(function(l) { return l !== ''; });
  const poinList = [], keputusanList = [], actionList = [], users = handleGetUsers_();
  lines.forEach(function(line) {
    const lower = line.toLowerCase();
    if (lower.indexOf('keputusan') === 0 || lower.indexOf('sepakat') > -1 || lower.indexOf('disetujui') > -1) keputusanList.push('• ' + line.replace(/^[-•*]\s*/, ''));
    else if (lower.indexOf('action') === 0 || lower.indexOf('todo') === 0 || lower.indexOf('tindak lanjut') === 0 || lower.indexOf('pic') > -1) {
      const matchedUser = users.find(function(u) { return lower.indexOf(String(u.Nama_Lengkap).toLowerCase()) > -1; });
      actionList.push({ id: 'ACT-' + (actionList.length + 1), tugas: line.replace(/^[-•*]\s*/, ''), picUserId: matchedUser ? matchedUser.User_ID : '', picNama: matchedUser ? matchedUser.Nama_Lengkap : '', dueDate: next3Days, prioritas: 'Medium', taskIdTerkait: '' });
    } else poinList.push('• ' + line.replace(/^[-•*]\s*/, ''));
  });
  return { mode: 'SMART_TEMPLATE', ringkasan: 'Sesi ' + kategori + (judul ? ' "' + judul + '"' : '') + (peserta ? ' dihadiri ' + peserta + '.' : '.'), poinPembahasan: poinList.length > 0 ? poinList.join('\n') : lines.map(function(l) { return '• ' + l; }).join('\n'), keputusanRapat: keputusanList.length > 0 ? keputusanList.join('\n') : '• Dilanjutkan sesuai rencana.', actionItems: actionList };
}
function handleSaveMeetingMinute_(user, payload) {
  const sheet = getSheet_('Meeting_Minutes'), headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(function(h) { return String(h).trim(); });
  const existingId = String(payload.Meeting_ID || '').trim(), meetingId = existingId || generateNextId_(sheet, 'Meeting_ID', 'MOM'), statusNotulen = String(payload.Status_Notulen || 'Draft').trim();
  const rawActions = Array.isArray(payload.Action_Items) ? payload.Action_Items : [];
  let createdTasksCount = 0;
  const processedActions = rawActions.map(function(act, idx) {
    const item = { id: act.id || ('ACT-' + (idx + 1)), tugas: String(act.tugas || '').trim(), picUserId: String(act.picUserId || '').trim(), picNama: String(act.picNama || '').trim(), dueDate: String(act.dueDate || formatToday_()).trim(), prioritas: String(act.prioritas || 'Medium').trim(), taskIdTerkait: String(act.taskIdTerkait || '').trim() };
    if (statusNotulen === 'Published' && payload.autoCreateTasks && item.tugas && !item.taskIdTerkait) {
      const createdTask = handleSaveTask_(user, { Judul_Tugas: '[MoM] ' + item.tugas, Deskripsi: 'Tindak lanjut ' + meetingId, Prioritas: item.prioritas, Due_Date: item.dueDate, Assignee_User_ID: item.picUserId || user.User_ID, Related_Audit_ID: meetingId });
      item.taskIdTerkait = createdTask.Task_ID;
      createdTasksCount++;
    }
    return item;
  });
  const actionsJson = JSON.stringify(processedActions), nowStr = formatNow_();
  if (existingId) {
    const data = sheet.getDataRange().getValues(), colId = headers.indexOf('Meeting_ID');
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][colId]).trim() === existingId) {
        const currentObj = {};
        headers.forEach(function(h, idx) { currentObj[h] = data[i][idx]; });
        const updatedObj = Object.assign(currentObj, { Schedule_ID: String(payload.Schedule_ID || '').trim(), Kategori_Meeting: String(payload.Kategori_Meeting || 'Meeting').trim(), Judul_Meeting: String(payload.Judul_Meeting || '').trim(), Tanggal_Meeting: String(payload.Tanggal_Meeting || formatToday_()).trim(), Waktu_Meeting: String(payload.Waktu_Meeting || '').trim(), Media_Link_Meeting: String(payload.Media_Link_Meeting || '').trim(), Daftar_Peserta: String(payload.Daftar_Peserta || '').trim(), Catatan_Mentah: String(payload.Catatan_Mentah || '').trim(), Ringkasan_AI: String(payload.Ringkasan_AI || '').trim(), Poin_Pembahasan: String(payload.Poin_Pembahasan || '').trim(), Keputusan_Rapat: String(payload.Keputusan_Rapat || '').trim(), Action_Items_JSON: actionsJson, Status_Notulen: statusNotulen, Updated_At: nowStr });
        sheet.getRange(i + 1, 1, 1, headers.length).setValues([buildRowFromHeaders_(headers, updatedObj)]);
        if (statusNotulen === 'Published' && payload.Schedule_ID) markScheduleCompleted_(payload.Schedule_ID);
        return { Meeting_ID: existingId, createdTasksCount: createdTasksCount };
      }
    }
    throw new Error('Meeting ID ' + existingId + ' tidak ditemukan.');
  }
  sheet.appendRow(buildRowFromHeaders_(headers, { Meeting_ID: meetingId, Schedule_ID: String(payload.Schedule_ID || '').trim(), Kategori_Meeting: String(payload.Kategori_Meeting || 'Meeting').trim(), Judul_Meeting: String(payload.Judul_Meeting || '').trim(), Tanggal_Meeting: String(payload.Tanggal_Meeting || formatToday_()).trim(), Waktu_Meeting: String(payload.Waktu_Meeting || '').trim(), Media_Link_Meeting: String(payload.Media_Link_Meeting || '').trim(), Daftar_Peserta: String(payload.Daftar_Peserta || '').trim(), Catatan_Mentah: String(payload.Catatan_Mentah || '').trim(), Ringkasan_AI: String(payload.Ringkasan_AI || '').trim(), Poin_Pembahasan: String(payload.Poin_Pembahasan || '').trim(), Keputusan_Rapat: String(payload.Keputusan_Rapat || '').trim(), Action_Items_JSON: actionsJson, Status_Notulen: statusNotulen, Foto_Bukti_URL: '', Foto_Bukti_Drive_ID: '', Pimpinan_Notulis_ID: user.User_ID, Pimpinan_Notulis_Nama: user.Nama_Lengkap, Created_At: nowStr, Updated_At: nowStr }));
  if (statusNotulen === 'Published' && payload.Schedule_ID) markScheduleCompleted_(payload.Schedule_ID);
  return { Meeting_ID: meetingId, createdTasksCount: createdTasksCount };
}
function handleUploadMeetingPhoto_(payload) {
  const uploaded = saveBase64ImageToDrive_(payload.base64Data, payload.mimeType, 'MOM_' + payload.Meeting_ID);
  const sheet = getSheet_('Meeting_Minutes'), data = sheet.getDataRange().getValues(), headers = data[0].map(function(h) { return String(h).trim(); });
  const colId = headers.indexOf('Meeting_ID'), colUrl = headers.indexOf('Foto_Bukti_URL'), colDriveId = headers.indexOf('Foto_Bukti_Drive_ID');
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][colId]).trim() === String(payload.Meeting_ID).trim()) {
      if (colUrl > -1) sheet.getRange(i + 1, colUrl + 1).setValue(uploaded.url);
      if (colDriveId > -1) sheet.getRange(i + 1, colDriveId + 1).setValue(uploaded.fileId);
      break;
    }
  }
  return { Foto_Bukti_URL: uploaded.url };
}
