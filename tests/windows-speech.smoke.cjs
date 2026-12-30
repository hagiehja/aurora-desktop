// 复现 Windows 语音合成与识别回环，输入输出均为自建临时 WAV，避开真实音频设备。
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const cp = require('node:child_process')
const powershell = path.resolve(process.env.SystemRoot || 'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe')
const base = path.resolve(process.argv[2] || path.join(__dirname,'..'))
const script = path.join(base,'electron','speech','windows.ps1')
const text = '今天天气很好'
const dir = fs.mkdtempSync(path.join(os.tmpdir(),'aurora-wave-'))
const wav = path.join(dir,'test.wav')

function run(mode,input=''){
  const res=cp.spawnSync(powershell,[
    '-NoLogo','-NoProfile','-NonInteractive','-WindowStyle','Hidden',
    '-ExecutionPolicy','RemoteSigned','-File',script,'-Mode',mode,'-WaveFile',wav
  ],{input,encoding:'utf8',timeout:30000,shell:false,windowsHide:true})
  if (res.error) throw res.error
  assert.equal(res.status,0,mode+' 失败，请检查 Windows 的中文语音包、语音识别和脚本执行策略')
  return res.stdout.trim()
}

try{
  assert.equal(process.platform,'win32','需要 Windows 和 System.Speech')
  run('speak',text)
  const bytes=fs.statSync(wav).size
  assert.ok(bytes>44,'WAV 没有音频数据')
  const recognized=run('listen')
  console.log('输入',text,'· WAV 字节数',bytes,'· 识别结果',recognized)
  assert.equal(recognized.replace(/[\s。，！,.!]/g,''),text,'合成语音回读不一致')
}finally{
  fs.rmSync(dir,{recursive:true,force:true,maxRetries:3})
}
