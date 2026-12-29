import type { Message } from './assistant'
export type CodexState = {available:boolean;loggedIn:boolean;version:string;message:string}
export type Source = {id:string;name:string;thumbnail:string}
export type Desktop = {
  status():Promise<CodexState>
  control(action:'mini'|'expand'|'pin'|'minimize'|'maximize'|'close'):Promise<boolean>
  listen():Promise<string>
  speak(text:string):Promise<void>
  cancel():Promise<void>
  chat(id:string,data:{messages:Message[];image?:string;tone?:string}):Promise<string>
  onProgress(fn:(id:string,text:string)=>void):()=>void
  onMode(fn:(mini:boolean)=>void):()=>void
  windows():Promise<Source[]>
  capture(id:string):Promise<string>
}
declare global { interface Window { aurora?:Desktop } }
