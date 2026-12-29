import {useEffect,useRef,useState, type ReactNode} from 'react'
import { Plus,Trash2,Copy,X, Search, RefreshCw, NotebookPen, Computer, Check, MessageCircle, Files, ChevronLeft, ArrowDownToLine } from 'lucide-react'
import type { Assistant,Preferences } from './useAssistant'

type Props={a:Assistant}

export const stamp=(n:number)=>new Intl.DateTimeFormat('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}).format(n)
export async function copy(a:Assistant,text:string){
  try{await navigator.clipboard.writeText(text);a.setNotice('已复制')}
  catch{a.setNotice('复制失败，请选中文字后复制。')}
}
function Modal({a,children,title,back=false}:{a:Assistant;children:ReactNode;title:string;back?:boolean}){
  const dialog=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const el=dialog.current!
    el.showModal()
    return ()=>el.close()
  },[])
  return <dialog ref={dialog} aria-label={title} className={'modal '+a.panel}
    onCancel={e=>{e.preventDefault();a.open(null)}} onMouseDown={e=>{if(e.target===dialog.current)a.open(null)}}>
    <div className="dialog-inner">
      <header>{back&&<button aria-label="返回" onClick={()=>a.open('notes')}><ChevronLeft/></button>}<h2>{title}</h2>
      <button className="icon" aria-label="关闭面板" onClick={()=>a.open(null)}><X/></button></header>
      {children}
      {a.notice&&<div role="status" className="toast">{a.notice}</div>}
    </div>
  </dialog>
}
function Switch({label,checked,onChange}:{label:string;checked:boolean;onChange:()=>void}){
  return <button type="button" className="toggle" aria-label={label} role="switch" aria-checked={checked} onClick={onChange}><i/></button>
}

function Settings({a}:Props){
  const [p,set]=useState(a.prefs)
  return <Modal a={a} title="设置">
    <div className="modal-scroll">
      <div className="setting-line"><div><b>本机 Codex Agent</b>
        <p>{a.state?.version?'v'+a.state.version+' · ':''}{a.state?.message||'正在检查登录状态…'}</p></div>
        <button className="icon" aria-label="重新检查 Codex" title="重新检查" disabled={!a.state} onClick={a.refresh}><RefreshCw/></button>
        <Switch label="使用本机 Codex" checked={p.useAgent} onChange={()=>set({...p,useAgent:!p.useAgent})}/>
      </div>
      <p className="hint">沿用 Codex 的登录。发送时会将本轮问题、最近对话和所选图片交给 Codex，模型可能联网。关闭后仅使用本地功能。</p>
      <div className="setting-line"><div><b>自动朗读文字回复</b><p>语音提问默认朗读，可随时停止。</p></div>
        <Switch label="自动朗读文字回复" checked={p.read} onChange={()=>set({...p,read:!p.read})}/>
      </div>
      <div className="setting-line"><b>回答风格</b><div className="segmented">
        {(['normal','brief','warm'] as Preferences['tone'][]).map((tone,i)=><button type="button" key={tone} onClick={()=>set({...p,tone})} aria-pressed={p.tone===tone}>{['自然','简短','温和'][i]}</button>)}
      </div></div>
      <div className="setting-line"><div><b>本地对话记录</b><p>最多保留 50 个对话，笔记独立保存。</p></div>
        <button className="text-danger" disabled={!a.chats.length} onClick={()=>a.open('clear')}>清空记录</button></div>
      <div className="shortcuts"><span><kbd>Ctrl M</kbd> 语音 / 停止</span><span><kbd>Ctrl N</kbd> 新对话</span><span><kbd>Esc</kbd> 取消</span></div>
    </div>
    <footer><button className="muted" onClick={()=>a.open(null)}>取消</button>
      <button className="primary" onClick={()=>{a.preferences(p);a.open(null);a.setNotice('设置已保存')}}>保存设置</button></footer>
  </Modal>
}

function Notes({a}:Props){
  const [search,setSearch]=useState('')
  const shown=a.notes.filter(n=>n.text.toLowerCase().includes(search.toLowerCase().trim()))
  function exportNotes(){
    const text=a.notes.map(n=>'## '+stamp(n.time)+'\n\n'+n.text).join('\n\n')
    const link=document.createElement('a')
    link.href=URL.createObjectURL(new Blob([text],{type:'text/markdown;charset=utf-8'}))
    link.download='极光笔记-'+new Date().toISOString().slice(0,10)+'.md'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),10000)
  }
  return <Modal a={a} title="我的笔记">
    <div className="finder"><Search/><input autoFocus placeholder="搜索本地笔记" aria-label="搜索本地笔记" value={search} onChange={e=>setSearch(e.target.value)}/></div>
    <div className="modal-scroll note-list">
    {shown.length?shown.map(n=><div className="note-row" key={n.id}><button className="note-open" onClick={()=>a.editNote(n.text,n.id)}>
      <span>{n.text}</span><small>{stamp(n.time)}</small></button>
      <button type="button" className="icon" aria-label="复制笔记" onClick={()=>copy(a,n.text)}><Copy/></button></div>):
      <div className="empty"><NotebookPen/>{a.notes.length?'没有匹配的笔记':'说“帮我记下”，或新建一条笔记'}</div>}
    </div>
    <footer><button className="muted first" onClick={exportNotes} disabled={!a.notes.length}><ArrowDownToLine/>导出全部</button>
      <button onClick={()=>a.editNote()} className="primary"><Plus/>新建笔记</button></footer>
  </Modal>
}

function Edit({a}:Props){
  const [text,setText]=useState(a.note?.text||'')
  const [deleting,setDeleting]=useState(false)
  return <Modal a={a} title={a.note?.id?'编辑笔记':'新建笔记'} back={!!a.note?.id}>
    <textarea autoFocus aria-label="笔记内容" placeholder="写下想记住的事…" maxLength={20000} value={text} onChange={e=>setText(e.target.value)}
      onKeyDown={e=>{if(e.ctrlKey && e.key==='Enter')a.saveNote(text)}}/>
    <p className="hint">保存在这台电脑上，不会作为对话发送给 Codex。</p>
    <footer>{a.note?.id&&<button className="text-danger first" onClick={()=>deleting?a.dropNote():setDeleting(true)}><Trash2/>{deleting?'确认删除':'删除'}</button>}
      <button className="muted" onClick={()=>a.open(null)}>取消</button>
      <button className="primary" disabled={!text.trim()} onClick={()=>a.saveNote(text)}><Check/>保存笔记</button></footer>
  </Modal>
}

export function Panels({a}:Props){
  switch(a.panel){
    case 'settings':return <Settings a={a}/>
    case 'notes':return <Notes a={a}/>
    case 'note':return <Edit a={a}/>
    case 'preview':return <Modal a={a} title="本轮图片"><img alt="准备发送的图片" className="preview-image" src={a.picture}/></Modal>
    case 'capture':return <Modal a={a} title="选择窗口或屏幕">
      <p className="hint">只截取一张图。确认预览后，点击发送才会交给 Codex。</p>
      <div className="modal-scroll pick-grid">
      {a.sources?.length?a.sources.map(s=><button className="source" key={s.id} aria-label={s.name} onClick={()=>a.pick(s.id)}>
        <img alt="" src={s.thumbnail}/><span>{s.name}</span></button>):
      <div className="empty"><Computer/>{a.sources?'未找到可用窗口。':'正在获取可用窗口…'}</div>}
      </div>
      <footer><button className="muted" onClick={a.capture}><RefreshCw/>刷新</button></footer>
    </Modal>
    case 'clear':case 'erase':return <Modal a={a} title={a.panel==='clear'?'清空全部对话？':'删除这个对话？'}>
      <div className="warning">{a.panel==='clear'?<Files/>:<MessageCircle/>}删除后无法恢复，已保存的笔记将保留。</div>
      <footer><button className="muted" onClick={()=>a.open(null)}>取消</button>
        <button className="danger" onClick={a.panel==='clear'?a.clearHistory:a.dropChat}>确认删除</button></footer>
    </Modal>
    default:return null
  }
}
