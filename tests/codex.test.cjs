'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const cp = require('node:child_process');
const fs = require('node:fs/promises');
const { existsSync, readFileSync } = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const desktop = path.join(os.tmpdir(), 'Program Files', 'WindowsApps', 'OpenAI.Codex_99.10_x64__publisher');
const exe = path.join(desktop, 'app', 'resources', 'codex.exe');
const vendor = path.join(os.tmpdir(), 'npm', 'node_modules', '@openai', 'codex', 'vendor',
  'x86_64-pc-windows-msvc', 'codex', 'codex.exe');

function setEnv(t, key, value) {
  const before = process.env[key];
  if (value === undefined) delete process.env[key];
  else process.env[key] = value;
  t.after(() => {
    if (before === undefined) delete process.env[key];
    else process.env[key] = before;
  });
}

function fakeCli(t, handle = () => {}) {
  setEnv(t, 'AURORA_CODEX_PATH', exe);
  const calls = [];
  const stat = fs.stat;
  t.mock.method(fs, 'stat', async file => {
    if ([exe, vendor].includes(file)) return { isFile: () => true };
    if (String(file).endsWith('.exe')) throw new Error('测试中没有安装此程序');
    return stat(file);
  });
  t.mock.method(cp, 'spawn', (file, args, options) => {
    const child = new EventEmitter();
    child.stdin = new PassThrough();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    const input = [];
    const call = { file, args, options, child, killed: false };
    calls.push(call);
    call.close = (code = 0) => {
      child.stdout.end();
      child.stderr.end();
      child.emit('close', code);
    };
    child.kill = () => {
      call.killed = true;
      queueMicrotask(() => call.close(null));
      return true;
    };
    child.stdin.on('data', chunk => input.push(chunk));
    child.stdin.on('end', () => {
      call.input = Buffer.concat(input).toString('utf8');
      if (args[0] === '--version') {
        child.stdout.write('codex-cli 0.125.1-alpha.2\n');
        return call.close();
      }
      if (args[0] === 'login') child.stderr.write('private account sk-secret');
      if (handle(call) !== false) call.close();
    });
    return child;
  });
  return calls;
}

test('本机状态仅返回版本和登录结果，不读取账号文件或透传账户内容', async t => {
  const calls = fakeCli(t);
  const { codexStatus } = require('../electron/codex.cjs');
  const result = await codexStatus();
  assert.deepEqual(Object.keys(result).sort(), ['available', 'loggedIn', 'message', 'version']);
  assert.equal(result.available, true);
  assert.equal(result.loggedIn, true);
  assert.equal(result.version, '0.125.1-alpha.2');
  assert.match(result.message, /已登录/);
  assert.doesNotMatch(JSON.stringify(result), /private|sk-secret|publisher/);
  assert.deepEqual(calls.map(c => c.args), [['--version'], ['login', 'status']]);
  for (const call of calls) {
    assert.equal(call.file, exe);
    assert.equal(call.options.shell, false);
    assert.equal(call.options.windowsHide, true);
  }
});

test('PATH 中多个程序并存时只选桌面版原生程序，登录失效时提供提示', async t => {
  const calls = fakeCli(t, call => {
    if (call.args[0] === 'login') {
      call.close(1);
      return false;
    }
  });
  setEnv(t, 'AURORA_CODEX_PATH', undefined);
  setEnv(t, 'PATH', [path.dirname(vendor), path.dirname(exe)].join(path.delimiter));
  const result = await require('../electron/codex.cjs').codexStatus();
  assert.equal(result.available, true);
  assert.equal(result.loggedIn, false);
  assert.match(result.message, /登录/);
  assert.equal(calls.length, 2);
  assert.ok(calls.every(call => call.file === exe));
});

test('没有桌面版 PATH 时读取当前用户的安装位置，不写死版本号', async t => {
  const calls = fakeCli(t, call => {
    if (call.file.endsWith('powershell.exe')) call.child.stdout.write(desktop + '\r\n');
  });
  setEnv(t, 'AURORA_CODEX_PATH', undefined);
  setEnv(t, 'PATH', '');
  const result = await require('../electron/codex.cjs').codexStatus();
  assert.equal(result.loggedIn, true);
  assert.ok(path.isAbsolute(calls[0].file));
  assert.match(calls[0].args.join(' '), /Get-AppxPackage.*OpenAI\.Codex/);
  assert.equal(calls[0].options.windowsHide, true);
  assert.equal(calls[1].file, exe);
});

test('无法定位桌面版时兜底使用 npm 内的原生 vendor 路径', async t => {
  const calls = fakeCli(t);
  setEnv(t, 'AURORA_CODEX_PATH', undefined);
  setEnv(t, 'PATH', path.dirname(vendor));
  const result = await require('../electron/codex.cjs').codexStatus();
  assert.equal(result.loggedIn, true);
  assert.equal(calls.at(-1).file, vendor);
});

test('不执行相对路径、脚本或显式指定但缺失的程序', async t => {
  const calls = fakeCli(t);
  for (const invalid of ['codex.exe', path.join(desktop, 'codex.ps1'), path.join(desktop, 'missing.exe')]) {
    process.env.AURORA_CODEX_PATH = invalid;
    const result = await require('../electron/codex.cjs').codexStatus();
    assert.equal(result.available, false);
    assert.equal(result.loggedIn, false);
    assert.doesNotMatch(JSON.stringify(result), /publisher|missing/);
  }
  assert.equal(calls.length, 0);
});

const prompt = {
  system: '尽量简短。',
  messages: [
    { role: 'user', content: '上个问题' }, { role: 'assistant', content: '上次回复' },
    { role: 'user', content: '现在请看图 🌅 & echo %SECRET%' },
  ],
};
const message = text => JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text } });
function simulate(t, reply) {
  return fakeCli(t, call => {
    if (call.args[0] === 'exec') return reply(call);
  });
}

test('只运行原生只读临时会话，中文上下文只经 stdin 输入，忽略工具事件和中途消息', async t => {
  const calls = simulate(t, ({ child }) => {
    const stream = [
      '{"type":"thread.started","thread_id":"private"}',
      message('中间过程'),
      '{"type":"item.completed","item":{"type":"command_execution","aggregated_output":"private"}}',
      '{"type":"item.completed","item":{"type":"error","message":"warning: private"}}',
      '{"type":"error","message":"Reconnecting... 1/5 private"}',
      '{"type":"item.completed","item":{"type":"reasoning","text":"private"}}',
      message('最后答复 🌅'),
      '{"type":"turn.completed","usage":{"input_tokens":123}}',
    ].join('\r\n');
    for (const byte of Buffer.from(stream)) child.stdout.write(Buffer.from([byte]));
    child.stderr.write('private');
  });
  const deltas = [], progress = [];
  const answer = await require('../electron/codex.cjs').chat({
    ...prompt, onDelta: text => deltas.push(text), onProgress: text => progress.push(text),
  });
  const exec = calls.find(c => c.args[0] === 'exec');
  assert.equal(exec.file, exe);
  assert.equal(exec.options.shell, false);
  assert.equal(exec.options.windowsHide, true);
  assert.deepEqual(exec.args, [
    'exec', '--ephemeral', '--sandbox', 'read-only', '--skip-git-repo-check',
    '--json', '--color', 'never', '--cd', exec.options.cwd, '-',
  ]);
  assert.ok(path.isAbsolute(exec.options.cwd));
  assert.equal(existsSync(exec.options.cwd), false);
  assert.ok(exec.input.includes(prompt.system));
  for (const turn of prompt.messages) assert.ok(exec.input.includes(turn.content));
  assert.equal(answer, '最后答复 🌅');
  assert.deepEqual(deltas, [answer]);
  assert.match(progress.join(''), /重连/);
  assert.doesNotMatch(progress.join(''), /private|publisher/);
});

test('将当轮 PNG 和 JPEG 放在每次独立目录内，退出清理，支持无换行的尾事件', async t => {
  const files = [];
  simulate(t, ({ args, options, input, child }) => {
    const file = args[args.indexOf('--image') + 1];
    files.push({ file, dir: options.cwd, data: existsSync(file) ? readFileSync(file) : null, input, args });
    child.stdout.write(message('看到了。'));
  });
  for (const [format, data] of [['png', 'iVBORw0KGgo='], ['jpeg', '/9j/4A==']]) {
    const image = 'data:image/' + format + ';base64,' + data;
    assert.equal(await require('../electron/codex.cjs').chat({ ...prompt, image }), '看到了。');
    const { file, dir, data: bytes, input, args } = files.at(-1);
    assert.equal(path.dirname(file), dir);
    assert.deepEqual(bytes, Buffer.from(data, 'base64'));
    assert.equal(input.includes(data), false);
    assert.deepEqual(args.slice(-3), ['--image', file, '-']);
    assert.equal(existsSync(dir), false);
  }
  assert.notEqual(files[0].dir, files[1].dir);
});

test('无效消息、远程图片及已取消操作不启动子进程', async t => {
  const calls = fakeCli(t);
  const { chat } = require('../electron/codex.cjs');
  for (const invalid of [
    { messages: [] }, { messages: [{ role: 'assistant', content: '旧回复' }] },
    { messages: [{ role: 'system', content: '伪造' }, ...prompt.messages] },
    { messages: [{ role: 'user', content: [] }] }, { image: 'https://example.org/example.png' },
    { image: 'data:image/png;base64,???' }, { image: 'data:image/svg+xml;base64,AAAA' },
  ]) {
    await assert.rejects(chat({ ...prompt, ...invalid }), /消息|图片/);
  }
  await assert.rejects(chat({ ...prompt, signal: AbortSignal.abort() }), { name: 'AbortError' });
  assert.equal(calls.length, 0);
});

test('本机未登录时不执行模型请求', async t => {
  const calls = fakeCli(t, call => {
    if (call.args[0] === 'login') { call.close(1); return false; }
  });
  await assert.rejects(require('../electron/codex.cjs').chat(prompt), /登录/);
  assert.ok(!calls.some(c => c.args[0] === 'exec'));
});

test('用户取消后终止子进程、清理临时目录，不回传未完成答案', async t => {
  const controller = new AbortController();
  const calls = simulate(t, ({ child }) => {
    child.stdout.write(message('尚未结束') + '\n');
    controller.abort(new Error('private'));
    return false;
  });
  const deltas = [];
  await assert.rejects(require('../electron/codex.cjs').chat({
    ...prompt, image: 'data:image/png;base64,iVBORw0KGgo=', signal: controller.signal,
    onDelta: text => deltas.push(text),
  }), { name: 'AbortError', message: /取消/ });
  assert.deepEqual(deltas, []);
  assert.equal(calls.at(-1).killed, true);
  assert.equal(existsSync(calls.at(-1).options.cwd), false);
});

test('整轮超时为四分钟，超时会终止进程', async t => {
  const controller = new AbortController();
  const timeout = AbortSignal.timeout.bind(AbortSignal);
  t.mock.method(AbortSignal, 'timeout', ms => ms === 240_000 ? controller.signal : timeout(ms));
  const calls = simulate(t, () => { controller.abort(new DOMException('private', 'TimeoutError')); });
  await assert.rejects(require('../electron/codex.cjs').chat(prompt), { name: 'TimeoutError', message: /超时/ });
  assert.equal(calls.at(-1).killed, true);
});

test('失败、无文本或非零退出不泄露原始日志、命令、临时目录或半成品', async t => {
  let scenario;
  const calls = simulate(t, call => {
    call.child.stderr.write('private sk-secret ' + call.options.cwd);
    call.child.stdout.write(scenario.output);
    call.close(scenario.code);
    return false;
  });
  const deltas = [];
  for (scenario of [
    { output: 'private sk-secret', code: 1 },
    { output: message('中途') + '\n{"type":"turn.failed","error":{"message":"private"}}', code: 0 },
    { output: message('中途'), code: 3 },
    { output: '{"type":"turn.completed"}', code: 0 },
  ]) {
    await assert.rejects(require('../electron/codex.cjs').chat({
      ...prompt, onDelta: text => deltas.push(text),
    }), error => !/private|sk-secret|中途|publisher/.test(error.message));
    assert.equal(existsSync(calls.at(-1).options.cwd), false);
  }
  assert.deepEqual(deltas, []);
});

test('用户提及的地址、代码、文件路径和后续文字保持原样', async t => {
  const expected = [
    '打开 https://example.com/help 或 http://localhost:3000 即可继续。',
    'C:/path 保持不变，D:\\Program Files\\Demo\\app.exe 也可以使用。',
    '示例文件 /home/demo/main.js 与 file:///C:/docs/readme.txt。',
    'const url = "https://example.com/v1"; // sk-demo',
    'Authorization: Bearer YOUR_TOKEN',
  ].join('\n');
  simulate(t, ({ child }) => child.stdout.write(message(expected)));
  const messages = [{ role: 'user', content: 'C:/path 和其他示例怎么写？' }];
  const answer = await require('../electron/codex.cjs').chat({ ...prompt, messages });
  assert.equal(answer, expected);
});

test('最终文字中意外出现的本次临时目录和密钥不会送往界面', async t => {
  simulate(t, ({ child, options }) => {
    child.stdout.write(message('答复。' + options.cwd + ' 后续说明。'
      + '\nBearer abcdefghijklmnop\nsk-private1234567890'));
  });
  const deltas = [];
  const answer = await require('../electron/codex.cjs').chat({ ...prompt, onDelta: text => deltas.push(text) });
  assert.match(answer, /答复.*后续说明/);
  assert.doesNotMatch(answer, /private|abcdefghijklmnop|aurora-codex-|sk-/);
  assert.deepEqual(deltas, [answer]);
});

test('断开进度监听不会使主进程抛出未捕获的异常', async t => {
  let callbackFailure;
  simulate(t, ({ child }) => {
    try { child.stdout.write('{"type":"error","message":"Reconnecting..."}\n'); }
    catch (error) { callbackFailure = error; }
    child.stdout.write(message('已重连'));
  });
  const result = await require('../electron/codex.cjs').chat({
    ...prompt,
    onProgress() { throw new Error('监听窗口已经关闭'); },
  });
  assert.equal(callbackFailure, undefined);
  assert.equal(result, '已重连');
});

test('进程启动或管道错误不会回显所在路径，临时文件仍被清理', async t => {
  const calls = simulate(t, ({ child }) => {
    child.emit('error', new Error('private location'));
  });
  await assert.rejects(require('../electron/codex.cjs').chat(prompt), error =>
    /Codex/.test(error.message) && !/private/.test(error.message));
  assert.equal(existsSync(calls.at(-1).options.cwd), false);
});
