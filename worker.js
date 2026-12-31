/* Cloudflare Workers 진입점. 화면 파일은 Cloudflare가 바로 보내고, 나머지 요청은 모두 Durable Object 하나가 받는다.
   접속자, 편집 중인 본문, 권한을 그 하나의 메모리에 두기 때문에 이름은 언제나 main이어야 한다. */
import { DurableObject } from 'cloudflare:workers';
import seoul from './seoul.js';
import server from './server.js';
globalThis.Date = seoul.SeoulDate;

const MINUTE = 60_000;
export class Note extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      if (!(await ctx.storage.getAlarm())) await ctx.storage.setAlarm(Date.now() + MINUTE);
    });
  }
  // 처음 준비에 실패했으면(예: 표를 아직 만들지 않음) 다음 요청에서 다시 해 본다
  app() {
    return (this.ready ||= server.createApp(this.env).catch(e => {
      this.ready = null;
      throw e;
    }));
  }
  async fetch(req) {
    try {
      return await (await this.app()).fetch(req);
    } catch (e) {
      console.error('시작하지 못했어요:', e);
      return new Response('서버를 준비하지 못했습니다. 잠시 뒤에 다시 열어 주세요.', {
        status: 503,
        headers: { 'content-type': 'text/plain; charset=utf-8' },
      });
    }
  }
  async tick(now) {
    await (await this.app()).tick(now);
  }
  // 1분마다: 예약 자동화, 미리 알림, 메모리 정리
  async alarm() {
    await this.ctx.storage.setAlarm(Date.now() + MINUTE);
    await this.tick().catch(e => console.error('예약 작업 오류:', e));
  }
}
export default {
  fetch: (req, env) => env.NOTE.get(env.NOTE.idFromName('main'), { locationHint: 'apac' }).fetch(req),
};
