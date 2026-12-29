require('reflect-metadata');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { CliqNotifications, isAssetAlert } = require('../dist/modules/connectors/cliq-notifications.service');
const { ZohoCliqConnector } = require('../dist/modules/connectors/zoho.providers');
const { ZohoFailure } = require('../dist/modules/zoho-auth/zoho-token.service');

test('only actual transitions into a monitored asset state alert', async () => {
  for (const status of ['REPAIR', 'LOST', 'DAMAGED', 'RETIRED', 'DISPOSED']) {
    assert.equal(isAssetAlert('AVAILABLE', status), true);
    assert.equal(isAssetAlert(status, status), false);
  }
  for (const status of ['AVAILABLE', 'IDLE', 'ASSIGNED']) assert.equal(isAssetAlert('REPAIR', status), false);
  const writes = [];
  const service = new CliqNotifications({ query: async (...args) => writes.push(args) }, null, null);
  const tx = {};
  await service.asset(tx, 'Manager', {id:'asset',name:'Laptop'}, 'AVAILABLE', 'DAMAGED', {id:'unit',unitCode:'LAP-01',serialNumber:'123'}, 'Screen broken');
  await service.asset(tx, 'Manager', {id:'asset',name:'Laptop'}, 'DAMAGED', 'DAMAGED');
  assert.equal(writes.length, 1);
  assert.equal(writes[0][1].transaction, tx);
  assert.match(writes[0][1].replacements.message, /LAP-01/);
  assert.match(writes[0][1].replacements.message, /Screen broken/);
  assert.match(writes[0][1].replacements.message, /\/items\/asset\?piece=unit/);
  assert.match(writes[0][0], /s.enabled=1/);
});

test('request closure records parent event and exact request link, with comment', async () => {
  const writes = [];
  const service = new CliqNotifications({ query: async (_, options) => writes.push(options) }, null, null);
  const tx = {};
  await service.requestOpened(tx,{id:'r1',number:12,kind:'PROBLEM',title:'Laptop',actor:'Employee'});
  await service.requestClosed(tx,{id:'r1',number:12,title:'Laptop',status:'SOLVED',comment:'Replaced cable',actor:'IT'});
  assert.equal(writes[1].replacements.parentKey, writes[0].replacements.eventKey);
  assert.match(writes[1].replacements.message, /#12 — SOLVED/);
  assert.match(writes[1].replacements.message, /Replaced cable/);
  assert.match(writes[1].replacements.message, /\/requests\?id=r1/);
  assert.equal(writes[1].transaction, tx);
});

test('Cliq sends synchronous message to configured channel or group, with reply reference', async () => {
  const calls = [];
  const connector = new ZohoCliqConnector({request: async (...args) => { calls.push(args); return {message_id:'message-1'}; }}, {});
  assert.equal(await connector.postNotification('channel', 'it-support', 'new'), 'message-1');
  await connector.postNotification('chat', '123', 'closed', 'message-1');
  assert.equal(calls[0][1], '/api/v2/channelsbyname/it-support/message');
  assert.equal(calls[1][1], '/api/v2/chats/123/message');
  assert.deepEqual(calls[1][3], {text:'closed',sync_message:true,reply_to:'message-1'});
  const noId = new ZohoCliqConnector({request: async () => ({})}, {});
  await assert.rejects(noId.postNotification('chat','123','test'), /MESSAGE_ID_UNCONFIRMED/);
});

test('delivery persists message ID, and failed/uncertain sends require explicit retry', async () => {
  const writes = [], sent = [];
  const row = {id:'a',destinationType:'channel',destination:'original',message:'closed',replyTo:'opening-id'};
  const store = {locked: async (_, fn) => fn(), one: async sql => {
    assert.match(sql, /p.status='SENT'/); return row;
  },run: async (...args) => writes.push(args)};
  const service = new CliqNotifications(null,store,{postNotification:async (...args) => {sent.push(args); return 'close-id';}});
  await service.deliver();
  assert.deepEqual(sent[0], ['channel','original','closed','opening-id']);
  assert.equal(writes[1][1].messageId, 'close-id');
  assert.match(writes[0][0], /SENDING/);
  const failed = new CliqNotifications(null,store,{postNotification:async () => {throw new ZohoFailure('API_UNAVAILABLE_OR_AMBIGUOUS',true);}});
  await failed.deliver();
  assert.match(writes.at(-1)[0], /FAILED/);
  assert.equal(writes.at(-1)[1].code, 'API_UNAVAILABLE_OR_AMBIGUOUS');
});

test('request close enqueues only the winning transition and uses the same transaction', async () => {
  const { RequestsService } = require('../dist/modules/requests/requests.service');
  const tx = {}; const notifications = []; let open = true;
  const db = {
    transaction: fn => fn(tx),
    query: async (sql, options) => {
      if (sql.startsWith('SELECT')) return [{number:42,title:'Broken monitor',status:open?'OPEN':'DISSOLVED'}];
      assert.equal(options.transaction, tx);
      assert.match(sql,/WHERE id=:id AND status='OPEN'/);
      if (!open) return [null,0];
      open = false;
      return [null,1];
    }
  };
  const service = new RequestsService(db, {}, {log:async (_, t) => assert.equal(t, tx)}, {
    requestClosed:async (t,r) => { assert.equal(t,tx); notifications.push(r); }
  });
  await service.close('request',{status:'DISSOLVED',comment:'Duplicate of #41'},undefined,{id:'it',name:'IT'});
  await assert.rejects(service.close('request',{status:'DISSOLVED',comment:'Already closed'},undefined,{id:'it',name:'IT'}),/already closed/);
  assert.equal(notifications.length,1);
  assert.equal(notifications[0].comment,'Duplicate of #41');
});
