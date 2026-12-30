import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowUp, ArrowUpRight, AudioLines, BookOpenText, Check, ChevronDown, CircleDot, Clock3, Copy, GripHorizontal,
  ImagePlus, Maximize2, MessageCircle, Mic, Minus, Monitor, NotebookPen, PanelLeft, Pin, Plus, Settings2, Square,
  Trash2, Volume2, VolumeX, X } from 'lucide-react'
import { useAssistant,type Assistant } from './useAssistant'
import { Orb, Stars } from './Orb'
import { Panels, copy } from './Panels'
import './style.css'

type Props={a:Assistant}
function Icon({label,children,onClick,active,disabled=false,kind=''}:{label:string;children:ReactNode;onClick:()=>void;active?:boolean;disabled?:boolean;kind?:string}){
  return <button type="button" className={'icon '+kind} title={label} aria-label={label} onClick={onClick} aria-pressed={active} disabled={disabled}>{children}</button>
}

function Logo(){
  return <svg className="logo" aria-hidden="true" width="34" height="34" viewBox="0 0 40 40" fill="none">
    <defs><linearGradient id="auroraMark" x1="4" x2="34" y1="4" y2="36" gradientUnits="userSpaceOnUse">
      <stop stopColor="#adffee"/><stop offset=".47" stopColor="#6ac9ff"/><stop offset="1" stopColor="#ad96fc"/>
    </linearGradient></defs>
    <path d="M3 32 16.5 6Q20 0 23.5 6L37 32H30L20 12 10 32Z" fill="url(#auroraMark)"/>
    <path d="M20.6 18C21.9 25.6 23.2 27.4 30.4 28.4 23.6 29.6 22.2 30.8 20.6 38 19.4 30.8 18 29.4 11 28.4 18.2 27.4 19.5 25.8 20.6 18Z" fill="#c8eeff"/>
  </svg>
}

function Sidebar({a}:Props){
  return <aside>
    <div className="brand drag"><Logo/><strong>AURORA</strong></div>
    <div className="nav">
      <button className="new" aria-label="新对话" onClick={()=>a.switchChat()}><Plus/>新对话<kbd>Ctrl N</kbd></button>
      <button aria-label="我的笔记" onClick={()=>a.open('notes')}><BookOpenText/>我的笔记{!!a.notes.length&&<span>{a.notes.length}</span>}</button>
    </div>
    <div className="recent-head">最近对话</div>
    <div className="recent">
      {a.chats.map(c=><button key={c.id} className={a.chatId===c.id?'selected':''}
        onClick={()=>{if(a.chatId!==c.id)a.switchChat(c.id)}} title={c.turns[0].question.slice(0,80)}>
        <MessageCircle/><span>{c.turns[0].question}</span></button>)}
      {!a.chats.length&&<span className="no-history">暂无对话记录</span>}
    </div>
    <div className="nav bottom"><button onClick={()=>a.open('settings')}><Settings2/>设置</button></div>
  </aside>
}

const voiceLabel={idle:'语音输入',listening:'停止聆听',thinking:'停止生成',speaking:'停止朗读'}
const phaseTitle={listening:'我在听',speaking:'正在朗读',thinking:'思考中',idle:'你好，我是'}
function Home({a}:Props){
  return <section className="home">
    <div className="art">
      <Orb phase={a.phase}/>
      <button className="orb-hit" aria-label="与极光对话" onClick={a.voice} title={voiceLabel[a.phase]}/>
    </div>
    <h1>{phaseTitle[a.phase]}{a.phase==='idle'&&<em>极光</em>}</h1>
    <p>{a.phase==='idle'?<>点击光球或按 <kbd>Ctrl</kbd> + <kbd>M</kbd> 开始语音对话</>:<>按 <kbd>Esc</kbd> 停止</>}</p>
    <div className="prompts">
      <button onClick={a.capture}><Monitor/>查看屏幕</button>
      <button onClick={()=>a.editNote()}><NotebookPen/>记一笔</button>
      <button disabled={!!a.picture || !!a.draft.trim() || a.phase!=='idle'}
        onClick={()=>a.send('现在几点了？')}><Clock3/>现在几点</button>
    </div>
  </section>
}

function Conversation({a}:Props){
  const list=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    if(list.current)list.current.scrollTop=list.current.scrollHeight
  },[a.turns,a.chatId,a.phase])
  return <div ref={list} className="feed">
    <div className="turns">
      {a.turns.map(t=><article key={t.id}>
        <div className="question">{t.image&&<small><Check/>本轮附图 · 未保存</small>}{t.question}</div>
        <div className="answer-label"><Logo/><strong>极光</strong><small>{t.remote?'Codex':'本地'}</small></div>
        {t.answer?<div className={'answer '+(t.failed?'failed':'')}>{t.answer}</div>:
          <div className="thinking" role="status"><i/>{a.progress||'已中断，请重新提问'}</div>}
        {t.answer&&!t.failed&&<div className="message-tools">
          <Icon label="复制回答" onClick={()=>copy(a,t.answer)}><Copy/></Icon>
          <Icon label="朗读回答" disabled={a.phase!=='idle'} onClick={()=>a.speak(t.answer)}><Volume2/></Icon>
          <Icon label="将回答存为笔记" onClick={()=>a.editNote(t.answer)}><NotebookPen/></Icon>
        </div>}
      </article>)}
      {a.phase==='listening'&&<div className="listening" role="status"><AudioLines/>我在听…</div>}
    </div>
  </div>
}

function Composer({a}:Props){
  const area=useRef<HTMLTextAreaElement>(null)
  const input=useRef<HTMLInputElement>(null)
  const busy=a.phase!=='idle'
  const hasText=!!a.draft.trim()||!!a.picture
  useEffect(()=>{
    const el=area.current
    if(!el)return
    el.style.height='auto'
    el.style.height=Math.min(108,el.scrollHeight)+'px'
  },[a.draft])
  useEffect(()=>{if(!a.panel)area.current?.focus()},[a.chatId,a.panel])
  return <div className="composer-outer">
    <div className="composer">
      {a.picture&&<div className="attachment">
        <button aria-label="放大图片" onClick={()=>a.open('preview')}><img alt="" src={a.picture}/></button>
        <span>本轮图片<small>点击发送才交给 Codex</small></span>
        <Icon label="移除图片" onClick={a.removeImage}><X/></Icon>
      </div>}
      <div className="entry">
        <input type="file" accept="image/png,image/jpeg,image/webp" ref={input} hidden onChange={e=>{
          const f=e.target.files?.[0];if(f)void a.file(f);e.target.value=''
        }}/>
        <Icon label="添加图片" onClick={()=>input.current?.click()} disabled={busy}><ImagePlus/></Icon>
        {!!a.turns.length&&<Icon label="查看屏幕" onClick={a.capture} disabled={busy}><Monitor/></Icon>}
        <textarea rows={1} aria-label="发送消息" ref={area} value={a.draft} maxLength={8000}
          onChange={e=>a.setDraft(e.target.value)}
          onPaste={e=>{
            const file=e.clipboardData.files[0]
            if(file?.type.startsWith('image/')){e.preventDefault();if(!busy)void a.file(file)}
          }}
          placeholder={a.phase==='listening'?'正在聆听…':a.picture?'想了解图片中的什么？':'给极光发消息…'}
          onKeyDown={e=>{
            if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){
              e.preventDefault()
              if(hasText && a.phase!=='thinking')void a.send(a.draft)
            }
          }}/>
        {busy?<button className="stop" aria-label={voiceLabel[a.phase]} onClick={a.stop}><Square size={13} fill="currentColor"/>{voiceLabel[a.phase]}</button>:<>
          <Icon label="语音输入" kind="mic" onClick={a.voice}><Mic/></Icon>
          <Icon label="发送" kind="send" disabled={!hasText} onClick={()=>a.send(a.draft)}><ArrowUp/></Icon>
        </>}
      </div>
    </div>
    <div className="footnote">{a.error|| (a.online?'对话记录保存在本机 · 回复由 Codex 生成':'报时与笔记在本机处理')}</div>
  </div>
}

function Mini({a}:Props){
  return <div className="floating">
    <div className="mini-art"><Orb phase={a.phase} mini/><button className="orb-hit" title={voiceLabel[a.phase]} aria-label={voiceLabel[a.phase]} onClick={a.voice}/></div>
    <div className="mini-strip">
      <GripHorizontal className="drag" aria-label="拖动悬浮球"/>
      <button onClick={a.voice}>{a.phase==='idle'?'极光':a.phase==='thinking'?'思考中':phaseTitle[a.phase]}</button>
      <Icon label="展开主窗口" onClick={()=>a.control('expand')}><ArrowUpRight/></Icon>
    </div>
    {a.notice&&<button className="mini-notice" onClick={()=>a.control('expand')}>{a.notice}</button>}
  </div>
}

function App(){
  const a=useAssistant()
  const [closed,setClosed]=useState(false)
  useEffect(()=>{
    const handle=(e:KeyboardEvent)=>{
      if(a.panel||e.isComposing)return
      if(e.key==='Escape'){a.stop();if(a.mini)void a.control('expand')}
      if(e.ctrlKey&&!e.altKey){
        const key=e.key.toLowerCase()
        if(key==='n'){e.preventDefault();a.switchChat()}
        if(key==='m'&&!e.repeat){e.preventDefault();void a.voice()}
      }
    }
    window.addEventListener('keydown',handle)
    return ()=>window.removeEventListener('keydown',handle)
  },[a])
  if(a.mini)return <Mini a={a}/>
  return <div className={'shell '+(closed?'collapsed':'')}>
    {!closed&&<Sidebar a={a}/>}
    <main>
      <Stars/>
      <div className="topbar drag">
        <Icon label={closed?'展开侧栏':'收起侧栏'} onClick={()=>setClosed(!closed)}><PanelLeft/></Icon>
        {closed&&<Icon label="新对话" onClick={()=>a.switchChat()}><Plus/></Icon>}
        {closed&&<Icon label="我的笔记" onClick={()=>a.open('notes')}><BookOpenText/></Icon>}
        <button className={'connection '+(a.online?'online':'')} onClick={()=>a.open('settings')}>
          <i/>{a.online?'Codex 已连接':a.checking?'检查 Codex…':'本地模式'}<ChevronDown/>
        </button>
        <div className="spacer"/>
        {!!a.turns.length&&<Icon label="删除当前对话" disabled={a.phase!=='idle'} onClick={()=>a.open('erase')}><Trash2/></Icon>}
        <Icon label={a.prefs.read?'关闭自动朗读':'自动朗读文字回复'} active={a.prefs.read}
          onClick={()=>{if(a.prefs.read&&a.phase==='speaking')a.stop();a.preferences({...a.prefs,read:!a.prefs.read})}}>
          {a.prefs.read?<Volume2/>:<VolumeX/>}</Icon>
        <Icon label="悬浮球模式" onClick={()=>a.control('mini')}><CircleDot/></Icon>
        <Icon label="窗口置顶" active={a.pinned} onClick={()=>a.control('pin')}><Pin/></Icon>
        <div className="divider"/>
        <Icon label="最小化" onClick={()=>a.control('minimize')}><Minus/></Icon>
        <Icon label="最大化或还原" onClick={()=>a.control('maximize')}><Maximize2/></Icon>
        <Icon label="退出" kind="close" onClick={()=>a.control('close')}><X/></Icon>
      </div>
      {a.turns.length?<Conversation a={a}/>:<Home a={a}/>}
      <Composer a={a}/>
    </main>
    {a.notice&&!a.panel&&<div role="status" className="toast">{a.notice}</div>}
    <Panels a={a}/>
  </div>
}
createRoot(document.getElementById('root')!).render(<App/>)
