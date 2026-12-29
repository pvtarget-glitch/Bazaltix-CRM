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
  const owner = await call('auth/register',null,{...credentials(),organization:'Studio'});
  const other = await call('auth/register',null,{...credentials(),organization:'Other'});
  const person=credentials();
  const staffId=(await call('team/members',owner,person)).id;
  const staff=await call('auth/login',null,{email:person.email,password:person.password},200);
  await t.test('staff cannot change roles, owner controls team',async()=>{
    assert.equal((await call('team',staff)).members.length,2);
    assert.equal((await call('team',other)).members.length,1);
    await call('team/members',staff,credentials(),403);
    await call('masters/me',staff,{role:'owner'},400,'PATCH');
    await call('masters/me',staff);
  });
  await t.test('clients and orders stay within organization',async()=>{
    const order=await call('team/orders',owner,{title:'Repair',name:'Alex',assigneeId:staffId});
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
  await t.test('disabled employee loses access',async()=>{
    await call('team/members/'+staffId+'/disable',other,{},404,'PATCH');
    await call('team/members/'+staffId+'/disable',owner,{},200,'PATCH');
    await call('team',staff,undefined,401);
  });
});
