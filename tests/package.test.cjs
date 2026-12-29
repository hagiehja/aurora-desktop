const {test}=require('node:test')
const assert=require('node:assert/strict')
const {collect}=require('../scripts/package-win.cjs')

test('打包白名单包含语音脚本和 Codex，仅选择构建后的应用资源',()=>{
  const files=collect(['index.html','assets/index-7AeHJk_R.js','assets/index-7b1Fy.css','assets/.env','env.local','key.pem','assets/token.json','node_modules/config.js'])
  assert.ok(files.includes('dist/index.html'))
  assert.ok(files.includes('dist/assets/index-7AeHJk_R.js'))
  assert.ok(files.includes('electron/speech/windows.ps1'))
  assert.ok(files.includes('electron/codex.cjs'))
  assert.equal(files.filter(f=>f.startsWith('dist/')).length,3)
  assert.ok(files.every(f=>!f.includes('..')))
})
test('遇到不完整构建拒绝生成空程序',()=>{
  assert.throws(()=>collect(['assets/index-Ab.js']))
  assert.throws(()=>collect(['index.html','assets/../index-Ab.js']))
})
