const test = require('node:test');
const assert = require('node:assert/strict');
const {randomBytes} = require('node:crypto');
const redis = require('redis');
const {JwtService} = require('@nestjs/jwt');
const {AuthService} = require('../apps/api/dist/modules/auth/auth.service');

test('Hub requires an active local master and consumes a ticket once', async t => {
  const spent = new Set();
  t.mock.method(redis, 'createClient', () => ({
    on() {}, async connect() {}, isOpen: true, async disconnect() {},
    async set(key, value, options) {
      assert.deepEqual(options, {NX:true, EX:60});
      if (spent.has(key)) return null;
      spent.add(key);
      return 'OK';
    },
  }));
  const origin = 'http://127.0.0.1:8140';
  const secret = randomBytes(32).toString('hex');
  const config = {BAZALTIX_HUB_ORIGIN:origin, BAZALTIX_HUB_KEY:secret, REDIS_URL:'redis://localhost'};
  const master = {id:'local',email:'staff@example.org',sessionVersion:3};
  const jwt = new JwtService({secret:randomBytes(32).toString('hex')});
  const auth = new AuthService({
    manager:{query: async (sql, args)=>{
      assert.deepEqual(args,['org',false,'local']);
      assert.match(sql,/w\."organizationId"=\$1/);
      assert.match(sql,/w\."assigneeId"=\$3/);
      return [];
    }},
    findOneBy:async q=>q.email===master.email && q.isActive===true ? master : null,
  },jwt,{get:k=>config[k]});
  const issue = extra=>jwt.sign({iss:origin,aud:'bazaltix:crm',sub:'hub',account:master.email,
    jti:randomBytes(24).toString('hex'),...extra},{secret,expiresIn:30});
  master.organizationId='org';
  const feed=issue({aud:'bazaltix:inbox:crm'});
  await assert.rejects(auth.hubLogin(origin,feed));
  await assert.rejects(auth.hubInbox(origin,issue({})));
  assert.deepEqual(await auth.hubInbox(origin,feed),{events:[]});
  assert.equal(await auth.hubInbox(origin,feed),null);
  const ticket = issue({});
  assert.equal(await auth.hubLogin('null',ticket), null);
  assert.equal(await auth.hubLogin(origin,issue({account:'missing'})),null);
  await assert.rejects(auth.hubLogin(origin,issue({aud:'bazaltix:docs'})));
  await assert.rejects(auth.hubLogin(origin,ticket+'a'));
  const session = jwt.verify(await auth.hubLogin(origin,ticket));
  assert.equal(session.sub,'local');
  assert.equal(session.ver,3);
  assert.equal(session.exp-session.iat,900);
  assert.equal(await auth.hubLogin(origin,ticket),null);
  delete config.BAZALTIX_HUB_KEY;
  assert.equal(await auth.hubLogin(origin,issue({})),null);
});
