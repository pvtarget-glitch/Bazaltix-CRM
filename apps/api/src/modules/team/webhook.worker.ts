import { Injectable } from '@nestjs/common';
import { Cron, Interval } from '@nestjs/schedule';
import { createHmac } from 'node:crypto';
import { DataSource } from 'typeorm';

// Only the operator can grant outbound destinations. Never follow redirects.
export function targets() {
  return [...new Set((process.env.WEBHOOK_TARGETS || '').split(',').map(s=>s.trim()).filter(s=>{
    try {
      const url=new URL(s);
      return url.protocol==='https:' && !url.username && !url.password && !url.search && !url.hash;
    } catch { return false; }
  }))];
}

function delay(header:string|null, attempt:number) {
  const minimum=30*2**(attempt-1);
  if (!header) return minimum;
  const seconds=/^\d+$/.test(header) ? Number(header) : (Date.parse(header)-Date.now())/1000;
  return Math.max(minimum,Math.ceil(seconds)||0);
}

@Injectable()
export class WebhookWorker {
  constructor(private db:DataSource){}
  private running=false;

  @Cron('0 4 * * *')
  async cleanup(){
    await this.db.query("DELETE FROM webhook_jobs WHERE created < now()-interval '30 days'");
  }

  @Interval(5000)
  async tick(){
    if(this.running || !targets().length) return;
    this.running=true;
    try {
      // Short lease instead of keeping a database transaction open during HTTP.
      const jobs=await this.db.query(`
        WITH batch AS (
          SELECT j.id,t.url,t.secret FROM webhook_jobs j JOIN webhook_targets t ON j.target=t.id
          WHERE NOT t.paused AND j.due<=now() AND t.url=ANY($1::text[])
            AND j.created>now()-interval '30 days'
          ORDER BY j.due LIMIT 5 FOR UPDATE OF j SKIP LOCKED
        ), claimed AS (
          UPDATE webhook_jobs j SET due=date_trunc('milliseconds',now())+interval '60 seconds'
          FROM batch b WHERE j.id=b.id RETURNING j.*,b.url,b.secret
        ) SELECT * FROM claimed`,[targets()]);
      await Promise.all(jobs.map(j=>this.deliver(j)));
    } finally { this.running=false; }
  }

  private async deliver(j:any){
    const body=JSON.stringify({id:j.id,type:j.kind,occurredAt:j.created,
      data:{orderId:j.order_id,stage:j.stage}});
    const stamp=String(Math.floor(Date.now()/1000));
    const signature=createHmac('sha256',j.secret).update(stamp+'.'+body).digest('hex');
    let status=0, retryAfter:string|null=null;
    try {
      const response=await fetch(j.url,{method:'POST',body,redirect:'manual',signal:AbortSignal.timeout(8000),
        headers:{'Content-Type':'application/json','X-Bazaltix-Timestamp':stamp,
          'X-Bazaltix-Signature':'sha256='+signature}});
      status=response.status;
      retryAfter=response.headers.get('retry-after');
      await response.body?.cancel();
    } catch { /* Do not log request data or credentials. */ }
    const attempt=j.attempts+1;
    const retry=(!status || status===429 || status>=500) && attempt<5;
    const seconds=delay(retryAfter,attempt);
    await this.db.transaction(async tx=>{
      if(status===401 || status===403)
        await tx.query('UPDATE webhook_targets SET paused=true WHERE id=$1',[j.target]);
      await tx.query(`UPDATE webhook_jobs SET attempts=$2,result=$3,
        due=CASE WHEN $4::int IS NULL THEN NULL ELSE now()+$4*interval '1 second' END
        WHERE id=$1 AND due=$5`,[j.id,attempt,String(status||'network'),
          retry && seconds<2592000 ? seconds:null,j.due]);
    });
  }
}
