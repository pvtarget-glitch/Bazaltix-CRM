const test=require('node:test');
const assert=require('node:assert/strict');
const {randomUUID,randomBytes,createHash}=require('node:crypto');
const {IntegrationsController}=require('../apps/api/dist/modules/team/integrations.controller');

test('Portal PDF requires a separate scope, configured organization and matching order',async t=>{
  const org=randomUUID(),id=randomUUID(),token='bzk_'+randomBytes(32).toString('hex');
  process.env.CRM_DOCS_ORG=org;
  process.env.CRM_DOCS_KEY=randomBytes(32).toString('hex');
  process.env.CRM_DOCS_URL='http://docs:8100';
  const key={org,scopes:['orders:status']};
  const auth='Bearer '+token;
  const controller=new IntegrationsController({transaction:fn=>fn({query:async(sql,args)=>{
    if(sql.includes('SELECT * FROM integration_keys'))
      return args[0]===createHash('sha256').update(token).digest('hex')?[key]:[];
    if(sql.includes('FROM work_orders'))return args[0]===org&&args[1]===id?[{id,organizationId:org}]:[];
    return [];
  }})});
  const calls=t.mock.method(global,'fetch',async url=>{
    assert.equal(url,'http://docs:8100/api/v1/crm/'+org+'/'+id);
    return Response.json({templates:[1],items:[{id:1,title:'Act',number:'A',secret:'private'}]});
  });
  await assert.rejects(controller.documents('',id),{status:401});
  await assert.rejects(controller.documents(auth,id),{status:403});
  await assert.rejects(controller.pdf(auth,id,'1',{}),{status:403});
  key.scopes=['orders:documents'];
  await assert.rejects(controller.status(auth,id),{status:403});
  key.org=randomUUID();
  await assert.rejects(controller.documents(auth,id),{status:403});
  key.org=org;
  await assert.rejects(controller.documents(auth,randomUUID()),{status:404});
  await assert.rejects(controller.pdf(auth,id,'../1',{}),{status:400});
  assert.equal(calls.mock.callCount(),0);
  assert.deepEqual(await controller.documents(auth,id),{items:[{id:1,title:'Act',number:'A'}]});
});

test('Hub receipts require create permission and never write business data',async()=>{
  const token='Bearer bzk_'+randomBytes(32).toString('hex');
  const key={scopes:['orders:status'],org:randomUUID(),digest:'private'};
  const integration=new IntegrationsController({manager:{query:async(sql)=>{
    assert.match(sql,/^SELECT .* FROM integration_keys WHERE digest=\$1$/);
    return [key];
  }}});
  const body={id:randomUUID(),occurredAt:new Date().toISOString(),data:{name:'Test',title:'Test'}};
  await assert.rejects(integration.capabilities(''),{status:401});
  assert.deepEqual(await integration.capabilities(token),{service:'crm',scopes:['orders:status']});
  await assert.rejects(integration.testEvent(token,body),{status:403});
  key.scopes=['orders:create'];
  await assert.rejects(integration.testEvent(token,{...body,occurredAt:'bad'}),{status:400});
  assert.deepEqual(await integration.testEvent(token,body),{service:'crm',receipt:body.id,stored:false});
});
