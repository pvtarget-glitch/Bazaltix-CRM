const test = require('node:test');
const assert = require('node:assert/strict');
const {randomUUID,randomBytes} = require('node:crypto');
const {DocsController,docsEnabled} = require('../apps/api/dist/modules/team/docs.controller');

test('only the configured owner can access saved order documents',async t=>{
  const org=randomUUID(),id=randomUUID(),owner={role:'owner',organizationId:org};
  const key=randomBytes(32).toString('hex');
  process.env.CRM_DOCS_ORG=org;
  process.env.CRM_DOCS_URL='http://docs:8100';
  delete process.env.CRM_DOCS_KEY;
  assert.equal(docsEnabled(owner),false);
  process.env.CRM_DOCS_KEY=key;
  let amount=15025;
  const controller=new DocsController({
    manager:{
      findOne:async (_,q)=>q.where.id===id&&q.where.organizationId===org?
        {id,organizationId:org,revision:1,client:{firstName:'Test',organizationId:org}}:null,
      findOneByOrFail:async()=>({name:'Service'}),
    },
    query:async()=>[{amount}],
  });
  const calls=t.mock.method(global,'fetch',async(url,params)=>{
    assert.equal(url,'http://docs:8100/api/v1/crm/'+org+'/'+id);
    assert.equal(params.headers.Authorization,'Bearer '+key);
    assert.equal(params.redirect,'error');
    return Response.json({templates:[],items:[]});
  });
  await assert.rejects(controller.list({...owner,role:'staff'},id),{status:403});
  await assert.rejects(controller.list({...owner,organizationId:randomUUID()},id),{status:403});
  await assert.rejects(controller.list(owner,randomUUID()),{status:404});
  await assert.rejects(controller.download(owner,id,'../2','pdf',{}),{status:400});
  assert.equal(calls.mock.callCount(),0);
  const data=await controller.list(owner,id);
  assert.equal(data.values['order.total'],'150.25');
  assert.ok(!JSON.stringify(data).includes(key));
  amount++;
  await assert.rejects(controller.issue(owner,id,{snapshot:data.snapshot}),{status:409});
  assert.equal(calls.mock.callCount(),1);
});
