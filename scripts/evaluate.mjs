// 只评估文本分流，禁止从此脚本启动 Codex 或访问设备。
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {actionFor} from '../src/assistant.ts'

const classes=['note','reply','remote']
const labels={note:'本地草稿',reply:'本地报时',remote:'模型问答'}

export function evaluate(samples,classify){
  const matrix={}
  const seen=new Set()
  const misses=[]
  let correct=0, local=0, toRemote=0
  for(const expected of classes){
    matrix[expected]={note:0,reply:0,remote:0}
    if(!Array.isArray(samples[expected]) || !samples[expected].length)throw Error('空类别 '+expected)
    for(const src of samples[expected]){
      const text=src.trim()
      if(!text)throw Error('空指令')
      if(seen.has(text))throw Error('重复指令 '+text)
      seen.add(text)
      const predicted=classify(text)
      if(!classes.includes(predicted))throw Error('未知分流结果 '+predicted)
      matrix[expected][predicted]++
      if(predicted===expected)correct++
      else misses.push({text,expected,predicted})
      if(expected!=='remote'){
        local++
        if(predicted==='remote')toRemote++
      }
    }
  }
  return {total:seen.size,correct,local,toRemote,matrix,misses}
}

function report(titleText,fixture){
  console.log(titleText)
  const cases=JSON.parse(readFileSync(new URL('../tests/fixtures/'+fixture,import.meta.url),'utf8'))
  const percent=(n,total)=>(100*n/total).toFixed(1)+'% ('+n+'/'+total+')'
  const strategies=[
    ['总是请求模型（对照）',()=> 'remote'],
    ['极光规则',text=>actionFor(text,true).kind]
  ]
  for(const [title,classify] of strategies){
    const r=evaluate(cases,classify)
    console.log(title,'分流准确率',percent(r.correct,r.total),'本地意图误判为模型问答',percent(r.toRemote,r.local))
    if(title==='极光规则'){
      console.log('混淆矩阵，行是预期，列是实际。顺序为本地草稿、本地报时、模型问答。')
      for(const key of classes) console.log(labels[key],...classes.map(col=>r.matrix[key][col]))
      for(const {text,expected,predicted} of r.misses)console.log('误判',labels[expected],'→',labels[predicted],'「'+text+'」')
    }
  }
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  report('开发样例','commands.zh-CN.json')
  report('补充表达','variants.zh-CN.json')
}
