export type Turn = {
  id: string
  question: string
  answer: string
  remote: boolean
  image?: boolean
  failed?: boolean
}
export type Chat = {id:string; turns:Turn[]; time:number}
export type Note = {id:string; text:string; time:number}
export type Records = {chats:Chat[]; notes:Note[]}
export type Message = {role:'user'|'assistant'; content:string}
export type Action = {kind:'remote'} | {kind:'reply'; text:string} | {kind:'note';body:string}

export function actionFor(raw:string, online:boolean, now=new Date()):Action {
  // 只为匹配规则去除开头的称呼。保留正文中的标点、换行和大小写。
  const text = raw.trim().replace(/^极光[\s，,。！!]+/,'')
  const reply = (text:string):Action => ({kind:'reply',text})
  const request = text.replace(/^(?:请|麻烦)?(?:帮我|帮忙|替我|给我)?/,'')
  const note = request.match(/^(?:\/note(?=$|[\s，,：:])|记下|记一下|记一笔|记个笔记|记录一下|做个笔记|记住|(?:新增|添加|新建)(?:一条)?笔记|(?:把|将)(?:这句话|这段话|以下内容)(?:记|写)(?:到|进)笔记[里中]?)/i)
  // 只豁免完整的词义问句，不把带有自由正文的记事指令改发模型。
  const comparison = /^(?:记下|记住|记一下|记一笔)[和与跟](?:记下|记住|记一下|记一笔)(?:的区别是什么|有什么区别|有什么不同)[?？]?$/.test(text)
  const meaning = /^(?:记下|记住|记一下|记一笔|新增笔记|添加笔记|新建笔记)(?:是什么意思|有什么用|怎么用)[?？]?$/.test(text)
  if (note && !comparison && !meaning) return {kind:'note',body:request.slice(note[0].length).replace(/^[\s，,：:]+/,'').trim()}
  const prompt = text.replace(/[\s，,。！？?!]/g,'')
  const date = (now.getMonth()+1)+'月'+now.getDate()+'日，星期'+'日一二三四五六'[now.getDay()]
  const time = [now.getHours(),now.getMinutes()].map(n=>String(n).padStart(2,'0')).join(':')
  const clock = prompt.replace(/^(?:请问|请|麻烦)?(?:告诉我|给我|帮我)?/,'')
  if (/^(?:今天|现在)?是?(?:几号|几月几[号日]|星期几|周几|日期|几点钟?|时间|什么时间|报个?时|报一下时间)了?[呢啦呀吧]?$/.test(clock)) {
    return reply('今天是 '+date+'。现在是 '+time+'。')
  }
  if (online) return {kind:'remote'}
  if (/^(你好|嗨|极光|早上好|晚上好|在吗|hi|hello|你好极光|极光你好)$/i.test(prompt)) {
    return reply('你好，我是极光。你可以让我报时，或说“帮我记下，周五交报告”。需要自由对话时，请连接本机 Codex。')
  }
  return reply('当前为本地模式。试试“现在几点”或“帮我记下明天的会议”。对话和读图需要连接本机 Codex。')
}

export function contextFor(turns:Turn[], text:string):Message[] {
  const messages:Message[] = []
  let room = 30000 - text.length
  for (const turn of turns.slice().reverse()) {
    if (!turn.remote || turn.failed || !turn.answer) continue
    room -= turn.question.length + turn.answer.length
    if (room < 0 || messages.length >= 16) break
    messages.unshift({role:'user',content:turn.question},{role:'assistant',content:turn.answer})
  }
  return [...messages,{role:'user',content:text}]
}

export function putTurn(chats:Chat[],id:string,turn:Turn):Chat[] {
  const prev = chats.find(c=>c.id===id)?.turns || []
  const turns = [...prev.filter(t=>t.id!==turn.id),turn].slice(-60)
  return [{id,time:Date.now(),turns}, ...chats.filter(c=>c.id!==id)].slice(0,50)
}

function cleanTurn(t:Turn):Turn {
  return {id:t.id,question:t.question,answer:t.answer,image:Boolean(t.image),remote:Boolean(t.remote),failed:Boolean(t.failed)}
}

export function saveRecords(chats:Chat[],notes:Note[]) {
  return JSON.stringify({notes,chats:chats.map(c=>({id:c.id,time:c.time,turns:c.turns.map(cleanTurn)}))})
}

export function readRecords(raw:string|null):Records {
  try {
    const data = JSON.parse(raw || '{}')
    const valid = (v:Note|Chat)=> v && typeof v.id === 'string' && Number.isFinite(v.time)
    const chats:Chat[] = Array.isArray(data?.chats) ? data.chats : []
    const notes:Note[] = Array.isArray(data?.notes) ? data.notes : []
    return {chats:chats.filter(c=>valid(c) && Array.isArray(c.turns) && c.turns.length &&
      c.turns.every(t=>t && typeof t.id==='string' && typeof t.question==='string' && typeof t.answer==='string')
    ).slice(0,50), notes:notes.filter(n=>valid(n) && typeof n.text==='string')}
  } catch {
    return {chats:[],notes:[]}
  }
}
