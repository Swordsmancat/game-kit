// Import from the host's JavaScript environment. Only a trusted caller supplies
// launch and the allowed model identities. No model, script or prompt from game files.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runtime } from './persona-protocol.mjs';

const client = new URL('persona-client.mjs', import.meta.url).href;
const command = fileURLToPath(new URL('persona-panel.mjs', import.meta.url));
const instructions = {
  play: `独立合成试玩。只读自己的当前画面和中性动机，不读源码、资料、项目/会话历史或其他画像。无外部账号或支付。按偏好自由探索，不预写路线。首次调用 await show(await box.next())。之后每步只调用一次 await show(await box.step({action,target,expectation,stage,previous}))，先看到新帧再决定下一手。若 view 为 grid 或 zoom，使用边缘坐标数值（每格50），坐标不随放大翻倍。target、expectation 各一句；stage 选 opening/reward/choice/growth/repetition/return/unknown。上一步的 previous={observation,matchedExpectation}，首步省略，不确定省略布尔值。物理输入 click(x,y,可选button)、move(x,y)、press(key)、wheel(仅dx,dy，先另发move定位)、wait(ms) 等用 {kind,...}。随时可 box.send({stopReason:'satisfied'或'voluntary'或'unknown',reason,previous})；预算为0仅 box.send({previous})。结束就停，不评分。如主持人指定还有下一阶段，在同一会话 await show(await box.next())，收到引导后再做该阶段。`,
  review: `只读本人封存的评审包及其中 media.frames 截图，不看其他画像、源码或历史。const r=await box.next();print(r)。按行为锚点评已体验项。box.send({domains,facts,verdict})；domains 仅含实测域，每项含 score(1..5)、reach(observed/operated/verified)、fact、summary、可选稳定 rootCause 和 evidence 数组，引用 r.steps[n-1].evidence；verified 另需该主动操作有明确观察和布尔结果。未覆盖项省略。经济必须有成交及核实的 fork，否则不评。facts 有 bestMoment,worstOrBoringMoment,exploitOrConfusion。verdict 选 mixed/recommended/not-recommended。不得改写身份、时长和停止原因。`,
  analysis: `只读封存批次，独立复核反例，不改代码。const r=await box.next();print(r)。查证时从 r.evidenceDir 下 packets/<personaId>.json 的 frames 回看原帧。box.send({summary,adjudications,recommendations,assessments})。summary 为判断和局限。adjudications 每条 {personaId,sessionId,stepIndex,kind,reason}，kind 为 correct/misread/misclick/unknown，只记录实际复核过的主动操作。recommendations 每条 {id,action,acceptance,counterexample}，只引用 r.feedback.tasks 已有 id，没有依据时数组可空。仅当有 r.checks 时，assessments 按每个判据每位指定画像填 {id,personaId,sessionId,stepIndex,passed,reason}。取首次符合机会的主动输入，passed 布尔值须有对应 correct 复核和观察；没有机会或误点误读则 stepIndex 和 passed 都用 null。`
};

// launch(prompt,{model}) must enforce the exact selector, reject unsupported
// levels and return an independent handle with wait(). No substitution/retries.
export async function runHostedStage({ launch, models, panelDir, role, url, guide, fork, phase = 'blind', round = 1, timeoutMs = 300000 }) {
  if (typeof launch !== 'function' || !Array.isArray(models) || !models.length || !Object.hasOwn(instructions, role)) throw new Error('需要独立宿主、许可模型和角色');
  const args = [command, {play:'live', review:'review', analysis:'analyze'}[role], resolve(panelDir), '--round', String(round), '--timeout-ms', String(timeoutMs)];
  if (role === 'play' && !url) throw new Error('请提供本地游戏 URL');
  if (role === 'play') {
    args.push('--url', url);
    if (guide) args.push('--guide', resolve(guide));
  } else {
    args.push('--phase', phase);
    if (fork) args.push('--fork', resolve(fork));
  }
  const child = spawn('node', args, { stdio: ['ignore','pipe','pipe'], windowsHide: true });
  const closed = new Promise((ok, fail) => { child.once('error', fail); child.once('close', ok); });
  const stderr = createInterface({ input: child.stderr });
  const jobs = [], errors = [];
  let output = '';
  child.stdout.setEncoding('utf8').on('data', text => { output += text; });
  async function handoff({ controllerDir, requested, role: issued }) {
    const { model, effort } = runtime(requested);
    if (issued !== role || !models.includes(model)) throw new Error('拒绝未许可的模型或角色');
    const selector = `${model}:${effort}`;
    const prompt = `你是已获授权的隔离测试执行者，只做本任务，不改代码、不另作项目调研。用 functions.eval 的 js 持久环境，首轮合并运行下列初始化和首次调用。不要查看客户端实现。宿主按 ${selector} 启动。若实际档位不匹配立即报告，不替换模型。\nconst {mailbox}=await import(${JSON.stringify(client)});const box=mailbox(${JSON.stringify(controllerDir)},${JSON.stringify({model,effort})});const show=async r=>{const {frame,requestId,...data}=r;print(data);await tool.read({i:'Viewing assigned frame',path:frame})};\n${instructions[role]}\n${role === 'play' && guide ? '盲玩结束后还有引导补测。' : '本任务仅一个阶段。'} 完成后只报告操作和已交件情况。`;
    const handle = await launch(prompt, { model: selector });
    const result = await handle.wait();
    // A stopped agent can leave the next request unanswered. Do not leave a
    // browser and controller blocked for the entire timeout in that case.
    const pending = resolve(controllerDir, 'request.json');
    if (existsSync(pending) && !existsSync(resolve(controllerDir, 'response.json'))) throw new Error(`代理结束但仍有未应答请求：${result}`);
    return result;
  }
  for await (const line of stderr) {
    let notice;
    try { notice = JSON.parse(line); } catch { errors.push(line); continue; }
    if (!notice.controllerDir) { errors.push(line); continue; }
    jobs.push(handoff(notice).catch(error => { errors.push(error.message); child.kill(); }));
  }
  const code = await closed;
  const agents = await Promise.all(jobs);
  if (code !== 0 || errors.length) throw new Error(errors.join('\n') || output || '分档任务中断');
  return { result: JSON.parse(output), agents };
}
