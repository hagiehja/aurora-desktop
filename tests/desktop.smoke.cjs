// 默认替换本机 Codex 的回答。真实联调仅在显式设置 AURORA_TEST_CODEX 或 AURORA_TEST_IMAGE 时启用。
const { _electron: electron } = require('playwright')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const assert = require('node:assert/strict')
const root = path.resolve(__dirname,'..')

async function run() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(),'aurora-ui-'))
  const exe = process.argv[2] ? path.resolve(process.argv[2]) : undefined
  let app, page
  const errors = []
  const click = name=>page.getByRole('button',{name,exact:true}).first().click()
  const wait = (text,timeout=8000)=>page.getByText(text,{exact:false}).first().waitFor({timeout})
  const screenshot = async name=>{
    if(!process.env.AURORA_SCREENSHOTS) return
    fs.mkdirSync(process.env.AURORA_SCREENSHOTS,{recursive:true})
    await page.waitForTimeout(600)
    await page.screenshot({path:path.join(process.env.AURORA_SCREENSHOTS,name+'.png')})
  }
  const send = async text=>{
    const box = page.getByRole('textbox',{name:'发送消息',exact:true})
    await box.fill(text)
    await box.press('Enter')
  }
  async function launch(){
    app = await electron.launch({executablePath:exe,cwd:root,timeout:30000,
      args:['--user-data-dir='+tmp,'--aurora-hidden',...(exe?[]:[root])]})
    page=await app.firstWindow({timeout:20000})
    page.setDefaultTimeout(8000)
    page.on('pageerror',err=>errors.push(err.message))
    page.on('console',m=>{ if(m.type()==='error') console.log('browser',m.text().slice(0,250)) })
    assert.equal(path.normalize(await app.evaluate(({app})=>app.getPath('userData'))).toLowerCase(),tmp.toLowerCase())
    await page.locator('textarea[aria-label="发送消息"]').waitFor()
  }
  try {
    await launch()
    assert.equal(await page.evaluate(()=>typeof window.require),'undefined')
    if(process.env.AURORA_TEST_CODEX==='1'){
      await wait('Codex 已连接',45000)
      await screenshot('connected')
      await send('请只回复数字 817 加 419 的结果，不要使用工具。')
      await wait('1236',265000)
      console.log('本机 Codex 真实请求已返回 1236。')
      await screenshot('live')
    }
    if(process.env.AURORA_TEST_IMAGE==='1'){
      await wait('Codex 已连接',45000)
      await click('新对话')
      // 在独立测试页面生成红蓝色块，走原有的选图、压缩和提交路径。不读取桌面或剪贴板。
      await page.evaluate(async ()=>{
        const canvas=document.createElement('canvas')
        canvas.width=320
        canvas.height=180
        const ctx=canvas.getContext('2d')
        ctx.fillStyle='#ff0000'
        ctx.fillRect(0,0,160,180)
        ctx.fillStyle='#0000ff'
        ctx.fillRect(160,0,160,180)
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
        const transfer=new DataTransfer()
        transfer.items.add(new File([blob],'test.png',{type:'image/png'}))
        const input=document.querySelector('input[type=file]')
        input.files=transfer.files
        input.dispatchEvent(new Event('change',{bubbles:true}))
      })
      await page.getByRole('button',{name:'移除图片'}).waitFor()
      await send('这张测试图左右各是什么颜色？请只按从左到右的顺序回复两个中文颜色名，不用任何工具。')
      const result=page.locator('article .answer').first()
      await result.waitFor({timeout:265000})
      assert.match(await result.innerText(),/红[\s\S]*蓝/)
      console.log('本机 Codex 已按顺序识别测试图的两个色块。')
      await screenshot('vision')
    }
    await app.evaluate(({ipcMain})=>{
      for(const channel of ['status','chat','listen','speak','windows','capture','cancel']){
        ipcMain.removeHandler('aurora:'+channel)
      }
      const handle=(c,fn)=>ipcMain.handle('aurora:'+c,fn)
      globalThis.calls=[]
      handle('status',()=>({available:true,loggedIn:true,version:'',message:'Codex 已连接'}))
      handle('chat',async (_e,_id,input)=>{
        globalThis.calls.push(input)
        if(input.messages.at(-1).content==='慢请求'){
          return new Promise(resolve=>{globalThis.slow=resolve})
        }
        return '收到了。'
      })
      handle('cancel',()=>{globalThis.slow?.('过期回复')})
      handle('listen',()=>Promise.resolve('现在几点了'))
      handle('speak',()=>Promise.resolve())
      const thumbnail='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMBAChWQZsAAAAASUVORK5CYII='
      handle('windows',()=>[{id:'window:test',name:'测试窗口',thumbnail}])
      handle('capture',()=>thumbnail)
    })
    await page.reload()
    await wait('Codex 已连接')
    await click('新对话')
    await screenshot('home')
    const calls=()=>app.evaluate(()=>globalThis.calls)
    await click('查看屏幕')
    await click('测试窗口')
    await page.getByRole('button',{name:'移除图片'}).waitFor()
    const clock=page.getByRole('button',{name:'现在几点',exact:true})
    if(await clock.isEnabled()) await clock.click()
    assert.equal((await calls()).length,0,'首页报时快捷键不得把待确认的附图交给 Codex')
    await click('语音输入')
    await wait('已附加图片')
    const draft=page.getByRole('textbox',{name:'发送消息',exact:true})
    await draft.fill('这张图有什么内容')
    await wait('文字和本轮图片将交给 Codex')
    await draft.fill('/note 本地草稿')
    await wait('只记文字，图片留在输入框')
    await send('/note 本地草稿')
    await page.getByRole('textbox',{name:'笔记内容'}).waitFor()
    assert.equal((await calls()).length,0,'记笔记时即使有附图也不能提交模型请求')
    await click('取消')
    await click('移除图片')
    await draft.fill('请告诉我现在几点了')
    await wait('本机报时')
    await draft.fill('帮我写首诗')
    await wait('本轮问题和近期对话将交给 Codex')
    await draft.fill('')
    await click('语音输入')
    await wait('今天是')
    await send('帮我记下：周五提交报告')
    await click('保存笔记')
    await click('我的笔记')
    await wait('周五提交报告')
    await screenshot('notes')
    await page.keyboard.press('Escape')
    await click('设置')
    await screenshot('settings')
    await click('保存设置')
    await click('新对话')
    await send('测试模型')
    await wait('收到了。')
    assert.doesNotMatch(JSON.stringify(await calls()),/周五提交报告/)
    await screenshot('conversation')
    await click('查看屏幕')
    await click('测试窗口')
    await page.getByRole('button',{name:'移除图片'}).waitFor()
    assert.equal((await calls()).length,1)
    await send('图上有什么')
    await page.waitForFunction(()=>document.body.innerText.split('收到了。').length>=3,null,{timeout:5000})
    assert.match((await calls()).at(-1).image,/^data:image/)
    await send('慢请求')
    await click('停止生成')
    await wait('已停止')
    assert.doesNotMatch(await page.locator('body').innerText(),/过期回复/)
    await send('慢请求')
    await page.getByRole('button',{name:'停止生成'}).waitFor()
    await click('设置')
    await page.getByRole('switch',{name:'使用本机 Codex'}).click()
    await click('保存设置')
    await wait('本地模式')
    assert.equal(await page.getByRole('button',{name:'停止生成'}).count(),0,'关闭 Codex 应中断进行中的生成')
    assert.doesNotMatch(await page.locator('body').innerText(),/过期回复/)
    const before=(await calls()).length
    await send('请讲一个故事')
    await wait('当前为本地模式')
    assert.equal((await calls()).length,before)
    await click('悬浮球模式')
    await page.getByRole('button',{name:'展开主窗口'}).waitFor()
    const firstMini=await page.screenshot()
    const visible=await app.evaluate(({nativeImage},data)=>{
      const image=nativeImage.createFromBuffer(Buffer.from(data,'base64'))
      const {width,height}=image.getSize()
      return image.toBitmap()[4*(width*Math.floor(height*.41)+Math.floor(width*.5))+3]
    },firstMini.toString('base64'))
    await screenshot('mini')
    const pixels=await page.locator('canvas.orb').evaluate(canvas=>{
      const ctx=canvas.getContext('2d')
      return {w:canvas.width,h:canvas.height,alpha:ctx.getImageData(canvas.width/2,canvas.height/2,1,1).data[3]}
    })
    console.log('悬浮球绘制检查',pixels)
    assert.ok(visible>200,'悬浮窗首帧应显示光球，实际透明度分量为 '+visible)
    assert.ok(pixels.alpha>200,'悬浮球中心应有可见像素')
    await click('展开主窗口')
    await page.getByRole('button',{name:'我的笔记'}).first().waitFor()
    await click('新对话')
    await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setSize(780,580))
    await screenshot('small')
    await app.close()
    app=undefined
    await launch()
    await click('我的笔记')
    await wait('周五提交报告')
    assert.doesNotMatch(await page.evaluate(()=>JSON.stringify(localStorage)),/data:image\//)
    assert.deepEqual(errors,[])
    console.log('已验证窗口、隔离、本地报时、笔记确认、设置、对话、图片预览、停止、悬浮球和重启持久化。')
  } catch (error) {
    console.error(errors)
    if(page && !page.isClosed()) {
      console.error((await page.locator('body').innerText({timeout:1000}).catch(()=>'' )).slice(0,600))
      await screenshot('error').catch(()=>{})
    }
    throw error
  } finally {
    if(app) await app.close().catch(()=>{})
    fs.rmSync(tmp,{recursive:true,force:true,maxRetries:6,retryDelay:250})
  }
}
run().catch(e=>{console.error(e); process.exitCode=1})
