const test = require('node:test');
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const {NestFactory} = require('@nestjs/core');
const {ValidationPipe, ClassSerializerInterceptor} = require('@nestjs/common');
const {Reflector} = require('@nestjs/core');
const {AppModule} = require('../apps/api/dist/app.module');
const {BookingsService} = require('../apps/api/dist/modules/bookings/bookings.service');

test('tenant access, order lifecycle and booking concurrency', async t => {
  assert.equal(process.env.CRM_TEST, '1', 'Use disposable PostgreSQL and Redis only');
  const app = await NestFactory.create(AppModule,{logger:['error']});
  app.useGlobalFilters(new (require('../apps/api/dist/common/filters/global-exception.filter').GlobalExceptionFilter)());
  app.useGlobalInterceptors(new ClassSerializerInterceptor(app.get(Reflector)));
  app.useGlobalPipes(new ValidationPipe({whitelist:true,forbidNonWhitelisted:true,transform:true}));
  await app.listen(0,'127.0.0.1');
  t.after(() => app.close());
  const base = await app.getUrl();
  async function call(path, auth, data, expected, method=data?'POST':'GET') {
    const res = await fetch(base+'/'+path,{method,headers:{
      'Content-Type':'application/json', Authorization:'Bearer '+auth?.accessToken
    },body:JSON.stringify(data)});
    const result = await res.json();
    assert.equal(res.status,expected??(data?201:200),path+' '+(result.message||''));
    assert.equal('passwordHash' in result || 'telegramBotToken' in result, false);
    return result;
  }
  const credentials = () => ({name:'Demo',email:randomUUID()+'@example.org',password:randomUUID()});
  await t.test('setup policy and first-owner race', async () => {
    process.env.ALLOW_REGISTRATION = 'false';
    const signup = () => ({...credentials(),organization:'Studio'});
    assert.equal((await call('auth/setup')).registrationOpen,false);
    await call('auth/register',null,signup(),409);
    process.env.ALLOW_REGISTRATION = 'first';
    if ((await call('auth/setup')).firstRun) {
      const responses = await Promise.all([signup(),signup()].map(data =>
        fetch(base+'/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})));
      assert.deepEqual(responses.map(r=>r.status).sort(),[201,409]);
    }
    assert.deepEqual(await call('auth/setup'),{firstRun:false,registrationOpen:false});
    await call('auth/register',null,signup(),409);
  });
  process.env.ALLOW_REGISTRATION = 'true';
  const registration = {...credentials(),organization:'Studio',language:'en'};
  const service = {name:' Consultation ',durationMinutes:30,price:750};
  await call('auth/register',null,{...registration,service:{...service,durationMinutes:5}},400);
  const owner = await call('auth/register',null,{...registration,service});
  assert.equal(owner.master.language,'en');
  const services = await call('services',owner);
  assert.equal(services.length,1);
  assert.equal(services[0].name,'Consultation');
  assert.equal(Number(services[0].price),750);
  const other = await call('auth/register',null,{...credentials(),organization:'Other'});
  const person=credentials();
  const staffId=(await call('team/members',owner,person)).id;
  const staff=await call('auth/login',null,{email:person.email,password:person.password},200);
  await t.test('personal bot state, failed verification, isolation and disconnect',async t=>{
    const {Api,Bot}=require('grammy');
    const off={isRunning:false,configured:false,username:null};
    const token='123:'+randomUUID();
    await call('bot/status',null,undefined,401);
    await call('bot/connect',staff,{token:'bad'},400);
    t.mock.method(Api.prototype,'getMe',async()=>{throw new Error('offline')});
    await call('bot/connect',staff,{token},502);
    assert.deepEqual(await call('bot/status',staff),off);
    Api.prototype.getMe.mock.mockImplementation(async()=>({username:'DemoBot',id:123,is_bot:true}));
    t.mock.method(Bot.prototype,'start',async()=>{});
    t.mock.method(Bot.prototype,'stop',async()=>{});
    await call('bot/connect',staff,{token});
    assert.deepEqual(await call('bot/status',staff),{configured:true,isRunning:true,username:'DemoBot'});
    assert.deepEqual(await call('bot/status',owner),off);
    await call('bot/connect',owner,{token},409);
    await call('bot/disconnect',staff,{},200);
    assert.deepEqual(await call('bot/status',staff),off);
    Bot.prototype.start.mock.mockImplementation(async()=>{throw new Error('polling failed')});
    await call('bot/connect',staff,{token});
    assert.deepEqual(await call('bot/status',staff),{configured:true,isRunning:false,username:'DemoBot'});
    await call('bot/disconnect',staff,{},200);
    await call('cms/connect',staff,{assignee:staffId},403);
    await call('cms',staff,undefined,403,'DELETE');
  });
  await t.test('staff cannot change roles, owner controls team',async()=>{
    assert.equal((await call('team',staff)).members.length,2);
    assert.equal((await call('team',other)).members.length,1);
    await call('team/members',staff,credentials(),403);
    await call('masters/me',staff,{role:'owner'},400,'PATCH');
    await call('masters/me',staff);
  });
  await t.test('clients and orders stay within organization',async()=>{
    const order=await call('team/orders',owner,{title:'Repair',name:'Alex',assigneeId:staffId});
    const issuer='http://127.0.0.1:8140';
    const secret=require('node:crypto').randomBytes(32).toString('hex');
    process.env.BAZALTIX_HUB_ORIGIN=issuer;
    process.env.BAZALTIX_HUB_KEY=secret;
    const inbox=async (email,scope="inbox")=>{
      const ticket=new (require('@nestjs/jwt').JwtService)().sign({
        iss:issuer,aud:'bazaltix:'+scope+':crm',sub:'hub',account:email,
        jti:require('node:crypto').randomBytes(24).toString('hex')
      },{secret,expiresIn:30});
      const search=scope==='search';
      const res=await fetch(base+'/auth/hub/'+scope,{method:search?'POST':'GET',
        headers:{Origin:issuer,Authorization:'Bearer '+ticket,'Content-Type':'application/json'},
        body:search?JSON.stringify({query:'aLeX'}):undefined});
      assert.equal(res.status,200);
      return (await res.json())[search?'results':'events'];
    };
    try {
      const hits=await inbox(person.email,'search');
      assert.ok(hits.some(e=>e.kind==='client'&&e.obj===order.clientId));
      assert.ok(hits.some(e=>e.kind==='order'&&e.obj===order.id));
      assert.deepEqual(await inbox(other.master.email,'search'),[]);
      const mine=await inbox(person.email,'workspace');
      assert.ok(mine.some(e=>e.obj===order.id && e.kind==='task'));
      assert.ok(!JSON.stringify(mine).includes('Repair'));
      assert.ok(!(await inbox(registration.email,'workspace')).some(e=>e.obj===order.id));
      assert.ok(!(await inbox(other.master.email,'workspace')).some(e=>e.obj===order.id));
      const row=(await inbox(person.email)).find(e=>e.obj===order.id);
      assert.equal(row.kind,'order');
      assert.deepEqual(Object.keys(row).sort(),['at','id','kind','obj']);
      assert.ok((await inbox(registration.email)).some(e=>e.obj===order.id));
      assert.ok(!(await inbox(other.master.email)).some(e=>e.obj===order.id));
    } finally {
      delete process.env.BAZALTIX_HUB_ORIGIN;
      delete process.env.BAZALTIX_HUB_KEY;
    }
    assert.equal((await call('clients',other)).length,0);
    await call('clients/'+order.clientId,other,undefined,404,'GET');
    await call('team/orders',other,{title:'Private',clientId:order.clientId,assigneeId:other.master.id},404);
    await call('team/orders',other,{title:'Repair',name:'Test',assigneeId:staffId},404);
    await call('team/orders/'+order.id,other,{stage:'done'},404,'PATCH');
    await call('team/orders/'+order.id,staff,{stage:'active'},200,'PATCH');
    assert.equal((await call('team',owner)).orders[0].stage,'active');
  });
  await t.test('contact card, history and reassignment respect roles and revisions',async()=>{
    const order=await call('team/orders',owner,{title:'Service',name:'Alex',assigneeId:staffId});
    const path='team/orders/'+order.id;
    const client='clients/'+order.clientId;
    const fields={firstName:'Alex',lastName:'Smith',phone:'123',notes:'Call first'};
    await call(client,other,fields,404,'PATCH');
    await call(client,staff,{...fields,organizationId:randomUUID()},400,'PATCH');
    const customer=await call(client,owner,fields,200,'PATCH');
    assert.equal(customer.orders[0].id,order.id);
    assert.equal(customer.notes,fields.notes);
    await call(path,other,undefined,404);
    await call(path,staff,{assigneeId:owner.master.id},403,'PATCH');
    await call(path,owner,{assigneeId:other.master.id},404,'PATCH');
    await call(path,staff,{description:'Check',revision:1},200,'PATCH');
    await call(path,owner,{stage:'done',revision:1},409,'PATCH');
    await call(path,owner,{assigneeId:owner.master.id,revision:2},200,'PATCH');
    await call(path,staff,{stage:'done'},404,'PATCH');
    const data=await call(path,staff);
    assert.equal(data.revision,3);
    assert.equal(data.client.phone,'123');
    assert.equal(data.history.length,3);
    assert.equal(data.history[0].changes.assignee,owner.master.name);
    assert.equal(data.history[1].changes.description,'edited');
    assert.equal(data.history[2].changes.created,true);
    assert.equal(data.members.length,2);
  });
  await t.test('two requests book one slot, cancellation allows rebooking',async()=>{
    const slot=await call('slots',owner,{startsAt:new Date(Date.now()+3600000).toISOString()});
    const bookings=app.get(BookingsService);
    const book=()=>bookings.create(owner.master.id,{slotId:slot.id,clientTelegramId:'123',clientFirstName:'Demo'});
    const results=await Promise.allSettled([book(),book()]);
    assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
    assert.equal(results.find(r=>r.status==='rejected').reason.getStatus(),409);
    const id=results.find(r=>r.status==='fulfilled').value.id;
    await call('bookings/'+id,other,undefined,404);
    assert.equal('telegramBotToken' in (await call('bookings/'+id,owner)).slot.master,false);
    await bookings.cancelByClient(owner.master.id,id,'123');
    assert.notEqual((await book()).id,id);
  });
  await t.test('calendar isolates teams, permits adjacent work and checks transfers',async()=>{
    const iso=m=>new Date(baseTime+m*60000).toISOString();
    const baseTime=Date.now()+5*3600000;
    const plan={name:'Customer',title:'Repair',assigneeId:staffId,startsAt:iso(0),durationMinutes:60};
    const create=(d,status=201)=>call('team/orders',owner,{...plan,...d},status);
    const first=await create({});
    await create({startsAt:iso(59)},409);
    await create({durationMinutes:0},400);
    const next=await create({startsAt:iso(60)});
    const concurrent=await create({assigneeId:owner.master.id});
    const patch=(id,d,status=200)=>call('team/orders/'+id,owner,d,status,'PATCH');
    await patch(first.id,{assigneeId:owner.master.id},409);
    await patch(first.id,{startsAt:iso(10)},409);
    const url='team/calendar?from='+iso(-1)+'&to='+iso(120);
    assert.equal((await call(url,other)).events.length,0);
    assert.equal((await call(url,staff)).events.length,3);
    await patch(first.id,{stage:'cancelled'});
    await patch(concurrent.id,{assigneeId:staffId});
    await patch(first.id,{stage:'new'},409);
    await patch(next.id,{startsAt:null});
    assert.equal((await call(url,staff)).events.length,1);
    await call('team/calendar?from=bad&to=bad',owner,undefined,400);
  });
  await t.test('manual and Telegram requests race for one interval, cancellation releases time',async()=>{
    const startsAt=new Date(Date.now()+10*3600000).toISOString();
    const slot=await call('slots',owner,{startsAt});
    const bookings=app.get(BookingsService);
    const book=()=>bookings.create(owner.master.id,{slotId:slot.id,clientTelegramId:'900',clientFirstName:'Mia'});
    const plan={title:'Fix',name:'Max',assigneeId:owner.master.id,startsAt};
    const manual=()=>fetch(base+'/team/orders',{method:'POST',headers:{'Content-Type':'application/json',
      Authorization:'Bearer '+owner.accessToken},body:JSON.stringify(plan)});
    const [response,b]=await Promise.all([manual(),book().catch(e=>e.getStatus())]);
    assert.deepEqual([response.status,b===409?409:201].sort(),[201,409]);
    if(response.ok) {
      const o=await response.json();
      await call('slots/'+slot.id+'/status',owner,{status:'blocked'},409,'PATCH');
      const slots=app.get(require('../apps/api/dist/modules/slots/slots.service').SlotsService);
      const day=require('date-fns').format(new Date(startsAt),'yyyy-MM-dd');
      assert.ok(!(await slots.getFreeSlotsForDate(owner.master.id,day)).some(x=>x.id===slot.id));
      await call('team/orders/'+o.id,owner,{startsAt:null},200,'PATCH');
    }
    const booking=response.ok?await book():b;
    const linked=(await call('team',owner)).orders.find(o=>o.bookingId===booking.id);
    assert.ok(linked);
    await call('team/orders/'+linked.id,owner,{stage:'cancelled'},409,'PATCH');
    await call('team/orders',owner,plan,409);
    await bookings.cancelByClient(owner.master.id,booking.id,'900');
    assert.equal((await call('team/orders/'+linked.id,owner)).stage,'cancelled');
    await call('team/orders',owner,plan);
  });
  await t.test('overlapping free slot disappears from both calendars and returns after cancellation',async()=>{
    const start=new Date(Date.now()+16*3600000);
    const slot=await call('slots',owner,{startsAt:start.toISOString()});
    const day=require('date-fns').format(start,'yyyy-MM-dd');
    const slots=app.get(require('../apps/api/dist/modules/slots/slots.service').SlotsService);
    const visible=async expected=>{
      const bot=await slots.getFreeSlotsForDate(owner.master.id,day);
      const web=await call('slots?from='+day+'&to='+day,owner);
      for(const list of [bot,web]) assert.equal(list.some(x=>x.id===slot.id),expected);
    };
    await visible(true);
    const manual=await call('team/orders',owner,{title:'Service',name:'Alex',assigneeId:owner.master.id,
      startsAt:new Date(+start+1800000).toISOString(),durationMinutes:15});
    await visible(false);
    await call('team/orders/'+manual.id,owner,{stage:'cancelled'},200,'PATCH');
    await visible(true);
  });
  await t.test('blocked time prevents manual scheduling',async()=>{
    const startsAt=new Date(Date.now()+13*3600000).toISOString();
    await call('slots',owner,{startsAt});
    const result=await call('slots/block',owner,{from:startsAt,to:new Date(+new Date(startsAt)+50000).toISOString()});
    assert.equal(result.blocked,1);
    await call('team/orders',owner,{title:'Fix',name:'Max',assigneeId:owner.master.id,startsAt},409);
  });
  await t.test('version is tied to the package and API health',async()=>{
    assert.equal((await call('health')).version,require('../package.json').version);
    for(const app of ['api','web']) assert.equal(require('../apps/'+app+'/package.json').version,require('../package.json').version);
  });
  await t.test('finance is private, balances cover all dates, refunds preserve history',async()=>{
    const order=await call('team/orders',owner,{title:'Check',name:'Bob',assigneeId:staffId});
    const path='finance/orders/'+order.id;
    const period='finance?from=2026-03-01&to=2026-03-31';
    const entry=(kind,amount,revision,day='2026-03-01')=>({kind,amount,revision,day,note:'check'});
    await call(period,staff,undefined,403);
    await call(path,staff,entry('price',500,0),403);
    await call(path,staff,undefined,403);
    await call(path,other,undefined,404);
    await call(path,other,entry('price',500,0),404);
    await call(path,owner,entry('price',10000,0));
    await call(path,owner,entry('payment',5000,1,'2026-02-28'));
    await call(path,owner,entry('payment',5000,1),409);
    await call(path,owner,entry('payment',5001,2),400);
    await call(path,owner,entry('payment',0.1,2),400);
    await call(path,owner,entry('payment',100,2,'2026-02-30'),400);
    await call(path,owner,entry('payment',2001,2));
    await call(path,owner,entry('expense',501,3));
    await call(path,owner,entry('recovery',101,4));
    await call(path,owner,entry('refund',1,5,'2026-03-31'));
    const stats=await call(period,owner);
    assert.deepEqual([stats.paid,stats.expenses,stats.net],[2000,400,1600]);
    assert.equal(stats.balances[0].due,3000);
    assert.equal((await call(period,other)).entries.length,0);
    await call('team/orders/'+order.id,owner,{stage:'cancelled'},200,'PATCH');
    assert.equal((await call(period,owner)).balances[0].due,-7000);
    await call(path,owner,entry('payment',1,6),400);
    await call(path,owner,entry('refund',7000,6));
    assert.equal((await call(period,owner)).balances.length,0);
    assert.equal((await call(path,owner)).entries.length,7);
  });
  await t.test('concurrent payments cannot spend one revision twice',async()=>{
    const order=await call('team/orders',owner,{title:'Test',name:'Kim',assigneeId:owner.master.id});
    const path='finance/orders/'+order.id;
    const fields={amount:500,day:'2026-03-02',note:''};
    await call(path,owner,{...fields,kind:'price',revision:0});
    const post=()=>fetch(base+'/'+path,{method:'POST',headers:{'Content-Type':'application/json',
      Authorization:'Bearer '+owner.accessToken},body:JSON.stringify({...fields,kind:'payment',revision:1})});
    assert.deepEqual((await Promise.all([post(),post()])).map(r=>r.status).sort(),[201,409]);
    assert.equal((await call(path,owner)).paid,500);
  });
  await t.test('stock catalog is scoped, protects counts and handles fractional quantities',async()=>{
    const fields={sku:'M-10',name:'Cable',minimum:1250};
    await call('stock',staff,{...fields,unit:'m'},403);
    await call('stock',owner,{...fields,unit:'pcs'},400);
    const item=await call('stock',owner,{...fields,unit:'m'});
    await call('stock',owner,{...fields,sku:' m-10 ',unit:'m'},409);
    const path='stock/'+item.id;
    await call(path,staff,{...fields,revision:0},403,'PATCH');
    await call(path,owner,{...fields,minimum:500,revision:0},200,'PATCH');
    const receive={kind:'receive',quantity:2350,note:'delivery',revision:1};
    await call(path+'/moves',staff,receive,403);
    await call(path+'/moves',other,receive,404);
    await call(path+'/moves',owner,receive);
    await call(path+'/moves',owner,receive,409);
    await call(path+'/moves',owner,{...receive,kind:'loss',quantity:2351,revision:2},409);
    assert.equal((await call(path+'/moves',owner,{...receive,kind:'loss',quantity:100,revision:2})).balance,2250);
    assert.equal((await call('stock',staff)).moves.length,2);
    assert.equal((await call('stock',other)).items.length,0);
  });
  await t.test('only one order receives the last part, returns are limited to that order',async()=>{
    const item=await call('stock',owner,{sku:'A',name:'Part',unit:'pcs',minimum:1000});
    const path='stock/'+item.id+'/moves';
    const receipt={kind:'receive',quantity:1000,note:'',revision:0};
    await call(path,owner,{...receipt,quantity:500},400);
    await call(path,owner,receipt);
    const create=assigneeId=>call('team/orders',owner,{title:'Service',name:'Joe',assigneeId});
    const a=await create(staffId), b=await create(staffId), privateOrder=await create(owner.master.id);
    const issue=orderId=>({...receipt,revision:1,kind:'issue',orderId});
    await call(path,staff,issue(privateOrder.id),403);
    await call('stock?orderId='+a.id,other,undefined,404);
    const post=o=>fetch(base+'/'+path,{method:'POST',headers:{'Content-Type':'application/json',
      Authorization:'Bearer '+staff.accessToken},body:JSON.stringify(issue(o.id))});
    const result=await Promise.all([post(a),post(b)]);
    assert.deepEqual(result.map(r=>r.status).sort(),[201,409]);
    const [winner,loser]=result[0].ok?[a,b]:[b,a];
    const back={...issue(winner.id),revision:2,kind:'return'};
    await call(path,staff,{...back,orderId:loser.id},409);
    await call(path,staff,{...back,quantity:2000},409);
    await call(path,staff,{...issue(loser.id),revision:2},409);
    await call('team/orders/'+winner.id,owner,{stage:'cancelled'},200,'PATCH');
    assert.equal((await call(path,staff,back)).balance,1000);
    await call(path,staff,{...issue(winner.id),revision:3},409);
    const resultStock=await call('stock?orderId='+winner.id,staff);
    assert.equal(resultStock.moves.length,2);
    assert.equal(resultStock.items.find(i=>i.id===item.id).used,0);
  });
  const scheduler=app.get(require('../apps/api/dist/modules/notifications/inbox').InboxScheduler);
  const inbox=who=>call('inbox',who);
  const prefs=(who,minutes,overdue=true,stock=true)=>call('inbox/settings',who,{minutes,overdue,stock},200,'PATCH');
  await t.test('private inbox handles transfers, read state, rescheduling and concurrent timer runs',async()=>{
    const order=await call('team/orders',owner,{title:'Check',name:'Alex',assigneeId:staffId,
      startsAt:new Date(Date.now()+20*60000).toISOString(),durationMinutes:15});
    const alerts=async who=>(await inbox(who)).items.filter(n=>n.orderId===order.id);
    assert.deepEqual((await alerts(staff)).map(n=>n.kind),['assigned']);
    assert.equal((await alerts(other)).length,0);
    const id=(await alerts(staff))[0].id;
    await call('inbox/'+id+'/read',owner,{},404,'PATCH');
    await call('inbox/'+id+'/read',staff,{},200,'PATCH');
    assert.equal((await alerts(staff))[0].seen,true);
    await prefs(staff,15);
    await scheduler.tick();
    assert.equal((await alerts(staff)).length,1);
    await prefs(staff,30);
    await Promise.all([scheduler.tick(),scheduler.tick()]);
    assert.equal((await alerts(staff)).filter(n=>n.kind==='soon').length,1);
    await call('inbox/read',staff,{},200,'PATCH');
    await scheduler.tick();
    assert.equal((await inbox(staff)).unread,0);
    await call('team/orders/'+order.id,owner,{startsAt:null,assigneeId:owner.master.id},200,'PATCH');
    assert.deepEqual((await alerts(staff)).map(n=>n.kind),['released']);
    assert.deepEqual((await alerts(owner)).map(n=>n.kind),['assigned']);
    await call('team/orders/'+order.id,owner,{stage:'cancelled'},200,'PATCH');
    assert.deepEqual((await alerts(owner)).map(n=>n.kind),['cancelled']);
  });
  await t.test('overdue notifications respect preferences and completion',async()=>{
    const order=await call('team/orders',owner,{title:'Late',name:'Alex',assigneeId:staffId,
      startsAt:new Date(Date.now()-2*3600000).toISOString()});
    const late=async()=>(await inbox(staff)).items.filter(n=>n.orderId===order.id&&n.kind==='late');
    await prefs(staff,0,false);
    await scheduler.tick();
    assert.equal((await late()).length,0);
    await prefs(staff,0);
    await scheduler.tick();
    assert.equal((await late()).length,1);
    await call('team/orders/'+order.id,staff,{stage:'done'},200,'PATCH');
    assert.equal((await late()).length,0);
  });
  await t.test('stock alerts resolve on restock and stay private',async()=>{
    const item=await call('stock',owner,{sku:'LOW',name:'Pump',unit:'pcs',minimum:2000});
    const low=async who=>(await inbox(who)).items.filter(n=>n.sku==='LOW');
    assert.equal((await low(owner)).length,1);
    assert.equal((await low(staff)).length,0);
    assert.equal((await low(other)).length,0);
    const move=(kind,quantity,revision)=>call('stock/'+item.id+'/moves',owner,{kind,quantity,revision,note:''});
    await move('receive',3000,0);
    assert.equal((await low(owner)).length,0);
    await move('loss',1000,1);
    const id=(await low(owner))[0].id;
    await call('inbox/'+id+'/read',owner,{},200,'PATCH');
    await move('loss',1000,2);
    assert.equal((await low(owner))[0].seen,true);
    await prefs(owner,30,true,false);
    assert.equal((await low(owner)).length,0);
    await prefs(owner,30,true,true);
    assert.equal((await low(owner)).length,1);
  });
  await t.test('report dates are inclusive, organization and owner scoped, and reconcile with cash journal',async()=>{
    const report='finance/reports?from=2026-03-01&to=2026-03-31';
    await call(report,staff,undefined,403);
    await call('finance/reports?from=2026-03-02&to=2026-03-01',owner,undefined,400);
    await call('finance/reports?from=2026-01-01&to=2027-02-01',owner,undefined,400);
    await call('finance/reports?from=2026-02-30&to=2026-03-01',owner,undefined,400);
    const data=await call(report,owner);
    const cash=await call(report.replace('/reports',''),owner);
    assert.deepEqual(data.entries.map(e=>e.amount).sort(),cash.entries.map(e=>e.amount).sort());
    assert.ok(data.entries.some(e=>e.day==='2026-03-01'));
    assert.ok(data.entries.some(e=>e.day==='2026-03-31'));
    assert.equal((await call(report,other)).entries.length,0);
    const today=require('date-fns').format(new Date(),'yyyy-MM-dd');
    const daily='finance/reports?from='+today+'&to='+today;
    const o=await call('team/orders',owner,{title:'=2+2',name:'A&B',assigneeId:staffId});
    const result=(await call(daily,owner)).orders.find(x=>x.id===o.id);
    assert.equal(result.assigneeId,staffId);
    assert.equal(result.title,'=2+2');
    assert.ok(!(await call(daily,other)).orders.some(x=>x.id===o.id));
  });
  await t.test('CMS keys are scoped and revocable, simultaneous deliveries create one order',async()=>{
    const setup={assignee:staffId};
    await call('cms/connect',staff,setup,403);
    await call('cms/connect',other,setup,400);
    await call('cms',staff,undefined,403);
    const authorize=async()=>({accessToken:(await call('cms/connect',owner,setup)).token});
    const key=await authorize();
    await call('team',key,undefined,401);
    await call('cms/pending',owner,{ids:[]},401);
    const state=await call('cms',owner);
    assert.ok(!JSON.stringify(state).includes(key.accessToken));
    const created=Number(state.link.since);
    const lead={id:'a1234567deadbeef',created,expires:created+86400,form:'Contact',path:'/test',
      name:'Client',phone:'+7 (999) 000-00-00',message:'Call back'};
    const pending=()=>call('cms/pending',key,{ids:[lead.id]},200);
    assert.deepEqual((await pending()).pending,[lead.id]);
    await call('cms/requests',key,{...lead,created:created-1},400);
    await call('cms/requests',key,{...lead,expires:created},400);
    await call('cms/requests',key,{...lead,organizationId:other.master.id},400);
    const before=(await call('clients',owner)).length;
    const deliver=()=>call('cms/requests',key,lead,200);
    const results=await Promise.all([deliver(),deliver()]);
    assert.equal(results.filter(r=>r.created).length,1);
    assert.equal((await call('clients',owner)).length,before+1);
    const order=(await call('team',staff)).orders.find(o=>o.cmsRequestId===lead.id);
    assert.equal(order.assigneeId,staffId);
    assert.ok((await inbox(staff)).items.some(n=>n.orderId===order.id));
    assert.deepEqual((await pending()).pending,[]);
    assert.equal((await call('cms',other)).imported,0);
    const rotated=await authorize();
    await call('cms/requests',key,lead,401);
    assert.equal((await call('cms/requests',rotated,lead,200)).created,false);
    await call('cms',owner,undefined,200,'DELETE');
    await call('cms/requests',rotated,lead,401);
    assert.equal((await call('cms',owner)).imported,1);
  });
  await t.test('profile survives login and password rotation revokes both tokens and live connections',async()=>{
    const {io}=require('socket.io-client');
    const {AuthService}=require('../apps/api/dist/modules/auth/auth.service');
    const login={email:person.email,password:person.password};
    const profile={phone:'555123',description:'Service team'};
    await call('masters/me',staff,profile,200,'PATCH');
    const session=await app.get(AuthService).login(login);
    assert.equal(session.master.phone,profile.phone);
    assert.equal(session.master.description,profile.description);
    assert.equal('sessionVersion' in await call('masters/me',staff),false);
    const socket=io(base+'/events',{auth:{token:session.accessToken},reconnection:false});
    try {
      await new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>reject(new Error('Socket timeout')),5000);
        socket.once('connect',()=>{clearTimeout(timer);resolve()});
      });
      const change=(currentPassword,newPassword,code)=>call('masters/me/password',staff,
        {currentPassword,newPassword},code,'PATCH');
      const next=randomUUID();
      await change(randomUUID(),next,403);
      await change(person.password,'я'.repeat(37),400);
      await change(person.password,person.password,400);
      assert.ok(socket.connected);
      await change(person.password,next,200);
      await call('masters/me',session,undefined,401);
      await call('auth/refresh',null,{refreshToken:session.refreshToken},401);
      await call('auth/login',null,login,401);
      assert.equal(socket.connected,false);
      Object.assign(staff,await call('auth/login',null,{email:person.email,password:next},200));
      assert.equal((await call('masters/me',staff)).phone,profile.phone);
      await call('masters/me',owner);
    } finally { socket.disconnect(); }
  });
  await t.test('scoped integrations, replay after rotation and signed delivery',async t=>{
    const db=app.get(require('typeorm').DataSource);
    const worker=app.get(require('../apps/api/dist/modules/team/webhook.worker').WebhookWorker);
    const url='https://receiver.example.org/events';
    const original=global.fetch;
    const sent=[];
    let response=429;
    t.mock.method(global,'fetch',async (path,options)=>{
      if(path!==url)return original(path,options);
      sent.push(options);
      return new Response('',{status:response,headers:{'Retry-After':'90'}});
    });
    process.env.WEBHOOK_TARGETS=url;
    t.after(()=>{delete process.env.WEBHOOK_TARGETS});
    const list=()=>call('v1/integrations',owner);
    const key=(who,scope)=>call('v1/keys',who,{name:scope,scopes:['orders:'+scope]});
    await call('v1/integrations',staff,undefined,403);
    await call('v1/keys',staff,{name:'test',scopes:['orders:create']},403);
    await call('v1/keys',owner,{name:'test',scopes:['all']},400);
    await call('v1/hooks',owner,{url:url+'/other'},400);
    const hook=await call('v1/hooks',owner,{url});
    const write=await key(owner,'create');
    const read=await key(owner,'status');
    const event={id:randomUUID(),type:'crm.order.create.v1',occurredAt:new Date().toISOString(),
      data:{name:'Example',phone:'+12345678901',title:'Repair'}};
    const send=(k,status=200,body=event)=>call('v1/events',{accessToken:k.token},body,status);
    await send(read,403);
    await send(write,400,{...event,data:{...event.data,org:other.master.id}});
    const [a,b]=await Promise.all([send(write),send(write)]);
    assert.deepEqual(a,b);
    await send(write,409,{...event,data:{...event.data,name:'Other'}});
    const path='v1/orders/'+a.orderId;
    await call(path,{accessToken:write.token},undefined,403);
    await call(path,{accessToken:(await key(other,'status')).token},undefined,404);
    assert.deepEqual(await call(path,{accessToken:read.token}),{id:a.orderId,stage:'new'});
    await call('v1/keys/'+write.id,owner,undefined,200,'DELETE');
    await send(write,401);
    assert.deepEqual(await send(await key(owner,'create')),a);
    assert.equal((await call('v1/integrations',other)).log.length,0);
    const info=await list();
    assert.equal(info.log.length,2);
    for(const value of [hook.secret,read.token,event.data.phone])assert.ok(!JSON.stringify(info).includes(value));
    await worker.tick();
    const [request]=sent;
    const stamp=request.headers['X-Bazaltix-Timestamp'];
    assert.equal(request.redirect,'manual');
    assert.equal(request.headers['X-Bazaltix-Signature'],'sha256='+require('crypto').createHmac('sha256',hook.secret)
      .update(stamp+'.'+request.body).digest('hex'));
    assert.deepEqual(JSON.parse(request.body).data,{orderId:a.orderId,stage:'new'});
    const job=async()=> (await list()).log.find(e=>e.kind==='crm.order.created.v1');
    assert.equal((await job()).result,'429');
    assert.ok(Date.parse((await job()).due)>Date.now()+80000);
    response=200;
    await db.query('UPDATE webhook_jobs SET due=now() WHERE target=$1',[hook.id]);
    await worker.tick();
    assert.equal(sent[1].body,request.body);
    assert.equal((await job()).due,null);
    assert.equal((await job()).attempts,2);
    response=403;
    await call('team/orders/'+a.orderId,owner,{stage:'active'},200,'PATCH');
    await worker.tick();
    assert.equal(JSON.parse(sent[2].body).type,'crm.order.stage.v1');
    assert.ok((await list()).hooks[0].paused);
    await call('v1/hooks/'+hook.id,owner,undefined,200,'DELETE');
    assert.equal((await list()).hooks.length,0);
  });
  await t.test('disabled employee loses access',async()=>{
    await call('team/members/'+staffId+'/disable',other,{},404,'PATCH');
    await call('team/members/'+staffId+'/disable',owner,{},200,'PATCH');
    await call('team',staff,undefined,401);
  });
});
