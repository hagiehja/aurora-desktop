'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter, getEventListeners } = require('node:events');
const { PassThrough } = require('node:stream');
const path = require('node:path');
const childProcess = require('node:child_process');
const { existsSync } = require('node:fs');

// 模拟系统进程边界，测试不会访问真实麦克风或扬声器。
function setup(t) {
  const child = new EventEmitter();
  child.stdin = new PassThrough();
  child.stdout = new PassThrough();
  child.kill = t.mock.fn(() => true);
  const spawn = t.mock.method(childProcess, 'spawn', () => child);
  const { createSpeech } = require('../electron/speech.cjs');
  return { child, spawn, speech: createSpeech() };
}

test('语音识别保留跨管道分片的中文，结束后移除取消监听器', async t => {
  const { child, speech } = setup(t);
  const controller = new AbortController();
  const result = speech.listen({ signal: controller.signal });
  const bytes = Buffer.from('你好，极光。\r\n');
  child.stdout.write(bytes.subarray(0, 2));
  child.stdout.write(bytes.subarray(2));
  child.emit('close', 0);
  assert.equal(await result, '你好，极光。');
  assert.equal(getEventListeners(controller.signal, 'abort').length, 0);
  controller.abort();
  assert.equal(child.kill.mock.callCount(), 0);
});

test('朗读仅通过 UTF-8 标准输入传递原文，隐藏窗口且不使用 shell', async t => {
  const { child, spawn, speech } = setup(t);
  const text = '早上好 🌅\n$(1 + 2) "引号" & <speak>原文</speak>';
  const result = speech.speak(text);
  child.emit('close', 0);
  assert.equal(await result, undefined);
  const [exe, args, options] = spawn.mock.calls[0].arguments;
  assert.match(exe, /WindowsPowerShell[\\/]v1\.0[\\/]powershell\.exe$/i);
  assert.equal(options.windowsHide, true);
  assert.equal(options.shell, false);
  assert.ok(args.includes('-NoProfile') && args.includes('-NonInteractive'));
  assert.equal(args[args.indexOf('-File') + 1], path.resolve(__dirname, '../electron/speech/windows.ps1'));
  assert.ok(existsSync(args[args.indexOf('-File') + 1]), '朗读所需的脚本文件必须随应用分发');
  assert.ok(!args.join(' ').includes('早上好'));
  assert.equal(child.stdin.read().toString('utf8'), text);
});

test('提前取消时识别和朗读均不会创建进程', async t => {
  const { speech, spawn } = setup(t);
  const signal = AbortSignal.abort('取消');
  await assert.rejects(speech.listen({ signal }), { name: 'AbortError' });
  await assert.rejects(speech.speak('你好', { signal }), { name: 'AbortError' });
  assert.equal(spawn.mock.callCount(), 0);
});

for (const mode of ['listen', 'speak']) {
  test(`${mode} 执行中取消立即结束进程，忽略随后到达的管道错误`, async t => {
    const { speech, child } = setup(t);
    const controller = new AbortController();
    const { signal } = controller;
    const result = mode === 'listen' ? speech.listen({ signal }) : speech.speak('你好', { signal });
    controller.abort();
    assert.equal(child.kill.mock.callCount(), 1);
    child.stdin.emit('error', new Error('EPIPE'));
    child.emit('close', 1);
    await assert.rejects(result, { name: 'AbortError' });
    assert.equal(getEventListeners(signal, 'abort').length, 0);
  });
}

test('即使环境中持续有声音，最多也只监听 15 秒', async t => {
  const { speech, child } = setup(t);
  const timer = t.mock.method(globalThis, 'setTimeout', () => undefined);
  const result = speech.listen();
  const [stop, delay] = timer.mock.calls[0].arguments;
  assert.ok(delay >= 10_000 && delay <= 15_000);
  stop();
  await assert.rejects(result, /超时/);
  assert.equal(child.kill.mock.callCount(), 1);
});

test('设备、语言包以及无识别结果均有可读的中文提示', async t => {
  const { speech, child } = setup(t);
  const recognition = speech.listen();
  child.emit('close', 2);
  await assert.rejects(recognition, /语音识别/);
  const microphone = speech.listen();
  child.emit('close', 3);
  await assert.rejects(microphone, /麦克风/);
  const silence = speech.listen();
  child.emit('close', 0);
  await assert.rejects(silence, /没听清/);
  const voice = speech.speak('你好');
  child.emit('close', 4);
  await assert.rejects(voice, /语音包/);
});

test('系统启动失败时用中文提示，原始错误不出现在界面', async t => {
  const { speech, child } = setup(t);
  const result = speech.listen();
  child.emit('error', new Error('ENOENT: internal path'));
  await assert.rejects(result, error => /Windows/.test(error.message) && !/ENOENT/.test(error.message));
});
