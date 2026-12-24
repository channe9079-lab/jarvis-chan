/**
 * 자비스(J.A.R.V.I.S.) 클라우드 동기화 — Google Apps Script 템플릿 (100% 무료)
 *
 * 이 파일을 script.google.com의 새 Apps Script 프로젝트에 붙여넣고
 * 웹 앱으로 배포한 뒤, 그 주소를 자비스의 [설정 → 클라우드 동기화]에 넣으면 됩니다.
 * 자세한 순서는 저장소의 README.md를 확인하세요.
 *
 * 저장 위치: 본인 Google Drive의 jarvis-chan-sync.json 파일 1개 (비공개)
 * 동작: GET  → 저장된 동기화 데이터 읽기 (없으면 null)
 *       POST → 동기화 데이터 저장
 * PIN:  스크립트 속성 SYNC_PIN(또는 아래 HARDCODED_PIN)에 값을 넣으면
 *       앱의 '동기화 PIN'과 같을 때만 읽고 쓰기를 허용합니다.
 */

var FILE_NAME = 'jarvis-chan-sync.json';
var HARDCODED_PIN = ''; // 예: '1234'  (비워 두면 PIN 없이 동작. Script Properties의 SYNC_PIN을 우선 사용)
var MAX_CHARS = 400 * 1024;

function doGet(e) {
  try {
    var pin = (e && e.parameter && e.parameter.pin) ? e.parameter.pin : '';
    if (!pinOk_(pin)) return out_({ ok: false, error: 'pin' });
    var file = findFile_();
    if (!file) return out_({ ok: true, data: null });
    var text = file.getBlob().getDataAsString('UTF-8');
    var data = null;
    try { data = text ? JSON.parse(text) : null; } catch (err) { data = null; }
    return out_({ ok: true, data: data });
  } catch (err) {
    return out_({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  try {
    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '';
    var body = {};
    try { body = JSON.parse(raw); } catch (err) { return out_({ ok: false, error: 'bad-json' }); }
    if (!pinOk_(body.pin)) return out_({ ok: false, error: 'pin' });
    var data = body.data;
    if (!data || typeof data !== 'object') return out_({ ok: false, error: 'no-data' });

    // 허용된 동기화 항목만 저장한다 (동기화 주소·토큰·PIN 같은 값이 섞여 들어와도 저장하지 않음)
    var s = (data.settings && typeof data.settings === 'object') ? data.settings : {};
    var clean = {
      app: 'jarvis-chan',
      version: Number(data.version) || 1,
      updatedAt: (typeof data.updatedAt === 'string' && data.updatedAt) ? data.updatedAt : new Date().toISOString(),
      todos: Array.isArray(data.todos) ? data.todos.slice(0, 300).map(function (t) {
        return {
          id: String((t && t.id) || ''),
          text: String((t && t.text) || '').slice(0, 120),
          done: !!(t && t.done),
          createdAt: Number(t && t.createdAt) || 0
        };
      }) : [],
      memo: (typeof data.memo === 'string') ? data.memo.slice(0, 2000) : '',
      settings: {
        nickname: (typeof s.nickname === 'string') ? s.nickname.slice(0, 20) : '',
        city: (typeof s.city === 'string') ? s.city.slice(0, 20) : '서울',
        geo: !!s.geo,
        voiceURI: (typeof s.voiceURI === 'string') ? s.voiceURI.slice(0, 200) : '',
        rate: Number(s.rate) || 1,
        pitch: Number(s.pitch) || 1
      }
    };

    var text = JSON.stringify(clean);
    if (text.length > MAX_CHARS) return out_({ ok: false, error: 'too-large' });

    var file = findFile_();
    if (file) file.setContent(text);
    else DriveApp.createFile(FILE_NAME, text, MimeType.PLAIN_TEXT);

    return out_({ ok: true, updatedAt: clean.updatedAt });
  } catch (err) {
    return out_({ ok: false, error: String(err) });
  }
}

function pinOk_(given) {
  var expected = '';
  try {
    expected = PropertiesService.getScriptProperties().getProperty('SYNC_PIN') || '';
  } catch (err) { expected = ''; }
  if (!expected) expected = HARDCODED_PIN;
  expected = String(expected || '').trim();
  if (!expected) return true; // PIN 미설정 → 열려 있음(주소를 아는 사람만 접근 가능)
  return String(given || '').trim() === expected;
}

function findFile_() {
  var it = DriveApp.getFilesByName(FILE_NAME);
  while (it.hasNext()) {
    var f = it.next();
    if (!f.isTrashed()) return f;
  }
  return null;
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
