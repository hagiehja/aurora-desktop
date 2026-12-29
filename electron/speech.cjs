'use strict';

const childProcess = require('node:child_process');
const path = require('node:path');

const powershell = path.join(process.env.SystemRoot || 'C:\\Windows',
  'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
const script = path.join(__dirname, 'speech', 'windows.ps1');

// 与 windows.ps1 的退出码对应。系统错误可能含有路径或原文，不直接显示。
const messages = {
  2: '无法启动语音识别，请在 Windows 语言选项中安装中文语音识别功能。',
  3: '无法使用麦克风，请检查默认输入设备和 Windows 的桌面应用麦克风权限。',
  4: '无法使用朗读声音，请在 Windows 语音设置中安装中文语音包。',
  5: '朗读失败，请检查 Windows 默认音频输出设备。',
};
const unavailable = '无法启动 Windows 离线语音服务，请检查系统语音组件和 PowerShell 设置。';

function run(mode, text, signal) {
  return new Promise((resolve, reject) => {
    const cancelled = () => new DOMException('已停止语音操作。', 'AbortError');
    if (signal?.aborted) return reject(cancelled());

    let child;
    try {
      child = childProcess.spawn(powershell, [
        '-NoLogo', '-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden',
        '-ExecutionPolicy', 'RemoteSigned', '-File', script, '-Mode', mode,
      ], { windowsHide: true, shell: false, stdio: ['pipe', 'pipe', 'ignore'] });
    } catch {
      return reject(new Error(unavailable));
    }

    let done = false;
    let output = '';
    function finish(error, value) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      if (error) reject(error);
      else resolve(value);
    }
    function stop(error) {
      if (done) return;
      finish(error);
      child.kill();
    }
    const abort = () => stop(cancelled());
    // 系统识别器只限制开头的静音。这里也限制连续噪声和卡住的设备。
    const listening = mode === 'listen';
    const timeoutMs = listening ? 15_000 : Math.max(30_000, 10_000 + text.length * 600);
    const timer = setTimeout(() => {
      stop(new Error(listening ? '语音识别超时，请再说一次。' : '朗读超时，请检查音频输出设备。'));
    }, timeoutMs);
    signal?.addEventListener('abort', abort, { once: true });

    child.on('error', () => finish(new Error(unavailable)));
    child.stdin.on('error', () => stop(new Error(unavailable)));
    child.stdout.on('error', () => stop(new Error(unavailable)));
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', chunk => { output += chunk; });
    child.once('close', code => {
      if (code !== 0) return finish(new Error(messages[code] || unavailable));
      if (!listening) return finish();
      if (!output.trim()) return finish(new Error('没听清，请靠近麦克风再说一次。'));
      finish(null, output.trim());
    });
    child.stdin.end(text, 'utf8');
  });
}

function createSpeech() {
  return {
    listen({ signal } = {}) {
      return run('listen', '', signal);
    },
    speak(text, { signal } = {}) {
      return run('speak', text, signal);
    },
  };
}

module.exports = { createSpeech };
