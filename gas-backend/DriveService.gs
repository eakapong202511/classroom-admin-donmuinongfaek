/**
 * DriveService.gs — จัดการโฟลเดอร์และอัปโหลดรูปภาพลง Google Drive อัตโนมัติ
 */

function ensureFolder(parentFolder, folderName) {
  var iter = parentFolder.getFoldersByName(folderName);
  if (iter.hasNext()) {
    return iter.next();
  }
  return parentFolder.createFolder(folderName);
}

function uploadBase64Image(folderId, filename, base64Data, mimeType) {
  if (!folderId || !base64Data) {
    throw new Error('ข้อมูลไฟล์ไม่ครบถ้วน');
  }
  var cleanBase64 = String(base64Data).replace(/^data:[^;]+;base64,/, '');
  var decoded = Utilities.base64Decode(cleanBase64);
  var blob = Utilities.newBlob(decoded, mimeType || 'image/jpeg', filename || 'image.jpg');

  var folder = DriveApp.getFolderById(folderId);
  var file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

  var fileId = file.getId();
  return {
    fileId: fileId,
    url: 'https://drive.google.com/file/d/' + fileId + '/view',
    thumbnailUrl: 'https://drive.google.com/thumbnail?id=' + fileId + '&sz=w800',
  };
}
