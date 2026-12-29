function validChat(input){
  const {messages,image}=input||{}
  if(!Array.isArray(messages) || messages.length>21 || messages.at(-1)?.role!=='user'){
    throw Error('对话内容无效。')
  }
  let size=0
  const checked=messages.map(({role,content})=>{
    if(!['user','assistant'].includes(role) || typeof content!=='string' || (size+=content.length)>40000) {
      throw Error('对话过长或格式无效，请新建对话。')
    }
    return {role,content}
  })
  if(image!=null && (typeof image!=='string' || image.length>8_000_000 ||
     !/^data:image\/(?:jpeg|png);base64,[a-zA-Z0-9+/]+={0,2}$/.test(image))) throw Error('图片无效或超过大小限制。')
  return {messages:checked,image}
}
module.exports={validChat}
