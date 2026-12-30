import {useCallback,useEffect,useRef,useState} from 'react'
import {actionFor, contextFor, putTurn, readRecords, saveRecords, type Turn,type Note} from './assistant'
import type {CodexState,Source} from './desktop'
import type {Phase} from './Orb'
import {compressPicture} from './images'

export type Preferences = {tone:'normal'|'brief'|'warm';read:boolean;useAgent:boolean}
export type Panel = 'notes'|'note'|'settings'|'capture'|'clear'|'erase'|'preview'|null
const bridge = window.aurora
const fresh = ()=>crypto.randomUUID() as string
const historyKey='aurora.records.v1'
const prefKey='aurora.preferences.v1'
function readPrefs():Preferences {
  try {
    const saved = JSON.parse(localStorage.getItem(prefKey)||'{}')
    return {tone:['brief','warm'].includes(saved.tone)?saved.tone:'normal',read:!!saved.read,useAgent:saved.useAgent!==false}
  } catch { return {tone:'normal',read:false,useAgent:true} }
}
function message(e:unknown){
  const err=e instanceof Error?e.message:'操作没有完成，请重试。'
  return err.replace(/^Error invoking remote method '[^']+': (?:\w+Error|Error): /,'')
}
export function useAssistant(){
  const [prefs,setPrefs]=useState(readPrefs)
  const [store,setStore]=useState(()=>readRecords(localStorage.getItem(historyKey)))
  const {chats,notes}=store
  const [chatId,setChat]=useState<string>(fresh)
  const turns=chats.find(c=>c.id===chatId)?.turns || []
  const [panel,setPanel]=useState<Panel>(null)
  const [draft,setDraft]=useState('')
  const [picture,setPicture]=useState('')
  const [note,setNote]=useState<Note|null>(null)
  const [phase,setPhase]=useState<Phase>('idle')
  const [progress,setProgress]=useState('')
  const [state,setState]=useState<CodexState|null>(null)
  const [sources,setSources]=useState<Source[]|null>(null)
  const [mini,setMini]=useState(false)
  const [pinned,setPinned]=useState(false)
  const [notice,setNotice]=useState('')
  const [error,setError]=useState('')
  const seq=useRef(0)
  const mediaSeq=useRef(0)
  const req=useRef<{chat:string;turn:Turn}|null>(null)
  const online=!!(state?.loggedIn && prefs.useAgent)
  const checking=state===null && prefs.useAgent
  const refresh=useCallback(async()=>{
    setState(null)
    if(!bridge) return setState({available:false,loggedIn:false,version:'',message:'请用 Windows 客户端连接本机 Codex。'})
    try{setState(await bridge.status())}
    catch(e){setState({available:false,loggedIn:false,version:'',message:message(e)})}
  },[])
  useEffect(()=>{
    void refresh()
    const off=bridge?.onProgress((id,text)=>{if(id===req.current?.turn.id)setProgress(text)})
    const exit=bridge?.onMode(setMini)
    return ()=>{off?.();exit?.()}
  },[refresh])
  useEffect(()=>{
    try {localStorage.setItem(historyKey,saveRecords(chats,notes));setError('')}
    catch {setError('本地存储空间不足，新内容仅在本次打开期间可见。请先导出笔记并清理历史。')}
  },[chats,notes])
  useEffect(()=>{
    if(!notice)return
    const timer=setTimeout(()=>setNotice(''),4600)
    return ()=>clearTimeout(timer)
  },[notice])
  function preferences(p:Preferences){
    if(!p.useAgent && req.current) stop()
    setPrefs(p)
    try {localStorage.setItem(prefKey,JSON.stringify(p))}
    catch {setNotice('设置仅在本次打开期间生效。')}
  }
  function replace(chat:string,turn:Turn){
    setStore(s=>({...s,chats:putTurn(s.chats,chat,turn)}))
  }
  function stop(){
    seq.current++
    const ongoing=req.current
    req.current=null
    if(ongoing)replace(ongoing.chat,{...ongoing.turn,answer:'已停止生成。',failed:true})
    if(phase!=='idle') void bridge?.cancel().catch(()=>{})
    setProgress('')
    setPhase('idle')
  }
  function open(target:Panel){
    if(phase==='listening' || phase==='speaking')stop()
    mediaSeq.current++
    setSources(null)
    setPanel(target)
    if(target) setNotice('')
  }
  function switchChat(id?:string){
    stop()
    mediaSeq.current++
    setChat(id||fresh())
    setDraft('')
    setPicture('')
    setPanel(null)
    setNotice('')
  }
  function dropChat(){
    setStore(s=>({...s,chats:s.chats.filter(c=>c.id!==chatId)}))
    setChat(fresh())
    setPanel(null)
    setDraft('')
    setPicture('')
  }
  function editNote(text='',id=''){
    if(mini) void bridge?.control('expand')
    setNote({text,time:Date.now(),id})
    open('note')
  }
  function saveNote(text:string){
    if(!text.trim())return
    const n={text:text.trim(),time:Date.now(),id:note?.id||fresh()}
    setStore(s=>({...s,notes:[n,...s.notes.filter(prev=>prev.id!==n.id)]}))
    setNote(null)
    setPanel(null)
    setNotice('已保存到我的笔记')
  }
  function dropNote(){
    setStore(s=>({...s,notes:s.notes.filter(n=>n.id!==note?.id)}))
    setNote(null)
    setPanel('notes')
  }
  function clearHistory(){
    stop()
    setStore(s=>({...s,chats:[]}))
    setChat(fresh())
    setPanel(null)
    setDraft('')
    setPicture('')
  }
  async function speak(text:string){
    if(!bridge){setNotice('请用桌面版朗读。');return}
    const id=++seq.current
    setPhase('speaking')
    try {await bridge.speak(text.replace(/[*#_\x60]/g,''))}
    catch(e){if(seq.current===id)setNotice(message(e))}
    finally{if(seq.current===id)setPhase('idle')}
  }

  function classify(text:string,connected:boolean){
    const intent=actionFor(text,connected)
    // 记笔记始终打开本地草稿。尚未发送的附件继续留在输入框。
    return picture && intent.kind!=='note' ? {kind:'remote' as const} : intent
  }
  function deliveryHint(){
    if(phase==='listening' && online)return '识别后自动处理，普通问题将交给 Codex'
    if(!picture && !draft.trim())return online?'对话记录保存在本机 · 回复由 Codex 生成':'报时与笔记在本机处理'
    const target=classify(draft,true)
    if(target.kind==='note')return picture?'只记文字，图片留在输入框':'本地笔记 · 确认后保存'
    if(target.kind==='reply')return '本机报时 · 无需联网'
    if(checking)return '正在检查 Codex…'
    if(!online)return picture?'请先连接 Codex 再发送图片':'本地模式 · 不会向 Codex 发送'
    return picture?'文字和本轮图片将交给 Codex':'本轮问题和近期对话将交给 Codex'
  }

  async function send(raw:string,voice=false){
    if(phase==='thinking')return
    let text=raw.trim()
    if(!text && !picture)return
    if(text.length>8000){setNotice('单条消息不能超过 8000 字。');return}
    if(!text)text='请描述图片中的内容。'
    const action=classify(text,online || checking)
    if(action.kind==='remote' && !online){
      setNotice(checking?'正在检查 Codex，稍后再试。':'请先在设置中连接本机 Codex，再发送图片。')
      if(!voice)setDraft(raw)
      return
    }
    if(phase!=='idle')stop()
    if(action.kind==='note'){
      if(!voice)setDraft('')
      editNote(action.body)
      return
    }
    setNotice('')
    if(!voice)setDraft('')
    const image=picture || undefined
    mediaSeq.current++
    setPicture('')
    const turn:Turn={id:fresh(),question:text,answer:'',image:!!image,remote:action.kind==='remote'}
    const shouldRead=voice||prefs.read
    const run=++seq.current
    if(action.kind==='reply'){
      replace(chatId,{...turn,answer:action.text})
      setPhase('idle')
      if(shouldRead)void speak(action.text)
      return
    }
    setPhase('thinking')
    setProgress('Codex 正在思考')
    replace(chatId,turn)
    req.current={chat:chatId,turn}
    try{
      const answer=await bridge!.chat(turn.id,{messages:contextFor(turns,text),image,tone:prefs.tone})
      if(run!==seq.current)return
      req.current=null
      replace(chatId,{...turn,answer})
      setPhase('idle')
      if(shouldRead)void speak(answer)
    }catch(e){
      if(run!==seq.current)return
      req.current=null
      replace(chatId,{...turn,answer:message(e),failed:true})
      setPhase('idle')
      if(mini) void bridge?.control('expand')
    }
  }

  async function voice(){
    if(phase!=='idle'){stop();return}
    if(!bridge){setNotice('请用桌面版进行语音对话。');return}
    if(picture){
      setNotice('已附加图片，请输入问题后手动发送。')
      return
    }
    setNotice('')
    const token=++seq.current
    setPhase('listening')
    try {
      const text=await bridge.listen()
      if(seq.current!==token)return
      setPhase('idle')
      await send(text,true)
    } catch(e){
      if(seq.current===token){setPhase('idle');setNotice(message(e))}
    }
  }
  async function capture(){
    if(!bridge){setNotice('请用桌面版选择窗口。');return}
    open('capture')
    const id=++mediaSeq.current
    try {const result=await bridge.windows();if(id===mediaSeq.current)setSources(result)}
    catch(e){if(id===mediaSeq.current){setPanel(null);setNotice(message(e))}}
  }
  async function pick(id:string){
    const token=++mediaSeq.current
    try {
      const value=await bridge!.capture(id)
      if(token===mediaSeq.current){setPicture(value);open(null)}
    }catch(e){if(token===mediaSeq.current){open(null);setNotice(message(e))}}
  }
  async function file(f:File) {
    const token=++mediaSeq.current
    try{const value=await compressPicture(f);if(token===mediaSeq.current)setPicture(value)}
    catch(e){if(token===mediaSeq.current)setNotice(message(e))}
  }
  async function control(action:Parameters<NonNullable<typeof bridge>['control']>[0]){
    if(!bridge){setNotice('请在 Aurora 桌面版中使用窗口功能。');return}
    if(action==='mini' && picture){setNotice('请先发送或移除图片。');return}
    const pinned=await bridge.control(action)
    if(action==='pin')setPinned(pinned)
  }
  return {notes,chats,chatId,turns,phase,progress,panel,prefs,state,draft,picture,note,sources,online,checking,mini,pinned,notice,error,
    open,preferences,refresh,setDraft,setNotice,switchChat,dropChat,editNote,saveNote,dropNote,clearHistory,send,speak,voice,stop,
    control,capture,pick,file,deliveryHint:deliveryHint(),removeImage:()=>{mediaSeq.current++;setPicture('')}}
}
export type Assistant=ReturnType<typeof useAssistant>
