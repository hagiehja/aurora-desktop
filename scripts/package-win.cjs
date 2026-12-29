const fs=require('node:fs')
const path=require('node:path')
const cp=require('node:child_process')
const project=path.resolve(__dirname,'..')
const {version,name,productName,main,description}=require('../package.json')
const electronFiles=['main.cjs','preload.cjs','codex.cjs','input.cjs','speech.cjs','speech/windows.ps1','icon.png']
function collect(entries){
  const selected=entries.filter(e=>e==='index.html'||/^assets\/index-[\w-]+\.(?:css|js)$/.test(e))
  if(!selected.includes('index.html') || !selected.some(e=>e.endsWith('.js')) || !selected.some(e=>e.endsWith('.css'))) {
    throw Error('缺少构建产物，请先运行 npm run build。')
  }
  return [...selected.map(e=>'dist/'+e), ...electronFiles.map(e=>'electron/'+e)]
}
function pack(){
  if(process.platform!=='win32'||process.arch!=='x64') throw Error('请使用 Windows x64 和 64 位 Node.js。')
  const runtime=path.dirname(require('electron'))
  const files=collect(fs.readdirSync(path.join(project,'dist'),{recursive:true}).map(f=>f.replaceAll('\\','/')))
  const base=path.join(project,'artifacts')
  const out=path.join(base,'Aurora-win32-x64')
  fs.mkdirSync(base,{recursive:true})
  if(fs.lstatSync(base).isSymbolicLink())throw Error('请勿将构建目录链接到其他位置。')
  if(fs.existsSync(out)){
    if(fs.lstatSync(out).isSymbolicLink()||!fs.existsSync(path.join(out,'resources','app','package.json'))){
      throw Error('发现其他同名目录，请检查 artifacts 后重试。')
    }
    const last=JSON.parse(fs.readFileSync(path.join(out,'resources','app','package.json'),'utf8'))
    if(last.name!==name)throw Error('目录内已有其他应用。')
    fs.rmSync(out,{recursive:true,maxRetries:4})
  }
  fs.cpSync(runtime,out,{recursive:true,filter:p=>path.basename(p)!=='default_app.asar'})
  fs.renameSync(path.join(out,'electron.exe'),path.join(out,'Aurora.exe'))
  const app=path.join(out,'resources','app')
  fs.mkdirSync(app,{recursive:true})
  fs.writeFileSync(path.join(app,'package.json'),JSON.stringify({version,name,productName,main,description},null,2))
  for(const file of files){
    const target=path.join(app,file)
    fs.mkdirSync(path.dirname(target),{recursive:true})
    fs.copyFileSync(path.join(project,file),target)
  }
  const licenses=['react','react-dom','scheduler','lucide-react'].map(pkg=>pkg+'\n'+
    fs.readFileSync(path.join(project,'node_modules',pkg,'LICENSE'),'utf8'))
  fs.writeFileSync(path.join(out,'THIRD-PARTY-NOTICES.txt'),licenses.join('\n\n'))
  const powershell=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe')
  cp.execFileSync(powershell,['-NoLogo','-NoProfile','-NonInteractive','-Command',
    "$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.IO.Compression.FileSystem; " +
    "$source=(Resolve-Path -LiteralPath 'Aurora-win32-x64').Path; $dest=$source+'.zip'; " +
    "if(Test-Path -LiteralPath $dest){Remove-Item -LiteralPath $dest}; " +
    "[IO.Compression.ZipFile]::CreateFromDirectory($source,$dest,[IO.Compression.CompressionLevel]::Optimal,$true)"
  ],{cwd:base,windowsHide:true,stdio:'inherit'})
  console.log('已生成 '+out+'.zip')
}
if(require.main===module)pack()
module.exports={collect}
