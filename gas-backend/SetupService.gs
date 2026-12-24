/**
 * SetupService.gs — สคริปต์ติดตั้งฐานข้อมูลและโฟลเดอร์ Google Drive อัตโนมัติ (รันครั้งเดียวตอนเริ่มต้น)
 * วิธีใช้: เปิด Apps Script Editor -> เลือกฟังก์ชัน setupInitialDatabase -> กด Run
 */

function setupInitialDatabase() {
  var props = PropertiesService.getScriptProperties();

  // 1. สร้างโฟลเดอร์หลักบน Google Drive
  var rootFolderId = props.getProperty('ROOT_FOLDER_ID');
  var rootFolder = rootFolderId
    ? DriveApp.getFolderById(rootFolderId)
    : DriveApp.createFolder('ระบบธุรการชั้นเรียน_โรงเรียนบ้านดอนมุยหนองแฝก');
  props.setProperty('ROOT_FOLDER_ID', rootFolder.getId());

  var assetsFolder = ensureFolder(rootFolder, '00_System_Assets');
  props.setProperty('ASSETS_FOLDER_ID', assetsFolder.getId());

  // 2. สร้าง Master Spreadsheet (DB_Master_SchoolConfig)
  var masterId = props.getProperty('MASTER_SPREADSHEET_ID');
  var masterSs;
  if (masterId) {
    masterSs = SpreadsheetApp.openById(masterId);
  } else {
    masterSs = SpreadsheetApp.create('DB_Master_SchoolConfig');
    var masterFile = DriveApp.getFileById(masterSs.getId());
    rootFolder.addFile(masterFile);
    DriveApp.getRootFolder().removeFile(masterFile);
    props.setProperty('MASTER_SPREADSHEET_ID', masterSs.getId());
  }

  // สร้างชีตทั้งหมดใน Master Spreadsheet
  initSheet(masterSs, 'School_Info', ['key', 'value'], [
    ['school_name', 'โรงเรียนบ้านดอนมุยหนองแฝก'],
    ['school_affiliation', 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษา'],
    ['director_name', 'ผู้อำนวยการโรงเรียนบ้านดอนมุยหนองแฝก'],
    ['academic_head_name', 'หัวหน้างานวิชาการ'],
    ['logo_drive_id', ''],
    ['absence_alert_days', '3'],
    ['enable_conduct_score', 'true'],
  ]);

  initSheet(
    masterSs,
    'Academic_Years',
    ['year_id', 'active_term', 'is_current', 'spreadsheet_id', 'drive_folder_id', 'status'],
    []
  );

  // สร้างแอดมินเริ่มต้น (PIN เริ่มต้น: 1234 — แนะนำให้เปลี่ยนทันทีหลังเข้าสู่ระบบ)
  var adminSalt = Utilities.getUuid().slice(0, 12);
  var adminHash = hashPin('1234', adminSalt);
  initSheet(
    masterSs,
    'Users_Teachers',
    [
      'user_id',
      'prefix',
      'full_name',
      'position',
      'role',
      'pin_hash',
      'pin_salt',
      'assigned_class_ids',
      'is_active',
      'failed_attempts',
      'locked_until',
    ],
    [
      [
        'USR_ADMIN',
        'นาย',
        'ผู้ดูแลระบบ (แอดมิน)',
        'ครู/ผู้ดูแลระบบ',
        'ADMIN',
        adminHash,
        adminSalt,
        '[]',
        true,
        0,
        '',
      ],
    ]
  );

  initSheet(
    masterSs,
    'Classrooms',
    ['class_id', 'level_order', 'grade_name', 'room_name', 'next_class_id', 'is_active'],
    [
      ['CLS_K2', 1, 'อนุบาล 2', '1', 'CLS_K3', true],
      ['CLS_K3', 2, 'อนุบาล 3', '1', 'CLS_P1', true],
      ['CLS_P1', 3, 'ประถมศึกษาปีที่ 1', '1', 'CLS_P2', true],
      ['CLS_P2', 4, 'ประถมศึกษาปีที่ 2', '1', 'CLS_P3', true],
      ['CLS_P3', 5, 'ประถมศึกษาปีที่ 3', '1', 'CLS_P4', true],
      ['CLS_P4', 6, 'ประถมศึกษาปีที่ 4', '1', 'CLS_P5', true],
      ['CLS_P5', 7, 'ประถมศึกษาปีที่ 5', '1', 'CLS_P6', true],
      ['CLS_P6', 8, 'ประถมศึกษาปีที่ 6', '1', 'GRADUATED', true],
    ]
  );

  initSheet(masterSs, 'Sessions', ['token', 'user_id', 'role', 'created_at', 'expires_at'], []);
  initSheet(masterSs, 'Audit_Logs', ['log_id', 'timestamp', 'user_id', 'action', 'target_module', 'detail'], []);

  // ลบ Sheet1 เริ่มต้นถ้ายังมีอยู่
  var defaultSheet = masterSs.getSheetByName('Sheet1') || masterSs.getSheetByName('แผ่น1');
  if (defaultSheet && masterSs.getSheets().length > 1) {
    masterSs.deleteSheet(defaultSheet);
  }

  // 3. สร้างฐานข้อมูลปีการศึกษาเริ่มต้น (2569) หากยังไม่มี
  var yearSheet = masterSs.getSheetByName('Academic_Years');
  if (yearSheet.getLastRow() <= 1) {
    createAnnualDatabaseInternal('2569', true);
  }

  // 4. สร้าง GAS_API_SECRET อัตโนมัติหากยังไม่มี
  var secret = props.getProperty('GAS_API_SECRET');
  if (!secret) {
    secret = 'DMNF_' + Utilities.getUuid().replace(/-/g, '');
    props.setProperty('GAS_API_SECRET', secret);
  }

  Logger.log('=== ติดตั้งฐานข้อมูลสำเร็จ ===');
  Logger.log('ROOT_FOLDER_ID: ' + rootFolder.getId());
  Logger.log('MASTER_SPREADSHEET_ID: ' + masterSs.getId());
  Logger.log('GAS_API_SECRET (นำไปใส่ใน Netlify Env): ' + secret);
  Logger.log('PIN เริ่มต้นของแอดมิน: 1234');
}

/**
 * สร้างไฟล์ DB_Year_<yearId> และโฟลเดอร์ Drive ประจำปีการศึกษา
 */
function createAnnualDatabaseInternal(yearId, isCurrent) {
  var props = PropertiesService.getScriptProperties();
  var rootFolder = DriveApp.getFolderById(props.getProperty('ROOT_FOLDER_ID'));
  var yearFolder = ensureFolder(rootFolder, 'ปีการศึกษา_' + yearId);

  // สร้างโฟลเดอร์เก็บรูปภาพย่อย
  ensureFolder(yearFolder, 'รูปถ่ายนักเรียน');
  ensureFolder(yearFolder, 'รูปภาพเยี่ยมบ้าน');
  ensureFolder(yearFolder, 'รูปภาพกิจกรรมโฮมรูม');

  var yearSs = SpreadsheetApp.create('DB_Year_' + yearId);
  var yearFile = DriveApp.getFileById(yearSs.getId());
  yearFolder.addFile(yearFile);
  DriveApp.getRootFolder().removeFile(yearFile);

  // สร้างชีตทั้ง 8 ตารางสำหรับ 5 โมดูลหลัก
  initSheet(yearSs, 'Students', [
    'student_id', 'student_code', 'citizen_id', 'class_id', 'student_no',
    'prefix', 'first_name', 'last_name', 'nickname', 'gender', 'dob', 'blood_type',
    'photo_drive_id', 'parent_name', 'parent_phone', 'address', 'lat', 'lng',
    'family_income', 'special_tags', 'status', 'updated_at', 'dmc_raw_json',
  ], []);

  initSheet(yearSs, 'Attendance', [
    'record_id', 'date', 'term', 'class_id', 'student_id', 'status', 'note', 'recorded_by', 'updated_at',
  ], []);

  initSheet(yearSs, 'Home_Visits', [
    'visit_id', 'term', 'student_id', 'class_id', 'visit_date', 'living_condition',
    'travel_mode', 'needs_help', 'summary', 'lat', 'lng', 'photo_drive_ids', 'visited_by', 'approved_by',
  ], []);

  initSheet(yearSs, 'Screening_SDQ', [
    'screen_id', 'term', 'student_id', 'class_id', 'screen_learning', 'screen_health',
    'screen_econ', 'screen_family', 'screen_behavior', 'overall_group',
    'sdq_answers_json', 'sdq_total_score', 'sdq_result', 'recorded_by', 'updated_at',
  ], []);

  initSheet(yearSs, 'Scholarships', [
    'item_id', 'student_id', 'class_id', 'scholarship_name', 'amount',
    'received_date', 'support_plan', 'follow_up_note', 'recorded_by',
  ], []);

  initSheet(yearSs, 'Health_Growth', [
    'health_id', 'term', 'round', 'student_id', 'class_id', 'measure_date',
    'weight_kg', 'height_cm', 'age_months', 'bmi_status', 'dental_vision_note', 'illness_note', 'recorded_by',
  ], []);

  initSheet(yearSs, 'Lunch_Milk', [
    'log_id', 'date', 'term', 'class_id', 'student_present_count', 'lunch_count', 'milk_count', 'note', 'recorded_by',
  ], []);

  initSheet(yearSs, 'Behavior_Homeroom', [
    'entry_id', 'date', 'term', 'class_id', 'student_id', 'entry_type',
    'title', 'detail', 'score_delta', 'photo_drive_ids', 'recorded_by',
  ], []);

  var defaultSheet = yearSs.getSheetByName('Sheet1') || yearSs.getSheetByName('แผ่น1');
  if (defaultSheet && yearSs.getSheets().length > 1) {
    yearSs.deleteSheet(defaultSheet);
  }

  // บันทึกลง Master -> Academic_Years
  var masterSs = getMasterSpreadsheet();
  var aySheet = masterSs.getSheetByName('Academic_Years');
  aySheet.appendRow([String(yearId), 1, Boolean(isCurrent), yearSs.getId(), yearFolder.getId(), 'ACTIVE']);

  return {
    year_id: String(yearId),
    active_term: 1,
    is_current: Boolean(isCurrent),
    spreadsheet_id: yearSs.getId(),
    drive_folder_id: yearFolder.getId(),
    status: 'ACTIVE',
  };
}

function initSheet(ss, name, headers, defaultRows) {
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
    if (defaultRows && defaultRows.length > 0) {
      sheet.getRange(2, 1, defaultRows.length, headers.length).setValues(defaultRows);
    }
  }
  return sheet;
}
