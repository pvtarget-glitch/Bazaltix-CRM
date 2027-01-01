const test = require('node:test');
const assert = require('node:assert/strict');
const {randomUUID,randomBytes} = require('node:crypto');
const {DeskController,deskEnabled}=require('../apps/api/dist/modules/team/desk.controller');

test('Desk history is owner-only and scoped to the current organization and order',async t=>{
  const org=randomUUID(),id=randomUUID(),clientId=randomUUID(),owner={role:'owner',organizationId:org};
  process.env.CRM_DESK_ORG=org;
  process.env.CRM_DESK_URL='http://desk:8110';
  delete process.env.CRM_DESK_KEY;
  assert.equal(deskEnabled(owner),false);
  process.env.CRM_DESK_KEY=randomBytes(32).toString('hex');
  const controller=new DeskController({manager:{
    find:async q=>[],existsBy:async (_,q)=>q.id===id&&q.organizationId===org,
  }});
  controller.db.manager.find=async (_,q)=>{
    assert.deepEqual(q.where,{organizationId:org,clientId});
    return [{id,title:'Repair'}];
  };
  const fetch=t.mock.method(global,'fetch',async(url,params)=>{
    assert.equal(params.headers.Authorization,'Bearer '+process.env.CRM_DESK_KEY);
    assert.equal(params.redirect,'error');
    if(params.method==='POST'){
      assert.deepEqual(JSON.parse(params.body),{orders:[id],offset:0});
      return Response.json({items:[{id:7,orderId:id},{id:8,orderId:randomUUID()}]});
    }
    assert.equal(url,'http://desk:8110/api/v1/crm/orders/'+id+'/tickets/7?before=0');
    return Response.json({items:[{kind:'note',body:'secret'},{kind:'reply',body:'ok',data:'secret'}]});
  });
  await assert.rejects(controller.list({...owner,role:'staff'},'clients',clientId,0,0),{status:403});
  await assert.rejects(controller.messages({...owner,organizationId:randomUUID()},id,7,0),{status:403});
  await assert.rejects(controller.messages(owner,randomUUID(),7,0),{status:404});
  assert.equal(fetch.mock.callCount(),0);
  const links=await controller.list(owner,'clients',clientId,0,0);
  assert.equal(links.items.length,1);
  assert.equal(links.items[0].title,'Repair');
  const history=await controller.messages(owner,id,7,0);
  assert.equal(history.items.length,1);
  assert.equal(history.items[0].body,'ok');
  assert.ok(!JSON.stringify(history).includes('secret'));
});
