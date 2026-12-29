const test=require('node:test')
const assert=require('node:assert/strict')
const {validChat}=require('../electron/input.cjs')
test('只允许有限的对话内容，忽略来自界面的程序路径和运行参数',()=>{
  const messages=[{role:'user',content:'早上好'}]
  const data=validChat({messages,exe:'random',system:'prompt',args:['--help']})
  assert.deepEqual(data.messages,messages)
  assert.deepEqual(Object.keys(data).sort(),['image','messages'])
  for (const bad of [[],[{role:'system',content:'!'}],[{role:'user',content:'a'.repeat(40001)}]]) {
    assert.throws(()=>validChat({messages:bad}))
  }
  assert.throws(()=>validChat({messages,image:'http://example.com/file.png'}))
})
