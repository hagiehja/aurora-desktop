import test from 'node:test'
import assert from 'node:assert/strict'
import {evaluate} from '../scripts/evaluate.mjs'

test('分流评测区分一般误判和本地指令误送模型',()=>{
  const cases={note:['草稿','漏记'],reply:['时间','误记'],remote:['问题','误答']}
  const guess={草稿:'note',漏记:'remote',时间:'reply',误记:'note',问题:'remote',误答:'reply'}
  const report=evaluate(cases,text=>guess[text])
  assert.equal(report.total,6)
  assert.equal(report.correct,3)
  assert.equal(report.local,4)
  assert.equal(report.toRemote,1)
  assert.equal(report.misses.length,3)
  assert.deepEqual(report.matrix.note,{note:1,reply:0,remote:1})
  assert.deepEqual(report.matrix.reply,{note:1,reply:1,remote:0})
})

test('分流评测拒绝重复输入、空类别和未定义结果',()=>{
  const cases={note:['A'],reply:['B'],remote:['C']}
  assert.throws(()=>evaluate({...cases,note:['B']},()=> 'remote'),/重复/)
  assert.throws(()=>evaluate({...cases,reply:[]},()=> 'remote'),/空/)
  assert.throws(()=>evaluate(cases,()=> 'invalid'),/未知/)
})
