import test from 'node:test'
import assert from 'node:assert/strict'
import { actionFor, contextFor, putTurn, readRecords, saveRecords } from '../src/assistant.ts'

const clock = new Date(2026,11,29,9,8)
test('本地记事只生成待确认草稿，无论是否配置模型都不发送', () => {
  for (const online of [true, false]) {
    assert.deepEqual(actionFor('请帮我记下：周五提交报告。', online), { kind: 'note', body: '周五提交报告。' })
    assert.deepEqual(actionFor('/note 明早开会', online), { kind: 'note', body: '明早开会' })
  }
  assert.equal(actionFor('你能帮我记下什么？', true).kind, 'remote')
  assert.equal(actionFor('介绍笔记功能', true).kind, 'remote')
})
test('空笔记指令也应打开草稿，不能走模型或把标点写进笔记', () => {
  for(const text of ['/note','/NOTE  ','请帮我记下：','记个笔记','帮我记一下，']) {
    assert.deepEqual(actionFor(text,true), {kind:'note',body:''},text)
  }
  assert.equal(actionFor('/notebook 解释',true).kind,'remote')
})
test('仅选最近八轮完整远程问答，整轮截断并给本次问题预留空间',()=>{
  const turns=Array.from({length:12},(_,i)=>({remote:true,question:'问'+i,answer:'答'+i}))
  const batch=contextFor(turns,'现在的问题')
  assert.equal(batch.length,17)
  assert.equal(batch[0].content,'问4')
  assert.equal(batch.at(-1).content,'现在的问题')
  assert.deepEqual(contextFor([...turns,{remote:true,question:'Q',answer:'A'.repeat(22000)}],'字'.repeat(8000)).map(m=>m.content.length),[8000])
})
test('本地时间和不支持的请求均有真实反馈', () => {
  assert.match(actionFor('现在几点了？', false, clock).text, /09:08/)
  assert.match(actionFor('今天几号', false, clock).text, /12月29日/)
  assert.match(actionFor('帮我写论文', false).text, /Codex/)
  assert.equal(actionFor('帮我写论文', true).kind, 'remote')
})
test('上下文排除本地和出错轮次、图像、未完成内容', () => {
  const turns = [
    {question:'看图片',answer:'好的',remote:true,image:true},
    {question:'日记',answer:'已保存',remote:false},
    {question:'坏请求',answer:'错误',remote:true,failed:true},
    {question:'测试',answer:'',remote:true}
  ]
  assert.deepEqual(contextFor(turns,'继续'),[
    {role:'user',content:'看图片'},{role:'assistant',content:'好的'},{role:'user',content:'继续'}
  ])
})
test('重试流式更新不重复添加，聊天按最后时间排序，历史不保存截图', () => {
  const t = {id:'t',question:'图上是什么',answer:'',image:true,remote:true}
  let a = putTurn([], 'a', t)
  a = putTurn(a,'b',{...t,id:'other'})
  a = putTurn(a,'a',{...t,answer:'完成'})
  assert.deepEqual(a.map(x=>x.id),['a','b'])
  assert.equal(a[0].turns.length,1)
  assert.equal(a[0].turns[0].answer,'完成')
  const stored = saveRecords(a, [{id:'n',text:'abc',time:1}])
  assert.deepEqual(readRecords(stored).notes[0].text,'abc')
  assert.doesNotMatch(saveRecords(putTurn([], 'a',{...t,image:'data:image/png;base64,SECRET'}),[]),/SECRET/)
})
test('损坏的历史记录不妨碍启动',()=>{
  for(const raw of ['{','null','{"chats":[{}],"notes":["bad"]}', null]) {
    assert.deepEqual(readRecords(raw), {chats:[],notes:[]})
  }
})
