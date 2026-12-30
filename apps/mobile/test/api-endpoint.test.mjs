// Kiểm thử cách xác định địa chỉ API trên thiết bị.
import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveApiEndpoint } from '../src/services/apiEndpoint.ts';

const expo = (options = {}) => resolveApiEndpoint({ platform: 'ios', development: true, ...options });

test('Expo Go uses the Metro LAN address for a real device', () => {
  assert.equal(expo({ metroAddresses: ['192.168.1.254:8081'] }), 'http://192.168.1.254:4000');
  assert.equal(expo({ configured: 'http://127.0.0.1:4005/api/', metroAddresses: ['exp://192.168.1.254:8081'] }),
    'http://192.168.1.254:4005/api');
  assert.equal(expo({ platform: 'android', configured: 'http://10.0.2.2:4000', metroAddresses: ['exp://172.20.10.3:8081'] }),
    'http://172.20.10.3:4000');
});

test('same-machine emulator and Android adb reverse addresses remain usable', () => {
  assert.equal(expo({ platform: 'android', metroAddresses: ['localhost:8081'] }), 'http://10.0.2.2:4000');
  assert.equal(expo({ platform: 'android', configured: 'http://127.0.0.1:4000', metroAddresses: ['127.0.0.1:8081'] }),
    'http://127.0.0.1:4000');
  assert.equal(expo({ platform: 'web', metroAddresses: ['192.168.1.254:8081'] }), 'http://localhost:4000');
});

test('public HTTPS takes precedence and a Metro tunnel is not used as the API', () => {
  const configured = 'https://api.example.com/edushare/';
  assert.equal(expo({ configured, metroAddresses: ['192.168.1.254:8081'] }), 'https://api.example.com/edushare');
  assert.equal(expo({ metroAddresses: ['exps://project.exp.direct', 'http://192.168.1.254:8081/bundle'] }), '');
  assert.equal(expo({ development: false, configured }), 'https://api.example.com/edushare');
  assert.equal(expo({ development: false, configured: 'http://127.0.0.1:4000' }), '');
  assert.equal(expo({ development: false, metroAddresses: ['192.168.1.254:8081'] }), '');
});

test('web can use a same-origin proxy prefix and ignores unsafe or malformed configuration', () => {
  assert.equal(expo({ platform: 'web', development: false, configured: '/api/' }), '/api');
  assert.equal(expo({ platform: 'web', development: false, configured: '/' }), '');
  assert.equal(expo({ platform: 'web', development: false, configured: 'http://127.0.0.1:4348' }), 'http://127.0.0.1:4348');
  assert.equal(expo({ platform: 'web', configured: '//invalid.example' }), '');
  assert.equal(expo({ configured: 'http://\u0000' }), '');
  assert.equal(expo({ configured: 'https://example.com/?key=123' }), '');
});
